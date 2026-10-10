"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TermsService = exports.DOC_MIN_CHARS = void 0;
const crypto_1 = require("crypto");
const prismaClient_1 = require("../../prismaClient");
const REVOKE_GRACE_PERIOD_DAYS = 30;
function eventTimestamp(row) {
    return (row.revoked_at ?? row.signed_at ?? new Date(0)).getTime();
}
function flattenUserRef(u) {
    if (!u)
        return null;
    return { id: u.id, email: u.email, nome: u.usuario_nomes[0]?.nome ?? null };
}
function flattenUserRefs(row) {
    return { ...row, creator: flattenUserRef(row.creator), revoker: flattenUserRef(row.revoker) };
}
function sha256(text) {
    return (0, crypto_1.createHash)('sha256').update(text, 'utf8').digest('hex');
}
/** Tamanho mínimo de um documento publicável — um ToS/política real tem parágrafos, não uma linha. */
exports.DOC_MIN_CHARS = 200;
/**
 * Cache do resultado POSITIVO ("não deve aceite") por usuário.
 *
 * O sessionAuth confere o consentimento em TODA requisição autenticada; sem
 * cache são quatro consultas ao banco por chamada. Só o positivo é guardado:
 * um "deve" é sempre recalculado, então quem acabou de aceitar nunca fica
 * preso num cache velho — mesmo com mais de uma instância da API. O positivo
 * só vira negativo quando a versão aceita expira (data_limite: 30 dias de
 * carência após uma publicação nova), então uma janela de minutos é segura.
 * Invalidado por usuário ao assinar e para todos ao publicar.
 */
const CONSENT_OK_TTL_MS = 5 * 60 * 1000;
const CONSENT_CACHE_MAX = 50000;
const consentOkUntil = new Map();
class TermsService {
    static async getLatestTermos() {
        return prismaClient_1.prisma.termosDeUso.findFirst({
            where: { revoked: false },
            orderBy: { created_at: 'desc' },
        });
    }
    static async getLatestPolitica() {
        return prismaClient_1.prisma.politicaDePrivacidade.findFirst({
            where: { revoked: false },
            orderBy: { created_at: 'desc' },
        });
    }
    /**
     * A user is "consented" for a document type if their latest event (sign or revoke)
     * for ANY version of that doc is a sign event AND that version is still valid
     * (data_limite IS NULL or in the future).
     */
    static async getUserConsentStatus(usuarioId) {
        const now = new Date();
        const [latestTermos, latestPolitica, termosRows, politicaRows] = await Promise.all([
            TermsService.getLatestTermos(),
            TermsService.getLatestPolitica(),
            prismaClient_1.prisma.usuarioTermosDeUso.findMany({
                where: { usuario_id: usuarioId },
                include: { termos_de_uso: true },
            }),
            prismaClient_1.prisma.usuarioPoliticaDePrivacidade.findMany({
                where: { usuario_id: usuarioId },
                include: { politica_de_privacidade: true },
            }),
        ]);
        const findSignedActiveVersion = (rows, docIdKey, docExtractor) => {
            const latestPerDoc = new Map();
            for (const row of rows) {
                const docId = row[docIdKey];
                const existing = latestPerDoc.get(docId);
                if (!existing || eventTimestamp(row) > eventTimestamp(existing)) {
                    latestPerDoc.set(docId, row);
                }
            }
            for (const row of latestPerDoc.values()) {
                const isSignEvent = row.signed === true && row.revoked === false;
                if (!isSignEvent)
                    continue;
                const doc = docExtractor(row);
                const stillValid = !doc.data_limite || doc.data_limite.getTime() >= now.getTime();
                if (stillValid)
                    return doc.id;
            }
            return null;
        };
        const termosSigned = findSignedActiveVersion(termosRows, 'termos_de_uso_id', (r) => r.termos_de_uso);
        const politicaSigned = findSignedActiveVersion(politicaRows, 'politica_de_privacidade_id', (r) => r.politica_de_privacidade);
        const termos = {
            required: !termosSigned && !!latestTermos,
            latestId: latestTermos?.id ?? null,
            signedActiveVersionId: termosSigned,
        };
        const politica = {
            required: !politicaSigned && !!latestPolitica,
            latestId: latestPolitica?.id ?? null,
            signedActiveVersionId: politicaSigned,
        };
        return {
            termos,
            politica,
            consentRequired: termos.required || politica.required,
        };
    }
    /**
     * Versão para o middleware: `null` = em dia (pode vir do cache); senão o
     * status completo, que vai no corpo do 403 para a tela de aceite.
     */
    static async consentPendente(usuarioId) {
        const until = consentOkUntil.get(usuarioId);
        if (until !== undefined && until > Date.now())
            return null;
        const status = await TermsService.getUserConsentStatus(usuarioId);
        if (status.consentRequired)
            return status;
        if (consentOkUntil.size >= CONSENT_CACHE_MAX)
            consentOkUntil.clear();
        consentOkUntil.set(usuarioId, Date.now() + CONSENT_OK_TTL_MS);
        return null;
    }
    /** Sem argumento limpa tudo (publicação nova, limpeza de testes). */
    static invalidateConsentCache(usuarioId) {
        if (usuarioId)
            consentOkUntil.delete(usuarioId);
        else
            consentOkUntil.clear();
    }
    // ── Append-only sign events ─────────────────────────────────────────────────
    /**
     * Um clique aceita os dois documentos. Cada aceite continua sendo uma linha
     * própria na tabela do seu documento (a prova é por documento e por versão);
     * a transação garante que não fica meio aceite se o banco falhar no segundo.
     */
    static async signDocumentos(usuarioId, ids, evidencia) {
        const termosId = ids.termosId || null;
        const politicaId = ids.politicaId || null;
        if (!termosId && !politicaId)
            throw new Error('Informe termosId e/ou politicaId');
        const [termosDoc, politicaDoc] = await Promise.all([
            termosId ? prismaClient_1.prisma.termosDeUso.findUnique({ where: { id: termosId }, select: { id: true, text: true } }) : null,
            politicaId ? prismaClient_1.prisma.politicaDePrivacidade.findUnique({ where: { id: politicaId }, select: { id: true, text: true } }) : null,
        ]);
        if (termosId && !termosDoc)
            throw new Error('Termos de Uso não encontrado');
        if (politicaId && !politicaDoc)
            throw new Error('Política de Privacidade não encontrada');
        const agora = new Date();
        const comum = {
            usuario_id: usuarioId,
            signed: true,
            signed_at: agora,
            revoked: false,
            signed_ip: evidencia?.ip?.slice(0, 45) ?? null,
            signed_user_agent: evidencia?.userAgent?.slice(0, 255) ?? null,
        };
        const result = await prismaClient_1.prisma.$transaction(async (tx) => {
            const termos = termosDoc
                ? await tx.usuarioTermosDeUso.create({ data: { ...comum, termos_de_uso_id: termosDoc.id, signed_text_sha256: sha256(termosDoc.text) } })
                : null;
            const politica = politicaDoc
                ? await tx.usuarioPoliticaDePrivacidade.create({ data: { ...comum, politica_de_privacidade_id: politicaDoc.id, signed_text_sha256: sha256(politicaDoc.text) } })
                : null;
            return { termos, politica };
        });
        TermsService.invalidateConsentCache(usuarioId);
        return result;
    }
    /**
     * Evidência do aceite (LGPD art. 8º §1º — o ônus da prova é do controlador):
     * IP, user-agent e o SHA-256 do texto exato que a pessoa viu. `evidencia`
     * é opcional para não quebrar chamadas internas/testes antigos.
     */
    static async signTermos(usuarioId, termosId, evidencia) {
        const doc = await prismaClient_1.prisma.termosDeUso.findUnique({ where: { id: termosId }, select: { text: true } });
        TermsService.invalidateConsentCache(usuarioId);
        return prismaClient_1.prisma.usuarioTermosDeUso.create({
            data: {
                termos_de_uso_id: termosId,
                usuario_id: usuarioId,
                signed: true,
                signed_at: new Date(),
                revoked: false,
                signed_ip: evidencia?.ip?.slice(0, 45) ?? null,
                signed_user_agent: evidencia?.userAgent?.slice(0, 255) ?? null,
                signed_text_sha256: doc ? sha256(doc.text) : null,
            },
        });
    }
    static async signPolitica(usuarioId, politicaId, evidencia) {
        const doc = await prismaClient_1.prisma.politicaDePrivacidade.findUnique({ where: { id: politicaId }, select: { text: true } });
        TermsService.invalidateConsentCache(usuarioId);
        return prismaClient_1.prisma.usuarioPoliticaDePrivacidade.create({
            data: {
                politica_de_privacidade_id: politicaId,
                usuario_id: usuarioId,
                signed: true,
                signed_at: new Date(),
                revoked: false,
                signed_ip: evidencia?.ip?.slice(0, 45) ?? null,
                signed_user_agent: evidencia?.userAgent?.slice(0, 255) ?? null,
                signed_text_sha256: doc ? sha256(doc.text) : null,
            },
        });
    }
    // ── Admin: publish auto-retires previous version with 30-day grace ──────────
    static async publishTermos(text, createdBy) {
        if (text.trim().length < exports.DOC_MIN_CHARS)
            throw new Error(`Texto muito curto (mínimo ${exports.DOC_MIN_CHARS} caracteres)`);
        return prismaClient_1.prisma.$transaction(async (tx) => {
            const previous = await tx.termosDeUso.findFirst({
                where: { revoked: false },
                orderBy: { created_at: 'desc' },
            });
            const now = new Date();
            if (previous) {
                const dataLimite = new Date(now.getTime() + REVOKE_GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000);
                await tx.termosDeUso.update({
                    where: { id: previous.id },
                    data: { revoked: true, revoked_by: createdBy, revoked_at: now, data_limite: dataLimite },
                });
            }
            return tx.termosDeUso.create({ data: { text, created_by: createdBy } });
        }).then((doc) => { TermsService.invalidateConsentCache(); return doc; });
    }
    static async publishPolitica(text, createdBy) {
        if (text.trim().length < exports.DOC_MIN_CHARS)
            throw new Error(`Texto muito curto (mínimo ${exports.DOC_MIN_CHARS} caracteres)`);
        return prismaClient_1.prisma.$transaction(async (tx) => {
            const previous = await tx.politicaDePrivacidade.findFirst({
                where: { revoked: false },
                orderBy: { created_at: 'desc' },
            });
            const now = new Date();
            if (previous) {
                const dataLimite = new Date(now.getTime() + REVOKE_GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000);
                await tx.politicaDePrivacidade.update({
                    where: { id: previous.id },
                    data: { revoked: true, revoked_by: createdBy, revoked_at: now, data_limite: dataLimite },
                });
            }
            return tx.politicaDePrivacidade.create({ data: { text, created_by: createdBy } });
        }).then((doc) => { TermsService.invalidateConsentCache(); return doc; });
    }
    // ── Admin: full publication history with creator + revoker ─────────────────
    static async getTermosHistory() {
        const rows = await prismaClient_1.prisma.termosDeUso.findMany({
            orderBy: { created_at: 'desc' },
            include: {
                creator: {
                    select: {
                        id: true,
                        email: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
                revoker: {
                    select: {
                        id: true,
                        email: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
            },
        });
        return rows.map(flattenUserRefs);
    }
    static async getPoliticaHistory() {
        const rows = await prismaClient_1.prisma.politicaDePrivacidade.findMany({
            orderBy: { created_at: 'desc' },
            include: {
                creator: {
                    select: {
                        id: true,
                        email: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
                revoker: {
                    select: {
                        id: true,
                        email: true,
                        usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } },
                    },
                },
            },
        });
        return rows.map(flattenUserRefs);
    }
    static async getUserSignedDocs(usuarioId) {
        const [termosRecords, politicaRecords] = await Promise.all([
            prismaClient_1.prisma.usuarioTermosDeUso.findMany({
                where: { usuario_id: usuarioId },
                include: {
                    termos_de_uso: { select: { id: true, created_at: true, data_limite: true, revoked: true } },
                },
                orderBy: [{ signed_at: 'desc' }, { revoked_at: 'desc' }],
            }),
            prismaClient_1.prisma.usuarioPoliticaDePrivacidade.findMany({
                where: { usuario_id: usuarioId },
                include: {
                    politica_de_privacidade: { select: { id: true, created_at: true, data_limite: true, revoked: true } },
                },
                orderBy: [{ signed_at: 'desc' }, { revoked_at: 'desc' }],
            }),
        ]);
        return { termosRecords, politicaRecords };
    }
}
exports.TermsService = TermsService;
//# sourceMappingURL=termsService.js.map