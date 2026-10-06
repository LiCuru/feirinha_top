"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ProducaoGrupoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
class ProducaoGrupoService {
    /** Move a planta/produto pessoal para a partição do grupo (header já autorizado). */
    static async compartilhar(tipo, id, userId, grupoId) {
        const atual = await this.carregar(tipo, id, userId);
        if (atual.grupo_id) {
            throw new errorHandler_1.ValidationError(atual.grupo_id === grupoId
                ? (tipo === 'planta' ? 'Esta planta já é do grupo' : 'Este produto já é do grupo')
                : (tipo === 'planta'
                    ? 'Esta planta já é de outro grupo — devolva para a sua conta antes de compartilhar de novo'
                    : 'Este produto já é de outro grupo — devolva para a sua conta antes de compartilhar de novo'));
        }
        await this.mover(tipo, id, grupoId);
        return { id, grupo_id: grupoId };
    }
    /** Devolve a planta/produto do grupo para a conta pessoal de quem cadastrou. */
    static async devolver(tipo, id, userId) {
        const atual = await this.carregar(tipo, id, userId);
        if (!atual.grupo_id) {
            throw new errorHandler_1.ValidationError(tipo === 'planta' ? 'Esta planta já é pessoal' : 'Este produto já é pessoal');
        }
        // Devolver tira do grupo o registro E o histórico dele (atividades de
        // qualquer integrante, lançamentos, horas — decisão de 2026-09-01: a
        // cadeia volta junta). Por isso a autoria sozinha não basta: quem
        // devolve precisa AINDA cuidar da produção do grupo. Sem esta
        // checagem, quem saiu (ou foi removido) levava embora a produção que
        // o grupo seguiu registrando.
        if (!(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(userId, atual.grupo_id, 'producao', 'gerenciar'))) {
            throw new errorHandler_1.ForbiddenError('Só quem ainda cuida da produção deste grupo pode devolver o registro para a conta pessoal');
        }
        await this.mover(tipo, id, null);
        return { id, grupo_id: null };
    }
    static async carregar(tipo, id, userId) {
        const row = tipo === 'planta'
            ? await prismaClient_1.prisma.plantaOuSemente.findUnique({ where: { id }, select: { created_by: true, grupo_id: true, deleted_at: true } })
            : await prismaClient_1.prisma.produtoArtesanal.findUnique({ where: { id }, select: { created_by: true, grupo_id: true, deleted_at: true } });
        if (!row || row.deleted_at)
            throw new errorHandler_1.NotFoundError(tipo === 'planta' ? 'Planta' : 'Produto artesanal');
        // Só a autoria move: gestores do grupo editam e registram, mas não
        // decidem em nome de quem cadastrou onde a produção dele mora.
        if (row.created_by !== userId) {
            throw new errorHandler_1.ForbiddenError(tipo === 'planta'
                ? 'Só quem cadastrou a planta pode compartilhá-la ou devolvê-la'
                : 'Só quem cadastrou o produto pode compartilhá-lo ou devolvê-lo');
        }
        return row;
    }
    /** Fechamento das atividades do registro: as penduradas nele + toda a cadeia derivada (origem). */
    static async atividadeIds(tipo, id) {
        const diretas = await prismaClient_1.prisma.atividade.findMany({
            where: tipo === 'planta' ? { planta_ou_semente_id: id } : { produto_artesanal_id: id },
            select: { id: true },
        });
        const ids = new Set(diretas.map((a) => a.id));
        let fronteira = [...ids];
        while (fronteira.length > 0) {
            const filhas = await prismaClient_1.prisma.atividade.findMany({
                where: { origem_id: { in: fronteira }, id: { notIn: [...ids] } },
                select: { id: true },
            });
            fronteira = filhas.map((a) => a.id).filter((x) => !ids.has(x));
            for (const x of fronteira)
                ids.add(x);
        }
        return [...ids];
    }
    static async mover(tipo, id, grupoId) {
        const ativIds = await this.atividadeIds(tipo, id);
        if (ativIds.length > 0) {
            const anuncios = await prismaClient_1.prisma.produtoVendaAtividade.count({ where: { atividade_id: { in: ativIds } } });
            if (anuncios > 0) {
                throw new errorHandler_1.ValidationError(tipo === 'planta'
                    ? 'Há anúncio do Mercado apontando a produção desta planta como proveniência — desvincule antes de mover'
                    : 'Há anúncio do Mercado apontando a produção deste produto como proveniência — desvincule antes de mover');
            }
        }
        const ativFilter = ativIds.length > 0 ? { atividade_id: { in: ativIds } } : null;
        const proprioFilter = tipo === 'planta' ? { planta_ou_semente_id: id } : { produto_artesanal_id: id };
        await prismaClient_1.prisma.$transaction(async (tx) => {
            if (tipo === 'planta')
                await tx.plantaOuSemente.update({ where: { id }, data: { grupo_id: grupoId } });
            else
                await tx.produtoArtesanal.update({ where: { id }, data: { grupo_id: grupoId } });
            if (ativIds.length > 0) {
                await tx.atividade.updateMany({ where: { id: { in: ativIds } }, data: { grupo_id: grupoId } });
            }
            // Lançamentos financeiros: os presos direto ao registro e os presos às atividades dele.
            await tx.atividadeFinanceira.updateMany({
                where: { OR: [proprioFilter, ...(ativFilter ? [ativFilter] : [])] },
                data: { grupo_id: grupoId },
            });
            // Horas: trabalho_registro não tem coluna de planta — só produto e atividade.
            const horasOr = ativFilter ? [ativFilter] : [];
            if (tipo === 'produto_artesanal')
                horasOr.push({ produto_artesanal_id: id });
            if (horasOr.length > 0) {
                await tx.trabalhoRegistro.updateMany({ where: { OR: horasOr }, data: { grupo_id: grupoId } });
            }
        });
    }
}
exports.ProducaoGrupoService = ProducaoGrupoService;
//# sourceMappingURL=producaoGrupoService.js.map