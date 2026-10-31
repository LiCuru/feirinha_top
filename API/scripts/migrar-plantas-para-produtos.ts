/**
 * Plantas → produtos (2026-10-26). Termina a unificação da produção de 11/10:
 * cada planta vira um produto com o mesmo id, produções e lançamentos passam
 * a pendurar nele, e a planta fica marcada como excluída (auditoria).
 * Idempotente — rodar de novo não duplica nada.
 *
 *   docker exec -w /repo/API api npx ts-node --transpile-only scripts/migrar-plantas-para-produtos.ts
 *
 * O container de dev não tem ts-node; lá, o mesmo efeito é um node direto
 * sobre o compilado (o watcher gera dist/ em segundos):
 *   docker exec -i -w /repo/API api node -e "require('/repo/API/dist/services/producao/plantaParaProdutoService.js').PlantaParaProdutoService.migrarTodas().then(r => { console.log(r); process.exit(0) })"
 */
import { prisma } from '../src/prismaClient';
import { PlantaParaProdutoService } from '../src/services/producao/plantaParaProdutoService';

(async () => {
    const antes = await prisma.plantaOuSemente.count({ where: { deleted_at: null } });
    const r = await PlantaParaProdutoService.migrarTodas();
    const depois = await prisma.plantaOuSemente.count({ where: { deleted_at: null } });
    const semPai = await prisma.atividade.count({ where: { planta_ou_semente_id: { not: null } } });
    console.log(`plantas vivas antes: ${antes} · migradas agora: ${r.migradas.length} · já migradas: ${r.ja_migradas} · plantas vivas depois: ${depois}`);
    console.log(`produções ainda penduradas em planta: ${semPai}`);
    await prisma.$disconnect();
})().catch(async (e) => { console.error(e); await prisma.$disconnect(); process.exit(1); });
