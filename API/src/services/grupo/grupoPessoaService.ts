import { prisma } from '../../prismaClient';
import { ValidationError, ConflictError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { GrupoAuthService } from './grupoAuthService';
import { GrupoMemberService } from './grupoMemberService';
import { userProfileSelect, toUserProfile, type PublicUserProfile } from '../user/userProfileSelect';
import { responsavelEmbedSelect, toResponsavelEmbed, type ResponsavelEmbed } from './responsavelEmbed';

/**
 * Pessoas do grupo (D42, modelo gestora-cêntrico, 2026-09-03).
 *
 * Um grupo de baixa maturidade digital funciona com UMA gestora operando o
 * sistema em nome de todas. Para isso o grupo precisa poder dizer "de quem é"
 * uma planta, um produto, um anúncio ou um lançamento sem que a pessoa tenha
 * conta. `grupo_pessoa` é essa lista: nome (+ chave Pix opcional), com uma
 * conta vinculável depois.
 *
 * Regras:
 *  - Pessoa NÃO confere permissão. Grants continuam sendo de `usuario`.
 *  - Todo membro com conta (criador + grant aceito) ganha uma linha vinculada
 *    automaticamente ao ser listado, para que "responsável" seja sempre uma
 *    pessoa daqui — com ou sem conta.
 *  - Uma conta é no máximo uma pessoa por grupo (`uq_grupo_pessoa_usuario`).
 *  - Gestão (criar/editar/remover/vincular) exige `canManage` — é quadro de
 *    membros, e o quadro vive em `perfil / gerenciar`.
 *  - Remover só pessoa SEM conta; a linha de quem tem conta acompanha a
 *    filiação (é recriada ao listar enquanto a pessoa for membro).
 *  - (2026-09-06) Remover a pessoa EXCLUI os anúncios de que ela é responsável
 *    (`produto_venda.excluido_em`): somem das prateleiras e filas, mas a linha
 *    fica e `listarAnunciosExcluidos` mostra para auditoria. Plantas e
 *    produtos artesanais dela ficam "do grupo".
 *  - (2026-09-06) Toda troca da chave Pix vira linha em
 *    `grupo_pessoa_pix_historico` (quem registrou, quando) — quem gerencia ou
 *    vê o financeiro consulta.
 */
export interface PessoaDoGrupo {
    id: string;
    grupo_id: string;
    nome: string;
    sem_conta: boolean;
    usuario_id: string | null;
    usuario: PublicUserProfile | null;
    /** 2026-10-26: pode ser vinculada como produtora de um anúncio (quem gerencia marca). */
    produtora_autorizada: boolean;
    /** Só para quem gerencia ou vê o financeiro. */
    pix_key?: string | null;
    created_at: Date;
}

/** Uma troca da chave Pix de uma pessoa do grupo (auditoria). */
export interface PixHistoricoItem {
    id: string;
    /** NULL = chave removida nesta troca. */
    pix_key: string | null;
    registrado_por: PublicUserProfile | null;
    registrado_em: Date;
}

/** Anúncio excluído do grupo, resumido para a tela de auditoria. */
export interface AnuncioExcluido {
    id: string;
    titulo: string | null;
    imagem_url: string | null;
    responsavel: ReturnType<typeof toResponsavelEmbed>;
    publicado_por: PublicUserProfile | null;
    excluido_por: PublicUserProfile | null;
    excluido_em: Date;
    excluido_motivo: string | null;
    created_at: Date;
}

/** Motivo gravado quando os anúncios caem junto com a pessoa. */
export const MOTIVO_PESSOA_REMOVIDA = 'pessoa_removida';

const NOME_MIN = 2;
const NOME_MAX = 120;

export class GrupoPessoaService {
    private static readonly select = {
        id: true, grupo_id: true, nome: true, pix_key: true, usuario_id: true, produtora_autorizada: true, created_at: true,
        usuario: { select: userProfileSelect },
    } as const;

    static toPessoa(row: {
        id: string; grupo_id: string; nome: string; pix_key: string | null; usuario_id: string | null; produtora_autorizada: boolean; created_at: Date;
        usuario: any;
    }, opts: { comPix: boolean } = { comPix: false }): PessoaDoGrupo {
        const usuario = toUserProfile(row.usuario);
        const out: PessoaDoGrupo = {
            id: row.id,
            grupo_id: row.grupo_id,
            // Nome exibido: o da conta vinculada quando houver (a pessoa é dona
            // do próprio nome), senão o que a gestora digitou.
            nome: usuario?.nome ?? row.nome,
            sem_conta: row.usuario_id === null,
            usuario_id: row.usuario_id,
            usuario,
            produtora_autorizada: row.produtora_autorizada,
            created_at: row.created_at,
        };
        if (opts.comPix) out.pix_key = row.pix_key;
        return out;
    }

    private static parseNome(v: unknown): string {
        const nome = typeof v === 'string' ? v.trim() : '';
        if (nome.length < NOME_MIN || nome.length > NOME_MAX) {
            throw new ValidationError(`Nome deve ter entre ${NOME_MIN} e ${NOME_MAX} caracteres`);
        }
        return nome;
    }

    private static parsePix(v: unknown): string | null {
        if (v === undefined || v === null) return null;
        if (typeof v !== 'string') throw new ValidationError('Chave Pix inválida');
        const k = v.trim();
        if (!k) return null;
        if (k.length > 255) throw new ValidationError('Chave Pix muito longa');
        return k;
    }

    /**
     * Garante uma linha vinculada para cada membro com conta (criador + grants
     * aceitos). Idempotente; chamado ao listar. `created_by` da linha automática
     * é a própria pessoa — ninguém "cadastrou" um membro, ele entrou.
     */
    static async garantirParaMembros(grupoId: string): Promise<void> {
        const grupo = await prisma.grupo.findUnique({
            where: { id: grupoId },
            select: {
                created_by: true,
                grupo_funcionalidades: {
                    where: { deleted_at: null, accepted_at: { not: null } },
                    select: { usuario_id: true },
                },
            },
        });
        if (!grupo) throw new NotFoundError('Grupo');
        const ids = new Set<string>(grupo.grupo_funcionalidades.map((g) => g.usuario_id));
        if (grupo.created_by) ids.add(grupo.created_by);
        if (!ids.size) return;
        const existentes = await prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, deleted_at: null, usuario_id: { in: [...ids] } },
            select: { usuario_id: true },
        });
        const jaTem = new Set(existentes.map((e) => e.usuario_id));
        const faltam = [...ids].filter((id) => !jaTem.has(id));
        if (!faltam.length) return;
        const usuarios = await prisma.usuario.findMany({
            where: { id: { in: faltam } },
            select: { id: true, username_slug: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } },
        });
        for (const u of usuarios) {
            const nome = (u.usuario_nomes[0]?.nome ?? u.username_slug ?? 'Membro').slice(0, NOME_MAX);
            try {
                await prisma.grupoPessoa.create({ data: { grupo_id: grupoId, usuario_id: u.id, nome, created_by: u.id } });
            } catch (e: any) {
                // Corrida entre duas listagens: a unique parcial segura; ignorar.
                if (e?.code !== 'P2002') throw e;
            }
        }
    }

    /** Todas as pessoas ativas do grupo (com e sem conta), em ordem de nome. */
    static async listar(grupoId: string, viewerId: string): Promise<PessoaDoGrupo[]> {
        await GrupoAuthService.assertCanView(viewerId, grupoId);
        await this.garantirParaMembros(grupoId);
        const comPix = (await GrupoAuthService.canManage(viewerId, grupoId))
            || (await GrupoAuthService.hasGrupoGrant(viewerId, grupoId, 'financeiro', 'visualizar'));
        const rows = await prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, deleted_at: null },
            select: this.select,
        });
        return rows
            .map((r) => this.toPessoa(r, { comPix }))
            .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
    }

    /** Só as pessoas sem conta (para o roster de membros). `comPix` = quem gerencia/financeiro. */
    static async listarSemConta(grupoId: string, opts: { comPix: boolean } = { comPix: false }) {
        const rows = await prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, deleted_at: null, usuario_id: null },
            select: this.select,
            orderBy: { nome: 'asc' },
        });
        return rows.map((r) => this.toPessoa(r, opts));
    }

    /** Quem gerencia ou vê o financeiro enxerga chave Pix e o histórico dela. */
    private static async podeVerPix(viewerId: string, grupoId: string): Promise<boolean> {
        return (await GrupoAuthService.canManage(viewerId, grupoId))
            || (await GrupoAuthService.hasGrupoGrant(viewerId, grupoId, 'financeiro', 'visualizar'));
    }

    static async criar(grupoId: string, adminId: string, input: { nome?: unknown; pix_key?: unknown }): Promise<PessoaDoGrupo> {
        await GrupoAuthService.assertCanManage(adminId, grupoId);
        const nome = this.parseNome(input.nome);
        const pix_key = this.parsePix(input.pix_key);
        const row = await prisma.$transaction(async (tx) => {
            const created = await tx.grupoPessoa.create({
                data: { grupo_id: grupoId, nome, pix_key, created_by: adminId },
                select: this.select,
            });
            // Primeira chave já entra no histórico: é a prova de quem a cadastrou.
            if (pix_key) {
                await tx.grupoPessoaPixHistorico.create({ data: { pessoa_id: created.id, pix_key, registrado_por: adminId } });
            }
            return created;
        });
        return this.toPessoa(row, { comPix: true });
    }

    private static async pessoaAtiva(grupoId: string, pessoaId: string) {
        const row = await prisma.grupoPessoa.findFirst({
            where: { id: pessoaId, grupo_id: grupoId, deleted_at: null },
            select: this.select,
        });
        if (!row) throw new NotFoundError('Pessoa do grupo');
        return row;
    }

    static async atualizar(grupoId: string, adminId: string, pessoaId: string, input: { nome?: unknown; pix_key?: unknown; produtora_autorizada?: unknown }): Promise<PessoaDoGrupo> {
        await GrupoAuthService.assertCanManage(adminId, grupoId);
        const atual = await this.pessoaAtiva(grupoId, pessoaId);
        const data: { nome?: string; pix_key?: string | null; produtora_autorizada?: boolean; updated_at: Date } = { updated_at: new Date() };
        if (input.nome !== undefined) data.nome = this.parseNome(input.nome);
        if (input.pix_key !== undefined) data.pix_key = this.parsePix(input.pix_key);
        if (input.produtora_autorizada !== undefined) {
            if (typeof input.produtora_autorizada !== 'boolean') throw new ValidationError('produtora_autorizada inválido');
            // Grupo "sem repasse" (MEI, 2026-10-26): só UMA produtora — é na conta dela que tudo cai.
            if (input.produtora_autorizada && !atual.produtora_autorizada) {
                const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { repasse_ciclo: true } });
                if (g?.repasse_ciclo === 'nenhum') {
                    const outra = await prisma.grupoPessoa.findFirst({ where: { grupo_id: grupoId, deleted_at: null, produtora_autorizada: true, id: { not: pessoaId } }, select: { nome: true } });
                    if (outra) throw new ValidationError(`Grupo "sem repasse" tem um único produtor (${outra.nome}). Para marcar outra pessoa, defina um dia de repasse ou desmarque a atual`);
                }
            }
            data.produtora_autorizada = input.produtora_autorizada;
        }
        const row = await prisma.$transaction(async (tx) => {
            const updated = await tx.grupoPessoa.update({ where: { id: pessoaId }, data, select: this.select });
            // Só uma troca de verdade vira histórico (salvar o mesmo valor não é troca).
            if (data.pix_key !== undefined && data.pix_key !== atual.pix_key) {
                await tx.grupoPessoaPixHistorico.create({ data: { pessoa_id: pessoaId, pix_key: data.pix_key, registrado_por: adminId } });
            }
            return updated;
        });
        return this.toPessoa(row, { comPix: true });
    }

    /** Histórico da chave Pix, mais recente primeiro. Gerência ou financeiro/visualizar. */
    static async pixHistorico(grupoId: string, viewerId: string, pessoaId: string): Promise<PixHistoricoItem[]> {
        await GrupoAuthService.assertCanView(viewerId, grupoId);
        if (!(await this.podeVerPix(viewerId, grupoId))) {
            throw new ForbiddenError('Só quem gerencia o grupo ou vê o financeiro consulta o histórico da chave Pix');
        }
        // Pessoa removida ainda tem histórico consultável: é auditoria.
        const pessoa = await prisma.grupoPessoa.findFirst({ where: { id: pessoaId, grupo_id: grupoId }, select: { id: true } });
        if (!pessoa) throw new NotFoundError('Pessoa do grupo');
        const rows = await prisma.grupoPessoaPixHistorico.findMany({
            where: { pessoa_id: pessoaId },
            orderBy: { registrado_em: 'desc' },
            select: { id: true, pix_key: true, registrado_em: true, registrador: { select: userProfileSelect } },
        });
        return rows.map((r) => ({ id: r.id, pix_key: r.pix_key, registrado_em: r.registrado_em, registrado_por: toUserProfile(r.registrador) }));
    }

    /**
     * Soft delete. Só pessoa sem conta — a linha de quem tem conta segue a
     * filiação. Os anúncios de que ela é responsável saem junto (excluídos,
     * não apagados: `listarAnunciosExcluidos` mostra para auditoria); plantas
     * e produtos artesanais ficam "do grupo".
     */
    static async remover(grupoId: string, adminId: string, pessoaId: string): Promise<{ removed: true; anuncios_excluidos: number }> {
        await GrupoAuthService.assertCanManage(adminId, grupoId);
        const row = await this.pessoaAtiva(grupoId, pessoaId);
        if (row.usuario_id) {
            throw new ConflictError('Esta pessoa tem conta vinculada — desvincule antes, ou remova o acesso dela pelo quadro de membros');
        }
        const agora = new Date();
        const anunciosExcluidos = await prisma.$transaction(async (tx) => {
            await tx.grupoPessoa.update({
                where: { id: pessoaId },
                data: { deleted_at: agora, deleted_by: adminId },
            });
            const alvos = await tx.produtoVenda.findMany({
                where: { responsavel_pessoa_id: pessoaId, grupo_vendedor_id: grupoId, excluido_em: null },
                select: { id: true },
            });
            if (!alvos.length) return 0;
            const ids = alvos.map((a) => a.id);
            await tx.produtoVenda.updateMany({
                where: { id: { in: ids } },
                // ativo=false cobre todo filtro público que já existe (vitrine,
                // carrinho, busca); excluido_em é o que separa "excluído" de "pausado".
                data: { ativo: false, excluido_em: agora, excluido_por: adminId, excluido_motivo: MOTIVO_PESSOA_REMOVIDA, updated_at: agora },
            });
            await tx.produtoEvento.createMany({
                data: ids.map((id) => ({ produto_id: id, tipo: 'excluido', detalhe: `${MOTIVO_PESSOA_REMOVIDA}: ${row.nome}`, created_by: adminId })),
            });
            return ids.length;
        });
        return { removed: true, anuncios_excluidos: anunciosExcluidos };
    }

    /**
     * Anúncios excluídos do grupo (auditoria), mais recente primeiro. Gerência
     * do grupo — é o mesmo quadro de quem removeu a pessoa.
     */
    static async listarAnunciosExcluidos(grupoId: string, viewerId: string): Promise<AnuncioExcluido[]> {
        await GrupoAuthService.assertCanManage(viewerId, grupoId);
        const rows = await prisma.produtoVenda.findMany({
            where: { grupo_vendedor_id: grupoId, excluido_em: { not: null } },
            orderBy: { excluido_em: 'desc' },
            select: {
                id: true, created_at: true, excluido_em: true, excluido_motivo: true, usuario_vendedor_id: true,
                titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                imagens: { where: { deleted: false }, orderBy: [{ principal: 'desc' }, { ordem: 'asc' }], take: 1, select: { imagem: { select: { imagem_url: true } } } },
                responsavel: { select: responsavelEmbedSelect },
                excluidor: { select: userProfileSelect },
            },
        });
        const vendedorIds = [...new Set(rows.map((r) => r.usuario_vendedor_id).filter((x): x is string => !!x))];
        const vendedores = vendedorIds.length
            ? await prisma.usuario.findMany({ where: { id: { in: vendedorIds } }, select: userProfileSelect })
            : [];
        const porId = new Map(vendedores.map((u) => [u.id, toUserProfile(u)]));
        return rows.map((r) => ({
            id: r.id,
            titulo: r.titulos[0]?.titulo ?? null,
            imagem_url: r.imagens[0]?.imagem?.imagem_url ?? null,
            responsavel: toResponsavelEmbed(r.responsavel),
            publicado_por: r.usuario_vendedor_id ? (porId.get(r.usuario_vendedor_id) ?? null) : null,
            excluido_por: toUserProfile(r.excluidor),
            excluido_em: r.excluido_em!,
            excluido_motivo: r.excluido_motivo,
            created_at: r.created_at,
        }));
    }

    /**
     * Vincula uma conta a uma pessoa sem conta — só de quem JÁ É do grupo.
     *
     * O vínculo põe o nome e a foto da conta como "responsável" em registros e
     * anúncios do grupo e a torna favorecida de repasses. Isso não pode
     * acontecer com a conta de alguém que nunca aceitou fazer parte: antes a
     * gestora ligava qualquer conta na hora e só o convite ficava pendente.
     * Agora, se a conta ainda não é membro, o convite `producao / visualizar`
     * é aberto (fluxo normal) e o vínculo fica para DEPOIS do aceite.
     */
    static async vincular(grupoId: string, adminId: string, pessoaId: string, usuarioId: string): Promise<PessoaDoGrupo> {
        await GrupoAuthService.assertCanManage(adminId, grupoId);
        const row = await this.pessoaAtiva(grupoId, pessoaId);
        if (row.usuario_id) throw new ConflictError('Esta pessoa já tem conta vinculada');
        const usuario = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { id: true, banned: true, deleted_at: true } });
        if (!usuario || usuario.banned || usuario.deleted_at) throw new NotFoundError('Usuário');
        const outra = await prisma.grupoPessoa.findFirst({
            where: { grupo_id: grupoId, usuario_id: usuarioId, deleted_at: null },
            select: { id: true },
        });
        if (outra) throw new ConflictError('Esta conta já é uma pessoa deste grupo');
        const grupoAlvo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (grupoAlvo?.created_by !== usuarioId && !(await GrupoAuthService.isMembro(usuarioId, grupoId))) {
            const par = await GrupoAuthService.resolvePair('producao', 'visualizar');
            try {
                if (par) await GrupoMemberService.grantAccess({ granterId: adminId, grupoId, targetUserId: usuarioId, funcionalidadeId: par.funcionalidadeId, acessoId: par.acessoId });
            } catch (e) {
                // Convite já pendente: segue para o aviso abaixo.
                if (!(e instanceof ConflictError)) throw e;
            }
            throw new ValidationError('Esta conta ainda não faz parte do grupo. Enviamos o convite: assim que a pessoa aceitar, vincule a conta.');
        }
        let updated;
        try {
            updated = await prisma.grupoPessoa.update({
                where: { id: pessoaId },
                data: { usuario_id: usuarioId, updated_at: new Date() },
                select: this.select,
            });
        } catch (e: any) {
            if (e?.code === 'P2002') throw new ConflictError('Esta conta já é uma pessoa deste grupo');
            throw e;
        }
        const grupo = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        const ehCriador = grupo?.created_by === usuarioId;
        if (!ehCriador && !(await GrupoAuthService.isMembro(usuarioId, grupoId))) {
            const par = await GrupoAuthService.resolvePair('producao', 'visualizar');
            try {
                if (par) await GrupoMemberService.grantAccess({ granterId: adminId, grupoId, targetUserId: usuarioId, funcionalidadeId: par.funcionalidadeId, acessoId: par.acessoId });
            } catch (e) {
                // Convite já pendente: não é erro do vínculo.
                if (!(e instanceof ConflictError)) throw e;
            }
        }
        return this.toPessoa(updated, { comPix: true });
    }

    static async desvincular(grupoId: string, adminId: string, pessoaId: string): Promise<PessoaDoGrupo> {
        await GrupoAuthService.assertCanManage(adminId, grupoId);
        const row = await this.pessoaAtiva(grupoId, pessoaId);
        if (!row.usuario_id) throw new ConflictError('Esta pessoa não tem conta vinculada');
        // Mantém o nome que a conta exibia, para a linha não ficar anônima.
        const nomeAtual = toUserProfile(row.usuario)?.nome ?? row.nome;
        const updated = await prisma.grupoPessoa.update({
            where: { id: pessoaId },
            data: { usuario_id: null, nome: nomeAtual.slice(0, NOME_MAX), updated_at: new Date() },
            select: this.select,
        });
        return this.toPessoa(updated, { comPix: true });
    }

    // ── Helpers para "responsável" (Etapa 4) ─────────────────────────────────

    /** A pessoa existe, está ativa e é deste grupo — senão ValidationError. */
    static async assertPessoaDoGrupo(grupoId: string, pessoaId: string): Promise<void> {
        const row = await prisma.grupoPessoa.findFirst({
            where: { id: pessoaId, grupo_id: grupoId, deleted_at: null },
            select: { id: true },
        });
        if (!row) throw new ValidationError('Responsável não é uma pessoa deste grupo');
    }

    /**
     * Anúncio (2026-10-26): a produtora de um produto à venda precisa estar
     * marcada por quem gerencia (`produtora_autorizada`). Vale para a escolha
     * explícita e para a herdada ("automático").
     */
    /** A pessoa está marcada como produtora? (false também para pessoa removida ou de outro grupo.) */
    static async ehProdutoraAutorizada(grupoId: string, pessoaId: string | null): Promise<boolean> {
        if (!pessoaId) return false;
        const p = await prisma.grupoPessoa.findFirst({ where: { id: pessoaId, grupo_id: grupoId, deleted_at: null }, select: { produtora_autorizada: true } });
        return !!p?.produtora_autorizada;
    }

    static async exigirProdutoraAutorizada(grupoId: string, pessoaId: string | null): Promise<void> {
        if (!pessoaId) return;
        const p = await prisma.grupoPessoa.findFirst({
            where: { id: pessoaId, grupo_id: grupoId, deleted_at: null },
            select: { nome: true, produtora_autorizada: true },
        });
        if (!p) throw new ValidationError('Responsável não é uma pessoa deste grupo');
        if (!p.produtora_autorizada) {
            throw new ValidationError(`${p.nome} ainda não está autorizada como produtora neste grupo — quem gerencia marca em Configurações do grupo → Pessoas`);
        }
    }

    /**
     * Resolve o `responsavel_pessoa_id` vindo do body: `undefined`/`null` → sem
     * responsável ("do grupo"); valor sem lente → erro; com lente → tem de ser
     * pessoa do grupo do header. `grupo_id` nunca vem do body; a pessoa sim,
     * mas só vale dentro do grupo autorizado.
     */
    static async resolverResponsavel(grupoId: string | null, valor: unknown): Promise<string | null> {
        if (valor === undefined || valor === null || valor === '') return null;
        if (typeof valor !== 'string') throw new ValidationError('responsavel_pessoa_id inválido');
        if (!grupoId) throw new ValidationError('Responsável só existe na lente do grupo');
        await this.assertPessoaDoGrupo(grupoId, valor);
        return valor;
    }

    /** Ids das pessoas (ativas) deste grupo vinculadas à conta. */
    static async pessoaIdsDoUsuario(grupoId: string, usuarioId: string): Promise<string[]> {
        const rows = await prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, usuario_id: usuarioId, deleted_at: null },
            select: { id: true },
        });
        return rows.map((r) => r.id);
    }

    /** A pessoa ativa deste grupo vinculada à conta (a primeira, se houver mais de uma). */
    static async pessoaIdDoUsuario(grupoId: string, usuarioId: string): Promise<string | null> {
        return (await this.pessoaIdsDoUsuario(grupoId, usuarioId))[0] ?? null;
    }

    /**
     * Pessoas ativas do grupo vinculadas a estas contas, como embed, por
     * `usuario_id` (2026-10-20). Serve de dona de fallback para o anúncio
     * antigo sem responsável: ele é de quem publicou, nunca "do grupo".
     */
    static async embedsPorUsuario(grupoId: string, usuarioIds: Iterable<string | null | undefined>): Promise<Map<string, ResponsavelEmbed>> {
        const ids = [...new Set([...usuarioIds].filter((x): x is string => !!x))];
        const out = new Map<string, ResponsavelEmbed>();
        if (!ids.length) return out;
        const rows = await prisma.grupoPessoa.findMany({
            where: { grupo_id: grupoId, usuario_id: { in: ids }, deleted_at: null },
            orderBy: { created_at: 'asc' },
            select: responsavelEmbedSelect,
        });
        for (const r of rows) if (r.usuario_id && !out.has(r.usuario_id)) out.set(r.usuario_id, toResponsavelEmbed(r)!);
        return out;
    }

    /** Serialização mínima para embutir em planta/produto/anúncio/lançamento. */
    static readonly embedSelect = responsavelEmbedSelect;
    static toEmbed = toResponsavelEmbed;
}
