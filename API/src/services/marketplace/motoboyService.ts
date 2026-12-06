import crypto from 'crypto';

/**
 * Motoboy chamado pelo WhatsApp (2026-11-30, D114) — as peças sem banco.
 *
 * Quem entrega toca em "Chamar motoboy" no pedido de Delivery. O site monta
 * uma mensagem com bairros, distância, valor e um LINK; a pessoa envia ao
 * grupo de WhatsApp dos motoboys pelo próprio WhatsApp. O primeiro motoboy
 * que abrir o link e aceitar (nome + WhatsApp, sem conta) leva a corrida, e
 * só ele passa a ver os endereços completos e os contatos.
 *
 * O link é `/corrida/<id do pedido>.<assinatura>`. A assinatura é um HMAC do
 * id com um `nonce` sorteado a cada chamada (compra.frete_motoboy_nonce) e o
 * segredo do servidor: o banco não guarda o link, e cancelar a chamada (que
 * apaga o nonce) mata o link antigo. O motoboy que aceitou recebe uma segunda
 * assinatura, a CHAVE, guardada no aparelho dele: é ela que abre os detalhes.
 * Quem só tem o link do grupo vê "corrida já aceita".
 *
 * Segredo: EMAIL_VERIFY_SECRET (obrigatório no servidor; mesmo uso dos links
 * de descadastro de avisos), com rótulo próprio em cada assinatura.
 */

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assinar(texto: string): string {
    const segredo = process.env.EMAIL_VERIFY_SECRET;
    if (!segredo) throw new Error('EMAIL_VERIFY_SECRET não está configurado');
    return crypto.createHmac('sha256', segredo).update(texto).digest('base64url');
}

function iguais(a: string, b: string): boolean {
    const x = Buffer.from(a);
    const y = Buffer.from(b);
    return x.length === y.length && crypto.timingSafeEqual(x, y);
}

export function novoNonce(): string {
    return crypto.randomBytes(16).toString('hex');
}

/** O que vai no link: `<compraId>.<assinatura>`. */
export function refDaCorrida(compraId: string, nonce: string): string {
    return `${compraId}.${assinar(`motoboy:${compraId}:${nonce}`)}`;
}

/** Separa o `ref` do link. Não confere a assinatura (falta o nonce do banco). */
export function lerRef(ref: unknown): { compraId: string; assinatura: string } | null {
    if (typeof ref !== 'string' || ref.length > 120) return null;
    const i = ref.indexOf('.');
    if (i < 0) return null;
    const compraId = ref.slice(0, i);
    const assinatura = ref.slice(i + 1);
    if (!UUID.test(compraId) || !/^[A-Za-z0-9_-]{43}$/.test(assinatura)) return null;
    return { compraId, assinatura };
}

export function refConfere(compraId: string, nonce: string | null, assinatura: string): boolean {
    if (!nonce) return false;
    return iguais(assinar(`motoboy:${compraId}:${nonce}`), assinatura);
}

/** A chave de quem aceitou: muda a cada aceite (depende do instante dele). */
export function chaveDoAceite(compraId: string, nonce: string, aceitoEm: Date): string {
    return assinar(`motoboy-aceite:${compraId}:${nonce}:${aceitoEm.getTime()}`);
}

export function chaveConfere(compraId: string, nonce: string | null, aceitoEm: Date | null, chave: unknown): boolean {
    if (!nonce || !aceitoEm || typeof chave !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(chave)) return false;
    return iguais(chaveDoAceite(compraId, nonce, aceitoEm), chave);
}

/** WhatsApp brasileiro só com dígitos (DDD + número), ou null. */
export function whatsappBr(v: unknown): string | null {
    let d = String(v ?? '').replace(/\D/g, '');
    if ((d.length === 12 || d.length === 13) && d.startsWith('55')) d = d.slice(2);
    return d.length === 10 || d.length === 11 ? d : null;
}
