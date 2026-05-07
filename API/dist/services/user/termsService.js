"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TermsService = void 0;
const prismaClient_1 = require("../../prismaClient");
const GRACE_PERIOD_DAYS = 30;
class TermsService {
    static async getLatestTermos() {
        return prismaClient_1.prisma.termosDeUso.findFirst({ orderBy: { created_at: 'desc' } });
    }
    static async getLatestPolitica() {
        return prismaClient_1.prisma.politicaDePrivacidade.findFirst({ orderBy: { created_at: 'desc' } });
    }
    static async getUserConsentStatus(usuarioId) {
        const [latestTermos, latestPolitica] = await Promise.all([
            TermsService.getLatestTermos(),
            TermsService.getLatestPolitica(),
        ]);
        const now = new Date();
        const checkDoc = async (latestDoc, findSigned) => {
            if (!latestDoc) {
                return { required: false, withinGrace: true, daysRemaining: null, latestId: null, signedId: null };
            }
            const signed = await findSigned();
            if (signed) {
                return { required: false, withinGrace: true, daysRemaining: null, latestId: latestDoc.id, signedId: signed.id };
            }
            const msElapsed = now.getTime() - latestDoc.created_at.getTime();
            const daysElapsed = msElapsed / (1000 * 60 * 60 * 24);
            const daysRemaining = Math.max(0, GRACE_PERIOD_DAYS - daysElapsed);
            const withinGrace = daysElapsed < GRACE_PERIOD_DAYS;
            return { required: true, withinGrace, daysRemaining: Math.ceil(daysRemaining), latestId: latestDoc.id, signedId: null };
        };
        const [termos, politica] = await Promise.all([
            checkDoc(latestTermos, () => prismaClient_1.prisma.usuarioTermosDeUso.findFirst({
                where: { usuario_id: usuarioId, termos_de_uso_id: latestTermos.id, signed: true, revoked: false },
                select: { id: true },
            })),
            checkDoc(latestPolitica, () => prismaClient_1.prisma.usuarioPoliticaDePrivacidade.findFirst({
                where: { usuario_id: usuarioId, politica_de_privacidade_id: latestPolitica.id, signed: true, revoked: false },
                select: { id: true },
            })),
        ]);
        const consentRequired = termos.required || politica.required;
        const gracePeriodExpired = (termos.required && !termos.withinGrace) || (politica.required && !politica.withinGrace);
        return { termos, politica, consentRequired, gracePeriodExpired };
    }
    static async signTermos(usuarioId, termosId) {
        const existing = await prismaClient_1.prisma.usuarioTermosDeUso.findFirst({
            where: { usuario_id: usuarioId, termos_de_uso_id: termosId },
        });
        if (existing) {
            return prismaClient_1.prisma.usuarioTermosDeUso.update({
                where: { id: existing.id },
                data: { signed: true, signed_at: new Date(), revoked: false, revoked_at: null },
            });
        }
        return prismaClient_1.prisma.usuarioTermosDeUso.create({
            data: { termos_de_uso_id: termosId, usuario_id: usuarioId, signed: true, signed_at: new Date() },
        });
    }
    static async signPolitica(usuarioId, politicaId) {
        const existing = await prismaClient_1.prisma.usuarioPoliticaDePrivacidade.findFirst({
            where: { usuario_id: usuarioId, politica_de_privacidade_id: politicaId },
        });
        if (existing) {
            return prismaClient_1.prisma.usuarioPoliticaDePrivacidade.update({
                where: { id: existing.id },
                data: { signed: true, signed_at: new Date(), revoked: false, revoked_at: null },
            });
        }
        return prismaClient_1.prisma.usuarioPoliticaDePrivacidade.create({
            data: { politica_de_privacidade_id: politicaId, usuario_id: usuarioId, signed: true, signed_at: new Date() },
        });
    }
    static async revokeTermos(usuarioId, termosId) {
        const record = await prismaClient_1.prisma.usuarioTermosDeUso.findFirst({
            where: { usuario_id: usuarioId, termos_de_uso_id: termosId, signed: true, revoked: false },
        });
        if (!record)
            return null;
        return prismaClient_1.prisma.usuarioTermosDeUso.update({
            where: { id: record.id },
            data: { revoked: true, revoked_at: new Date() },
        });
    }
    static async revokePolitica(usuarioId, politicaId) {
        const record = await prismaClient_1.prisma.usuarioPoliticaDePrivacidade.findFirst({
            where: { usuario_id: usuarioId, politica_de_privacidade_id: politicaId, signed: true, revoked: false },
        });
        if (!record)
            return null;
        return prismaClient_1.prisma.usuarioPoliticaDePrivacidade.update({
            where: { id: record.id },
            data: { revoked: true, revoked_at: new Date() },
        });
    }
    static async publishTermos(text, createdBy) {
        return prismaClient_1.prisma.termosDeUso.create({ data: { text, created_by: createdBy } });
    }
    static async publishPolitica(text, createdBy) {
        return prismaClient_1.prisma.politicaDePrivacidade.create({ data: { text, created_by: createdBy } });
    }
    static async getUserSignedDocs(usuarioId) {
        const [termosRecords, politicaRecords] = await Promise.all([
            prismaClient_1.prisma.usuarioTermosDeUso.findMany({
                where: { usuario_id: usuarioId },
                include: { termos_de_uso: { select: { id: true, created_at: true } } },
                orderBy: { signed_at: 'desc' },
            }),
            prismaClient_1.prisma.usuarioPoliticaDePrivacidade.findMany({
                where: { usuario_id: usuarioId },
                include: { politica_de_privacidade: { select: { id: true, created_at: true } } },
                orderBy: { signed_at: 'desc' },
            }),
        ]);
        return { termosRecords, politicaRecords };
    }
}
exports.TermsService = TermsService;
//# sourceMappingURL=termsService.js.map