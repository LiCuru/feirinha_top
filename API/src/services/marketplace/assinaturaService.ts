/**
 * AssinaturaService — a mensalidade de quem VENDE (D35; docs/SPRINT_COBRANCA.md).
 *
 *   • Quem paga: pessoa (plano `individual`) ou grupo (por TAMANHO: até 10
 *     membros, até 25, acima). Quem só compra nunca paga.
 *   • Como paga (2026-10-22): cobrança Pix dinâmica criada na API do banco da
 *     PLATAFORMA (assinaturaCobrancaService.ts) e confirmada pelo banco —
 *     webhook, varredura, "já caiu?" — exatamente como o pagamento de um
 *     pedido. Confirmou = `registrar` com o E2E do Pix. O operador (grant
 *     financeiro/gerenciar) registra à mão só cortesias e acertos; os
 *     comprovantes anexados pelo site são o modelo ANTIGO (ficam só para
 *     conferir o que já foi enviado).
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
import { AssinaturaVendaService } from './assinaturaVendaService';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { NotificacaoService } from './notificacaoService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { fetchUserProfiles, fetchGrupoRefs } from './marketplaceUtils';
import { ImageService } from '../content/imageService';
import { AssinaturaCobrancaService } from './assinaturaCobrancaService';

// Valores D40 (2026-08-23): avulso R$75; bandas nas proporções do D35
// (×4,8 / ×8 / ×12). Ver MONETIZACAO.md e DECISION_LOG D40.
// D71 (2026-10-24): dois preços. `valor_centavos` = TABELA (quem chega sem
// indicação); `valor_cupom_centavos` = com o cupom de uma vendedora, para
// sempre — são os valores da D40. A tabela é a D40 × 99/75 (R$ 99 no
// individual), mantendo as proporções entre as faixas.
export const PLANOS = {
    individual:   { rotulo: 'Vendedor sozinho (artesão, produtor)', valor_centavos: 9900,   valor_cupom_centavos: 7500,  membros_max: null },
    grupo_ate_10: { rotulo: 'Grupo até 10 pessoas',                 valor_centavos: 46200,  valor_cupom_centavos: 35000, membros_max: 10 },
    grupo_ate_25: { rotulo: 'Grupo até 25 pessoas',                 valor_centavos: 79200,  valor_cupom_centavos: 60000, membros_max: 25 },
    grupo_acima:  { rotulo: 'Grupo com mais de 25',                 valor_centavos: 118800, valor_cupom_centavos: 90000, membros_max: null },
} as const;
export type Plano = keyof typeof PLANOS;
export type TipoAssinatura = 'paga' | 'cortesia';
export type Situacao = 'ativa' | 'cortesia' | 'vencida' | 'nenhuma';
export type StatusComprovante = 'pendente' | 'confirmado' | 'recusado';

export interface Alvo { usuarioId?: string | null; grupoId?: string | null }

const DIA = 24 * 3600_000;

export class AssinaturaService {
    /** Gate ligado? Durante o piloto fica desligado (código existe, trava não). */
    static cobrancaAtiva(): boolean {
        return process.env.COBRANCA_ATIVA === 'true';
    }

    /** Como se paga hoje: a cobrança no banco da plataforma está disponível? (motivo para a tela quando não). */
    static pagamento(): Promise<{ disponivel: boolean; motivo: string | null }> {
        return AssinaturaCobrancaService.disponibilidade();
    }

    /**
     * D71: o preço MENSAL do alvo neste plano — tabela, ou o do cupom quando a
     * conta/grupo ganhou o desconto (preco_cupom_desde; vale para sempre, mesmo
     * que o cupom seja desativado depois).
     */
    static async precoMensal(plano: Plano, alvo: Alvo): Promise<{ tabela: number; cobrado: number; com_cupom: boolean; cupom_id: string | null }> {
        const where = this.assertAlvo(alvo);
        const row = where.usuario_id
            ? await prisma.usuario.findUnique({ where: { id: where.usuario_id }, select: { preco_cupom_desde: true, cupom_id: true } })
            : await prisma.grupo.findUnique({ where: { id: where.grupo_id! }, select: { preco_cupom_desde: true, cupom_id: true } });
        const com = !!row?.preco_cupom_desde;
        const p = PLANOS[plano];
        return { tabela: p.valor_centavos, cobrado: com ? p.valor_cupom_centavos : p.valor_centavos, com_cupom: com, cupom_id: com ? row?.cupom_id ?? null : null };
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
            pagamento: await this.pagamento(),
        };
    }

    /** Situação da pessoa + plano sugerido (o que ela veria para pagar). */
    static async resumoPessoa(usuarioId: string) {
        const preco = await this.precoMensal('individual', { usuarioId })
        return { ...(await this.statusDe({ usuarioId })), plano_sugerido: 'individual' as Plano, valor_sugerido_centavos: preco.cobrado, valor_tabela_centavos: preco.tabela, com_cupom: preco.com_cupom };
    }

    /** Situação do grupo + faixa sugerida pelos membros de hoje. */
    static async resumoGrupo(grupoId: string) {
        const membros = await this.contarMembros(grupoId);
        const plano = this.planoDoGrupo(membros);
        const preco = await this.precoMensal(plano, { grupoId });
        return { ...(await this.statusDe({ grupoId })), membros, plano_sugerido: plano, valor_sugerido_centavos: preco.cobrado, valor_tabela_centavos: preco.tabela, com_cupom: preco.com_cupom };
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
        const comoPagar = alvo.grupoId
            ? ' Pague em Configurações do grupo → Assinatura: o Pix é confirmado pelo banco na hora.'
            : ' Pague em Perfil → Configurações → Assinatura: o Pix é confirmado pelo banco na hora.';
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
        /**
         * Quem assina o AVISO. Ausente = o ator. `null` = o sistema (baixa
         * vinda do banco): `marcado_por` precisa de alguém, mas se o aviso
         * saísse em nome de quem pagou, o NotificacaoService o descartaria
         * como auto-notificação e a pessoa não leria "pagamento registrado".
         */
        notificarComo?: string | null;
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
        // D71: o preço do alvo (tabela ou cupom) é o padrão; o retrato guarda os dois.
        const preco = await this.precoMensal(input.plano, input.alvo);
        const valor = input.tipo === 'cortesia' ? 0
            : input.valorCentavos != null ? Math.max(0, Math.round(input.valorCentavos))
            : preco.cobrado * input.meses;
        const membros = where.grupo_id ? await this.contarMembros(where.grupo_id) : null;

        const row = await prisma.assinatura.create({
            data: {
                ...where, plano: input.plano, tipo: input.tipo, valor_centavos: valor,
                valor_tabela_centavos: input.tipo === 'cortesia' ? null : preco.tabela * input.meses,
                cupom_id: input.tipo === 'cortesia' ? null : preco.cupom_id,
                valido_de: validoDe, valido_ate: validoAte, membros_na_data: membros,
                pix_e2e: e2e, motivo: input.motivo?.trim().slice(0, 300) || null, marcado_por: input.atorId,
            },
        });
        console.log(`[Assinatura] ${input.tipo} ${input.plano} ${where.usuario_id ? 'usuario=' + where.usuario_id : 'grupo=' + where.grupo_id} até ${validoAte.toISOString()} por=${input.atorId}`);
        // Afiliação (2026-10-23): assinatura PAGA vira venda interna no grupo da
        // plataforma (quinhão de quem indicou). Best-effort: o pagamento já está
        // registrado; uma falha aqui não pode desfazê-lo.
        if (input.tipo === 'paga' && valor > 0) {
            try { await AssinaturaVendaService.registrar(row); }
            catch (e) { console.warn('[Assinatura] venda interna não registrada:', (e as Error).message); }
        }

        const ate = validoAte.toLocaleDateString('pt-BR');
        const titulo = input.tipo === 'cortesia' ? 'Assinatura de cortesia registrada' : 'Pagamento da assinatura registrado';
        const corpo = input.tipo === 'cortesia'
            ? `Vocês podem vender na Feirinha sem pagar até ${ate}${input.motivo ? ` (${input.motivo.trim()})` : ''}.`
            : `Recebemos o pagamento do plano "${PLANOS[input.plano].rotulo}". A assinatura vale até ${ate}.`;
        for (const alvoId of await this.destinatarios(where)) {
            await NotificacaoService.emit({ usuarioId: alvoId, tipo: 'assinatura_registrada', titulo, corpo, refTipo: where.grupo_id ? 'grupo' : 'usuario', refId: where.grupo_id ?? where.usuario_id!, grupoId: where.grupo_id, createdBy: input.notificarComo === undefined ? input.atorId : (input.notificarComo ?? undefined) });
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
                membros, plano_sugerido: planoSugerido,
                valor_sugerido_centavos: (await this.precoMensal(planoSugerido, tipoAlvo === 'u' ? { usuarioId: id } : { grupoId: id })).cobrado,
            });
        }
        // Quem vence primeiro no topo; sem assinatura por último.
        out.sort((a, b) => (a.valido_ate?.getTime() ?? Infinity) - (b.valido_ate?.getTime() ?? Infinity));
        return out;
    }

    // ── Comprovantes enviados por quem vende ─────────────────────────────────
    //
    // A pessoa (ou quem gerencia o grupo) paga o Pix e anexa o comprovante no
    // perfil / dados do grupo. Fica "pendente" até o admin financeiro conferir
    // o extrato: confirmar chama `registrar` (a linha em `assinatura` nasce
    // ali, com os valores que o operador conferiu) e liga o comprovante a ela;
    // recusar guarda o motivo e avisa quem enviou. Append-only: reenviar é uma
    // linha nova.

    /** Quem pode agir por um alvo: a própria pessoa, ou quem gerencia o grupo. */
    private static async assertPodeAgir(alvo: Alvo, userId: string): Promise<void> {
        const where = this.assertAlvo(alvo);
        if (where.usuario_id) {
            if (where.usuario_id !== userId) throw new ForbiddenError('Você só pode enviar comprovante da sua própria assinatura');
            return;
        }
        await GrupoAuthService.assertCanManage(userId, where.grupo_id!);
    }

    static async enviarComprovante(input: {
        alvo: Alvo; atorId: string; imagemId: string; meses: number;
        plano?: Plano | null; pixE2e?: string | null; observacao?: string | null;
    }) {
        await this.assertPodeAgir(input.alvo, input.atorId);
        const where = this.assertAlvo(input.alvo);
        if (!Number.isInteger(input.meses) || input.meses < 1 || input.meses > 12) throw new ValidationError('Meses: de 1 a 12');
        // Plano: pessoa é sempre individual; grupo usa a faixa de hoje se não vier.
        const plano: Plano = where.usuario_id ? 'individual'
            : (input.plano && PLANOS[input.plano] && input.plano !== 'individual') ? input.plano
            : this.planoDoGrupo(await this.contarMembros(where.grupo_id!));
        const e2e = input.pixE2e?.trim().toUpperCase() || null;
        if (e2e && !/^E[0-9A-Z]{31}$/.test(e2e)) throw new ValidationError('Identificador Pix (E2E) inválido — são 32 caracteres começando com E');
        const img = await prisma.imagem.findUnique({ where: { id: input.imagemId }, select: { id: true, uploaded_by: true } });
        if (!img || img.uploaded_by !== input.atorId) throw new NotFoundError('Arquivo do comprovante');

        const row = await prisma.assinaturaComprovante.create({
            data: {
                ...where, plano, meses: input.meses, valor_centavos: (await this.precoMensal(plano, input.alvo)).cobrado * input.meses,
                pix_e2e: e2e, observacao: input.observacao?.trim().slice(0, 300) || null,
                imagem_id: input.imagemId, enviado_por: input.atorId,
            },
        });
        console.log(`[Assinatura] comprovante enviado id=${row.id} ${where.usuario_id ? 'usuario=' + where.usuario_id : 'grupo=' + where.grupo_id} por=${input.atorId}`);

        // Avisa quem confere o caixa (grant financeiro/gerenciar).
        const quem = where.grupo_id
            ? (await fetchGrupoRefs([where.grupo_id])).get(where.grupo_id)?.nome ?? 'um grupo'
            : (await fetchUserProfiles([where.usuario_id!])).get(where.usuario_id!)?.nome ?? 'uma pessoa';
        for (const opId of await this.operadoresFinanceiro()) {
            await NotificacaoService.emit({
                usuarioId: opId, tipo: 'assinatura_comprovante_recebido',
                titulo: 'Comprovante de mensalidade para conferir',
                corpo: `${quem} enviou o comprovante do plano "${PLANOS[plano].rotulo}" (${input.meses} ${input.meses === 1 ? 'mês' : 'meses'}). Confira no Financeiro.`,
                refTipo: 'assinatura_comprovante', refId: row.id, grupoId: where.grupo_id, createdBy: input.atorId,
            });
        }
        return this.formatarComprovante(row);
    }

    /** Usuários com o grant global financeiro/gerenciar. */
    private static async operadoresFinanceiro(): Promise<string[]> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'financeiro' }, select: { id: true } }),
            prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        if (!f || !a) return [];
        const rows = await prisma.usuarioFuncionalidadeAcesso.findMany({
            where: { funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null }, select: { usuario_id: true }, distinct: ['usuario_id'],
        });
        return rows.map((r) => r.usuario_id);
    }

    private static formatarComprovante(r: {
        id: string; usuario_id: string | null; grupo_id: string | null; plano: string; meses: number; valor_centavos: number;
        pix_e2e: string | null; observacao: string | null; status: string; assinatura_id: string | null;
        decidido_em: Date | null; motivo_recusa: string | null; created_at: Date;
    }) {
        return {
            id: r.id, alvo_tipo: r.grupo_id ? 'grupo' as const : 'usuario' as const, alvo_id: r.grupo_id ?? r.usuario_id!,
            plano: r.plano, plano_rotulo: PLANOS[r.plano as Plano]?.rotulo ?? r.plano, meses: r.meses, valor_centavos: r.valor_centavos,
            pix_e2e: r.pix_e2e, observacao: r.observacao, status: r.status as StatusComprovante, assinatura_id: r.assinatura_id,
            decidido_em: r.decidido_em, motivo_recusa: r.motivo_recusa, enviado_em: r.created_at,
            arquivo_url: `/auth/assinatura/comprovantes/${r.id}/arquivo`,
        };
    }

    /** Os comprovantes de um alvo, do mais novo ao mais velho (quem envia vê os seus). */
    static async meusComprovantes(alvo: Alvo, userId: string) {
        await this.assertPodeAgir(alvo, userId);
        const where = this.assertAlvo(alvo);
        const rows = await prisma.assinaturaComprovante.findMany({
            where: where.usuario_id ? { usuario_id: where.usuario_id } : { grupo_id: where.grupo_id! },
            orderBy: { created_at: 'desc' }, take: 20,
        });
        return rows.map((r) => this.formatarComprovante(r));
    }

    /**
     * Bytes do comprovante pelo proxy autenticado. Quem lê: a pessoa dona,
     * quem gerencia o grupo, ou o operador (rota com grant — `operador`).
     */
    static async getComprovanteArquivo(id: string, userId: string, operador = false) {
        const r = await prisma.assinaturaComprovante.findUnique({ where: { id }, select: { usuario_id: true, grupo_id: true, imagem_id: true } });
        if (!r) throw new NotFoundError('Comprovante');
        if (!operador) await this.assertPodeAgir({ usuarioId: r.usuario_id, grupoId: r.grupo_id }, userId);
        console.log(`[Assinatura] comprovante servido id=${id} leitor=${userId}${operador ? ' (financeiro)' : ''}`);
        return ImageService.resolveArquivoPrivado(r.imagem_id);
    }

    /** Lista do operador — pendentes primeiro (mais antigo no topo), com nome de quem paga. */
    static async listarComprovantes(filtro: { status?: StatusComprovante | null } = {}) {
        const rows = await prisma.assinaturaComprovante.findMany({
            where: filtro.status ? { status: filtro.status } : undefined,
            orderBy: [{ created_at: 'desc' }], take: 200,
        });
        const [perfis, refs, imgs] = await Promise.all([
            fetchUserProfiles([...new Set(rows.flatMap((r) => [r.usuario_id, r.enviado_por, r.decidido_por].filter((v): v is string => !!v)))]),
            fetchGrupoRefs([...new Set(rows.map((r) => r.grupo_id).filter((v): v is string => !!v))]),
            prisma.imagem.findMany({ where: { id: { in: rows.map((r) => r.imagem_id) } }, select: { id: true, mime_type: true } }),
        ]);
        const mime = new Map(imgs.map((i) => [i.id, (i.mime_type ?? '').toLowerCase()]));
        const out = rows.map((r) => ({
            ...this.formatarComprovante(r),
            alvo: r.grupo_id
                ? { tipo: 'grupo' as const, id: r.grupo_id, nome: refs.get(r.grupo_id)?.nome ?? null, slug: refs.get(r.grupo_id)?.username_slug ?? null }
                : { tipo: 'usuario' as const, id: r.usuario_id!, nome: perfis.get(r.usuario_id!)?.nome ?? null, slug: perfis.get(r.usuario_id!)?.username_slug ?? null },
            enviado_por: perfis.get(r.enviado_por)?.nome ?? perfis.get(r.enviado_por)?.username_slug ?? null,
            decidido_por: r.decidido_por ? (perfis.get(r.decidido_por)?.nome ?? perfis.get(r.decidido_por)?.username_slug ?? null) : null,
            is_pdf: mime.get(r.imagem_id) === 'application/pdf',
        }));
        // Pendentes primeiro, e entre eles o mais antigo no topo (fila).
        const peso = (s: string) => (s === 'pendente' ? 0 : 1);
        out.sort((a, b) => peso(a.status) - peso(b.status) || (a.status === 'pendente'
            ? a.enviado_em.getTime() - b.enviado_em.getTime()
            : b.enviado_em.getTime() - a.enviado_em.getTime()));
        return out;
    }

    /**
     * O operador conferiu o extrato: registra a assinatura (com o que ele
     * conferiu — pode ajustar plano/meses/valor/E2E) e liga o comprovante.
     */
    static async confirmarComprovante(id: string, operadorId: string, ajuste: {
        plano?: Plano | null; meses?: number | null; valorCentavos?: number | null; pixE2e?: string | null; motivo?: string | null;
    } = {}) {
        const r = await prisma.assinaturaComprovante.findUnique({ where: { id } });
        if (!r) throw new NotFoundError('Comprovante');
        if (r.status !== 'pendente') throw new ValidationError(`Este comprovante já foi ${r.status}`);
        const assinatura = await this.registrar({
            alvo: { usuarioId: r.usuario_id, grupoId: r.grupo_id },
            plano: (ajuste.plano ?? r.plano) as Plano, tipo: 'paga', meses: ajuste.meses ?? r.meses,
            valorCentavos: ajuste.valorCentavos ?? r.valor_centavos, pixE2e: ajuste.pixE2e ?? r.pix_e2e,
            motivo: ajuste.motivo ?? (r.observacao ? `comprovante: ${r.observacao}` : 'comprovante enviado pelo site'), atorId: operadorId,
        });
        const upd = await prisma.assinaturaComprovante.update({
            where: { id },
            data: { status: 'confirmado', assinatura_id: assinatura.id, decidido_por: operadorId, decidido_em: new Date() },
        });
        return { comprovante: this.formatarComprovante(upd), assinatura };
    }

    /** Não bateu com o extrato: recusa com motivo e avisa quem enviou. */
    static async recusarComprovante(id: string, operadorId: string, motivo: string) {
        const m = motivo?.trim();
        if (!m) throw new ValidationError('Diga o motivo da recusa — a pessoa vai ler');
        const r = await prisma.assinaturaComprovante.findUnique({ where: { id } });
        if (!r) throw new NotFoundError('Comprovante');
        if (r.status !== 'pendente') throw new ValidationError(`Este comprovante já foi ${r.status}`);
        const upd = await prisma.assinaturaComprovante.update({
            where: { id }, data: { status: 'recusado', motivo_recusa: m.slice(0, 300), decidido_por: operadorId, decidido_em: new Date() },
        });
        const where = { usuario_id: r.usuario_id, grupo_id: r.grupo_id };
        const destinos = new Set([r.enviado_por, ...(await this.destinatarios(where))]);
        for (const alvoId of destinos) {
            await NotificacaoService.emit({
                usuarioId: alvoId, tipo: 'assinatura_comprovante_recusado',
                titulo: 'Comprovante da mensalidade não conferiu',
                corpo: `O comprovante enviado não foi aceito: ${m}. Confira o pagamento e envie de novo.`,
                refTipo: where.grupo_id ? 'grupo' : 'usuario', refId: where.grupo_id ?? where.usuario_id!, grupoId: where.grupo_id, createdBy: operadorId,
            });
        }
        return this.formatarComprovante(upd);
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
            const comoPagar = where.grupo_id ? ' Pague em Configurações do grupo → Assinatura.' : ' Pague em Perfil → Configurações → Assinatura.';
            const [titulo, corpo] = tipo === 'assinatura_vencida'
                ? ['Assinatura vencida', `A assinatura venceu em ${ate}. Os anúncios no ar continuam; para publicar novos, renove.${comoPagar}`]
                : [`Assinatura vence em ${dias} dia${dias === 1 ? '' : 's'}`, `Vale até ${ate}. Renove para continuar publicando sem interrupção.${comoPagar}`];
            for (const alvoId of await this.destinatarios(where)) {
                await NotificacaoService.emit({ usuarioId: alvoId, tipo, titulo, corpo, refTipo: where.grupo_id ? 'grupo' : 'usuario', refId, grupoId: where.grupo_id });
            }
            enviados++;
        }
        return enviados;
    }
}
