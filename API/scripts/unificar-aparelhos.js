/**
 * unificar-aparelhos.js
 *
 * Junta as linhas de `device_detail` que são o mesmo aparelho visto em
 * versões diferentes do navegador (regra do identificador de 2026-11-28).
 * A lógica mora em src/services/security/deviceUnificacaoService.ts; este
 * arquivo só a chama de dentro do container da API, que já tem o acesso ao
 * banco. Explicação: docs/COMO_OS_APARELHOS_SAO_GUARDADOS.md.
 *
 * Uso (da pasta API/):
 *   docker exec -i api node - < scripts/unificar-aparelhos.js                 # só conta, não grava
 *   docker exec -i -e APLICAR=1 api node - < scripts/unificar-aparelhos.js    # grava
 *
 * Faça um backup antes de gravar (scripts/backup-db.sh). Pode rodar de novo
 * sem risco: sem nada a unificar, não muda nada.
 */
const { DeviceUnificacaoService } = require('/repo/API/dist/services/security/deviceUnificacaoService');
const { prisma } = require('/repo/API/dist/prismaClient');

const aplicar = process.env.APLICAR === '1';
DeviceUnificacaoService.unificar({ aplicar })
    .then((r) => {
        console.log(aplicar ? 'Unificação aplicada.' : 'Simulação: nada foi gravado (use APLICAR=1 para gravar).');
        console.log(`  aparelhos antes:  ${r.linhas_antes}`);
        console.log(`  aparelhos depois: ${r.linhas_depois}`);
        console.log(`  linhas unificadas (apagadas): ${r.unificadas}`);
        console.log(`  linhas só com o identificador recalculado: ${r.recalculadas}`);
    })
    .catch((e) => { console.error(e); process.exitCode = 1; })
    .finally(() => prisma.$disconnect());
