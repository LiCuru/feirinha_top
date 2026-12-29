/**
 * Pagamento Pix MANUAL — o único modo do marketplace (D40, 2026-10-12: a
 * integração com PSP foi removida; a plataforma não é intermediadora
 * financeira).
 *
 * O dinheiro nunca passa pela plataforma: a cobrança é um BR Code Pix
 * ESTÁTICO apontando direto para a chave do vendedor (venda pessoal) ou do
 * grupo (venda grupo-branded). O comprador paga pelo app do banco dele,
 * anexa o comprovante ao pedido (ou manda pelo WhatsApp), e o VENDEDOR dá a
 * baixa em "Vendas feitas" (markPaidByTxid, com ator na auditoria).
 *
 * Não existe "pagar de graça": só o vendedor — quem veria o dinheiro cair na
 * própria conta — confirma o pagamento. A plataforma não recebe Pix de
 * ninguém (D78, 2026-11-01: sem mensalidade; a conta com API Pix saiu).
 *
 * Exceção (D123, 2026-12-09): o grupo cuja conta quem fez o deploy ligou por
 * PIX_BANCO_* tem a cobrança criada no banco DELE e conferida pela varredura
 * (pixBanco/). O dinheiro segue caindo direto na conta do grupo, e a baixa
 * manual daqui continua valendo como reserva.
 *
 * O BR Code segue o padrão EMV®-QRCPS do Bacen (Manual de Padrões para
 * Iniciação do Pix): payload estático, GUI br.gov.bcb.pix, CRC16-CCITT.
 * Qualquer app de banco lê tanto o QR quanto o copia-e-cola.
 */

import { randomUUID } from 'crypto';
import QRCode from 'qrcode';

/** Um campo TLV do EMV: id (2 dígitos) + tamanho (2 dígitos) + valor. */
function emv(id: string, value: string): string {
    return `${id}${String(value.length).padStart(2, '0')}${value}`;
}

/** CRC16-CCITT (polinômio 0x1021, init 0xFFFF) — campo 63 do BR Code. */
export function crc16(payload: string): string {
    let crc = 0xffff;
    for (let i = 0; i < payload.length; i++) {
        crc ^= payload.charCodeAt(i) << 8;
        for (let b = 0; b < 8; b++) {
            crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
        }
    }
    return crc.toString(16).toUpperCase().padStart(4, '0');
}

/**
 * Campos de texto do EMV aceitam um subconjunto ASCII — remove acentos e
 * qualquer coisa fora de [A-Za-z0-9 .-], colapsa espaços e corta em `max`.
 */
function sanitizeTexto(s: string | null | undefined, max: number, fallback: string): string {
    const limpo = (s ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^A-Za-z0-9 .-]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
        .trim();
    return limpo || fallback;
}

export class PixManualService {
    /** Identificador interno da cobrança: 32 hex (nunca vai ao Bacen). */
    static newTxid(): string {
        return randomUUID().replace(/-/g, '');
    }

    /**
     * BR Code Pix estático (copia-e-cola). `ref` vira o campo 62-05 (até 25
     * caracteres alfanuméricos) — aparece no extrato de quem paga, o que ajuda
     * o vendedor a casar comprovante × pedido.
     */
    static montarCopiaCola(args: { chave: string; valor: number; nome?: string | null; cidade?: string | null; ref?: string | null }): string {
        const ref = (args.ref ?? '').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
        const semCrc =
            emv('00', '01') +
            emv('01', '11') + // ponto de iniciação: estático
            emv('26', emv('00', 'br.gov.bcb.pix') + emv('01', args.chave)) +
            emv('52', '0000') +
            emv('53', '986') +
            emv('54', args.valor.toFixed(2)) +
            emv('58', 'BR') +
            emv('59', sanitizeTexto(args.nome, 25, 'FEIRINHA DA ESQUINA')) +
            emv('60', sanitizeTexto(args.cidade, 15, 'BRASIL')) +
            emv('62', emv('05', ref)) +
            '6304';
        return semCrc + crc16(semCrc);
    }

    /**
     * Renderiza um copia-e-cola (BR Code) como PNG data-URL para exibir o QR
     * escaneável direto no app (`qr_code_base64`, `<img class="pix-qr">`). Retorna null em falha
     * (o copia-e-cola de texto continua servindo).
     */
    static async montarQrCodeBase64(copiaCola: string): Promise<string | null> {
        try {
            return await QRCode.toDataURL(copiaCola, { errorCorrectionLevel: 'M', margin: 1, width: 240 });
        } catch (err: any) {
            console.error('[PixManual] montarQrCodeBase64 falhou:', err?.message);
            return null;
        }
    }

    /**
     * "Cobrança" manual: o txid é nosso (nunca vai ao Bacen) — serve de chave
     * interna para a baixa do vendedor.
     *
     * Expiração longa (24h): a confirmação depende de gente — comprovante no
     * WhatsApp, vendedor conferir o extrato — não de webhook.
     */
    static criarCobranca(args: { valorCentavos: number; chave: string; nome?: string | null }): {
        txid: string; locId: null; pixCopiaCola: string; qrcodeImagem: null; expiracaoSegundos: number;
    } {
        const txid = this.newTxid();
        return {
            txid,
            locId: null,
            pixCopiaCola: this.montarCopiaCola({ chave: args.chave, valor: args.valorCentavos / 100, nome: args.nome, ref: txid }),
            qrcodeImagem: null,
            expiracaoSegundos: 24 * 3600,
        };
    }
}
