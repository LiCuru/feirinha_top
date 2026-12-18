import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { DimpService, declaranteDoEnv, faltasDoDeclarante, mesDaQuery } from '../../src/services/fiscal/dimpService';

// Vendas de um mês distante (2031-03), para não se misturar com outras suítes.
let vendedorPj: string, vendedorPf: string, comprador: string;
const ids: string[] = [];

beforeAll(async () => {
    const ts = Date.now();
    const [a, b, c] = await Promise.all([
        prisma.usuario.create({ data: { email: `dimp-pj-${ts}@test.com` } }),
        prisma.usuario.create({ data: { email: `dimp-pf-${ts}@test.com` } }),
        prisma.usuario.create({ data: { email: `dimp-c-${ts}@test.com` } }),
    ]);
    vendedorPj = a.id; vendedorPf = b.id; comprador = c.id;
    const end = await prisma.endereco.create({ data: { cep: '11400000', logradouro: 'Rua do Teste', bairro: 'Centro', localidade: 'Guarujá', uf: 'SP', ibge_code: '3518701', created_by: comprador } });
    const base = { usuario_comprador_id: comprador, comprador_documento: '52998224725', total_amount: 80 };
    const criadas = await Promise.all([
        // Vendedor com CNPJ no Paraná, destino em São Paulo: entra nos dois estados.
        prisma.compra.create({ data: { ...base, usuario_vendedor_id: vendedorPj, vendedor_documento: '11.444.777/0001-61', vendedor_uf: 'PR', status: 'entregue', paid_at: new Date('2031-03-10T15:00:00Z'), endereco_id: end.id } }),
        // Cancelada: não conta.
        prisma.compra.create({ data: { ...base, usuario_vendedor_id: vendedorPj, vendedor_documento: '11444777000161', vendedor_uf: 'PR', status: 'cancelado', paid_at: new Date('2031-03-11T15:00:00Z') } }),
        // Paga no dia 1º de abril às 02:00 UTC = 31 de março em Brasília: ainda é março.
        prisma.compra.create({ data: { ...base, usuario_vendedor_id: vendedorPj, vendedor_documento: '11444777000161', vendedor_uf: 'PR', status: 'pago', paid_at: new Date('2031-04-01T02:00:00Z') } }),
        // Pessoa física com uma venda só: fica de fora pelo piso.
        prisma.compra.create({ data: { ...base, usuario_vendedor_id: vendedorPf, vendedor_documento: '52998224725', vendedor_uf: 'SP', status: 'entregue', paid_at: new Date('2031-03-12T15:00:00Z') } }),
    ]);
    ids.push(...criadas.map((x) => x.id));
});

afterAll(async () => {
    await prisma.compra.deleteMany({ where: { id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: comprador } });
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedorPj, vendedorPf, comprador] } } });
});

describe('DimpService — o mês lido do banco', () => {
    it('prévia: conta só o que entra, mostra o que ficou de fora pelo piso e os estados com venda, sem CPF de ninguém', async () => {
        const p = await DimpService.previa(2031, 3);
        expect(p.vendas).toBe(2);
        expect(p.valor).toBe(160);
        expect(p.fora_pelo_piso).toEqual({ vendas: 1, valor: 80, vendedores: 1 });
        expect(p.estados_com_venda.map((e) => e.uf).sort()).toEqual(['PR', 'SP']);
        expect(p.estados_com_venda.find((e) => e.uf === 'PR')!.vendas).toBe(2);   // estado de quem vende
        expect(p.estados_com_venda.find((e) => e.uf === 'SP')!.vendas).toBe(1);   // só a venda com destino lá
        expect(JSON.stringify(p)).not.toMatch(/52998224725|11444777000161/);
    });

    it('arquivo do estado de destino traz a venda; estado sem venda sai zerado', async () => {
        const sp = await DimpService.arquivo('SP', 2031, 3);
        const texto = sp.conteudo.toString('latin1');
        expect(sp.nome).toBe('DIMP_SP_203103.txt');
        expect(texto).toContain('|1120|SP|');
        expect(texto).toContain('|3518701|\r\n');
        expect(texto.split('\r\n').filter((l) => l.startsWith('|1115|'))).toHaveLength(1);
        const ac = await DimpService.arquivo('AC', 2031, 3);
        expect(ac.nome).toBe('DIMP_AC_203103_zerado.txt');
        expect(ac.conteudo.toString('latin1')).not.toContain('|1100|');
    });

    it('recusa estado e mês inválidos', async () => {
        await expect(DimpService.arquivo('XX', 2031, 3)).rejects.toThrow('Estado inválido');
        expect(() => mesDaQuery('2031-13')).toThrow();
        expect(mesDaQuery('2031-03')).toEqual({ ano: 2031, mes: 3 });
    });
});

describe('DimpService — quem declara vem do env', () => {
    it('sem nada configurado, lista o que falta e fica em homologação', () => {
        const d = declaranteDoEnv({});
        expect(d.ambiente).toBe('2');
        expect(faltasDoDeclarante(d)[0]).toMatch(/CNPJ de quem declara/);
    });
    it('com tudo preenchido não falta nada; produção só com DIMP_AMBIENTE=1', () => {
        const d = declaranteDoEnv({ DIMP_CNPJ: '11.222.333/0001-81', DIMP_NOME: 'X Ltda', DIMP_FANTASIA: 'x', DIMP_ENDERECO: 'Rua 1', DIMP_CEP: '86000-000', DIMP_COD_MUNICIPIO: '4113700', DIMP_UF: 'pr', DIMP_RESPONSAVEL: 'Fulana', DIMP_FONE: '43999990000', DIMP_EMAIL: 'a@b.test', DIMP_AMBIENTE: '1' });
        expect(faltasDoDeclarante(d)).toEqual([]);
        expect(d.ambiente).toBe('1');
        expect(d.uf).toBe('PR');
    });
});
