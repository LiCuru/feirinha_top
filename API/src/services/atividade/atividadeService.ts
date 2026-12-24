import { GrupoAuthService } from '../grupo/grupoAuthService';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { isValidVisibility, normalizeVisibility, visibilityFromBoolean } from '../social/socialGraphService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';
import { mascaraDeAutor } from './atividadeAutor';
import { DENUNCIA_ATIVA } from '../social/denunciaService';
import { CardHistoricoService } from '../historico/cardHistoricoService';
import { GrupoPessoaService } from '../grupo/grupoPessoaService';
import { responsavelEmbedSelect, toResponsavelEmbed } from '../grupo/responsavelEmbed';

/**
 * Atividade — plantio, colheita e fabricação numa entidade só.
 *
 * As três tabelas antigas (plantio / colheita / processamento) eram ~80 %
 * iguais: espécie, grupo (lente), data, descrição, visibilidade em dois
 * degraus (private | public), soft-delete, imagens, comentários, denúncia,
 * gastos. Aqui `tipo`
 * distingue e os poucos campos por tipo são opcionais (quantidade + unidade na
 * colheita; subtipo/lote/taxa de germinação na fabricação; localização no
 * plantio). Os IDs antigos foram preservados na migração. O encadeamento
 * origem → derivada (origem_id) saiu em 2026-10-16: era overengineering.
 *
 * Horas trabalhadas NÃO moram aqui: ficam em trabalho_registro (a fonte única
 * do R$/h de Minhas finanças), penduradas no card (anúncio, espécie ou
 * produto). Desde 2026-10-31 (D77) hora não se liga a produção — como o
 * gasto (D75): o card de produção não lista nem registra horas.
 */
import { AtividadeTipo, isAtividadeTipo, rotuloAtividade } from './atividadeRotulo';
export { AtividadeTipo, ATIVIDADE_TIPOS, isAtividadeTipo, rotuloAtividade } from './atividadeRotulo';

export interface CreateAtividadeInput {
    tipo: AtividadeTipo;
    subtipo?: string | null;
    /** D42: de quem é (pessoa do grupo, só sob a lente). Sem valor, herda a dona do produto. */
    responsavel_pessoa_id?: unknown;
    /** Fabricação de um produto artesanal — sem espécie (precisa gerir o produto). */
    produto_artesanal_id?: string | null;
    localizacao_id?: string | null;
    data?: string | null;
    quantidade?: number | string | null;
    unidade_id?: string | null;
    lote?: string | null;
    taxa_germinacao?: number | string | null;
    descricao?: string | null;
    imagem_id?: string;
    imagem_ids?: string[];
}

export interface UpdateAtividadeInput {
    subtipo?: string | null;
    data?: string | null;
    quantidade?: number | string | null;
    unidade_id?: string | null;
    lote?: string | null;
    taxa_germinacao?: number | string | null;
    descricao?: string | null;
    localizacao_id?: string | null;
}

export class AtividadeService {
    // ── parsing ───────────────────────────────────────────────────────────────
    private static normalizeDescricao(d: string | null | undefined): string | null {
        if (d == null) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        if (trimmed.length > 5000) throw new ValidationError('Descrição muito longa (máximo 5000 caracteres)');
        return trimmed;
    }

    private static parseDate(d: string | null | undefined): Date | null {
        if (!d) return null;
        const trimmed = d.trim();
        if (!trimmed) return null;
        const parsed = new Date(trimmed);
        if (Number.isNaN(parsed.getTime())) throw new ValidationError('data inválida');
        return parsed;
    }

    private static parseSubtipo(t: string | null | undefined): string | null {
        if (t == null) return null;
        const trimmed = String(t).trim();
        if (!trimmed) return null;
        if (trimmed.length > 30) throw new ValidationError('subtipo muito longo (máximo 30 caracteres)');
        return trimmed;
    }

    private static parseLote(l: string | null | undefined): string | null {
        if (l == null) return null;
        const trimmed = String(l).trim();
        if (!trimmed) return null;
        if (trimmed.length > 120) throw new ValidationError('Lote muito longo (máximo 120 caracteres)');
        return trimmed;
    }

    private static parseQuantidade(q: number | string | null | undefined): number | null {
        if (q == null || q === '') return null;
        const n = typeof q === 'string' ? Number(q) : q;
        if (!Number.isFinite(n)) throw new ValidationError('quantidade inválida');
        if (n < 0) throw new ValidationError('quantidade não pode ser negativa');
        return n;
    }

    private static parseTaxa(q: number | string | null | undefined): number | null {
        if (q == null || q === '') return null;
        const n = typeof q === 'string' ? Number(q) : q;
        if (!Number.isFinite(n)) throw new ValidationError('taxa_germinacao inválida');
        if (n < 0 || n > 100) throw new ValidationError('taxa_germinacao deve estar entre 0 e 100');
        return n;
    }

    private static async resolveUnidadeId(unidadeId: string | null | undefined): Promise<string | null> {
        if (unidadeId == null) return null;
        const trimmed = String(unidadeId).trim();
        if (!trimmed) return null;
        const found = await prisma.postUnidade.findUnique({ where: { id: trimmed }, select: { id: true } });
        if (!found) throw new NotFoundError('Unidade');
        return found.id;
    }

    private static async resolveLocalizacaoId(id: string | null | undefined): Promise<string | null> {
        if (!id) return null;
        const loc = await prisma.observacaoLocalizacao.findUnique({ where: { id }, select: { id: true } });
        if (!loc) throw new NotFoundError('Localização');
        return loc.id;
    }

    /** Valida que toda imagem existe, não foi apagada e é do próprio usuário. */
    private static async ownImagemIds(creatorId: string, input: { imagem_id?: string; imagem_ids?: string[] }): Promise<string[]> {
        const ids = (input.imagem_ids?.length ? input.imagem_ids : input.imagem_id ? [input.imagem_id] : [])
            .filter((id): id is string => typeof id === 'string' && id.length > 0);
        if (ids.length === 0) return ids;
        const imgs = await prisma.imagem.findMany({
            where: { id: { in: ids } },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (imgs.length !== ids.length) throw new NotFoundError('Imagem');
        for (const img of imgs) {
            if (img.deleted) throw new NotFoundError('Imagem');
            if (img.uploaded_by !== creatorId) throw new ValidationError('Você só pode usar imagens que você mesmo enviou');
        }
        return ids;
    }

    /**
     * Resolve o "pai" da atividade nova: o produto artesanal (ou nenhum).
     *
     * Pertencimento (lente): a atividade herda o grupo do pai (produto) —
     * nunca do body. O pai precisa estar na MESMA lente da
     * requisição (`grupoLenteId`, do header x-grupo-contexto já autorizado no
     * controller); registrar produção do grupo fora da lente dele — ou
     * produção pessoal dentro dela — misturaria os ledgers, então é recusado
     * com a orientação de trocar de lente. Sem pai nenhum, a atividade nasce
     * na lente ativa.
     */
    private static async resolveParents(creatorId: string, input: CreateAtividadeInput, grupoLenteId: string | null) {
        const out = {
            produto_artesanal_id: input.produto_artesanal_id ?? null,
            grupo_id: grupoLenteId,
        };
        const exigirMesmaLente = (grupoDoPai: string | null, rotulo: string) => {
            if ((grupoDoPai ?? null) === (grupoLenteId ?? null)) return;
            throw new ValidationError(grupoDoPai
                ? `${rotulo} é do grupo — registre a atividade na lente do grupo`
                : `${rotulo} é pessoal — registre a atividade fora da lente do grupo`);
        };
        if (out.produto_artesanal_id) {
            await ResourceAuthService.assertCanManage(creatorId, 'produto_artesanal', out.produto_artesanal_id);
            // A produção herda o grupo do produto e exige a lente correspondente.
            const produto = await prisma.produtoArtesanal.findUnique({
                where: { id: out.produto_artesanal_id },
                select: { grupo_id: true },
            });
            if (!produto) throw new NotFoundError('Produto artesanal');
            exigirMesmaLente(produto.grupo_id, 'Este produto');
            out.grupo_id = produto.grupo_id;
        }
        return out;
    }

    // ── CRUD ──────────────────────────────────────────────────────────────────
    /** `grupoLenteId` = lente ativa (header x-grupo-contexto), já autorizada
     *  pelo controller via resolveGrupoContexto — nunca vem do body. */
    // ── Histórico do card (2026-10-23): a produção aparece no card do anúncio
    // e no do produto/espécie — o evento vai para todos eles.
    private static async rotuloHist(atividadeId: string): Promise<string> {
        const a = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { tipo: true, subtipo: true, data: true } }).catch(() => null);
        if (!a) return 'Produção';
        return `${rotuloAtividade(a.tipo, a.subtipo)}${a.data ? ` de ${CardHistoricoService.dataBr(a.data)}` : ''}`;
    }
    private static async hist(userId: string, atividadeId: string, acao: string, texto: string) {
        await CardHistoricoService.registrar(userId, await CardHistoricoService.cardsDaAtividade(atividadeId), 'producao', acao, texto);
    }

    static async create(creatorId: string, input: CreateAtividadeInput, grupoLenteId: string | null = null) {
        if (!isAtividadeTipo(input.tipo)) throw new ValidationError('tipo deve ser producao');
        const imagemIds = await this.ownImagemIds(creatorId, input);
        const parents = await this.resolveParents(creatorId, input, grupoLenteId);
        const data = this.parseDate(input.data);
        const descricao = this.normalizeDescricao(input.descricao);
        const subtipo = this.parseSubtipo(input.subtipo);
        const quantidade = this.parseQuantidade(input.quantidade);
        const unidadeId = await this.resolveUnidadeId(input.unidade_id);
        const lote = this.parseLote(input.lote);
        const taxa = this.parseTaxa(input.taxa_germinacao);
        const localizacaoId = await this.resolveLocalizacaoId(input.localizacao_id);

        // D42 (2026-10-14): de quem é a produção. Valor no body (pessoa do
        // grupo da lente) ou, sem ele, a dona do produto em que pendura — a
        // mesma regra que o anúncio usa para herdar.
        let responsavelId: string | null = null;
        if (input.responsavel_pessoa_id !== undefined && input.responsavel_pessoa_id !== null && input.responsavel_pessoa_id !== '') {
            responsavelId = await GrupoPessoaService.resolverResponsavel(parents.grupo_id, input.responsavel_pessoa_id);
        } else if (parents.grupo_id) {
            responsavelId = parents.produto_artesanal_id
                ? (await prisma.produtoArtesanal.findUnique({ where: { id: parents.produto_artesanal_id }, select: { responsavel_pessoa_id: true } }))?.responsavel_pessoa_id ?? null
                : null;
        }

        const atividadeId = await prisma.$transaction(async (tx) => {
            const created = await tx.atividade.create({
                data: {
                    tipo: input.tipo,
                    subtipo,
                    ...parents,
                    responsavel_pessoa_id: responsavelId,
                    localizacao_id: localizacaoId,
                    data,
                    quantidade,
                    unidade_id: unidadeId,
                    lote,
                    taxa_germinacao: taxa,
                    realizado_por: creatorId,
                    descricao,
                    visibility: 'private',
                    created_by: creatorId,
                },
                select: { id: true },
            });
            for (let i = 0; i < imagemIds.length; i++) {
                await tx.atividadeImagem.create({
                    data: { atividade_id: created.id, imagem_id: imagemIds[i], principal: i === 0, created_by: creatorId },
                });
            }
            return created.id;
        });

        await this.hist(creatorId, atividadeId, 'producao_registrada', `${await this.rotuloHist(atividadeId)} registrada`);
        return this.getById(atividadeId, creatorId);
    }

    /** Lente: pessoal = só as do usuário fora de grupo; grupo = SÓ as do grupo
     *  (qualquer membro). Partição estrita, igual à das finanças — a antiga
     *  "ponte" (pessoais aparecendo na lente do grupo) misturava as produções
     *  e deixava anúncio do grupo apontar proveniência pessoal. */
    static async listMine(usuarioId: string, grupoId: string | null = null, tipo: AtividadeTipo | null = null) {
        const rows = await prisma.atividade.findMany({
            where: {
                ...(tipo ? { tipo } : {}),
                ...(grupoId
                    ? { grupo_id: grupoId, deleted: false }
                    : { created_by: usuarioId, grupo_id: null, deleted: false }),
            },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /** Resumo de um conjunto de atividades (não excluídas), na ordem da lista
     *  de produção. Autorização é do chamador (D67: produções do card do anúncio). */
    static async listByIds(ids: string[]) {
        if (!ids.length) return [];
        const rows = await prisma.atividade.findMany({
            where: { id: { in: ids }, deleted: false },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /** Fabricações de um produto. Quem gere (dono OU membro com grant `producao`
     *  do grupo do produto) vê todas; quem não gere, só o degrau public. */
    static async listByProdutoArtesanal(viewerId: string, produtoId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'produto_artesanal', produtoId);
        const gere = await ResourceAuthService.canManage(viewerId, 'produto_artesanal', produtoId);
        const rows = await prisma.atividade.findMany({
            where: {
                produto_artesanal_id: produtoId, deleted: false,
                ...(gere ? {} : { OR: [{ created_by: viewerId }, { visibility: 'public', denuncias: { none: DENUNCIA_ATIVA } }] }),
            },
            orderBy: [{ data: { sort: 'desc', nulls: 'last' } }, { created_at: 'desc' }],
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    static async listDeletedByProdutoArtesanal(viewerId: string, produtoId: string) {
        await ResourceAuthService.assertCanManage(viewerId, 'produto_artesanal', produtoId);
        const rows = await prisma.atividade.findMany({
            where: { produto_artesanal_id: produtoId, deleted: true, created_by: viewerId },
            orderBy: { deleted_at: 'desc' },
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    /** Feed público — só public; sem as próprias, denunciadas ou apagadas. */
    static async listPublic(viewerId: string, limit = 50, tipo: AtividadeTipo | null = null) {
        const rows = await prisma.atividade.findMany({
            where: {
                ...(tipo ? { tipo } : {}),
                visibility: 'public',
                denuncias: { none: DENUNCIA_ATIVA },
                deleted: false,
                created_by: { not: viewerId },
            },
            orderBy: { created_at: 'desc' },
            take: Math.min(Math.max(limit, 1), 100),
            select: this.summarySelect,
        });
        return rows.map(this.toSummary);
    }

    static async getById(atividadeId: string, viewerId: string | null) {
        await ResourceAuthService.assertCanView(viewerId, 'atividade', atividadeId);
        const a = await prisma.atividade.findUnique({
            where: { id: atividadeId },
            select: {
                ...this.summarySelect,
                localizacao_id: true,
                realizado_por: true,
                public_changes: {
                    orderBy: { public_at: 'desc' },
                    take: 1,
                    select: { public_changer: { select: userProfileSelect } },
                },
            },
        });
        if (!a) throw new NotFoundError('Atividade');

        // ZARC saiu do detalhe da atividade com o tipo único (D60, 2026-10-11):
        // "dentro/fora da janela de PLANTIO" só fazia sentido quando a
        // atividade era um plantio. As janelas continuam em "O que plantar".
        const zarc = null;

        const { public_changes, ...rest } = a;
        const summary = this.toSummary(rest);
        // Quem só VÊ (visitante deslogado, outra conta num registro público)
        // não recebe o que é de dentro de casa: o id da localização (porta
        // para a coordenada da roça) e, nas horas trabalhadas, a anotação
        // livre e quem lançou. Dona, grupo e admin recebem tudo.
        const gerencia = viewerId ? await ResourceAuthService.canManage(viewerId, 'atividade', atividadeId) : false;
        // Autoria conforme quem vê (2026-10-31): de dentro, a pessoa; de fora,
        // o grupo. A chip "quem definiu a visibilidade" é assunto interno —
        // para quem é de fora não vai nem como grupo.
        const { deDentro, autor } = await mascaraDeAutor(viewerId, atividadeId);
        return {
            ...summary,
            creator: autor(summary.creator),
            created_by: deDentro ? summary.created_by : null,
            localizacao_id: gerencia ? a.localizacao_id : null,
            realizado_por: a.realizado_por,
            zarc,
            visibility_creator: deDentro ? toUserProfile(public_changes[0]?.public_changer ?? null) : null,
            is_owner: a.created_by === viewerId,
            // 2026-10-16: quem pode editar é quem GERE (dona, admin raiz ou membro
            // com `producao / gerenciar` do grupo dono) — não só quem cadastrou. O
            // front liga os controles de edição por este campo; `is_owner` segue
            // como autoria.
            pode_gerenciar: gerencia,
        };
    }

    /** Patch dos campos editáveis (os "setQuantidade/setLote/…" antigos). */
    static async update(atividadeId: string, userId: string, input: UpdateAtividadeInput) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const data: Record<string, unknown> = {};
        if (input.subtipo !== undefined) data.subtipo = this.parseSubtipo(input.subtipo);
        if (input.data !== undefined) data.data = this.parseDate(input.data);
        if (input.quantidade !== undefined) data.quantidade = this.parseQuantidade(input.quantidade);
        if (input.unidade_id !== undefined) data.unidade_id = await this.resolveUnidadeId(input.unidade_id);
        if (input.lote !== undefined) data.lote = this.parseLote(input.lote);
        if (input.taxa_germinacao !== undefined) data.taxa_germinacao = this.parseTaxa(input.taxa_germinacao);
        if (input.descricao !== undefined) data.descricao = this.normalizeDescricao(input.descricao);
        if (input.localizacao_id !== undefined) data.localizacao_id = await this.resolveLocalizacaoId(input.localizacao_id);
        if (!Object.keys(data).length) throw new ValidationError('Informe ao menos um campo para atualizar');
        const NOMES: Record<string, string> = { subtipo: 'título', data: 'data', quantidade: 'quantidade', unidade_id: 'unidade', lote: 'lote', taxa_germinacao: 'taxa de germinação', descricao: 'descrição', localizacao_id: 'local' };
        const antes = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { subtipo: true, data: true, quantidade: true, unidade_id: true, lote: true, taxa_germinacao: true, descricao: true, localizacao_id: true } });
        await prisma.atividade.update({ where: { id: atividadeId }, data });
        const mudou = Object.keys(data).filter((k) => String((antes as any)?.[k] ?? '') !== String((data as any)[k] ?? ''));
        if (mudou.length) await this.hist(userId, atividadeId, 'producao_editada', `${await this.rotuloHist(atividadeId)} editada: ${mudou.map((k) => NOMES[k] ?? k).join(', ')}`);
        return this.getById(atividadeId, userId);
    }

    /** D42 (2026-10-14): troca "de quem é" a produção — pela lente do grupo dono, producao/gerenciar. */
    static async setResponsavel(atividadeId: string, userId: string, grupoLenteId: string | null, pessoaId: unknown) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const a = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true, deleted: true } });
        if (!a || a.deleted) throw new NotFoundError('Atividade');
        if (!a.grupo_id) throw new ValidationError('Só produção do grupo tem responsável');
        if (grupoLenteId !== a.grupo_id) throw new ForbiddenError('Troque o responsável pela lente do grupo dono da produção');
        const responsavel = await GrupoPessoaService.resolverResponsavel(a.grupo_id, pessoaId);
        await prisma.atividade.update({ where: { id: atividadeId }, data: { responsavel_pessoa_id: responsavel } });
        const pessoa = responsavel ? await prisma.grupoPessoa.findUnique({ where: { id: responsavel }, select: { nome: true } }).catch(() => null) : null;
        await this.hist(userId, atividadeId, 'dono_trocado', `${await this.rotuloHist(atividadeId)}: dono trocado para ${pessoa?.nome ?? 'o grupo'}`);
        return this.getById(atividadeId, userId);
    }

    static async setProdutoArtesanal(atividadeId: string, userId: string, produtoId: string) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        await ResourceAuthService.assertCanManage(userId, 'produto_artesanal', produtoId);
        // Mesma lente dos dois lados: poder gerenciar
        // os dois não basta — ligar uma atividade pessoal a um produto do
        // grupo (ou de outro grupo) misturaria os ledgers que a lente separa.
        const [ativ, prod] = await Promise.all([
            prisma.atividade.findUnique({ where: { id: atividadeId }, select: { grupo_id: true } }),
            prisma.produtoArtesanal.findUnique({ where: { id: produtoId }, select: { grupo_id: true } }),
        ]);
        if ((ativ?.grupo_id ?? null) !== (prod?.grupo_id ?? null)) {
            throw new ValidationError('A atividade e o produto precisam ser da mesma conta: os dois pessoais ou os dois do mesmo grupo');
        }
        await prisma.atividade.update({ where: { id: atividadeId }, data: { produto_artesanal_id: produtoId } });
        await this.hist(userId, atividadeId, 'producao_vinculada', `${await this.rotuloHist(atividadeId)} ligada a este produto`);
    }

    static async unlinkProdutoArtesanal(atividadeId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        // Antes de desligar: o card que perde a produção é o que precisa saber.
        await this.hist(userId, atividadeId, 'producao_desvinculada', `${await this.rotuloHist(atividadeId)} desligada deste produto`);
        await prisma.atividade.update({ where: { id: atividadeId }, data: { produto_artesanal_id: null } });
    }

    /** Muda o degrau de visibilidade e registra em atividade_public. */
    static async setVisibility(atividadeId: string, userId: string, visibilityInput: unknown) {
        const visibility = normalizeVisibility(visibilityInput);
        if (!isValidVisibility(visibility)) {
            throw new ValidationError('Visibilidade inválida (private | public)');
        }
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const current = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { visibility: true } });
        if (!current) throw new NotFoundError('Atividade');
        if (current.visibility === visibility) return { visibility, public: visibility === 'public' };
        await prisma.$transaction([
            prisma.atividade.update({ where: { id: atividadeId }, data: { visibility } }),
            prisma.atividadePublic.create({ data: { atividade_id: atividadeId, visibility, public_by: userId } }),
        ]);
        await this.hist(userId, atividadeId, 'visibilidade', `${await this.rotuloHist(atividadeId)}: agora ${visibility === 'public' ? 'pública' : 'privada'}`);
        return { visibility, public: visibility === 'public' };
    }

    static async setPublic(atividadeId: string, userId: string, isPublic: boolean) {
        return this.setVisibility(atividadeId, userId, visibilityFromBoolean(isPublic));
    }

    static async remove(atividadeId: string, userId: string) {
        await ResourceAuthService.assertCanManage(userId, 'atividade', atividadeId);
        const result = await prisma.atividade.updateMany({
            where: { id: atividadeId, deleted: false },
            data: { deleted: true, deleted_by: userId, deleted_at: new Date() },
        });
        if (result.count === 0) throw new NotFoundError('Atividade');
        await this.hist(userId, atividadeId, 'producao_excluida', `${await this.rotuloHist(atividadeId)} excluída`);
    }

    static async restore(atividadeId: string, userId: string) {
        // canManage filtra por existência "viva"; a excluída ainda existe —
        // olha direto e confere a autoria.
        const a = await prisma.atividade.findUnique({ where: { id: atividadeId }, select: { created_by: true, deleted: true, grupo_id: true } });
        if (!a || !a.deleted) throw new NotFoundError('Atividade');
        // A01-4: a autora de um registro de grupo só o restaura enquanto faz parte.
        if (a.created_by === userId && a.grupo_id && !(await GrupoAuthService.isMembro(userId, a.grupo_id))) {
            throw new ForbiddenError('Você não tem permissão para restaurar esta atividade');
        }
        if (a.created_by !== userId) throw new ForbiddenError('Você não tem permissão para restaurar esta atividade');
        await prisma.atividade.update({ where: { id: atividadeId }, data: { deleted: false, deleted_by: null, deleted_at: null } });
        await this.hist(userId, atividadeId, 'producao_recuperada', `${await this.rotuloHist(atividadeId)} recuperada`);
    }

    // ── select/serialize compartilhados ───────────────────────────────────────
    private static summarySelect = {
        id: true,
        tipo: true,
        subtipo: true,
        grupo_id: true,
        produto_artesanal_id: true,
        data: true,
        quantidade: true,
        unidade_id: true,
        lote: true,
        taxa_germinacao: true,
        descricao: true,
        visibility: true,
        denuncias: { where: DENUNCIA_ATIVA, select: { id: true }, take: 1 },
        created_by: true,
        created_at: true,
        responsavel_pessoa_id: true,
        responsavel: { select: responsavelEmbedSelect },
        // Nome mais recente do produto artesanal (histórico append-only).
        produto_artesanal: { select: { id: true, produto_nomes: { orderBy: { created_at: 'desc' as const }, take: 1, select: { nome: true } } } },
        unidade: { select: { id: true, unidade: true } },
        creator: { select: userProfileSelect },
        imagens: {
            where: { deleted: false },
            orderBy: [{ principal: 'desc' as const }, { created_at: 'desc' as const }],
            take: 1,
            select: { imagem: { select: { imagem_url: true } } },
        },
    };

    private static toSummary = (a: any) => ({
        id: a.id,
        tipo: a.tipo as AtividadeTipo,
        subtipo: a.subtipo ?? null,
        rotulo: rotuloAtividade(a.tipo, a.subtipo),
        grupo_id: a.grupo_id,
        produto_artesanal_id: a.produto_artesanal_id,
        data: a.data,
        quantidade: a.quantidade,
        unidade_id: a.unidade_id ?? null,
        unidade: a.unidade ? { id: a.unidade.id, unidade: a.unidade.unidade } : null,
        lote: a.lote,
        taxa_germinacao: a.taxa_germinacao,
        descricao: a.descricao,
        visibility: a.visibility,
        public: a.visibility === 'public',
        denounced: (a.denuncias?.length ?? 0) > 0,
        created_by: a.created_by,
        created_at: a.created_at,
        // D42: de quem é a produção; null = do grupo.
        responsavel_pessoa_id: a.responsavel_pessoa_id ?? null,
        responsavel: toResponsavelEmbed(a.responsavel ?? null),
        produto_artesanal: a.produto_artesanal
            ? { id: a.produto_artesanal.id, nome: a.produto_artesanal.produto_nomes?.[0]?.nome ?? null }
            : null,
        creator: toUserProfile(a.creator),
        imagem_url: a.imagens?.[0]?.imagem?.imagem_url ?? null,
    });
}
