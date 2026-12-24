/**
 * conferir-financas.ts — roda na mão a conferência das finanças.
 *
 *   cd API && DATABASE_URL="postgresql://ecde_user:$(cat secrets/db-password.txt)@localhost:5432/ecde_db?schema=public" pnpm conferir:financas
 *
 * A conta mora em src/services/gasto/conferenciaFinancasService.ts — a mesma
 * que o servidor roda sozinho toda noite. Aqui é só a porta para chamar do
 * terminal. Sai com código 1 se houver qualquer divergência.
 */
import { prisma } from '../src/prismaClient';
import { conferirFinancas, textoDaConferencia } from '../src/services/gasto/conferenciaFinancasService';

(async () => {
    const r = await conferirFinancas();
    console.log(textoDaConferencia(r));
    await prisma.$disconnect();
    process.exit(r.problemas.length ? 1 : 0);
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(2); });
