/**
 * seed-acessos-teste.ts — one login per grupo access type, for QA of the
 * permission model (docs/PERMISSOES_DE_GRUPO.md, relatório em
 * docs/RELATORIO_ACESSOS_GRUPO.md).
 *
 * Adds a cast of users to the seeded "Associação Feirinha da Esquina" (from
 * seed-marketplace.ts — run that first: it is what gives each access something
 * real to see: anúncios, pedidos, entregas, lançamentos). The dev database
 * has the same group under the older slug @feirinha-da-esquina; both are
 * accepted. Each user holds EXACTLY ONE grant, so what they can and cannot do
 * is the policy of that one grant and nothing else. Plus one pending invitee
 * and one stranger.
 *
 *   npx ts-node scripts/seed-acessos-teste.ts --env docker
 *
 * Idempotent: re-running repairs missing pieces (senha, nome, endereço,
 * termos) and never duplicates grants. Password for all: Senha123!
 * The creator role is the group's own creator, maria.seller@example.com.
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
import { TermsService } from '../src/services/user/termsService';

const PASS = 'Senha123!';
// Slug que o seed-marketplace cria e o que o banco de dev tem desde 2026-08.
const GRUPO_SLUGS = ['associacao-feirinha-da-esquina', 'feirinha-da-esquina'];

interface Cast {
    email: string; slug: string; nome: string;
    /** [funcionalidade, acesso] — null for the stranger */
    grant: [string, string] | null;
    /** leave the invitation unanswered */
    pending?: boolean;
    /** needs the personal seller authorization to actually anunciar */
    vendedor?: boolean;
}

export const CAST: Cast[] = [
    { email: 'teste.plantas.ver@acessos.example.com',      slug: 'teste-plantas-ver',      nome: 'Vera Produção (visualizar)',      grant: ['producao', 'visualizar'] },
    { email: 'teste.plantas.ger@acessos.example.com',      slug: 'teste-plantas-ger',      nome: 'Geraldo Produção (gerenciar)',    grant: ['producao', 'gerenciar'] },
    { email: 'teste.produtos.ver@acessos.example.com',     slug: 'teste-produtos-ver',     nome: 'Vitória Produtos (visualizar)',  grant: ['produtos', 'visualizar'] },
    { email: 'teste.produtos.ger@acessos.example.com',     slug: 'teste-produtos-ger',     nome: 'Gustavo Produtos (gerenciar)',   grant: ['produtos', 'gerenciar'], vendedor: true },
    { email: 'teste.produtos.aprovar@acessos.example.com', slug: 'teste-produtos-aprovar', nome: 'Aparecida Produtos (aprovar)',   grant: ['produtos', 'aprovar'] },
    { email: 'teste.financeiro.ver@acessos.example.com',   slug: 'teste-financeiro-ver',   nome: 'Valdir Finanças (visualizar)',   grant: ['financeiro', 'visualizar'] },
    { email: 'teste.financeiro.ger@acessos.example.com',   slug: 'teste-financeiro-ger',   nome: 'Glória Finanças (gerenciar)',    grant: ['financeiro', 'gerenciar'] },
    { email: 'teste.perfil.ger@acessos.example.com',       slug: 'teste-perfil-ger',       nome: 'Paulo Perfil (gerenciar)',       grant: ['perfil', 'gerenciar'] },
    { email: 'teste.entrega.entregar@acessos.example.com', slug: 'teste-entrega-entregar', nome: 'Elias Entrega (entregar)',       grant: ['entrega_local', 'entregar'] },
    { email: 'teste.entrega.ger@acessos.example.com',      slug: 'teste-entrega-ger',      nome: 'Gilda Entrega (gerenciar)',      grant: ['entrega_local', 'gerenciar'] },
    { email: 'teste.convidado@acessos.example.com',        slug: 'teste-convidado',        nome: 'Cida Convidada (pendente)',      grant: ['producao', 'visualizar'], pending: true },
    { email: 'teste.estranho@acessos.example.com',         slug: 'teste-estranho',         nome: 'Estevão Estranho (sem grupo)',   grant: null },
];

async function ensureUser(c: Cast, enderecoModelo: { cep: string | null; logradouro: string | null; bairro: string | null; localidade: string | null; uf: string | null; ibge_code: string | null } | null): Promise<string> {
    let u = await prisma.usuario.findUnique({ where: { email: c.email }, select: { id: true } });
    if (!u) {
        u = await prisma.usuario.create({
            data: { email: c.email, email_validado: true, username_slug: c.slug, perfil_publico: true },
            select: { id: true },
        });
        console.log(`  + usuario ${c.email}`);
    }
    const id = u.id;
    if (!(await prisma.usuarioPassword.findFirst({ where: { usuario_id: id }, select: { id: true } }))) {
        await prisma.usuarioPassword.create({ data: { usuario_id: id, senha_hash: await bcrypt.hash(PASS, 10), created_by: id } });
    }
    if (!(await prisma.usuarioNome.findFirst({ where: { usuario_id: id }, select: { usuario_id: true } }))) {
        await prisma.usuarioNome.create({ data: { usuario_id: id, nome: c.nome } });
    }
    // Endereço: same city as the grupo, so entrega local / retirada resolve.
    if (enderecoModelo && !(await prisma.usuarioEndereco.findFirst({ where: { usuario_id: id }, select: { usuario_id: true } }))) {
        const e = await prisma.endereco.create({
            data: {
                cep: enderecoModelo.cep ?? '86010-000', logradouro: enderecoModelo.logradouro ?? 'Rua de Teste',
                bairro: enderecoModelo.bairro ?? 'Centro', localidade: enderecoModelo.localidade ?? 'Londrina',
                uf: enderecoModelo.uf ?? 'PR', ibge_code: enderecoModelo.ibge_code ?? '4113700', created_by: id,
            },
        });
        await prisma.usuarioEndereco.create({ data: { usuario_id: id, endereco_id: e.id, modified_by: id, modification_type: 'CREATE' } });
    }
    // Termos + política: sign the latest so the UI doesn't park them on /termos.
    const [termos, politica] = await Promise.all([TermsService.getLatestTermos(), TermsService.getLatestPolitica()]);
    const status = await TermsService.getUserConsentStatus(id);
    if (termos && status.termos.required) await TermsService.signTermos(id, termos.id);
    if (politica && status.politica.required) await TermsService.signPolitica(id, politica.id);
    // Personal seller authorization (Tier 0) for the one who must be able to anunciar.
    if (c.vendedor) {
        const ok = await prisma.usuarioVendedorAutorizacao.findFirst({ where: { usuario_id: id, status: 'aprovada' }, select: { id: true } });
        if (!ok) {
            await prisma.usuarioVendedorAutorizacao.create({
                data: { usuario_id: id, status: 'aprovada', reviewed_at: new Date(), observacao: 'QA de acessos (seed-acessos-teste).' },
            });
        }
        await prisma.usuario.update({ where: { id }, data: { cpf: '39053344705', pix_key: '39053344705', pix_key_type: 'cpf' } });
    }
    return id;
}

async function main() {
    const grupo = await prisma.grupo.findFirst({
        where: { username_slug: { in: GRUPO_SLUGS } },
        select: { id: true, username_slug: true, created_by: true, grupo_enderecos: { where: { principal: true }, take: 1, select: { endereco: true } } },
    });
    if (!grupo?.created_by) throw new Error(`Grupo ${GRUPO_SLUGS.join(' / ')} não encontrado — rode seed-marketplace primeiro`);
    const criadorId = grupo.created_by;
    const modelo = grupo.grupo_enderecos[0]?.endereco ?? null;
    console.log(`Grupo ${grupo.username_slug} (${grupo.id}); criador ${criadorId}`);

    for (const c of CAST) {
        const userId = await ensureUser(c, modelo);
        if (!c.grant) { console.log(`  ${c.email}: sem grupo (estranho)`); continue; }
        const [fName, aName] = c.grant;
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: fName }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: aName }, select: { id: true } }),
        ]);
        if (!f || !a) throw new Error(`${fName}/${aName} não semeado`);
        const existing = await prisma.grupoUsuarioFuncionalidadeAcesso.findFirst({
            where: { grupo_id: grupo.id, usuario_id: userId, funcionalidade_id: f.id, acesso_id: a.id, deleted_at: null },
            select: { id: true, accepted_at: true },
        });
        if (!existing) {
            // Through the real service: pending invitation + notification, like the UI.
            await GrupoMemberService.grantAccess({ granterId: criadorId, grupoId: grupo.id, targetUserId: userId, funcionalidadeId: f.id, acessoId: a.id });
            console.log(`  ${c.email}: ${fName} / ${aName} concedido${c.pending ? ' (convite deixado pendente)' : ''}`);
        }
        if (!c.pending) {
            const pend = await prisma.grupoUsuarioFuncionalidadeAcesso.count({ where: { grupo_id: grupo.id, usuario_id: userId, deleted_at: null, accepted_at: null } });
            if (pend > 0) await GrupoMemberService.acceptInvite(userId, grupo.id);
        }
    }
    console.log('\nPronto. Senha de todos: Senha123!  Criador do grupo: maria.seller@example.com');
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
