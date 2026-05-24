#!/usr/bin/env ts-node
/**
 * seed-especies.ts
 *
 * Seeds the shared `especie` catalog with the common grocery species grown in
 * Brazil — each with its scientific name, family, genus, regional popular-name
 * synonyms, and the common varieties (cultivars/types) for it.
 *
 * Why this matters for UX: "adicionar planta" in MinhasPlantas.vue searches
 * popular names (EspecieService.search) and lists varieties from
 * VariedadeService.listForEspecie. So a grower can type "aipim" → find
 * Manihot esculenta, then pick "Amarela" from the variety dropdown — without
 * knowing any botany.
 *
 * Why a curated list instead of a live Embrapa/GBIF call:
 *   • The data is small, stable and must seed deterministically.
 *   • Embrapa has no clean public bulk-species REST API; pulling it live would
 *     make seeding flaky and non-reproducible.
 *   • Scientific names/families here follow standard references (Embrapa
 *     Hortaliças & Frutas) and match the GBIF taxonomy the app already uses for
 *     its live "sugestões do GBIF" in the create-plant flow.
 *
 * Usage (from API/ directory):
 *   npx ts-node scripts/seed-especies.ts             # uses .env.test (default)
 *   npx ts-node scripts/seed-especies.ts --env prod  # uses .env
 *   DATABASE_URL="postgresql://..." npx ts-node scripts/seed-especies.ts
 *   npm run seed:especies
 *
 * Safe to re-run — EspecieService.create() and VariedadeService.create() both
 * dedup case-insensitively, so nothing is duplicated on repeat runs.
 */

import * as dotenv from 'dotenv';
import * as path from 'path';

// DATABASE_URL already in environment takes priority over any file.
if (!process.env.DATABASE_URL) {
  const envFlag = process.argv.includes('--env')
    ? process.argv[process.argv.indexOf('--env') + 1]
    : null;
  const envFile = envFlag === 'prod' ? '.env' : '.env.test';
  dotenv.config({ path: path.resolve(__dirname, '..', envFile) });
  console.log(`[seed-especies] Loaded ${envFile}`);
} else {
  console.log('[seed-especies] Using DATABASE_URL from environment');
}

import { prisma } from '../src/prismaClient';
import { EspecieService } from '../src/services/especie/especieService';
import { VariedadeService } from '../src/services/especie/variedadeService';

// The seed "system" user (created by criacao_das_tabelas.sql). Every catalog
// row is attributed to it, matching the vocabulary-table seeds.
const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000001';

// ZARC crop code per species (keyed by scientific name) = slugifyCrop of the
// official MAPA "Nome_cultura". Only the crops the Tábua de Risco covers. Used to
// set especie.zarc_crop_code so the "Risco ZARC ao longo do ano" graph works
// straight after seeding — no separate `npm run map:zarc` needed. When the ZARC
// data is already imported, a code is only applied if it really exists in
// zarc_recomendacao (so a wrong guess can never create a dangling link); when the
// data isn't imported yet, the canonical code is trusted and applied as-is.
const ZARC_CROP_BY_SCIENTIFIC: Record<string, string> = {
  // Annual field crops (safra Tábua de Risco)
  'Zea mays': 'milho',
  'Glycine max': 'soja',
  'Phaseolus vulgaris': 'feijao',
  'Vigna unguiculata': 'feijao-caupi',
  'Oryza sativa': 'arroz',
  'Triticum aestivum': 'trigo',
  'Sorghum bicolor': 'sorgo',
  'Avena sativa': 'aveia',
  'Hordeum vulgare': 'cevada',
  'Arachis hypogaea': 'amendoim',
  'Helianthus annuus': 'girassol',
  'Sesamum indicum': 'gergelim',
  // Perennials / industrial (Perene file)
  'Coffea arabica': 'cafe',
  'Saccharum officinarum': 'cana-de-acucar',
  'Manihot esculenta': 'mandioca',
  'Musa paradisiaca': 'banana',
  'Theobroma cacao': 'cacau',
  'Cocos nucifera': 'coco',
  'Mangifera indica': 'manga',
  'Anacardium occidentale': 'caju',
  'Vitis vinifera': 'uva',
  'Citrus sinensis': 'laranja',
  // Olerícolas (Olerícola file)
  'Solanum tuberosum': 'batata',
  'Solanum lycopersicum': 'tomate',
  'Allium cepa': 'cebola',
  'Daucus carota': 'cenoura',
};

interface SeedEspecie {
  nome_cientifico: string;
  familia: string;
  genero: string;
  /** First entry is the canonical name; the rest are searchable synonyms. */
  nomes_populares: string[];
  /** Common cultivars/types — seeded into the variedade table. */
  variedades?: string[];
}

// ─── Curated catalog ──────────────────────────────────────────────────────────
// Grouped by aisle for readability; order has no functional meaning.
const ESPECIES: SeedEspecie[] = [
  // ── Hortaliças, legumes e verduras ─────────────────────────────────────────
  { nome_cientifico: 'Solanum lycopersicum', familia: 'Solanaceae', genero: 'Solanum', nomes_populares: ['Tomate'], variedades: ['Cereja', 'Italiano', 'Débora', 'Santa Cruz', 'Caqui', 'Grape', 'Salada'] },
  { nome_cientifico: 'Lactuca sativa', familia: 'Asteraceae', genero: 'Lactuca', nomes_populares: ['Alface'], variedades: ['Crespa', 'Americana', 'Lisa', 'Roxa', 'Mimosa', 'Romana'] },
  { nome_cientifico: 'Allium cepa', familia: 'Amaryllidaceae', genero: 'Allium', nomes_populares: ['Cebola'], variedades: ['Branca', 'Roxa', 'Amarela', 'Pera'] },
  { nome_cientifico: 'Allium sativum', familia: 'Amaryllidaceae', genero: 'Allium', nomes_populares: ['Alho'], variedades: ['Roxo', 'Branco', 'Chinês'] },
  { nome_cientifico: 'Allium fistulosum', familia: 'Amaryllidaceae', genero: 'Allium', nomes_populares: ['Cebolinha', 'Cebolinha-verde', 'Cebolete'] },
  { nome_cientifico: 'Allium ampeloprasum', familia: 'Amaryllidaceae', genero: 'Allium', nomes_populares: ['Alho-poró', 'Alho-porró'] },
  { nome_cientifico: 'Daucus carota', familia: 'Apiaceae', genero: 'Daucus', nomes_populares: ['Cenoura'], variedades: ['Brasília', 'Nantes'] },
  { nome_cientifico: 'Beta vulgaris', familia: 'Amaranthaceae', genero: 'Beta', nomes_populares: ['Beterraba'], variedades: ['Early Wonder', 'Itapuã'] },
  { nome_cientifico: 'Beta vulgaris var. cicla', familia: 'Amaranthaceae', genero: 'Beta', nomes_populares: ['Acelga'] },
  { nome_cientifico: 'Brassica oleracea var. capitata', familia: 'Brassicaceae', genero: 'Brassica', nomes_populares: ['Repolho'], variedades: ['Verde', 'Roxo', 'Crespo'] },
  { nome_cientifico: 'Brassica oleracea var. italica', familia: 'Brassicaceae', genero: 'Brassica', nomes_populares: ['Brócolis'], variedades: ['Ramoso', 'Cabeça única'] },
  { nome_cientifico: 'Brassica oleracea var. botrytis', familia: 'Brassicaceae', genero: 'Brassica', nomes_populares: ['Couve-flor'] },
  { nome_cientifico: 'Brassica oleracea var. acephala', familia: 'Brassicaceae', genero: 'Brassica', nomes_populares: ['Couve', 'Couve-manteiga'], variedades: ['Manteiga', 'Crespa', 'Flor-da-Bahia'] },
  { nome_cientifico: 'Brassica oleracea var. gongylodes', familia: 'Brassicaceae', genero: 'Brassica', nomes_populares: ['Couve-rábano'] },
  { nome_cientifico: 'Brassica rapa', familia: 'Brassicaceae', genero: 'Brassica', nomes_populares: ['Nabo'] },
  { nome_cientifico: 'Brassica juncea', familia: 'Brassicaceae', genero: 'Brassica', nomes_populares: ['Mostarda', 'Mostarda-folha'] },
  { nome_cientifico: 'Nasturtium officinale', familia: 'Brassicaceae', genero: 'Nasturtium', nomes_populares: ['Agrião'] },
  { nome_cientifico: 'Capsicum annuum', familia: 'Solanaceae', genero: 'Capsicum', nomes_populares: ['Pimentão', 'Pimenta-doce'], variedades: ['Verde', 'Vermelho', 'Amarelo'] },
  { nome_cientifico: 'Capsicum chinense', familia: 'Solanaceae', genero: 'Capsicum', nomes_populares: ['Pimenta-de-cheiro', 'Pimenta-de-bode'], variedades: ['Biquinho', 'Bode', 'Cumari', 'Habanero'] },
  { nome_cientifico: 'Capsicum frutescens', familia: 'Solanaceae', genero: 'Capsicum', nomes_populares: ['Pimenta-malagueta', 'Malagueta'] },
  { nome_cientifico: 'Cucumis sativus', familia: 'Cucurbitaceae', genero: 'Cucumis', nomes_populares: ['Pepino'], variedades: ['Caipira', 'Japonês', 'Aodai'] },
  { nome_cientifico: 'Cucumis anguria', familia: 'Cucurbitaceae', genero: 'Cucumis', nomes_populares: ['Maxixe'] },
  { nome_cientifico: 'Cucurbita moschata', familia: 'Cucurbitaceae', genero: 'Cucurbita', nomes_populares: ['Abóbora', 'Jerimum', 'Moranga'], variedades: ['Cabotiá', 'Menina-brasileira', 'Japonesa', 'Pescoço'] },
  { nome_cientifico: 'Cucurbita pepo', familia: 'Cucurbitaceae', genero: 'Cucurbita', nomes_populares: ['Abobrinha'], variedades: ['Italiana', 'Menina-brasileira', 'Caserta'] },
  { nome_cientifico: 'Cucurbita maxima', familia: 'Cucurbitaceae', genero: 'Cucurbita', nomes_populares: ['Moranga', 'Abóbora-moranga'], variedades: ['Coroa', 'Exposição'] },
  { nome_cientifico: 'Sechium edule', familia: 'Cucurbitaceae', genero: 'Sechium', nomes_populares: ['Chuchu'] },
  { nome_cientifico: 'Solanum melongena', familia: 'Solanaceae', genero: 'Solanum', nomes_populares: ['Berinjela'], variedades: ['Comum', 'Japonesa'] },
  { nome_cientifico: 'Solanum tuberosum', familia: 'Solanaceae', genero: 'Solanum', nomes_populares: ['Batata', 'Batata-inglesa'], variedades: ['Ágata', 'Asterix', 'Monalisa', 'Baraka'] },
  { nome_cientifico: 'Ipomoea batatas', familia: 'Convolvulaceae', genero: 'Ipomoea', nomes_populares: ['Batata-doce'], variedades: ['Roxa', 'Branca', 'Amarela', 'Beauregard'] },
  { nome_cientifico: 'Manihot esculenta', familia: 'Euphorbiaceae', genero: 'Manihot', nomes_populares: ['Mandioca', 'Aipim', 'Macaxeira'], variedades: ['Branca', 'Amarela', 'Cacau'] },
  { nome_cientifico: 'Arracacia xanthorrhiza', familia: 'Apiaceae', genero: 'Arracacia', nomes_populares: ['Mandioquinha', 'Batata-baroa', 'Batata-salsa'] },
  { nome_cientifico: 'Dioscorea alata', familia: 'Dioscoreaceae', genero: 'Dioscorea', nomes_populares: ['Cará', 'Inhame'] },
  { nome_cientifico: 'Colocasia esculenta', familia: 'Araceae', genero: 'Colocasia', nomes_populares: ['Taro', 'Inhame', 'Inhame-coco'] },
  { nome_cientifico: 'Phaseolus vulgaris', familia: 'Fabaceae', genero: 'Phaseolus', nomes_populares: ['Feijão', 'Feijão-comum', 'Vagem'], variedades: ['Carioca', 'Preto', 'Vermelho', 'Branco', 'Jalo', 'Rajado'] },
  { nome_cientifico: 'Vigna unguiculata', familia: 'Fabaceae', genero: 'Vigna', nomes_populares: ['Feijão-caupi', 'Feijão-de-corda', 'Feijão-fradinho'] },
  { nome_cientifico: 'Pisum sativum', familia: 'Fabaceae', genero: 'Pisum', nomes_populares: ['Ervilha'], variedades: ['Torta', 'Comum'] },
  { nome_cientifico: 'Vicia faba', familia: 'Fabaceae', genero: 'Vicia', nomes_populares: ['Fava'] },
  { nome_cientifico: 'Cicer arietinum', familia: 'Fabaceae', genero: 'Cicer', nomes_populares: ['Grão-de-bico'] },
  { nome_cientifico: 'Lens culinaris', familia: 'Fabaceae', genero: 'Lens', nomes_populares: ['Lentilha'] },
  { nome_cientifico: 'Zea mays', familia: 'Poaceae', genero: 'Zea', nomes_populares: ['Milho'], variedades: ['Verde', 'Doce', 'Pipoca', 'Crioulo', 'Branco'] },
  { nome_cientifico: 'Abelmoschus esculentus', familia: 'Malvaceae', genero: 'Abelmoschus', nomes_populares: ['Quiabo'] },
  { nome_cientifico: 'Spinacia oleracea', familia: 'Amaranthaceae', genero: 'Spinacia', nomes_populares: ['Espinafre'] },
  { nome_cientifico: 'Eruca vesicaria', familia: 'Brassicaceae', genero: 'Eruca', nomes_populares: ['Rúcula'], variedades: ['Cultivada', 'Selvagem'] },
  { nome_cientifico: 'Raphanus sativus', familia: 'Brassicaceae', genero: 'Raphanus', nomes_populares: ['Rabanete'] },
  { nome_cientifico: 'Apium graveolens', familia: 'Apiaceae', genero: 'Apium', nomes_populares: ['Aipo', 'Salsão'] },
  { nome_cientifico: 'Cichorium endivia', familia: 'Asteraceae', genero: 'Cichorium', nomes_populares: ['Escarola', 'Chicória'] },
  { nome_cientifico: 'Cichorium intybus', familia: 'Asteraceae', genero: 'Cichorium', nomes_populares: ['Almeirão', 'Radite'] },
  { nome_cientifico: 'Cynara cardunculus', familia: 'Asteraceae', genero: 'Cynara', nomes_populares: ['Alcachofra'] },

  // ── Ervas, temperos e raízes aromáticas ────────────────────────────────────
  { nome_cientifico: 'Petroselinum crispum', familia: 'Apiaceae', genero: 'Petroselinum', nomes_populares: ['Salsa', 'Salsinha'], variedades: ['Lisa', 'Crespa'] },
  { nome_cientifico: 'Coriandrum sativum', familia: 'Apiaceae', genero: 'Coriandrum', nomes_populares: ['Coentro'] },
  { nome_cientifico: 'Foeniculum vulgare', familia: 'Apiaceae', genero: 'Foeniculum', nomes_populares: ['Erva-doce', 'Funcho'] },
  { nome_cientifico: 'Ocimum basilicum', familia: 'Lamiaceae', genero: 'Ocimum', nomes_populares: ['Manjericão'], variedades: ['Verde', 'Roxo', 'Grego'] },
  { nome_cientifico: 'Mentha spicata', familia: 'Lamiaceae', genero: 'Mentha', nomes_populares: ['Hortelã'] },
  { nome_cientifico: 'Salvia rosmarinus', familia: 'Lamiaceae', genero: 'Salvia', nomes_populares: ['Alecrim'] },
  { nome_cientifico: 'Salvia officinalis', familia: 'Lamiaceae', genero: 'Salvia', nomes_populares: ['Sálvia'] },
  { nome_cientifico: 'Origanum vulgare', familia: 'Lamiaceae', genero: 'Origanum', nomes_populares: ['Orégano'] },
  { nome_cientifico: 'Thymus vulgaris', familia: 'Lamiaceae', genero: 'Thymus', nomes_populares: ['Tomilho'] },
  { nome_cientifico: 'Laurus nobilis', familia: 'Lauraceae', genero: 'Laurus', nomes_populares: ['Louro', 'Loureiro'] },
  { nome_cientifico: 'Cymbopogon citratus', familia: 'Poaceae', genero: 'Cymbopogon', nomes_populares: ['Capim-santo', 'Capim-limão', 'Erva-cidreira'] },
  { nome_cientifico: 'Zingiber officinale', familia: 'Zingiberaceae', genero: 'Zingiber', nomes_populares: ['Gengibre'] },
  { nome_cientifico: 'Curcuma longa', familia: 'Zingiberaceae', genero: 'Curcuma', nomes_populares: ['Açafrão-da-terra', 'Cúrcuma'] },
  { nome_cientifico: 'Piper nigrum', familia: 'Piperaceae', genero: 'Piper', nomes_populares: ['Pimenta-do-reino'] },

  // ── Frutas ─────────────────────────────────────────────────────────────────
  { nome_cientifico: 'Musa paradisiaca', familia: 'Musaceae', genero: 'Musa', nomes_populares: ['Banana', 'Bananeira'], variedades: ['Prata', 'Nanica', 'Maçã', 'Ouro', 'da-Terra', 'Pacovan'] },
  { nome_cientifico: 'Carica papaya', familia: 'Caricaceae', genero: 'Carica', nomes_populares: ['Mamão'], variedades: ['Formosa', 'Havaí', 'Papaya'] },
  { nome_cientifico: 'Mangifera indica', familia: 'Anacardiaceae', genero: 'Mangifera', nomes_populares: ['Manga', 'Mangueira'], variedades: ['Tommy Atkins', 'Palmer', 'Espada', 'Rosa', 'Haden', 'Ubá'] },
  { nome_cientifico: 'Persea americana', familia: 'Lauraceae', genero: 'Persea', nomes_populares: ['Abacate'], variedades: ['Hass', 'Margarida', 'Breda', 'Fortuna', 'Quintal'] },
  { nome_cientifico: 'Citrus sinensis', familia: 'Rutaceae', genero: 'Citrus', nomes_populares: ['Laranja', 'Laranjeira'], variedades: ['Pera', 'Bahia', 'Lima', 'Seleta', 'Natal', 'Valência'] },
  { nome_cientifico: 'Citrus limon', familia: 'Rutaceae', genero: 'Citrus', nomes_populares: ['Limão', 'Limão-siciliano'], variedades: ['Siciliano'] },
  { nome_cientifico: 'Citrus latifolia', familia: 'Rutaceae', genero: 'Citrus', nomes_populares: ['Limão-taiti'], variedades: ['Taiti'] },
  { nome_cientifico: 'Citrus aurantiifolia', familia: 'Rutaceae', genero: 'Citrus', nomes_populares: ['Limão-galego', 'Lima-da-pérsia'] },
  { nome_cientifico: 'Citrus reticulata', familia: 'Rutaceae', genero: 'Citrus', nomes_populares: ['Tangerina', 'Mexerica', 'Bergamota', 'Poncã'], variedades: ['Poncã', 'Murcote', 'Cravo'] },
  { nome_cientifico: 'Malus domestica', familia: 'Rosaceae', genero: 'Malus', nomes_populares: ['Maçã', 'Macieira'], variedades: ['Gala', 'Fuji', 'Eva'] },
  { nome_cientifico: 'Fragaria ananassa', familia: 'Rosaceae', genero: 'Fragaria', nomes_populares: ['Morango'], variedades: ['Albion', 'Camarosa', 'San Andreas'] },
  { nome_cientifico: 'Prunus persica', familia: 'Rosaceae', genero: 'Prunus', nomes_populares: ['Pêssego', 'Pessegueiro'] },
  { nome_cientifico: 'Prunus domestica', familia: 'Rosaceae', genero: 'Prunus', nomes_populares: ['Ameixa'] },
  { nome_cientifico: 'Pyrus communis', familia: 'Rosaceae', genero: 'Pyrus', nomes_populares: ['Pera', 'Pereira'], variedades: ['Williams', 'Packham'] },
  { nome_cientifico: 'Ananas comosus', familia: 'Bromeliaceae', genero: 'Ananas', nomes_populares: ['Abacaxi', 'Ananás'], variedades: ['Pérola', 'Smooth Cayenne', 'Vitória'] },
  { nome_cientifico: 'Psidium guajava', familia: 'Myrtaceae', genero: 'Psidium', nomes_populares: ['Goiaba', 'Goiabeira'], variedades: ['Vermelha', 'Branca', 'Paluma'] },
  { nome_cientifico: 'Passiflora edulis', familia: 'Passifloraceae', genero: 'Passiflora', nomes_populares: ['Maracujá', 'Maracujá-azedo'], variedades: ['Amarelo', 'Roxo'] },
  { nome_cientifico: 'Vitis vinifera', familia: 'Vitaceae', genero: 'Vitis', nomes_populares: ['Uva', 'Videira', 'Parreira'], variedades: ['Itália', 'Niágara', 'Rubi', 'Thompson', 'Isabel', 'Benitaka'] },
  { nome_cientifico: 'Anacardium occidentale', familia: 'Anacardiaceae', genero: 'Anacardium', nomes_populares: ['Caju', 'Cajueiro'] },
  { nome_cientifico: 'Citrullus lanatus', familia: 'Cucurbitaceae', genero: 'Citrullus', nomes_populares: ['Melancia'], variedades: ['Crimson Sweet', 'Charleston Gray'] },
  { nome_cientifico: 'Cucumis melo', familia: 'Cucurbitaceae', genero: 'Cucumis', nomes_populares: ['Melão'], variedades: ['Amarelo', 'Cantaloupe', 'Pele-de-sapo', 'Gália'] },
  { nome_cientifico: 'Eugenia uniflora', familia: 'Myrtaceae', genero: 'Eugenia', nomes_populares: ['Pitanga', 'Pitangueira'] },
  { nome_cientifico: 'Plinia cauliflora', familia: 'Myrtaceae', genero: 'Plinia', nomes_populares: ['Jabuticaba', 'Jabuticabeira'] },
  { nome_cientifico: 'Annona squamosa', familia: 'Annonaceae', genero: 'Annona', nomes_populares: ['Pinha', 'Fruta-do-conde', 'Ata'] },
  { nome_cientifico: 'Annona muricata', familia: 'Annonaceae', genero: 'Annona', nomes_populares: ['Graviola'] },
  { nome_cientifico: 'Spondias tuberosa', familia: 'Anacardiaceae', genero: 'Spondias', nomes_populares: ['Umbu', 'Imbu'] },
  { nome_cientifico: 'Spondias mombin', familia: 'Anacardiaceae', genero: 'Spondias', nomes_populares: ['Cajá', 'Taperebá'] },
  { nome_cientifico: 'Malpighia emarginata', familia: 'Malpighiaceae', genero: 'Malpighia', nomes_populares: ['Acerola'] },
  { nome_cientifico: 'Averrhoa carambola', familia: 'Oxalidaceae', genero: 'Averrhoa', nomes_populares: ['Carambola'] },
  { nome_cientifico: 'Diospyros kaki', familia: 'Ebenaceae', genero: 'Diospyros', nomes_populares: ['Caqui'], variedades: ['Fuyu', 'Rama Forte', 'Giombo'] },
  { nome_cientifico: 'Ficus carica', familia: 'Moraceae', genero: 'Ficus', nomes_populares: ['Figo', 'Figueira'], variedades: ['Roxo-de-Valinhos'] },
  { nome_cientifico: 'Morus nigra', familia: 'Moraceae', genero: 'Morus', nomes_populares: ['Amora', 'Amoreira'] },
  { nome_cientifico: 'Punica granatum', familia: 'Lythraceae', genero: 'Punica', nomes_populares: ['Romã', 'Romãzeira'] },
  { nome_cientifico: 'Hylocereus undatus', familia: 'Cactaceae', genero: 'Hylocereus', nomes_populares: ['Pitaya', 'Fruta-do-dragão'] },
  { nome_cientifico: 'Actinidia deliciosa', familia: 'Actinidiaceae', genero: 'Actinidia', nomes_populares: ['Kiwi'] },
  { nome_cientifico: 'Cocos nucifera', familia: 'Arecaceae', genero: 'Cocos', nomes_populares: ['Coco', 'Coqueiro'], variedades: ['Anão', 'Gigante'] },
  { nome_cientifico: 'Euterpe oleracea', familia: 'Arecaceae', genero: 'Euterpe', nomes_populares: ['Açaí', 'Açaizeiro'] },
  { nome_cientifico: 'Theobroma cacao', familia: 'Malvaceae', genero: 'Theobroma', nomes_populares: ['Cacau', 'Cacaueiro'] },
  { nome_cientifico: 'Theobroma grandiflorum', familia: 'Malvaceae', genero: 'Theobroma', nomes_populares: ['Cupuaçu', 'Cupuaçuzeiro'] },
  { nome_cientifico: 'Artocarpus heterophyllus', familia: 'Moraceae', genero: 'Artocarpus', nomes_populares: ['Jaca', 'Jaqueira'] },
  { nome_cientifico: 'Tamarindus indica', familia: 'Fabaceae', genero: 'Tamarindus', nomes_populares: ['Tamarindo'] },

  // ── Grãos, oleaginosas e culturas de campo ─────────────────────────────────
  { nome_cientifico: 'Glycine max', familia: 'Fabaceae', genero: 'Glycine', nomes_populares: ['Soja'] },
  { nome_cientifico: 'Oryza sativa', familia: 'Poaceae', genero: 'Oryza', nomes_populares: ['Arroz'], variedades: ['Agulhinha', 'Cateto', 'Vermelho', 'Negro', 'Arbório'] },
  { nome_cientifico: 'Triticum aestivum', familia: 'Poaceae', genero: 'Triticum', nomes_populares: ['Trigo'] },
  { nome_cientifico: 'Zea mays var. saccharata', familia: 'Poaceae', genero: 'Zea', nomes_populares: ['Milho-doce'] },
  { nome_cientifico: 'Sorghum bicolor', familia: 'Poaceae', genero: 'Sorghum', nomes_populares: ['Sorgo'] },
  { nome_cientifico: 'Avena sativa', familia: 'Poaceae', genero: 'Avena', nomes_populares: ['Aveia'] },
  { nome_cientifico: 'Hordeum vulgare', familia: 'Poaceae', genero: 'Hordeum', nomes_populares: ['Cevada'] },
  { nome_cientifico: 'Arachis hypogaea', familia: 'Fabaceae', genero: 'Arachis', nomes_populares: ['Amendoim'] },
  { nome_cientifico: 'Helianthus annuus', familia: 'Asteraceae', genero: 'Helianthus', nomes_populares: ['Girassol'] },
  { nome_cientifico: 'Sesamum indicum', familia: 'Pedaliaceae', genero: 'Sesamum', nomes_populares: ['Gergelim'] },
  { nome_cientifico: 'Coffea arabica', familia: 'Rubiaceae', genero: 'Coffea', nomes_populares: ['Café', 'Cafeeiro'], variedades: ['Catuaí', 'Mundo Novo', 'Bourbon', 'Catucaí', 'Acaiá'] },
  { nome_cientifico: 'Saccharum officinarum', familia: 'Poaceae', genero: 'Saccharum', nomes_populares: ['Cana-de-açúcar'] },
];

async function main() {
  // Make sure the attribution user exists (criacao_das_tabelas.sql seeds it).
  const system = await prisma.usuario.findUnique({
    where: { id: SYSTEM_USER_ID },
    select: { id: true },
  });
  if (!system) {
    console.error(
      `\n❌  System user ${SYSTEM_USER_ID} not found.\n` +
      '    Run the SEED section of criacao_das_tabelas.sql first.\n',
    );
    process.exit(1);
  }

  let especiesCriadas = 0;
  let nomesAdicionados = 0;
  let variedadesCriadas = 0;
  let totalVariedades = 0;
  let zarcVinculadas = 0;
  let zarcIgnoradas = 0;

  // Which ZARC crop codes actually exist (empty if the data hasn't been imported).
  const zarcCodeRows = await prisma.zarcRecomendacao
    .findMany({ distinct: ['zarc_crop_code'], select: { zarc_crop_code: true } })
    .catch(() => [] as { zarc_crop_code: string }[]);
  const zarcCodesPresentes = new Set(zarcCodeRows.map((r) => r.zarc_crop_code));
  const zarcImportado = zarcCodesPresentes.size > 0;

  for (const esp of ESPECIES) {
    // Was this species already in the catalog before we touched it?
    const preExisting = await prisma.especie.findFirst({
      where: { nome_cientifico: { equals: esp.nome_cientifico, mode: 'insensitive' } },
      select: { id: true },
    });

    let especieId = preExisting?.id ?? null;
    if (!preExisting) especiesCriadas++;

    // Create the especie (first name) + attach the synonyms.
    for (const nomePopular of esp.nomes_populares) {
      try {
        const before = especieId
          ? await prisma.especieNomePopular.count({
              where: { especie_id: especieId, nome_popular: { equals: nomePopular, mode: 'insensitive' } },
            })
          : 0;
        const created = await EspecieService.create(SYSTEM_USER_ID, {
          nome_cientifico: esp.nome_cientifico,
          nome_popular: nomePopular,
          familia: esp.familia,
          genero: esp.genero,
        });
        especieId = created.id;
        if (before === 0) nomesAdicionados++;
      } catch (e) {
        console.warn(`[seed-especies] Skipped "${esp.nome_cientifico}" / "${nomePopular}":`,
          e instanceof Error ? e.message : e);
      }
    }

    // Seed the common varieties for this species.
    if (especieId && esp.variedades?.length) {
      for (const variedade of esp.variedades) {
        totalVariedades++;
        try {
          const before = await prisma.variedade.count({
            where: { especie_id: especieId, nome: { equals: variedade, mode: 'insensitive' }, banned: false },
          });
          await VariedadeService.create(SYSTEM_USER_ID, {
            especie_id: especieId,
            nome: variedade,
            is_crioula: false,
          });
          if (before === 0) variedadesCriadas++;
        } catch (e) {
          console.warn(`[seed-especies] Skipped variedade "${esp.nome_cientifico}" / "${variedade}":`,
            e instanceof Error ? e.message : e);
        }
      }
    }

    // Link the espécie to its ZARC crop code (for the risk-over-the-year graph).
    const zarcCode = ZARC_CROP_BY_SCIENTIFIC[esp.nome_cientifico];
    if (especieId && zarcCode) {
      if (!zarcImportado || zarcCodesPresentes.has(zarcCode)) {
        try {
          await prisma.especie.update({
            where: { id: especieId },
            data: { zarc_crop_code: zarcCode },
          });
          zarcVinculadas++;
        } catch (e) {
          console.warn(`[seed-especies] Falha ao vincular ZARC "${esp.nome_cientifico}" → "${zarcCode}":`,
            e instanceof Error ? e.message : e);
        }
      } else {
        zarcIgnoradas++;
      }
    }
  }

  console.log('\n✅  Catálogo de espécies populado:');
  console.log(`    espécies criadas          : ${especiesCriadas}`);
  console.log(`    nomes populares somados   : ${nomesAdicionados}`);
  console.log(`    variedades criadas        : ${variedadesCriadas}`);
  console.log(`    espécies vinculadas ao ZARC: ${zarcVinculadas}`);
  console.log(`    total de espécies na lista: ${ESPECIES.length}`);
  console.log(`    total de variedades na lista: ${totalVariedades}`);
  if (!zarcImportado) {
    console.log(
      '\n⚠️  Dados ZARC não importados — os códigos de cultura foram aplicados sem\n' +
      '    verificação. Importe a Tábua de Risco (import-zarc.ts) e, se necessário,\n' +
      '    rode `npm run map:zarc` para reconciliar.',
    );
  } else if (zarcIgnoradas > 0) {
    console.log(
      `\nℹ️  ${zarcIgnoradas} espécie(s) com código ZARC candidato ausente da Tábua de\n` +
      '    Risco importada não foram vinculadas (evita link pendente).',
    );
  }
  console.log('');
}

main()
  .catch((err) => {
    console.error('[seed-especies] Fatal error:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
