/**
 * seed-migracao-grupo.ts — dados da jornada D12 (docs/JORNADAS_A_PERCORRER.md):
 * "um grupo que começou como conta de pessoa e migra para o grupo depois de
 * meses". Semeia o ANTES; a jornada percorre a migração na tela.
 *
 *   docker exec -w /repo/API api npx ts-node --transpile-only scripts/seed-migracao-grupo.ts
 *   (fora do container: npx ts-node scripts/seed-migracao-grupo.ts --env docker)
 *
 * O que entra (idempotente — re-rodar conserta o que faltar e não duplica):
 *   • Rosa do Sítio — a pessoa que "representa" o grupo e vendeu em nome
 *     próprio o ano inteiro: vendedora aprovada, identidade aprovada, Pix,
 *     endereço em Londrina, retirada no local e entrega local (Londrina e
 *     Cambé). Produção pessoal: alface e mandioca (plantio + colheita, com
 *     gastos), farinha de mandioca (produto artesanal com fabricação). Três
 *     anúncios ligados à produção. Vendas ao Pedro espalhadas de março a
 *     setembro (entregues, uma avaliada) + duas EM ANDAMENTO hoje — uma paga
 *     e não entregue, outra aguardando o pagamento — porque é assim que o
 *     grupo vai estar no dia em que migrar. Horas trabalhadas com horário
 *     (as barras de 24h de Minhas finanças) e uma atividade avulsa "Feira de
 *     sábado" com gasto — que NÃO migra (a migração leva produção e anúncios).
 *   • Tião Membro — só a conta, sem grupo e sem identidade: é quem a Rosa vai
 *     convidar; ele passa por D4 (identidade) dentro desta jornada.
 *   • Pedro Comprador (pedro.buyer@example.com, do seed-marketplace) é o
 *     cliente — precisa existir.
 *
 * O grupo NÃO é criado aqui: criar o grupo é o primeiro passo da jornada.
 * Senha de todas as contas de teste: Senha123!
 */
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import bcrypt from 'bcrypt';

if (!process.env.DATABASE_URL) {
    const envFlag = process.argv.includes('--env') ? process.argv[process.argv.indexOf('--env') + 1] : null;
    const envFile = !envFlag ? '.env.test' : envFlag === 'prod' ? '.env' : `.env.${envFlag.replace(/^\.env\.?/, '')}`;
    const envPath = path.resolve(__dirname, '..', envFile);
    if (!fs.existsSync(envPath)) { console.error(`${envFile} não encontrado`); process.exit(1); }
    dotenv.config({ path: envPath });
    const url = process.env.DATABASE_URL;
    if (url && url.includes('database:5432') && !fs.existsSync('/.dockerenv')) {
        process.env.DATABASE_URL = url.replace('database:5432', 'localhost:5432');
    }
}

import { prisma } from '../src/prismaClient';
import { TermsService } from '../src/services/user/termsService';
import { ProdutoArtesanalService } from '../src/services/produtoArtesanal/produtoArtesanalService';
import { AtividadeService } from '../src/services/atividade/atividadeService';
import { ProdutoVendaService } from '../src/services/marketplace/produtoVendaService';
import { CompraService } from '../src/services/marketplace/compraService';
import { AvaliacaoService } from '../src/services/marketplace/avaliacaoService';
import { GastoService } from '../src/services/gasto/gastoService';

const PASS = 'Senha123!';
const ROSA = {
    email: 'rosa.representante@migracao.example.com', slug: 'rosa-do-sitio',
    nome: 'Rosa do Sítio (representa o grupo)',
    bio: 'Vendo o que a gente planta no sítio — alface, mandioca e a farinha da casa. Por enquanto a conta é minha; o grupo vem depois.',
    cpf: '60413521958',
};
const TIAO = {
    email: 'tiao.membro@migracao.example.com', slug: 'tiao-membro',
    nome: 'Tião Membro (sem grupo)',
    bio: 'Planto com a Rosa. Ainda não tenho grupo nenhum aqui.',
};
const PEDRO = 'pedro.buyer@example.com';
const LONDRINA = { localidade: 'Londrina', uf: 'PR', ibge: '4113700' };
const CAMBE = { cidade: 'Cambé', uf: 'PR', ibge: '4103701' };

const log = (m: string) => console.log(`  ${m}`);

function svgDataUri(emoji: string, cor: string): string {
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 60 40'><rect width='60' height='40' fill='#${cor}'/><text x='30' y='27' font-size='18' text-anchor='middle'>${emoji}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}
async function imagem(uploaderId: string, emoji: string, cor = '40916c'): Promise<string> {
    const img = await prisma.imagem.create({ data: { imagem_url: svgDataUri(emoji, cor), uploaded_by: uploaderId } });
    return img.id;
}

// ─── Contas ──────────────────────────────────────────────────────────────────
async function ensureUsuario(u: { email: string; slug: string; nome: string; bio: string }): Promise<string> {
    let row = await prisma.usuario.findUnique({ where: { email: u.email }, select: { id: true } });
    const novo = !row;
    if (!row) {
        row = await prisma.usuario.create({ data: { email: u.email, email_validado: true, username_slug: u.slug, perfil_publico: true }, select: { id: true } });
    }
    const id = row.id;
    if (!(await prisma.usuarioPassword.findFirst({ where: { usuario_id: id }, select: { id: true } }))) {
        await prisma.usuarioPassword.create({ data: { usuario_id: id, senha_hash: await bcrypt.hash(PASS, 10), created_by: id } });
    }
    if (!(await prisma.usuarioNome.findFirst({ where: { usuario_id: id }, select: { usuario_id: true } }))) {
        await prisma.usuarioNome.create({ data: { usuario_id: id, nome: u.nome } });
    }
    if (!(await prisma.usuarioBio.findFirst({ where: { usuario_id: id }, select: { id: true } }))) {
        await prisma.usuarioBio.create({ data: { usuario_id: id, bio: u.bio } });
    }
    // Comprar/vender combina a entrega pelo WhatsApp — número fictício, privado.
    if (!(await prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: id, deleted_at: null }, select: { id: true } }))) {
        const sufixo = String(Math.abs([...u.email].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) | 0, 7))).padStart(8, '0').slice(-8);
        await prisma.usuarioWhatsapp.create({ data: { usuario_id: id, whatsapp_number: `439${sufixo}`, publico: false, added_by: id } });
    }
    const [termos, politica] = await Promise.all([TermsService.getLatestTermos(), TermsService.getLatestPolitica()]);
    const status = await TermsService.getUserConsentStatus(id);
    if (termos && status.termos.required) await TermsService.signTermos(id, termos.id);
    if (politica && status.politica.required) await TermsService.signPolitica(id, politica.id);
    log(`${novo ? '+' : '='} ${u.email} (@${u.slug})`);
    return id;
}

/** Vendedora pronta para vender em nome próprio — e para agir por um grupo (identidade). */
async function habilitarRosa(id: string): Promise<void> {
    if (!(await prisma.usuarioVendedorAutorizacao.findFirst({ where: { usuario_id: id, status: 'aprovada' }, select: { id: true } }))) {
        await prisma.usuarioVendedorAutorizacao.create({
            data: { usuario_id: id, status: 'aprovada', reviewed_at: new Date(), observacao: 'Cadastro de vendedora semeado (seed-migracao-grupo).' },
        });
        log('+ autorização de venda (pessoal) aprovada');
    }
    const u = await prisma.usuario.findUnique({ where: { id }, select: { cpf: true, pix_key: true, entrega_local_valor: true, perfil_fiscal_em: true } });
    const patch: Record<string, unknown> = { retirada_local: true, envio_correios: false };
    // Cadastro fiscal respondido ("nenhum destes" — pessoa física): anunciar exige.
    if (!u?.perfil_fiscal_em) patch.perfil_fiscal_em = new Date();
    if (!u?.cpf) patch.cpf = ROSA.cpf;
    if (!u?.pix_key) { patch.pix_key = ROSA.cpf; patch.pix_key_type = 'cpf'; }
    if (u?.entrega_local_valor == null) patch.entrega_local_valor = 5;
    await prisma.usuario.update({ where: { id }, data: patch });

    // Endereço em Londrina: é a origem da área atendida (retirada e entrega local).
    const logradouro = 'Estrada do Sítio Boa Vista, km 3';
    if (!(await prisma.usuarioEndereco.findFirst({ where: { usuario_id: id, endereco: { logradouro } }, select: { endereco_id: true } }))) {
        const e = await prisma.endereco.create({ data: { cep: '86055-000', logradouro, bairro: 'Zona Rural', localidade: LONDRINA.localidade, uf: LONDRINA.uf, ibge_code: LONDRINA.ibge, created_by: id } });
        await prisma.usuarioEndereco.create({ data: { usuario_id: id, endereco_id: e.id, modified_by: id, modification_type: 'CREATE' } });
        log('+ endereço (Londrina)');
    }
    if ((await prisma.entregaLocalCidade.count({ where: { usuario_id: id } })) === 0) {
        await prisma.entregaLocalCidade.createMany({ data: [
            { usuario_id: id, cidade: LONDRINA.localidade, uf: LONDRINA.uf, ibge_code: LONDRINA.ibge },
            { usuario_id: id, cidade: CAMBE.cidade, uf: CAMBE.uf, ibge_code: CAMBE.ibge },
        ] });
        log('+ cidades de entrega: Londrina, Cambé');
    }
    // Identidade aprovada: migrar para um grupo exige (IdentidadeService.exigirAprovada).
    const ident = await prisma.usuarioIdentidade.findUnique({ where: { usuario_id: id }, select: { status: true } });
    if (!ident) {
        await prisma.usuarioIdentidade.create({ data: { usuario_id: id, imagem_id: await imagem(id, '🪪', '6b705c'), status: 'aprovada', reviewed_at: new Date() } });
        log('+ identidade aprovada');
    } else if (ident.status !== 'aprovada') {
        await prisma.usuarioIdentidade.update({ where: { usuario_id: id }, data: { status: 'aprovada', reviewed_at: new Date(), rejection_reason: null } });
        log('~ identidade marcada como aprovada');
    }
}

// ─── Produção ────────────────────────────────────────────────────────────────
async function gasto(userId: string, produtoId: string, nome: string, valor: number, data: string, descricao?: string) {
    // Lançamento manual no card do PRODUTO de produção (D75, 2026-10-31: gasto
    // não se liga a plantio/colheita/fabricação); o lançamento não tem campo
    // de descrição à parte — vai no nome.
    await GastoService.addAtividade(userId, {
        tipo: 'gasto', nome: descricao ? `${nome} (${descricao})` : nome, valor,
        data_atividade: data, produto_artesanal_id: produtoId,
    });
}

interface Planta { planta: string; descricao: string; emoji: string; plantio: string; colheita: string; quantidade: number }
async function ensurePlanta(rosa: string, p: Planta): Promise<{ plantaId: string; atividades: string[] } | null> {
    const existe = await prisma.produtoArtesanalNome.findFirst({ where: { nome: p.planta, produto_artesanal: { created_by: rosa } }, select: { produto_artesanal_id: true } });
    if (existe) { log(`= ${p.planta} (já existe)`); return null; }
    // 2026-11-05: a planta e a espécie saíram — o cultivo é um produto.
    const planta: { id: string } = await ProdutoArtesanalService.create(rosa, { nome: p.planta, descricao: p.descricao });
    const plantio = await AtividadeService.create(rosa, {
        tipo: 'producao', subtipo: 'plantio', produto_artesanal_id: planta.id, data: p.plantio,
        descricao: 'Plantio no sítio, canteiro próprio.', imagem_ids: [await imagem(rosa, '🌱')],
    } as any);
    await gasto(rosa, planta.id, 'Sementes / mudas', 38, p.plantio);
    await gasto(rosa, planta.id, 'Adubo orgânico', 60, p.plantio, 'esterco curtido e calcário');
    const colheita = await AtividadeService.create(rosa, {
        tipo: 'producao', subtipo: 'colheita', produto_artesanal_id: planta.id, data: p.colheita, quantidade: p.quantidade,
        descricao: 'Colheita para a venda da semana.', imagem_ids: [await imagem(rosa, p.emoji, '7f5539')],
    } as any);
    await gasto(rosa, planta.id, 'Embalagem', 24.5, p.colheita);
    log(`+ ${p.planta}: plantio ${p.plantio}, colheita ${p.colheita}, 3 gastos`);
    return { plantaId: planta.id, atividades: [plantio.id, colheita.id] };
}

async function ensureAnuncio(rosa: string, titulo: string, descricao: string, emoji: string, unidade: string, preco: number, atividades: string[]): Promise<string> {
    const existe = await prisma.produtoTitulo.findFirst({ where: { titulo, produto: { usuario_vendedor_id: rosa, grupo_vendedor_id: null } }, select: { produto_id: true } });
    if (existe) { log(`= anúncio "${titulo}" (já existe)`); return existe.produto_id; }
    const produto = await ProdutoVendaService.create(rosa, {
        titulo, descricao, imagem_ids: [await imagem(rosa, emoji, '2d6a4f')], compliance_attested: true,
        unidades_tipo: [{ unidade, quantidade_por_unidade: 1, preco, quantidade_inicial: 60 }],
    } as any);
    if (atividades.length) await ProdutoVendaService.update(produto.id, rosa, { atividade_ids: atividades } as any);
    log(`+ anúncio "${titulo}" (${atividades.length} atividade[s] de proveniência)`);
    return produto.id;
}

// ─── Vendas ──────────────────────────────────────────────────────────────────
type Alvo = 'pending' | 'pago' | 'entregue';
async function venda(pedro: string, rosa: string, produtoId: string, qtd: number, alvo: Alvo, dia: string | null, avaliar = false) {
    // Idempotente por (anúncio, quantidade): a mesma venda não nasce duas vezes;
    // re-rodar só garante a data recuada.
    let compraId = (await prisma.compra.findFirst({
        where: { usuario_comprador_id: pedro, itens: { some: { quantidade: qtd, tipo: { produto_id: produtoId } } } },
        select: { id: true },
    }))?.id ?? null;
    const nova = !compraId;
    if (!compraId) {
        const tipo = await prisma.produtoUnidadeTipo.findFirst({ where: { produto_id: produtoId, deleted_at: null }, orderBy: { created_at: 'asc' }, select: { id: true } });
        const end = await prisma.usuarioEndereco.findFirst({ where: { usuario_id: pedro, modification_type: { not: 'DELETE' } }, orderBy: { timestamp: 'desc' }, select: { endereco_id: true } });
        if (!tipo || !end) throw new Error('Pedro sem endereço ou anúncio sem variante');
        const compra = await CompraService.create(pedro, { produto_unidade_tipo_id: tipo.id, quantidade: qtd, endereco_id: end.endereco_id, frete_metodo: null });
        const id = String(compra.id);
        compraId = id;
        if (alvo !== 'pending') {
            await CompraService.confirmarPagamento(id, rosa);
            if (alvo === 'entregue') {
                await CompraService.marcarSeparado(id, rosa);
                await CompraService.marcarConferido(id, rosa);
                await CompraService.marcarEntregue(id, rosa, null, null);
            }
        }
        if (avaliar) await AvaliacaoService.rate(pedro, { produto_id: produtoId, nota: 5 });
    }
    if (!compraId) throw new Error('compra sem id');
    if (dia) {
        // Recua a venda no tempo: "o ano em que o grupo vendeu como pessoa".
        const d = new Date(`${dia}T13:00:00.000Z`);
        await prisma.compra.update({ where: { id: compraId }, data: { timestamp: d, ...(alvo !== 'pending' ? { paid_at: d } : {}) } });
        await prisma.pagamentoPix.updateMany({ where: { compra_id: compraId }, data: { created_at: d, ...(alvo !== 'pending' ? { paid_at: d } : {}) } });
    }
    log(`${nova ? '+' : '='} venda x${qtd} [${alvo}]${dia ? ` em ${dia}` : ' (hoje)'}${avaliar && nova ? ' + avaliação' : ''}`);
}

// ─── Horas e avulsa ──────────────────────────────────────────────────────────
async function horas(rosa: string, alvo: { produto_artesanal_id?: string | null }, dia: string, ini: string, fim: string, nota: string) {
    await GastoService.addHoras(rosa, { hora_inicio: ini, hora_fim: fim, data_trabalho: dia, nota, ...alvo });
}

async function main() {
    console.log('seed-migracao-grupo — o ANTES da jornada D12\n');
    const pedroRow = await prisma.usuario.findUnique({ where: { email: PEDRO }, select: { id: true } });
    if (!pedroRow) { console.error(`Falta o comprador ${PEDRO} — rode o seed-marketplace antes.`); process.exit(1); }
    const pedro = pedroRow.id;

    console.log('Contas');
    const rosa = await ensureUsuario(ROSA);
    await habilitarRosa(rosa);
    await ensureUsuario(TIAO);

    console.log('\nProdução da Rosa (pessoal)');
    const alface = await ensurePlanta(rosa, { planta: 'Alface do Sítio', descricao: 'Alface crespa plantada em canteiro suspenso, sem veneno.', emoji: '🥬', plantio: '2026-01-12', colheita: '2026-03-01', quantidade: 120 });
    const mandioca = await ensurePlanta(rosa, { planta: 'Mandioca do Sítio', descricao: 'Mandioca mansa, rama da própria roça.', emoji: '🍠', plantio: '2025-11-20', colheita: '2026-07-10', quantidade: 80 });

    let farinhaPaId: string;
    let farinhaAtivs: string[] = [];
    const farinhaExiste = await prisma.produtoArtesanalNome.findFirst({ where: { nome: 'Farinha de mandioca do Sítio', produto_artesanal: { created_by: rosa } }, select: { produto_artesanal_id: true } });
    if (farinhaExiste) { farinhaPaId = farinhaExiste.produto_artesanal_id; log('= Farinha de mandioca do Sítio (já existe)'); }
    else {
        const pa: { id: string } = await ProdutoArtesanalService.create(rosa, { nome: 'Farinha de mandioca do Sítio', descricao: 'Farinha torrada na casa de farinha do sítio.', imagem_ids: [await imagem(rosa, '🌾', '9c6644')] } as any);
        farinhaPaId = pa.id;
        const fab = await AtividadeService.create(rosa, { tipo: 'producao', subtipo: 'fabricacao', produto_artesanal_id: pa.id, data: '2026-08-02', quantidade: 40, descricao: 'Ralar, prensar e torrar a mandioca da colheita de julho.',
            // Produção sem foto não se vincula a anúncio (2026-11-29).
            imagem_ids: [await imagem(rosa, '🌾', '9c6644')] } as any);
        await gasto(rosa, pa.id, 'Lenha e gás', 70, '2026-08-02');
        await gasto(rosa, pa.id, 'Sacos de 500 g', 32, '2026-08-03');
        farinhaAtivs = [fab.id];
        log('+ Farinha de mandioca do Sítio: fabricação 2026-08-02, 2 gastos');
    }

    console.log('\nAnúncios (pessoais)');
    const anAlface = await ensureAnuncio(rosa, 'Alface crespa do sítio — maço', 'Colhida de manhã, sem veneno. Retirada no sítio ou entrega em Londrina e Cambé.', '🥬', 'maço', 6, alface?.atividades ?? []);
    const anMandioca = await ensureAnuncio(rosa, 'Mandioca descascada — 1 kg', 'Mandioca mansa, já descascada e embalada.', '🍠', 'kg', 9, mandioca?.atividades ?? []);
    const anFarinha = await ensureAnuncio(rosa, 'Farinha de mandioca — 500 g', 'Farinha torrada na casa de farinha do sítio.', '🌾', 'pacote', 14, farinhaAtivs);

    console.log('\nVendas ao Pedro');
    await venda(pedro, rosa, anAlface, 5, 'entregue', '2026-03-14');
    await venda(pedro, rosa, anAlface, 3, 'entregue', '2026-06-06');
    await venda(pedro, rosa, anMandioca, 2, 'entregue', '2026-08-15', true);
    await venda(pedro, rosa, anFarinha, 2, 'entregue', '2026-09-12');
    // Em andamento no dia da migração:
    await venda(pedro, rosa, anAlface, 4, 'pago', null);
    await venda(pedro, rosa, anFarinha, 1, 'pending', null);

    console.log('\nHoras trabalhadas (com horário) e atividade avulsa');
    const jaHoras = await prisma.trabalhoRegistro.count({ where: { created_by: rosa } });
    if (jaHoras) log(`= ${jaHoras} registro[s] de horas já existem`);
    else {
        const esp = { produto_artesanal_id: alface?.plantaId ?? (await prisma.produtoArtesanal.findFirst({ where: { created_by: rosa, produto_nomes: { some: { nome: 'Alface do Sítio' } } }, select: { id: true } }))?.id ?? null };
        const pa = { produto_artesanal_id: farinhaPaId };
        const ontem = new Date(); ontem.setDate(ontem.getDate() - 1);
        const ontemIso = ontem.toISOString().slice(0, 10);
        if (esp.produto_artesanal_id) {
            await horas(rosa, esp, '2026-01-12', '06:00', '09:30', 'plantio');
            await horas(rosa, esp, '2026-03-01', '05:30', '08:00', 'colheita');
            await horas(rosa, esp, '2026-06-05', '06:00', '08:00', 'colheita e embalagem');
            await horas(rosa, esp, ontemIso, '06:00', '08:30', 'colheita para o pedido do Pedro');
        }
        await horas(rosa, pa, '2026-08-02', '13:00', '17:00', 'torrar a farinha');
        await horas(rosa, pa, '2026-09-10', '07:00', '10:00', 'ensacar');
        log('+ 6 registros de horas com início e fim');
    }
    const avulsa = await prisma.atividadeAvulsa.findFirst({ where: { nome: { equals: 'Feira de sábado', mode: 'insensitive' }, created_by: rosa, grupo_id: null, deleted: false }, select: { id: true } });
    if (avulsa) log('= atividade avulsa "Feira de sábado" (já existe)');
    else {
        await GastoService.createAtividadeAvulsa(rosa, { nome: 'Feira de sábado' });
        log('+ atividade avulsa "Feira de sábado" (fica pessoal: a migração não leva avulsas)');
    }

    console.log(`\nPronto.\n  Rosa:  ${ROSA.email}  senha ${PASS}  @${ROSA.slug}\n  Tião:  ${TIAO.email}  senha ${PASS}  @${TIAO.slug}\n  Pedro: ${PEDRO}  senha ${PASS}\nRoteiro: docs/ROTEIRO_MIGRACAO_PESSOA_PARA_GRUPO.md`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
