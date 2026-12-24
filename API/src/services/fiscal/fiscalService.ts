// src/services/fiscal/fiscalService.ts
//
// Cadastro fiscal do vendedor e regra da nota no pedido.
//
// Pergunta do cadastro: "qual destes você tem?" — nunca "você emite nota?"
// (pergunta jurídica que o vendedor não sabe responder). O perfil fiscal é
// DERIVADO dos documentos e decide a trava da nota no pedido:
//
//   nao_contribuinte    só CPF. Desde a D161 (2026-12-20) NÃO é mais aceito
//                       no cadastro: é o valor de quem ainda não respondeu
//                       (e de cadastros antigos, tratados como não respondidos)
//   mei_dispensado_pf   CNPJ + MEI — dispensado para pessoa física; obrigado
//                       se o comprador pedir ou for CNPJ; obrigado nos Correios
//   produtor_ie         Inscrição Estadual de produtor rural, sem CNPJ — NFP-e
//                       em regra; dispensa estadual na venda a PF é a flag
//                       FISCAL_PRODUTOR_IE_DISPENSA_PF (resposta do contador)
//   obrigado_sempre     CNPJ (coop, empresa, agroindústria) — toda venda
//
// A trava segue a OBRIGAÇÃO, não o canal de entrega: acontece no clique de
// "entregue" (local/retirada) ou "postado" (Correios), dentro de
// CompraService.marcarEntregue — nunca no pagamento nem na entrega física.
// A plataforma não emite nota, não calcula imposto, não pede credencial da
// SEFAZ; só registra a chave (44 dígitos) e/ou o arquivo da nota emitida fora.
// Base: LC 214/2025 art. 22; docs/NOTA_FISCAL.md; docs/PLANO_NOTA_FISCAL_E_COMPRA_POR_GRUPO.md.

import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { isValidCnpj, isValidIE, isUF, somenteDigitos, formatarCnpj, mascararCpf } from './documentos';
import { origemDoDono } from '../marketplace/marketplaceUtils';

export const PERFIS_FISCAIS = ['nao_contribuinte', 'mei_dispensado_pf', 'produtor_ie', 'obrigado_sempre'] as const;
export type PerfilFiscal = (typeof PERFIS_FISCAIS)[number];

export function isPerfilFiscal(s: string | null | undefined): s is PerfilFiscal {
    return (PERFIS_FISCAIS as readonly string[]).includes(s ?? '');
}

export interface DocumentosFiscais {
    cnpj?: string | null;
    mei?: boolean | null;
    inscricaoEstadual?: string | null;
    inscricaoEstadualUf?: string | null;
    razaoSocial?: string | null;
}

export interface IdentidadeFiscalPublica {
    perfil_fiscal: string;
    /** "CNPJ 11.222.333/0001-81" | null — CPF (mascarado) e CNPJ de MEI só com `moderacao`. */
    documento_exibicao: string | null;
    razao_social: string | null;
}

export type MotivoNota = 'correios' | 'perfil' | 'solicitada' | 'comprador_cnpj' | null;

export class FiscalService {
    /** Perfil a partir dos documentos — puro, sem banco. */
    static derivarPerfil(d: DocumentosFiscais): PerfilFiscal {
        const cnpj = somenteDigitos(d.cnpj);
        const ie = somenteDigitos(d.inscricaoEstadual);
        if (cnpj) return d.mei ? 'mei_dispensado_pf' : 'obrigado_sempre';
        if (ie) return 'produtor_ie';
        return 'nao_contribuinte';
    }

    /**
     * Valida e normaliza os documentos. Devolve os campos prontos para gravar
     * (só dígitos, UF maiúscula) ou lança com a mensagem para o usuário.
     */
    static normalizarDocumentos(d: DocumentosFiscais): {
        cnpj: string | null; mei: boolean | null; inscricao_estadual: string | null;
        inscricao_estadual_uf: string | null; razao_social: string | null; perfil_fiscal: PerfilFiscal;
    } {
        const cnpj = somenteDigitos(d.cnpj) || null;
        const ie = somenteDigitos(d.inscricaoEstadual) || null;
        const uf = (d.inscricaoEstadualUf ?? '').trim().toUpperCase() || null;
        const razao = (d.razaoSocial ?? '').trim() || null;
        const mei = d.mei == null ? null : Boolean(d.mei);
        const erros: string[] = [];
        if (cnpj && !isValidCnpj(cnpj)) erros.push('CNPJ inválido');
        if (cnpj && !razao) erros.push('Informe a razão social do CNPJ');
        if (razao && razao.length > 120) erros.push('Razão social: até 120 caracteres');
        if (mei && !cnpj) erros.push('MEI exige o CNPJ');
        if (ie && !uf) erros.push('Informe a UF da Inscrição Estadual');
        if (ie && uf && !isUF(uf)) erros.push('UF inválida');
        if (ie && uf && isUF(uf) && !isValidIE(uf, ie)) erros.push('Inscrição Estadual inválida');
        if (uf && !ie) erros.push('Informe a Inscrição Estadual');
        if (erros.length) throw new ValidationError(erros.join('; '));
        return {
            cnpj,
            mei: cnpj ? Boolean(mei) : null,
            inscricao_estadual: ie,
            inscricao_estadual_uf: ie ? uf : null,
            razao_social: cnpj ? razao : null,
            perfil_fiscal: this.derivarPerfil({ cnpj, mei, inscricaoEstadual: ie }),
        };
    }

    /** Produtor com IE vendendo a PF: dispensa estadual confirmada? (resposta do contador, por env). */
    static produtorIeDispensadoPf(): boolean {
        return process.env.FISCAL_PRODUTOR_IE_DISPENSA_PF === 'true';
    }

    /**
     * A nota é obrigatória para este pedido? Puro: recebe o snapshot gravado
     * na venda. `compradorCnpj` = compra em nome de grupo (frente C).
     */
    static motivoNota(args: {
        vendedorPerfil: string | null | undefined;
        freteMetodo: string | null | undefined;
        compradorCnpj: boolean;
        solicitada: boolean;
    }): MotivoNota {
        const perfil = isPerfilFiscal(args.vendedorPerfil) ? args.vendedorPerfil : 'nao_contribuinte';
        // Comprador CNPJ: a nota é obrigatória SEMPRE, antes de qualquer outra
        // regra — inclusive do atalho do informal. O checkout já recusa item
        // de vendedor informal em compra de grupo; se um pedido assim existir
        // (snapshot trocado, dado antigo), a baixa trava até a NF-e, nunca
        // "entrega sem nota" a uma empresa.
        if (args.compradorCnpj) return 'comprador_cnpj';
        // Despacho: a etiqueta só sai com a chave da nota (D158), qualquer
        // que seja o perfil de quem vende. Vem antes do atalho do informal.
        if (args.freteMetodo === 'correios') return 'correios';
        if (perfil === 'nao_contribuinte') return null; // entrega em mãos e retirada: não tem como emitir, nada a exigir
        if (perfil === 'obrigado_sempre') return 'perfil';
        if (perfil === 'produtor_ie' && !this.produtorIeDispensadoPf()) return 'perfil';
        if (args.solicitada) return 'solicitada';
        return null;
    }

    static notaObrigatoria(args: Parameters<typeof FiscalService.motivoNota>[0]): boolean {
        return this.motivoNota(args) !== null;
    }

    /** Modelo exigido na chave: comprador CNPJ precisa de NF-e (55); NFC-e (65) é de consumidor final. */
    static modeloExigido(compradorCnpj: boolean): '55' | null {
        return compradorCnpj ? '55' : null;
    }

    /** O comprador pode PEDIR nota (perfis dispensados)? */
    static podeSolicitarNota(vendedorPerfil: string | null | undefined): boolean {
        return vendedorPerfil === 'mei_dispensado_pf' || (vendedorPerfil === 'produtor_ie' && this.produtorIeDispensadoPf());
    }

    /**
     * Texto do AVISO (2026-09-26: aviso sem trava). A plataforma informa que a
     * lei exige a nota nesta venda e registra que avisou; ela não bloqueia
     * postagem nem entrega — quem emite, e responde, é o vendedor.
     */
    static mensagemNota(motivo: MotivoNota): string {
        switch (motivo) {
            case 'correios': return 'Despacho: a etiqueta só é gerada com a nota fiscal — anexe a chave de 44 dígitos';
            case 'solicitada': return 'O comprador pediu nota fiscal — anexe a chave ou o arquivo';
            case 'comprador_cnpj': return 'Compra em nome de empresa: a lei exige NF-e (modelo 55) nesta venda — anexe a chave ou o arquivo';
            case 'perfil': return 'A lei exige nota fiscal nesta venda — anexe a chave ou o arquivo';
            default: return '';
        }
    }

    // ── Com banco ────────────────────────────────────────────────────────────

    /**
     * O cadastro fiscal está respondido? (D161, 2026-12-20) Só com um
     * documento que emite nota: MEI, CNPJ ou Inscrição Estadual. "Só CPF"
     * deixou de ser resposta aceita: quem tinha respondido assim volta a ser
     * tratado como quem ainda não respondeu, e precisa escolher uma das
     * opções para continuar vendendo.
     */
    static respondido(row: { perfil_fiscal?: string | null; perfil_fiscal_em?: Date | null } | null | undefined): boolean {
        return !!row?.perfil_fiscal_em && !!row.perfil_fiscal && row.perfil_fiscal !== 'nao_contribuinte';
    }

    /** O gate de cadastro pode ser desligado em dev (default: exigido) — mesmo padrão de MARKETPLACE_EXIGIR_VENDEDOR_APROVADO. */
    static cadastroExigido(): boolean {
        return process.env.FISCAL_EXIGIR_CADASTRO !== 'false';
    }

    /** Fim do período de grace (FISCAL_GRACE_ATE=YYYY-MM-DD) ou null. */
    static graceAte(): Date | null {
        const raw = (process.env.FISCAL_GRACE_ATE ?? '').trim();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
        const d = new Date(`${raw}T23:59:59.999-03:00`);
        return Number.isNaN(d.getTime()) ? null : d;
    }

    /**
     * Grava o cadastro fiscal de um usuário OU de um grupo: valida e normaliza
     * os documentos, deriva o perfil e registra uma linha no histórico
     * append-only (snapshot = documentos crus). Unicidade de CNPJ/IE/CPF é dos
     * índices parciais do banco — a violação vira ValidationError legível.
     */
    static async atualizarCadastro(
        alvo: { usuarioId?: string | null; grupoId?: string | null },
        docs: DocumentosFiscais,
        atorId: string,
        ip: string | null = null,
    ) {
        if (!!alvo.usuarioId === !!alvo.grupoId) throw new ValidationError('Informe usuário OU grupo');
        const norm = this.normalizarDocumentos(docs);
        // D161: não se vende mais só com CPF. Sem MEI, CNPJ nem Inscrição
        // Estadual não há o que gravar.
        if (norm.perfil_fiscal === 'nao_contribuinte') {
            throw new ValidationError('Para vender na feirinha é preciso ter MEI, CNPJ ou Inscrição Estadual de produtor rural. Não é possível vender só com o CPF');
        }
        const snapshot = {
            cnpj: norm.cnpj, razao_social: norm.razao_social, mei: norm.mei,
            inscricao_estadual: norm.inscricao_estadual, inscricao_estadual_uf: norm.inscricao_estadual_uf,
        };
        try {
            await prisma.$transaction(async (tx) => {
                const agora = new Date();
                if (alvo.usuarioId) {
                    const atual = await tx.usuario.findUnique({ where: { id: alvo.usuarioId }, select: { perfil_fiscal: true, perfil_fiscal_em: true } });
                    if (!atual) throw new NotFoundError('Usuário');
                    await tx.usuario.update({ where: { id: alvo.usuarioId }, data: { ...norm, perfil_fiscal_em: agora } });
                    await tx.cadastroFiscalHistorico.create({
                        data: {
                            usuario_id: alvo.usuarioId,
                            de_perfil: atual.perfil_fiscal_em ? atual.perfil_fiscal : null,
                            para_perfil: norm.perfil_fiscal,
                            snapshot, alterado_por: atorId, ip,
                        },
                    });
                } else {
                    const atual = await tx.grupo.findUnique({ where: { id: alvo.grupoId! }, select: { perfil_fiscal: true, perfil_fiscal_em: true } });
                    if (!atual) throw new NotFoundError('Grupo');
                    await tx.grupo.update({ where: { id: alvo.grupoId! }, data: { ...norm, perfil_fiscal_em: agora } });
                    await tx.cadastroFiscalHistorico.create({
                        data: {
                            grupo_id: alvo.grupoId!,
                            de_perfil: atual.perfil_fiscal_em ? atual.perfil_fiscal : null,
                            para_perfil: norm.perfil_fiscal,
                            snapshot, alterado_por: atorId, ip,
                        },
                    });
                }
            });
        } catch (e) {
            if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
                const alvoStr = String((e.meta as any)?.target ?? '');
                const campo = /cnpj/.test(alvoStr) ? 'CNPJ' : /ie|inscricao/.test(alvoStr) ? 'Inscrição Estadual' : 'Documento';
                throw new ValidationError(`${campo} já cadastrado em outra conta`);
            }
            throw e;
        }
        return this.getCadastro(alvo, { cru: true });
    }

    /**
     * Cadastro fiscal de um alvo. `cru: true` devolve os documentos inteiros
     * (dono/gestor); senão mascarados (CNPJ formatado é público; IE parcial).
     */
    static async getCadastro(alvo: { usuarioId?: string | null; grupoId?: string | null }, opts: { cru?: boolean } = {}) {
        const select = {
            cnpj: true, razao_social: true, mei: true, inscricao_estadual: true,
            inscricao_estadual_uf: true, perfil_fiscal: true, perfil_fiscal_em: true,
        } as const;
        const row = alvo.usuarioId
            ? await prisma.usuario.findUnique({ where: { id: alvo.usuarioId }, select })
            : await prisma.grupo.findUnique({ where: { id: alvo.grupoId! }, select });
        if (!row) throw new NotFoundError(alvo.usuarioId ? 'Usuário' : 'Grupo');
        const ie = row.inscricao_estadual;
        return {
            perfil_fiscal: row.perfil_fiscal,
            perfil_fiscal_em: row.perfil_fiscal_em,
            respondido: this.respondido(row),
            cnpj: row.cnpj ? formatarCnpj(row.cnpj) : null,
            razao_social: row.razao_social,
            mei: row.mei,
            inscricao_estadual: ie ? (opts.cru ? ie : `${'*'.repeat(Math.max(ie.length - 4, 0))}${ie.slice(-4)}`) : null,
            inscricao_estadual_uf: row.inscricao_estadual_uf,
            grace_ate: this.graceAte(),
            cadastro_exigido: this.cadastroExigido(),
        };
    }

    /**
     * Exige que o alvo tenha respondido o cadastro fiscal. Passa quando:
     *   - o gate está desligado (FISCAL_EXIGIR_CADASTRO=false);
     *   - perfil_fiscal_em != null;
     *   - período de grace: hoje ≤ FISCAL_GRACE_ATE e o alvo já tinha
     *     autorização de vendedor aprovada antes dessa data.
     */
    static async exigirCadastro(alvo: { usuarioId?: string | null; grupoId?: string | null }): Promise<void> {
        if (!this.cadastroExigido()) return;
        const row = alvo.usuarioId
            ? await prisma.usuario.findUnique({ where: { id: alvo.usuarioId }, select: { perfil_fiscal: true, perfil_fiscal_em: true } })
            : await prisma.grupo.findUnique({ where: { id: alvo.grupoId! }, select: { perfil_fiscal: true, perfil_fiscal_em: true } });
        if (!row) throw new NotFoundError(alvo.usuarioId ? 'Usuário' : 'Grupo');
        if (this.respondido(row)) return;
        const grace = this.graceAte();
        if (grace && new Date() <= grace) {
            const aprovada = alvo.usuarioId
                ? await prisma.usuarioVendedorAutorizacao.findFirst({
                    where: { usuario_id: alvo.usuarioId, status: 'aprovada', reviewed_at: { lte: grace } }, select: { id: true } })
                : await prisma.grupoVendedorAutorizacao.findFirst({
                    where: { grupo_id: alvo.grupoId!, status: 'aprovada', reviewed_at: { lte: grace } }, select: { id: true } });
            if (aprovada) return;
        }
        throw new ValidationError(
            alvo.usuarioId
                ? 'Responda o cadastro fiscal no seu perfil ("Qual destes você tem?": MEI, CNPJ ou Inscrição Estadual) antes de continuar'
                : 'Responda o cadastro fiscal do grupo (MEI, CNPJ ou Inscrição Estadual) antes de continuar',
        );
    }

    /**
     * Ligar o despacho exige só o cadastro fiscal RESPONDIDO. Até 2026-11-29
     * (D112) também recusava o perfil `nao_contribuinte`; a operadora abriu o
     * despacho a quem vende só com CPF: o pacote vai com declaração de
     * conteúdo, e a responsabilidade por poder usá-la é de quem vende (a tela
     * avisa; Termos 5.6 e 7.1).
     */
    static async exigirPerfilParaCorreios(alvo: { usuarioId?: string | null; grupoId?: string | null }): Promise<void> {
        await this.exigirCadastro(alvo);
    }

    /**
     * Identidade fiscal PÚBLICA de um conjunto de donos de venda (usuários e
     * grupos), em lote: `documento_exibicao` = CNPJ formatado completo de
     * empresa. Fica fora da vitrine (2026-10-31):
     *   • o CPF, nem mascarado — com o nome ao lado, os 6 dígitos do meio
     *     deixam só 1.000 CPFs possíveis;
     *   • o CNPJ de MEI — é uma pessoa física: a consulta pública da Receita
     *     devolve o nome, o endereço (quase sempre a casa dela) e, nos MEIs
     *     antigos, o CPF inteiro dentro da razão social.
     * Quem comprou vê o documento no pedido (`vendedor_documento_exibicao`);
     * a moderação pede `moderacao` (CPF mascarado e CNPJ de MEI).
     */
    static async fetchIdentidadesPublicas(
        userIds: (string | null | undefined)[],
        grupoIds: (string | null | undefined)[],
        { moderacao = false }: { moderacao?: boolean } = {},
    ): Promise<{ usuarios: Map<string, IdentidadeFiscalPublica>; grupos: Map<string, IdentidadeFiscalPublica> }> {
        const uIds = [...new Set(userIds.filter((x): x is string => !!x))];
        const gIds = [...new Set(grupoIds.filter((x): x is string => !!x))];
        const [us, gs] = await Promise.all([
            uIds.length ? prisma.usuario.findMany({ where: { id: { in: uIds } }, select: { id: true, cpf: true, cnpj: true, mei: true, razao_social: true, perfil_fiscal: true } }) : [],
            gIds.length ? prisma.grupo.findMany({ where: { id: { in: gIds } }, select: { id: true, cnpj: true, mei: true, razao_social: true, perfil_fiscal: true } }) : [],
        ]);
        const usuarios = new Map<string, IdentidadeFiscalPublica>();
        for (const u of us) {
            usuarios.set(u.id, {
                perfil_fiscal: u.perfil_fiscal,
                documento_exibicao: u.cnpj
                    ? (moderacao || !u.mei ? `CNPJ ${formatarCnpj(u.cnpj)}` : null)
                    : (moderacao && mascararCpf(u.cpf) ? `CPF ${mascararCpf(u.cpf)}` : null),
                razao_social: u.razao_social,
            });
        }
        const grupos = new Map<string, IdentidadeFiscalPublica>();
        for (const g of gs) {
            grupos.set(g.id, {
                perfil_fiscal: g.perfil_fiscal,
                documento_exibicao: g.cnpj && (moderacao || !g.mei) ? `CNPJ ${formatarCnpj(g.cnpj)}` : null,
                razao_social: g.razao_social,
            });
        }
        return { usuarios, grupos };
    }

    /**
     * Snapshot do EMITENTE esperado de uma venda, gravado no checkout: o grupo
     * em venda grupo-branded, senão o produtor. O que vale para a nota é o
     * perfil DA VENDA — mudar o cadastro depois não muda o pedido.
     */
    static async snapshotEmitente(usuarioId: string | null, grupoId: string | null): Promise<{
        vendedor_perfil_fiscal: string; vendedor_documento: string | null; vendedor_uf: string | null;
    }> {
        const origem = await origemDoDono(grupoId ? null : usuarioId, grupoId);
        const uf = origem?.uf ? origem.uf.trim().toUpperCase().slice(0, 2) : null;
        if (grupoId) {
            const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { cnpj: true, perfil_fiscal: true } });
            return { vendedor_perfil_fiscal: g?.perfil_fiscal ?? 'nao_contribuinte', vendedor_documento: somenteDigitos(g?.cnpj) || null, vendedor_uf: uf };
        }
        if (usuarioId) {
            const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { cpf: true, cnpj: true, perfil_fiscal: true } });
            return { vendedor_perfil_fiscal: u?.perfil_fiscal ?? 'nao_contribuinte', vendedor_documento: somenteDigitos(u?.cnpj) || somenteDigitos(u?.cpf) || null, vendedor_uf: uf };
        }
        return { vendedor_perfil_fiscal: 'nao_contribuinte', vendedor_documento: null, vendedor_uf: uf };
    }

    /**
     * Pedidos SEM snapshot do emitente (`vendedor_perfil_fiscal IS NULL` —
     * vendas anteriores ao sprint fiscal, ou criadas por caminho que não
     * gravou): NULL não é "informal", é "desconhecido na venda". Tratar como
     * informal deixava um grupo `obrigado_sempre` entregar sem nota. Aqui o
     * snapshot é preenchido com o perfil ATUAL do emitente (grupo se
     * grupo-branded, senão produtor), gravado no pedido (uma vez — daí em
     * diante vale o snapshot, como nos demais) e devolvido em memória.
     * Idempotente; pedidos já com snapshot passam intocados.
     */
    static async preencherSnapshotEmitente<T extends {
        id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null;
        vendedor_perfil_fiscal: string | null; vendedor_documento?: string | null; vendedor_uf?: string | null;
    }>(rows: T[]): Promise<T[]> {
        const semSnapshot = rows.filter((r) => r.vendedor_perfil_fiscal == null);
        if (semSnapshot.length === 0) return rows;
        const cache = new Map<string, Awaited<ReturnType<typeof FiscalService.snapshotEmitente>>>();
        for (const r of semSnapshot) {
            const key = r.grupo_vendedor_id ? `g:${r.grupo_vendedor_id}` : `u:${r.usuario_vendedor_id ?? ''}`;
            let snap = cache.get(key);
            if (!snap) {
                snap = await this.snapshotEmitente(r.grupo_vendedor_id ? null : r.usuario_vendedor_id, r.grupo_vendedor_id);
                cache.set(key, snap);
            }
            r.vendedor_perfil_fiscal = snap.vendedor_perfil_fiscal;
            if ('vendedor_documento' in r) r.vendedor_documento = snap.vendedor_documento;
            if ('vendedor_uf' in r) r.vendedor_uf = snap.vendedor_uf;
            await prisma.compra.updateMany({
                where: { id: r.id, vendedor_perfil_fiscal: null },
                data: snap,
            }).catch((e) => console.error(`[FiscalService] snapshot do emitente não gravado compra=${r.id}:`, e));
        }
        return rows;
    }

    /** Documento e perfil MASCARADOS de um usuário — fila de moderação. */
    static async resumoModeracao(userId: string) {
        const { usuarios } = await this.fetchIdentidadesPublicas([userId], [], { moderacao: true });
        const u = await prisma.usuario.findUnique({ where: { id: userId }, select: { inscricao_estadual: true, inscricao_estadual_uf: true, mei: true, perfil_fiscal_em: true } });
        const ident = usuarios.get(userId);
        return {
            perfil_fiscal: ident?.perfil_fiscal ?? 'nao_contribuinte',
            respondido: !!u?.perfil_fiscal_em,
            documento_exibicao: ident?.documento_exibicao ?? null,
            razao_social: ident?.razao_social ?? null,
            mei: u?.mei ?? null,
            inscricao_estadual: u?.inscricao_estadual ? `${'*'.repeat(Math.max(u.inscricao_estadual.length - 4, 0))}${u.inscricao_estadual.slice(-4)}` : null,
            inscricao_estadual_uf: u?.inscricao_estadual_uf ?? null,
        };
    }
}
