"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.ConsentimentoDocumentoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const comunidadeTradicionalService_1 = require("./comunidadeTradicionalService");
/**
 * Phase 7 — image-backed PIC (Consentimento Prévio Informado) document.
 * Same upload pipeline marketplace seed-seller authorization uses: the
 * client first uploads via `POST /imagens` (multipart, returns the imagem
 * row), then attaches the resulting imagem_id to a community here.
 *
 * Only the community's representante may attach. Documents are revocable,
 * and revoked documents are filtered out of the contribution flow — so the
 * representante effectively controls the consent lifecycle without the
 * platform having to delete the audit row.
 */
class ConsentimentoDocumentoService {
    static async attach(userId, comunidadeId, imagemId, descricao) {
        // Representante check throws ForbiddenError if not authorized.
        await comunidadeTradicionalService_1.ComunidadeTradicionalService.assertIsRepresentante(comunidadeId, userId);
        const imgId = typeof imagemId === 'string' && imagemId.trim()
            ? imagemId.trim() : '';
        if (!imgId) {
            throw new errorHandler_1.ValidationError('Anexe a imagem do documento de consentimento');
        }
        // Make sure the image was uploaded by this user — same defense
        // marketplace uses to keep one user from attaching another user's
        // imagem row.
        const img = await prismaClient_1.prisma.imagem.findUnique({
            where: { id: imgId },
            select: { id: true, uploaded_by: true, deleted: true },
        });
        if (!img || img.deleted)
            throw new errorHandler_1.NotFoundError('Imagem');
        if (img.uploaded_by !== userId) {
            throw new errorHandler_1.ForbiddenError('A imagem não pertence ao usuário');
        }
        const desc = typeof descricao === 'string' ? descricao.trim() : '';
        const cleanDesc = desc.length > 255 ? desc.slice(0, 255) : (desc || null);
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`INSERT INTO consentimento_documento
               (comunidade_id, imagem_id, descricao, anexado_por)
             VALUES ($1::uuid, $2::uuid, $3, $4::uuid)
             RETURNING id`, comunidadeId, imgId, cleanDesc, userId);
        return { id: rows[0].id };
    }
    /**
     * Validate that the document exists, belongs to the given community,
     * and is not revogado. Used by EspecieProfileService.parseTaxonomy
     * when accepting a CTA contribution.
     */
    static async assertActiveForCommunity(docId, comunidadeId) {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT id, comunidade_id, revogado
             FROM consentimento_documento WHERE id = $1::uuid LIMIT 1`, docId);
        if (rows.length === 0)
            throw new errorHandler_1.NotFoundError('Documento de consentimento');
        if (rows[0].comunidade_id !== comunidadeId) {
            throw new errorHandler_1.ValidationError('O documento não pertence à comunidade indicada');
        }
        if (rows[0].revogado) {
            throw new errorHandler_1.ConflictError('O documento de consentimento foi revogado');
        }
    }
    /**
     * List PIC documents attached to a community. Includes revoked ones —
     * the frontend gets to filter for display, but the audit trail stays
     * intact.
     */
    static async listForCommunity(comunidadeId) {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT c.id, c.comunidade_id, c.imagem_id, c.descricao,
                    c.anexado_em, c.revogado, c.revogado_em,
                    i.imagem_url
             FROM consentimento_documento c
             LEFT JOIN imagem i ON i.id = c.imagem_id AND i.deleted = FALSE
             WHERE c.comunidade_id = $1::uuid
             ORDER BY c.anexado_em DESC`, comunidadeId);
        return rows;
    }
    /**
     * Revoke a PIC. Only the representante may revoke. Idempotent on
     * already-revoked rows would re-stamp `revogado_em` — we reject that
     * instead to keep the audit trail clean.
     */
    static async revoke(userId, docId) {
        const rows = await prismaClient_1.prisma.$queryRawUnsafe(`SELECT comunidade_id, revogado
             FROM consentimento_documento WHERE id = $1::uuid LIMIT 1`, docId);
        if (rows.length === 0)
            throw new errorHandler_1.NotFoundError('Documento de consentimento');
        if (rows[0].revogado) {
            throw new errorHandler_1.ConflictError('Documento já estava revogado');
        }
        await comunidadeTradicionalService_1.ComunidadeTradicionalService.assertIsRepresentante(rows[0].comunidade_id, userId);
        await prismaClient_1.prisma.$executeRawUnsafe(`UPDATE consentimento_documento
             SET revogado = TRUE, revogado_por = $2::uuid, revogado_em = NOW()
             WHERE id = $1::uuid`, docId, userId);
        return { id: docId, revogado: true };
    }
}
exports.ConsentimentoDocumentoService = ConsentimentoDocumentoService;
//# sourceMappingURL=consentimentoDocumentoService.js.map