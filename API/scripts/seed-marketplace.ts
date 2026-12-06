#!/usr/bin/env ts-node
/**
 * seed-marketplace.ts
 *
 * Populates the marketplace with a realistic test dataset covering every Phase
 * 1 – 11 feature so a developer can sign in and exercise the whole flow without
 * clicking through PIX, checkouts and seller workflows by hand.
 *
 * What lands in the database (per re-runnable bucket):
 *   • Phase 0 — 3 sellers + 2 buyers (`*@example.com`, password `Senha123!`),
 *     each with a `usuario_nome` + `username_slug` so the API surfaces them.
 *   • Phase 1 — ~16 listings across two catalog types: agricultural grocery
 *     (vegetables, fruits, pantry — Maria/José/Ana) *and* seeds/seedlings
 *     (envelopes + potted mudas — Ana). Varied price/unit/title so search
 *     filters, sort and pagination have material to work on.
 *   • Phase 4 — multiple `imagem` rows per listing, each carrying a LoremFlickr
 *     keyword URL that matches the produto on the card (banana → banana photo,
 *     seedling → seedling photo) instead of the picsum random-from-title URL
 *     used before.
 *   • Split — every order's `pagamento_pix` freezes the division grupo ×
 *     frete × produtores in `splits` (the platform keeps nothing, D40/D78).
 *   • Produção (D60/D84, 2026-11-06) — cada vendedor tem produtos de produção
 *     (`produto_artesanal`) com atividades (plantio, colheita, secagem…),
 *     fotos e gastos; os anúncios de semente apontam para essas atividades
 *     (proveniência N:N). Não existe mais planta nem espécie.
 *   • Phase 7 — everyone is placed in LONDRINA/PR e região (the pilot's real
 *     footprint): sellers in Londrina, Ibiporã and Cambé; grupos in Londrina
 *     and Tamarana; buyers in Londrina (Pedro) and Rolândia (Lia). Both
 *     buyers have a delivery `endereco` linked to their account; some orders
 *     attach it. Sellers (and both grupos) get their own pinned endereço
 *     (origem da entrega) + a list of cities they serve
 *     (`entrega_local_cidade`). Coverage is deliberately UNEVEN so the
 *     buyer's location pin visibly changes what's on offer — the FreteService
 *     only offers entrega local, and RETIRADA NO LOCAL (retirada_local, frete
 *     0), when the buyer is in the seller's own município or one of those
 *     cities. Both presencial methods share that same area.
 *   • Phase 6 — one multi-seller cart checkout (two compras, one PIX each).
 *   • Batch orders — single-seller multi-item purchases (one Compra carrying
 *     several itens, across a few statuses) so "Compras feitas" shows multi-line
 *     batch cards a buyer can expand to the full listing.
 *   • Phase 9 + 8 + workflow — orders are placed across every reachable status:
 *     pending, pago, separado, conferido, entregue, entregue+não-recebi,
 *     reembolsado, cancelado.
 *   • Matriz de pagamento — Pix manual (o único modo): toda confirmação de
 *     pagamento é a BAIXA DO VENDEDOR (com ator na auditoria), e pedidos
 *     extras cobrem cada estado do Pix com comprovante anexado pelo
 *     comprador — aguardando baixa, pago, entregue, reembolsado — mais uma
 *     cobrança pendente já EXPIRADA (expires_at no passado).
 *   • Phase 2 / 3 — product reviews + a comment from the seller; seller
 *     ratings from buyers.
 *   • Phase 11a — notifications are emitted as a *side-effect* of all of the
 *     above (paid → seller, delivery → buyer, refund → buyer, etc.).
 *   • (chat interno removido em 2026-10-11 — a conversa do pedido vai pelo WhatsApp;
 *     repasse da plataforma ao produtor removido em 2026-11-01 (D78) — o
 *     dinheiro nunca passa pela feirinha; só o repasse DO GRUPO existe)
 *   • Histórico de entregas — 3 entregadores da Associação (Carlos 🛵, Duda
 *     🏠📦, Rafa 🛵🏠) com grants `entrega_* / entregar|gerenciar`, dando
 *     baixa em 12 compras do grupo espalhadas de hoje até ~40 dias atrás,
 *     nos três métodos (local / retirada / correios) + uma baixa da própria
 *     Maria e uma "do sistema" — material dos filtros de período, método e
 *     entregador da aba Histórico de entregas. Compras de feira: quase
 *     todas multi-item (cesta + farinha, produtores diferentes numa compra
 *     só) e com a trilha completa separar → conferir → entregar feita por
 *     pessoas diferentes, backdatada em bloco. Requer a migração
 *     banco_de_dados/migracao_entrega_permissoes.sql (a fase avisa e pula
 *     se faltar). O frete local do grupo sobe para R$ 8 para o "a repassar"
 *     do resumo ter valor.
 *   • Postagens Correios (2026-08-18) — material para testar o recibo da
 *     postagem: 4 pedidos do grupo por Correios ainda POR POSTAR na fila de
 *     Nossas entregas (um em cada etapa: pago / separado / conferido — o
 *     entregador dá a baixa informando o valor pago no balcão e anexando o
 *     comprovante — obrigatório no Correios), mais 3 postagens já
 *     concluídas no Histórico com recibo (imagem e PDF). Toda baixa Correios
 *     do seed anexa um recibo antes (a baixa exige). Idempotente: pula se
 *     algum pedido do grupo já tem recibo.
 *   • Horários — working hours on sellers/grupos: Maria seg–sáb 06:00–12:00
 *     and Ana every day 07:00–19:00 (pedidos), the Associação seg–sex
 *     08:00–18:00; José and the Rede have none, so their listings show around
 *     the clock (the "not set" path).
 *
 * Usage (from API/):
 *   npx ts-node scripts/seed-marketplace.ts               # uses .env.test (default)
 *   npx ts-node scripts/seed-marketplace.ts --env prod    # uses .env
 *   npx ts-node scripts/seed-marketplace.ts --env docker  # uses .env.docker (o banco do compose)
 *   npx ts-node scripts/seed-marketplace.ts --reset       # wipe seeded users + reseed
 *   npm run seed:marketplace
 *   npm run seed:marketplace:docker                       # mesmo banco, de dentro ou de fora do container
 *
 * `--env <nome>` carrega `.env.<nome>`. Um DATABASE_URL já presente no
 * ambiente vence qualquer arquivo — é o que acontece dentro do container `api`,
 * onde o compose já injeta o .env.docker inteiro via `env_file`.
 *
 * Idempotent: re-running creates only what's missing. `--reset` drops every row
 * the seed previously created (cascade-wise) and starts fresh.
 */

/// <reference types="multer" />
// ↑ O grafo de imports daqui chega em ImageService, que anota
// `Express.Multer.File`. Nada neste script usa multer em runtime, mas o
// tsconfig fixa `types: ["node"]`, então sem esta linha a augmentação não é
// carregada e o ts-node se recusa a compilar o seed inteiro.

import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { randomUUID } from 'crypto';
import bcrypt from 'bcrypt';

// DATABASE_URL already in environment takes priority over any file. That is
// the case inside the api container, where compose injects API/.env.docker via
// `env_file` — so `docker exec api npm run seed:marketplace` already runs with
// every value from that file and never reaches this branch.
if (!process.env.DATABASE_URL) {
    const envFlag = process.argv.includes('--env')
        ? process.argv[process.argv.indexOf('--env') + 1]
        : null;
    // `prod` → .env, no flag → .env.test, any other name → `.env.<name>`
    // (so `--env docker` loads .env.docker without another case here).
    const envFile = !envFlag ? '.env.test'
        : envFlag === 'prod' ? '.env'
        : envFlag === 'test' ? '.env.test'
        : `.env.${envFlag.replace(/^\.env\.?/, '')}`;
    const envPath = path.resolve(__dirname, '..', envFile);
    if (!fs.existsSync(envPath)) {
        // dotenv fails silently on a missing file, which then surfaces much
        // later as the connection timeout below — say it here instead.
        console.error(`[seed-marketplace] ${envFile} não encontrado em ${envPath}`);
        process.exit(1);
    }
    dotenv.config({ path: envPath });
    console.log(`[seed-marketplace] Loaded ${envFile}`);

    // .env.docker is written for the compose network, where Postgres answers
    // at `database:5432`. That hostname doesn't resolve on the host, so when
    // the seed runs outside a container, aim it at the port compose publishes.
    // The marker is `/.dockerenv`, not RUNNING_IN_DOCKER: .env.docker sets that
    // variable to true, so by this point it says "true" on the host as well.
    const url = process.env.DATABASE_URL;
    if (url && url.includes('database:5432') && !fs.existsSync('/.dockerenv')) {
        process.env.DATABASE_URL = url.replace('database:5432', 'localhost:5432');
        console.log('[seed-marketplace] Rodando fora do Docker: database:5432 → localhost:5432');
    }
} else {
    console.log('[seed-marketplace] Using DATABASE_URL from environment');
}

// Mask credentials and print the target so a hang doesn't leave the operator
// guessing whether the script is talking to localhost, staging, or an old
// URL that lingered in the shell from a previous session.
const _maskedUrl = (process.env.DATABASE_URL ?? '(unset)')
    .replace(/(:\/\/[^:]+:)[^@]+(@)/, '$1***$2');
console.log(`[seed-marketplace] Target DB: ${_maskedUrl}`);
console.log('[seed-marketplace] (`unset DATABASE_URL` to fall back to a file; `--env docker` for .env.docker)');

import { prisma } from '../src/prismaClient';
import { ProdutoVendaService } from '../src/services/marketplace/produtoVendaService';
import { CompraService } from '../src/services/marketplace/compraService';
import type { FreteMetodo } from '../src/services/marketplace/freteService';
import { AvaliacaoService } from '../src/services/marketplace/avaliacaoService';
import { AvaliacaoVendedorService } from '../src/services/marketplace/avaliacaoVendedorService';
import { normalizeName } from '../src/services/geo/zarcUtils';
import { ProdutoArtesanalService } from '../src/services/produtoArtesanal/produtoArtesanalService';
import { AtividadeService } from '../src/services/atividade/atividadeService';
import { GastoService } from '../src/services/gasto/gastoService';
import { GrupoService } from '../src/services/grupo/grupoService';
import { GrupoRepasseService, ATRASO_DIAS } from '../src/services/marketplace/grupoRepasseService';
import { DenunciaService } from '../src/services/social/denunciaService';
import { MelhorEnvioService } from '../src/services/marketplace/melhorEnvioService';
import { SpacesService } from '../src/services/infra/spacesService';
import sharp from 'sharp';

const RESET = process.argv.includes('--reset');
// Por padrão o --reset PRESERVA as fotos enviadas de verdade pelo app (upload
// no R2/Spaces), recriando-as e re-vinculando no fim. `--drop-images` abre mão
// disso e derruba tudo, voltando só com as fotos placeholder do LoremFlickr.
const DROP_IMAGES = process.argv.includes('--drop-images');
// Ignora o bail "já tem compras" e semeia a matriz de pedidos por cima do que
// existe. É a alternativa NÃO-destrutiva ao --reset para completar um banco
// meio semeado: nada é apagado, então fotos, anúncios e histórico de login
// ficam intactos. Os pedidos antigos continuam lá — a matriz é somada.
const FORCE_ORDERS = process.argv.includes('--force-orders');
// --so-vitrine: para depois das contas, dos anúncios e da produção das pessoas.
// Sem grupos, pedidos nem avaliações. É o que a Feirinha B do teste de
// federação precisa (scripts/federacao-dev.sh): ter o que mostrar no catálogo.
const SO_VITRINE = process.argv.includes('--so-vitrine');
// --fotos-no-acervo: as fotos de enfeite dos ANÚNCIOS e das PRODUÇÕES viram arquivos JPEG de
// verdade no bucket público (pasta seed-enfeite/), em vez de imagens embutidas
// no próprio endereço (data:). Só foto com endereço https viaja no catálogo da
// federação, então é isto que faz os anúncios do seed chegarem com foto às
// outras feirinhas. Precisa do acervo configurado (SPACES_*); sem ele, ou se
// o envio falhar, cai na imagem embutida. Os nomes dos arquivos são fixos:
// rodar de novo sobrescreve os mesmos arquivos (uns 150), não acumula.
const FOTOS_NO_ACERVO = process.argv.includes('--fotos-no-acervo');
const PASTA_FOTOS_SEED = 'seed-enfeite';
const PASS = 'Senha123!';

// ─── Cast — well-known accounts kept stable across re-runs ────────────────────
interface SeedUser {
    email: string;
    nome: string;
    slug: string;
    role: 'seller' | 'buyer' | 'entregador';
    /**
     * Initial `usuario_bio` row. Append-only history table — the seed inserts
     * one row at user creation and never again on re-runs (the bio counter is
     * only bumped when `findOrCreateUser` actually creates the usuario row).
     */
    bio: string;
}
const USERS: SeedUser[] = [
    { email: 'maria.seller@example.com', nome: 'Maria Vendedora', slug: 'maria-vendedora', role: 'seller',
      bio: 'Hortaliças e folhas frescas direto da minha horta orgânica em Londrina. Colheita semanal, sem agrotóxicos. Atendo encomendas pelo WhatsApp.' },
    { email: 'jose.seller@example.com',  nome: 'José Vendedor',   slug: 'jose-vendedor',   role: 'seller',
      bio: 'Pequeno produtor artesanal há 12 anos, no sítio em Ibiporã — café especial torrado em casa, mel silvestre do apiário, ovos caipira e queijo frescal.' },
    { email: 'ana.seller@example.com',   nome: 'Ana Vendedora',   slug: 'ana-vendedora',   role: 'seller',
      bio: 'Viveiro em Cambé: frutas, raízes e mudas/sementes para quem quer começar a própria horta. Ana, da roça — também troco sementes crioulas, me chama!' },
    { email: 'pedro.buyer@example.com',  nome: 'Pedro Comprador', slug: 'pedro-comprador', role: 'buyer',
      bio: 'Comprador da feirinha desde o começo. Gosto de produtos orgânicos e locais — sempre na quarta de manhã.' },
    { email: 'lia.buyer@example.com',    nome: 'Lia Compradora',  slug: 'lia-compradora',  role: 'buyer',
      bio: 'Cozinheira amadora — adoro descobrir produtores locais e ingredientes frescos pra testar receitas novas.' },
    // Entregadores da Associação — membros do grupo com grants `entrega_* /
    // entregar` (não vendem nada). Existem para popular o Histórico de
    // entregas com "quem entregou o quê": cada um dá baixa num mix diferente
    // de métodos, em datas espalhadas (ver seedEntregasHistorico).
    { email: 'carlos.entregador@example.com', nome: 'Carlos Entregador', slug: 'carlos-entregador', role: 'entregador',
      bio: 'Faço as entregas de moto da Associação em Londrina e região. Se o pedido saiu, fui eu que levei.' },
    { email: 'duda.entregadora@example.com',  nome: 'Duda Entregadora',  slug: 'duda-entregadora',  role: 'entregador',
      bio: 'Cuido das retiradas na sede da Associação e das postagens nos Correios.' },
    { email: 'rafa.entregador@example.com',   nome: 'Rafa Entregador',   slug: 'rafa-entregador',   role: 'entregador',
      bio: 'Entregador da Associação — moto e balcão de retirada, e de olho no histórico de entregas do grupo.' },
];

interface SeedListing {
    sellerEmail: string;
    titulo: string;
    descricao: string;
    preco: number;
    unidade: string;
    quantidade_disponivel: number;
    /**
     * One LoremFlickr keyword per image. Multiple entries → multiple photos on
     * the product card (the carousel cycles through them). Order matters: the
     * first entry becomes the thumbnail. Single-word keywords match best —
     * LoremFlickr returns the largest pool of relevant Flickr photos that way.
     */
    fotoKeywords: string[];
    /**
     * Entrega: `true` = não perecível, pode ir pelos Correios (o vendedor
     * também precisa do opt-in `envio_correios` no perfil). Ausente/`false` =
     * perecível → só entrega local, e o carrinho avisa quem mora fora da
     * região. Quando enviável, `peso` (g) e `dim` [alt, larg, compr] em cm
     * alimentam a cotação de frete; sem eles a cotação usa 500 g / caixa
     * mínima dos Correios.
     */
    enviavelCorreios?: boolean;
    peso?: number;
    dim?: [number, number, number];
}
const LISTINGS: SeedListing[] = [
    // Maria — hortaliças e folhas frescas (mercearia agrícola).
    { sellerEmail: 'maria.seller@example.com', titulo: 'Tomate Orgânico',  descricao: 'Colhido hoje, sem agrotóxico.',       preco: 12.5,  unidade: 'kg',      quantidade_disponivel: 10, fotoKeywords: ['tomato', 'tomatoes', 'organic'] },
    { sellerEmail: 'maria.seller@example.com', titulo: 'Alface Crespa',    descricao: 'Hidropônica, sem terra.',             preco: 4.0,   unidade: 'unidade', quantidade_disponivel: 25, fotoKeywords: ['lettuce', 'salad'] },
    { sellerEmail: 'maria.seller@example.com', titulo: 'Cenoura Brasília', descricao: 'Doce, ideal para sucos.',             preco: 6.5,   unidade: 'kg',      quantidade_disponivel: 15, fotoKeywords: ['carrot', 'carrots'] },
    { sellerEmail: 'maria.seller@example.com', titulo: 'Manjericão Fresco',descricao: 'Vasinho com raiz, dura semanas.',     preco: 8.0,   unidade: 'maço',    quantidade_disponivel: 12, fotoKeywords: ['basil', 'herbs'] },
    // José — itens de despensa.
    { sellerEmail: 'jose.seller@example.com',  titulo: 'Mel Silvestre',    descricao: '500g, apicultor da região.',          preco: 45.0,  unidade: 'pote',    quantidade_disponivel: 8,  fotoKeywords: ['honey', 'honeycomb'], enviavelCorreios: true, peso: 750,  dim: [12, 10, 10] },
    { sellerEmail: 'jose.seller@example.com',  titulo: 'Café Especial',    descricao: 'Torra média, 250g, arábica.',         preco: 38.0,  unidade: 'pacote',  quantidade_disponivel: 20, fotoKeywords: ['coffee', 'beans', 'roasted'], enviavelCorreios: true, peso: 300,  dim: [6, 12, 20] },
    { sellerEmail: 'jose.seller@example.com',  titulo: 'Ovos Caipira',     descricao: 'Dúzia, galinhas livres.',             preco: 22.0,  unidade: 'dúzia',   quantidade_disponivel: 30, fotoKeywords: ['eggs', 'farm'] },
    { sellerEmail: 'jose.seller@example.com',  titulo: 'Queijo Minas',     descricao: 'Frescal artesanal, 500g.',            preco: 32.0,  unidade: 'peça',    quantidade_disponivel: 6,  fotoKeywords: ['cheese', 'dairy'] },
    // Ana — frutas e raízes.
    { sellerEmail: 'ana.seller@example.com',   titulo: 'Banana Prata',     descricao: 'Cacho do dia, ponto de doce.',        preco: 5.5,   unidade: 'kg',      quantidade_disponivel: 40, fotoKeywords: ['banana', 'bananas'] },
    { sellerEmail: 'ana.seller@example.com',   titulo: 'Mandioca Amarela', descricao: 'Da roça, raspada na hora.',           preco: 7.0,   unidade: 'kg',      quantidade_disponivel: 18, fotoKeywords: ['cassava', 'manioc'] },
    { sellerEmail: 'ana.seller@example.com',   titulo: 'Goiaba Vermelha',  descricao: 'Madura, pronta para compota.',        preco: 9.5,   unidade: 'kg',      quantidade_disponivel: 12, fotoKeywords: ['guava', 'fruit'] },
    { sellerEmail: 'ana.seller@example.com',   titulo: 'Pimenta Biquinho', descricao: 'Vidro 200g em conserva caseira.',     preco: 18.0,  unidade: 'pote',    quantidade_disponivel: 10, fotoKeywords: ['pepper', 'chili'], enviavelCorreios: true, peso: 350,  dim: [11, 8, 8] },
    // Ana — sementes e mudas. Same seller as her produce, so a buyer browsing
    // Ana's profile sees both the harvest *and* the inputs to grow it — the
    // pattern small produtores actually run on. Filters/search land on these
    // through the same `produto_titulo` index; no new model needed.
    { sellerEmail: 'ana.seller@example.com',   titulo: 'Sementes de Tomate Cereja',     descricao: 'Envelope com 30 sementes, germinação testada (95%).',    preco: 6.0,  unidade: 'envelope', quantidade_disponivel: 50, fotoKeywords: ['seeds', 'gardening'], enviavelCorreios: true, peso: 20,   dim: [2, 11, 16] },
    { sellerEmail: 'ana.seller@example.com',   titulo: 'Muda de Manjericão',            descricao: 'Vaso 9cm, planta com ~15cm pronta para o solo.',         preco: 15.0, unidade: 'vaso',     quantidade_disponivel: 24, fotoKeywords: ['seedling', 'basil'], enviavelCorreios: true, peso: 600,  dim: [22, 12, 12] },
    { sellerEmail: 'ana.seller@example.com',   titulo: 'Sementes de Alface Mimosa',     descricao: 'Envelope com 100 sementes orgânicas.',                   preco: 5.0,  unidade: 'envelope', quantidade_disponivel: 40, fotoKeywords: ['seeds', 'sprout'], enviavelCorreios: true, peso: 25,   dim: [2, 11, 16] },
    { sellerEmail: 'ana.seller@example.com',   titulo: 'Muda de Pimenta Dedo-de-Moça',  descricao: 'Vaso 11cm, já com primeiros frutinhos.',                 preco: 18.0, unidade: 'vaso',     quantidade_disponivel: 16, fotoKeywords: ['seedling', 'plant'], enviavelCorreios: true, peso: 800,  dim: [26, 14, 14] },
];

// ─── Horários de funcionamento ('HH:MM' + dias da semana) ────────────────────
// 'horário dos pedidos' gates the feirinha: the seller's listings only show
// while the current moment (weekday + time) is inside the window. 'horário
// das entregas' is informational (profile header). Dias: 0 = domingo … 6 =
// sábado, omitted = every day. José and the segundo grupo deliberately have
// NO window, covering the "not set → always visible" path; Ana has hours on
// every day; Maria and the Associação restrict weekdays too.
interface SeedHorarios {
    pedidos?: [string, string];
    pedidosDias?: number[];
    entregas?: [string, string];
    entregasDias?: number[];
}
const USER_HORARIOS: Record<string, SeedHorarios> = {
    'maria.seller@example.com': {
        pedidos: ['06:00', '12:00'], pedidosDias: [1, 2, 3, 4, 5, 6],   // seg–sáb
        entregas: ['08:00', '14:00'], entregasDias: [3, 6],             // qua e sáb
    },
    'ana.seller@example.com': { pedidos: ['07:00', '19:00'], entregas: ['09:00', '21:00'] },
};
// Keyed by grupo slug (set at creation in the lens phases below).
const GRUPO_HORARIOS: Record<string, SeedHorarios> = {
    'associacao-feirinha-da-esquina': {
        pedidos: ['08:00', '18:00'], pedidosDias: [1, 2, 3, 4, 5],      // seg–sex
        entregas: ['10:00', '16:00'], entregasDias: [1, 2, 3, 4, 5],
    },
};

// Tracks every entity the seed created so the final summary can be honest about
// "created" vs "skipped (already existed)".
const counters = {
    usuarios: 0, cortesias: 0, fotos_no_acervo: 0, datas_espalhadas: 0, bios: 0, listings: 0, listings_vinculados: 0, imagens: 0, enderecos: 0, horarios: 0,
    produtos_producao: 0, atividades: 0, gastos: 0,
    compras_pending: 0, compras_paid: 0, compras_separado: 0, compras_conferido: 0,
    compras_entregue: 0, compras_nao_entregue: 0, compras_reembolsado: 0,
    compras_cancelado: 0, compras_cart: 0, compras_multi_item: 0,
    comprovantes: 0, baixas_manuais: 0, pix_expirados: 0, custos_postagem: 0,
    entregas_historico: 0, repasses_pendencias: 0, repasses_lotes: 0,
    postagens_por_postar: 0, recibos_postagem: 0,
    reviews_produto: 0, reviews_vendedor: 0, comentarios: 0,
    grupos: 0, grupo_grants: 0, grupo_lancamentos: 0,
    grupo_anuncios_aprovados: 0, grupo_anuncios_pendentes: 0,
    membros_multi_grupo: 0,
};

// ─── Progress logging ───────────────────────────────────────────────────────
// Each insert is a round-trip to the DB; against a remote (e.g. DigitalOcean)
// instance that's slow, so without feedback the terminal looks frozen. `step`
// prefixes every line with the elapsed seconds so it's obvious work is still
// happening (and where the time goes). `substep` indents detail lines.
const _t0 = Date.now();
function elapsed(): string {
    return `+${((Date.now() - _t0) / 1000).toFixed(1).padStart(6)}s`;
}
function step(msg: string): void {
    console.log(`[seed ${elapsed()}] ${msg}`);
}
function substep(msg: string): void {
    console.log(`[seed ${elapsed()}]    • ${msg}`);
}


// ─── Helpers ──────────────────────────────────────────────────────────────────
async function findOrCreateUser(u: SeedUser): Promise<string> {
    const existing = await prisma.usuario.findUnique({ where: { email: u.email }, select: { id: true } });
    if (existing) return completarUsuario(existing.id, u, false);
    substep(`criando ${u.email}…`);

    // Slug is UNIQUE — this only runs after `findUnique(email)` misses, so a
    // colliding slug here means a previous half-finished seed; the SQL UNIQUE
    // on `username_slug` will surface it as a clear error.
    const created = await prisma.usuario.create({
        data: { email: u.email, email_validado: true, username_slug: u.slug },
        select: { id: true },
    });
    counters.usuarios++;
    return completarUsuario(created.id, u, true);
}

/**
 * Garante as linhas que pendem do usuario: senha, nome e bio.
 *
 * Separado do insert do `usuario` porque os quatro writes NÃO são uma
 * transação: uma execução interrompida no meio (Ctrl-C, pipe fechado por um
 * `| head`) deixa o usuario criado e o resto faltando — e como a idempotência
 * do seed é a busca por email, toda re-execução via "já existe" e pulava o
 * conserto. O sintoma é caro de diagnosticar: o usuario aparece na listagem,
 * tem anúncios, mas sem linha em `usuario_password` o login responde
 * "Credenciais inválidas" para sempre. Checar linha a linha faz a re-execução
 * reparar em vez de ignorar.
 */
async function completarUsuario(usuarioId: string, u: SeedUser, novo: boolean): Promise<string> {
    const [senha, nome, bio] = await Promise.all([
        prisma.usuarioPassword.findFirst({ where: { usuario_id: usuarioId }, select: { id: true } }),
        prisma.usuarioNome.findFirst({ where: { usuario_id: usuarioId }, select: { usuario_id: true } }),
        prisma.usuarioBio.findFirst({ where: { usuario_id: usuarioId }, select: { id: true } }),
    ]);
    const faltando: string[] = [];
    if (!senha) {
        await prisma.usuarioPassword.create({
            data: { usuario_id: usuarioId, senha_hash: await bcrypt.hash(PASS, 10), created_by: usuarioId },
        });
        faltando.push('senha');
    }
    if (!nome) {
        await prisma.usuarioNome.create({ data: { usuario_id: usuarioId, nome: u.nome } });
        faltando.push('nome');
    }
    // usuario_bio é histórico append-only; uma linha basta para o perfil
    // /u/<slug> aparecer preenchido.
    if (!bio) {
        await prisma.usuarioBio.create({ data: { usuario_id: usuarioId, bio: u.bio } });
        counters.bios++;
        faltando.push('bio');
    }
    // Comprar exige WhatsApp (2026-10-11): sem chat interno, é por ele que o
    // vendedor combina a entrega. Número fictício, privado, por usuário.
    const zap = await prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: usuarioId, deleted_at: null }, select: { id: true } });
    if (!zap) {
        const sufixo = String(Math.abs([...u.email].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7))).padStart(8, '0').slice(-8);
        await prisma.usuarioWhatsapp.create({
            data: { usuario_id: usuarioId, whatsapp_number: `439${sufixo}`, publico: false, added_by: usuarioId },
        });
        faltando.push('whatsapp');
    }
    if (!novo) {
        substep(faltando.length
            ? `${u.email} (já existia, faltava ${faltando.join(' + ')} — recriado)`
            : `${u.email} (já existe)`);
    }
    return usuarioId;
}

/**
 * Backfill the seeded working hours (usuario + grupo). Idempotent AND
 * non-clobbering: a seller/grupo that already has any of the four horario
 * columns set is skipped, so re-runs backfill older seeds without overwriting
 * hours tweaked by hand through the UI.
 */
/**
 * Backfill dos dados de entrega nos anúncios já semeados. `ensureListings`
 * pula anúncios existentes, então sem isto um banco semeado antes do frete
 * ficaria com todo mundo marcado como perecível (só entrega local). Roda
 * sempre e é idempotente: reescreve os campos de frete a partir de LISTINGS,
 * casando pelo título atual do anúncio.
 */
async function ensureFreteProdutos(): Promise<void> {
    let atualizados = 0;
    for (const l of LISTINGS) {
        const t = await prisma.produtoTitulo.findFirst({
            where: { titulo: l.titulo },
            orderBy: { created_at: 'desc' },
            select: { produto_id: true },
        });
        if (!t) continue;
        const enviavel = l.enviavelCorreios === true;
        const { count } = await prisma.produtoVenda.updateMany({
            where: {
                id: t.produto_id,
                // Só escreve quando algo mudou — mantém o log honesto.
                NOT: {
                    enviavel_correios: enviavel,
                    peso_gramas: l.peso ?? null,
                },
            },
            data: {
                enviavel_correios: enviavel,
                peso_gramas: l.peso ?? null,
                altura_cm: l.dim?.[0] ?? null,
                largura_cm: l.dim?.[1] ?? null,
                comprimento_cm: l.dim?.[2] ?? null,
            },
        });
        atualizados += count;
    }

    // Anúncios semeados FORA de LISTINGS: os envelopes de semente da Ana
    // (ANA_EARNINGS) e os anúncios secos dos grupos. Todos não perecíveis.
    const extras: Array<{ titulo: string; peso: number; dim: [number, number, number] }> = [
        ...ANA_EARNINGS.map((e) => ({ titulo: e.produto, peso: 25, dim: [2, 11, 16] as [number, number, number] })),
        { titulo: 'Farinha de Mandioca Artesanal (1kg)', peso: 1000, dim: [8, 15, 22] },
        { titulo: 'Feijão do Mutirão',                   peso: 1000, dim: [8, 15, 22] },
        { titulo: 'Semente de Milho Crioulo Palha Roxa', peso: 500,  dim: [5, 12, 18] },
    ];
    for (const e of extras) {
        const t = await prisma.produtoTitulo.findFirst({
            where: { titulo: e.titulo }, orderBy: { created_at: 'desc' }, select: { produto_id: true },
        });
        if (!t) continue;
        const { count } = await prisma.produtoVenda.updateMany({
            where: { id: t.produto_id, NOT: { enviavel_correios: true, peso_gramas: e.peso } },
            data: {
                enviavel_correios: true, peso_gramas: e.peso,
                altura_cm: e.dim[0], largura_cm: e.dim[1], comprimento_cm: e.dim[2],
            },
        });
        atualizados += count;
    }
    if (atualizados > 0) substep(`entrega dos anúncios atualizada em ${atualizados} anúncio(s)`);
}

async function ensureHorarios(byEmail: Record<string, string>): Promise<void> {
    const paraPatch = (h: SeedHorarios) => ({
        ...(h.pedidos ? { horario_pedidos_inicio: h.pedidos[0], horario_pedidos_fim: h.pedidos[1] } : {}),
        ...(h.pedidosDias ? { horario_pedidos_dias: h.pedidosDias.join(',') } : {}),
        ...(h.entregas ? { horario_entregas_inicio: h.entregas[0], horario_entregas_fim: h.entregas[1] } : {}),
        ...(h.entregasDias ? { horario_entregas_dias: h.entregasDias.join(',') } : {}),
    });
    const temAlgum = (r: { horario_pedidos_inicio: string | null; horario_pedidos_fim: string | null; horario_entregas_inicio: string | null; horario_entregas_fim: string | null }) =>
        !!(r.horario_pedidos_inicio || r.horario_pedidos_fim || r.horario_entregas_inicio || r.horario_entregas_fim);
    const selectHorarios = {
        horario_pedidos_inicio: true, horario_pedidos_fim: true,
        horario_entregas_inicio: true, horario_entregas_fim: true,
    } as const;

    for (const [email, h] of Object.entries(USER_HORARIOS)) {
        const id = byEmail[email];
        if (!id) continue;
        const atual = await prisma.usuario.findUnique({ where: { id }, select: selectHorarios });
        if (!atual || temAlgum(atual)) { substep(`horários de ${email} (já definidos)`); continue; }
        await prisma.usuario.update({ where: { id }, data: paraPatch(h) });
        substep(`horários de ${email}: pedidos ${h.pedidos?.join('–') ?? '—'} · entregas ${h.entregas?.join('–') ?? '—'}`);
        counters.horarios++;
    }
    for (const [slug, h] of Object.entries(GRUPO_HORARIOS)) {
        const grupo = await prisma.grupo.findUnique({ where: { username_slug: slug }, select: { id: true, ...selectHorarios } });
        if (!grupo) continue;
        if (temAlgum(grupo)) { substep(`horários do grupo @${slug} (já definidos)`); continue; }
        await prisma.grupo.update({ where: { id: grupo.id }, data: paraPatch(h) });
        substep(`horários do grupo @${slug}: pedidos ${h.pedidos?.join('–') ?? '—'} · entregas ${h.entregas?.join('–') ?? '—'}`);
        counters.horarios++;
    }
}

async function ensureEndereco(
    userId: string,
    cep: string,
    logradouro: string,
    bairro: string,
    opts?: { localidade?: string; uf?: string; ibge?: string },
): Promise<string> {
    const localidade = opts?.localidade ?? CIDADE_LONDRINA.cidade;
    const uf = opts?.uf ?? CIDADE_LONDRINA.uf;
    // ibge_code alimenta o match de entrega local por cidade (FreteService);
    // 4113700 = Londrina/PR.
    const ibge = opts?.ibge ?? CIDADE_LONDRINA.ibge!;
    const existing = await prisma.usuarioEndereco.findFirst({
        where: { usuario_id: userId, endereco: { logradouro } },
        select: { endereco_id: true },
    });
    if (existing) {
        // Backfill do ibge_code em bancos semeados antes do frete por cidade.
        await prisma.endereco.updateMany({
            where: { id: existing.endereco_id, ibge_code: null },
            data: { ibge_code: ibge },
        });
        return existing.endereco_id;
    }
    const e = await prisma.endereco.create({
        data: { cep, logradouro, bairro, localidade, uf, ibge_code: ibge, created_by: userId },
    });
    await prisma.usuarioEndereco.create({
        data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' },
    });
    counters.enderecos++;
    return e.id;
}

// ─── Entrega local: endereço "pinado" dos vendedores + cidades atendidas ─────
// A disponibilidade da entrega local — e da RETIRADA NO LOCAL, que vale na
// mesma área — vem da LOCALIZAÇÃO: o comprador precisa estar no município do
// vendedor (origem = endereço pinado) OU numa das cidades que ele declarou
// atender (entrega_local_cidade). Este bloco dá a cada vendedor um endereço
// próprio e uma lista de cidades — e o mesmo para os grupos (a entrega de uma
// venda grupo-branded é do GRUPO).
//
// A base do seed é LONDRINA/PR e região (norte do Paraná), o recorte real do
// piloto. As coberturas são deliberadamente DESIGUAIS para dar material de
// teste ao pin de localização do comprador: um comprador de Cambé enxerga
// retirada/entrega de uns vendedores e não de outros, e um de Rolândia vê
// um conjunto diferente.
interface SeedCidade { cidade: string; uf: string; ibge: string | null }
// Geocódigos IBGE da microrregião de Londrina + vizinhas usadas no seed.
const CIDADE_LONDRINA:  SeedCidade = { cidade: 'Londrina',  uf: 'PR', ibge: '4113700' };
const CIDADE_CAMBE:     SeedCidade = { cidade: 'Cambé',     uf: 'PR', ibge: '4103701' };
const CIDADE_IBIPORA:   SeedCidade = { cidade: 'Ibiporã',   uf: 'PR', ibge: '4109807' };
const CIDADE_ROLANDIA:  SeedCidade = { cidade: 'Rolândia',  uf: 'PR', ibge: '4122404' };
const CIDADE_TAMARANA:  SeedCidade = { cidade: 'Tamarana',  uf: 'PR', ibge: '4126678' };
const CIDADE_JATAIZINHO: SeedCidade = { cidade: 'Jataizinho', uf: 'PR', ibge: '4112702' };
const CIDADE_ARAPONGAS: SeedCidade = { cidade: 'Arapongas', uf: 'PR', ibge: '4101507' };
const SELLER_ENTREGA: Record<string, {
    endereco: { cep: string; logradouro: string; bairro: string; localidade?: string; uf?: string; ibge?: string };
    cidades: SeedCidade[];
    /** Taxa da entrega local (R$). Omitida = grátis — o card de Frete do
     *  Gastos precisa de pelo menos um vendedor COBRANDO para ter material
     *  em "Recebido — entrega na cidade". */
    taxa_local?: number;
}> = {
    // Maria mora em Londrina e atende o eixo oeste (Cambé, Rolândia) — e
    // cobra R$ 5 pela entrega local (a única: José e Ana entregam grátis),
    // então o card de Frete dela mostra o recebido da entrega na cidade.
    'maria.seller@example.com': {
        endereco: { cep: '86050-000', logradouro: 'Rua Horta Comunitária 12', bairro: 'Gleba Palhano' },
        cidades: [CIDADE_LONDRINA, CIDADE_CAMBE, CIDADE_ROLANDIA],
        taxa_local: 5,
    },
    // José é sitiante em Ibiporã e desce até Londrina e Jataizinho — NÃO
    // atende Cambé, então um comprador de Cambé não vê retirada com ele.
    'jose.seller@example.com': {
        endereco: {
            cep: '86200-000', logradouro: 'Estrada do Sítio 88', bairro: 'Zona Rural',
            localidade: CIDADE_IBIPORA.cidade, uf: CIDADE_IBIPORA.uf, ibge: CIDADE_IBIPORA.ibge!,
        },
        cidades: [CIDADE_IBIPORA, CIDADE_LONDRINA, CIDADE_JATAIZINHO],
    },
    // Ana tem viveiro em Cambé e atende a conurbação Londrina–Cambé mais
    // Arapongas.
    'ana.seller@example.com': {
        endereco: {
            cep: '86181-000', logradouro: 'Estrada da Roça 45', bairro: 'Jardim Novo Bandeirantes',
            localidade: CIDADE_CAMBE.cidade, uf: CIDADE_CAMBE.uf, ibge: CIDADE_CAMBE.ibge!,
        },
        cidades: [CIDADE_CAMBE, CIDADE_LONDRINA, CIDADE_ARAPONGAS],
    },
};
const GRUPO_ENTREGA: Record<string, {
    endereco: { cep: string; logradouro: string; bairro: string; localidade?: string; uf?: string; ibge?: string };
    cidades: SeedCidade[];
}> = {
    // A associação é do centro de Londrina e atende a conurbação.
    'associacao-feirinha-da-esquina': {
        endereco: { cep: '86010-907', logradouro: 'Rua da Associação 100', bairro: 'Centro' },
        cidades: [CIDADE_LONDRINA, CIDADE_CAMBE, CIDADE_IBIPORA],
    },
    // A rede de sementes é de Tamarana e atende só ela + Londrina — a
    // cobertura mais estreita do seed, boa para ver o pin excluindo retirada.
    'rede-de-sementes-crioulas': {
        endereco: {
            cep: '86125-000', logradouro: 'Rua das Sementes 7', bairro: 'Centro',
            localidade: CIDADE_TAMARANA.cidade, uf: CIDADE_TAMARANA.uf, ibge: CIDADE_TAMARANA.ibge!,
        },
        cidades: [CIDADE_TAMARANA, CIDADE_LONDRINA],
    },
};

/**
 * Garante as cidades do seed na tabela `municipio` — a base do dropdown do
 * pin de localização do comprador (/auth/zarc/municipios). Num banco recém-
 * criado sem o import oficial (scripts/import-zarc.ts) a tabela está vazia,
 * o comprador não consegue definir a cidade e a Feirinha fica bloqueada.
 * Upsert idempotente pelos mesmos geocódigos das constantes acima, então
 * convive com a base oficial se (quando) ela for importada.
 */
async function ensureMunicipios(): Promise<void> {
    const cidades = [
        CIDADE_LONDRINA, CIDADE_CAMBE, CIDADE_IBIPORA, CIDADE_ROLANDIA,
        CIDADE_TAMARANA, CIDADE_JATAIZINHO, CIDADE_ARAPONGAS,
    ];
    for (const c of cidades) {
        await prisma.municipio.upsert({
            where: { geocodigo: c.ibge! },
            update: {},
            create: { geocodigo: c.ibge!, nome: c.cidade, nome_normalizado: normalizeName(c.cidade), uf: c.uf },
        });
    }
}

// Dividida em duas: o endereço do VENDEDOR virou pré-requisito para anunciar
// (ProdutoVendaService.create), então precisa existir antes de ensureListings;
// o do GRUPO só pode ser criado depois da fase da lente, que cria os grupos.
async function ensureEntregaVendedores(byEmail: Record<string, string>): Promise<void> {
    // Vendedores: endereço próprio (origem da entrega local) + cidades.
    for (const [email, cfg] of Object.entries(SELLER_ENTREGA)) {
        const userId = byEmail[email];
        if (!userId) continue;
        // O município do endereço é a ORIGEM da área atendida — José em
        // Ibiporã e Ana em Cambé precisam do seu, não do default de Londrina.
        await ensureEndereco(userId, cfg.endereco.cep, cfg.endereco.logradouro, cfg.endereco.bairro, {
            localidade: cfg.endereco.localidade,
            uf: cfg.endereco.uf,
            ibge: cfg.endereco.ibge,
        });
        // Retirada no local: todo vendedor semeado aceita (todos têm endereço).
        await prisma.usuario.updateMany({ where: { id: userId, retirada_local: false }, data: { retirada_local: true } });
        // Taxa da entrega local — só sobe do default 0 do seed, preservando
        // valores mexidos à mão (mesmo padrão do frete local do grupo).
        if (cfg.taxa_local != null) {
            await prisma.usuario.updateMany({
                where: { id: userId, entrega_local_valor: 0 },
                data: { entrega_local_valor: cfg.taxa_local },
            });
        }
        const jaTem = await prisma.entregaLocalCidade.count({ where: { usuario_id: userId } });
        if (jaTem > 0) { substep(`cidades de entrega de ${email} (já definidas)`); continue; }
        await prisma.entregaLocalCidade.createMany({
            data: cfg.cidades.map((c) => ({
                usuario_id: userId, cidade: c.cidade, uf: c.uf, ibge_code: c.ibge,
            })),
        });
        substep(`cidades de entrega de ${email}: ${cfg.cidades.map((c) => c.cidade).join(', ')}`);
    }
}

/**
 * `slugs` limita a quais grupos aplicar — as fases da lente chamam com o slug
 * recém-criado, porque anunciar em nome do grupo já exige o endereço dele.
 * Sem argumento, passa por todos (backfill idempotente no fim da run).
 */
async function ensureEntregaGrupos(slugs?: string[]): Promise<void> {
    // Grupos: endereço principal + cidades — a entrega grupo-branded é deles.
    for (const [slug, cfg] of Object.entries(GRUPO_ENTREGA)) {
        if (slugs && !slugs.includes(slug)) continue;
        const grupo = await prisma.grupo.findUnique({
            where: { username_slug: slug },
            select: { id: true, created_by: true },
        });
        if (!grupo?.created_by) continue;
        const criador = grupo.created_by;
        const temEndereco = await prisma.grupoEndereco.findFirst({
            where: { grupo_id: grupo.id, deleted: false },
            select: { id: true },
        });
        if (!temEndereco) {
            const e = await prisma.endereco.create({
                data: {
                    cep: cfg.endereco.cep, logradouro: cfg.endereco.logradouro,
                    bairro: cfg.endereco.bairro,
                    localidade: cfg.endereco.localidade ?? CIDADE_LONDRINA.cidade,
                    uf: cfg.endereco.uf ?? CIDADE_LONDRINA.uf,
                    ibge_code: cfg.endereco.ibge ?? CIDADE_LONDRINA.ibge,
                    created_by: criador,
                },
            });
            await prisma.grupoEndereco.create({
                data: { grupo_id: grupo.id, endereco_id: e.id, principal: true, created_by: criador },
            });
            counters.enderecos++;
            substep(`endereço do grupo @${slug} criado`);
        }
        // Retirada no local: os dois grupos aceitam (ambos têm endereço).
        await prisma.grupo.updateMany({ where: { id: grupo.id, retirada_local: false }, data: { retirada_local: true } });
        const jaTem = await prisma.entregaLocalCidade.count({ where: { grupo_id: grupo.id } });
        if (jaTem > 0) { substep(`cidades de entrega do grupo @${slug} (já definidas)`); continue; }
        await prisma.entregaLocalCidade.createMany({
            data: cfg.cidades.map((c) => ({
                grupo_id: grupo.id, cidade: c.cidade, uf: c.uf, ibge_code: c.ibge,
            })),
        });
        substep(`cidades de entrega do grupo @${slug}: ${cfg.cidades.map((c) => c.cidade).join(', ')}`);
    }
}

/**
 * Grant a seller standing authorization to list sementes crioulas. The MVP
 * marketplace is crioula-seeds-only, so `produtoVendaService.create` rejects any
 * listing from a seller without an approved `usuario_sementes_autorizacao` row.
 * Real sellers go through document upload + the moderation queue; the seed
 * shortcuts that by inserting an already-`aprovada` row directly. Idempotent:
 * skips if the seller already has an approved authorization.
 */
async function ensureSementesAutorizado(userId: string): Promise<void> {
    const existing = await prisma.usuarioSementesAutorizacao.findFirst({
        where: { usuario_id: userId, status: 'aprovada' },
        select: { id: true },
    });
    if (existing) return;
    await prisma.usuarioSementesAutorizacao.create({
        data: {
            usuario_id: userId,
            categoria: 'assentado',
            status: 'aprovada',
            reviewed_at: new Date(),
            observacao: 'Autorização semeada automaticamente (MVP crioula-only).',
        },
    });
}

/**
 * Habilita um vendedor semeado nos tiers do onboarding do marketplace:
 *
 *   Tier 0 (anunciar) — `usuario_vendedor_autorizacao` aprovada. Vendedores
 *     reais enviam documentos e passam pela fila de moderação; o seed insere a
 *     linha já `aprovada` (mesmo atalho do ensureSementesAutorizado acima).
 *   Tier 1 (receber)  — CPF + chave Pix no perfil, senão o checkout recusa a
 *     compra ("vendedor ainda não configurou o recebimento").
 *
 * Também configura a entrega (taxa local + opt-in Correios) para que o seed
 * exercite o fluxo de frete. Idempotente: não duplica autorização nem
 * sobrescreve dados de recebimento já preenchidos.
 */
/**
 * Identidade aprovada: agir em nome de um grupo (anunciar, repasses, baixas)
 * exige documento aprovado pela moderação (IdentidadeService.exigirAprovada).
 * O seed insere a linha já `aprovada` — mesmo atalho das autorizações acima.
 */
async function ensureIdentidadeAprovada(userId: string): Promise<void> {
    const ident = await prisma.usuarioIdentidade.findUnique({ where: { usuario_id: userId }, select: { status: true } });
    if (ident?.status === 'aprovada') return;
    if (!ident) {
        const [imagemId] = await seedImagens(userId, ['receipt'], 9900 + counters.usuarios, false);
        await prisma.usuarioIdentidade.create({ data: { usuario_id: userId, imagem_id: imagemId, status: 'aprovada', reviewed_at: new Date() } });
    } else {
        await prisma.usuarioIdentidade.update({ where: { usuario_id: userId }, data: { status: 'aprovada', reviewed_at: new Date(), rejection_reason: null } });
    }
}

async function ensureVendedorHabilitado(userId: string, cpf: string): Promise<void> {
    const existing = await prisma.usuarioVendedorAutorizacao.findFirst({
        where: { usuario_id: userId, status: 'aprovada' },
        select: { id: true },
    });
    if (!existing) {
        await prisma.usuarioVendedorAutorizacao.create({
            data: {
                usuario_id: userId,
                status: 'aprovada',
                reviewed_at: new Date(),
                observacao: 'Cadastro de vendedor semeado automaticamente (seed).',
            },
        });
    }
    const u = await prisma.usuario.findUnique({
        where: { id: userId },
        select: { cpf: true, pix_key: true, entrega_local_valor: true, perfil_fiscal_em: true },
    });
    const patch: Record<string, unknown> = {};
    // Cadastro fiscal respondido ("nenhum destes" — pessoa física): anunciar exige.
    if (!u?.perfil_fiscal_em) patch.perfil_fiscal_em = new Date();
    if (!u?.cpf) patch.cpf = cpf;
    if (!u?.pix_key) { patch.pix_key = cpf; patch.pix_key_type = 'cpf'; }
    // Entrega local grátis + despacho pelos Correios + retirada no local, para
    // que o checkout do seed tenha as TRÊS opções de entrega disponíveis.
    if (u?.entrega_local_valor == null) patch.entrega_local_valor = 0;
    patch.envio_correios = true;
    patch.retirada_local = true;
    await prisma.usuario.update({ where: { id: userId }, data: patch });
}

async function ensureListings(byEmail: Record<string, string>): Promise<Record<string, string>> {
    const idByTitulo: Record<string, string> = {};
    for (const l of LISTINGS) {
        const sellerId = byEmail[l.sellerEmail];
        // The latest produto_titulo carries the displayed title; that's the
        // cheapest way to check "has this seller already got this listing?".
        const existing = await prisma.produtoTitulo.findFirst({
            where: { titulo: l.titulo, produto: { usuario_vendedor_id: sellerId } },
            select: { produto_id: true },
        });
        if (existing) {
            substep(`anúncio "${l.titulo}" (já existe)`);
            idByTitulo[l.titulo] = existing.produto_id;
            continue;
        }
        substep(`anúncio "${l.titulo}" (${l.fotoKeywords.length} foto[s])…`);
        // One imagem row per `fotoKeywords` entry → multiple photos in the
        // gallery + carousel, with each photo's content actually matching the
        // produto (was a picsum random-from-title URL that returned scenery /
        // animals / etc. — anything but the produto on the card). LoremFlickr
        // returns a real Flickr photo tagged with the given keyword; `lock=<n>`
        // picks a stable random instance so re-running the seed shows the same
        // photo each time. The keyword index seeds `lock` so each photo in the
        // same listing's gallery resolves to a different shot. Real image
        // uploads in the app still go through imageService — these URLs only
        // exist for the dev experience.
        const imagemIds: string[] = [];
        for (let i = 0; i < l.fotoKeywords.length; i++) {
            const kw = l.fotoKeywords[i];
            const url = await fotoDeAnuncio(kw, i + 1);
            const img = await prisma.imagem.create({
                data: { imagem_url: url, uploaded_by: sellerId },
            });
            imagemIds.push(img.id);
            counters.imagens++;
        }

        const p = await ProdutoVendaService.create(sellerId, {
            titulo: l.titulo,
            descricao: l.descricao,
            imagem_ids: imagemIds,
            // Entrega: perecíveis (sem `enviavelCorreios`) ficam só na entrega
            // local; os demais viajam pelos Correios com peso/dimensões reais.
            enviavel_correios: l.enviavelCorreios === true,
            peso_gramas: l.peso ?? null,
            altura_cm: l.dim?.[0] ?? null,
            largura_cm: l.dim?.[1] ?? null,
            comprimento_cm: l.dim?.[2] ?? null,
            // MVP: crioula-seeds-only marketplace. `create` forces
            // semente_crioula and gates on authorization + attestation, so the
            // seeded sellers are pre-authorized (see ensureSementesAutorizado)
            // and we pass the compliance attestation here.
            semente_crioula: true,
            compliance_attested: true,
            // Phase A — single default variant per seeded listing.
            // Granularity = 1 (one pack of one base-unit), price = the legacy
            // per-base-unit price, quantidade_inicial = the legacy stock count.
            // Sellers can later add more variants through the UI.
            unidades_tipo: [{
                unidade: l.unidade,
                quantidade_por_unidade: 1,
                preco: l.preco,
                quantidade_inicial: l.quantidade_disponivel,
            }],
        });
        idByTitulo[l.titulo] = p.id;
        counters.listings++;
    }
    return idByTitulo;
}

/**
 * Mint `imagem` rows from LoremFlickr keywords (one photo per keyword), owned by
 * `uploaderId` so the plantio/colheita/processamento image services accept them
 * (they validate `uploaded_by === creator`). `lockBase` keeps the per-gallery
 * `lock=<n>` values distinct so each shot in a gallery resolves to a different
 * photo and re-runs stay stable. Returns the created imagem ids in order.
 */
async function seedImagens(uploaderId: string, keywords: string[], lockBase = 1, podeIrAoAcervo = true): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < keywords.length; i++) {
        // Com --fotos-no-acervo as fotos das PRODUÇÕES também vão para o bucket:
        // a produção vinculada a um anúncio viaja no catálogo com a foto dela
        // (o slide "Clique para ver a produção"), e só foto https viaja.
        // `podeIrAoAcervo = false` é para o que não é foto de vitrine (o
        // documento de identidade de mentira): nunca vai ao bucket público.
        const url = podeIrAoAcervo ? await fotoDeAnuncio(keywords[i], lockBase + i) : placeholderDataUri(keywords[i], lockBase + i);
        const img = await prisma.imagem.create({ data: { imagem_url: url, uploaded_by: uploaderId } });
        ids.push(img.id);
        counters.imagens++;
    }
    return ids;
}

/**
 * Comprovante (Pix do comprador, Pix do reembolso): o serviço só aceita
 * arquivo do bucket PRIVADO — reconhecido pela URL ser uma chave de objeto
 * (sem esquema, sem barra inicial; ImageService.isPrivada). O seed grava só a
 * linha com uma chave fictícia; o arquivo não existe, então o visor do
 * comprovante devolve 404 — suficiente para a baixa, o status e a auditoria.
 */
async function seedComprovante(uploaderId: string, lock: number): Promise<string> {
    const img = await prisma.imagem.create({
        data: { imagem_url: `comprovantes/seed/${uploaderId.slice(0, 8)}-${lock}.svg`, uploaded_by: uploaderId },
    });
    counters.imagens++;
    return img.id;
}

/**
 * Wire up the listing-linked provenance chain. Builds a proper planta → plantio
 * → colheita → processamento chain for the seller (each record carrying photos)
 * so they show up grouped under the plant in Minhas Plantas, then links all
 * three to the "Sementes de Tomate Cereja" listing — ProdutoVendaService.update
 * promotes them to super_public so buyers can open them. Idempotent: skips if
 * the listing already carries a plantio link.
 */
/**
 * Attach a handful of expense records (gastos) to a plantio/colheita/processamento.
 * Goes through GastoService so it exercises the same owner-auth + validation path
 * the app uses. Idempotent by construction: only ever called inside the
 * first-run guards of the provenance seeders, so re-runs never duplicate.
 */
async function seedGastos(
    sellerId: string,
    /** D75 (2026-10-31): gasto não se liga a uma atividade — fica no card do produto de produção. */
    produtoProducaoId: string,
    itens: { nome: string; valor: number; descricao?: string; data?: string }[],
    /** Produto de um grupo: o lançamento vai para o caixa do grupo (lente). */
    grupoId: string | null = null,
): Promise<void> {
    for (const it of itens) {
        // O lançamento não tem campo de descrição à parte — vai no nome.
        await GastoService.addAtividade(sellerId, {
            tipo: 'gasto', nome: it.descricao ? `${it.nome} (${it.descricao})` : it.nome, valor: it.valor,
            data_atividade: it.data ?? null, produto_artesanal_id: produtoProducaoId,
        }, grupoId);
        counters.gastos++;
    }
}

/** Palavra-chave da foto de enfeite de uma atividade que veio sem fotos. */
const FOTO_POR_SUBTIPO: Record<string, string> = {
    plantio: 'seedling', colheita: 'harvest', farinha: 'flour', secagem: 'drying', beneficiamento: 'seeds',
};

/**
 * Uma atividade de produção (plantio / colheita / secagem…) pendurada num
 * produto de produção. Tipo único 'producao' (D60); o `subtipo` é o rótulo
 * livre que a tela mostra ("Produção (colheita)").
 */
async function atividade(
    userId: string,
    produtoProducaoId: string,
    subtipo: string,
    campos: { data: string; descricao?: string; quantidade?: number | null; lote?: string | null; taxa?: number | null; imagem_ids?: string[] },
    grupoId: string | null = null,
): Promise<string> {
    // Desde 2026-11-29 uma produção sem foto não pode ser vinculada a anúncio
    // (ProdutoVendaService.linkProvenance). Quem chama sem fotos ganha uma,
    // para toda atividade do seed poder ser vinculada.
    const fotos = campos.imagem_ids?.length
        ? campos.imagem_ids
        : await seedImagens(userId, [FOTO_POR_SUBTIPO[subtipo] ?? 'farm'], 9000 + counters.atividades);
    const a: { id: string } = await AtividadeService.create(userId, {
        tipo: 'producao', subtipo, produto_artesanal_id: produtoProducaoId,
        data: campos.data, descricao: campos.descricao ?? null,
        quantidade: campos.quantidade ?? null, lote: campos.lote ?? null, taxa_germinacao: campos.taxa ?? null,
        imagem_ids: fotos,
    }, grupoId);
    counters.atividades++;
    return a.id;
}

/** Produto de produção (idempotente por nome + dono/grupo). null = já existia. */
async function produtoProducaoNovo(
    userId: string, nome: string, descricao: string, grupoId: string | null = null, imagem_ids: string[] = [],
): Promise<string | null> {
    const existe = await prisma.produtoArtesanalNome.findFirst({
        where: { nome, produto_artesanal: grupoId ? { grupo_id: grupoId } : { created_by: userId, grupo_id: null } },
        select: { produto_artesanal_id: true },
    });
    if (existe) return null;
    const pa: { id: string } = await ProdutoArtesanalService.create(userId, { nome, descricao, grupo_id: grupoId, imagem_ids });
    counters.produtos_producao++;
    return pa.id;
}

async function ensureProvenanciaLink(sellerId: string, produtoId: string | undefined): Promise<void> {
    if (!produtoId) return;
    const ja = await prisma.produtoVendaAtividade.count({ where: { produto_id: produtoId } });
    if (ja > 0) return; // already linked on a previous run

    const tomate = await produtoProducaoNovo(sellerId, 'Tomate Cereja Crioulo',
        'Variedade crioula de tomate cereja mantida pela Ana — fonte das sementes vendidas na feirinha.',
        null, await seedImagens(sellerId, ['tomato'], 999));
    if (!tomate) return;
    const plantio = await atividade(sellerId, tomate, 'plantio', {
        data: '2026-02-15',
        descricao: 'Semeadura do tomate cereja crioulo em canteiro suspenso, mudas próprias.',
        imagem_ids: await seedImagens(sellerId, ['tomato', 'seedling', 'garden'], 1000),
    });
    const colheita = await atividade(sellerId, tomate, 'colheita', {
        data: '2026-05-20',
        descricao: 'Colheita do tomate cereja — frutos selecionados para extração das sementes.',
        imagem_ids: await seedImagens(sellerId, ['tomato', 'harvest'], 1010),
    });
    const fermentacao = await atividade(sellerId, tomate, 'fermentacao', {
        data: '2026-05-25', taxa: 95, lote: 'TC-2026-01',
        descricao: 'Fermentação da polpa por 3 dias, lavagem, secagem à sombra e teste de germinação (95%).',
        imagem_ids: await seedImagens(sellerId, ['seeds', 'drying'], 1020),
    });
    await seedGastos(sellerId, tomate, [
        { nome: 'Sementes matrizes', valor: 18, data: '2026-02-15' },
        { nome: 'Substrato e adubo', valor: 32.5, descricao: 'preparo dos canteiros suspensos' },
    ]);
    await seedGastos(sellerId, tomate, [
        { nome: 'Mão de obra (colheita)', valor: 60, data: '2026-05-20' },
    ]);
    await seedGastos(sellerId, tomate, [
        { nome: 'Envelopes e etiquetas', valor: 14.9, data: '2026-05-25', descricao: 'embalagem das sementes' },
    ]);
    await ProdutoVendaService.update(produtoId, sellerId, { atividade_ids: [plantio, colheita, fermentacao] });
    counters.listings_vinculados++;
}

// ─── Provenance chains (produtos de produção com plantio/colheita/beneficiamento) ──
// Standalone (not listing-linked) chains that populate Minha produção richly for
// each seller, with photos on every atividade. Each produto de produção is
// created once (idempotency key: produto_artesanal_nome + created_by).
interface SeedProcessamento { tipo: string; data: string; taxa?: number; lote?: string; descricao: string; fotos: string[] }
interface SeedColheita { data: string; quantidade?: number; descricao: string; fotos: string[]; processamentos: SeedProcessamento[] }
interface SeedPlantio { data: string; descricao: string; fotos: string[]; colheitas: SeedColheita[] }
interface SeedChain {
    sellerEmail: string;
    plantaNome: string;
    plantaDescricao: string;
    plantios: SeedPlantio[];
}
const PROVENANCE_CHAINS: SeedChain[] = [
    // ── Maria ──────────────────────────────────────────────────────────────
    {
        sellerEmail: 'maria.seller@example.com', plantaNome: 'Alface Crespa Crioula',
        plantaDescricao: 'Alface crespa de polinização aberta, sementes próprias há 5 safras.',
        plantios: [{
            data: '2026-01-10', descricao: 'Semeadura em bandeja, transplante após 21 dias.', fotos: ['lettuce', 'seedling'],
            colheitas: [{
                data: '2026-03-05', quantidade: 2, descricao: 'Plantas mães deixadas para subir a semente (pendoamento).', fotos: ['lettuce', 'harvest'],
                processamentos: [
                    { tipo: 'limpeza', data: '2026-03-20', taxa: 90, lote: 'AL-01', descricao: 'Trilhagem manual e peneiramento das sementes.', fotos: ['seeds', 'gardening'] },
                    { tipo: 'secagem', data: '2026-03-22', taxa: 90, lote: 'AL-01', descricao: 'Secagem à sombra por 7 dias.', fotos: ['seeds', 'drying'] },
                ],
            }],
        }],
    },
    {
        sellerEmail: 'maria.seller@example.com', plantaNome: 'Cenoura Brasília',
        plantaDescricao: 'Cenoura Brasília adaptada ao calor, produção de semente no 2º ano.',
        plantios: [
            {
                data: '2026-01-15', descricao: 'Canteiro a pleno sol, desbaste após germinação.', fotos: ['carrot', 'garden'],
                colheitas: [{
                    data: '2026-04-20', quantidade: 5, descricao: 'Raízes-mãe selecionadas para replantio e umbelas.', fotos: ['carrot', 'harvest'],
                    processamentos: [{ tipo: 'limpeza', data: '2026-04-25', taxa: 85, lote: 'CE-02', descricao: 'Debulha das umbelas e remoção das aristas.', fotos: ['seeds', 'sprout'] }],
                }],
            },
            {
                data: '2026-02-01', descricao: 'Segundo plantio escalonado para semente.', fotos: ['carrot', 'vegetable'],
                colheitas: [{
                    data: '2026-05-10', quantidade: 4, descricao: 'Colheita das umbelas maduras.', fotos: ['carrot', 'farm'],
                    processamentos: [{ tipo: 'secagem', data: '2026-05-15', taxa: 87, lote: 'CE-03', descricao: 'Secagem e ensaque em saco de papel.', fotos: ['seeds', 'drying'] }],
                }],
            },
        ],
    },
    // ── José ───────────────────────────────────────────────────────────────
    {
        sellerEmail: 'jose.seller@example.com', plantaNome: 'Milho Crioulo Palha Roxa',
        plantaDescricao: 'Milho crioulo de palha roxa, mantido pela família há gerações.',
        plantios: [{
            data: '2025-10-01', descricao: 'Plantio direto no início das águas, 1 m entre fileiras.', fotos: ['corn', 'field'],
            colheitas: [{
                data: '2026-02-15', quantidade: 30, descricao: 'Espigas selecionadas das melhores plantas para semente.', fotos: ['corn', 'harvest'],
                processamentos: [
                    { tipo: 'secagem', data: '2026-02-20', taxa: 92, lote: 'MI-04', descricao: 'Secagem das espigas no paiol por 30 dias.', fotos: ['corn', 'seeds'] },
                    { tipo: 'armazenamento', data: '2026-03-22', taxa: 92, lote: 'MI-04', descricao: 'Debulha e armazenamento em garrafa com cinza.', fotos: ['seeds', 'storage'] },
                ],
            }],
        }],
    },
    {
        sellerEmail: 'jose.seller@example.com', plantaNome: 'Feijão Carioca Crioulo',
        plantaDescricao: 'Feijão carioquinha de ciclo curto, resistente na seca.',
        plantios: [{
            data: '2025-11-10', descricao: 'Semeadura adensada para boa produção de vagem.', fotos: ['beans', 'plant'],
            colheitas: [{
                data: '2026-02-28', quantidade: 12, descricao: 'Arranquio das plantas com vagens secas.', fotos: ['beans', 'harvest'],
                processamentos: [{ tipo: 'limpeza', data: '2026-03-05', taxa: 88, lote: 'FE-05', descricao: 'Batção em saco e ventilação para tirar a palha.', fotos: ['beans', 'seeds'] }],
            }],
        }],
    },
    // ── Ana ────────────────────────────────────────────────────────────────
    {
        sellerEmail: 'ana.seller@example.com', plantaNome: 'Abóbora Moranga',
        plantaDescricao: 'Moranga de mesa, frutos grandes e doces para extração de semente.',
        plantios: [{
            data: '2025-09-20', descricao: 'Covas adubadas com esterco curtido, condução rasteira.', fotos: ['pumpkin', 'garden'],
            colheitas: [{
                data: '2026-02-10', quantidade: 8, descricao: 'Frutos maduros colhidos com cabo seco.', fotos: ['pumpkin', 'harvest'],
                processamentos: [
                    { tipo: 'extracao', data: '2026-02-12', descricao: 'Abertura dos frutos e separação das sementes da polpa.', fotos: ['seeds', 'pumpkin'] },
                    { tipo: 'secagem', data: '2026-02-18', taxa: 94, lote: 'AB-06', descricao: 'Lavagem e secagem em tela por 10 dias.', fotos: ['seeds', 'drying'] },
                ],
            }],
        }],
    },
    {
        sellerEmail: 'ana.seller@example.com', plantaNome: 'Pimenta Dedo-de-Moça',
        plantaDescricao: 'Pimenta dedo-de-moça de cheiro forte, ótima para conserva e semente.',
        plantios: [{
            data: '2025-12-05', descricao: 'Mudas em copo, transplante após 40 dias.', fotos: ['chili', 'seedling'],
            colheitas: [{
                data: '2026-04-01', quantidade: 3, descricao: 'Frutos vermelhos maduros colhidos para semente.', fotos: ['chili', 'pepper'],
                processamentos: [{ tipo: 'fermentacao', data: '2026-04-05', taxa: 80, lote: 'PI-07', descricao: 'Extração, breve fermentação, lavagem e secagem.', fotos: ['seeds', 'chili'] }],
            }],
        }],
    },
];

// ─── Ana's marketplace earnings (Finanças → ganhos por produto) ─────────────
// Each entry builds a small produto de produção → plantio → colheita → secagem
// chain for Ana, mints a crioula-seed listing LINKED to that chain (proveniência
// N:N), then sells it across a couple of paid/delivered orders. The Finanças
// report shows the green earnings bar + one "vendas" drawer per product.
interface AnaEarning {
    planta: string;         // distinct produto de produção nome (idempotency key)
    produto: string;        // listing title
    preco: number;          // price per envelope
    foto: string;           // LoremFlickr keyword
    vendas: { buyer: 'pedro' | 'lia'; qty: number; target: SeedTarget }[];
}
const ANA_EARNINGS: AnaEarning[] = [
    { planta: 'Tomate Cereja (lote vendas)', produto: 'Sementes Crioulas de Tomate Cereja',
      preco: 7.0, foto: 'tomato', vendas: [{ buyer: 'pedro', qty: 4, target: 'entregue' }, { buyer: 'lia', qty: 6, target: 'pago' }] },
    { planta: 'Tomate Italiano (lote vendas)', produto: 'Sementes Crioulas de Tomate Italiano',
      preco: 7.5, foto: 'tomato', vendas: [{ buyer: 'lia', qty: 3, target: 'entregue' }] },
    { planta: 'Moranga (lote vendas)', produto: 'Sementes de Abóbora Moranga',
      preco: 9.0, foto: 'pumpkin', vendas: [{ buyer: 'pedro', qty: 5, target: 'entregue' }, { buyer: 'lia', qty: 2, target: 'conferido' }] },
    { planta: 'Dedo-de-Moça (lote vendas)', produto: 'Sementes de Pimenta Dedo-de-Moça',
      preco: 8.0, foto: 'chili', vendas: [{ buyer: 'pedro', qty: 3, target: 'pago' }] },
    { planta: 'Feijão Carioca (lote vendas)', produto: 'Sementes de Feijão Carioca',
      preco: 6.0, foto: 'beans', vendas: [{ buyer: 'lia', qty: 8, target: 'entregue' }, { buyer: 'pedro', qty: 4, target: 'separado' }] },
    { planta: 'Milho Roxo (lote vendas)', produto: 'Sementes de Milho Crioulo Roxo',
      preco: 5.5, foto: 'corn', vendas: [{ buyer: 'pedro', qty: 10, target: 'entregue' }] },
    { planta: 'Cenoura (lote vendas)', produto: 'Sementes de Cenoura Brasília',
      preco: 5.0, foto: 'carrot', vendas: [{ buyer: 'lia', qty: 7, target: 'pago' }] },
];

/**
 * Seed Ana's earnings: provenance-linked crioula-seed listings sold through
 * paid/delivered orders, spread across several species. Idempotent on the
 * listing title; only seeds sales when it freshly creates the listing (the
 * caller runs this on the fresh-seed path, so re-runs won't duplicate orders).
 */
async function seedAnaEarnings(anaId: string, buyers: { pedro: string; lia: string }): Promise<void> {
    let lock = 3000;
    for (const e of ANA_EARNINGS) {
        const existing = await prisma.produtoTitulo.findFirst({
            where: { titulo: e.produto, produto: { usuario_vendedor_id: anaId } },
            select: { produto_id: true },
        });
        if (existing) { substep(`${e.produto} (já existe)`); continue; }

        substep(`${e.produto} — cadeia + anúncio + ${e.vendas.length} venda[s]…`);
        const planta = await produtoProducaoNovo(anaId, e.planta,
            `Lote crioulo de ${e.planta} mantido pela Ana para produção de sementes.`,
            null, await seedImagens(anaId, [e.foto], lock + 8));
        if (!planta) { substep(`${e.planta} já existe sem anúncio — pulando`); continue; }
        const plantio = await atividade(anaId, planta, 'plantio', {
            data: '2025-10-05', descricao: 'Plantio para produção de sementes.',
            imagem_ids: await seedImagens(anaId, [e.foto, 'seedling'], lock),
        });
        const colheita = await atividade(anaId, planta, 'colheita', {
            data: '2026-01-20', descricao: 'Colheita das matrizes para semente.',
            imagem_ids: await seedImagens(anaId, [e.foto, 'harvest'], lock + 2),
        });
        const proc = await atividade(anaId, planta, 'secagem', {
            data: '2026-01-28', lote: 'VD-' + e.foto.toUpperCase(), descricao: 'Limpeza, secagem e ensaque das sementes.',
            imagem_ids: await seedImagens(anaId, ['seeds', 'drying'], lock + 4),
        });

        const imagemIds = await seedImagens(anaId, [e.foto, 'seeds'], lock + 6);
        lock += 10;
        const produto = await ProdutoVendaService.create(anaId, {
            titulo: e.produto,
            descricao: `Sementes crioulas de ${e.planta.replace(' (lote vendas)', '')}, colhidas e processadas na roça da Ana.`,
            imagem_ids: imagemIds,
            semente_crioula: true,
            compliance_attested: true,
            // Envelope de sementes secas — o caso mais típico de envio postal.
            enviavel_correios: true, peso_gramas: 25, altura_cm: 2, largura_cm: 11, comprimento_cm: 16,
            unidades_tipo: [{ unidade: 'envelope', quantidade_por_unidade: 1, preco: e.preco, quantidade_inicial: 300 }],
        });
        counters.listings++;
        await ProdutoVendaService.update(produto.id, anaId, { atividade_ids: [plantio, colheita, proc] });
        counters.listings_vinculados++;

        for (const s of e.vendas) {
            await seedOrder({
                buyerId: buyers[s.buyer], produtoId: produto.id, quantidade: s.qty,
                target: s.target, sellerId: anaId,
                // Ana atende Cambé/Londrina/Arapongas: o Pedro (Londrina)
                // retira, a Lia (Rolândia) só recebe pelos Correios — que é
                // exatamente o que um envelope de sementes permite.
                freteMetodo: s.buyer === 'lia' ? 'correios' : null,
            });
        }
    }
}

/**
 * Create the standalone provenance chains above (produto de produção +
 * atividades with photos). Idempotent per produto: skips a chain whose produto
 * (nome + creator) already exists.
 */
async function ensureProvenanceChains(byEmail: Record<string, string>): Promise<void> {
    let lock = 2000; // distinct LoremFlickr locks across all galleries
    for (const chain of PROVENANCE_CHAINS) {
        const sellerId = byEmail[chain.sellerEmail];
        if (!sellerId) continue;
        const planta = await produtoProducaoNovo(sellerId, chain.plantaNome, chain.plantaDescricao,
            null, await seedImagens(sellerId, [chain.plantios[0]?.fotos[0] ?? 'plant'], lock + 5));
        if (!planta) { substep(`${chain.plantaNome} (já existe)`); continue; }

        substep(`${chain.plantaNome} — produto + plantios/colheitas/beneficiamento…`);
        for (const pl of chain.plantios) {
            const plantio = await atividade(sellerId, planta, 'plantio', {
                data: pl.data, descricao: pl.descricao,
                imagem_ids: await seedImagens(sellerId, pl.fotos, lock),
            });
            lock += 10;
            substep(`  plantio ${pl.data} (${pl.colheitas.length} colheita[s])`);
            await seedGastos(sellerId, planta, [
                { nome: 'Sementes / mudas', valor: 22, data: pl.data },
                { nome: 'Preparo do solo', valor: 45, data: pl.data, descricao: 'adubação e correção do canteiro' },
            ]);

            for (const co of pl.colheitas) {
                const colheita = await atividade(sellerId, planta, 'colheita', {
                    data: co.data, quantidade: co.quantidade ?? null, descricao: co.descricao,
                    imagem_ids: await seedImagens(sellerId, co.fotos, lock),
                });
                lock += 10;
                await seedGastos(sellerId, planta, [
                    { nome: 'Mão de obra (colheita)', valor: 55, data: co.data },
                ]);

                for (const pr of co.processamentos) {
                    const processamento = await atividade(sellerId, planta, pr.tipo, {
                        data: pr.data, taxa: pr.taxa ?? null, lote: pr.lote ?? null, descricao: pr.descricao,
                        imagem_ids: await seedImagens(sellerId, pr.fotos, lock),
                    });
                    lock += 10;
                    await seedGastos(sellerId, planta, [
                        { nome: 'Embalagem e rotulagem', valor: 19.5, data: pr.data },
                    ]);
                }
            }
        }
    }
}

/**
 * Resolve the listing's default variant id (the first tipo created above).
 * Seeded orders + carts transact on this; subsequent code paths can pick
 * different variants when listings get additional ones.
 */
async function defaultTipoId(produtoId: string): Promise<string> {
    const tipo = await prisma.produtoUnidadeTipo.findFirst({
        where: { produto_id: produtoId, deleted_at: null },
        orderBy: { created_at: 'asc' },
        select: { id: true },
    });
    if (!tipo) throw new Error(`No default variant found for produto ${produtoId}`);
    return tipo.id;
}

type SeedTarget = 'pending' | 'pago' | 'separado' | 'conferido' | 'entregue' | 'entregue_nao_recebi' | 'reembolsado' | 'cancelado';

/**
 * Walks a freshly-created (pending) compra forward to `target`, bumping the
 * matching status counter. Shared by single-item (`seedOrder`) and multi-item
 * batch (`seedBatchOrder`) seeding so the workflow logic lives in one place.
 */
async function advanceOrder(compraId: string, _pixTxid: string | null, opts: {
    buyerId: string; sellerId: string; target: SeedTarget; comprovante?: boolean;
    /** O que o vendedor pagou no balcão ao postar (método correios) — vai em
     *  marcarEntregue e alimenta o card de Frete do Gastos. */
    custoCorreios?: number | null;
}): Promise<string> {
    // Comprovante do Pix (modo manual): anexado ANTES da baixa — o service só
    // aceita com o pedido 'pending'. Num alvo 'pending' ele fica aguardando a
    // conferência do vendedor; nos alvos pagos ele persiste no card depois da
    // confirmação, como um pedido real do piloto.
    if (opts.comprovante) {
        const imagemId = await seedComprovante(opts.buyerId, 9100 + counters.comprovantes);
        await CompraService.anexarComprovante(compraId, opts.buyerId, imagemId);
        counters.comprovantes++;
    }
    if (opts.target === 'pending') { counters.compras_pending++; return compraId; }
    if (opts.target === 'cancelado') {
        await CompraService.cancelar(compraId, opts.buyerId);
        counters.compras_cancelado++; return compraId;
    }

    // Everything else needs to walk forward from 'pago': a confirmação é a
    // BAIXA DO VENDEDOR (confirmarPagamento, com ator na auditoria).
    await CompraService.confirmarPagamento(compraId, opts.sellerId);
    counters.baixas_manuais++;
    if (opts.target === 'pago') { counters.compras_paid++; return compraId; }
    if (opts.target === 'reembolsado') {
        // O reembolso só fecha com o comprovante da transferência de volta
        // (2026-10): o vendedor anexa a prova do Pix devolvido.
        const reembolsoImg = await seedComprovante(opts.sellerId, 9300 + counters.compras_reembolsado);
        await CompraService.refund(compraId, opts.sellerId, reembolsoImg);
        counters.compras_reembolsado++; return compraId;
    }

    await CompraService.marcarSeparado(compraId, opts.sellerId);
    if (opts.target === 'separado') { counters.compras_separado++; return compraId; }

    await CompraService.marcarConferido(compraId, opts.sellerId);
    if (opts.target === 'conferido') { counters.compras_conferido++; return compraId; }

    if (opts.custoCorreios != null) {
        counters.custos_postagem++;
        // Correios: a baixa exige rastreio + valor + recibo da postagem.
        await anexarReciboPostagemSeed(compraId, opts.sellerId);
    }
    // Venda de grupo pelos Correios: quem postou pagou do próprio bolso ('membro') — vira "a repassar" no resumo.
    await CompraService.marcarEntregue(compraId, opts.sellerId, opts.custoCorreios != null ? rastreioSeed() : null, opts.custoCorreios ?? null, opts.custoCorreios != null ? 'membro' : null);
    if (opts.target === 'entregue') { counters.compras_entregue++; return compraId; }

    if (opts.target === 'entregue_nao_recebi') {
        const full = await CompraService.getById(compraId, opts.buyerId);
        await CompraService.reportarNaoEntregue(compraId, full.itens[0].id, opts.buyerId, 'Não chegou no horário combinado.');
        counters.compras_nao_entregue++; return compraId;
    }
    return compraId;
}

/**
 * Endereço atual do comprador — último evento não-DELETE. Todo checkout exige
 * um (é por ele que se confere a área atendida), então os pedidos do seed que
 * não passam um explicitamente caem aqui em vez de quebrar.
 */
async function enderecoAtualDe(userId: string): Promise<string> {
    const ev = await prisma.usuarioEndereco.findFirst({
        where: { usuario_id: userId, modification_type: { not: 'DELETE' } },
        orderBy: { timestamp: 'desc' },
        select: { endereco_id: true },
    });
    if (!ev) throw new Error(`seed: comprador ${userId} sem endereço — o checkout exige um`);
    return ev.endereco_id;
}

/** Wraps create + webhook + workflow so each single-item order seeds in one call. */
async function seedOrder(opts: {
    buyerId: string;
    produtoId: string;
    quantidade: number;
    enderecoId?: string | null;
    target: SeedTarget;
    sellerId: string;  // needed for workflow calls
    /**
     * Método de entrega. Omitido = retirada combinada, que só vale se o
     * vendedor atender o município do comprador — para quem está fora da área
     * (Lia, em Rolândia) o pedido tem de ser 'correios'.
     */
    freteMetodo?: FreteMetodo | null;
    /** Anexa um comprovante Pix do comprador antes da baixa (modo manual). */
    comprovante?: boolean;
}): Promise<string> {
    substep(`pedido [${opts.target}${opts.comprovante ? ' +comprovante' : ''}] x${opts.quantidade}`);
    const tipoId = await defaultTipoId(opts.produtoId);
    const compra = await CompraService.create(opts.buyerId, {
        produto_unidade_tipo_id: tipoId, quantidade: opts.quantidade,
        endereco_id: opts.enderecoId ?? await enderecoAtualDe(opts.buyerId),
        frete_metodo: opts.freteMetodo ?? null,
    });
    return advanceOrder(compra.id, compra.pix?.txid ?? null, {
        buyerId: opts.buyerId, sellerId: opts.sellerId, target: opts.target,
        comprovante: opts.comprovante,
        custoCorreios: custoPostagemDe(compra),
    });
}

/**
 * O que o vendedor "pagou no balcão" ao postar um pedido correios — um pouco
 * abaixo da estimativa cobrada do comprador (92%), como acontece quando a
 * cotação por faixa arredonda para cima. Determinístico: mesmo pedido, mesmo
 * custo em toda re-execução. Alimenta o card de Frete do Gastos.
 */
function custoPostagemDe(compra: any): number | null {
    const frete = compra?.frete;
    if (frete?.metodo !== 'correios' || !frete?.valor) return null;
    return Math.round(Number(frete.valor) * 0.92 * 100) / 100;
}

/**
 * Recibo de postagem "de mentira" para o seed: um SVG data-URI com o
 * carimbo dos Correios (imagem) ou um PDF mínimo (o caminho "baixar PDF" do
 * visor). Vira uma linha de `imagem` do entregador — como o upload real,
 * mas sem bucket: `resolveArquivoPrivado` entende data-URI e serve os bytes.
 */
function reciboPostagemDataUri(kind: 'imagem' | 'pdf', valor: number, rastreio: string): string {
    // imagem.imagem_url é VARCHAR(500): os dois cabem com folga só se forem
    // mínimos — um SVG de 60×40 e um PDF de uma página em branco.
    if (kind === 'pdf') {
        const pdf = '%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 100]>>endobj\ntrailer<</Root 1 0 R>>';
        return `data:application/pdf;base64,${Buffer.from(pdf, 'latin1').toString('base64')}`;
    }
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 40'><rect width='60' height='40' fill='#fdf6e3'/><text x='30' y='16' font-size='8' text-anchor='middle' fill='#0a3d91'>CORREIOS</text><text x='30' y='32' font-size='7' text-anchor='middle'>R$ ${valor.toFixed(2).replace('.', ',')}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * Anexa o recibo da postagem a um pedido Correios ANTES da baixa — a baixa
 * exige o recibo (marcarEntregue recusa postagem sem comprovante), então todo
 * caminho do seed que entrega um pedido Correios passa por aqui. Vira uma
 * linha de `imagem` do entregador (data-URI, sem bucket) presa ao pedido via
 * o mesmo service do upload real. `kind: 'pdf'` cobre o caminho "baixar PDF"
 * do visor. Reenviar substitui — é assim que o seed troca imagem por PDF.
 */
/** Código de rastreio "de mentira" no formato dos Correios (AA + 9 dígitos + BR). */
function rastreioSeed(): string {
    return 'AA' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0') + 'BR';
}

async function anexarReciboPostagemSeed(compraId: string, entregadorId: string, kind: 'imagem' | 'pdf' = 'imagem', rastreio: string | null = null): Promise<void> {
    const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { frete_valor: true, frete_custo_real: true } });
    const valor = Number(c?.frete_custo_real ?? (c?.frete_valor != null ? Number(c.frete_valor) * 0.92 : 0));
    if (rastreio) await prisma.compra.update({ where: { id: compraId }, data: { frete_rastreio: rastreio } });
    const img = await prisma.imagem.create({
        data: {
            imagem_url: reciboPostagemDataUri(kind, Math.round(valor * 100) / 100, rastreio ?? 'AA000000000BR'),
            uploaded_by: entregadorId,
            mime_type: kind === 'pdf' ? 'application/pdf' : 'image/svg+xml',
            approved: true,
        },
    });
    await CompraService.anexarComprovanteFrete(compraId, entregadorId, img.id);
    counters.recibos_postagem++;
}

/**
 * Seeds a multi-item "batch": several listings from the SAME seller bought
 * together in one Compra. `createFromCart` groups cart lines by seller, so a
 * single-seller cart yields exactly one compra carrying many `itens` — which is
 * what populates the multi-line batch cards in "Compras feitas". The order is
 * then walked to `target` like any other.
 */
async function seedBatchOrder(opts: {
    buyerId: string;
    sellerId: string;
    items: Array<{ produtoId: string; quantidade: number }>;
    enderecoId?: string | null;
    target: SeedTarget;
    /** Método do único grupo de venda do lote (omitido = retirada combinada). */
    freteMetodo?: FreteMetodo | null;
    /** Anexa um comprovante Pix do comprador antes da baixa (modo manual). */
    comprovante?: boolean;
}): Promise<string> {
    substep(`lote [${opts.target}${opts.comprovante ? ' +comprovante' : ''}] ${opts.items.length} itens`);
    const cart = await Promise.all(opts.items.map(async (it) => ({
        produto_unidade_tipo_id: await defaultTipoId(it.produtoId),
        quantidade: it.quantidade,
    })));
    const compras = await CompraService.createFromCart(
        opts.buyerId,
        cart,
        opts.enderecoId ?? await enderecoAtualDe(opts.buyerId),
        opts.freteMetodo
            ? [{ usuario_vendedor_id: opts.sellerId, grupo_vendedor_id: null, metodo: opts.freteMetodo }]
            : [],
    );
    // Every item shares one seller, so the per-seller cart split returns exactly
    // one compra. Anything else means a produto here belongs to another seller.
    if (compras.length !== 1) {
        throw new Error(`seedBatchOrder expected 1 compra (single seller) but got ${compras.length} — are all items from sellerId?`);
    }
    counters.compras_multi_item++;
    const compra = compras[0];
    return advanceOrder(compra.id, compra.pix?.txid ?? null, {
        buyerId: opts.buyerId, sellerId: opts.sellerId, target: opts.target,
        comprovante: opts.comprovante,
        custoCorreios: custoPostagemDe(compra),
    });
}

// ─── Reset ────────────────────────────────────────────────────────────────────
// ─── Lens / grupo — Associação com produção, finanças e anúncios coletivos ───
const GRUPO_NOME = 'Associação Feirinha da Esquina';
const GRUPO_SLUG = 'associacao-feirinha-da-esquina';
// A SECOND grupo, so the seed covers someone who belongs to more than one and
// sells under both. José is that person: he already has an approved listing in
// the Associação, and gets another one here. His /u/jose-vendedor profile lists
// both grupos — which is also what exercises the membership-derived affiliation
// list (gated on perfil_publico, so the seed opts his profile public below).
const GRUPO2_NOME = 'Rede de Sementes Crioulas';
const GRUPO2_SLUG = 'rede-de-sementes-crioulas';

async function grantGrupo(grupoId: string, granterId: string, userId: string, funcionalidade: string, acesso: string): Promise<void> {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    if (!f || !a) throw new Error(`funcionalidade/acesso não semeados: ${funcionalidade}/${acesso} — rode criacao_das_tabelas.sql`);
    // Direct insert with accepted_at set: the seed skips the invitation
    // round-trip so the members are active from the first login.
    await prisma.grupoUsuarioFuncionalidadeAcesso.create({
        data: {
            grupo_id: grupoId, usuario_id: userId,
            funcionalidade_id: f.id, acesso_id: a.id,
            granted_by: granterId, accepted_at: new Date(),
        },
    });
    counters.grupo_grants++;
}

/**
 * The whole grupo story in one phase:
 *   • Maria creates the associação; José and Ana join with different grants
 *     (José: produção + anúncios; Ana: aprovação de anúncios + finanças).
 *   • Nossa Produção is collective — plantas added by different members,
 *     plantios/colheitas/processamento by yet other members, all grupo-owned.
 *   • Gastos on those processos land in Nossas Finanças automatically (the
 *     resumo groups by the targets' grupo_id); two manual lançamentos show
 *     the grupo's atividade ledger too.
 *   • Anúncios do grupo: two approved (with produção vinculada + title edit
 *     in the history log, approved by different people) and one pending in
 *     the Aprovar Anúncios queue.
 *   • Pedro and Lia buy the approved ones → Vendas feitas (grupo context)
 *     + ganhos in Nossas Finanças.
 */
async function seedGrupoLens(
    ids: { maria: string; jose: string; ana: string; pedro: string; lia: string },
    enderecos: { pedroEndereco: string; liaEndereco: string },
): Promise<void> {
    const { maria, jose, ana, pedro, lia } = ids;
    const jaExiste = await prisma.grupoNome.findFirst({ where: { nome: GRUPO_NOME }, select: { grupo_id: true } });
    if (jaExiste) { substep('grupo já existe — pulando a fase do grupo'); return; }

    substep('grupo + membros…');
    // `slug` matters: it is the grupo's public handle, and /g/:slug (the public
    // storefront that product cards link to) can only resolve a grupo that has
    // one. Seeding without it left the grupo credit on every card inert.
    // is_vendedor: the seed also inserts an approved seller authorization for
    // the grupo below, and an authorized grupo is a seller — keep the profile
    // flag consistent with that (the "Vendedor" switch on Dados financeiros).
    // D53: dia do repasse é obrigatório para anunciar pelo grupo — semanal, sexta.
    const grupo = await GrupoService.create(maria, { nome: GRUPO_NOME, slug: GRUPO_SLUG, is_vendedor: true, repasse_ciclo: 'semanal', repasse_dia: 5 } as any);
    counters.grupos++;
    // Autorização de venda do GRUPO já aprovada (o dono solicitaria e um
    // admin aprovaria — mesmo atalho do ensureVendedorHabilitado pessoal):
    // sem ela os anúncios grupo-branded abaixo seriam recusados.
    await prisma.grupoVendedorAutorizacao.create({
        data: { grupo_id: grupo.id, requested_by: maria, status: 'aprovada', reviewed_at: new Date() },
    });
    // Endereço do grupo antes dos anúncios grupo-branded: é ele que define a
    // região atendida, e anunciar passou a exigi-lo.
    await ensureEntregaGrupos([GRUPO_SLUG]);
    // Split de pagamento da associação: 15% de cada venda grupo-branded fica
    // com o grupo, 85% vai ao produtor que anunciou. Precisa da chave Pix — o
    // grupo recebe repasse (comissão e, quando há, o frete). Sem isso o
    // checkout dos anúncios do grupo seria recusado.
    await prisma.grupo.update({
        where: { id: grupo.id },
        data: {
            pix_key: GRUPO_SLUG + '@feirinha.local', pix_key_type: 'email',
            // Cadastro fiscal do grupo respondido: anunciar pelo grupo exige.
            perfil_fiscal_em: new Date(),
            entrega_local_valor: 0, envio_correios: true,
            // Retirada no local: o comprador busca na sede da associação.
            retirada_local: true,
        },
    });
    await GrupoService.setComissao(grupo.id, maria, 15);
    await grantGrupo(grupo.id, maria, jose, 'producao', 'gerenciar');
    await grantGrupo(grupo.id, maria, jose, 'produtos', 'gerenciar');
    await grantGrupo(grupo.id, maria, jose, 'financeiro', 'visualizar');
    await grantGrupo(grupo.id, maria, ana, 'producao', 'gerenciar');
    await grantGrupo(grupo.id, maria, ana, 'produtos', 'aprovar');
    await grantGrupo(grupo.id, maria, ana, 'financeiro', 'gerenciar');

    // Nossa Produção — collective: Maria and José add the produtos (do grupo);
    // José plants; Maria and Ana harvest; Ana runs the farinhada. Cross-member
    // steps are authorized by the produto's grupo_id + their `producao` grants.
    substep('Nossa Produção coletiva…');
    const couve = (await produtoProducaoNovo(maria, 'Couve da Horta Comunitária',
        'Canteiro coletivo da associação — colheita partilhada entre os membros.', grupo.id))!;
    const mandioca = (await produtoProducaoNovo(jose, 'Mandioca do Mutirão',
        'Roça de mandioca plantada em mutirão para a farinhada anual.', grupo.id))!;

    await atividade(jose, couve, 'plantio', {
        data: '2026-03-10', descricao: 'Mutirão de plantio da couve no canteiro coletivo.',
    }, grupo.id);
    await atividade(jose, mandioca, 'plantio', {
        data: '2026-01-20', descricao: 'Manivas plantadas no mutirão de janeiro.',
    }, grupo.id);
    const colheitaCouve = await atividade(maria, couve, 'colheita', {
        data: '2026-05-02', descricao: 'Primeira colheita coletiva da couve.',
    }, grupo.id);
    await atividade(ana, mandioca, 'colheita', {
        data: '2026-06-15', descricao: 'Arranca da mandioca para a farinhada.',
    }, grupo.id);
    const farinha = await atividade(ana, mandioca, 'farinha', {
        data: '2026-06-20', descricao: 'Farinhada coletiva no forno da associação.',
    }, grupo.id);

    // Nossas Finanças — gastos on grupo atividades (by different members, on
    // the grupo's ledger)…
    substep('Nossas Finanças (gastos + lançamentos)…');
    await seedGastos(jose, couve, [
        { nome: 'Mudas de couve', valor: 25, data: '2026-03-10' },
        { nome: 'Adubo orgânico (compra coletiva)', valor: 40, data: '2026-03-12' },
    ], grupo.id);
    await seedGastos(maria, couve, [
        { nome: 'Caixas plásticas', valor: 30, data: '2026-05-02' },
    ], grupo.id);
    await seedGastos(ana, mandioca, [
        { nome: 'Lenha para o forno', valor: 22, data: '2026-06-20' },
    ], grupo.id);
    // …and two manual lançamentos on the grupo's own ledger.
    await GastoService.addAtividade(maria, {
        tipo: 'gasto', nome: 'Barraca da feira (aluguel do mês)',
        categoria: 'Feira da Associação', valor: 80, data_atividade: '2026-07-05',
    }, grupo.id);
    await GastoService.addAtividade(ana, {
        tipo: 'ganho', nome: 'Contribuição mensal dos membros',
        categoria: 'Feira da Associação', valor: 120, data_atividade: '2026-07-01',
    }, grupo.id);
    counters.grupo_lancamentos += 2;

    // Anúncios do grupo — full history: quem criou, quem vinculou produção,
    // quem editou o título, quem aprovou.
    substep('anúncios do grupo (2 aprovados + 1 pendente)…');
    // A — José creates it WITH the colheita linked (criado + produção
    //     vinculada by José, same instant); Ana approves (produtos/aprovar).
    const cesta = await ProdutoVendaService.create(jose, {
        titulo: 'Cesta de Couve da Associação',
        descricao: 'Couve do canteiro coletivo, colhida no mutirão de maio.',
        atividade_ids: [colheitaCouve],
        unidades_tipo: [{ unidade: 'maço', quantidade_por_unidade: 1, preco: 6.5, quantidade_inicial: 20 }],
    } as any, grupo.id) as any;
    counters.listings++; counters.listings_vinculados++;
    await ProdutoVendaService.aprovar(ana, grupo.id, cesta.id);
    // B — Maria creates the farinha listing bare, LINKS the processamento in a
    //     second step (its own producao_vinculada event), edits the título
    //     (titulo_alterado), and approves it herself (creator passes the gate).
    const farinhaAnuncio = await ProdutoVendaService.create(maria, {
        titulo: 'Farinha da Associação',
        descricao: 'Farinhada coletiva de junho, torrada no forno a lenha.',
        // Seca e ensacada — sai pelos Correios sem problema.
        enviavel_correios: true, peso_gramas: 1000, altura_cm: 8, largura_cm: 15, comprimento_cm: 22,
        unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 14, quantidade_inicial: 30 }],
    } as any, grupo.id) as any;
    counters.listings++;
    await ProdutoVendaService.update(farinhaAnuncio.id, maria, { atividade_ids: [farinha] } as any);
    counters.listings_vinculados++;
    await ProdutoVendaService.update(farinhaAnuncio.id, maria, { titulo: 'Farinha de Mandioca Artesanal (1kg)' } as any);
    await ProdutoVendaService.aprovar(maria, grupo.id, farinhaAnuncio.id);
    counters.grupo_anuncios_aprovados += 2;
    // C — pending: sits in the Aprovar Anúncios queue until Ana stamps it.
    await ProdutoVendaService.create(jose, {
        titulo: 'Feijão do Mutirão',
        descricao: 'Lote colhido em conjunto — aguardando aprovação da associação.',
        enviavel_correios: true, peso_gramas: 1000, altura_cm: 8, largura_cm: 15, comprimento_cm: 22,
        unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 11, quantidade_inicial: 15 }],
    } as any, grupo.id);
    counters.listings++; counters.grupo_anuncios_pendentes++;

    // Buyers — orders on the APPROVED grupo listings → Vendas feitas (grupo
    // context) + earnings in Nossas Finanças.
    substep('pedidos dos compradores nos anúncios do grupo…');
    await seedOrder({ buyerId: pedro, produtoId: cesta.id, quantidade: 3, enderecoId: enderecos.pedroEndereco, target: 'entregue', sellerId: jose });
    // Lia está em Rolândia, fora da área presencial da associação (Londrina,
    // Cambé, Ibiporã) — o pedido dela só existe pelos Correios. É a regra
    // valendo no seed: retirada/entrega local não alcançam outra cidade.
    await seedOrder({ buyerId: lia, produtoId: farinhaAnuncio.id, quantidade: 2, enderecoId: enderecos.liaEndereco, target: 'pago', sellerId: maria, freteMetodo: 'correios' });
}

/**
 * A SECOND grupo, so the seed covers the multi-grupo case: someone who belongs
 * to more than one and sells under both.
 *
 * José is that person. He is already a member of the Associação with an
 * approved listing there ("Cesta de Couve"); here Ana creates the Rede, grants
 * him produtos/plantas, and he lists again — approved, bought, delivered. So:
 *
 *   • two grupos in the lens switcher (TopMenu avatar → drawer)
 *   • two grupo chips on /u/jose-vendedor
 *   • "Minhas vendas" showing sales made under either grupo
 *
 * Runs after seedGrupoLens and skips itself on a re-run the same way (guard
 * on the grupo's nome).
 */
async function seedSegundoGrupo(
    ids: { maria: string; jose: string; ana: string; pedro: string; lia: string },
    enderecos: { pedroEndereco: string; liaEndereco: string },
): Promise<void> {
    const { jose, ana, pedro } = ids;
    const jaExiste = await prisma.grupoNome.findFirst({ where: { nome: GRUPO2_NOME }, select: { grupo_id: true } });
    if (jaExiste) { substep('segundo grupo já existe — pulando'); return; }

    substep(`${GRUPO2_NOME} — criação + grants…`);
    // Ana founds this one; José joins it while already belonging to the
    // Associação, which is the whole point of this phase.
    const grupo2 = await GrupoService.create(ana, { nome: GRUPO2_NOME, slug: GRUPO2_SLUG, is_vendedor: true, repasse_ciclo: 'mensal', repasse_dia: 10 } as any);
    counters.grupos++;
    // Autorização de venda do grupo (mesmo atalho da associação acima).
    await prisma.grupoVendedorAutorizacao.create({
        data: { grupo_id: grupo2.id, requested_by: ana, status: 'aprovada', reviewed_at: new Date() },
    });
    await ensureEntregaGrupos([GRUPO2_SLUG]); // idem: endereço antes dos anúncios
    // Chave Pix da Rede: no modo manual o checkout de anúncio grupo-branded
    // cobra NA chave do grupo — sem ela o pedido do seed seria recusado.
    await prisma.grupo.update({
        where: { id: grupo2.id },
        data: { pix_key: GRUPO2_SLUG + '@feirinha.local', pix_key_type: 'email', perfil_fiscal_em: new Date() },
    });
    await grantGrupo(grupo2.id, ana, jose, 'producao', 'gerenciar');
    await grantGrupo(grupo2.id, ana, jose, 'produtos', 'gerenciar');
    await grantGrupo(grupo2.id, ana, jose, 'financeiro', 'visualizar');
    counters.membros_multi_grupo++;

    substep('produção da Rede (milho crioulo)…');
    const milho = (await produtoProducaoNovo(jose, 'Milho Crioulo Palha Roxa',
        'Variedade crioula guardada pela Rede — sementes trocadas entre as famílias a cada safra.', grupo2.id))!;
    await atividade(jose, milho, 'plantio', {
        data: '2026-02-05', descricao: 'Plantio da safra na roça do José, sob a guarda da Rede.',
    }, grupo2.id);
    const colheitaMilho = await atividade(jose, milho, 'colheita', {
        data: '2026-07-10', descricao: 'Espigas selecionadas para semente.',
    }, grupo2.id);

    substep('finanças da Rede…');
    await seedGastos(jose, milho, [
        { nome: 'Preparo do solo (trator da Rede)', valor: 60, data: '2026-02-04' },
    ], grupo2.id);
    await GastoService.addAtividade(ana, {
        tipo: 'ganho', nome: 'Troca de sementes na feira crioula',
        categoria: 'Feira de Sementes', valor: 90, data_atividade: '2026-07-18',
    }, grupo2.id);
    counters.grupo_lancamentos++;

    // The listing that makes José a seller in BOTH grupos: he creates it, Ana
    // approves it (she holds the grupo, so the aprovar gate passes).
    substep('anúncio da Rede (José vendendo pelo segundo grupo)…');
    const sementeMilho = await ProdutoVendaService.create(jose, {
        titulo: 'Semente de Milho Crioulo Palha Roxa',
        descricao: 'Sementes selecionadas da safra 2026, guardadas pela Rede. Pacote de 500 g.',
        enviavel_correios: true, peso_gramas: 500, altura_cm: 5, largura_cm: 12, comprimento_cm: 18,
        atividade_ids: [colheitaMilho],
        unidades_tipo: [{ unidade: 'pacote', quantidade_por_unidade: 0.5, preco: 18, quantidade_inicial: 12 }],
    } as any, grupo2.id) as any;
    counters.listings++; counters.listings_vinculados++;
    await ProdutoVendaService.aprovar(ana, grupo2.id, sementeMilho.id);
    counters.grupo_anuncios_aprovados++;

    substep('pedido no anúncio da Rede…');
    await seedOrder({ buyerId: pedro, produtoId: sementeMilho.id, quantidade: 2, enderecoId: enderecos.pedroEndereco, target: 'entregue', sellerId: jose });

    // The affiliation list on a public profile is gated on `perfil_publico`
    // (UserService.getUserByUsernameSlug): membership is otherwise private and
    // that endpoint takes no auth. Opt José in so /u/jose-vendedor actually
    // shows both grupos — the case this phase exists to demonstrate.
    await prisma.usuario.update({ where: { id: jose }, data: { perfil_publico: true } });
    substep('perfil do José marcado como público (para os dois grupos aparecerem)');
}

// ─── Histórico de entregas — entregadores + baixas em datas espalhadas ───────
const DIA_MS = 24 * 60 * 60 * 1000;

const HORA_MS = 60 * 60 * 1000;

/**
 * Uma entrega CONCLUÍDA para o Histórico de entregas: um LOTE de itens do
 * grupo (feira costuma ser mais de um produto) fechado via carrinho — itens
 * de produtores diferentes do mesmo grupo viram UMA compra —, com a baixa do
 * Pix dada por `confirmadorId` (gestora do grupo) e a trilha completa do workflow feita por gente de verdade:
 * `separadorId` separa, `conferenteId` confere (ambos precisam ser seller
 * party: produtor de um item ou produtos/gerenciar; omitidos = baixa direta
 * pago → entregue) e o ENTREGADOR dá a baixa — o ator do evento `entregar` é
 * o "quem entregou" do histórico. No fim, TODOS os eventos são backdatados
 * em bloco para `diasAtras`: criação/pagamento na madrugada, separação e
 * conferência horas antes da entrega, para a trilha contar uma história
 * coerente no filtro de período.
 */
async function seedEntregaHistorica(opts: {
    buyerId: string;
    itens: Array<{ produtoId: string; quantidade: number }>;
    enderecoId: string;
    freteMetodo: FreteMetodo;
    grupoId: string;
    /** Quem confirma o Pix (baixa manual) — gestora do grupo; sem ele, quem
     *  confere ou separa (ambos são parte vendedora). */
    confirmadorId?: string;
    separadorId?: string;
    conferenteId?: string;
    /** Quem dá a baixa — precisa do grant `entrega_<metodo> / entregar`. */
    entregadorId: string;
    diasAtras: number;
}): Promise<string> {
    const cart = await Promise.all(opts.itens.map(async (it) => ({
        produto_unidade_tipo_id: await defaultTipoId(it.produtoId),
        quantidade: it.quantidade,
    })));
    const compras = await CompraService.createFromCart(opts.buyerId, cart, opts.enderecoId, [
        { usuario_vendedor_id: null, grupo_vendedor_id: opts.grupoId, metodo: opts.freteMetodo },
    ]);
    if (compras.length !== 1) {
        throw new Error(`seedEntregaHistorica esperava 1 compra do grupo, recebeu ${compras.length}`);
    }
    const compra = compras[0];
    const confirmador = opts.confirmadorId ?? opts.conferenteId ?? opts.separadorId;
    if (!confirmador) throw new Error('seedEntregaHistorica precisa de confirmadorId (ou conferente/separador) para a baixa do Pix');
    await CompraService.confirmarPagamento(compra.id, confirmador);
    if (opts.separadorId) await CompraService.marcarSeparado(compra.id, opts.separadorId);
    if (opts.conferenteId) await CompraService.marcarConferido(compra.id, opts.conferenteId);
    // Postagem correios com o custo de balcão informado — dados do card de
    // Frete também na lente do grupo.
    const custoHistorico = custoPostagemDe(compra);
    if (custoHistorico != null) {
        counters.custos_postagem++;
        // Correios: a baixa exige rastreio + valor + recibo da postagem.
        await anexarReciboPostagemSeed(compra.id, opts.entregadorId);
    }
    await CompraService.marcarEntregue(compra.id, opts.entregadorId, custoHistorico != null ? rastreioSeed() : null, custoHistorico, custoHistorico != null ? 'membro' : null);
    counters.compras_entregue++;
    counters.entregas_historico++;

    // O recuo no tempo fica PENDENTE e é aplicado em lote por `aplicarRecuos()`
    // no fim da fase: enquanto as vendas ainda estão "em hoje", o grupo não
    // entra em atraso de repasse (D48/D53) e os pedidos seguintes da mesma
    // fase não são recusados com "anúncio suspenso".
    recuosPendentes.push({ compraId: compra.id, diasAtras: opts.diasAtras });
    return compra.id;
}


/** Vendas do histórico ainda por recuar no tempo (ver seedEntregaHistorica). */
const recuosPendentes: Array<{ compraId: string; diasAtras: number }> = [];

/**
 * Aplica os recuos pendentes. Backdate — o seed é o único lugar onde escrever
 * nessas colunas é legítimo. Cada passo recua junto: sem isto a entrega
 * apareceria "há 20 dias" com separação/conferência de hoje.
 */
async function aplicarRecuos(): Promise<void> {
    for (const { compraId, diasAtras } of recuosPendentes.splice(0)) {
        // Backdate — o seed é o único lugar onde escrever nessas colunas é
        // legítimo. Cada passo recua junto: sem isto a entrega apareceria "há 20
        // dias" com separação/conferência de hoje.
        const entregueEm = new Date(Date.now() - diasAtras * DIA_MS);
        await prisma.compraStatusEvento.updateMany({
            where: { compra_id: compraId, acao: 'entregar' },
            data: { criado_em: entregueEm },
        });
        await prisma.compraStatusEvento.updateMany({
            where: { compra_id: compraId, acao: 'separar' },
            data: { criado_em: new Date(entregueEm.getTime() - 5 * HORA_MS) },
        });
        await prisma.compraStatusEvento.updateMany({
            where: { compra_id: compraId, acao: 'conferir' },
            data: { criado_em: new Date(entregueEm.getTime() - 3 * HORA_MS) },
        });
        await prisma.compraStatusEvento.updateMany({
            where: { compra_id: compraId, acao: { notIn: ['separar', 'conferir', 'entregar'] } },
            data: { criado_em: new Date(entregueEm.getTime() - 8 * HORA_MS) },
        });
        // liberacao_prevista foi estampada a partir de "agora" pelo marcarEntregue;
        // desloca pelo mesmo recuo para a janela de repasse contar da entrega real.
        const atual = await prisma.compra.findUnique({
            where: { id: compraId }, select: { liberacao_prevista: true },
        });
        await prisma.compra.update({
            where: { id: compraId },
            data: {
                timestamp: new Date(entregueEm.getTime() - 8 * HORA_MS),
                ...(atual?.liberacao_prevista
                    ? { liberacao_prevista: new Date(atual.liberacao_prevista.getTime() - diasAtras * DIA_MS) }
                    : {}),
            },
        });
    }
}

const QUITACAO_SEED_OBS = 'Pix do repasse de vendas antigas (seed — quitação do atraso).';

/**
 * Depois de recuar vendas para semanas atrás, o grupo passa a dever repasse
 * vencido há mais de ATRASO_DIAS — e a regra D48 suspende os anúncios dele.
 * Paga, pela porta do app, só a parcela vencida (um lote por produtor, com
 * comprovante), para o grupo terminar o seed vendendo e ainda com pendências
 * recentes "a repassar" na tela.
 */
async function quitarRepassesAtrasados(grupoId: string, pagadorId: string): Promise<void> {
    const corte = new Date(Date.now() - (ATRASO_DIAS - 1) * DIA_MS);
    const pendentes = await GrupoRepasseService.pendencias(grupoId, pagadorId);
    let lotes = 0;
    for (const p of pendentes as Array<{ papel: string; produtor_id: string | null; pessoa_id: string | null; compras: Array<{ compra_id: string; vence_em: Date | string }> }>) {
        if (p.papel !== 'produtor') continue;
        const vencidas = p.compras.filter((c) => new Date(c.vence_em) < corte).map((c) => c.compra_id);
        if (vencidas.length === 0) continue;
        const lote: { id: string } = await GrupoRepasseService.pagar(grupoId, pagadorId, {
            produtor_id: p.produtor_id, pessoa_id: p.pessoa_id, compra_ids: vencidas, observacao: QUITACAO_SEED_OBS,
        } as any);
        const img = await prisma.imagem.create({
            data: { imagem_url: placeholderDataUri('receipt', 7500 + counters.repasses_lotes), uploaded_by: pagadorId },
        });
        counters.imagens++;
        await GrupoRepasseService.anexarComprovante(lote.id, pagadorId, img.id);
        counters.repasses_lotes++; lotes++;
    }
    if (lotes) substep(`atraso de repasse quitado: ${lotes} lote(s) de vendas antigas pagos com comprovante`);
}

/** Recua as vendas da fase e quita o atraso que o recuo criou (Associação). */
async function fecharFaseHistorica(pagadorId: string): Promise<void> {
    await aplicarRecuos();
    const g = await prisma.grupoNome.findFirst({ where: { nome: GRUPO_NOME }, select: { grupo_id: true } });
    if (g) await quitarRepassesAtrasados(g.grupo_id, pagadorId);
}

/**
 * Popula o Histórico de entregas da Associação com material de teste para os
 * três recortes da tela: período (datas de hoje até ~40 dias atrás), método
 * (🛵 local / 🏠 retirada / 📦 correios) e entregador (três pessoas com mixes
 * diferentes, mais uma baixa da própria Maria e uma do "sistema").
 *
 *   • Carlos — só entrega na cidade (grant entrega_local / entregar);
 *   • Duda   — retirada + Correios (entregar nos dois);
 *   • Rafa   — cidade com `gerenciar` (vê o histórico ao logar) + retirada;
 *   • Maria  — baixas da própria vendedora (seller party, sem grant);
 *   • uma baixa com ator apagado → aparece como "Sistema".
 *
 * O frete local do grupo sobe de 0 para R$ 8 — é ele que vira o "a repassar"
 * do entregador no resumo; com frete zero a coluna ficaria sempre R$ 0,00.
 * Idempotente: pula se algum entregador já tem evento `entregar`.
 */
async function seedEntregasHistorico(
    ids: { maria: string; jose: string; carlos: string; duda: string; rafa: string; pedro: string; lia: string },
    enderecos: { pedroEndereco: string; liaEndereco: string },
): Promise<void> {
    const { maria, jose, carlos, duda, rafa, pedro, lia } = ids;
    const { pedroEndereco, liaEndereco } = enderecos;

    const grupoNome = await prisma.grupoNome.findFirst({ where: { nome: GRUPO_NOME }, select: { grupo_id: true } });
    if (!grupoNome) { substep('Associação não existe — pulando o histórico de entregas'); return; }
    const grupoId = grupoNome.grupo_id;

    const jaTem = await prisma.compraStatusEvento.count({
        where: { acao: 'entregar', ator_id: { in: [carlos, duda, rafa] } },
    });
    if (jaTem > 0) { substep('histórico de entregas já semeado — pulando'); return; }

    // Grants de entrega — exigem as funcionalidades entrega_* e o acesso
    // `entregar` no banco (banco_de_dados/migracao_entrega_permissoes.sql).
    // Num banco sem a migração, avisa e pula em vez de derrubar o seed todo.
    const [temFuncs, temEntregar] = await Promise.all([
        prisma.funcionalidade.count({ where: { funcionalidade: { in: ['entrega_local', 'entrega_correios', 'entrega_retirada'] } } }),
        prisma.acesso.count({ where: { acesso: 'entregar' } }),
    ]);
    if (temFuncs < 3 || temEntregar < 1) {
        substep('⚠ funcionalidades/acesso de entrega ausentes — rode migracao_entrega_permissoes.sql e re-execute; pulando');
        return;
    }
    // Grants atrás de guarda própria: uma run interrompida entre os grants e
    // as entregas não pode duplicá-los na re-execução (o jaTem acima só vê
    // eventos de entrega, que ainda não existiriam).
    const jaGrants = await prisma.grupoUsuarioFuncionalidadeAcesso.count({
        where: { grupo_id: grupoId, usuario_id: carlos, funcionalidade: { funcionalidade: 'entrega_local' } },
    });
    if (jaGrants > 0) {
        substep('grants de entrega (já existiam)');
    } else {
        substep('grants de entrega (Carlos 🛵, Duda 🏠📦, Rafa 🛵🏠)…');
        await grantGrupo(grupoId, maria, carlos, 'entrega_local',    'entregar');
        await grantGrupo(grupoId, maria, duda,   'entrega_retirada', 'entregar');
        await grantGrupo(grupoId, maria, duda,   'entrega_correios', 'entregar');
        await grantGrupo(grupoId, maria, rafa,   'entrega_local',    'gerenciar');
        await grantGrupo(grupoId, maria, rafa,   'entrega_retirada', 'entregar');
    }

    // Chave Pix dos entregadores: eles não são vendedores, então não passam
    // pelo `ensureVendedorHabilitado` que dá chave aos produtores — e sem
    // chave o grupo não consegue gerar o Pix do repasse de entrega.
    for (const [id, slug] of [[carlos, 'carlos-entregador'], [duda, 'duda-entregadora'], [rafa, 'rafa-entregador']] as const) {
        await prisma.usuario.updateMany({
            where: { id, pix_key: null },
            data: { pix_key: `${slug}@feirinha.local`, pix_key_type: 'email' },
        });
    }

    // Frete local do grupo: R$ 8 por entrega na cidade (era 0). É o valor que
    // o resumo soma como "a repassar" ao entregador — só o método local paga.
    await prisma.grupo.updateMany({
        where: { id: grupoId, entrega_local_valor: 0 },
        data: { entrega_local_valor: 8 },
    });

    // Anúncios do grupo: a cesta (perecível → presencial) e a farinha
    // (enviável → também Correios). Lia, em Rolândia, está fora da área
    // presencial da Associação, então as compras dela são só Correios.
    const buscarAnuncio = async (titulo: string): Promise<string | null> => {
        const t = await prisma.produtoTitulo.findFirst({
            where: { titulo, produto: { grupo_vendedor_id: grupoId } },
            orderBy: { created_at: 'desc' },
            select: { produto_id: true },
        });
        return t?.produto_id ?? null;
    };
    const cesta = await buscarAnuncio('Cesta de Couve da Associação');
    const farinha = await buscarAnuncio('Farinha de Mandioca Artesanal (1kg)');
    if (!cesta || !farinha) { substep('anúncios do grupo não encontrados — pulando'); return; }

    // A matriz: 12 entregas espalhadas de hoje até ~40 dias atrás, cobrindo
    // os três métodos e todos os entregadores. Compras de feira de verdade:
    // quase todas com MAIS DE UM item (cesta do José + farinha da Maria — o
    // carrinho fecha itens de produtores diferentes do mesmo grupo numa
    // compra só); as da Lia são só farinha porque Correios exige item
    // enviável e a cesta é perecível. A trilha completa em quase todas, com
    // separador ≠ conferente ≠ entregador para o histórico mostrar cada
    // passo com sua pessoa; a do "sistema" fica sem separar/conferir (baixa
    // direta pago → entregue, o fluxo da aba Entregas).
    substep('12 entregas concluídas (hoje → 40 dias atrás)…');
    const base = { enderecoId: pedroEndereco, buyerId: pedro, grupoId, confirmadorId: maria };
    const cestaFarinha = [{ produtoId: cesta, quantidade: 1 }, { produtoId: farinha, quantidade: 1 }];
    // Carlos — 🛵 entrega na cidade, semana corrente.
    await seedEntregaHistorica({ ...base, itens: cestaFarinha, freteMetodo: 'local', separadorId: jose, conferenteId: maria, entregadorId: carlos, diasAtras: 0 });
    await seedEntregaHistorica({ ...base, itens: [{ produtoId: cesta, quantidade: 2 }], freteMetodo: 'local', separadorId: jose, conferenteId: jose, entregadorId: carlos, diasAtras: 2 });
    await seedEntregaHistorica({ ...base, itens: [{ produtoId: cesta, quantidade: 1 }, { produtoId: farinha, quantidade: 2 }], freteMetodo: 'local', separadorId: maria, conferenteId: jose, entregadorId: carlos, diasAtras: 6 });
    // Rafa — 🛵 cidade + 🏠 retirada, misturando dentro e fora dos presets.
    await seedEntregaHistorica({ ...base, itens: cestaFarinha, freteMetodo: 'local',    separadorId: jose,  conferenteId: maria, entregadorId: rafa, diasAtras: 1 });
    await seedEntregaHistorica({ ...base, itens: [{ produtoId: cesta, quantidade: 1 }], freteMetodo: 'local',    separadorId: jose,  conferenteId: jose,  entregadorId: rafa, diasAtras: 12 });
    await seedEntregaHistorica({ ...base, itens: cestaFarinha, freteMetodo: 'retirada', separadorId: maria, conferenteId: maria, entregadorId: rafa, diasAtras: 20 });
    // Duda — 🏠 retiradas na sede + 📦 postagens para a Lia.
    await seedEntregaHistorica({ ...base, itens: cestaFarinha, freteMetodo: 'retirada', separadorId: jose,  conferenteId: maria, entregadorId: duda, diasAtras: 3 });
    await seedEntregaHistorica({ ...base, itens: cestaFarinha, freteMetodo: 'retirada', separadorId: maria, conferenteId: jose,  entregadorId: duda, diasAtras: 8 });
    await seedEntregaHistorica({ buyerId: lia, enderecoId: liaEndereco, grupoId, confirmadorId: maria, itens: [{ produtoId: farinha, quantidade: 1 }], freteMetodo: 'correios', separadorId: maria, conferenteId: maria, entregadorId: duda, diasAtras: 5 });
    await seedEntregaHistorica({ buyerId: lia, enderecoId: liaEndereco, grupoId, confirmadorId: maria, itens: [{ produtoId: farinha, quantidade: 2 }], freteMetodo: 'correios', separadorId: maria, conferenteId: maria, entregadorId: duda, diasAtras: 15 });
    // Maria — a própria vendedora dando baixa (seller party, sem grant)…
    await seedEntregaHistorica({ buyerId: lia, enderecoId: liaEndereco, grupoId, confirmadorId: maria, itens: [{ produtoId: farinha, quantidade: 1 }], freteMetodo: 'correios', separadorId: maria, conferenteId: maria, entregadorId: maria, diasAtras: 40 });
    // …e uma baixa "do sistema": ator apagado depois, como num webhook.
    const sistemaId = await seedEntregaHistorica({ ...base, itens: [{ produtoId: farinha, quantidade: 1 }, { produtoId: cesta, quantidade: 1 }], freteMetodo: 'local', entregadorId: maria, diasAtras: 35 });
    await prisma.compraStatusEvento.updateMany({
        where: { compra_id: sistemaId, acao: 'entregar' },
        data: { ator_id: null },
    });
}

/**
 * Material para testar o RECIBO DA POSTAGEM nos Correios, na Associação:
 *
 *   • FILA (Nossas entregas / workflow de Vendas): 4 pedidos por Correios
 *     ainda por postar — Lia (Rolândia, fora da área) e Pedro (na cidade, mas
 *     escolheu Correios) — um em cada etapa: pago, pago, separado, conferido.
 *     É onde a Duda (entrega_correios / entregar) ou a Maria dá a baixa,
 *     informa quanto pagou no balcão e anexa o recibo.
 *   • HISTÓRICO: 3 postagens já feitas pela Duda com o valor pago no balcão
 *     e recibo anexado (duas imagens, um PDF: os dois caminhos do visor). A
 *     baixa Correios EXIGE o recibo, então toda postagem do seed tem um; o
 *     botão "Anexar comprovante" do Histórico só aparece em pedidos legados.
 *
 * Idempotente: pula se algum pedido do grupo já tem recibo de postagem.
 */
async function seedPostagensCorreios(
    ids: { maria: string; duda: string; pedro: string; lia: string },
    enderecos: { pedroEndereco: string; liaEndereco: string },
): Promise<void> {
    const { maria, duda, pedro, lia } = ids;
    const { pedroEndereco, liaEndereco } = enderecos;

    const grupoNome = await prisma.grupoNome.findFirst({ where: { nome: GRUPO_NOME }, select: { grupo_id: true } });
    if (!grupoNome) { substep('Associação não existe — pulando as postagens'); return; }
    const grupoId = grupoNome.grupo_id;

    // Guarda da fase: o recibo em PDF só nasce aqui (o histórico de entregas
    // anexa recibos em imagem). Antes a guarda contava qualquer recibo Correios
    // do grupo — e a fase anterior já cria vários, então esta pulava sempre.
    const jaTem = await prisma.imagem.count({
        where: { imagem_url: { startsWith: 'data:application/pdf' }, uploader: { email: { in: USERS.map((u) => u.email) } } },
    });
    if (jaTem > 0) { substep('postagens Correios já semeadas — pulando'); return; }

    const farinha = await anuncioDoGrupo(grupoId, 'Farinha de Mandioca Artesanal (1kg)');
    if (!farinha) { substep('anúncio enviável do grupo não encontrado — pulando as postagens'); return; }
    const tipoFarinha = await defaultTipoId(farinha);

    // Estoque: as fases anteriores já venderam quase toda a farinha (30 un.);
    // repõe o que faltar para as 11 unidades desta fase — o mesmo "mintar
    // unidades disponíveis" da reposição de estoque no app.
    const PRECISA = 12;
    const disponiveis = await prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: tipoFarinha, status: 'disponivel' } });
    if (disponiveis < PRECISA) {
        substep(`repondo estoque da farinha (+${PRECISA - disponiveis} un.)…`);
        await prisma.produtoUnidade.createMany({
            data: Array.from({ length: PRECISA - disponiveis }, () => ({
                produto_unidade_tipo_id: tipoFarinha, status: 'disponivel', created_by: maria,
            })),
        });
    }

    // Quem posta: a Duda, se tem o grant (fase de entregas rodou); senão a
    // própria Maria (seller party). Sem isso o anexo cai no 403 do service.
    const dudaPosta = (await prisma.grupoUsuarioFuncionalidadeAcesso.count({
        where: { grupo_id: grupoId, usuario_id: duda, funcionalidade: { funcionalidade: 'entrega_correios' } },
    })) > 0;
    const entregador = dudaPosta ? duda : maria;

    // ── Fila: por postar, um em cada etapa ──────────────────────────────────
    // Guarda própria: uma run interrompida entre a fila e o histórico não pode
    // duplicar a fila na re-execução (a guarda da fase só vê recibos).
    const filaJa = await prisma.compra.count({
        where: { grupo_vendedor_id: grupoId, frete_metodo: 'correios', status: { in: ['pago', 'separado', 'conferido'] } },
    });
    if (filaJa >= 4) {
        substep(`fila de Correios por postar (já tem ${filaJa})`);
    } else {
    substep('4 pedidos por Correios ainda por postar (pago ×2, separado, conferido)…');
    const porPostar = async (buyerId: string, enderecoId: string, quantidade: number, ate: 'pago' | 'separado' | 'conferido') => {
        const compras = await CompraService.createFromCart(buyerId, [{ produto_unidade_tipo_id: tipoFarinha, quantidade }], enderecoId, [
            { usuario_vendedor_id: null, grupo_vendedor_id: grupoId, metodo: 'correios' },
        ]);
        const compra = compras[0];
        await CompraService.confirmarPagamento(compra.id, maria);
        if (ate === 'separado' || ate === 'conferido') await CompraService.marcarSeparado(compra.id, maria);
        if (ate === 'conferido') await CompraService.marcarConferido(compra.id, maria);
        counters.postagens_por_postar++;
        return compra.id;
    };
    await porPostar(lia,   liaEndereco,   1, 'pago');
    await porPostar(pedro, pedroEndereco, 2, 'pago');
    await porPostar(lia,   liaEndereco,   3, 'separado');
    await porPostar(pedro, pedroEndereco, 1, 'conferido');
    }

    // ── Histórico: já postadas, com recibo (imagem e PDF) ────────────────────
    // O recibo entra pela própria seedEntregaHistorica (a baixa exige); aqui
    // só o rastreio e, na segunda, a troca por PDF — o outro caminho do visor.
    substep('3 postagens concluídas com recibo (2 imagens, 1 PDF)…');
    const p1 = await seedEntregaHistorica({ grupoId, buyerId: lia,   enderecoId: liaEndereco,   itens: [{ produtoId: farinha, quantidade: 2 }], freteMetodo: 'correios', separadorId: maria, conferenteId: maria, entregadorId: entregador, diasAtras: 1 });
    await prisma.compra.update({ where: { id: p1 }, data: { frete_rastreio: 'AA123456789BR' } });
    const p2 = await seedEntregaHistorica({ grupoId, buyerId: pedro, enderecoId: pedroEndereco, itens: [{ produtoId: farinha, quantidade: 1 }], freteMetodo: 'correios', separadorId: maria, conferenteId: maria, entregadorId: entregador, diasAtras: 4 });
    await anexarReciboPostagemSeed(p2, entregador, 'pdf', 'AA987654321BR');
    await seedEntregaHistorica({ grupoId, buyerId: lia, enderecoId: liaEndereco, itens: [{ produtoId: farinha, quantidade: 1 }], freteMetodo: 'correios', separadorId: maria, conferenteId: maria, entregadorId: entregador, diasAtras: 9 });
}

/** O anúncio do grupo com este título (o mais recente, se houver homônimos). */
async function anuncioDoGrupo(grupoId: string, titulo: string): Promise<string | null> {
    const t = await prisma.produtoTitulo.findFirst({
        where: { titulo, produto: { grupo_vendedor_id: grupoId } },
        orderBy: { created_at: 'desc' },
        select: { produto_id: true },
    });
    return t?.produto_id ?? null;
}

// Observação que marca os lotes deste seed — é ela que dá a idempotência da
// fase, então re-execuções não mexem em lotes criados à mão pelo app.
const REPASSE_SEED_OBS = 'Pix do repasse feito pelo app do banco (seed).';

/**
 * Repasses grupo → produtor (Pix manual). Enche as DUAS pontas da tela:
 *
 *   • PENDÊNCIAS ("repasses a fazer", lente de grupo): vendas do grupo
 *     entregues, pagas e com a janela do CDC já vencida que ainda não têm
 *     linha de `repasse`. É o que o admin financeiro vê para pagar.
 *   • LOTES AGUARDANDO CONFIRMAÇÃO ("Meus repasses", lente pessoal): já pagos,
 *     com comprovante anexado e sem confirmação — é onde o produtor confere o
 *     comprovante e confirma o recebimento (ou marca como inválido).
 *
 * As vendas nascem entregues no PASSADO porque `seedEntregaHistorica` recua os
 * eventos e a `liberacao_prevista` junto: entregue hoje ficaria dentro da
 * janela de arrependimento e não viraria pendência nenhuma.
 *
 * Na Associação quem produz é o José (cesta, feijão) e a Maria (farinha), então
 * é com esses dois logins que "Meus repasses" tem conteúdo.
 */
async function seedRepassesGrupo(
    ids: { maria: string; carlos: string; duda: string; pedro: string; lia: string },
    enderecos: { pedroEndereco: string; liaEndereco: string },
): Promise<void> {
    const { maria, carlos, duda, pedro, lia } = ids;
    const { pedroEndereco, liaEndereco } = enderecos;

    const grupoNome = await prisma.grupoNome.findFirst({ where: { nome: GRUPO_NOME }, select: { grupo_id: true } });
    if (!grupoNome) { substep('Associação não existe — pulando os repasses'); return; }
    const grupoId = grupoNome.grupo_id;

    const jaTem = await prisma.grupoRepasseLote.count({ where: { observacao: REPASSE_SEED_OBS } });
    if (jaTem > 0) { substep('repasses do grupo já semeados — pulando'); return; }

    // (o "Feijão do Mutirão" fica de fora: está pendente de aprovação e, desde
    // 2026-10, anúncio pendente não vende — é o que a fila de aprovação testa)
    const [cesta, farinha] = await Promise.all([
        anuncioDoGrupo(grupoId, 'Cesta de Couve da Associação'),
        anuncioDoGrupo(grupoId, 'Farinha de Mandioca Artesanal (1kg)'),
    ]);
    if (!cesta || !farinha) { substep('anúncios do grupo não encontrados — pulando os repasses'); return; }

    // Estoque: o histórico de entregas e as postagens já consumiram boa parte
    // das 20 cestas e 30 farinhas; repõe o que faltar para as vendas desta
    // fase (mesmo "mintar unidades" da reposição de estoque no app).
    for (const [produtoId, precisa, rotulo] of [[cesta, 8, 'cesta'], [farinha, 10, 'farinha']] as Array<[string, number, string]>) {
        const tipoId = await defaultTipoId(produtoId);
        const disponiveis = await prisma.produtoUnidade.count({ where: { produto_unidade_tipo_id: tipoId, status: 'disponivel' } });
        if (disponiveis < precisa) {
            substep(`repondo estoque da ${rotulo} (+${precisa - disponiveis} un.)…`);
            await prisma.produtoUnidade.createMany({
                data: Array.from({ length: precisa - disponiveis }, () => ({ produto_unidade_tipo_id: tipoId, status: 'disponivel', created_by: maria })),
            });
        }
    }

    // Seis vendas do grupo já liberadas. Quase todas misturam produtores (a
    // cesta/feijão do José com a farinha da Maria), que é como a feira fecha
    // de verdade: um carrinho, uma compra, dois quinhões a repassar.
    const base = { grupoId, buyerId: pedro, enderecoId: pedroEndereco };
    substep('vendas do grupo já liberadas (viram pendências de repasse)…');
    await seedEntregaHistorica({ ...base, itens: [{ produtoId: cesta, quantidade: 2 }, { produtoId: farinha, quantidade: 1 }], freteMetodo: 'local', separadorId: maria, conferenteId: maria, entregadorId: carlos, diasAtras: 26 });
    await seedEntregaHistorica({ ...base, itens: [{ produtoId: cesta, quantidade: 3 }], freteMetodo: 'local', separadorId: maria, conferenteId: maria, entregadorId: carlos, diasAtras: 21 });
    await seedEntregaHistorica({ ...base, itens: [{ produtoId: farinha, quantidade: 2 }], freteMetodo: 'local', separadorId: maria, conferenteId: maria, entregadorId: carlos, diasAtras: 16 });
    await seedEntregaHistorica({ ...base, itens: [{ produtoId: cesta, quantidade: 1 }, { produtoId: farinha, quantidade: 1 }], freteMetodo: 'local', separadorId: maria, conferenteId: maria, entregadorId: carlos, diasAtras: 11 });
    // Lia mora fora da área presencial — as dela vão de Correios.
    await seedEntregaHistorica({ grupoId, buyerId: lia, enderecoId: liaEndereco, itens: [{ produtoId: farinha, quantidade: 1 }], freteMetodo: 'correios', separadorId: maria, conferenteId: maria, entregadorId: duda, diasAtras: 31 });
    await seedEntregaHistorica({ grupoId, buyerId: lia, enderecoId: liaEndereco, itens: [{ produtoId: farinha, quantidade: 3 }], freteMetodo: 'correios', separadorId: maria, conferenteId: maria, entregadorId: duda, diasAtras: 19 });

    // Agora paga PARTE delas, pela mesma porta do app (o serviço valida janela,
    // status e quinhão), deixando o resto na fila. Um lote por produtor, com
    // comprovante anexado e SEM confirmação: é esse o estado que "Meus
    // repasses" mostra com o botão de confirmar e o de recusar.
    await aplicarRecuos();
    const pendentes = await GrupoRepasseService.pendencias(grupoId, maria);
    counters.repasses_pendencias = pendentes.length;
    for (const p of pendentes as Array<{ papel: string; produtor_id: string | null; pessoa_id: string | null; compras: Array<{ compra_id: string }> }>) {
        // Desde D53 a lista traz também o que o grupo deve a quem ENTREGOU
        // (frete/postagem) — fica como pendência; aqui só o quinhão de produtor.
        if (p.papel !== 'produtor') continue;
        // Só as duas mais antigas de cada produtor viram lote — o restante
        // continua como "a repassar" na tela do grupo.
        const paraPagar = p.compras.slice(-2).map((c) => c.compra_id);
        if (paraPagar.length === 0) continue;
        const lote: { id: string } = await GrupoRepasseService.pagar(grupoId, maria, {
            produtor_id: p.produtor_id,
            pessoa_id: p.pessoa_id,
            compra_ids: paraPagar,
            observacao: REPASSE_SEED_OBS,
        } as any);
        // Comprovante como data-URI (mesma tática das fotos): o front abre
        // data: direto, sem passar pelo proxy autenticado de imagem.
        const img = await prisma.imagem.create({
            data: { imagem_url: placeholderDataUri('receipt', 7000 + counters.repasses_lotes), uploaded_by: maria },
        });
        counters.imagens++;
        await GrupoRepasseService.anexarComprovante(lote.id, maria, img.id);
        counters.repasses_lotes++;
        substep(`lote pago + comprovante (${paraPagar.length} venda[s]) aguardando confirmação do produtor`);
    }
}

// ─── Preservação de fotos reais no --reset ───────────────────────────────────
// O seed cria fotos apontando para LoremFlickr (URLs descartáveis). Qualquer
// OUTRA imagem dos usuários semeados foi enviada de verdade pelo app (upload
// no R2/Spaces) — normalmente fotos que você curou à mão nos anúncios, plantas
// e perfis. O `--reset` apaga os usuários, e o CASCADE em `imagem.uploaded_by`
// levaria essas fotos junto.
//
// O arquivo no R2 sobrevive (aqui é um DELETE de linha, sem chamada de
// storage), então basta guardar a URL + a que entidade estava vinculada e
// recriar o vínculo depois que o seed reconstruir tudo. A re-vinculação usa
// chaves estáveis (título do anúncio, e-mail, nome do grupo/produto de
// produção, data + descrição da atividade) — as mesmas que o seed regenera.
type VinculoImagem = 'produto' | 'avatar' | 'grupo' | 'produto_producao' | 'atividade';
interface FotoPreservada {
    url: string;
    video_url: string | null;
    vinculo: VinculoImagem;
    /** Chave estável da entidade dona (ver comentário acima). */
    chave: string;
    principal: boolean;
    /** E-mail de quem enviou — o dono é recriado com o mesmo e-mail. */
    email: string;
}

const PLACEHOLDER_HOST = 'loremflickr';

/**
 * Placeholder de foto LOCAL — um SVG inline (data-URI) com a cor tirada do
 * keyword e o keyword como rótulo. Zero rede: as fotos de dev eram
 * LoremFlickr, mas dezenas de requests externos lentos/pendurados congelavam
 * o renderer em dev (transições de máscara presas engolindo cliques, telas
 * que não respondem). Percent-encodado POR INTEIRO: o Chrome tolera '<' e
 * espaços crus num data-URI, mas o Firefox não renderiza — e o encodado cabe
 * no VARCHAR(500) de imagem_url.
 *
 * A "foto" é um EMOJI grande do keyword (🍅, 🥕, 🧀…) num fundo colorido —
 * lê como imagem no card, não como uma etiqueta de texto. Fonte de emoji é
 * do sistema (Android/desktop têm), nada é baixado.
 */
const PLACEHOLDER_CORES = ['2d6a4f', '40916c', '588157', '6b705c', '7f5539', '9c6644', 'bc6c25', '606c38'];
const PLACEHOLDER_EMOJI: Record<string, string> = {
    tomato: '🍅', tomatoes: '🍅', organic: '🥗', lettuce: '🥬', salad: '🥗',
    carrot: '🥕', carrots: '🥕', basil: '🌿', herbs: '🌿', honey: '🍯',
    honeycomb: '🐝', coffee: '☕', beans: '🫘', roasted: '☕', eggs: '🥚',
    farm: '🚜', cheese: '🧀', dairy: '🥛', banana: '🍌', bananas: '🍌',
    cassava: '🍠', manioc: '🍠', guava: '🍈', fruit: '🍇', pepper: '🌶️',
    chili: '🌶️', corn: '🌽', pumpkin: '🎃', seeds: '🌰', gardening: '🧑‍🌾',
    seedling: '🌱', plant: '🪴', sprout: '🌱', drying: '🌾', harvest: '🌾',
    garden: '🏡', field: '🌾', storage: '🧺', vegetable: '🥦', receipt: '🧾',
};
/**
 * Foto de enfeite de um ANÚNCIO. Com --fotos-no-acervo é um JPEG enviado ao
 * bucket público (formas coloridas, sem texto: a imagem do contêiner não tem
 * fonte de emoji); sem a opção, a imagem embutida de sempre.
 */
const fotosEnviadas = new Map<string, string>();
async function fotoDeAnuncio(kw: string, lock: number): Promise<string> {
    if (!FOTOS_NO_ACERVO || !SpacesService.isConfigured()) return placeholderDataUri(kw, lock);
    const nome = `${kw.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${lock}.jpg`;
    const ja = fotosEnviadas.get(nome);
    if (ja) return ja;
    try {
        const n = kw.length * 31 + lock;
        const fundo = PLACEHOLDER_CORES[n % PLACEHOLDER_CORES.length];
        const forma = PLACEHOLDER_CORES[(n + 3) % PLACEHOLDER_CORES.length];
        const cx = 180 + (n * 37) % 240, cy = 150 + (n * 53) % 100, r = 90 + (n * 17) % 60;
        const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='600' height='400'>`
            + `<rect width='600' height='400' fill='#${fundo}'/>`
            + `<circle cx='${cx}' cy='${cy}' r='${r}' fill='#${forma}' stroke='#ffffff' stroke-opacity='0.55' stroke-width='10'/>`
            + `<circle cx='${600 - cx}' cy='${400 - cy}' r='${Math.round(r / 2)}' fill='#ffffff' fill-opacity='0.35'/>`
            + `</svg>`;
        const buffer = await sharp(Buffer.from(svg)).jpeg({ quality: 82 }).toBuffer();
        const info = await SpacesService.uploadFile({ buffer, filename: nome, mimetype: 'image/jpeg', folder: PASTA_FOTOS_SEED });
        const url = info.cdnUrl ?? info.url;
        fotosEnviadas.set(nome, url);
        counters.fotos_no_acervo++;
        return url;
    } catch (e) {
        console.warn(`[seed-marketplace] foto ${nome} não foi para o acervo (${(e as Error)?.message}); usando a imagem embutida`);
        return placeholderDataUri(kw, lock);
    }
}

function placeholderDataUri(kw: string, lock: number): string {
    const cor = PLACEHOLDER_CORES[(kw.length * 31 + lock) % PLACEHOLDER_CORES.length];
    const emoji = PLACEHOLDER_EMOJI[kw] ?? '🧺';
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 40'><rect width='60' height='40' fill='#${cor}'/><text x='30' y='27' font-size='18' text-anchor='middle'>${emoji}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Fotos reais (não-placeholder) dos usuários semeados + onde estavam presas. */
async function snapshotFotosReais(userIds: string[]): Promise<FotoPreservada[]> {
    const reais = await prisma.imagem.findMany({
        where: {
            uploaded_by: { in: userIds },
            deleted: false,
            // Placeholder = LoremFlickr (seeds antigos) ou SVG data-URI (atual).
            NOT: { OR: [{ imagem_url: { contains: PLACEHOLDER_HOST } }, { imagem_url: { startsWith: 'data:' } }, { imagem_url: { startsWith: 'comprovantes/seed/' } }, { imagem_url: { contains: `/${PASTA_FOTOS_SEED}/` } }] },
        },
        select: { id: true, imagem_url: true, video_url: true, uploader: { select: { email: true } } },
    });
    if (reais.length === 0) return [];
    const byId = new Map(reais.map((i) => [i.id, i]));
    const ids = [...byId.keys()];
    const out: FotoPreservada[] = [];
    const push = (imagemId: string, vinculo: VinculoImagem, chave: string | null | undefined, principal: boolean) => {
        const img = byId.get(imagemId);
        if (!img || !chave) return;
        out.push({ url: img.imagem_url, video_url: img.video_url, vinculo, chave, principal, email: img.uploader.email });
    };

    // produto → título atual do anúncio
    for (const l of await prisma.produtoImagem.findMany({
        where: { imagem_id: { in: ids }, deleted: false },
        select: {
            imagem_id: true, principal: true,
            produto: { select: { titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } } } },
        },
    })) push(l.imagem_id, 'produto', l.produto?.titulos[0]?.titulo, l.principal);

    // avatar → e-mail do dono
    for (const l of await prisma.usuarioImagem.findMany({
        where: { imagem_id: { in: ids } },
        select: { imagem_id: true, usuario: { select: { email: true } } },
    })) push(l.imagem_id, 'avatar', l.usuario?.email, true);

    // logo do grupo → nome atual do grupo
    for (const l of await prisma.grupoImagem.findMany({
        where: { imagem_id: { in: ids }, deleted: false },
        select: {
            imagem_id: true,
            grupo: { select: { grupo_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
        },
    })) push(l.imagem_id, 'grupo', l.grupo?.grupo_nomes[0]?.nome, true);

    // produto de produção → nome atual
    for (const l of await prisma.produtoArtesanalImagem.findMany({
        where: { imagem_id: { in: ids }, deleted: false },
        select: {
            imagem_id: true, principal: true,
            produto_artesanal: { select: { produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } } },
        },
    })) push(l.imagem_id, 'produto_producao', l.produto_artesanal?.produto_nomes[0]?.nome, l.principal);

    // atividade → data + descrição (estáveis em PROVENANCE_CHAINS)
    for (const l of await prisma.atividadeImagem.findMany({
        where: { imagem_id: { in: ids }, deleted: false },
        select: { imagem_id: true, principal: true, atividade: { select: { data: true, descricao: true } } },
    })) push(l.imagem_id, 'atividade', chaveData(l.atividade?.data, l.atividade?.descricao), l.principal);

    // Fotos reais sem vínculo nenhum (upload solto) também são preservadas,
    // para não perder o arquivo — ficam sem re-vinculação.
    const vinculadas = new Set(out.map((f) => f.url));
    for (const img of reais) {
        if (!vinculadas.has(img.imagem_url)) {
            out.push({
                url: img.imagem_url, video_url: img.video_url, vinculo: 'produto',
                chave: '', principal: false, email: img.uploader.email,
            });
        }
    }
    return out;
}

function chaveData(data: Date | null | undefined, descricao: string | null | undefined): string | null {
    if (!data && !descricao) return null;
    return `${data ? data.toISOString().slice(0, 10) : ''}|${(descricao ?? '').trim()}`;
}

/**
 * Recria as fotos preservadas e as re-vincula às entidades reconstruídas.
 * Roda no fim do seed. Idempotente por URL: se a foto já existe (re-run sem
 * reset), nada é duplicado.
 */
async function restaurarFotosReais(fotos: FotoPreservada[]): Promise<void> {
    if (fotos.length === 0) return;
    let revinculadas = 0;
    let soltas = 0;
    for (const f of fotos) {
        const dono = await prisma.usuario.findUnique({ where: { email: f.email }, select: { id: true } });
        if (!dono) continue;
        const jaExiste = await prisma.imagem.findFirst({
            where: { imagem_url: f.url, deleted: false },
            select: { id: true },
        });
        const imagemId = jaExiste?.id ?? (await prisma.imagem.create({
            data: { imagem_url: f.url, video_url: f.video_url, uploaded_by: dono.id },
            select: { id: true },
        })).id;

        const alvo = f.chave ? await resolverAlvo(f.vinculo, f.chave) : null;
        if (!alvo) { soltas++; continue; }
        await vincularFoto(f.vinculo, alvo, imagemId, dono.id, f.principal);
        revinculadas++;
    }
    substep(`fotos reais preservadas: ${revinculadas} re-vinculada(s), ${soltas} mantida(s) sem vínculo`);
}

/** Resolve a entidade dona a partir da chave estável do snapshot. */
async function resolverAlvo(vinculo: VinculoImagem, chave: string): Promise<string | null> {
    if (vinculo === 'produto') {
        const t = await prisma.produtoTitulo.findFirst({
            where: { titulo: chave }, orderBy: { created_at: 'desc' }, select: { produto_id: true },
        });
        return t?.produto_id ?? null;
    }
    if (vinculo === 'avatar') {
        const u = await prisma.usuario.findUnique({ where: { email: chave }, select: { id: true } });
        return u?.id ?? null;
    }
    if (vinculo === 'grupo') {
        const g = await prisma.grupoNome.findFirst({ where: { nome: chave }, select: { grupo_id: true } });
        return g?.grupo_id ?? null;
    }
    if (vinculo === 'produto_producao') {
        const p = await prisma.produtoArtesanalNome.findFirst({
            where: { nome: chave }, orderBy: { created_at: 'desc' }, select: { produto_artesanal_id: true },
        });
        return p?.produto_artesanal_id ?? null;
    }
    const [dataIso, descricao] = chave.split('|');
    const where: any = {};
    if (descricao) where.descricao = descricao;
    if (dataIso) where.data = new Date(dataIso);
    const row = await prisma.atividade.findFirst({ where, select: { id: true } });
    return row?.id ?? null;
}

/** Cria o vínculo na tabela certa (todas compartilham imagem_id + created_by). */
async function vincularFoto(
    vinculo: VinculoImagem, alvoId: string, imagemId: string, autorId: string, principal: boolean,
): Promise<void> {
    const base = { imagem_id: imagemId, created_by: autorId, principal };
    if (vinculo === 'produto') {
        await prisma.produtoImagem.create({ data: { produto_id: alvoId, ...base } });
    } else if (vinculo === 'avatar') {
        await prisma.usuarioImagem.create({
            data: { usuario_id: alvoId, imagem_id: imagemId, modified_by: autorId, on_display: true },
        });
    } else if (vinculo === 'grupo') {
        await prisma.grupoImagem.create({ data: { grupo_id: alvoId, imagem_id: imagemId, created_by: autorId } });
    } else if (vinculo === 'produto_producao') {
        await prisma.produtoArtesanalImagem.create({ data: { produto_artesanal_id: alvoId, ...base } });
    } else {
        await prisma.atividadeImagem.create({ data: { atividade_id: alvoId, ...base } });
    }
    counters.imagens++;
}

async function resetSeed(): Promise<FotoPreservada[]> {
    const emails = USERS.map((u) => u.email);
    const rows = await prisma.usuario.findMany({ where: { email: { in: emails } }, select: { id: true } });
    const ids = rows.map((r) => r.id);
    if (ids.length === 0) { console.log('[seed-marketplace] --reset: nothing to drop'); return []; }
    // Guarda as fotos REAIS (upload no R2/Spaces) antes de derrubar tudo — o
    // seed as recria e re-vincula no fim. `--drop-images` pula a preservação.
    const fotos = DROP_IMAGES ? [] : await snapshotFotosReais(ids);
    if (fotos.length > 0) {
        console.log(`[seed-marketplace] --reset: preservando ${fotos.length} foto(s) real(is) enviada(s) pelo app`);
    }
    console.log(`[seed-marketplace] --reset: dropping data for ${ids.length} user(s)…`);
    // Mirrors the cleanMarketplace helper in marketplaceService.test.ts: order
    // matters because some FKs are SET NULL, not CASCADE.
    await prisma.compra.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
    });
    // carrinho_item — explicit because usuario_id has no FK (cascade would
    // only fire via produto_id, leaving cart rows for non-seeded produtos
    // that a seeded user might have added during manual testing).
    await prisma.carrinhoItem.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    // produto_unidade rows are created_by the sellers with a RESTRICT FK —
    // without this delete the final usuario.deleteMany throws (same pin the
    // test fixtures hit on 2026-07-17).
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    // Grupo (lente): grants → nomes → grupo, before their creator goes.
    const grupos = await prisma.grupo.findMany({ where: { created_by: { in: ids } }, select: { id: true } });
    const grupoIds = grupos.map((g) => g.id);
    if (grupoIds.length) {
        await prisma.atividadeFinanceira.deleteMany({ where: { grupo_id: { in: grupoIds } } });
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: { in: grupoIds } } });
        await prisma.grupoNome.deleteMany({ where: { grupo_id: { in: grupoIds } } });
        await prisma.grupo.deleteMany({ where: { id: { in: grupoIds } } });
    }
    await prisma.avaliacaoVendedor.deleteMany({
        where: { OR: [{ usuario_vendedor_id: { in: ids } }, { comprador_id: { in: ids } }] },
    });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });

    // Rastros de AUTENTICAÇÃO — só aparecem num banco onde alguém realmente
    // logou com as contas semeadas (o banco de testes nunca vê isso, por isso
    // o --reset passava lá e quebrava aqui). Todas essas FKs para `usuario`
    // são ON DELETE RESTRICT, então precisam sair ANTES do usuario.deleteMany
    // ou ele aborta no meio — deixando o banco sem anúncios e sem as fotos
    // que o snapshot ia restaurar.
    // sessao_detail aponta para login_attempt/two_factor_attempt com RESTRICT,
    // então sai antes deles. O vínculo com o usuário pode existir só do lado
    // do attempt (usuario_id do detail é SetNull) — o filtro cobre os dois.
    await prisma.sessaoDetail.deleteMany({
        where: {
            OR: [
                { usuario_id: { in: ids } },
                { login_attempt: { usuario_id: { in: ids } } },
                { two_factor_attempt: { usuario_id: { in: ids } } },
            ],
        },
    });
    await prisma.loginAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.twoFactorAttempt.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.sessao.deleteMany({
        where: { OR: [{ usuario_id: { in: ids } }, { revoked_by: { in: ids } }] },
    });
    await prisma.passwordResetToken.deleteMany({
        where: { OR: [{ usuario_id: { in: ids } }, { revoked_by: { in: ids } }] },
    });
    await prisma.usuarioPassword.deleteMany({
        where: { OR: [{ usuario_id: { in: ids } }, { created_by: { in: ids } }] },
    });
    // `added_by` (RESTRICT) em contatos próprios e de grupos.
    await prisma.usuarioWhatsapp.deleteMany({ where: { OR: [{ usuario_id: { in: ids } }, { added_by: { in: ids } }] } });
    await prisma.usuarioSocialProfile.deleteMany({ where: { OR: [{ usuario_id: { in: ids } }, { added_by: { in: ids } }] } });
    await prisma.grupoWhatsapp.deleteMany({ where: { added_by: { in: ids } } });
    await prisma.grupoSocialProfile.deleteMany({ where: { added_by: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
    console.log('[seed-marketplace] --reset done.');
    return fotos;
}

// ─── Main ─────────────────────────────────────────────────────────────────────
/**
 * D93 (mensalidade): as contas do seed e os grupos criados por elas ficam em
 * cortesia por 12 meses. Sem isto, passado o mês de teste mais a tolerância,
 * os anúncios do seed sairiam sozinhos da vitrine de desenvolvimento.
 * Idempotente: quem já tem período valendo por mais de 10 meses não ganha outro.
 */
async function cortesiaDoSeed(): Promise<number> {
    const usuarios = await prisma.usuario.findMany({ where: { email: { in: USERS.map((u) => u.email) } }, select: { id: true } });
    const ids = usuarios.map((u) => u.id);
    const grupos = await prisma.grupo.findMany({ where: { created_by: { in: ids } }, select: { id: true } });
    const plataforma = process.env.GRUPO_PLATAFORMA_ID?.trim() || null;
    const alvos = [
        ...ids.map((id) => ({ usuario_id: id as string | null, grupo_id: null as string | null })),
        ...grupos.filter((g) => g.id !== plataforma).map((g) => ({ usuario_id: null as string | null, grupo_id: g.id as string | null })),
    ];
    const agora = new Date();
    const dezMeses = new Date(agora); dezMeses.setMonth(dezMeses.getMonth() + 10);
    let criadas = 0;
    for (const alvo of alvos) {
        const ultima = await prisma.mensalidade.findFirst({ where: alvo.usuario_id ? { usuario_id: alvo.usuario_id } : { grupo_id: alvo.grupo_id }, orderBy: { valido_ate: 'desc' }, select: { valido_ate: true } });
        if (ultima && ultima.valido_ate > dezMeses) continue;
        const de = ultima && ultima.valido_ate > agora ? ultima.valido_ate : agora;
        const ate = new Date(de); ate.setMonth(ate.getMonth() + 12);
        await prisma.mensalidade.create({ data: { ...alvo, tipo: 'cortesia', meses: 12, valor_centavos: 0, valido_de: de, valido_ate: ate, motivo: 'seed de desenvolvimento' } });
        criadas++;
    }
    return criadas;
}

/**
 * Despacho de mentira (D117, 2026-12-05). Desde a D117 o despacho só existe
 * com a conta do Melhor Envio de quem vende conectada e com uma cotação viva
 * da API deles, e a baixa exige a etiqueta comprada lá. O seed não tem conta
 * nem rede, então, SÓ dentro deste processo:
 *
 *   · toda conta conta como conectada e a cotação é fixa (PAC, R$ 22,50);
 *   · cada pedido de despacho criado aqui é gravado como os de antes da D117
 *     (sem serviço do Melhor Envio), que é o caso em que a postagem de balcão
 *     (rastreio, valor e recibo digitados) continua valendo.
 *
 * Nada disso toca o código do servidor nem grava conta falsa no banco. No fim
 * (`desligarDespachoSemConta`) a chave de despacho de quem não tem conta de
 * verdade é desligada, que é o estado que a D117 garante no app.
 */
const INICIO_DO_SEED = new Date();
function ligarDespachoDeMentira(): void {
    const me = MelhorEnvioService as any;
    me.isConfigured = () => true;
    me.conectada = async () => ({ desde: INICIO_DO_SEED });
    me.exigirConectada = async () => undefined;
    me.donosConectados = async (usuarioIds: string[], grupoIds: string[]) => ({ usuarios: new Set(usuarioIds), grupos: new Set(grupoIds) });
    me.cotar = async () => [{ id: 1, nome: 'PAC', transportadora: 'Correios', valor: 22.5, prazo_dias: 7, coleta: false }];

    const cs = CompraService as any;
    for (const nome of ['create', 'createFromCart']) {
        const original = cs[nome].bind(CompraService);
        cs[nome] = async (...args: unknown[]) => {
            const r = await original(...args);
            await prisma.compra.updateMany({
                where: { timestamp: { gte: new Date(INICIO_DO_SEED.getTime() - 60_000) }, frete_metodo: 'correios', frete_me_ordem_id: null, frete_me_servico_id: { not: null } },
                data: { frete_me_servico_id: null },
            });
            return r;
        };
    }
}

/**
 * Espalha as datas de criação dos anúncios do seed (2026-12-06). Criados todos
 * no mesmo minuto, eles ficavam juntos no topo de qualquer lista por data: na
 * vitrine da própria feirinha e, pela federação, na das outras, onde tomavam a
 * primeira página inteira. Aqui cada anúncio ganha uma data entre 45 e 150
 * dias atrás (antes do pedido semeado mais antigo, que tem ~40 dias).
 *
 * Determinístico e idempotente: a posição de cada anúncio vem da ordem dos
 * identificadores, e só é tocado quem ainda tem data recente (menos de 44
 * dias), então rodar de novo não empurra as datas.
 */
const ANUNCIO_MAIS_NOVO_DIAS = 45;
const ANUNCIO_MAIS_VELHO_DIAS = 150;
async function espalharDatasDosAnuncios(userIds: string[]): Promise<number> {
    const grupos = await prisma.grupo.findMany({ where: { created_by: { in: userIds } }, select: { id: true } });
    const anuncios = await prisma.produtoVenda.findMany({
        where: { OR: [{ usuario_vendedor_id: { in: userIds } }, { grupo_vendedor_id: { in: grupos.map((g) => g.id) } }] },
        select: { id: true, created_at: true },
        orderBy: { id: 'asc' },
    });
    const DIA = 24 * 60 * 60 * 1000;
    const agora = Date.now();
    const recente = agora - (ANUNCIO_MAIS_NOVO_DIAS - 1) * DIA;
    const passo = anuncios.length > 1 ? (ANUNCIO_MAIS_VELHO_DIAS - ANUNCIO_MAIS_NOVO_DIAS) / (anuncios.length - 1) : 0;
    let mudados = 0;
    for (let i = 0; i < anuncios.length; i++) {
        const a = anuncios[i];
        if (a.created_at.getTime() < recente) continue;
        // Dias inteiros + alguns minutos diferentes por anúncio, para não empatar.
        const dias = Math.round(ANUNCIO_MAIS_NOVO_DIAS + i * passo);
        const data = new Date(agora - dias * DIA - ((i * 37) % 600) * 60 * 1000);
        await prisma.produtoVenda.update({ where: { id: a.id }, data: { created_at: data } });
        mudados++;
    }
    return mudados;
}

/** Desliga a chave de despacho do elenco e dos grupos do seed que não têm conta de verdade no Melhor Envio. */
async function desligarDespachoSemConta(userIds: string[]): Promise<void> {
    const grupos = await prisma.grupo.findMany({ where: { created_by: { in: userIds } }, select: { id: true } });
    const contas = await prisma.melhorEnvioConta.findMany({ select: { usuario_id: true, grupo_id: true } });
    const comConta = new Set(contas.flatMap((c) => [c.usuario_id, c.grupo_id]).filter(Boolean) as string[]);
    await prisma.usuario.updateMany({ where: { id: { in: userIds.filter((id) => !comConta.has(id)) }, envio_correios: true }, data: { envio_correios: false } });
    await prisma.grupo.updateMany({ where: { id: { in: grupos.map((g) => g.id).filter((id) => !comConta.has(id)) }, envio_correios: true }, data: { envio_correios: false } });
}

async function main(): Promise<void> {
    ligarDespachoDeMentira();
    // Fail fast with a clear message if the DB isn't reachable instead of
    // hanging mid-seed. Prisma's first query otherwise blocks indefinitely
    // on a black-holed URL (stale staging, closed firewall, wrong host).
    const CONNECT_TIMEOUT_MS = 8_000;
    await Promise.race([
        prisma.$connect(),
        new Promise<never>((_, rej) => setTimeout(() => rej(
            new Error(
                `Database connection timed out after ${CONNECT_TIMEOUT_MS / 1000}s. `
                + `Check the Target DB line above — if it's not what you expect, run `
                + `\`unset DATABASE_URL\` to fall back to .env.test, or fix the URL.`,
            ),
        ), CONNECT_TIMEOUT_MS)),
    ]);
    console.log('[seed-marketplace] DB connection OK');

    // Fotos reais preservadas pelo --reset; recriadas e re-vinculadas no fim.
    const fotosPreservadas = RESET ? await resetSeed() : [];

    // Phase 0 — users
    step(`Fase 0: usuários (${USERS.length})…`);
    const byEmail: Record<string, string> = {};
    for (const u of USERS) byEmail[u.email] = await findOrCreateUser(u);

    const maria = byEmail['maria.seller@example.com'];
    const jose  = byEmail['jose.seller@example.com'];
    const ana   = byEmail['ana.seller@example.com'];
    const pedro = byEmail['pedro.buyer@example.com'];
    const lia   = byEmail['lia.buyer@example.com'];

    // Phase 0b — authorize the seed sellers to list sementes crioulas (the MVP
    // marketplace is crioula-only, so ensureListings → create would otherwise
    // be rejected by the authorization gate).
    step('Fase 0b: autorização de sementes crioulas…');
    for (const sellerId of [maria, jose, ana]) await ensureSementesAutorizado(sellerId);

    // Phase 0c — habilita os vendedores nos tiers do marketplace: aprovação
    // manual (Tier 0, senão ensureListings → create é recusado) + CPF/Pix
    // (Tier 1, senão o checkout das compras semeadas é recusado). CPFs de
    // teste com dígitos verificadores válidos.
    step('Fase 0c: cadastro de vendedor (tiers 0 e 1)…');
    const CPFS_SELLER: Record<string, string> = {
        [maria]: '52998224725',
        [jose]:  '11144477735',
        [ana]:   '12345678909',
    };
    for (const sellerId of [maria, jose, ana]) {
        await ensureVendedorHabilitado(sellerId, CPFS_SELLER[sellerId]);
    }
    // Comprar exige CPF desde 2026-11-22 (ele vai no pedido). CPFs de teste
    // com dígitos verificadores válidos, diferentes dos usados pelos outros
    // seeds (o CPF é único no banco; seed-acessos-teste usa 390.533.447-05).
    for (const [compradorId, cpf] of [[pedro, '71428793860'], [lia, '86288366757']] as const) {
        await prisma.usuario.updateMany({ where: { id: compradorId, cpf: null }, data: { cpf } });
    }
    // Identidade aprovada para TODO o elenco: quem age por um grupo (gestoras,
    // membros, entregadores) precisa dela; compradores ganham também, para
    // que qualquer conta do seed sirva para testar a lente de grupo.
    step('Fase 0d: identidade aprovada (todo o elenco)…');
    for (const id of Object.values(byEmail)) await ensureIdentidadeAprovada(id);

    // Phase 7 — buyer addresses
    // Os dois compradores ficam em municípios DIFERENTES da região de
    // Londrina de propósito: Pedro no centro de Londrina (dentro da área de
    // todos os vendedores e grupos) e Lia em Rolândia (atendida só pela
    // Maria). Assim dá para ver o pin de localização mudando os selos de
    // entrega local / retirada no local de um comprador para o outro.
    step('Fase 7: endereços de entrega…');
    const pedroEndereco = await ensureEndereco(pedro, '86020-000', 'Av Higienópolis 1000', 'Centro');
    const liaEndereco   = await ensureEndereco(lia,   '86600-000', 'Rua das Flores 42', 'Jardim Bela Vista', {
        localidade: CIDADE_ROLANDIA.cidade, uf: CIDADE_ROLANDIA.uf, ibge: CIDADE_ROLANDIA.ibge!,
    });

    // Entrega local dos VENDEDORES — endereço de origem + cidades atendidas.
    // ANTES dos anúncios: anunciar exige endereço com município (é ele que
    // define a região atendida), então ensureListings falharia sem isto.
    step('Municípios do seed (base do pin de localização)…');
    await ensureMunicipios();
    step('Entrega local: endereços dos vendedores + cidades atendidas…');
    await ensureEntregaVendedores(byEmail);

    // Phase 1 + 4 — listings (with one image each)
    step(`Fase 1+4: anúncios (${LISTINGS.length})…`);
    const produtos = await ensureListings(byEmail);

    // Phase 4b — sample provenance link: Ana's crioula tomato seeds point at the
    // plantio + colheita + fermentação they came from. Then a broader set of
    // produtos de produção with atividades (and photos) across all sellers
    // populates Minha produção.
    step('Fase 4b: proveniência das sementes de tomate da Ana…');
    await ensureProvenanciaLink(ana, produtos['Sementes de Tomate Cereja']);
    step(`Cadeias de proveniência (${PROVENANCE_CHAINS.length} produtos de produção)…`);
    await ensureProvenanceChains(byEmail);
    if (SO_VITRINE) {
        step('--so-vitrine: parando aqui (sem grupos, pedidos nem avaliações).');
        await desligarDespachoSemConta(Object.values(byEmail));
        counters.datas_espalhadas = await espalharDatasDosAnuncios(Object.values(byEmail));
        return;
    }
    // Quantas compras JÁ existiam antes desta execução. Medido AQUI, e não
    // junto do bail lá embaixo, porque a fase da lente (logo abaixo) cria
    // pedidos nos anúncios do grupo: contar depois dela fazia o `jaTem` nascer
    // > 0 num banco limpo e pular todo o bloco de pedidos/avaliações.
    const comprasAntes = await prisma.compra.count({
        where: { usuario_comprador_id: { in: [pedro, lia] } },
    });

    // Lens — the associação: collective produção, shared finanças, and the
    // anúncio approval flow. Runs BEFORE the jaTem bail below (it has its own
    // idempotency guard on the grupo name), so a re-run against an already
    // seeded marketplace still adds the grupo story.
    step('Fase lente: Associação Feirinha da Esquina…');
    await seedGrupoLens({ maria, jose, ana, pedro, lia }, { pedroEndereco, liaEndereco });

    // Second grupo — José belongs to both and sells under both. Same
    // idempotency guard (its own nome), so a re-run adds it to an already
    // seeded marketplace.
    step('Fase lente: Rede de Sementes Crioulas (segundo grupo)…');
    await seedSegundoGrupo({ maria, jose, ana, pedro, lia }, { pedroEndereco, liaEndereco });

    // Working hours — after the grupos exist (the grupo entries key on slug).
    // Runs before the jaTem bail so re-runs backfill an already-seeded DB.
    step('Horários de pedidos/entregas (usuários + grupos)…');
    await ensureHorarios(byEmail);

    // Entrega (Correios × local) dos anúncios — backfill idempotente, antes do
    // bail, para atualizar bancos semeados antes do frete existir.
    step('Entrega dos anúncios (Correios × local)…');
    await ensureFreteProdutos();

    // Entrega local dos GRUPOS: endereço principal + cidades atendidas.
    // Depois dos grupos existirem; antes do bail (backfill idempotente em
    // bancos já semeados).
    step('Entrega local: endereços dos grupos + cidades atendidas…');
    await ensureEntregaGrupos();

    // Bail out of the order/review block if any compra already existed for
    // these buyers ANTES desta execução — aí uma run anterior já cobriu tudo.
    // (Os pedidos criados agora pela fase da lente não contam; ver comentário
    // em `comprasAntes` acima.)
    // Backfill: pedidos entregues semeados ANTES da liberação existir ficaram
    // com liberacao_prevista NULL — invisíveis para a fila de repasses para
    // sempre. Estampa pela mesma regra do CompraService (qualquer item não
    // perecível → entrega + 7 dias; só perecíveis → imediato), usando o
    // timestamp real do evento de entrega. Idempotente: só preenche NULLs.
    {
        const semLiberacao = await prisma.compra.findMany({
            where: { status: 'entregue', liberacao_prevista: null, pagamento: { pix_status: 'paid' } },
            select: {
                id: true,
                itens: { select: { post_id: true } },
                eventos: {
                    where: { para_status: 'entregue' },
                    orderBy: { criado_em: 'desc' }, take: 1, select: { criado_em: true },
                },
            },
        });
        for (const c of semLiberacao) {
            const entregueEm = c.eventos[0]?.criado_em;
            if (!entregueEm) continue;
            const prods = await prisma.produtoVenda.findMany({
                where: { id: { in: c.itens.map((i) => i.post_id) } },
                select: { enviavel_correios: true },
            });
            const temNaoPerecivel = prods.some((p) => p.enviavel_correios);
            await prisma.compra.update({
                where: { id: c.id },
                data: {
                    liberacao_prevista: temNaoPerecivel
                        ? new Date(entregueEm.getTime() + 7 * 24 * 60 * 60 * 1000)
                        : entregueEm,
                },
            });
        }
        if (semLiberacao.length > 0) substep(`liberação backfillada em ${semLiberacao.length} pedido(s) entregue(s)`);
    }

    // ── Fase 13 — ciclo repasse/arrependimento ──────────────────────────────
    // Roda ANTES do bail "já tem compras" com guarda própria, para backfillar
    // um banco já semeado sem duplicar a cada re-run: se existe repasse no
    // ledger OU devolução em análise, a fase já rodou.
    const temFase13 = (await prisma.compra.count({ where: { status: 'devolucao_solicitada' } })) > 0;
    if (temFase13) {
        substep('fase repasses/arrependimento já semeada — pulando');
    } else {
    // Cobre os estados entre a entrega e a liberação do dinheiro (janela de
    // arrependimento, CDC art. 49) e o fluxo de devolução. O dinheiro nunca
    // passa pela feirinha (D40/D78): "liberação" aqui é só a janela que o
    // repasse DO GRUPO respeita; na venda pessoal é informativa.
    //
    //   a. entregue não perecível HOJE      → janela de 7 dias correndo
    //   b. entregue com janela VENCIDA      → liberado (backdate)
    //   d. devolução SOLICITADA (em análise)→ workflow travado
    //   e. devolução ACEITA → reembolsado   → ciclo do arrependimento completo
    //      + denúncia de comprador abusivo  → fila da moderação (Pessoas)
    step('Fase 13: janela de arrependimento + devolução (CDC art. 49)…');

    // a. aguardando janela — Café (não perecível) entregue agora.
    substep('janela correndo (Café, 7 dias)…');
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Café Especial'], quantidade: 1,
        target: 'entregue', sellerId: jose, enderecoId: pedroEndereco,
    });

    // b. janela vencida → fila "liberados". A entrega aconteceu "há 8 dias":
    // backdate direto na coluna (o seed é o único lugar onde isso é legítimo).
    substep('janela vencida (Mel, entregue há 8 dias)…');
    const melLiberadoId = await seedOrder({
        buyerId: lia, produtoId: produtos['Mel Silvestre'], quantidade: 1,
        target: 'entregue', sellerId: jose, enderecoId: liaEndereco, freteMetodo: 'correios',
    });
    await prisma.compra.update({
        where: { id: melLiberadoId },
        data: { liberacao_prevista: new Date(Date.now() - 24 * 60 * 60 * 1000) },
    });

    // d. devolução em análise — comprador desistiu dentro da janela; o
    // workflow do vendedor trava.
    substep('devolução solicitada (Café da Lia, em análise)…');
    const cafeDevolucaoId = await seedOrder({
        buyerId: lia, produtoId: produtos['Café Especial'], quantidade: 2,
        target: 'entregue', sellerId: jose, enderecoId: liaEndereco, freteMetodo: 'correios',
    });
    await CompraService.solicitarDevolucao(cafeDevolucaoId, lia, 'A torra veio mais escura do que eu esperava.');

    // e. arrependimento completo — solicitado e ACEITO (reembolso integral);
    // o vendedor ainda denuncia o comprador (caso de abuso claro) — o
    // reembolso sai mesmo assim: o direito do art. 49 é potestativo.
    substep('devolução aceita + denúncia de comprador (Mel do Pedro)…');
    const melDevolvidoId = await seedOrder({
        buyerId: pedro, produtoId: produtos['Mel Silvestre'], quantidade: 1,
        target: 'entregue', sellerId: jose, enderecoId: pedroEndereco,
    });
    await CompraService.solicitarDevolucao(melDevolvidoId, pedro, 'Me arrependi da compra.');
    await DenunciaService.file(jose, 'usuario', pedro, {
        motivo: 'golpe',
        detalhe: `[Devolução do pedido ${melDevolvidoId.slice(0, 8)}] Pote voltou pela metade — padrão repetido de devolução após consumo.`,
    });
    await CompraService.aceitarDevolucao(melDevolvidoId, jose, await seedComprovante(jose, 9400));

    }

    // ── Fase entregas — histórico com entregadores do grupo ─────────────────
    // Também ANTES do bail, com guarda própria (pula se os entregadores já
    // têm evento `entregar`), para backfillar um banco já semeado. Material
    // do Histórico de entregas: filtro por período, por método e por
    // entregador, e o resumo "quem entregou quantas + a repassar".
    step('Fase entregas: histórico com entregadores da Associação…');
    await seedEntregasHistorico(
        {
            maria, jose, pedro, lia,
            carlos: byEmail['carlos.entregador@example.com'],
            duda:   byEmail['duda.entregadora@example.com'],
            rafa:   byEmail['rafa.entregador@example.com'],
        },
        { pedroEndereco, liaEndereco },
    );
    await fecharFaseHistorica(maria);

    // ── Fase postagens Correios — fila por postar + recibos no histórico ────
    // Depois das entregas (a Duda já tem entrega_correios / entregar) e antes
    // do bail, com guarda própria (pula se algum pedido do grupo já tem
    // recibo). Material do recibo da postagem: baixa com valor + comprovante
    // na fila, e visor/anexo tardio no Histórico.
    step('Fase postagens: pedidos por Correios por postar + recibos no histórico…');
    await seedPostagensCorreios(
        { maria, pedro, lia, duda: byEmail['duda.entregadora@example.com'] },
        { pedroEndereco, liaEndereco },
    );
    await fecharFaseHistorica(maria);

    // ── Fase repasses do grupo ──────────────────────────────────────────────
    // Depois das entregas (reusa os mesmos anúncios e entregadores) e antes do
    // bail, com guarda própria: pendências para o admin pagar + lotes pagos
    // aguardando a confirmação do produtor em "Meus repasses".
    step('Fase repasses: pendências do grupo + lotes a confirmar…');
    await seedRepassesGrupo(
        {
            maria, pedro, lia,
            carlos: byEmail['carlos.entregador@example.com'],
            duda:   byEmail['duda.entregadora@example.com'],
        },
        { pedroEndereco, liaEndereco },
    );
    await fecharFaseHistorica(maria);

    if (comprasAntes > 0 && FORCE_ORDERS) {
        console.log(`[seed-marketplace] ${comprasAntes} compra(s) já existentes — --force-orders: semeando a matriz por cima.`);
    }
    if (comprasAntes > 0 && !FORCE_ORDERS) {
        console.log(`[seed-marketplace] ${comprasAntes} compra(s) já existentes — pulando orders/reviews.`);
        console.log('[seed-marketplace] (use --force-orders para semear a matriz de pedidos sem apagar nada)');
        // Mesmo saindo cedo, as fotos reais guardadas pelo --reset voltam.
        await restaurarFotosReais(fotosPreservadas);
        counters.cortesias = await cortesiaDoSeed();
        await desligarDespachoSemConta(Object.values(byEmail));
        counters.datas_espalhadas = await espalharDatasDosAnuncios(Object.values(byEmail));
        printSummary();
        return;
    }

    // Phase 5 — keep the commission test path live during this run.
    process.env.MARKETPLACE_COMMISSION_PCT = process.env.MARKETPLACE_COMMISSION_PCT ?? '10';

    // ─── Phase 9 + 8 + workflow — orders across every reachable status ────────
    step('Fase 9: pedidos em todos os status (single-item)…');
    const pendingId = await seedOrder({
        buyerId: pedro, produtoId: produtos['Tomate Orgânico'], quantidade: 2,
        target: 'pending', sellerId: maria, enderecoId: pedroEndereco,
    });
    const pagoId = await seedOrder({
        buyerId: pedro, produtoId: produtos['Alface Crespa'], quantidade: 3,
        target: 'pago', sellerId: maria,
    });
    // Entrega local COBRADA (Maria, R$ 5): dá material ao "Recebido —
    // entrega na cidade" do card de Frete do Gastos dela.
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Cenoura Brasília'], quantidade: 2,
        target: 'separado', sellerId: maria, enderecoId: pedroEndereco, freteMetodo: 'local',
    });
    await seedOrder({
        buyerId: lia, produtoId: produtos['Mel Silvestre'], quantidade: 1,
        target: 'conferido', sellerId: jose, enderecoId: liaEndereco, freteMetodo: 'correios',
    });
    const entregueId = await seedOrder({
        buyerId: pedro, produtoId: produtos['Café Especial'], quantidade: 2,
        target: 'entregue', sellerId: jose, enderecoId: pedroEndereco,
    });
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Ovos Caipira'], quantidade: 1,
        target: 'entregue_nao_recebi', sellerId: jose, enderecoId: pedroEndereco,
    });
    // Pedro also gets an `entregue + não-recebi` compra (Queijo Minas) so the
    // new Phase-8 UI in Mercado.vue is populated from first login as Pedro:
    //   buyer side → "Aguardando vendedor" tag on his Queijo Minas row
    //   seller side → red "Comprador não recebeu" tag on José's matching
    //                 venda + the dispute note (same default seedOrder uses:
    //                 "Não chegou no horário combinado.")
    // Café Especial is intentionally left as a plain `entregue` so the
    // "Não recebi" confirm-modal flow can still be exercised by hand on it.
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Queijo Minas'], quantidade: 1,
        target: 'entregue_nao_recebi', sellerId: jose, enderecoId: pedroEndereco,
    });
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Banana Prata'], quantidade: 2,
        target: 'reembolsado', sellerId: ana, enderecoId: pedroEndereco,
    });
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Pimenta Biquinho'], quantidade: 1,
        target: 'cancelado', sellerId: ana,
    });

    // ─── Matriz de PAGAMENTO (modo manual do piloto) — um pedido para cada
    // estado que o pagamento Pix em si pode assumir, com comprovante anexado:
    //
    //   pix_status 'pending' sem comprovante → pendingId acima (só o BR Code)
    //   pix_status 'pending' + comprovante   → aguardando a BAIXA do vendedor:
    //       é o card de Vendas feitas com comprovante e botão de confirmação
    //   pix_status 'paid'    + comprovante   → baixa dada, recibo persiste
    //   pix_status 'paid' → 'entregue'       → comprovante visível no histórico
    //   pix_status 'refunded' + comprovante  → reembolso após pagamento manual
    //   cobrança EXPIRADA                    → 'pending' com expires_at vencido
    //
    // (Todos os alvos pagos do seed inteiro já passam pela baixa manual do
    // vendedor via advanceOrder; aqui o que se adiciona é o comprovante e a
    // cobrança vencida.)
    step('Matriz de pagamento: comprovantes Pix + cobrança expirada…');
    await seedOrder({
        buyerId: lia, produtoId: produtos['Alface Crespa'], quantidade: 2,
        target: 'pending', sellerId: maria, enderecoId: liaEndereco, comprovante: true,
    });
    await seedOrder({
        buyerId: lia, produtoId: produtos['Cenoura Brasília'], quantidade: 2,
        target: 'pago', sellerId: maria, enderecoId: liaEndereco, comprovante: true,
    });
    // Um "aguardando baixa" para CADA vendedor com comprovante pendente —
    // Maria (Alface acima) e José (Ovos) — para o card de Vendas feitas com
    // comprovante + botão de confirmação aparecer nos dois logins.
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Ovos Caipira'], quantidade: 2,
        target: 'pending', sellerId: jose, enderecoId: pedroEndereco, comprovante: true,
    });
    // Lia está em Rolândia — fora da área local de José e Ana, então os dois
    // pedidos abaixo vão por Correios (produtos enviáveis).
    await seedOrder({
        buyerId: lia, produtoId: produtos['Mel Silvestre'], quantidade: 1,
        target: 'entregue', sellerId: jose, enderecoId: liaEndereco,
        freteMetodo: 'correios', comprovante: true,
    });
    await seedOrder({
        buyerId: lia, produtoId: produtos['Pimenta Biquinho'], quantidade: 1,
        target: 'reembolsado', sellerId: ana, enderecoId: liaEndereco,
        freteMetodo: 'correios', comprovante: true,
    });
    // Cobrança vencida: pedido 'pending' cuja cobrança manual (24h) já passou
    // do prazo — backdate direto no pagamento, como os eventos das entregas
    // históricas. O pedido continua aberto; só a cobrança está vencida.
    const expiradaId = await seedOrder({
        buyerId: pedro, produtoId: produtos['Manjericão Fresco'], quantidade: 1,
        target: 'pending', sellerId: maria, enderecoId: pedroEndereco,
    });
    await prisma.pagamentoPix.update({
        where: { compra_id: expiradaId },
        data: {
            created_at: new Date(Date.now() - 3 * DIA_MS),
            expires_at: new Date(Date.now() - 2 * DIA_MS),
        },
    });
    counters.pix_expirados++;

    // ─── Vendas coverage — fan out so each seller's "Minhas vendas" filter
    // chips have at least one row per status. The block above hits every
    // reachable status *once* across the whole marketplace; this block adds
    // extra orders so every individual seller's filter strip shows roughly
    // 6+ populated chips (instead of 2–3). Grouped by seller for legibility
    // of intent — if you reorder, keep the (buyer, produto) pairs spread so
    // no buyer ends up with two compras on the same produto in the same state.
    //
    // Maria (was: pending, pago, separado) → + conferido + entregue + cancelado.
    await seedOrder({
        buyerId: lia,   produtoId: produtos['Manjericão Fresco'], quantidade: 1,
        target: 'conferido', sellerId: maria, enderecoId: liaEndereco,
    });
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Cenoura Brasília'],  quantidade: 1,
        target: 'entregue',  sellerId: maria, enderecoId: pedroEndereco, freteMetodo: 'local',
    });
    await seedOrder({
        buyerId: lia,   produtoId: produtos['Tomate Orgânico'],   quantidade: 1,
        target: 'cancelado', sellerId: maria,
    });

    // José (was: conferido, entregue, 2× entregue+não-recebi) → + pago +
    // separado + reembolsado + cancelado. Pedro buys Café a second time and
    // it's refunded — the rating gate is fine because his other Café compra
    // is `entregue` (any non-cancelado compra grants rating rights).
    await seedOrder({
        buyerId: lia,   produtoId: produtos['Mel Silvestre'],     quantidade: 1,
        target: 'pago',         sellerId: jose, freteMetodo: 'correios',
    });
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Ovos Caipira'],      quantidade: 1,
        target: 'separado',     sellerId: jose, enderecoId: pedroEndereco,
    });
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Café Especial'],     quantidade: 1,
        target: 'reembolsado',  sellerId: jose, enderecoId: pedroEndereco,
    });
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Queijo Minas'],      quantidade: 1,
        target: 'cancelado',    sellerId: jose,
    });

    // Ana (was: reembolsado, cancelado, + cart pending) → + pago + separado
    // + conferido + entregue.
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Mandioca Amarela'],  quantidade: 1,
        target: 'pago',         sellerId: ana,
    });
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Goiaba Vermelha'],   quantidade: 1,
        target: 'separado',     sellerId: ana, enderecoId: pedroEndereco,
    });
    await seedOrder({
        buyerId: pedro, produtoId: produtos['Banana Prata'],      quantidade: 1,
        target: 'conferido',    sellerId: ana, enderecoId: pedroEndereco,
    });
    await seedOrder({
        buyerId: lia,   produtoId: produtos['Pimenta Biquinho'],  quantidade: 1,
        target: 'entregue',     sellerId: ana, enderecoId: liaEndereco, freteMetodo: 'correios',
    });

    // ─── Multi-item batches — one Compra holding several units from the SAME
    // seller, so "Compras feitas" renders multi-line batch cards (a buyer taps
    // a batch to see seller, total, date, state and the full item listing).
    // createFromCart groups by seller, so every items[] list below is from one
    // seller. Spread across statuses + both buyers so the new UI is populated
    // from first login.
    //
    step('Pedidos em lote (multi-item)…');
    // Pedro — delivered grocery batch from Maria (3 distinct items).
    await seedBatchOrder({
        buyerId: pedro, sellerId: maria,
        items: [
            { produtoId: produtos['Tomate Orgânico'],  quantidade: 2 },
            { produtoId: produtos['Alface Crespa'],     quantidade: 3 },
            { produtoId: produtos['Cenoura Brasília'],  quantidade: 1 },
        ],
        target: 'entregue', enderecoId: pedroEndereco,
    });
    // Lia — paid (awaiting separation) pantry batch from José. Ela está em
    // Rolândia, fora da área presencial dele: o lote só fecha pelos Correios,
    // então nada de perecível aqui (os Ovos saíram por isso).
    await seedBatchOrder({
        buyerId: lia, sellerId: jose,
        items: [
            { produtoId: produtos['Café Especial'], quantidade: 1 },
            { produtoId: produtos['Mel Silvestre'], quantidade: 1 },
        ],
        target: 'pago', enderecoId: liaEndereco, freteMetodo: 'correios',
    });
    // Pedro — separated batch from Ana (mixes produce + a root vegetable).
    await seedBatchOrder({
        buyerId: pedro, sellerId: ana,
        items: [
            { produtoId: produtos['Banana Prata'],     quantidade: 2 },
            { produtoId: produtos['Mandioca Amarela'],  quantidade: 1 },
        ],
        target: 'separado', enderecoId: pedroEndereco,
    });

    // Phase 6 — multi-seller cart (one compra per seller, both PIX). The cart
    // transacts on variants now; for the seed we resolve each listing to its
    // default variant.
    //
    // Os dois vendedores do carrinho chegam à Lia por caminhos DIFERENTES, o
    // que é justamente o que este lote passou a demonstrar: Maria atende
    // Rolândia presencialmente (retirada), e o José, que não atende, só
    // alcança pelos Correios — por isso o item dele é o café, não a mandioca
    // perecível da Ana (que não chegaria de jeito nenhum).
    step('Fase 6: carrinho multi-vendedor…');
    const cartTipoTomate     = await defaultTipoId(produtos['Tomate Orgânico']);
    const cartTipoManjericao = await defaultTipoId(produtos['Manjericão Fresco']);
    const cartTipoCafe       = await defaultTipoId(produtos['Café Especial']);
    const carrinho = await CompraService.createFromCart(
        lia,
        [
            { produto_unidade_tipo_id: cartTipoTomate,     quantidade: 1 },
            { produto_unidade_tipo_id: cartTipoManjericao, quantidade: 1 },
            { produto_unidade_tipo_id: cartTipoCafe,       quantidade: 2 },
        ],
        liaEndereco,
        [{ usuario_vendedor_id: jose, grupo_vendedor_id: null, metodo: 'correios' }],
    );
    counters.compras_cart += carrinho.length;

    // Phase 2 / 3 — product reviews (with seller comments) + seller ratings.
    //
    // Every rate() below has a backing compra created above so the
    // AvaliacaoService "must have bought" gate (non-cancelado compra carrying
    // the produto) passes. Pedro is eligible on Tomate Orgânico / Alface
    // Crespa / Cenoura Brasília / Café Especial (everything but his cancelado
    // Pimenta Biquinho); Lia is eligible on Mel Silvestre / Ovos Caipira /
    // Banana Prata + her cart trio. Sellers (Maria/José/Ana) have no compras,
    // so they cannot rate — which is also how the UI behaves.
    //
    // Mix: Tomate Orgânico gets two reviewers (so média = (5 + 4)/2 = 4.5
    // exercises the average path), Banana Prata gets a low rating after
    // refund, plus a Maria reply so the comment thread isn't only on Café.
    step('Fase 2/3: avaliações + comentários…');
    {
        const r = await AvaliacaoService.rate(pedro, { produto_id: produtos['Café Especial'], nota: 5 });
        await AvaliacaoService.comment(jose, r.avaliacoes[0].id, 'Que bom que gostou! Obrigado pela compra.');
        counters.reviews_produto++; counters.comentarios++;
    }
    {
        const r = await AvaliacaoService.rate(pedro, { produto_id: produtos['Tomate Orgânico'], nota: 5 });
        await AvaliacaoService.comment(maria, r.avaliacoes[0].id, 'Obrigada Pedro! Acabei de colher.');
        counters.reviews_produto++; counters.comentarios++;
    }
    // A Lia (Rolândia) nunca compra o Tomate da Maria (perecível fora da área) — avalia o Café, que comprou.
    await AvaliacaoService.rate(lia,   { produto_id: produtos['Café Especial'],   nota: 4 }); counters.reviews_produto++;
    await AvaliacaoService.rate(pedro, { produto_id: produtos['Cenoura Brasília'], nota: 4 }); counters.reviews_produto++;
    await AvaliacaoService.rate(lia,   { produto_id: produtos['Mel Silvestre'],   nota: 5 }); counters.reviews_produto++;
    // A Banana reembolsada é do Pedro (a Lia, em Rolândia, não é alcançada
    // por perecível da Ana) — quem avalia é quem comprou.
    await AvaliacaoService.rate(pedro, { produto_id: produtos['Banana Prata'],    nota: 2 }); counters.reviews_produto++;
    await AvaliacaoVendedorService.rate(pedro, { vendedorId: jose,  nota: 5 }); counters.reviews_vendedor++;
    await AvaliacaoVendedorService.rate(lia,   { vendedorId: jose,  nota: 4 }); counters.reviews_vendedor++;
    await AvaliacaoVendedorService.rate(pedro, { vendedorId: maria, nota: 4 }); counters.reviews_vendedor++;
    await AvaliacaoVendedorService.rate(lia,   { vendedorId: ana,   nota: 3 }); counters.reviews_vendedor++;

    // (Chat interno removido em 2026-10-11: a conversa do pedido vai pelo WhatsApp.)

    // Ana's earnings across many species (Finanças → ganhos por espécie).
    step(`Ganhos da Ana por espécie (${ANA_EARNINGS.length} lotes)…`);
    await seedAnaEarnings(ana, { pedro, lia });

    // Fotos reais preservadas pelo --reset — recriadas e re-vinculadas agora
    // que anúncios/plantas/plantios já existem de novo.
    if (fotosPreservadas.length > 0) step('Restaurando fotos reais preservadas…');
    await restaurarFotosReais(fotosPreservadas);

    step('Concluído — gerando resumo.');
    counters.cortesias = await cortesiaDoSeed();
    await desligarDespachoSemConta(Object.values(byEmail));
        counters.datas_espalhadas = await espalharDatasDosAnuncios(Object.values(byEmail));
    printSummary();
}

function printSummary(): void {
    console.log('\n✅  Marketplace seed pronto:');
    console.log(`    usuários criados        : ${counters.usuarios}  (login: <email>/${PASS})`);
    console.log(`    bios criadas            : ${counters.bios}`);
    console.log(`    listings criados        : ${counters.listings}`);
    console.log(`    listings c/ proveniência: ${counters.listings_vinculados}`);
    console.log(`    imagens placeholder     : ${counters.imagens}`);
    console.log(`    produtos de produção    : ${counters.produtos_producao}`);
    console.log(`    atividades (plantio/colheita/fabricação): ${counters.atividades}`);
    console.log(`    gastos registrados      : ${counters.gastos}`);
    console.log(`    horários definidos      : ${counters.horarios}`);
    console.log(`    repasses a fazer        : ${counters.repasses_pendencias} produtor(es) com pendência`);
    console.log(`    lotes a confirmar       : ${counters.repasses_lotes}  (Meus repasses: entre como José ou Maria)`);
    console.log(`    endereços de entrega    : ${counters.enderecos}`);
    console.log( '    compras por status:');
    console.log(`       pending              : ${counters.compras_pending}`);
    console.log(`       pago                 : ${counters.compras_paid}`);
    console.log(`       separado             : ${counters.compras_separado}`);
    console.log(`       conferido            : ${counters.compras_conferido}`);
    console.log(`       entregue             : ${counters.compras_entregue}`);
    console.log(`       entregue + não-recebi: ${counters.compras_nao_entregue}`);
    console.log(`       reembolsado          : ${counters.compras_reembolsado}`);
    console.log(`       cancelado            : ${counters.compras_cancelado}`);
    console.log(`       carrinho (multi-vend): ${counters.compras_cart}`);
    console.log(`       batch (vários itens) : ${counters.compras_multi_item}`);
    console.log( '    pagamento (modo manual do piloto):');
    console.log(`       baixas do vendedor   : ${counters.baixas_manuais}`);
    console.log(`       comprovantes Pix     : ${counters.comprovantes}  (pending/pago/entregue/reembolsado)`);
    console.log(`       cobrança expirada    : ${counters.pix_expirados}  (pending com expires_at vencido)`);
    console.log( '    frete (card do Gastos):');
    console.log(`       custos de postagem   : ${counters.custos_postagem}  (informados na baixa correios; recebido = fretes cobrados + entrega local da Maria a R$ 5)`);
    console.log(`    histórico de entregas   : ${counters.entregas_historico}  (Carlos/Duda/Rafa + Maria + sistema, hoje → ~40d atrás)`);
    console.log(`    postagens por postar    : ${counters.postagens_por_postar}  (Correios na fila de Nossas entregas: pago/separado/conferido)`);
    console.log(`    recibos de postagem     : ${counters.recibos_postagem}  (comprovantes dos Correios anexados antes de cada baixa; imagem + PDF)`);
    console.log(`    avaliações de produto   : ${counters.reviews_produto}`);
    console.log(`    avaliações de vendedor  : ${counters.reviews_vendedor}`);
    console.log(`    comentários em review   : ${counters.comentarios}`);
    console.log( '    grupo (lente):');
    console.log(`       grupos criados       : ${counters.grupos}  ("${GRUPO_NOME}", "${GRUPO2_NOME}")`);
    console.log(`       membros multi-grupo  : ${counters.membros_multi_grupo}  (José vende pelos dois — veja /u/jose-vendedor)`);
    console.log(`       grants de membros    : ${counters.grupo_grants}`);
    console.log(`       lançamentos do grupo : ${counters.grupo_lancamentos}`);
    console.log(`       anúncios aprovados   : ${counters.grupo_anuncios_aprovados}`);
    console.log(`       anúncios pendentes   : ${counters.grupo_anuncios_pendentes}  (fila Aprovar Anúncios — aprove como Ana ou Maria)`);
    console.log('');
    console.log(`    mensalidade (D93)       : ${counters.cortesias} cortesia(s) de 12 meses para as contas e grupos do seed`);
    console.log('    Entre como qualquer dos e-mails acima para experimentar:');
    for (const u of USERS) console.log(`      • ${u.email}  (${u.role})`);
    console.log(`    Senha para todos: ${PASS}`);
    console.log('');
    console.log('    Notificações da fase 11a são geradas como efeito colateral dos');
    console.log('    fluxos acima (pagamento, separação, entrega, reembolso…)');
    console.log('    — abra o sino no TopMenu para vê-las.');
    console.log('');
}

main()
    .catch((err) => {
        console.error('[seed-marketplace] Fatal error:', err);
        process.exit(1);
    })
    .finally(() => prisma.$disconnect());
