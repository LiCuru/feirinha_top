#!/usr/bin/env ts-node
/**
 * seed-crowdsourcing-demo.ts
 *
 * Demo / human-testing seed for Phases 4–6 of
 * CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md. Once run, you can:
 *
 *   ── Phase 4 (reviewer hierarchy) ──
 *   Log in as `revisor.demo@example.com` (password: DemoPass123!) — the user
 *   holds the `revisor_botanico / gerenciar` grant. Open Tomate's profile; the
 *   habitat-natural entries already include one reviewer-confirmed row.
 *
 *   ── Phase 5 (geographic clustering + viewer-region boost) ──
 *   Log in as either:
 *     - `contribuinte.sp@example.com` — endereço in SP; the consensus pill
 *       *🗺 sua região* will show on clusters that include another SP user.
 *     - `contribuinte.mg@example.com` — endereço in MG; same, but for MG.
 *   Tomate's habitat-natural categoria has 3 contributors covering 2 UFs —
 *   the consensus pill should read *👥 3 contribuintes em MG, SP*.
 *
 *   ── Phase 6 (discussion thread per cell) ──
 *   On Tomate's habitat-natural categoria, a top-level message + 1 reply are
 *   pre-seeded. As `moderador.demo@example.com` (with `moderacao / gerenciar`),
 *   you can remove either via the ✕ button.
 *
 *   ── Phase 7 (CTA pipeline) ──
 *   Not seeded. The platform deliberately refuses contributions of the
 *   `conhecimento_tradicional` category — see
 *   API/docs/politica_conhecimento_tradicional.md § 1.3. Phase 7 was
 *   abandoned for full removal; this seed does not register communities,
 *   attach PIC documents, or open takedown requests.
 *
 * Idempotent: re-running creates only what's missing. Drops nothing.
 *
 * Usage (from API/):
 *   npx ts-node scripts/seed-crowdsourcing-demo.ts              # uses .env.test (default)
 *   npx ts-node scripts/seed-crowdsourcing-demo.ts --env prod   # uses .env
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/seed-crowdsourcing-demo.ts
 */

import * as dotenv from 'dotenv';
import * as path from 'path';

if (!process.env.DATABASE_URL) {
    const envFlag = process.argv.includes('--env')
        ? process.argv[process.argv.indexOf('--env') + 1]
        : null;
    const envFile = envFlag === 'prod' ? '.env' : '.env.test';
    dotenv.config({ path: path.resolve(__dirname, '..', envFile) });
    console.log(`[seed-crowdsourcing-demo] Loaded ${envFile}`);
} else {
    console.log('[seed-crowdsourcing-demo] Using DATABASE_URL from environment');
}

import bcrypt from 'bcrypt';
import { prisma } from '../src/prismaClient';

const SYSTEM_USUARIO_ID = '00000000-0000-0000-0000-000000000001';
const DEFAULT_PASSWORD = 'DemoPass123!';

/* ──────────────────────────────────────────────────────────────────────────
 * Demo user catalog. Each lives at @example.com so the test-cleanup sweep
 * can also reap these rows if you point a test suite at the same DB.
 * ────────────────────────────────────────────────────────────────────────── */

interface DemoUser {
    /** Slug used to dedupe across runs (also becomes username_slug). */
    slug: string;
    email: string;
    nome: string;
    /** Endereço UF — drives Phase 5 viewer-region match + consensus regions. */
    uf?: 'SP' | 'MG' | 'BA';
    cep?: string;
    /** Funcionalidade/acesso grants the user should hold after the seed runs. */
    grants?: Array<{ funcionalidade: string; acesso: string }>;
}

const DEMO_USERS: DemoUser[] = [
    {
        slug: 'contribuinte-sp',
        email: 'contribuinte.sp@example.com',
        nome: 'Maria de São Paulo',
        uf: 'SP', cep: '01001-000',
    },
    {
        slug: 'contribuinte-mg',
        email: 'contribuinte.mg@example.com',
        nome: 'João de Belo Horizonte',
        uf: 'MG', cep: '30130-010',
    },
    {
        slug: 'contribuinte-mg-2',
        email: 'contribuinte.mg2@example.com',
        nome: 'Beatriz de Ouro Preto',
        uf: 'MG', cep: '35400-000',
    },
    {
        slug: 'revisor-demo',
        email: 'revisor.demo@example.com',
        nome: 'Dra. Helena (EMATER)',
        uf: 'SP', cep: '13560-000',
        grants: [{ funcionalidade: 'revisor_botanico', acesso: 'gerenciar' }],
    },
    {
        slug: 'moderador-demo',
        email: 'moderador.demo@example.com',
        nome: 'Moderador Demo',
        uf: 'SP', cep: '04567-000',
        grants: [{ funcionalidade: 'moderacao', acesso: 'gerenciar' }],
    },
];

/* ──────────────────────────────────────────────────────────────────────────
 * Counters reported at the end so a re-run shows what changed.
 * ────────────────────────────────────────────────────────────────────────── */

const counters = {
    users_criados: 0,
    users_existiam: 0,
    grants_concedidos: 0,
    enderecos_anexados: 0,
    especies_criadas: 0,
    especies_existiam: 0,
    entries_criadas: 0,
    entries_ja_existiam: 0,
    confirmacoes_dadas: 0,
    discussao_msgs_criadas: 0,
};

async function ensureUser(spec: DemoUser): Promise<string> {
    const existing = await prisma.usuario.findUnique({
        where: { email: spec.email }, select: { id: true },
    });
    let userId: string;
    if (existing) {
        userId = existing.id;
        counters.users_existiam++;
    } else {
        const user = await prisma.usuario.create({
            data: {
                email: spec.email,
                username_slug: spec.slug,
                email_validado: true,
            },
            select: { id: true },
        });
        userId = user.id;
        await prisma.usuarioPassword.create({
            data: {
                usuario_id: userId,
                senha_hash: await bcrypt.hash(DEFAULT_PASSWORD, 10),
                created_by: userId,
            },
        });
        await prisma.usuarioNome.create({
            data: { usuario_id: userId, nome: spec.nome },
        });
        counters.users_criados++;
    }

    // Endereço — used by Phase 5 for the viewer-UF resolution.
    if (spec.uf) {
        const hasEndereco = await prisma.usuarioEndereco.findFirst({
            where: {
                usuario_id: userId,
                modification_type: 'CREATE',
            },
            include: { endereco: true },
        });
        if (!hasEndereco) {
            const endereco = await prisma.endereco.create({
                data: {
                    cep: spec.cep ?? '00000-000',
                    uf: spec.uf,
                    estado: spec.uf === 'SP' ? 'São Paulo'
                        : spec.uf === 'MG' ? 'Minas Gerais'
                            : 'Bahia',
                    created_by: userId,
                },
            });
            await prisma.usuarioEndereco.create({
                data: {
                    usuario_id: userId,
                    endereco_id: endereco.id,
                    modified_by: userId,
                    modification_type: 'CREATE',
                },
            });
            counters.enderecos_anexados++;
        }
    }

    // Funcionalidade/acesso grants — idempotent on the (user, func, acesso)
    // triplet so re-running never duplicates.
    for (const g of spec.grants ?? []) {
        const func = await prisma.funcionalidade.findUnique({
            where: { funcionalidade: g.funcionalidade },
        });
        const acesso = await prisma.acesso.findUnique({ where: { acesso: g.acesso } });
        if (!func || !acesso) continue;
        const already = await prisma.usuarioFuncionalidadeAcesso.findFirst({
            where: {
                usuario_id: userId,
                funcionalidade_id: func.id,
                acesso_id: acesso.id,
                deleted_at: null,
            },
            select: { id: true },
        });
        if (!already) {
            await prisma.usuarioFuncionalidadeAcesso.create({
                data: {
                    usuario_id: userId,
                    funcionalidade_id: func.id,
                    acesso_id: acesso.id,
                    granted_by: userId,
                },
            });
            counters.grants_concedidos++;
        }
    }

    return userId;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Demo especie — re-used as the host for all multi-contributor / reviewer
 * /  discussion / CTA examples. We use Tomate because the anchor seed already
 * populates phenology data for it; the demo seed then layers Phase 5–7
 * fixtures on top.
 * ────────────────────────────────────────────────────────────────────────── */

async function ensureEspecie(): Promise<string> {
    const NOME = 'Solanum lycopersicum';
    const existing = await prisma.especie.findFirst({
        where: { nome_cientifico: NOME }, select: { id: true },
    });
    if (existing) {
        counters.especies_existiam++;
        return existing.id;
    }
    const created = await prisma.especie.create({
        data: {
            nome_cientifico: NOME,
            genero: 'Solanum',
            familia: 'Solanaceae',
            created_by: SYSTEM_USUARIO_ID,
        },
        select: { id: true },
    });
    await prisma.especieNomePopular.create({
        data: {
            especie_id: created.id,
            nome_popular: 'Tomate',
            created_by: SYSTEM_USUARIO_ID,
        },
    });
    counters.especies_criadas++;
    return created.id;
}

/* ──────────────────────────────────────────────────────────────────────────
 * Phase 5: multi-contributor entries on `especie_habitat_natural`.
 *   - SP user + 2 MG users all add "Cultivada" → cluster shows 3 contribuintes
 *     em MG, SP; viewer-region pill renders for SP/MG visitors.
 *   - SP user adds "Mata Atlântica" alone → no consensus pill.
 *   - MG user's "Cultivada" entry gets a reviewer confirmation (Phase 4 badge).
 * ────────────────────────────────────────────────────────────────────────── */

async function seedHabitatNaturalEntries(
    especieId: string, users: Record<string, string>,
): Promise<void> {
    // habitat_natural isn't modeled in Prisma — raw lookup matches the rest
    // of EspecieProfileService.
    const habitatRows = await prisma.$queryRawUnsafe<{ id: string; habitat_natural: string }[]>(
        `SELECT id, habitat_natural FROM habitat_natural
         WHERE habitat_natural IN ('Cultivada', 'Mata Atlântica')`,
    );
    const cultivada = habitatRows.find((r) => r.habitat_natural === 'Cultivada');
    const mata = habitatRows.find((r) => r.habitat_natural === 'Mata Atlântica');
    if (!cultivada || !mata) {
        throw new Error(
            'habitat_natural reference rows missing — make sure the SEED block in '
            + 'criacao_das_tabelas.sql has been applied to this DB.',
        );
    }

    const ENTRIES = [
        { user: 'contribuinte-sp', habitatId: cultivada.id },
        { user: 'contribuinte-mg', habitatId: cultivada.id, confirmar: true },
        { user: 'contribuinte-mg-2', habitatId: cultivada.id },
        { user: 'contribuinte-sp', habitatId: mata.id },
    ];

    for (const e of ENTRIES) {
        const userId = users[e.user];
        const existing = await prisma.$queryRawUnsafe<{ id: string }[]>(
            `SELECT id FROM especie_habitat_natural
             WHERE especie_id = $1::uuid
               AND habitat_natural_id = $2::uuid
               AND created_by = $3::uuid
               AND variedade_id IS NULL
             LIMIT 1`,
            especieId, e.habitatId, userId,
        );
        let rowId: string;
        if (existing.length > 0) {
            counters.entries_ja_existiam++;
            rowId = existing[0].id;
        } else {
            const inserted = await prisma.$queryRawUnsafe<{ id: string }[]>(
                `INSERT INTO especie_habitat_natural
                   (especie_id, habitat_natural_id, created_by,
                    tipo_conhecimento, declaracao_marco_legal, attestation_at)
                 VALUES ($1::uuid, $2::uuid, $3::uuid,
                         'experiencia_pessoal', TRUE, NOW())
                 RETURNING id`,
                especieId, e.habitatId, userId,
            );
            rowId = inserted[0].id;
            counters.entries_criadas++;
        }

        // Phase 4 reviewer confirmation.
        if (e.confirmar) {
            const already = await prisma.$queryRawUnsafe<{ revisor_id: string | null }[]>(
                `SELECT revisor_id FROM especie_habitat_natural WHERE id = $1::uuid`, rowId,
            );
            if (already[0]?.revisor_id == null) {
                await prisma.$executeRawUnsafe(
                    `UPDATE especie_habitat_natural
                     SET revisor_id = $2::uuid, revisor_validated_at = NOW(),
                         revisor_nota = 'Confirmo: tomate é amplamente cultivado em MG.'
                     WHERE id = $1::uuid`,
                    rowId, users['revisor-demo'],
                );
                counters.confirmacoes_dadas++;
            }
        }
    }
}

/* ──────────────────────────────────────────────────────────────────────────
 * Phase 6: a 2-message discussion on the same cell.
 * ────────────────────────────────────────────────────────────────────────── */

async function seedDiscussao(especieId: string, users: Record<string, string>): Promise<void> {
    const existing = await prisma.$queryRawUnsafe<{ id: string }[]>(
        `SELECT id FROM botanical_discussao
         WHERE especie_id = $1::uuid AND dimensao_tipo = 'habitat_natural'
           AND regiao_chave IS NULL
         LIMIT 1`,
        especieId,
    );
    if (existing.length > 0) return; // already seeded

    const parent = await prisma.$queryRawUnsafe<{ id: string }[]>(
        `INSERT INTO botanical_discussao
           (especie_id, dimensao_tipo, regiao_chave, criado_por, corpo)
         VALUES ($1::uuid, 'habitat_natural', NULL, $2::uuid,
                 'Vocês marcam Mata Atlântica também ou só Cultivada? Aqui em SP os pés "fugitivos" aparecem em borda de mata.')
         RETURNING id`,
        especieId, users['contribuinte-sp'],
    );
    counters.discussao_msgs_criadas++;
    await prisma.$executeRawUnsafe(
        `INSERT INTO botanical_discussao
           (especie_id, dimensao_tipo, regiao_chave, criado_por, corpo, em_resposta_a)
         VALUES ($1::uuid, 'habitat_natural', NULL, $2::uuid,
                 'Aqui em MG não vejo isso — só em hortas e roças.', $3::uuid)`,
        especieId, users['contribuinte-mg'], parent[0].id,
    );
    counters.discussao_msgs_criadas++;
}


async function main(): Promise<void> {
    console.log('\n[seed-crowdsourcing-demo] Ensuring demo users + grants…');
    const users: Record<string, string> = {};
    for (const u of DEMO_USERS) {
        users[u.slug] = await ensureUser(u);
        console.log(`  ✓ ${u.slug.padEnd(20)} ${u.email}`);
    }

    console.log('\n[seed-crowdsourcing-demo] Ensuring demo espécie (Tomate)…');
    const especieId = await ensureEspecie();

    console.log('[seed-crowdsourcing-demo] Phase 4/5 habitat-natural entries…');
    await seedHabitatNaturalEntries(especieId, users);

    console.log('[seed-crowdsourcing-demo] Phase 6 discussão thread…');
    await seedDiscussao(especieId, users);

    console.log('\n✅  Demo data ready.');
    console.log(`    usuários criados        : ${counters.users_criados}`);
    console.log(`    usuários já existiam    : ${counters.users_existiam}`);
    console.log(`    grants concedidos       : ${counters.grants_concedidos}`);
    console.log(`    endereços anexados      : ${counters.enderecos_anexados}`);
    console.log(`    espécies criadas        : ${counters.especies_criadas}`);
    console.log(`    espécies já existiam    : ${counters.especies_existiam}`);
    console.log(`    contribuições criadas   : ${counters.entries_criadas}`);
    console.log(`    contribuições pré-exist.: ${counters.entries_ja_existiam}`);
    console.log(`    confirmações dadas      : ${counters.confirmacoes_dadas}`);
    console.log(`    mensagens de discussão  : ${counters.discussao_msgs_criadas}`);
    console.log('');
    console.log(`    Senha de todos os usuários demo: ${DEFAULT_PASSWORD}`);
    console.log('');
}

main()
    .catch((err) => {
        console.error('[seed-crowdsourcing-demo] Fatal error:', err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
