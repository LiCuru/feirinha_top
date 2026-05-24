import { existsSync, readFileSync } from 'fs';
import * as https from 'https';
import { randomUUID } from 'crypto';
import axios from 'axios';
import { AppError } from '../../middleware/errorHandler';

/**
 * EFI / Efí (ex-Gerencianet) PIX integration — immediate charges (cob).
 *
 * This is an **env-gated seam** (same pattern as the geo services): the real
 * Efí API is called only when the EFI_* env vars are present. Without them the
 * service reports `isConfigured() === false` and the order endpoints return a
 * clear 503 instead of crashing — so the marketplace MVP runs end-to-end in dev
 * without payment credentials.
 *
 * Required env to go live:
 *   EFI_CLIENT_ID        — OAuth client id (PIX app)
 *   EFI_CLIENT_SECRET    — OAuth client secret
 *   EFI_CERT_PATH        — path to the Efí client certificate (.p12/.pfx or .pem)
 *   EFI_CERT_PASSPHRASE  — passphrase for the .p12 (optional)
 *   EFI_PIX_KEY          — the receiving PIX key (chave) charges are credited to
 *   EFI_SANDBOX          — 'true' to hit homologação (pix-h), else production
 *
 * Efí PIX uses mutual TLS: every request carries the client certificate. We do
 * that with a Node https.Agent on the axios instance.
 */

const SANDBOX_BASE = 'https://pix-h.api.efipay.com.br';
const PROD_BASE = 'https://pix.api.efipay.com.br';

interface EfiChargeResult {
    txid: string;
    locId: number | null;
    pixCopiaCola: string;
    qrcodeImagem: string | null;
    expiracaoSegundos: number;
}

let cachedToken: { value: string; expiresAt: number } | null = null;
let cachedAgent: https.Agent | null = null;

export class EfiPixService {
    /** True only when every credential needed to talk to Efí is present. */
    static isConfigured(): boolean {
        return Boolean(
            process.env.EFI_CLIENT_ID &&
                process.env.EFI_CLIENT_SECRET &&
                process.env.EFI_CERT_PATH &&
                process.env.EFI_PIX_KEY,
        );
    }

    private static baseUrl(): string {
        return process.env.EFI_SANDBOX === 'true' ? SANDBOX_BASE : PROD_BASE;
    }

    /** mTLS agent built from the Efí client certificate (.p12/.pfx or .pem). */
    private static agent(): https.Agent {
        if (cachedAgent) return cachedAgent;
        const certPath = process.env.EFI_CERT_PATH!;
        if (!existsSync(certPath)) {
            throw new AppError(503, `Certificado Efí não encontrado em ${certPath}`, 'EFI_CERT_MISSING');
        }
        const cert = readFileSync(certPath);
        const isPem = /\.pem$/i.test(certPath);
        cachedAgent = new https.Agent(
            isPem
                ? { cert, key: cert, keepAlive: true }
                : { pfx: cert, passphrase: process.env.EFI_CERT_PASSPHRASE ?? '', keepAlive: true },
        );
        return cachedAgent;
    }

    /** OAuth2 client-credentials token, cached until ~60s before it expires. */
    private static async getToken(): Promise<string> {
        if (cachedToken && cachedToken.expiresAt > Date.now()) return cachedToken.value;

        const basic = Buffer.from(
            `${process.env.EFI_CLIENT_ID}:${process.env.EFI_CLIENT_SECRET}`,
        ).toString('base64');

        const { data } = await axios.post(
            `${this.baseUrl()}/oauth/token`,
            { grant_type: 'client_credentials' },
            {
                httpsAgent: this.agent(),
                headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/json' },
                timeout: 15000,
            },
        );
        const token = data?.access_token as string | undefined;
        if (!token) throw new AppError(502, 'Efí não retornou access_token', 'EFI_AUTH_FAILED');
        cachedToken = {
            value: token,
            expiresAt: Date.now() + Math.max(0, (Number(data.expires_in ?? 3600) - 60)) * 1000,
        };
        return token;
    }

    /** A fresh txid: 32 hex chars (matches Efí's [A-Za-z0-9]{26,35}). */
    static newTxid(): string {
        return randomUUID().replace(/-/g, '');
    }

    /**
     * Create an immediate PIX charge (cob) for `valorCentavos` and return its
     * copia-e-cola + QR image. Throws an AppError (503/502) when unconfigured or
     * when Efí rejects the request — callers surface this to the buyer.
     */
    static async createCharge(args: {
        valorCentavos: number;
        descricao?: string;
        expiracaoSegundos?: number;
        txid?: string;
    }): Promise<EfiChargeResult> {
        if (!this.isConfigured()) {
            throw new AppError(503, 'Pagamento PIX (Efí) não configurado no servidor', 'EFI_NOT_CONFIGURED');
        }
        const token = await this.getToken();
        const txid = args.txid ?? this.newTxid();
        const expiracaoSegundos = args.expiracaoSegundos ?? 3600;
        const valor = (args.valorCentavos / 100).toFixed(2);

        const cob = await axios.put(
            `${this.baseUrl()}/v2/cob/${txid}`,
            {
                calendario: { expiracao: expiracaoSegundos },
                valor: { original: valor },
                chave: process.env.EFI_PIX_KEY,
                solicitacaoPagador: args.descricao?.slice(0, 140) || 'Compra na Feirinha da Esquina',
            },
            {
                httpsAgent: this.agent(),
                headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                timeout: 15000,
            },
        );

        const locId: number | null = cob.data?.loc?.id ?? null;
        let pixCopiaCola: string = cob.data?.pixCopiaECola ?? '';
        let qrcodeImagem: string | null = null;

        // Older API responses omit pixCopiaECola on the cob; fetch the QR from loc.
        if (locId != null) {
            try {
                const qr = await axios.get(`${this.baseUrl()}/v2/loc/${locId}/qrcode`, {
                    httpsAgent: this.agent(),
                    headers: { Authorization: `Bearer ${token}` },
                    timeout: 15000,
                });
                pixCopiaCola = pixCopiaCola || qr.data?.qrcode || '';
                qrcodeImagem = qr.data?.imagemQrcode ?? null;
            } catch {
                /* QR image is best-effort; copia-e-cola from the cob still works. */
            }
        }

        if (!pixCopiaCola) {
            throw new AppError(502, 'Efí não retornou o código PIX (copia e cola)', 'EFI_NO_BRCODE');
        }
        return { txid, locId, pixCopiaCola, qrcodeImagem, expiracaoSegundos };
    }

    /**
     * Confirm a charge was actually paid by reading it back from Efí. Used by the
     * webhook handler (never trust the webhook body alone). Returns true when the
     * cob status is CONCLUIDA.
     */
    static async isCharguePaid(txid: string): Promise<boolean> {
        if (!this.isConfigured()) return false;
        const token = await this.getToken();
        const { data } = await axios.get(`${this.baseUrl()}/v2/cob/${txid}`, {
            httpsAgent: this.agent(),
            headers: { Authorization: `Bearer ${token}` },
            timeout: 15000,
        });
        return data?.status === 'CONCLUIDA';
    }
}
