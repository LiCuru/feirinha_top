"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.PushService = void 0;
const web_push_1 = __importDefault(require("web-push"));
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
// Serviços de push dos navegadores (o host do endpoint é um destes ou um
// subdomínio): Chrome/Android/Edge-Chromium (FCM), Firefox (Mozilla), Safari
// (Apple) e Edge legado/Windows (WNS).
const PUSH_HOSTS = [
    'fcm.googleapis.com',
    'android.googleapis.com',
    'push.services.mozilla.com',
    'push.apple.com',
    'notify.windows.com',
];
const MAX_ASSINATURAS_POR_USUARIO = 10;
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
const vapidSubject = process.env.VAPID_SUBJECT || 'mailto:contato@feirinhatop.com';
let configured = false;
if (vapidPublicKey && vapidPrivateKey) {
    web_push_1.default.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    configured = true;
}
else {
    console.warn('[PushService] VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY não configuradas — web push desligado (o sino no app continua funcionando).');
}
class PushService {
    static isConfigured() {
        return configured;
    }
    static getPublicKey() {
        return vapidPublicKey ?? null;
    }
    /**
     * Horas de silêncio (21h–7h, horário de Brasília): a notificação chega,
     * mas sem som — quem dorme cedo e acorda às 5 encontra o aviso de manhã
     * em vez de ser acordado por ele. O corte é fixo por enquanto; quando o
     * horário de pedidos do perfil virar preferência de aviso, entra aqui.
     */
    static emHorarioDeSilencio(agora = new Date()) {
        const hora = Number(new Intl.DateTimeFormat('pt-BR', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' })
            .format(agora));
        return hora >= 21 || hora < 7;
    }
    /**
     * O endpoint de uma assinatura é uma URL para onde ESTE servidor faz POST a
     * cada aviso. Vindo do cliente sem checagem, qualquer conta registrava uma
     * URL própria (ou de dentro da rede) e fazia o servidor requisitá-la —
     * revelando o IP de origem atrás do proxy e alcançando portas internas.
     * Só passam os serviços de push dos navegadores, por HTTPS na porta padrão.
     */
    static endpointValido(endpoint) {
        if (typeof endpoint !== 'string' || endpoint.length > 500)
            return false;
        let url;
        try {
            url = new URL(endpoint);
        }
        catch {
            return false;
        }
        if (url.protocol !== 'https:' || url.port !== '' || url.username || url.password)
            return false;
        const host = url.hostname.toLowerCase();
        return PUSH_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
    }
    /** Registra (ou renova — upsert por endpoint) a assinatura de um navegador. */
    static async subscribe(usuarioId, sub, userAgent) {
        if (!this.endpointValido(sub?.endpoint)) {
            throw new errorHandler_1.ValidationError('Assinatura de push inválida');
        }
        const chaveOk = (v, max) => typeof v === 'string' && v.length > 0 && v.length <= max && /^[A-Za-z0-9_\-+/=]+$/.test(v);
        if (!chaveOk(sub.keys?.p256dh, 200) || !chaveOk(sub.keys?.auth, 100)) {
            throw new errorHandler_1.ValidationError('Assinatura de push inválida');
        }
        // Teto por conta: cada assinatura é um POST a mais por aviso. Passou
        // do teto, as mais antigas saem (aparelho velho, navegador trocado).
        const existentes = await prismaClient_1.prisma.pushSubscription.findMany({
            where: { usuario_id: usuarioId, endpoint: { not: sub.endpoint } },
            orderBy: { created_at: 'desc' },
            select: { id: true },
        });
        if (existentes.length >= MAX_ASSINATURAS_POR_USUARIO) {
            await prismaClient_1.prisma.pushSubscription.deleteMany({
                where: { id: { in: existentes.slice(MAX_ASSINATURAS_POR_USUARIO - 1).map((e) => e.id) } },
            });
        }
        await prismaClient_1.prisma.pushSubscription.upsert({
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
    static async unsubscribe(usuarioId, endpoint) {
        await prismaClient_1.prisma.pushSubscription.deleteMany({ where: { usuario_id: usuarioId, endpoint } });
    }
    /**
     * Envia para TODOS os aparelhos do usuário. Melhor esforço: erros são
     * logados, assinaturas mortas removidas, nada propaga para quem chamou.
     */
    static async sendToUser(usuarioId, payload) {
        if (!configured)
            return;
        const subs = await prismaClient_1.prisma.pushSubscription.findMany({ where: { usuario_id: usuarioId } });
        if (subs.length === 0)
            return;
        const body = JSON.stringify({
            titulo: payload.titulo,
            corpo: payload.corpo ?? '',
            url: payload.url ?? '/',
            tipo: payload.tipo ?? 'aviso',
            silencioso: payload.silencioso ?? this.emHorarioDeSilencio(),
        });
        await Promise.all(subs.map(async (s) => {
            try {
                await web_push_1.default.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, body, 
                // timeout: sem ele uma conexão que nunca responde segurava o socket para sempre.
                { TTL: 60 * 60 * 12, timeout: 10000 });
            }
            catch (e) {
                const status = e?.statusCode;
                if (status === 404 || status === 410) {
                    // Assinatura expirada/revogada — o push service mandou esquecer.
                    await prismaClient_1.prisma.pushSubscription.delete({ where: { id: s.id } }).catch(() => undefined);
                }
                else {
                    console.error(`[PushService] envio falhou (status=${status ?? '?'}) usuario=${usuarioId}:`, e?.message ?? e);
                }
            }
        }));
    }
}
exports.PushService = PushService;
//# sourceMappingURL=pushService.js.map