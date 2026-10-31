import { prisma } from '../../prismaClient';

/**
 * Plantas → produtos (2026-10-26): o pedaço que faltou na unificação da
 * produção (11/10). Naquele dia a tela de Produção passou a mostrar só
 * produtos (cards) e as produções penduradas neles; a lista de plantas saiu
 * da tela, mas as plantas ficaram no banco — fantasmas com produções que
 * ainda apareciam no seletor do anúncio e que ninguém conseguia abrir,
 * devolver ou excluir.
 *
 * Aqui cada planta vira um produto IGUAL, com o MESMO id (nada que apontava
 * para ela se perde): nomes, descrições, fotos e trocas de visibilidade
 * copiados com autoria e data; produções e lançamentos financeiros passam a
 * pendurar no produto (a espécie e a variedade da planta ficam gravadas na
 * própria produção, que já tinha os campos); o histórico do card muda só o
 * tipo. A planta fica marcada como excluída, para auditoria — a tabela não
 * cai agora. Idempotente: planta cujo produto já existe é pulada.
 */
export type ResultadoMigracao = 'migrada' | 'ja_migrada' | 'nao_existe';

export class PlantaParaProdutoService {
    static async migrarPlanta(plantaId: string): Promise<ResultadoMigracao> {
        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            include: {
                planta_nomes: true,
                planta_descricoes: true,
                planta_imagens: true,
                public_changes: true,
            },
        });
        if (!planta) return 'nao_existe';
        if (await prisma.produtoArtesanal.findUnique({ where: { id: plantaId }, select: { id: true } })) return 'ja_migrada';

        await prisma.$transaction(async (tx) => {
            await tx.produtoArtesanal.create({
                data: {
                    id: planta.id,
                    grupo_id: planta.grupo_id,
                    visibility: planta.visibility,
                    created_by: planta.created_by,
                    responsavel_pessoa_id: planta.responsavel_pessoa_id,
                    created_at: planta.created_at,
                    deleted_at: planta.deleted_at,
                    deleted_by: planta.deleted_by,
                },
            });
            if (planta.planta_nomes.length) {
                await tx.produtoArtesanalNome.createMany({
                    data: planta.planta_nomes.map((n) => ({ produto_artesanal_id: planta.id, nome: n.nome, created_by: n.created_by, created_at: n.created_at })),
                });
            }
            if (planta.planta_descricoes.length) {
                await tx.produtoArtesanalDescricao.createMany({
                    data: planta.planta_descricoes.map((d) => ({ produto_artesanal_id: planta.id, descricao: d.descricao, created_by: d.created_by, created_at: d.created_at })),
                });
            }
            if (planta.planta_imagens.length) {
                await tx.produtoArtesanalImagem.createMany({
                    data: planta.planta_imagens.map((i) => ({
                        produto_artesanal_id: planta.id, imagem_id: i.imagem_id, principal: i.principal,
                        created_by: i.created_by, created_at: i.created_at,
                        deleted: i.deleted, deleted_by: i.deleted_by, deleted_at: i.deleted_at,
                    })),
                });
            }
            if (planta.public_changes.length) {
                await tx.produtoArtesanalPublic.createMany({
                    data: planta.public_changes.map((p) => ({ produto_artesanal_id: planta.id, visibility: p.visibility, public_by: p.public_by, public_at: p.public_at })),
                });
            }
            // Produções: passam a pendurar no produto; espécie e variedade da
            // planta ficam gravadas na produção que ainda não as tinha.
            await tx.atividade.updateMany({
                where: { planta_ou_semente_id: planta.id },
                data: { produto_artesanal_id: planta.id, planta_ou_semente_id: null },
            });
            await tx.atividade.updateMany({
                where: { produto_artesanal_id: planta.id, especie_id: null },
                data: { especie_id: planta.especie_id },
            });
            if (planta.variedade_id) {
                await tx.atividade.updateMany({
                    where: { produto_artesanal_id: planta.id, variedade_id: null },
                    data: { variedade_id: planta.variedade_id },
                });
            }
            await tx.atividadeFinanceira.updateMany({
                where: { planta_ou_semente_id: planta.id },
                data: { produto_artesanal_id: planta.id, planta_ou_semente_id: null },
            });
            await tx.cardHistorico.updateMany({
                where: { entidade_tipo: 'planta', entidade_id: planta.id },
                data: { entidade_tipo: 'produto_artesanal' },
            });
            if (!planta.deleted_at) {
                await tx.plantaOuSemente.update({
                    where: { id: planta.id },
                    data: { deleted_at: new Date(), deleted_by: planta.created_by },
                });
            }
        });
        return 'migrada';
    }

    /** Todas as plantas (vivas e excluídas), ou só `ids`. Pula as já migradas. */
    static async migrarTodas(opts: { ids?: string[] } = {}): Promise<{ migradas: string[]; ja_migradas: number }> {
        const plantas = await prisma.plantaOuSemente.findMany({
            where: opts.ids ? { id: { in: opts.ids } } : {},
            orderBy: { created_at: 'asc' },
            select: { id: true },
        });
        const migradas: string[] = [];
        let jaMigradas = 0;
        for (const p of plantas) {
            const r = await this.migrarPlanta(p.id);
            if (r === 'migrada') migradas.push(p.id);
            else if (r === 'ja_migrada') jaMigradas++;
        }
        return { migradas, ja_migradas: jaMigradas };
    }
}
