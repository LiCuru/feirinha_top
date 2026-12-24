/**
 * MensalidadeService — a mensalidade de quem VENDE pela Feirinha (D93, 2026-11-18).
 *
 *   • Quem paga: a pessoa que anuncia em nome próprio e o grupo que anuncia.
 *     Quem só compra nunca paga. O grupo da plataforma é isento.
 *   • Como paga: Pix para a chave do grupo da plataforma (a mesma conta que
 *     recebe as vendas dele), comprovante anexado no site, e a operadora
 *     confere o extrato e confirma. Sem provedor, sem webhook: o mesmo
 *     desenho do pagamento de um pedido.
 *   • Períodos, append-only: cada linha de `mensalidade` é um período —
 *     `teste` (o primeiro mês, criado sozinho quando o cliente publica o
 *     primeiro anúncio), `paga` (comprovante confirmado) ou `cortesia`
 *     (dispensa da operadora, de 1 a 12 meses).
 *   • Situação, sempre DERIVADA da linha de maior `valido_ate`:
 *       em dia (teste / paga / cortesia) → vencida (dentro da tolerância:
 *       nada muda) → suspensa (passou da tolerância).
 *   • O que a suspensão faz: não se publica anúncio novo, os anúncios saem
 *     da vitrine e o checkout recusa pedido novo. O que ela NUNCA faz: tocar
 *     em pedido já feito, repasse, finanças ou qualquer dado do cliente.
 *   • Comprovante aguardando conferência segura a suspensão: o cliente não
 *     paga pela demora de quem confere.
 *   • Preço: tabela em `mensalidade_preco` (um valor para pessoa, um para
 *     grupo), definida pela operadora. Cada período guarda o preço de tabela
 *     do dia (`valor_tabela_centavos`), inclusive teste e cortesia — é o que
 *     permite somar "quanto entraria se todos pagassem".
 *   • Operadora: quem tem a permissão de PLATAFORMA `mensalidades / gerenciar`
 *     (2026-11-23). Antes era `financeiro / gerenciar` no grupo da plataforma;
 *     separou-se para a conferência das mensalidades não se misturar com as
 *     finanças do grupo — hoje ela vive na aba de administração Mensalidades.
 *     O grupo da plataforma segue sendo só o RECEBEDOR (chave Pix e o card
 *     "Mensalidades" das Finanças dele).
 *   • Fase de teste (2026-11-27): com o teste fechado ligado
 *     (MODO_TESTE_FECHADO=true, D100) ninguém é cobrado. Nenhum mês de teste
 *     começa, ninguém vence nem é suspenso, os avisos não saem e não se
 *     aceita comprovante; a situação de todo cliente é `fase_teste`. No dia
 *     em que o modo é desligado, a varredura diária começa o mês de teste de
 *     quem já vende, e os períodos gravados antes voltam a valer como estão.
 */
import { recusarDecisaoSobreSiMesma } from '../security/protecaoDeOperador';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { NotificacaoService } from './notificacaoService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { fetchUserProfiles, fetchGrupoRefs } from './marketplaceUtils';
import { ImageService } from '../content/imageService';
import { PixManualService } from './pixManualService';
import { grupoPlataformaId, ehGrupoPlataforma } from '../grupo/plataforma';
import { GastoService } from '../gasto/gastoService';
import { TesteFechadoService } from './testeFechadoService';
import { nomeDaFeirinha } from '../../utils/nomeDaFeirinha';

/** Funcionalidade de PLATAFORMA que faz de alguém operadora das mensalidades (com o acesso `gerenciar`). */
export const FUNCIONALIDADE_MENSALIDADES = 'mensalidades';
/** Nome do card de Finanças do grupo da plataforma onde entram as mensalidades pagas. */
export const CARD_MENSALIDADES = 'Mensalidades';

export type TipoMensalidade = 'teste' | 'paga' | 'cortesia';
/**
 * isenta   — o grupo da plataforma;
 * fase_teste — teste fechado ligado: ninguém é cobrado;
 * sem_uso  — ainda não publicou nada (o mês de teste nem começou);
 * teste / ativa / cortesia — em dia;
 * vencida  — passou do vencimento, dentro da tolerância (nada muda);
 * suspensa — passou da tolerância.
 */
export type Situacao = 'isenta' | 'fase_teste' | 'sem_uso' | 'teste' | 'ativa' | 'cortesia' | 'vencida' | 'suspensa';
export type StatusComprovante = 'pendente' | 'confirmado' | 'recusado';
export interface Alvo { usuarioId?: string | null; grupoId?: string | null }
type Where = { usuario_id: string | null; grupo_id: string | null };

const DIA = 24 * 3600_000;
/** Dias depois do vencimento em que nada muda para o cliente. */
export const TOLERANCIA_DIAS = 7;
/** Antecedência do aviso de vencimento (ao cliente e à operadora). */
export const AVISO_DIAS = 7;

const maisMeses = (de: Date, meses: number): Date => {
    const d = new Date(de);
    d.setMonth(d.getMonth() + meses);
    return d;
};

export class MensalidadeService {
    /**
     * A cobrança está desligada? Sim enquanto o teste fechado estiver ligado:
     * na fase de teste ninguém paga mensalidade. Uma pergunta só, feita por
     * tudo o que cobra, vence, suspende ou avisa.
     */
    static semCobranca(): boolean {
        return TesteFechadoService.ativo();
    }

    // ── Alvo e permissão ─────────────────────────────────────────────────────

    private static where(alvo: Alvo): Where {
        if (!!alvo.usuarioId === !!alvo.grupoId) throw new ValidationError('Informe usuário OU grupo');
        return { usuario_id: alvo.usuarioId ?? null, grupo_id: alvo.grupoId ?? null };
    }
    private static filtro(w: Where) {
        return w.usuario_id ? { usuario_id: w.usuario_id } : { grupo_id: w.grupo_id! };
    }
    private static chave(w: { usuario_id: string | null; grupo_id: string | null }): string {
        return w.usuario_id ? `u:${w.usuario_id}` : `g:${w.grupo_id}`;
    }

    /** Ids do par `mensalidades / gerenciar` nos catálogos (null = seed não aplicado). */
    private static async parOperadora(): Promise<{ funcionalidade_id: string; acesso_id: string } | null> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findUnique({ where: { funcionalidade: FUNCIONALIDADE_MENSALIDADES }, select: { id: true } }),
            prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        return f && a ? { funcionalidade_id: f.id, acesso_id: a.id } : null;
    }
    /** Operadora = permissão de plataforma `mensalidades / gerenciar` (pessoal, fora de qualquer grupo). */
    static async ehOperadora(usuarioId: string): Promise<boolean> {
        const par = await this.parOperadora();
        if (!par) return false;
        return (await prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: { usuario_id: usuarioId, ...par, deleted_at: null }, select: { id: true },
        })) !== null;
    }
    /** Quem recebe os avisos da operadora — contas banidas ou excluídas ficam de fora. */
    static async operadoras(): Promise<string[]> {
        const par = await this.parOperadora();
        if (!par) return [];
        const rows = await prisma.usuarioFuncionalidadeAcesso.findMany({
            where: { ...par, deleted_at: null, usuario: { banned: false, deleted_at: null } }, select: { usuario_id: true },
        });
        return Array.from(new Set(rows.map((r) => r.usuario_id)));
    }

    /** Quem age pelo cliente: a própria pessoa, ou quem administra o grupo. */
    private static async assertPodeAgir(alvo: Alvo, userId: string): Promise<void> {
        const w = this.where(alvo);
        if (w.usuario_id) {
            if (w.usuario_id !== userId) throw new ForbiddenError('Você só pode ver e pagar a sua própria mensalidade');
            return;
        }
        await GrupoAuthService.assertCanManage(userId, w.grupo_id!);
    }

    /** Quem recebe os avisos do cliente: a pessoa, ou criador + quem administra o grupo. */
    private static async destinatarios(w: Where): Promise<string[]> {
        if (w.usuario_id) return [w.usuario_id];
        return GrupoAuthService.usuariosComGrant(w.grupo_id!, 'perfil', 'gerenciar');
    }

    private static async nomeDe(w: Where): Promise<string> {
        if (w.grupo_id) return (await fetchGrupoRefs([w.grupo_id])).get(w.grupo_id)?.nome ?? 'um grupo';
        const p = (await fetchUserProfiles([w.usuario_id!])).get(w.usuario_id!);
        return p?.nome ?? p?.username_slug ?? 'uma pessoa';
    }

    // ── Preço ────────────────────────────────────────────────────────────────

    /** Tabela vigente: a linha mais nova de cada alvo. `null` = ainda não definido. */
    static async precos(): Promise<{ usuario_centavos: number | null; grupo_centavos: number | null }> {
        const [u, g] = await Promise.all((['usuario', 'grupo'] as const).map((alvo) =>
            prisma.mensalidadePreco.findFirst({ where: { alvo }, orderBy: { created_at: 'desc' }, select: { valor_centavos: true } })));
        return { usuario_centavos: u?.valor_centavos ?? null, grupo_centavos: g?.valor_centavos ?? null };
    }
    private static async precoDe(w: Where): Promise<number | null> {
        const p = await this.precos();
        return w.usuario_id ? p.usuario_centavos : p.grupo_centavos;
    }

    static async definirPrecos(operadorId: string, input: { usuarioCentavos: number; grupoCentavos: number }) {
        const ok = (v: unknown) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 10_000_00;
        if (!ok(input.usuarioCentavos) || !ok(input.grupoCentavos)) throw new ValidationError('Preço inválido: informe um valor entre R$ 0,00 e R$ 10.000,00');
        const atual = await this.precos();
        const linhas = [
            ...(atual.usuario_centavos !== input.usuarioCentavos ? [{ alvo: 'usuario', valor_centavos: input.usuarioCentavos, created_by: operadorId }] : []),
            ...(atual.grupo_centavos !== input.grupoCentavos ? [{ alvo: 'grupo', valor_centavos: input.grupoCentavos, created_by: operadorId }] : []),
        ];
        if (linhas.length) await prisma.mensalidadePreco.createMany({ data: linhas });
        return this.precos();
    }

    // ── Situação ─────────────────────────────────────────────────────────────

    private static async ultima(w: Where) {
        return prisma.mensalidade.findFirst({ where: this.filtro(w), orderBy: { valido_ate: 'desc' } });
    }
    private static async temPendente(w: Where): Promise<boolean> {
        return (await prisma.mensalidadeComprovante.count({ where: { ...this.filtro(w), status: 'pendente' } })) > 0;
    }

    /** A regra, num lugar só: da última linha (e do comprovante pendente) à situação. */
    private static derivar(
        u: { tipo: string; valido_ate: Date } | null, pendente: boolean, agora: Date,
    ): { situacao: Exclude<Situacao, 'isenta'>; tolerancia_ate: Date | null; dias_restantes: number | null } {
        if (!u) return { situacao: 'sem_uso', tolerancia_ate: null, dias_restantes: null };
        const tolerancia_ate = new Date(u.valido_ate.getTime() + TOLERANCIA_DIAS * DIA);
        const dias_restantes = Math.ceil((u.valido_ate.getTime() - agora.getTime()) / DIA);
        if (u.valido_ate >= agora) {
            const situacao = u.tipo === 'teste' ? 'teste' : u.tipo === 'cortesia' ? 'cortesia' : 'ativa';
            return { situacao, tolerancia_ate, dias_restantes };
        }
        const situacao = tolerancia_ate >= agora || pendente ? 'vencida' : 'suspensa';
        return { situacao, tolerancia_ate, dias_restantes };
    }

    static async statusDe(alvo: Alvo) {
        const w = this.where(alvo);
        if (ehGrupoPlataforma(w.grupo_id)) {
            return { situacao: 'isenta' as Situacao, tipo: null, valido_ate: null, tolerancia_ate: null, dias_restantes: null, comprovante_pendente: false };
        }
        if (this.semCobranca()) {
            return { situacao: 'fase_teste' as Situacao, tipo: null, valido_ate: null, tolerancia_ate: null, dias_restantes: null, comprovante_pendente: false };
        }
        const [u, pendente] = await Promise.all([this.ultima(w), this.temPendente(w)]);
        const d = this.derivar(u, pendente, new Date());
        return {
            situacao: d.situacao as Situacao, tipo: (u?.tipo as TipoMensalidade | undefined) ?? null,
            valido_ate: u?.valido_ate ?? null, tolerancia_ate: d.tolerancia_ate, dias_restantes: d.dias_restantes,
            comprovante_pendente: pendente,
        };
    }

    /**
     * Clientes SUSPENSOS hoje — o que a vitrine esconde e o checkout recusa.
     * Lida a cada busca e a cada linha de carrinho, então fica guardada por um
     * minuto; toda gravação de período ou comprovante esvazia a memória. Nos
     * testes fica desligada.
     */
    private static readonly MEMORIA_MS = process.env.NODE_ENV === 'test' ? 0 : 60_000;
    private static memoria: { em: number; valor: { usuarios: string[]; grupos: string[] } } | null = null;
    private static esquecer() { this.memoria = null; }

    static async suspensos(): Promise<{ usuarios: string[]; grupos: string[] }> {
        if (this.semCobranca()) return { usuarios: [], grupos: [] };
        if (this.memoria && Date.now() - this.memoria.em < this.MEMORIA_MS) return this.memoria.valor;
        const agora = new Date();
        const limite = new Date(agora.getTime() - TOLERANCIA_DIAS * DIA);
        const [ultimas, pendentes] = await Promise.all([
            prisma.mensalidade.groupBy({ by: ['usuario_id', 'grupo_id'], _max: { valido_ate: true } }),
            prisma.mensalidadeComprovante.findMany({ where: { status: 'pendente' }, select: { usuario_id: true, grupo_id: true } }),
        ]);
        const comPendente = new Set(pendentes.map((p) => this.chave(p)));
        const plataforma = grupoPlataformaId();
        const usuarios: string[] = [];
        const grupos: string[] = [];
        for (const l of ultimas) {
            const ate = l._max.valido_ate;
            if (!ate || ate >= limite) continue;
            if (comPendente.has(this.chave(l))) continue;
            if (l.grupo_id) { if (l.grupo_id !== plataforma) grupos.push(l.grupo_id); }
            else if (l.usuario_id) usuarios.push(l.usuario_id);
        }
        const valor = { usuarios, grupos };
        this.memoria = { em: Date.now(), valor };
        return valor;
    }

    /** O dono desta venda está suspenso? (pergunta do checkout) */
    static async vendaSuspensa(dono: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null }): Promise<boolean> {
        const s = await this.suspensos();
        if (dono.grupo_vendedor_id) return s.grupos.includes(dono.grupo_vendedor_id);
        return !!dono.usuario_vendedor_id && s.usuarios.includes(dono.usuario_vendedor_id);
    }

    /**
     * A trava de quem publica. Primeiro anúncio do cliente: começa o mês de
     * teste. Suspenso: recusa com a frase que a tela mostra. Vencida dentro da
     * tolerância passa.
     */
    static async exigirLiberada(alvo: Alvo): Promise<void> {
        const w = this.where(alvo);
        if (ehGrupoPlataforma(w.grupo_id)) return;
        // Fase de teste: publica sem que o mês de teste comece a contar.
        if (this.semCobranca()) return;
        const s = await this.statusDe(alvo);
        if (s.situacao === 'sem_uso') { await this.iniciarTeste(w); return; }
        if (s.situacao !== 'suspensa') return;
        const quando = s.valido_ate!.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        throw new ValidationError(w.grupo_id
            ? `A mensalidade deste grupo venceu em ${quando}. Para publicar e voltar a receber pedidos, pague em Configurações do grupo → Mensalidade. Os pedidos já feitos seguem normalmente.`
            : `Sua mensalidade venceu em ${quando}. Para publicar e voltar a receber pedidos, pague em Configurações → Mensalidade. Os pedidos já feitos seguem normalmente.`);
    }

    /** O mês de teste: uma vez por cliente (o índice único segura a corrida). */
    private static async iniciarTeste(w: Where): Promise<void> {
        const agora = new Date();
        try {
            await prisma.mensalidade.create({
                data: { ...w, tipo: 'teste', meses: 1, valor_centavos: 0, valor_tabela_centavos: await this.precoDe(w), valido_de: agora, valido_ate: maisMeses(agora, 1) },
            });
        } catch (e: any) {
            if (e?.code === 'P2002') return; // outro pedido criou no mesmo instante
            throw e;
        }
        this.esquecer();
        const ate = maisMeses(agora, 1).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        for (const id of await this.destinatarios(w)) {
            await NotificacaoService.emit({
                usuarioId: id, tipo: 'mensalidade_teste', titulo: 'Seu mês de teste começou',
                corpo: `O primeiro mês é por nossa conta: vale até ${ate}. Depois disso a Feirinha tem uma mensalidade; o valor e como pagar ficam em Configurações → Mensalidade.`,
                refTipo: w.grupo_id ? 'grupo' : 'mensalidade', refId: w.grupo_id ?? w.usuario_id!, grupoId: w.grupo_id,
            });
        }
    }

    /**
     * Quem já vende e ainda não tem linha nenhuma (anúncios criados antes da
     * mensalidade existir, ou por fora do serviço): o mês de teste começa
     * agora. Roda na varredura diária.
     */
    static async iniciarTestesDeQuemJaVende(): Promise<number> {
        if (this.semCobranca()) return 0;
        const [anuncios, linhas] = await Promise.all([
            prisma.produtoVenda.findMany({ where: { ativo: true }, select: { usuario_vendedor_id: true, grupo_vendedor_id: true }, distinct: ['usuario_vendedor_id', 'grupo_vendedor_id'] }),
            prisma.mensalidade.groupBy({ by: ['usuario_id', 'grupo_id'] }),
        ]);
        const tem = new Set(linhas.map((l) => this.chave(l)));
        const novos = new Map<string, Where>();
        for (const a of anuncios) {
            const w: Where = a.grupo_vendedor_id ? { usuario_id: null, grupo_id: a.grupo_vendedor_id } : { usuario_id: a.usuario_vendedor_id, grupo_id: null };
            if (!w.usuario_id && !w.grupo_id) continue;
            if (ehGrupoPlataforma(w.grupo_id)) continue;
            const k = this.chave(w);
            if (!tem.has(k)) novos.set(k, w);
        }
        for (const w of novos.values()) await this.iniciarTeste(w);
        return novos.size;
    }

    // ── Períodos ─────────────────────────────────────────────────────────────

    /**
     * Grava um período `paga` ou `cortesia`. Começa no maior entre agora e o
     * fim do período vigente: pagar adiantado não perde dias.
     */
    private static async registrar(input: { w: Where; tipo: 'paga' | 'cortesia'; meses: number; valorCentavos: number; motivo?: string | null; atorId: string }) {
        const { w } = input;
        if (!Number.isInteger(input.meses) || input.meses < 1 || input.meses > 12) throw new ValidationError('Meses: de 1 a 12');
        if (ehGrupoPlataforma(w.grupo_id)) throw new ValidationError('O grupo da plataforma é isento de mensalidade');
        if (w.usuario_id && !(await prisma.usuario.findUnique({ where: { id: w.usuario_id }, select: { id: true } }))) throw new NotFoundError('Usuário');
        if (w.grupo_id && !(await prisma.grupo.findUnique({ where: { id: w.grupo_id }, select: { id: true } }))) throw new NotFoundError('Grupo');
        const agora = new Date();
        const vigente = await this.ultima(w);
        const validoDe = vigente && vigente.valido_ate > agora ? vigente.valido_ate : agora;
        const validoAte = maisMeses(validoDe, input.meses);
        const preco = await this.precoDe(w);
        const row = await prisma.mensalidade.create({
            data: {
                ...w, tipo: input.tipo, meses: input.meses,
                valor_centavos: input.tipo === 'cortesia' ? 0 : input.valorCentavos,
                valor_tabela_centavos: preco == null ? null : preco * input.meses,
                valido_de: validoDe, valido_ate: validoAte,
                motivo: input.motivo?.trim().slice(0, 300) || null, marcado_por: input.atorId,
            },
        });
        this.esquecer();
        console.log(`[Mensalidade] ${input.tipo} ${this.chave(w)} ${input.meses}m até ${validoAte.toISOString()} por=${input.atorId}`);
        const ate = validoAte.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        const [titulo, corpo] = input.tipo === 'cortesia'
            ? ['Mensalidade: cortesia concedida', `Você não paga a mensalidade até ${ate}${row.motivo ? ` (${row.motivo})` : ''}.`]
            : ['Pagamento da mensalidade confirmado', `Recebemos o seu Pix. A mensalidade está em dia até ${ate}.`];
        for (const id of await this.destinatarios(w)) {
            await NotificacaoService.emit({
                usuarioId: id, tipo: 'mensalidade_registrada', titulo, corpo,
                refTipo: w.grupo_id ? 'grupo' : 'mensalidade', refId: w.grupo_id ?? w.usuario_id!, grupoId: w.grupo_id, createdBy: input.atorId,
            });
        }
        return row;
    }

    static async concederCortesia(operadorId: string, alvo: Alvo, meses: number, motivo?: string | null) {
        return this.registrar({ w: this.where(alvo), tipo: 'cortesia', meses, valorCentavos: 0, motivo, atorId: operadorId });
    }

    // ── Como pagar ───────────────────────────────────────────────────────────

    /**
     * O Pix da mensalidade: copia-e-cola estático para a chave do grupo da
     * plataforma, no valor da tabela. `disponivel: false` traz o motivo que a
     * tela mostra (sem grupo da plataforma, sem chave, sem preço).
     */
    private static async pagamento(w: Where, status: { situacao: Situacao; valido_ate: Date | null; dias_restantes: number | null }): Promise<{
        disponivel: boolean; motivo: string | null; valor_centavos: number | null;
        copia_cola: string | null; qr_code_base64: string | null; recebedor: string | null;
        /** Em dia e longe do vencimento: o Pix fica escondido de propósito. */
        em_dia: boolean;
    }> {
        const valor = await this.precoDe(w);
        const fora = (motivo: string, em_dia = false) => ({ disponivel: false, motivo, valor_centavos: valor, copia_cola: null, qr_code_base64: null, recebedor: null, em_dia });
        // Em dia e a mais de AVISO_DIAS do vencimento: sem QR nem envio de
        // comprovante, para ninguém pagar por engano um mês que ainda não
        // venceu. O Pix aparece junto com o aviso de vencimento (7 dias antes).
        if (status.situacao === 'sem_uso') return fora('Não há o que pagar agora: o mês de teste ainda nem começou.', true);
        const emDia = status.situacao === 'teste' || status.situacao === 'ativa' || status.situacao === 'cortesia';
        if (emDia && (status.dias_restantes ?? 0) > AVISO_DIAS) {
            const abre = new Date(status.valido_ate!.getTime() - AVISO_DIAS * DIA).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
            return fora(`Não há o que pagar agora. O Pix do próximo mês aparece aqui a partir de ${abre}, ${AVISO_DIAS} dias antes do vencimento.`, true);
        }
        const plataforma = grupoPlataformaId();
        if (!plataforma) return fora('O pagamento da mensalidade ainda não está disponível.');
        if (valor == null) return fora('O valor da mensalidade ainda não foi definido.');
        if (valor === 0) return fora('A mensalidade está em R$ 0,00: não há o que pagar.');
        const g = await prisma.grupo.findUnique({ where: { id: plataforma }, select: { pix_key: true } });
        if (!g?.pix_key) return fora('O pagamento da mensalidade ainda não está disponível.');
        const recebedor = (await fetchGrupoRefs([plataforma])).get(plataforma)?.nome ?? nomeDaFeirinha();
        const copia = PixManualService.montarCopiaCola({ chave: g.pix_key, valor: valor / 100, nome: recebedor, ref: 'MENSALIDADE' });
        return { disponivel: true, motivo: null, valor_centavos: valor, copia_cola: copia, qr_code_base64: await PixManualService.montarQrCodeBase64(copia), recebedor, em_dia: false };
    }

    /** Tudo o que a caixa "Mensalidade" das Configurações mostra. */
    static async resumo(alvo: Alvo, userId: string) {
        await this.assertPodeAgir(alvo, userId);
        const w = this.where(alvo);
        const status = await this.statusDe(alvo);
        if (status.situacao === 'isenta' || status.situacao === 'fase_teste') {
            return { ...status, tolerancia_dias: TOLERANCIA_DIAS, pagamento: null, comprovantes: [], periodos: [] };
        }
        const [pagamento, comprovantes, periodos] = await Promise.all([
            this.pagamento(w, status),
            prisma.mensalidadeComprovante.findMany({ where: this.filtro(w), orderBy: { created_at: 'desc' }, take: 36 }),
            prisma.mensalidade.findMany({ where: this.filtro(w), orderBy: { valido_ate: 'desc' }, take: 12 }),
        ]);
        const pdfs = new Set((await prisma.imagem.findMany({
            where: { id: { in: comprovantes.map((c) => c.imagem_id) }, mime_type: 'application/pdf' }, select: { id: true },
        })).map((i) => i.id));
        return {
            ...status, tolerancia_dias: TOLERANCIA_DIAS, pagamento,
            comprovantes: comprovantes.map((c) => ({ ...this.formatarComprovante(c, false), is_pdf: pdfs.has(c.imagem_id) })),
            periodos: periodos.map((p) => ({ id: p.id, tipo: p.tipo as TipoMensalidade, meses: p.meses, valor_centavos: p.valor_centavos, valido_de: p.valido_de, valido_ate: p.valido_ate, motivo: p.motivo, created_at: p.created_at })),
        };
    }

    // ── Comprovantes ─────────────────────────────────────────────────────────

    private static formatarComprovante(r: {
        id: string; usuario_id: string | null; grupo_id: string | null; valor_centavos: number; observacao: string | null;
        status: string; mensalidade_id: string | null; decidido_em: Date | null; motivo_recusa: string | null; created_at: Date;
    }, operador: boolean) {
        return {
            id: r.id, alvo_tipo: r.grupo_id ? 'grupo' as const : 'usuario' as const, alvo_id: r.grupo_id ?? r.usuario_id!,
            valor_centavos: r.valor_centavos, observacao: r.observacao, status: r.status as StatusComprovante,
            decidido_em: r.decidido_em, motivo_recusa: r.motivo_recusa, enviado_em: r.created_at,
            /** O período que este comprovante pagou (só nos confirmados). */
            mensalidade_id: r.mensalidade_id,
            arquivo_url: operador ? `/auth/plataforma/mensalidades/comprovantes/${r.id}/arquivo` : `/auth/mensalidade/comprovantes/${r.id}/arquivo`,
        };
    }

    static async enviarComprovante(input: { alvo: Alvo; atorId: string; imagemId: string; observacao?: string | null }) {
        await this.assertPodeAgir(input.alvo, input.atorId);
        const w = this.where(input.alvo);
        if (ehGrupoPlataforma(w.grupo_id)) throw new ValidationError('O grupo da plataforma é isento de mensalidade');
        if (this.semCobranca()) throw new ValidationError(`Durante a fase de teste da ${nomeDaFeirinha()} não há mensalidade: não é preciso pagar nem enviar comprovante.`);
        const pagamento = await this.pagamento(w, await this.statusDe(input.alvo));
        if (!pagamento.disponivel) throw new ValidationError(pagamento.motivo ?? 'O pagamento da mensalidade não está disponível');
        if (await this.temPendente(w)) throw new ValidationError('Já existe um comprovante aguardando conferência. Assim que ele for conferido você recebe um aviso.');
        const img = await prisma.imagem.findUnique({ where: { id: input.imagemId }, select: { id: true, uploaded_by: true } });
        if (!img || img.uploaded_by !== input.atorId) throw new NotFoundError('Arquivo do comprovante');
        let row;
        try {
            row = await prisma.mensalidadeComprovante.create({
                data: { ...w, valor_centavos: pagamento.valor_centavos!, observacao: input.observacao?.trim().slice(0, 300) || null, imagem_id: input.imagemId, enviado_por: input.atorId },
            });
        } catch (e: any) {
            if (e?.code === 'P2002') throw new ValidationError('Já existe um comprovante aguardando conferência.');
            throw e;
        }
        this.esquecer();
        console.log(`[Mensalidade] comprovante enviado id=${row.id} ${this.chave(w)} por=${input.atorId}`);
        const quem = await this.nomeDe(w);
        // Aviso PESSOAL (sem `grupoId`): administração não vive sob lente de grupo.
        for (const opId of await this.operadoras()) {
            await NotificacaoService.emit({
                usuarioId: opId, tipo: 'mensalidade_comprovante_recebido', titulo: 'Comprovante de mensalidade para conferir',
                corpo: `${quem} enviou o comprovante da mensalidade (R$ ${(row.valor_centavos / 100).toFixed(2).replace('.', ',')}). Confira o extrato e confirme na aba Mensalidades.`,
                refTipo: 'mensalidade_comprovante', refId: row.id, createdBy: input.atorId,
            });
        }
        return this.formatarComprovante(row, false);
    }

    /** Bytes do comprovante: quem age pelo cliente, ou a operadora (rota própria). */
    static async getComprovanteArquivo(id: string, userId: string, operador: boolean) {
        const r = await prisma.mensalidadeComprovante.findUnique({ where: { id }, select: { usuario_id: true, grupo_id: true, imagem_id: true } });
        if (!r) throw new NotFoundError('Comprovante');
        if (!operador) await this.assertPodeAgir({ usuarioId: r.usuario_id, grupoId: r.grupo_id }, userId);
        console.log(`[Mensalidade] comprovante servido id=${id} leitor=${userId}${operador ? ' (operadora)' : ''}`);
        return ImageService.resolveArquivoPrivado(r.imagem_id);
    }

    /** A operadora conferiu o extrato: nasce o período pago (1 mês) e o comprovante fecha. */
    static async confirmarComprovante(id: string, operadorId: string) {
        const r = await prisma.mensalidadeComprovante.findUnique({ where: { id } });
        if (!r) throw new NotFoundError('Comprovante');
        if (r.status !== 'pendente') throw new ValidationError(`Este comprovante já foi ${r.status}`);
        await recusarDecisaoSobreSiMesma(r.usuario_id ?? r.enviado_por, operadorId, 'confirmar a sua própria mensalidade');
        // Trava a linha antes de criar o período: dois cliques não viram dois meses.
        const travou = await prisma.mensalidadeComprovante.updateMany({
            where: { id, status: 'pendente' }, data: { status: 'confirmado', decidido_por: operadorId, decidido_em: new Date() },
        });
        if (travou.count === 0) throw new ValidationError('Este comprovante já foi conferido');
        const w: Where = { usuario_id: r.usuario_id, grupo_id: r.grupo_id };
        let periodo;
        try {
            periodo = await this.registrar({ w, tipo: 'paga', meses: 1, valorCentavos: r.valor_centavos, motivo: 'comprovante conferido', atorId: operadorId });
        } catch (e) {
            await prisma.mensalidadeComprovante.update({ where: { id }, data: { status: 'pendente', decidido_por: null, decidido_em: null } });
            throw e;
        }
        const upd = await prisma.mensalidadeComprovante.update({ where: { id }, data: { mensalidade_id: periodo.id } });
        this.esquecer();
        // O dinheiro entrou: vira um ganho no card "Mensalidades" das Finanças
        // do grupo da plataforma. Melhor esforço — o pagamento já está
        // confirmado; se o lançamento falhar, a varredura diária o refaz.
        try { await this.contabilizar(upd); }
        catch (e) { console.error(`[Mensalidade] lançamento nas Finanças falhou (comprovante ${id}):`, (e as Error).message); }
        return { comprovante: this.formatarComprovante(upd, true), periodo };
    }

    /** Não bateu com o extrato: recusa com motivo e avisa o cliente. */
    static async recusarComprovante(id: string, operadorId: string, motivo: string) {
        const m = motivo?.trim();
        if (!m) throw new ValidationError('Diga o motivo da recusa: a pessoa vai ler');
        const r = await prisma.mensalidadeComprovante.findUnique({ where: { id } });
        if (!r) throw new NotFoundError('Comprovante');
        if (r.status !== 'pendente') throw new ValidationError(`Este comprovante já foi ${r.status}`);
        const upd = await prisma.mensalidadeComprovante.update({
            where: { id }, data: { status: 'recusado', motivo_recusa: m.slice(0, 300), decidido_por: operadorId, decidido_em: new Date() },
        });
        this.esquecer();
        const w: Where = { usuario_id: r.usuario_id, grupo_id: r.grupo_id };
        for (const alvoId of new Set([r.enviado_por, ...(await this.destinatarios(w))])) {
            await NotificacaoService.emit({
                usuarioId: alvoId, tipo: 'mensalidade_comprovante_recusado', titulo: 'Comprovante da mensalidade não conferiu',
                corpo: `O comprovante enviado não foi aceito: ${m}. Confira o pagamento e envie de novo em Configurações → Mensalidade.`,
                refTipo: w.grupo_id ? 'grupo' : 'mensalidade', refId: w.grupo_id ?? w.usuario_id!, grupoId: w.grupo_id, createdBy: operadorId,
            });
        }
        return this.formatarComprovante(upd, true);
    }

    // ── Finanças do grupo da plataforma ──────────────────────────────────────

    /**
     * Cada mensalidade PAGA é um ganho no livro do grupo da plataforma, no
     * card "Mensalidades" (uma categoria do ledger, criada na primeira vez):
     * aparece em Finanças junto com os gastos do grupo, entra nos totais e
     * obedece aos filtros de período de lá. Um lançamento por comprovante — o
     * id do comprovante é a chave de envio, então repetir não duplica.
     * Teste e cortesia não entram: não houve dinheiro.
     */
    private static async contabilizar(c: { id: string; usuario_id: string | null; grupo_id: string | null; valor_centavos: number; decidido_por: string | null; decidido_em: Date | null }): Promise<boolean> {
        const plataforma = grupoPlataformaId();
        if (!plataforma || !c.decidido_por || c.valor_centavos <= 0) return false;
        const quem = await this.nomeDe({ usuario_id: c.usuario_id, grupo_id: c.grupo_id });
        const dia = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(c.decidido_em ?? new Date());
        await GastoService.addAtividade(c.decidido_por, {
            chave_envio: c.id, tipo: 'ganho', nome: `Mensalidade de ${quem}`.slice(0, 250),
            valor: c.valor_centavos / 100, data_atividade: dia, categoria: CARD_MENSALIDADES,
        }, plataforma);
        return true;
    }

    /**
     * Pagamentos confirmados que ainda não estão no livro (os de antes desta
     * regra, ou um lançamento que falhou): entram agora. Quem já tem
     * lançamento — mesmo apagado à mão pela operadora — não ganha outro.
     */
    static async contabilizarPagos(): Promise<number> {
        const confirmados = await prisma.mensalidadeComprovante.findMany({
            where: { status: 'confirmado' }, orderBy: { decidido_em: 'asc' },
            select: { id: true, usuario_id: true, grupo_id: true, valor_centavos: true, decidido_por: true, decidido_em: true },
        });
        if (!confirmados.length) return 0;
        const ja = new Set((await prisma.atividadeFinanceira.findMany({
            where: { chave_envio: { in: confirmados.map((c) => c.id) } }, select: { chave_envio: true },
        })).map((l) => l.chave_envio));
        let feitos = 0;
        for (const c of confirmados) {
            if (ja.has(c.id)) continue;
            try { if (await this.contabilizar(c)) feitos++; }
            catch (e) { console.error(`[Mensalidade] lançamento nas Finanças falhou (comprovante ${c.id}):`, (e as Error).message); }
        }
        return feitos;
    }

    // ── Painel da operadora ──────────────────────────────────────────────────

    /**
     * Tudo o que a aba "Mensalidades" mostra: a tabela de preços, a fila de
     * comprovantes, cada cliente com a situação, e as contas — quanto entrou,
     * quanto foi dispensado (teste + cortesia, pelo preço de tabela) e quanto
     * entraria por mês se todos os clientes de hoje pagassem.
     */
    static async painel() {
        const agora = new Date();
        // Os comprovantes NÃO vêm aqui: a fila e os já conferidos são páginas
        // próprias (`listarComprovantes`). Aqui só as contagens e quem tem pendente.
        const [precos, linhas, pendentes, conferidos] = await Promise.all([
            this.precos(),
            prisma.mensalidade.findMany({ orderBy: { valido_ate: 'desc' } }),
            prisma.mensalidadeComprovante.findMany({ where: { status: 'pendente' }, select: { usuario_id: true, grupo_id: true } }),
            prisma.mensalidadeComprovante.count({ where: { status: { not: 'pendente' } } }),
        ]);
        const ultimaPor = new Map<string, typeof linhas[number]>();
        for (const l of linhas) { const k = this.chave(l); if (!ultimaPor.has(k)) ultimaPor.set(k, l); }
        const pendentePor = new Set(pendentes.map((c) => this.chave(c)));
        const idsU = [...ultimaPor.values()].map((l) => l.usuario_id);
        const idsG = [...ultimaPor.values()].map((l) => l.grupo_id);
        const [perfis, refs] = await Promise.all([fetchUserProfiles(idsU), fetchGrupoRefs(idsG)]);
        const alvoDe = (w: { usuario_id: string | null; grupo_id: string | null }) => w.grupo_id
            ? { tipo: 'grupo' as const, id: w.grupo_id, nome: refs.get(w.grupo_id)?.nome ?? null, slug: refs.get(w.grupo_id)?.username_slug ?? null }
            : { tipo: 'usuario' as const, id: w.usuario_id!, nome: perfis.get(w.usuario_id!)?.nome ?? null, slug: perfis.get(w.usuario_id!)?.username_slug ?? null };

        const clientes = [...ultimaPor.entries()].map(([k, u]) => {
            const d = this.derivar(u, pendentePor.has(k), agora);
            return {
                alvo: alvoDe(u), situacao: d.situacao, tipo: u.tipo as TipoMensalidade, valido_ate: u.valido_ate,
                tolerancia_ate: d.tolerancia_ate, dias_restantes: d.dias_restantes, comprovante_pendente: pendentePor.has(k),
                preco_centavos: u.grupo_id ? precos.grupo_centavos : precos.usuario_centavos,
            };
        }).sort((a, b) => a.valido_ate.getTime() - b.valido_ate.getTime());

        // As contas, mês a mês (mês de Brasília em que o período foi registrado).
        const mesDe = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit' }).format(d);
        const meses = new Map<string, { mes: string; recebido_centavos: number; pagamentos: number; cortesia_centavos: number; cortesias: number; teste_centavos: number; testes: number }>();
        for (const l of linhas) {
            const mes = mesDe(l.created_at);
            const m = meses.get(mes) ?? { mes, recebido_centavos: 0, pagamentos: 0, cortesia_centavos: 0, cortesias: 0, teste_centavos: 0, testes: 0 };
            if (l.tipo === 'paga') { m.recebido_centavos += l.valor_centavos; m.pagamentos++; }
            else if (l.tipo === 'cortesia') { m.cortesia_centavos += l.valor_tabela_centavos ?? 0; m.cortesias++; }
            else { m.teste_centavos += l.valor_tabela_centavos ?? 0; m.testes++; }
            meses.set(mes, m);
        }
        // Clientes de hoje = em dia ou dentro da tolerância. Suspensos ficam de fora da projeção.
        const deHoje = clientes.filter((c) => c.situacao !== 'suspensa' && c.situacao !== 'sem_uso');
        const conta = (s: Situacao) => clientes.filter((c) => c.situacao === s).length;
        return {
            precos, tolerancia_dias: TOLERANCIA_DIAS, aviso_dias: AVISO_DIAS,
            /** Teste fechado ligado: ninguém é cobrado, vence ou é suspenso (as situações abaixo ficam paradas). */
            cobranca_desligada: this.semCobranca(),
            resumo: {
                clientes: clientes.length,
                pessoas: deHoje.filter((c) => c.alvo.tipo === 'usuario').length,
                grupos: deHoje.filter((c) => c.alvo.tipo === 'grupo').length,
                por_situacao: { teste: conta('teste'), ativa: conta('ativa'), cortesia: conta('cortesia'), vencida: conta('vencida'), suspensa: conta('suspensa') },
                /** Quanto entraria por mês se todos os clientes de hoje pagassem a tabela. */
                potencial_mensal_centavos: deHoje.reduce((t, c) => t + (c.preco_centavos ?? 0), 0),
                /** Quanto entra por mês só de quem está pagando hoje. */
                pagantes_mensal_centavos: deHoje.filter((c) => c.situacao === 'ativa').reduce((t, c) => t + (c.preco_centavos ?? 0), 0),
                recebido_total_centavos: linhas.filter((l) => l.tipo === 'paga').reduce((t, l) => t + l.valor_centavos, 0),
            },
            meses: [...meses.values()].sort((a, b) => b.mes.localeCompare(a.mes)).slice(0, 24),
            comprovantes_pendentes: pendentes.length,
            comprovantes_conferidos: conferidos,
            clientes,
        };
    }

    /** Nome do cliente, de quem enviou e se o arquivo é PDF — o que a operadora lê em cada comprovante. */
    private static async decorarComprovantes(rows: Array<Parameters<typeof MensalidadeService.formatarComprovante>[0] & { imagem_id: string; enviado_por: string }>) {
        const [perfis, refs, imgs] = await Promise.all([
            fetchUserProfiles(rows.flatMap((c) => [c.usuario_id, c.enviado_por])),
            fetchGrupoRefs(rows.map((c) => c.grupo_id)),
            prisma.imagem.findMany({ where: { id: { in: rows.map((c) => c.imagem_id) } }, select: { id: true, mime_type: true } }),
        ]);
        const mime = new Map(imgs.map((i) => [i.id, (i.mime_type ?? '').toLowerCase()]));
        return rows.map((c) => ({
            ...this.formatarComprovante(c, true),
            alvo: c.grupo_id
                ? { tipo: 'grupo' as const, id: c.grupo_id, nome: refs.get(c.grupo_id)?.nome ?? null, slug: refs.get(c.grupo_id)?.username_slug ?? null }
                : { tipo: 'usuario' as const, id: c.usuario_id!, nome: perfis.get(c.usuario_id!)?.nome ?? null, slug: perfis.get(c.usuario_id!)?.username_slug ?? null },
            enviado_por: perfis.get(c.enviado_por)?.nome ?? perfis.get(c.enviado_por)?.username_slug ?? null,
            is_pdf: mime.get(c.imagem_id) === 'application/pdf',
        }));
    }

    /**
     * Uma PÁGINA de comprovantes para a operadora. `pendente` = a fila para
     * conferir, o mais antigo primeiro; `conferidos` = os já confirmados ou
     * recusados, o decidido mais recentemente primeiro. A página nunca passa
     * de 50 itens: a aba pede poucas linhas por vez, por mais comprovantes
     * que existam.
     */
    static async listarComprovantes(filtro: { status: 'pendente' | 'conferidos'; pagina?: number; porPagina?: number }) {
        const porPagina = Math.min(Math.max(Math.trunc(filtro.porPagina ?? 5) || 5, 1), 50);
        const where = filtro.status === 'pendente' ? { status: 'pendente' } : { status: { not: 'pendente' } };
        const total = await prisma.mensalidadeComprovante.count({ where });
        const paginas = Math.max(Math.ceil(total / porPagina), 1);
        const pagina = Math.min(Math.max(Math.trunc(filtro.pagina ?? 1) || 1, 1), paginas);
        const rows = await prisma.mensalidadeComprovante.findMany({
            where,
            orderBy: filtro.status === 'pendente' ? [{ created_at: 'asc' }, { id: 'asc' }] : [{ decidido_em: 'desc' }, { id: 'asc' }],
            skip: (pagina - 1) * porPagina, take: porPagina,
        });
        return { itens: await this.decorarComprovantes(rows), total, pagina, por_pagina: porPagina, paginas };
    }

    /** Tudo de UM cliente, para a operadora: os períodos e os comprovantes dele. */
    static async historico(alvo: Alvo) {
        const filtro = this.filtro(this.where(alvo));
        const [periodos, comprovantes] = await Promise.all([
            prisma.mensalidade.findMany({ where: filtro, orderBy: { valido_ate: 'desc' }, take: 60 }),
            prisma.mensalidadeComprovante.findMany({ where: filtro, orderBy: { created_at: 'desc' }, take: 120 }),
        ]);
        return { periodos, comprovantes: await this.decorarComprovantes(comprovantes) };
    }

    // ── Varredura diária ─────────────────────────────────────────────────────

    /**
     * Avisos, uma vez cada por período (dedupe pela tabela de notificação):
     *   • faltando AVISO_DIAS ou menos: ao cliente E à operadora;
     *   • no vencimento: ao cliente (começa a tolerância);
     *   • no fim da tolerância: ao cliente (suspensão).
     * Só a ÚLTIMA linha do cliente conta: quem renovou não é avisado.
     */
    static async avisarVencimentos(): Promise<number> {
        if (this.semCobranca()) return 0;
        const agora = new Date();
        const linhas = await prisma.mensalidade.findMany({
            where: { valido_ate: { gte: new Date(agora.getTime() - (TOLERANCIA_DIAS + 2) * DIA), lte: new Date(agora.getTime() + (AVISO_DIAS + 1) * DIA) } },
            orderBy: { valido_ate: 'desc' },
        });
        let enviados = 0;
        for (const l of linhas) {
            const w: Where = { usuario_id: l.usuario_id, grupo_id: l.grupo_id };
            if (ehGrupoPlataforma(w.grupo_id)) continue;
            const ultima = await this.ultima(w);
            if (!ultima || ultima.id !== l.id) continue;
            const d = this.derivar(l, await this.temPendente(w), agora);
            const tipo = d.situacao === 'suspensa' ? 'mensalidade_suspensa'
                : d.situacao === 'vencida' ? 'mensalidade_vencida'
                : (d.dias_restantes ?? 99) <= AVISO_DIAS ? 'mensalidade_vence' : null;
            if (!tipo) continue;
            // Uma vez por período: o id do período vai em `dados`, e é por ele que se confere.
            const ja = await prisma.notificacao.findFirst({ where: { tipo, dados: { path: ['periodo'], equals: l.id } }, select: { id: true } });
            if (ja) continue;
            const ate = l.valido_ate.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
            const onde = w.grupo_id ? 'Configurações do grupo → Mensalidade' : 'Configurações → Mensalidade';
            const dias = Math.max(d.dias_restantes ?? 0, 0);
            const limite = d.tolerancia_ate!.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
            const [titulo, corpo] = tipo === 'mensalidade_suspensa'
                ? ['Mensalidade vencida: anúncios fora da vitrine', `A mensalidade venceu em ${ate} e o prazo de tolerância acabou. Os anúncios saíram da vitrine e não entram pedidos novos; os pedidos já feitos, os repasses e os seus dados seguem normais. Pague em ${onde} para voltar.`]
                : tipo === 'mensalidade_vencida'
                    ? ['Mensalidade vencida', `A mensalidade venceu em ${ate}. Nada muda até ${limite}; depois disso os anúncios saem da vitrine até o pagamento. Pague em ${onde}.`]
                    : [dias <= 0 ? 'Mensalidade vence hoje' : `Mensalidade vence em ${dias} dia${dias === 1 ? '' : 's'}`, `Vale até ${ate}. Pague o Pix e anexe o comprovante em ${onde}.`];
            for (const id of await this.destinatarios(w)) {
                await NotificacaoService.emit({
                    usuarioId: id, tipo, titulo, corpo, dados: { periodo: l.id },
                    refTipo: w.grupo_id ? 'grupo' : 'mensalidade', refId: w.grupo_id ?? w.usuario_id!, grupoId: w.grupo_id,
                });
            }
            // A operadora acompanha o vencimento de cada cliente (para cobrar ou dar cortesia).
            if (tipo === 'mensalidade_vence') {
                const quem = await this.nomeDe(w);
                for (const opId of await this.operadoras()) {
                    await NotificacaoService.emit({
                        usuarioId: opId, tipo: 'mensalidade_vence_operadora', titulo: `Mensalidade de ${quem} vence em ${dias} dia${dias === 1 ? '' : 's'}`,
                        corpo: `Vale até ${ate} (${l.tipo === 'paga' ? 'pagou o último mês' : l.tipo === 'cortesia' ? 'está em cortesia' : 'está no mês de teste'}). Veja na aba Mensalidades.`,
                        dados: { periodo: l.id }, refTipo: 'mensalidade_cliente', refId: w.grupo_id ?? w.usuario_id!,
                    });
                }
            }
            enviados++;
        }
        return enviados;
    }

    /** O que a varredura diária roda, na ordem. */
    static async varrer(): Promise<{ testes: number; avisos: number }> {
        const testes = await this.iniciarTestesDeQuemJaVende();
        const avisos = await this.avisarVencimentos();
        const lancados = await this.contabilizarPagos();
        if (lancados > 0) console.log(`[Mensalidade] ${lancados} pagamento(s) lançado(s) nas Finanças do grupo da plataforma`);
        if (testes > 0 || avisos > 0) this.esquecer();
        return { testes, avisos };
    }
}
