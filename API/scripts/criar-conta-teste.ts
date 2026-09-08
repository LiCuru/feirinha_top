/**
 * criar-conta-teste.ts — cria UMA conta de teste sem grupo nenhum, pronta
 * para entrar (senha, nome, termos assinados). Serve para testar fluxos que
 * precisam de uma conta "de fora": vincular pessoa sem conta a uma conta,
 * convite, pedido de acesso.
 *
 *   ts-node scripts/criar-conta-teste.ts --env docker [email] [nome] [slug]
 *
 * Padrão: teste.vinculo@acessos.example.com / "Vilma Vínculo (sem grupo)" /
 * teste-vinculo. Senha de todas as contas de teste: Senha123!. Idempotente.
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

const PASS = 'Senha123!';
const positional = process.argv.slice(2).filter((a, i, arr) => a !== '--env' && arr[i - 1] !== '--env');
const email = positional[0] ?? 'teste.vinculo@acessos.example.com';
const nome  = positional[1] ?? 'Vilma Vínculo (sem grupo)';
const slug  = positional[2] ?? 'teste-vinculo';

async function main() {
    let u = await prisma.usuario.findUnique({ where: { email }, select: { id: true } });
    if (!u) {
        u = await prisma.usuario.create({
            data: { email, email_validado: true, username_slug: slug, perfil_publico: true },
            select: { id: true },
        });
        console.log(`+ usuario ${email}`);
    } else {
        console.log(`= usuario ${email} já existe — conferindo senha, nome e termos`);
    }
    const id = u.id;
    if (!(await prisma.usuarioPassword.findFirst({ where: { usuario_id: id }, select: { id: true } }))) {
        await prisma.usuarioPassword.create({ data: { usuario_id: id, senha_hash: await bcrypt.hash(PASS, 10), created_by: id } });
    }
    if (!(await prisma.usuarioNome.findFirst({ where: { usuario_id: id }, select: { usuario_id: true } }))) {
        await prisma.usuarioNome.create({ data: { usuario_id: id, nome } });
    }
    const [termos, politica] = await Promise.all([TermsService.getLatestTermos(), TermsService.getLatestPolitica()]);
    const status = await TermsService.getUserConsentStatus(id);
    if (termos && status.termos.required) await TermsService.signTermos(id, termos.id);
    if (politica && status.politica.required) await TermsService.signPolitica(id, politica.id);
    console.log(`\nPronta: ${email}  senha ${PASS}  nome "${nome}"  @${slug}\nSem grupo nenhum — aparece na busca de "vincular conta".`);
}

main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
