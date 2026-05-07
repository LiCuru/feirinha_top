import { prisma } from '../../prismaClient';

const GRACE_PERIOD_DAYS = 30;

export interface ConsentStatus {
  termos: {
    required: boolean;
    withinGrace: boolean;
    daysRemaining: number | null;
    latestId: string | null;
    signedId: string | null;
  };
  politica: {
    required: boolean;
    withinGrace: boolean;
    daysRemaining: number | null;
    latestId: string | null;
    signedId: string | null;
  };
  consentRequired: boolean;
  gracePeriodExpired: boolean;
}

export class TermsService {
  static async getLatestTermos() {
    return prisma.termosDeUso.findFirst({ orderBy: { created_at: 'desc' } });
  }

  static async getLatestPolitica() {
    return prisma.politicaDePrivacidade.findFirst({ orderBy: { created_at: 'desc' } });
  }

  static async getUserConsentStatus(usuarioId: string): Promise<ConsentStatus> {
    const [latestTermos, latestPolitica] = await Promise.all([
      TermsService.getLatestTermos(),
      TermsService.getLatestPolitica(),
    ]);

    const now = new Date();

    const checkDoc = async (
      latestDoc: { id: string; created_at: Date } | null,
      findSigned: () => Promise<{ id: string } | null>,
    ) => {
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
      checkDoc(latestTermos, () =>
        prisma.usuarioTermosDeUso.findFirst({
          where: { usuario_id: usuarioId, termos_de_uso_id: latestTermos!.id, signed: true, revoked: false },
          select: { id: true },
        }),
      ),
      checkDoc(latestPolitica, () =>
        prisma.usuarioPoliticaDePrivacidade.findFirst({
          where: { usuario_id: usuarioId, politica_de_privacidade_id: latestPolitica!.id, signed: true, revoked: false },
          select: { id: true },
        }),
      ),
    ]);

    const consentRequired = termos.required || politica.required;
    const gracePeriodExpired = (termos.required && !termos.withinGrace) || (politica.required && !politica.withinGrace);

    return { termos, politica, consentRequired, gracePeriodExpired };
  }

  static async signTermos(usuarioId: string, termosId: string) {
    const existing = await prisma.usuarioTermosDeUso.findFirst({
      where: { usuario_id: usuarioId, termos_de_uso_id: termosId },
    });

    if (existing) {
      return prisma.usuarioTermosDeUso.update({
        where: { id: existing.id },
        data: { signed: true, signed_at: new Date(), revoked: false, revoked_at: null },
      });
    }

    return prisma.usuarioTermosDeUso.create({
      data: { termos_de_uso_id: termosId, usuario_id: usuarioId, signed: true, signed_at: new Date() },
    });
  }

  static async signPolitica(usuarioId: string, politicaId: string) {
    const existing = await prisma.usuarioPoliticaDePrivacidade.findFirst({
      where: { usuario_id: usuarioId, politica_de_privacidade_id: politicaId },
    });

    if (existing) {
      return prisma.usuarioPoliticaDePrivacidade.update({
        where: { id: existing.id },
        data: { signed: true, signed_at: new Date(), revoked: false, revoked_at: null },
      });
    }

    return prisma.usuarioPoliticaDePrivacidade.create({
      data: { politica_de_privacidade_id: politicaId, usuario_id: usuarioId, signed: true, signed_at: new Date() },
    });
  }

  static async revokeTermos(usuarioId: string, termosId: string) {
    const record = await prisma.usuarioTermosDeUso.findFirst({
      where: { usuario_id: usuarioId, termos_de_uso_id: termosId, signed: true, revoked: false },
    });
    if (!record) return null;

    return prisma.usuarioTermosDeUso.update({
      where: { id: record.id },
      data: { revoked: true, revoked_at: new Date() },
    });
  }

  static async revokePolitica(usuarioId: string, politicaId: string) {
    const record = await prisma.usuarioPoliticaDePrivacidade.findFirst({
      where: { usuario_id: usuarioId, politica_de_privacidade_id: politicaId, signed: true, revoked: false },
    });
    if (!record) return null;

    return prisma.usuarioPoliticaDePrivacidade.update({
      where: { id: record.id },
      data: { revoked: true, revoked_at: new Date() },
    });
  }

  static async publishTermos(text: string, createdBy: string) {
    return prisma.termosDeUso.create({ data: { text, created_by: createdBy } });
  }

  static async publishPolitica(text: string, createdBy: string) {
    return prisma.politicaDePrivacidade.create({ data: { text, created_by: createdBy } });
  }

  static async getUserSignedDocs(usuarioId: string) {
    const [termosRecords, politicaRecords] = await Promise.all([
      prisma.usuarioTermosDeUso.findMany({
        where: { usuario_id: usuarioId },
        include: { termos_de_uso: { select: { id: true, created_at: true } } },
        orderBy: { signed_at: 'desc' },
      }),
      prisma.usuarioPoliticaDePrivacidade.findMany({
        where: { usuario_id: usuarioId },
        include: { politica_de_privacidade: { select: { id: true, created_at: true } } },
        orderBy: { signed_at: 'desc' },
      }),
    ]);

    return { termosRecords, politicaRecords };
  }
}
