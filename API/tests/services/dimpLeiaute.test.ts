import { describe, it, expect } from '@jest/globals';
import { montarDimp, vendedoresQueEntram, limitesDoMes, campoValor, campoTexto, type DimpDeclarante, type DimpVenda, type DimpVendedor } from '../../src/services/fiscal/dimpLeiaute';

// Leiaute da DIMP versão 10 (Manual de Orientação, Ato COTEPE/ICMS 65/18).
// CPFs e CNPJs abaixo são números de teste com dígito verificador válido.
const DECLARANTE: DimpDeclarante = {
    cnpj: '11.222.333/0001-81', nome: 'Feirinha Exemplo Ltda', fantasia: 'feirinha.exemplo', endereco: 'Rua Um, 10, Centro', cep: '86000-000',
    codMunicipio: '4113700', uf: 'PR', responsavel: 'Fulana de Tal', fone: '(43) 99999-0000', email: 'contato@exemplo.test', ambiente: '2',
};
const PJ: DimpVendedor = { codigo: 'grupo-1', documento: '11444777000161', nome: 'cooperativa', endereco: 'Estrada A, s/n', cep: '86000000', codMunicipio: '4113700', uf: 'PR', responsavel: 'Cooperativa', fone: '43988887777', email: 'coop@exemplo.test', credenciadoEm: new Date('2027-01-10T12:00:00Z') };
const PF: DimpVendedor = { codigo: 'pessoa-1', documento: '52998224725', nome: 'maria', endereco: 'Rua B, 2', cep: '11400000', codMunicipio: '3518701', uf: 'SP', responsavel: 'Maria', fone: '13977776666', email: 'maria@exemplo.test', credenciadoEm: new Date('2027-02-01T12:00:00Z') };
const venda = (n: number, v: Partial<DimpVenda> = {}): DimpVenda => ({
    pedidoId: `pedido-${n}`, vendedorCodigo: 'grupo-1', pagoEm: new Date('2027-04-10T15:30:05Z'), valor: 100, codAutorizacao: `E${n}`,
    compradorDocumento: '52998224725', compradorId: 'comprador-1', ufDestino: 'PR', codMunicipioDestino: '4113700', chaveNota: '', ...v,
});
const campos = (l: string) => l.split('|').slice(1, -1);
const linhasDe = (texto: string) => texto.split('\r\n').filter(Boolean);

describe('DIMP — formato do arquivo', () => {
    const { texto, finalidade } = montarDimp({
        uf: 'PR', ano: 2027, mes: 4, declarante: DECLARANTE, vendedores: [PJ],
        vendas: [venda(1), venda(2, { valor: 50.5, pagoEm: new Date('2027-04-10T18:00:00Z'), compradorDocumento: '11444777000161' }), venda(3, { pagoEm: new Date('2027-04-12T02:00:00Z'), ufDestino: 'SP', codMunicipioDestino: '3518701', compradorDocumento: '' })],
        agora: new Date('2027-05-20T12:00:00Z'),
    });
    const linhas = linhasDe(texto);
    const do_ = (reg: string) => linhas.filter((l) => l.startsWith(`|${reg}|`)).map(campos);

    it('toda linha começa e termina com o delimitador e fecha com CR LF', () => {
        expect(texto.endsWith('|\r\n')).toBe(true);
        for (const l of linhas) { expect(l.startsWith('|')).toBe(true); expect(l.endsWith('|')).toBe(true); }
        expect(texto.split('\r\n').length - 1).toBe(linhas.length);
    });

    it('0000: versão 10, finalidade normal, estado, CNPJ só com dígitos, mês inteiro, homologação e mês da validação', () => {
        expect(finalidade).toBe('1');
        expect(do_('0000')[0]).toEqual(['0000', '10', '1', 'PR', '11222333000181', 'Feirinha Exemplo Ltda', '20270401', '20270430', '2', '202705']);
    });

    it('0005 e 0100: cada registro com a quantidade de campos do manual', () => {
        expect(do_('0005')[0]).toHaveLength(9);
        expect(do_('0005')[0]![3]).toBe('86000000');
        const c = do_('0100')[0]!;
        expect(c).toHaveLength(14);
        expect([c[2], c[3]]).toEqual(['11444777000161', '']);   // CNPJ preenchido veda o CPF
        expect(c[12]).toBe('20270110');
    });

    it('0200: meio de captura tipo 7 (pagamento por outra estrutura), terminal próprio', () => {
        const c = do_('0200')[0]!;
        expect(c).toHaveLength(8);
        expect([c[3], c[4]]).toEqual(['7', '0']);
    });

    it('1100 soma o mês; 1110 soma cada dia (no horário de Brasília) e deixa o liquidante vazio', () => {
        expect(do_('1100')[0]).toEqual(['1100', '', 'grupo-1', '0', '0', '20270401', '20270430', '250,50', '3']);
        // 12/04 às 02:00 UTC ainda é 11/04 em Brasília.
        expect(do_('1110')).toEqual([['1110', 'SITE', '20270410', '150,50', '2', ''], ['1110', 'SITE', '20270411', '100,00', '1', '']]);
    });

    it('1115: natureza 5, hora de Brasília, pessoa do comprador; 1120: destino, comprador, pedido e vendedor', () => {
        const t = do_('1115');
        expect(t[0]).toEqual(['1115', '', 'E1', 'pedido-1', '0', '', '123005', '100,00', '5', '', '0', '']);
        expect(t[1]![10]).toBe('1');   // comprador com CNPJ
        const i = do_('1120');
        expect(i[0]).toHaveLength(14);
        expect(i[0]).toEqual(['1120', 'PR', '', '', '52998224725', '', '', '', 'PR', '11444777000161', 'pedido-1', '', 'grupo-1', '4113700']);
        expect([i[1]![3], i[1]![4]]).toEqual(['11444777000161', '']);
        // Sem CPF nem CNPJ de quem comprou: vai a identificação interna (ID_DEST).
        expect([i[2]![3], i[2]![4], i[2]![5]]).toEqual(['', '', 'comprador-1']);
    });

    it('contagens de linhas conferem: 0990, 1990, 9990, 9900 de cada registro e 9999', () => {
        const idx = (reg: string) => linhas.findIndex((l) => l.startsWith(`|${reg}|`));
        expect(Number(do_('0990')[0]![1])).toBe(idx('0990') + 1);
        expect(Number(do_('1990')[0]![1])).toBe(idx('1990') - idx('1001') + 1);
        expect(Number(do_('9990')[0]![1])).toBe(linhas.length - idx('9001'));
        expect(Number(do_('9999')[0]![1])).toBe(linhas.length);
        for (const [, reg, qtd] of do_('9900')) expect(linhas.filter((l) => l.startsWith(`|${reg}|`)).length).toBe(Number(qtd));
        // Todo tipo de registro presente no arquivo tem a sua linha 9900.
        expect(new Set(do_('9900').map((c) => c[1]))).toEqual(new Set(linhas.map((l) => l.slice(1, 5))));
    });
});

describe('DIMP — arquivo zerado', () => {
    it('sem venda sai a finalidade 4 só com os registros obrigatórios do manual', () => {
        const { texto, finalidade } = montarDimp({ uf: 'AC', ano: 2027, mes: 4, declarante: DECLARANTE, vendedores: [PJ], vendas: [] });
        expect(finalidade).toBe('4');
        const regs = linhasDe(texto).map((l) => l.slice(1, 5));
        expect(regs).toEqual(['0000', '0001', '0005', '0990', '1001', '1990', '9001', '9900', '9900', '9900', '9900', '9900', '9900', '9900', '9900', '9900', '9900', '9990', '9999']);
        expect(linhasDe(texto).find((l) => l.startsWith('|1001|'))).toBe('|1001|0|');
        expect(linhasDe(texto)[0]!.split('|')[3]).toBe('4');
    });
});

describe('DIMP — piso da pessoa física (R$ 3.375,00 E 30 transações no mês)', () => {
    const trinta = (valor: number, qtd = 30) => Array.from({ length: qtd }, (_, n) => venda(n, { vendedorCodigo: 'pessoa-1', valor }));
    it('pessoa jurídica entra sempre; pessoa física só com os dois critérios juntos', () => {
        expect([...vendedoresQueEntram([PJ, PF], [venda(1), venda(2, { vendedorCodigo: 'pessoa-1' })])]).toEqual(['grupo-1']);
        expect(vendedoresQueEntram([PF], trinta(112.5)).has('pessoa-1')).toBe(true);        // 30 × 112,50 = 3.375,00
        expect(vendedoresQueEntram([PF], trinta(112.49)).has('pessoa-1')).toBe(false);      // valor abaixo
        expect(vendedoresQueEntram([PF], trinta(500, 29)).has('pessoa-1')).toBe(false);     // quantidade abaixo
    });
    it('o mesmo CPF em dois cadastros soma junto', () => {
        const outro = { ...PF, codigo: 'pessoa-2' };
        const vendas = [...trinta(60, 15), ...trinta(200, 15).map((v) => ({ ...v, vendedorCodigo: 'pessoa-2' }))];
        expect(vendedoresQueEntram([PF, outro], vendas).size).toBe(2);
    });
});

describe('DIMP — campos', () => {
    it('valor com vírgula e duas casas; texto sem o delimitador nem quebra de linha', () => {
        expect(campoValor(1728.3)).toBe('1728,30');
        expect(campoValor(0.1 + 0.2)).toBe('0,30');
        expect(campoTexto('Rua | A\r\nnº 5 😀')).toBe('Rua A nº 5');
    });
    it('o mês vai de 00:00 do dia 1 às 23:59:59 do último dia, no horário de Brasília', () => {
        const { de, ate } = limitesDoMes(2027, 4);
        expect(de.toISOString()).toBe('2027-04-01T03:00:00.000Z');
        expect(ate.toISOString()).toBe('2027-05-01T02:59:59.999Z');
    });
});
