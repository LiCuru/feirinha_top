#!/usr/bin/env ts-node
/**
 * register-efi-webhook.ts
 *
 * Register (or inspect) the Efí PIX webhook for the receiving key, so Efí POSTs
 * payment notifications to this server. Structure-only / env-gated: it only runs
 * with real EFI credentials + a public HTTPS URL.
 *
 * Usage (from API/):
 *   # register EFI_WEBHOOK_URL on the PIX key
 *   EFI_CLIENT_ID=… EFI_CLIENT_SECRET=… EFI_CERT_PATH=… EFI_PIX_KEY=… \
 *   EFI_WEBHOOK_URL="https://api.seu-dominio.com/webhooks/efi/pix?secret=$EFI_WEBHOOK_SECRET" \
 *     npx ts-node scripts/register-efi-webhook.ts
 *
 *   # inspect the currently-registered webhook
 *   npx ts-node scripts/register-efi-webhook.ts --get
 *
 * Recommended env:
 *   EFI_WEBHOOK_SECRET     — random token; embed it in EFI_WEBHOOK_URL's ?secret=
 *                            so the inbound handler (isWebhookAuthorized) accepts
 *                            only Efí's calls. The per-txid read-back is the real
 *                            guarantee; this is defense-in-depth.
 *   EFI_WEBHOOK_SKIP_MTLS  — 'true' to register with x-skip-mtls-checking when the
 *                            server sits behind a TLS-terminating proxy.
 */

import { EfiPixService } from '../src/services/marketplace/efiPixService';

async function main(): Promise<void> {
    if (!EfiPixService.isConfigured()) {
        console.error('EFI não configurado. Defina EFI_CLIENT_ID, EFI_CLIENT_SECRET, EFI_CERT_PATH e EFI_PIX_KEY.');
        process.exit(1);
    }

    if (process.argv.includes('--get')) {
        const atual = await EfiPixService.getWebhook();
        console.log('Webhook atual:\n', JSON.stringify(atual, null, 2));
        return;
    }

    const url = process.env.EFI_WEBHOOK_URL;
    if (!url) {
        console.error('Defina EFI_WEBHOOK_URL (HTTPS público). Dica: inclua ?secret=$EFI_WEBHOOK_SECRET na URL.');
        process.exit(1);
    }
    if (!/^https:\/\//i.test(url)) {
        console.error('EFI_WEBHOOK_URL deve ser HTTPS.');
        process.exit(1);
    }
    if (!process.env.EFI_WEBHOOK_SECRET) {
        console.warn('⚠️  EFI_WEBHOOK_SECRET não definido — o webhook só ficará protegido pelo read-back por txid.');
    }

    const res = await EfiPixService.registerWebhook(url);
    console.log('✅ Webhook registrado em:', res.webhookUrl);
}

main().catch((err: any) => {
    console.error('❌ Erro ao registrar webhook:', err?.response?.data ?? err?.message ?? err);
    process.exit(1);
});
