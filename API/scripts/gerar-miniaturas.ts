#!/usr/bin/env ts-node
/**
 * gerar-miniaturas.ts — miniatura das fotos que JÁ existem (D120, 2026-12-07).
 * A regra mora em src/services/content/miniaturasAntigas.ts; isto só a chama.
 * Só acrescenta arquivos ao acervo; pode rodar quantas vezes quiser.
 *
 *   --simular   só conta o que seria feito; não baixa nem guarda nada
 *   --limite N  para depois de N miniaturas guardadas (para fazer aos poucos)
 *
 * Onde há a pasta scripts/ e ts-node (desenvolvimento, de dentro de API/, com
 * DATABASE_URL e SPACES_* no ambiente):
 *   pnpm exec ts-node --transpile-only scripts/gerar-miniaturas.ts --simular
 *
 * Dentro do contêiner da API (desenvolvimento ou servidor), que só tem o
 * código compilado — troque `simular:true` por `{}` para valer:
 *   docker exec api node -e "require('./dist/services/content/miniaturasAntigas').gerarMiniaturasAntigas({simular:true}).then(()=>process.exit(0),e=>{console.error(e.message);process.exit(1)})"
 */
import { prisma } from '../src/prismaClient';
import { gerarMiniaturasAntigas } from '../src/services/content/miniaturasAntigas';

const iLimite = process.argv.indexOf('--limite');
gerarMiniaturasAntigas({
    simular: process.argv.includes('--simular'),
    limite: iLimite > 0 ? Number(process.argv[iLimite + 1]) || undefined : undefined,
})
    .catch((e) => { console.error('Falhou:', (e as Error).message); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
