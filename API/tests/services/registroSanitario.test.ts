import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';

// ── About this suite ─────────────────────────────────────────────────────────
// D80 (2026-11-01): produto de ORIGEM ANIMAL (queijo, leite, carne, ovos, mel,
// embutidos) só se anuncia com o registro da inspeção sanitária (SIM/SIE/SIF
// ou selo ARTE). A plataforma não inspeciona — registra a declaração e a mostra
// no anúncio. Aqui: a regra na criação e na edição, o descarte do registro em
// produto comum e a exposição pública do campo.

let vendedorId: string;
const email = () => `test-sanit-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

beforeAll(async () => {
    // Anunciar exige endereço (cidade/UF), retirada ligada e chave Pix — como em todo teste de anúncio.
    vendedorId = (await prisma.usuario.create({ data: { email: email(), email_validado: true, pix_key: 'sanit@pix.test', pix_key_type: 'email', retirada_local: true } })).id;
    const e = await prisma.endereco.create({
        data: { cep: '30110-002', localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200', created_by: vendedorId },
        select: { id: true },
    });
    await prisma.usuarioEndereco.create({ data: { usuario_id: vendedorId, endereco_id: e.id, modified_by: vendedorId, modification_type: 'CREATE' } });
});
afterAll(async () => {
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: vendedorId } }).catch(() => {});
    await prisma.produtoUnidade.deleteMany({ where: { created_by: vendedorId } }).catch(() => {});
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: vendedorId } }).catch(() => {});
    await prisma.endereco.deleteMany({ where: { created_by: vendedorId } }).catch(() => {});
    await prisma.usuario.delete({ where: { id: vendedorId } }).catch(() => {});
});

const base = (extra: Record<string, unknown>) => ({
    titulo: 'Queijo minas',
    unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 40, quantidade_inicial: 3 }],
    perecivel: true,
    ...extra,
});

describe('D80 — origem animal exige registro da inspeção sanitária', () => {
    it('queijo sem registro não publica', async () => {
        await expect(ProdutoVendaService.create(vendedorId, base({ origem_animal: true }) as any)).rejects.toThrow(/inspeção sanitária/);
        await expect(ProdutoVendaService.create(vendedorId, base({ origem_animal: true, registro_sanitario: '  ' }) as any)).rejects.toThrow(/inspeção sanitária/);
    });
    it('queijo com registro publica e o registro sai no anúncio, público', async () => {
        const p: any = await ProdutoVendaService.create(vendedorId, base({ origem_animal: true, registro_sanitario: ' SIM 123/2026 - Ibaiti/PR ' }) as any);
        expect(p.origem_animal).toBe(true);
        expect(p.registro_sanitario).toBe('SIM 123/2026 - Ibaiti/PR');
        const publico: any = await ProdutoVendaService.getById(p.id, null);
        expect(publico.origem_animal).toBe(true);
        expect(publico.registro_sanitario).toBe('SIM 123/2026 - Ibaiti/PR');
    });
    it('produto comum descarta o registro; marcar origem animal depois exige o registro; desmarcar limpa', async () => {
        const p: any = await ProdutoVendaService.create(vendedorId, base({ titulo: 'Alface', registro_sanitario: 'SIM 1' }) as any);
        expect(p.origem_animal).toBe(false);
        expect(p.registro_sanitario).toBeNull();
        await expect(ProdutoVendaService.update(p.id, vendedorId, { origem_animal: true } as any)).rejects.toThrow(/inspeção sanitária/);
        const marcado: any = await ProdutoVendaService.update(p.id, vendedorId, { origem_animal: true, registro_sanitario: 'ARTE 77' } as any);
        expect(marcado.origem_animal).toBe(true);
        expect(marcado.registro_sanitario).toBe('ARTE 77');
        // Limpar o registro de um produto de origem animal não passa.
        await expect(ProdutoVendaService.update(p.id, vendedorId, { registro_sanitario: '' } as any)).rejects.toThrow(/inspeção sanitária/);
        const comum: any = await ProdutoVendaService.update(p.id, vendedorId, { origem_animal: false } as any);
        expect(comum.origem_animal).toBe(false);
        expect(comum.registro_sanitario).toBeNull();
    });
});
