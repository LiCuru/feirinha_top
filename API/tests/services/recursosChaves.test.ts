import { describe, it, expect, afterEach } from '@jest/globals';
import { readFileSync } from 'fs';
import { join } from 'path';
import { motoboyAtivo, zarcEClimaAtivo, recursosDoApp } from '../../src/services/marketplace/recursos';

// ── Sobre esta suíte ─────────────────────────────────────────
// As chaves MOTOBOY e ZARC_E_CLIMA (2026-12-12): desligadas por padrão, e com
// elas desligadas as rotas NÃO SÃO REGISTRADAS no servidor (respondem 404).
//   • as duas funções só dizem "ligado" com o valor exato `true`;
//   • GET /recursos conta ao app o estado das duas;
//   • no index.ts, toda rota do motoboy e toda consulta do ZARC/clima está
//     dentro do `if` da sua chave — e a busca de municípios, que o Mercado
//     usa, está FORA. É a trava contra alguém acrescentar uma rota nova
//     dessas áreas do lado de fora da chave.

const antes = { MOTOBOY: process.env.MOTOBOY, ZARC_E_CLIMA: process.env.ZARC_E_CLIMA };
afterEach(() => {
    for (const k of ['MOTOBOY', 'ZARC_E_CLIMA'] as const) {
        if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k];
    }
});

describe('chaves MOTOBOY e ZARC_E_CLIMA', () => {
    it('sem a linha no ambiente, as duas vêm desligadas', () => {
        delete process.env.MOTOBOY; delete process.env.ZARC_E_CLIMA;
        expect(motoboyAtivo()).toBe(false);
        expect(zarcEClimaAtivo()).toBe(false);
        expect(recursosDoApp()).toMatchObject({ motoboy: false, zarc_e_clima: false });
    });

    it('só o valor exato `true` liga', () => {
        for (const v of ['1', 'TRUE', 'sim', 'false', '']) {
            process.env.MOTOBOY = v; process.env.ZARC_E_CLIMA = v;
            expect(motoboyAtivo()).toBe(false);
            expect(zarcEClimaAtivo()).toBe(false);
        }
        process.env.MOTOBOY = 'true'; process.env.ZARC_E_CLIMA = 'true';
        expect(recursosDoApp()).toMatchObject({ motoboy: true, zarc_e_clima: true });
    });

    it('uma chave não liga a outra', () => {
        process.env.MOTOBOY = 'true'; delete process.env.ZARC_E_CLIMA;
        expect(recursosDoApp()).toMatchObject({ motoboy: true, zarc_e_clima: false });
    });
});

describe('index.ts: as rotas estão dentro da chave certa', () => {
    // Percorre o arquivo guardando em qual `if (<chave>()) {` cada linha está.
    // Os blocos das chaves fecham com um `}` sozinho na coluna zero.
    const linhas = readFileSync(join(__dirname, '../../src/index.ts'), 'utf8').split('\n');
    const rotas: { caminho: string; chave: string | null }[] = [];
    let chave: string | null = null;
    for (const l of linhas) {
        const abre = /^if \((motoboyAtivo|zarcEClimaAtivo)\(\)\) \{\s*$/.exec(l);
        if (abre) { chave = abre[1] ?? null; continue; }
        if (chave && /^\}\s*$/.test(l)) { chave = null; continue; }
        const r = /^\s*(?:taskRouter|app)\.(?:get|post|put|patch|delete)\s*\(\s*['"`]([^'"`]+)/.exec(l);
        if (r) rotas.push({ caminho: r[1] ?? '', chave });
    }

    it('acha as rotas do arquivo (o leitor não quebrou)', () => {
        expect(rotas.length).toBeGreaterThan(400);
    });

    it('toda rota do motoboy está dentro de MOTOBOY', () => {
        const doMotoboy = rotas.filter((r) => /\/motoboy(\/|$)|^\/corrida\/|^\/auth\/entregador$/.test(r.caminho));
        expect(doMotoboy.length).toBe(8);
        expect(doMotoboy.filter((r) => r.chave !== 'motoboyAtivo')).toEqual([]);
    });

    it('as consultas do ZARC, do clima e da previsão estão dentro de ZARC_E_CLIMA', () => {
        const doZarc = rotas.filter((r) =>
            /^\/auth\/(zarc|clima|previsao-tempo)(\/|$)/.test(r.caminho) && r.caminho !== '/auth/zarc/municipios');
        expect(doZarc.length).toBe(8);
        expect(doZarc.filter((r) => r.chave !== 'zarcEClimaAtivo')).toEqual([]);
    });

    it('a busca de municípios fica fora: o Mercado depende dela', () => {
        const municipios = rotas.filter((r) => r.caminho === '/auth/zarc/municipios');
        expect(municipios).toEqual([{ caminho: '/auth/zarc/municipios', chave: null }]);
    });

    it('nenhuma outra rota caiu dentro de uma chave por engano', () => {
        const dentro = rotas.filter((r) => r.chave !== null).map((r) => r.caminho);
        expect(dentro.length).toBe(16);
        for (const c of dentro) {
            expect(c).toMatch(/\/motoboy(\/|$)|^\/corrida\/|^\/auth\/entregador$|^\/auth\/(zarc|clima|previsao-tempo)(\/|$)/);
        }
    });
});
