import { createReadStream } from 'fs';
import { createInterface } from 'readline';
import { prisma } from '../../prismaClient';
import { slugifyCrop, normalizeName } from './zarcUtils';

/**
 * ZARC open-data importer.
 *
 * Loads the official MAPA "Tábua de Risco" CSV (Portal de Dados Abertos da
 * Agricultura) into `zarc_recomendacao`, and seeds the `municipio` reference
 * table along the way — the file carries every município with its IBGE
 * geocódigo, so no geocoding is needed at import time.
 *
 * The CSV is large (~220 MB / ~1M rows) and is therefore streamed line by line
 * and written in batches. The file has no quoted fields, so a plain `;` split
 * is sufficient.
 *
 * Source layout (one row per crop/município/soil/cycle/management):
 *   Nome_cultura;SafraIni;SafraFin;Cod_Cultura;Cod_Ciclo;Cod_Solo;geocodigo;
 *   UF;municipio;...;Portaria;dec1;...;dec36
 * Each dec1..dec36 holds the risk for that 10-day period: 0 (not indicated) or
 * 20/30/40 (%). One CSV row therefore yields up to three zarc_recomendacao rows
 * — one per distinct risk level present.
 */

const REC_BATCH = 2000;
const MUN_BATCH = 1000;

// ── Retry-with-reconnect for transient Postgres disconnects ────────────────
// Long ZARC imports against a remote managed Postgres (DigitalOcean's
// PgBouncer on `:25060`, in particular) routinely drop the connection mid-
// stream: the pooler kills idle sessions, NAT entries expire on home
// networks, a statement timeout fires on the big `deleteMany`, etc. Prisma
// surfaces these as P1001/P1002/P1008/P1017/P2024 and *doesn't* retry
// automatically, so without this wrapper a 9-hour perene import dies on
// the first blip and discards every row written so far.
//
// `createMany` (with `skipDuplicates`) and `deleteMany({ where: safra })`
// are both idempotent against retry — re-running them gets the same end
// state whether or not the previous attempt half-applied. That's what
// makes a naive "throw it back at Prisma" loop safe here; we wouldn't do
// this around a non-idempotent statement.
const RETRY_CODES = new Set(['P1001', 'P1002', 'P1008', 'P1017', 'P2024']);

// Network disconnects that surface as `PrismaClientInitializationError` carry
// no `code` field (the error fires before Prisma can assign one), so the
// `RETRY_CODES` lookup misses. Match by error class name + on the canonical
// "Can't reach database server" message Prisma emits in that path. Same end
// behavior — disconnect, sleep, reconnect, retry — just a wider net so the
// long ZARC import doesn't die on the first DigitalOcean PgBouncer blip.
function isTransientConnectionError(e: any): boolean {
    if (!e) return false;
    if (RETRY_CODES.has(e.code ?? '')) return true;
    const name = e?.name ?? e?.constructor?.name ?? '';
    if (name === 'PrismaClientInitializationError') return true;
    if (name === 'PrismaClientRustPanicError') return true;
    const msg = String(e?.message ?? '');
    if (/Can't reach database server/i.test(msg)) return true;
    if (/Connection reset by peer/i.test(msg)) return true;
    if (/ECONNRESET|ETIMEDOUT|EHOSTUNREACH/i.test(msg)) return true;
    return false;
}

async function withDbRetry<T>(label: string, fn: () => Promise<T>, maxAttempts = 6): Promise<T> {
    let attempt = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
        try {
            return await fn();
        } catch (e: any) {
            attempt++;
            if (!isTransientConnectionError(e) || attempt >= maxAttempts) throw e;
            // Exponential backoff capped at 60s. Disconnect first so the
            // next call forces a fresh handshake — without this Prisma can
            // hand back the same poisoned connection on the next query.
            const waitMs = Math.min(2000 * 2 ** (attempt - 1), 60000);
            const tag = e?.code || e?.name || 'disconnect';
            console.warn(
                `⚠ ${label} falhou (${tag}); retry ${attempt}/${maxAttempts - 1} em ${waitMs / 1000}s…`,
            );
            try { await prisma.$disconnect(); } catch { /* the client may already be in a bad state */ }
            await new Promise((r) => setTimeout(r, waitMs));
            try { await prisma.$connect(); } catch { /* connect failure -> next iteration will surface it */ }
        }
    }
}

/**
 * Resolve the safra label from the SafraIni/SafraFin columns.
 *
 * Annual-crop files carry year/year ("2025" + "2026" -> "2025/2026"). The
 * Perene/Olerícola/Sem Safra file leaves SafraIni empty and puts a category
 * word in SafraFin ("PERENE" / "SEM SAFRA" / "OLERÍCOLA") -> a normalised
 * sentinel ("perene" / "sem-safra" / "olericola"). Returns null when neither
 * shape matches (the row is then skipped).
 */
function resolveSafra(iniRaw: string | undefined, fimRaw: string | undefined): string | null {
    const ini = (iniRaw ?? '').trim();
    const fim = (fimRaw ?? '').trim();
    if (/^\d{4}$/.test(ini) && /^\d{4}$/.test(fim)) return `${ini}/${fim}`;
    if (!ini && fim) return normalizeName(fim).replace(/\s+/g, '-');
    return null;
}

export interface ZarcImportResult {
    safras: string[];
    csvRows: number;
    recomendacoes: number;
    municipios: number;
    skipped: number;
}

interface RecRow {
    zarc_crop_code: string;
    cultura_nome: string;
    municipio_ibge: string;
    uf: string;
    solo_tipo: number;
    ciclo_grupo: string;
    manejo: string;
    safra: string;
    risco_pct: number;
    decendios: number[];
    fonte_portaria: string | null;
}

/**
 * Import a ZARC "Tábua de Risco" CSV. Idempotent per safra: the first row of a
 * safra triggers a delete of that safra's existing rows, so re-running with the
 * same (or an updated) file refreshes cleanly.
 */
export async function importZarcCsv(
    filePath: string,
    onProgress?: (csvRows: number) => void,
): Promise<ZarcImportResult> {
    const rl = createInterface({
        input: createReadStream(filePath, { encoding: 'utf8' }),
        crlfDelay: Infinity,
    });

    let col: Record<string, number> | null = null;
    const municipios = new Map<
        string,
        { geocodigo: string; nome: string; nome_normalizado: string; uf: string }
    >();
    const deletedSafras = new Set<string>();
    let recBatch: RecRow[] = [];
    let csvRows = 0;
    let recCount = 0;
    let skipped = 0;

    const flush = async (): Promise<void> => {
        if (recBatch.length === 0) return;
        const size = recBatch.length;
        // Snapshot before retry so a partial mutation by an earlier attempt
        // can't corrupt the payload on retry. `skipDuplicates` handles the
        // duplicate-key case if a previous attempt actually landed rows.
        const payload = recBatch;
        recBatch = [];
        await withDbRetry(`flush(${size} recomendações)`, () =>
            prisma.zarcRecomendacao.createMany({ data: payload, skipDuplicates: true }),
        );
        recCount += size;
    };

    for await (const rawLine of rl) {
        // Header row — build a column-name -> index map (BOM-stripped).
        if (col === null) {
            const header = rawLine.replace(/^\uFEFF/, '').split(';').map((h) => h.trim());
            col = {};
            header.forEach((h, i) => { col![h] = i; });
            for (const required of ['Nome_cultura', 'SafraIni', 'Cod_Solo', 'geocodigo']) {
                if (!(required in col)) {
                    throw new Error(`Coluna obrigatória ausente no CSV da Tábua de Risco: "${required}"`);
                }
            }
            continue;
        }
        if (!rawLine.trim()) continue;

        const f = rawLine.split(';');
        csvRows++;
        if (onProgress && csvRows % 100000 === 0) onProgress(csvRows);

        const geocodigo = (f[col.geocodigo] ?? '').trim();
        const cultura = (f[col.Nome_cultura] ?? '').trim();
        const soloTipo = parseInt(f[col.Cod_Solo] ?? '', 10);
        const safra = resolveSafra(f[col.SafraIni], f[col.SafraFin]);
        if (!geocodigo || !cultura || !Number.isFinite(soloTipo) || !safra) {
            skipped++;
            continue;
        }

        // First sighting of a safra clears its old rows, so the import is a
        // clean refresh rather than an append. The deleteMany is the single
        // longest-running statement of the whole import (hundreds of
        // thousands of rows for the perene safra) and was the failure point
        // observed on 2025/2026 (P1001 before the first 100k log line) —
        // hence wrapping it in withDbRetry too.
        if (!deletedSafras.has(safra)) {
            await flush();
            await withDbRetry(`deleteMany(safra=${safra})`, () =>
                prisma.zarcRecomendacao.deleteMany({ where: { safra } }),
            );
            deletedSafras.add(safra);
        }

        const uf = (f[col.UF] ?? '').trim().toUpperCase();
        if (!municipios.has(geocodigo)) {
            const nome = (f[col.municipio] ?? '').trim();
            municipios.set(geocodigo, {
                geocodigo,
                nome,
                nome_normalizado: normalizeName(nome),
                uf,
            });
        }

        // Group the 36 per-decêndio risk values by risk level.
        const byRisk = new Map<number, number[]>();
        for (let d = 1; d <= 36; d++) {
            const idx = col[`dec${d}`];
            if (idx === undefined) continue;
            const v = parseInt(f[idx] ?? '', 10);
            if (v === 20 || v === 30 || v === 40) {
                const list = byRisk.get(v) ?? [];
                list.push(d);
                byRisk.set(v, list);
            }
        }
        if (byRisk.size === 0) {
            skipped++; // every decêndio is 0 — no recommended window
            continue;
        }

        const base = {
            zarc_crop_code: slugifyCrop(cultura),
            cultura_nome: cultura,
            municipio_ibge: geocodigo,
            uf,
            solo_tipo: soloTipo,
            ciclo_grupo: (f[col.Cod_Ciclo] ?? '').trim() || 'todos',
            manejo: normalizeName(f[col.Nome_Outros_Manejos] ?? '') || 'sequeiro',
            safra,
            fonte_portaria: (f[col.Portaria] ?? '').trim() || null,
        };
        for (const [risco_pct, decendios] of byRisk) {
            recBatch.push({ ...base, risco_pct, decendios });
        }
        if (recBatch.length >= REC_BATCH) await flush();
    }
    await flush();

    // Seed the município reference set. Same retry shape — these batches
    // are tiny (≤ 5573 rows total across all of Brazil), but they run at
    // the very end of an hours-long import, exactly when the pooler is
    // most likely to have rotated the session out from under us.
    const munList = [...municipios.values()];
    for (let i = 0; i < munList.length; i += MUN_BATCH) {
        const slice = munList.slice(i, i + MUN_BATCH);
        await withDbRetry(`municipio batch ${i}/${munList.length}`, () =>
            prisma.municipio.createMany({ data: slice, skipDuplicates: true }),
        );
    }

    return {
        safras: [...deletedSafras],
        csvRows,
        recomendacoes: recCount,
        municipios: municipios.size,
        skipped,
    };
}
