import { createHash } from 'crypto';
import { prisma } from '../../prismaClient';

const REVOKE_GRACE_PERIOD_DAYS = 30;

export interface ConsentDocStatus {
  required: boolean;
  latestId: string | null;
  signedActiveVersionId: string | null;
}

export interface ConsentStatus {
  termos: ConsentDocStatus;
  politica: ConsentDocStatus;
  consentRequired: boolean;
}

type EventRow = { signed: boolean; signed_at: Date | null; revoked: boolean; revoked_at: Date | null };

function eventTimestamp(row: EventRow): number {
  return (row.revoked_at ?? row.signed_at ?? new Date(0)).getTime();
}

type UserRefRaw = {
  id: string;
  email: string;
  usuario_nomes: { nome: string }[];
} | null;

type DocWithUserRefs = {
  creator: UserRefRaw;
  revoker: UserRefRaw;
};

function flattenUserRef(u: UserRefRaw) {
  if (!u) return null;
  return { id: u.id, email: u.email, nome: u.usuario_nomes[0]?.nome ?? null };
}

function flattenUserRefs<T extends DocWithUserRefs>(row: T) {
  return { ...row, creator: flattenUserRef(row.creator), revoker: flattenUserRef(row.revoker) };
}

export interface SignEvidencia { ip?: string | null; userAgent?: string | null }
function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}
/** Tamanho mínimo de um documento publicável — um ToS/política real tem parágrafos, não uma linha. */
export const DOC_MIN_CHARS = 200;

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
const CONSENT_CACHE_MAX = 50_000;
const consentOkUntil = new Map<string, number>();

export interface SignDocsInput { termosId?: string | null; politicaId?: string | null }

export class TermsService {
  static async getLatestTermos() {
    return prisma.termosDeUso.findFirst({
      where: { revoked: false },
      orderBy: { created_at: 'desc' },
    });
  }

  static async getLatestPolitica() {
    return prisma.politicaDePrivacidade.findFirst({
      where: { revoked: false },
      orderBy: { created_at: 'desc' },
    });
  }

  /**
   * A user is "consented" for a document type if their latest event (sign or revoke)
   * for ANY version of that doc is a sign event AND that version is still valid
   * (data_limite IS NULL or in the future).
   */
  static async getUserConsentStatus(usuarioId: string): Promise<ConsentStatus> {
    const now = new Date();

    const [latestTermos, latestPolitica, termosRows, politicaRows] = await Promise.all([
      TermsService.getLatestTermos(),
      TermsService.getLatestPolitica(),
      prisma.usuarioTermosDeUso.findMany({
        where: { usuario_id: usuarioId },
        include: { termos_de_uso: true },
      }),
      prisma.usuarioPoliticaDePrivacidade.findMany({
        where: { usuario_id: usuarioId },
        include: { politica_de_privacidade: true },
      }),
    ]);

    const findSignedActiveVersion = <
      DocKey extends string,
      Row extends EventRow & Record<DocKey, string>,
      Doc extends { id: string; data_limite: Date | null }
    >(
      rows: Row[],
      docIdKey: DocKey,
      docExtractor: (row: Row) => Doc,
    ): string | null => {
      const latestPerDoc = new Map<string, Row>();
      for (const row of rows) {
        const docId = row[docIdKey];
        const existing = latestPerDoc.get(docId);
        if (!existing || eventTimestamp(row) > eventTimestamp(existing)) {
          latestPerDoc.set(docId, row);
        }
      }

      for (const row of latestPerDoc.values()) {
        const isSignEvent = row.signed === true && row.revoked === false;
        if (!isSignEvent) continue;
        const doc = docExtractor(row);
        const stillValid = !doc.data_limite || doc.data_limite.getTime() >= now.getTime();
        if (stillValid) return doc.id;
      }
      return null;
    };

    const termosSigned = findSignedActiveVersion(
      termosRows,
      'termos_de_uso_id',
      (r) => r.termos_de_uso,
    );
    const politicaSigned = findSignedActiveVersion(
      politicaRows,
      'politica_de_privacidade_id',
      (r) => r.politica_de_privacidade,
    );

    const termos: ConsentDocStatus = {
      required: !termosSigned && !!latestTermos,
      latestId: latestTermos?.id ?? null,
      signedActiveVersionId: termosSigned,
    };
    const politica: ConsentDocStatus = {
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
  static async consentPendente(usuarioId: string): Promise<ConsentStatus | null> {
    const until = consentOkUntil.get(usuarioId);
    if (until !== undefined && until > Date.now()) return null;
    const status = await TermsService.getUserConsentStatus(usuarioId);
    if (status.consentRequired) return status;
    if (consentOkUntil.size >= CONSENT_CACHE_MAX) consentOkUntil.clear();
    consentOkUntil.set(usuarioId, Date.now() + CONSENT_OK_TTL_MS);
    return null;
  }

  /** Sem argumento limpa tudo (publicação nova, limpeza de testes). */
  static invalidateConsentCache(usuarioId?: string): void {
    if (usuarioId) consentOkUntil.delete(usuarioId);
    else consentOkUntil.clear();
  }

  // ── Append-only sign events ─────────────────────────────────────────────────

  /**
   * Um clique aceita os dois documentos. Cada aceite continua sendo uma linha
   * própria na tabela do seu documento (a prova é por documento e por versão);
   * a transação garante que não fica meio aceite se o banco falhar no segundo.
   */
  static async signDocumentos(usuarioId: string, ids: SignDocsInput, evidencia?: SignEvidencia) {
    const termosId = ids.termosId || null;
    const politicaId = ids.politicaId || null;
    if (!termosId && !politicaId) throw new Error('Informe termosId e/ou politicaId');

    const [termosDoc, politicaDoc] = await Promise.all([
      termosId ? prisma.termosDeUso.findUnique({ where: { id: termosId }, select: { id: true, text: true } }) : null,
      politicaId ? prisma.politicaDePrivacidade.findUnique({ where: { id: politicaId }, select: { id: true, text: true } }) : null,
    ]);
    if (termosId && !termosDoc) throw new Error('Termos de Uso não encontrado');
    if (politicaId && !politicaDoc) throw new Error('Política de Privacidade não encontrada');

    const agora = new Date();
    const comum = {
      usuario_id: usuarioId,
      signed: true,
      signed_at: agora,
      revoked: false,
      signed_ip: evidencia?.ip?.slice(0, 45) ?? null,
      signed_user_agent: evidencia?.userAgent?.slice(0, 255) ?? null,
    };
    const result = await prisma.$transaction(async (tx) => {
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
  static async signTermos(usuarioId: string, termosId: string, evidencia?: SignEvidencia) {
    const doc = await prisma.termosDeUso.findUnique({ where: { id: termosId }, select: { text: true } });
    TermsService.invalidateConsentCache(usuarioId);
    return prisma.usuarioTermosDeUso.create({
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

  static async signPolitica(usuarioId: string, politicaId: string, evidencia?: SignEvidencia) {
    const doc = await prisma.politicaDePrivacidade.findUnique({ where: { id: politicaId }, select: { text: true } });
    TermsService.invalidateConsentCache(usuarioId);
    return prisma.usuarioPoliticaDePrivacidade.create({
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

  static async publishTermos(text: string, createdBy: string) {
    if (text.trim().length < DOC_MIN_CHARS) throw new Error(`Texto muito curto (mínimo ${DOC_MIN_CHARS} caracteres)`);
    return prisma.$transaction(async (tx) => {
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

  static async publishPolitica(text: string, createdBy: string) {
    if (text.trim().length < DOC_MIN_CHARS) throw new Error(`Texto muito curto (mínimo ${DOC_MIN_CHARS} caracteres)`);
    return prisma.$transaction(async (tx) => {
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
    const rows = await prisma.termosDeUso.findMany({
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
    const rows = await prisma.politicaDePrivacidade.findMany({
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

  static async getUserSignedDocs(usuarioId: string) {
    const [termosRecords, politicaRecords] = await Promise.all([
      prisma.usuarioTermosDeUso.findMany({
        where: { usuario_id: usuarioId },
        include: {
          termos_de_uso: { select: { id: true, created_at: true, data_limite: true, revoked: true } },
        },
        orderBy: [{ signed_at: 'desc' }, { revoked_at: 'desc' }],
      }),
      prisma.usuarioPoliticaDePrivacidade.findMany({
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
