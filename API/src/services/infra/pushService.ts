import webpush from 'web-push';
import { prisma } from '../../prismaClient';

/**
 * Web Push por trás do sino: entrega no celular o que a NotificacaoService já
 * registra no app. O caso que motivou tudo: o vendedor está na roça, o
 * comprador anexa o comprovante, e o pedido ficava parado até alguém abrir o
 * site — a latência da baixa é o gargalo do Pix manual, e este serviço a
 * derruba de horas para minutos.
 *
 * Melhores esforços por construção: falha de push NUNCA quebra o fluxo que a
 * disparou. Assinatura morta (404/410 do push service) é removida na hora.
 */

const vapidPublicKey = process.env.VAPID_PUBLIC_KEY;
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY;
const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:contato@feirinha.example';

let configured = false;
if (vapidPublicKey && vapidPrivateKey) {
    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    configured = true;
} else {
    console.warn('[PushService] VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY não configuradas — web push desligado (o sino no app continua funcionando).');
}

export interface PushPayload {
    titulo: string;
    corpo?: string | null;
    /** Rota SPA aberta ao tocar na notificação (ex.: /mercado?venda=<id>). */
    url?: string;
    tipo?: string;
    /** Sem som/vibração — usado nas horas de silêncio. */
    silencioso?: boolean;
}

export class PushService {
    static isConfigured(): boolean {
        return configured;
    }

    static getPublicKey(): string | null {
        return vapidPublicKey ?? null;
    }

    /**
     * Horas de silêncio (21h–7h, horário de Brasília): a notificação chega,
     * mas sem som — quem dorme cedo e acorda às 5 encontra o aviso de manhã
     * em vez de ser acordado por ele. O corte é fixo por enquanto; quando o
     * horário de pedidos do perfil virar preferência de aviso, entra aqui.
     */
    static emHorarioDeSilencio(agora = new Date()): boolean {
        const hora = Number(
            new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' })
                .format(agora),
        );
        return hora >= 21 || hora < 7;
    }

    /** Registra (ou renova — upsert por endpoint) a assinatura de um navegador. */
    static async subscribe(usuarioId: string, sub: { endpoint: string; keys: { p256dh: string; auth: string } }, userAgent?: string) {
        await prisma.pushSubscription.upsert({
            where: { endpoint: sub.endpoint },
            create: {
                usuario_id: usuarioId,
                endpoint: sub.endpoint,
                p256dh: sub.keys.p256dh,
                auth: sub.keys.auth,
                user_agent: userAgent?.slice(0, 255) ?? null,
            },
            // Navegador reinstalado/relogado com outro usuário: o endpoint é o
            // mesmo aparelho, então a assinatura segue o dono atual da sessão.
            update: {
                usuario_id: usuarioId,
                p256dh: sub.keys.p256dh,
                auth: sub.keys.auth,
                user_agent: userAgent?.slice(0, 255) ?? null,
            },
        });
    }

    static async unsubscribe(usuarioId: string, endpoint: string) {
        await prisma.pushSubscription.deleteMany({ where: { usuario_id: usuarioId, endpoint } });
    }

    /**
     * Envia para TODOS os aparelhos do usuário. Melhor esforço: erros são
     * logados, assinaturas mortas removidas, nada propaga para quem chamou.
     */
    static async sendToUser(usuarioId: string, payload: PushPayload): Promise<void> {
        if (!configured) return;
        const subs = await prisma.pushSubscription.findMany({ where: { usuario_id: usuarioId } });
        if (subs.length === 0) return;
        const body = JSON.stringify({
            titulo: payload.titulo,
            corpo: payload.corpo ?? '',
            url: payload.url ?? '/',
            tipo: payload.tipo ?? 'aviso',
            silencioso: payload.silencioso ?? this.emHorarioDeSilencio(),
        });
        await Promise.all(subs.map(async (s) => {
            try {
                await webpush.sendNotification(
                    { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
                    body,
                    { TTL: 60 * 60 * 12 },
                );
            } catch (e: any) {
                const status = e?.statusCode;
                if (status === 404 || status === 410) {
                    // Assinatura expirada/revogada — o push service mandou esquecer.
                    await prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => undefined);
                } else {
                    console.error(`[PushService] envio falhou (status=${status ?? '?'}) usuario=${usuarioId}:`, e?.message ?? e);
                }
            }
        }));
    }
}
