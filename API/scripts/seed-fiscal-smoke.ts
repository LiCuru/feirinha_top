/**
 * seed-fiscal-smoke.ts — dados para o SMOKE TEST da sprint fiscal + compra em
 * nome do grupo (docs/SMOKE_TEST_FISCAL_E_COMPRA_POR_GRUPO.md).
 *
 * Depende de seed-marketplace + seed-acessos-teste (os mesmos usuários de
 * docs/RELATORIO_ACESSOS_GRUPO.md). Não cria anúncios: só dá a cada vendedor
 * e grupo existente um PERFIL FISCAL diferente, dá CNPJ aos dois grupos, e
 * adiciona três pessoas à Rede de Sementes Crioulas (o grupo COMPRADOR) com
 * os grants de `compras`:
 *
 *   Vendedores (quem emite a nota):
 *     maria.seller  → "nenhum"  (nao_contribuinte — informal; nunca trava)
 *     jose.seller   → MEI       (mei_dispensado_pf — trava só se Correios,
 *                                comprador CNPJ ou comprador pediu nota)
 *     ana.seller    → produtor com IE (produtor_ie — trava sempre, enquanto
 *                                FISCAL_PRODUTOR_IE_DISPENSA_PF não for true)
 *     Associação    → CNPJ      (obrigado_sempre — anúncios grupo-branded
 *                                travam sempre)
 *   Compradores:
 *     pedro.buyer / lia.buyer → pessoa física
 *     Rede de Sementes Crioulas (CNPJ; criadora: Ana) → compra em nome do grupo:
 *       Carla Compras  compras / gerenciar   (também na Associação, p/ o 422 de auto-compra)
 *       Vilma Compras  compras / visualizar
 *       Nilo Membro    producao / visualizar (membro SEM compras → porta trancada)
 *   Vendedor FORA dos dois grupos (a Rede só pode comprar de quem não é membro):
 *     otavio.mei@acessos.example.com → MEI, anúncios "Geleia de Goiaba (pote)"
 *       (não perecível) e "Pão de Fermentação Natural" (perecível), retirada/local.
 *
 *   npx ts-node scripts/seed-fiscal-smoke.ts --env docker
 *
 * Idempotente. Senha de todos: Senha123!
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
import { GrupoMemberService } from '../src/services/grupo/grupoMemberService';
import { FiscalService } from '../src/services/fiscal/fiscalService';
import { TermsService } from '../src/services/user/termsService';
import { ProdutoVendaService } from '../src/services/marketplace/produtoVendaService';

const PASS = 'Senha123!';
export const CNPJ_ASSOCIACAO = '12345678000195';
export const CNPJ_REDE = '98765432000198';
export const CNPJ_JOSE_MEI = '11222333000181';
export const IE_ANA_PR = '1234567850';
export const CNPJ_OTAVIO_MEI = '11444777000161';

const SELLERS = {
    'maria.seller@example.com': { docs: {}, rotulo: 'nenhum (informal)' },
    'jose.seller@example.com': { docs: { cnpj: CNPJ_JOSE_MEI, razaoSocial: 'José Vendedor MEI', mei: true }, rotulo: 'MEI' },
    'ana.seller@example.com': { docs: { inscricaoEstadual: IE_ANA_PR, inscricaoEstadualUf: 'PR' }, rotulo: 'produtor com IE' },
} as const;

const CAST = [
    { email: 'teste.compras.ger@acessos.example.com', slug: 'teste-compras-ger', nome: 'Carla Compras (gerenciar)', grants: [['rede-de-sementes-crioulas', 'compras', 'gerenciar'], ['associacao-feirinha-da-esquina', 'compras', 'gerenciar']] },
    { email: 'teste.compras.ver@acessos.example.com', slug: 'teste-compras-ver', nome: 'Vilma Compras (visualizar)', grants: [['rede-de-sementes-crioulas', 'compras', 'visualizar']] },
    { email: 'teste.compras.nenhum@acessos.example.com', slug: 'teste-compras-nenhum', nome: 'Nilo Membro (sem compras)', grants: [['rede-de-sementes-crioulas', 'producao', 'visualizar']] },
];

async function ensureUser(c: { email: string; slug: string; nome: string }, modelo: any): Promise<string> {
    let u = await prisma.usuario.findUnique({ where: { email: c.email }, select: { id: true } });
    if (!u) {
        u = await prisma.usuario.create({ data: { email: c.email, email_validado: true, username_slug: c.slug, perfil_publico: true }, select: { id: true } });
        console.log(`  + usuario ${c.email}`);
    }
    const id = u.id;
    if (!(await prisma.usuarioPassword.findFirst({ where: { usuario_id: id } }))) {
        await prisma.usuarioPassword.create({ data: { usuario_id: id, senha_hash: await bcrypt.hash(PASS, 10), created_by: id } });
    }
    if (!(await prisma.usuarioNome.findFirst({ where: { usuario_id: id } }))) {
        await prisma.usuarioNome.create({ data: { usuario_id: id, nome: c.nome } });
    }
    if (modelo && !(await prisma.usuarioEndereco.findFirst({ where: { usuario_id: id } }))) {
        const e = await prisma.endereco.create({
            data: { cep: modelo.cep ?? '86010-000', logradouro: modelo.logradouro ?? 'Rua de Teste', bairro: modelo.bairro ?? 'Centro', localidade: modelo.localidade ?? 'Londrina', uf: modelo.uf ?? 'PR', ibge_code: modelo.ibge_code ?? '4113700', created_by: id },
        });
        await prisma.usuarioEndereco.create({ data: { usuario_id: id, endereco_id: e.id, modified_by: id, modification_type: 'CREATE' } });
    }
    const [termos, politica] = await Promise.all([TermsService.getLatestTermos(), TermsService.getLatestPolitica()]);
    const status = await TermsService.getUserConsentStatus(id);
    if (termos && status.termos.required) await TermsService.signTermos(id, termos.id);
    if (politica && status.politica.required) await TermsService.signPolitica(id, politica.id);
    return id;
}

async function grant(grupoSlug: string, userId: string, fName: string, aName: string) {
    const grupo = await prisma.grupo.findFirst({ where: { username_slug: grupoSlug }, select: { id: true, created_by: true } });
    if (!grupo?.created_by) throw new Error(`grupo ${grupoSlug} não encontrado`);
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: fName }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso: aName }, select: { id: true } }),
    ]);
    if (!f || !a) throw new Error(`${fName}/${aName} não semeado — rode o rebuild (seed 'compras')`);
    const existing = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
        where: { grupo_id: grupo.id, usuario_id: userId, funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null },
    });
    if (!existing) {
        await GrupoMemberService.grantAccess({ granterId: grupo.created_by, grupoId: grupo.id, targetUserId: userId, funcionalidadeId: f.id, acessoId: a.id });
        console.log(`  ${grupoSlug}: ${fName} / ${aName}`);
    }
    const pend = await prisma.grupoUsuarioFuncionalidadeAcesso.count({ where: { grupo_id: grupo.id, usuario_id: userId, deleted_at: null, accepted_at: null } });
    if (pend > 0) await GrupoMemberService.acceptInvite(userId, grupo.id);
}

async function main() {
    // 1. Perfis fiscais dos vendedores
    for (const [email, cfg] of Object.entries(SELLERS)) {
        const u = await prisma.usuario.findUnique({ where: { email }, select: { id: true } });
        if (!u) throw new Error(`${email} não existe — rode seed-marketplace`);
        // D161 (2026-12-20): "só CPF" não é mais aceito; quem não tem documento fica sem cadastro fiscal.
        const d = cfg.docs as any;
        if (d?.cnpj || d?.inscricaoEstadual) await FiscalService.atualizarCadastro({ usuarioId: u.id }, d, u.id);
        const p = await prisma.usuario.findUnique({ where: { id: u.id }, select: { perfil_fiscal: true } });
        console.log(`  ${email}: ${cfg.rotulo} → ${p?.perfil_fiscal}`);
    }
    // Informal não vai pelos Correios (o gate do cadastro barra ligar; aqui só deixa coerente).
    await prisma.usuario.update({ where: { email: 'maria.seller@example.com' }, data: { envio_correios: false } });

    // 2. Grupos: Associação = vendedora CNPJ; Rede = compradora CNPJ
    const assoc = await prisma.grupo.findFirst({ where: { username_slug: 'associacao-feirinha-da-esquina' }, select: { id: true, created_by: true } });
    const rede = await prisma.grupo.findFirst({ where: { username_slug: 'rede-de-sementes-crioulas' }, select: { id: true, created_by: true, grupo_enderecos: { where: { deleted: false }, take: 1, select: { endereco: true } } } });
    if (!assoc?.created_by || !rede?.created_by) throw new Error('grupos do seed-marketplace não encontrados');
    await FiscalService.atualizarCadastro({ grupoId: assoc.id }, { cnpj: CNPJ_ASSOCIACAO, razaoSocial: 'Associação Feirinha da Esquina', mei: false }, assoc.created_by);
    await FiscalService.atualizarCadastro({ grupoId: rede.id }, { cnpj: CNPJ_REDE, razaoSocial: 'Rede de Sementes Crioulas', mei: false }, rede.created_by);
    for (const g of [assoc, rede]) {
        const p = await prisma.grupo.findUnique({ where: { id: g.id }, select: { username_slug: true, perfil_fiscal: true, cnpj: true } });
        console.log(`  grupo ${p?.username_slug}: CNPJ ${p?.cnpj} → ${p?.perfil_fiscal}`);
    }

    // 3. Pessoas da Rede (grupo comprador)
    const modelo = rede.grupo_enderecos[0]?.endereco ?? null;
    for (const c of CAST) {
        const id = await ensureUser(c, modelo);
        for (const [slug, f, a] of c.grants) await grant(slug, id, f, a);
    }
    // 4. Otávio — MEI fora dos grupos, com anúncios para a Rede comprar
    const otavioId = await ensureUser({ email: 'otavio.mei@acessos.example.com', slug: 'otavio-mei', nome: 'Otávio Padeiro (MEI, sem grupo)' }, modelo);
    await prisma.usuario.update({ where: { id: otavioId }, data: { cpf: '98765432100', pix_key: 'otavio@pix.test', pix_key_type: 'email', retirada_local: true } });
    if (!(await prisma.usuarioVendedorAutorizacao.findFirst({ where: { usuario_id: otavioId, status: 'aprovada' } }))) {
        await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: otavioId, status: 'aprovada', reviewed_at: new Date(), observacao: 'QA fiscal (seed-fiscal-smoke).' } });
    }
    await FiscalService.atualizarCadastro({ usuarioId: otavioId }, { cnpj: CNPJ_OTAVIO_MEI, razaoSocial: 'Otávio Pães MEI', mei: true }, otavioId);
    for (const p of [
        { titulo: 'Geleia de Goiaba (pote)', descricao: 'Pote 300 g, sem conservantes. Não perecível.', perecivel: false, preco: 18, unidade: 'pote', qtd: 30 },
        { titulo: 'Pão de Fermentação Natural', descricao: 'Assado no dia. Perecível.', perecivel: true, preco: 22, unidade: 'unidade', qtd: 30 },
    ]) {
        const ja = await prisma.produtoVenda.findFirst({ where: { usuario_vendedor_id: otavioId, titulos: { some: { titulo: p.titulo } } }, select: { id: true } });
        if (ja) continue;
        await ProdutoVendaService.create(otavioId, {
            titulo: p.titulo, descricao: p.descricao, perecivel: p.perecivel, enviavel_correios: false,
            unidades_tipo: [{ unidade: p.unidade, quantidade_por_unidade: 1, preco: p.preco, quantidade_inicial: p.qtd }],
        } as any);
        console.log(`  + anúncio ${p.titulo} (Otávio)`);
    }
    console.log('\nPronto. Senha de todos: Senha123!');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
