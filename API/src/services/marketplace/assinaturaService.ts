/**
 * AssinaturaService — a mensalidade de quem VENDE (D35; docs/SPRINT_COBRANCA.md).
 *
 *   • Quem paga: pessoa (plano `individual`) ou grupo (por TAMANHO: até 10
 *     membros, até 25, acima). Quem só compra nunca paga.
 *   • Como paga: Pix manual para a chave do CNPJ da plataforma; um operador
 *     (grant financeiro/gerenciar) registra o pagamento aqui. Sem PSP, sem
 *     split — mesmo modelo do comprovante do comprador: quem tem o dinheiro na
 *     conta confirma.
 *   • Append-only: cada pagamento ou cortesia é uma linha com período.
 *     "Vencida" é DERIVADO (última linha com valido_ate < agora), nunca gravado.
 *   • Um gate só: anunciar / publicar pelo grupo (`exigirAtiva`), atrás de
 *     `COBRANCA_ATIVA=true`. Vencida = aviso + gate; anúncio no ar nunca cai.
 *   • Plano por tamanho, nunca por volume. Membro = criador + grants ativos e
 *     aceitos (distintos). A faixa é sugerida pelo sistema e confirmada pelo
 *     operador ao registrar; vale até o vencimento (o grupo crescer no meio
 *     do período não muda nada — ajusta-se na renovação).
 */
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { NotificacaoService } from './notificacaoService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { fetchUserProfiles, fetchGrupoRefs } from './marketplaceUtils';

export const PLANOS = {
    individual:   { rotulo: 'Vendedor sozinho (artesão, produtor)', valor_centavos: 2500,  membros_max: null },
    grupo_ate_10: { rotulo: 'Grupo até 10 pessoas',                 valor_centavos: 12000, membros_max: 10 },
    grupo_ate_25: { rotulo: 'Grupo até 25 pessoas',                 valor_centavos: 20000, membros_max: 25 },
    grupo_acima:  { rotulo: 'Grupo com mais de 25',                 valor_centavos: 30000, membros_max: null },
} as const;
export type Plano = keyof typeof PLANOS;
export type TipoAssinatura = 'paga' | 'cortesia';
export type Situacao = 'ativa' | 'cortesia' | 'vencida' | 'nenhuma';

export interface Alvo { usuarioId?: string | null; grupoId?: string | null }

const DIA = 24 * 3600_000;

export class AssinaturaService {
    /** Gate ligado? Durante o piloto fica desligado (código existe, trava não). */
    static cobrancaAtiva(): boolean {
        return process.env.COBRANCA_ATIVA === 'true';
    }

    /** Chave Pix da plataforma (o que a tela mostra para pagar). */
    static dadosPix(): { chave: string | null; nome: string | null } {
        return { chave: process.env.COBRANCA_PIX_CHAVE?.trim() || null, nome: process.env.COBRANCA_PIX_NOME?.trim() || null };
    }

    static planoDoGrupo(membros: number): Plano {
        if (membros <= 10) return 'grupo_ate_10';
        if (membros <= 25) return 'grupo_ate_25';
        return 'grupo_acima';
    }

    /** Membros = criador + pessoas com grant ativo e aceito (distintas). */
    static async contarMembros(grupoId: string): Promise<number> {
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (!g) throw new NotFoundError('Grupo');
        const rows = await prisma.grupoUsuarioFuncionalidadeAcesso.findMany({
            where: { grupo_id: grupoId, deleted_at: null, accepted_at: { not: null } },
            select: { usuario_id: true }, distinct: ['usuario_id'],
        });
        const ids = new Set(rows.map((r) => r.usuario_id));
        if (g.created_by) ids.add(g.created_by);
        return ids.size;
    }

    private static assertAlvo(alvo: Alvo): { usuario_id: string | null; grupo_id: string | null } {
        if (!!alvo.usuarioId === !!alvo.grupoId) throw new ValidationError('Informe usuário OU grupo');
        return { usuario_id: alvo.usuarioId ?? null, grupo_id: alvo.grupoId ?? null };
    }

    /** Última linha do alvo (a que decide a situação). */
    static async ultima(alvo: Alvo) {
        const where = this.assertAlvo(alvo);
        return prisma.assinatura.findFirst({
            where: where.usuario_id ? { usuario_id: where.usuario_id } : { grupo_id: where.grupo_id! },
            orderBy: { valido_ate: 'desc' },
        });
    }

    /** Situação derivada da última linha. */
    static async statusDe(alvo: Alvo) {
        const u = await this.ultima(alvo);
        const agora = new Date();
        const situacao: Situacao = !u ? 'nenhuma' : u.valido_ate < agora ? 'vencida' : u.tipo === 'cortesia' ? 'cortesia' : 'ativa';
        const diasRestantes = u ? Math.ceil((u.valido_ate.getTime() - agora.getTime()) / DIA) : null;
        return {
            situacao,
            plano: (u?.plano as Plano | undefined) ?? null,
            plano_rotulo: u ? PLANOS[u.plano as Plano]?.rotulo ?? u.plano : null,
            tipo: (u?.tipo as TipoAssinatura | undefined) ?? null,
            valido_ate: u?.valido_ate ?? null,
            dias_restantes: diasRestantes,
            valor_centavos: u?.valor_centavos ?? null,
            cobranca_ativa: this.cobrancaAtiva(),
            pix: this.dadosPix(),
        };
    }

    /** Situação da pessoa + plano sugerido (o que ela veria para pagar). */
    static async resumoPessoa(usuarioId: string) {
        return { ...(await this.statusDe({ usuarioId })), plano_sugerido: 'individual' as Plano, valor_sugerido_centavos: PLANOS.individual.valor_centavos };
    }

    /** Situação do grupo + faixa sugerida pelos membros de hoje. */
    static async resumoGrupo(grupoId: string) {
        const membros = await this.contarMembros(grupoId);
        const plano = this.planoDoGrupo(membros);
        return { ...(await this.statusDe({ grupoId })), membros, plano_sugerido: plano, valor_sugerido_centavos: PLANOS[plano].valor_centavos };
    }

    /**
     * O gate. No-op com COBRANCA_ATIVA ≠ true. Cortesia passa. Vencida/nenhuma
     * lançam ValidationError com a frase certa — é o que o front mostra inline.
     */
    static async exigirAtiva(alvo: Alvo): Promise<void> {
        if (!this.cobrancaAtiva()) return;
        const s = await this.statusDe(alvo);
        if (s.situacao === 'ativa' || s.situacao === 'cortesia') return;
        const quem = alvo.grupoId ? 'Este grupo' : 'Você';
        const pix = this.dadosPix();
        const comoPagar = pix.chave ? ` Pague no Pix ${pix.chave}${pix.nome ? ` (${pix.nome})` : ''} e avise a plataforma.` : '';
        if (s.situacao === 'vencida') {
            const quando = s.valido_ate!.toLocaleDateString('pt-BR');
            throw new ValidationError(`${quem === 'Você' ? 'Sua' : 'A'} assinatura ${quem === 'Você' ? '' : 'deste grupo '}venceu em ${quando} — renove para publicar anúncios novos. Os anúncios no ar continuam.${comoPagar}`);
        }
        throw new ValidationError(`${quem} ainda não tem assinatura — é uma mensalidade fixa, sem comissão por venda.${comoPagar}`);
    }

    /**
     * Registra pagamento ou cortesia (linha nova). `valido_de` = o maior entre
     * agora e o fim da vigente — renovar antes não perde dias. Notifica o
     * alvo: a pessoa, ou o criador + quem gerencia o grupo.
     */
    static async registrar(input: {
        alvo: Alvo; plano: Plano; tipo: TipoAssinatura; meses: number;
        valorCentavos?: number | null; pixE2e?: string | null; motivo?: string | null; atorId: string;
    }) {
        const where = this.assertAlvo(input.alvo);
        if (!PLANOS[input.plano]) throw new ValidationError('Plano inválido');
        if (where.usuario_id && input.plano !== 'individual') throw new ValidationError('Pessoa só tem o plano individual');
        if (where.grupo_id && input.plano === 'individual') throw new ValidationError('Grupo não usa o plano individual');
        if (!Number.isInteger(input.meses) || input.meses < 1 || input.meses > 12) throw new ValidationError('Meses: de 1 a 12');
        if (where.usuario_id && !(await prisma.usuario.findUnique({ where: { id: where.usuario_id }, select: { id: true } }))) throw new NotFoundError('Usuário');
        if (where.grupo_id && !(await prisma.grupo.findUnique({ where: { id: where.grupo_id }, select: { id: true } }))) throw new NotFoundError('Grupo');

        const e2e = input.pixE2e?.trim().toUpperCase() || null;
        if (e2e) {
            if (!/^E[0-9A-Z]{31}$/.test(e2e)) throw new ValidationError('Identificador Pix (E2E) inválido — são 32 caracteres começando com E');
            if (await prisma.assinatura.findFirst({ where: { pix_e2e: e2e }, select: { id: true } })) throw new ValidationError('Este identificador Pix já foi usado em outra assinatura');
        }
        const agora = new Date();
        const vigente = await this.ultima(input.alvo);
        const validoDe = vigente && vigente.valido_ate > agora ? vigente.valido_ate : agora;
        const validoAte = new Date(validoDe);
        validoAte.setMonth(validoAte.getMonth() + input.meses);
        // Valor: cortesia = 0; paga = informado (o operador pode registrar o
        // "anual = 10× o mensal") ou o preço de tabela × meses.
        const valor = input.tipo === 'cortesia' ? 0
            : input.valorCentavos != null ? Math.max(0, Math.round(input.valorCentavos))
            : PLANOS[input.plano].valor_centavos * input.meses;
        const membros = where.grupo_id ? await this.contarMembros(where.grupo_id) : null;

        const row = await prisma.assinatura.create({
            data: {
                ...where, plano: input.plano, tipo: input.tipo, valor_centavos: valor,
                valido_de: validoDe, valido_ate: validoAte, membros_na_data: membros,
                pix_e2e: e2e, motivo: input.motivo?.trim().slice(0, 300) || null, marcado_por: input.atorId,
            },
        });
        console.log(`[Assinatura] ${input.tipo} ${input.plano} ${where.usuario_id ? 'usuario=' + where.usuario_id : 'grupo=' + where.grupo_id} até ${validoAte.toISOString()} por=${input.atorId}`);

        const ate = validoAte.toLocaleDateString('pt-BR');
        const titulo = input.tipo === 'cortesia' ? 'Assinatura de cortesia registrada' : 'Pagamento da assinatura registrado';
        const corpo = input.tipo === 'cortesia'
            ? `Vocês podem vender na Feirinha sem pagar até ${ate}${input.motivo ? ` (${input.motivo.trim()})` : ''}.`
            : `Recebemos o pagamento do plano "${PLANOS[input.plano].rotulo}". A assinatura vale até ${ate}.`;
        for (const alvoId of await this.destinatarios(where)) {
            await NotificacaoService.emit({ usuarioId: alvoId, tipo: 'assinatura_registrada', titulo, corpo, refTipo: where.grupo_id ? 'grupo' : 'usuario', refId: where.grupo_id ?? where.usuario_id!, createdBy: input.atorId });
        }
        return row;
    }

    /** Quem recebe avisos de assinatura: a pessoa, ou criador + gestores do grupo. */
    private static async destinatarios(where: { usuario_id: string | null; grupo_id: string | null }): Promise<string[]> {
        if (where.usuario_id) return [where.usuario_id];
        return GrupoAuthService.usuariosComGrant(where.grupo_id!, 'perfil', 'gerenciar');
    }

    /** Histórico (todas as linhas) de um alvo. */
    static async historico(alvo: Alvo) {
        const where = this.assertAlvo(alvo);
        return prisma.assinatura.findMany({
            where: where.usuario_id ? { usuario_id: where.usuario_id } : { grupo_id: where.grupo_id! },
            orderBy: { valido_ate: 'desc' },
        });
    }

    /**
     * Lista do operador: todo alvo que já teve assinatura + todo vendedor
     * aprovado / grupo autorizado a vender (mesmo sem linha — são os que
     * deveriam pagar), com situação derivada e faixa sugerida.
     */
    static async listar(filtro: { situacao?: Situacao | null } = {}) {
        const [linhas, vendedores, grupos] = await Promise.all([
            prisma.assinatura.findMany({ orderBy: { valido_ate: 'desc' } }),
            prisma.usuarioVendedorAutorizacao.findMany({ where: { status: 'aprovada' }, select: { usuario_id: true }, distinct: ['usuario_id'] }),
            prisma.grupoVendedorAutorizacao.findMany({ where: { status: 'aprovada' }, select: { grupo_id: true }, distinct: ['grupo_id'] }),
        ]);
        const ultimaPor = new Map<string, typeof linhas[number]>();
        for (const l of linhas) {
            const k = l.usuario_id ? `u:${l.usuario_id}` : `g:${l.grupo_id}`;
            if (!ultimaPor.has(k)) ultimaPor.set(k, l); // já vem ordenado por valido_ate desc
        }
        const chaves = new Set<string>([...ultimaPor.keys(), ...vendedores.map((v) => `u:${v.usuario_id}`), ...grupos.map((g) => `g:${g.grupo_id}`)]);
        const agora = new Date();
        const ids = [...chaves].map((k) => k.split(':'));
        const [perfis, refs] = await Promise.all([
            fetchUserProfiles(ids.filter(([t]) => t === 'u').map(([, id]) => id)),
            fetchGrupoRefs(ids.filter(([t]) => t === 'g').map(([, id]) => id)),
        ]);
        const out = [];
        for (const k of chaves) {
            const [tipoAlvo, id] = k.split(':');
            const u = ultimaPor.get(k) ?? null;
            const situacao: Situacao = !u ? 'nenhuma' : u.valido_ate < agora ? 'vencida' : u.tipo === 'cortesia' ? 'cortesia' : 'ativa';
            if (filtro.situacao && situacao !== filtro.situacao) continue;
            const membros = tipoAlvo === 'g' ? await this.contarMembros(id).catch(() => 0) : null;
            const planoSugerido: Plano = tipoAlvo === 'g' ? this.planoDoGrupo(membros ?? 0) : 'individual';
            out.push({
                alvo: tipoAlvo === 'u'
                    ? { tipo: 'usuario' as const, id, nome: perfis.get(id)?.nome ?? null, slug: perfis.get(id)?.username_slug ?? null }
                    : { tipo: 'grupo' as const, id, nome: refs.get(id)?.nome ?? null, slug: refs.get(id)?.username_slug ?? null },
                situacao, plano: u?.plano ?? null, tipo: u?.tipo ?? null, valido_ate: u?.valido_ate ?? null,
                dias_restantes: u ? Math.ceil((u.valido_ate.getTime() - agora.getTime()) / DIA) : null,
                membros, plano_sugerido: planoSugerido, valor_sugerido_centavos: PLANOS[planoSugerido].valor_centavos,
            });
        }
        // Quem vence primeiro no topo; sem assinatura por último.
        out.sort((a, b) => (a.valido_ate?.getTime() ?? Infinity) - (b.valido_ate?.getTime() ?? Infinity));
        return out;
    }

    /**
     * Varredura diária: aviso 7 dias antes do vencimento e no dia — uma vez
     * cada (dedupe pela tabela de notificação, tipo + ref nas últimas 20 h).
     * Só com COBRANCA_ATIVA: sem gate, vencer não muda nada para ninguém.
     */
    static async avisarVencimentos(): Promise<number> {
        if (!this.cobrancaAtiva()) return 0;
        const agora = new Date();
        const linhas = await prisma.assinatura.findMany({
            where: { valido_ate: { gte: new Date(agora.getTime() - DIA), lte: new Date(agora.getTime() + 8 * DIA) } },
        });
        let enviados = 0;
        for (const l of linhas) {
            const where = { usuario_id: l.usuario_id, grupo_id: l.grupo_id };
            // Só a ÚLTIMA linha do alvo conta (renovou = não avisa).
            const ultima = await this.ultima({ usuarioId: l.usuario_id, grupoId: l.grupo_id });
            if (!ultima || ultima.id !== l.id) continue;
            const dias = Math.ceil((l.valido_ate.getTime() - agora.getTime()) / DIA);
            const tipo = dias <= 0 ? 'assinatura_vencida' : dias <= 7 ? 'assinatura_vence' : null;
            if (!tipo) continue;
            const refId = where.grupo_id ?? where.usuario_id!;
            const ja = await prisma.notificacao.findFirst({ where: { tipo, ref_id: refId, created_at: { gte: new Date(agora.getTime() - 20 * 3600_000) } }, select: { id: true } });
            if (ja) continue;
            const ate = l.valido_ate.toLocaleDateString('pt-BR');
            const pix = this.dadosPix();
            const comoPagar = pix.chave ? ` Pix: ${pix.chave}.` : '';
            const [titulo, corpo] = tipo === 'assinatura_vencida'
                ? ['Assinatura vencida', `A assinatura venceu em ${ate}. Os anúncios no ar continuam; para publicar novos, renove.${comoPagar}`]
                : [`Assinatura vence em ${dias} dia${dias === 1 ? '' : 's'}`, `Vale até ${ate}. Renove para continuar publicando sem interrupção.${comoPagar}`];
            for (const alvoId of await this.destinatarios(where)) {
                await NotificacaoService.emit({ usuarioId: alvoId, tipo, titulo, corpo, refTipo: where.grupo_id ? 'grupo' : 'usuario', refId });
            }
            enviados++;
        }
        return enviados;
    }
}
