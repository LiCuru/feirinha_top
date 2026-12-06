import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { FreteService } from '../../src/services/marketplace/freteService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { RotaService, valorDelivery, enderecoEmTexto } from '../../src/services/marketplace/rotaService';
import { UserProfileService } from '../../src/services/user/userProfileService';
import { lerRef, refDaCorrida, refConfere, whatsappBr } from '../../src/services/marketplace/motoboyService';

// ── About this suite ─────────────────────────────────────────────────────────
// D114 (2026-11-30): Delivery por distância e motoboy chamado pelo WhatsApp.
//   - valor = taxa fixa + R$/km × km de rota; mapa fora do ar → só a taxa;
//   - o checkout grava os km no pedido;
//   - chamar o motoboy devolve o link assinado; a página pública mostra só
//     bairros/valor até o aceite; o primeiro que aceita leva e recebe a chave
//     que abre endereços e contatos; cancelar mata o link.
// O serviço de mapas é sempre simulado (RotaService.distanciaKm).

let vendedor: any;
let comprador: any;
let outro: any;
let enderecoComprador: string;

async function criarEndereco(userId: string, logradouro: string, bairro: string) {
    const e = await prisma.endereco.create({
        data: { cep: '30110001', logradouro, complemento: 'nº 10, ap 2', bairro, localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200', created_by: userId },
        select: { id: true },
    });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e.id;
}

async function limpar(ids: string[]) {
    await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
}

async function novoTipo() {
    const created = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Alface crespa',
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 20, quantidade_inicial: 9 }],
    } as any);
    return (created as any).variantes[0].id as string;
}

/** Pedido de Delivery já pago. */
async function pedidoPago() {
    const tipoId = await novoTipo();
    const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, quantidade: 2, endereco_id: enderecoComprador, frete_metodo: 'local' });
    await prisma.compra.update({ where: { id: compra.id }, data: { status: 'pago', paid_at: new Date() } });
    return compra;
}

let rota: any;

beforeAll(async () => {
    process.env.EMAIL_VERIFY_SECRET = process.env.EMAIL_VERIFY_SECRET || 'segredo-de-teste-do-motoboy';
    vendedor = await createUserWithPassword({ email: `moto-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `moto-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    outro = await createUserWithPassword({ email: `moto-outro-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'moto@pix.test', pix_key_type: 'email' } });
    await criarEndereco(vendedor.id, 'Rua da Horta', 'Savassi');
    enderecoComprador = await criarEndereco(comprador.id, 'Rua do Comprador', 'Funcionários');
    // O helper já cria um WhatsApp por conta: só fixa os números.
    await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: { in: [vendedor.id, comprador.id] } } });
    await prisma.usuarioWhatsapp.create({ data: { usuario_id: vendedor.id, whatsapp_number: '31999990001', added_by: vendedor.id } });
    await prisma.usuarioWhatsapp.create({ data: { usuario_id: comprador.id, whatsapp_number: '31999990002', added_by: comprador.id } });
});

afterAll(async () => {
    const ids = [vendedor.id, comprador.id, outro.id];
    await limpar(ids);
    await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

beforeEach(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { entrega_local_valor: 5, entrega_local_km_valor: 2 } });
    rota = jest.spyOn(RotaService, 'distanciaKm').mockResolvedValue(4.5);
});

afterEach(() => { jest.restoreAllMocks(); });

describe('peças sem banco', () => {
    it('valorDelivery: taxa + km × R$/km; sem km ou sem valor por km, só a taxa', () => {
        expect(valorDelivery(5, 2, 4.5)).toBe(14);
        expect(valorDelivery(5, 2, null)).toBe(5);
        expect(valorDelivery(5, null, 4.5)).toBe(5);
        expect(valorDelivery(0, 1.33, 3.3)).toBe(4.39);
    });

    it('enderecoEmTexto não leva o complemento e exige cidade e UF', () => {
        expect(enderecoEmTexto({ cep: '30110001', logradouro: 'Rua A', bairro: 'Centro', localidade: 'Belo Horizonte', uf: 'MG' }))
            .toBe('Rua A, Centro, Belo Horizonte - MG, 30110-001, Brasil');
        expect(enderecoEmTexto({ cep: '30110001', localidade: null, uf: 'MG' })).toBeNull();
    });

    it('o link só confere com o nonce do pedido', () => {
        const id = randomUUID();
        const ref = refDaCorrida(id, 'aa');
        const lido = lerRef(ref)!;
        expect(lido.compraId).toBe(id);
        expect(refConfere(id, 'aa', lido.assinatura)).toBe(true);
        expect(refConfere(id, 'bb', lido.assinatura)).toBe(false);
        expect(refConfere(id, null, lido.assinatura)).toBe(false);
        expect(lerRef(`${id}.curta`)).toBeNull();
        expect(lerRef('lixo')).toBeNull();
    });

    it('whatsappBr aceita com e sem 55 e recusa número curto', () => {
        expect(whatsappBr('(31) 99999-0001')).toBe('31999990001');
        expect(whatsappBr('+55 31 99999-0001')).toBe('31999990001');
        expect(whatsappBr('99999')).toBeNull();
    });
});

describe('Delivery por distância', () => {
    it('cobra taxa + km e manda só rua/bairro/cidade ao serviço de mapas', async () => {
        const tipoId = await novoTipo();
        const { grupos } = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], enderecoComprador);
        expect(grupos[0].opcoes).toEqual([{ metodo: 'local', valor: 14, distancia_km: 4.5, por_km: 2, estimado: false }]);
        const [origem, destino] = rota.mock.calls[0];
        expect(origem.logradouro).toBe('Rua da Horta');
        expect(destino.logradouro).toBe('Rua do Comprador');
        expect(origem.complemento).toBeUndefined();
        expect(destino.complemento).toBeUndefined();
    });

    it('mapa fora do ar: cobra só a taxa, marcada como estimada', async () => {
        rota.mockResolvedValue(null);
        const tipoId = await novoTipo();
        const { grupos } = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], enderecoComprador);
        expect(grupos[0].opcoes).toEqual([{ metodo: 'local', valor: 5, distancia_km: null, por_km: 2, estimado: true }]);
    });

    it('sem valor por km o mapa nem é consultado', async () => {
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { entrega_local_km_valor: null } });
        const tipoId = await novoTipo();
        const { grupos } = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], enderecoComprador);
        expect(grupos[0].opcoes).toEqual([{ metodo: 'local', valor: 5 }]);
        expect(rota).not.toHaveBeenCalled();
    });

    it('o checkout recalcula no servidor e grava os km no pedido', async () => {
        const compra = await pedidoPago();
        expect(compra.total).toBeCloseTo(54, 2); // 2 × 20 + 14
        expect(compra.frete.valor).toBe(14);
        expect(compra.frete.distancia_km).toBe(4.5);
    });

    it('valor por km só é aceito com serviço de mapas; 0 volta para a taxa fixa', async () => {
        jest.spyOn(RotaService, 'isConfigured').mockReturnValue(false);
        await expect(UserProfileService.updateEntrega(vendedor.id, { entrega_local_km_valor: 3 })).rejects.toThrow(/mapas/);
        const r = await UserProfileService.updateEntrega(vendedor.id, { entrega_local_km_valor: 0 });
        expect(r.entrega_local_km_valor).toBeNull();
    });
});

describe('Motoboy pelo WhatsApp', () => {
    it('chamar devolve o link e o resumo sem rua nem contato; repetir devolve o mesmo link', async () => {
        const compra = await pedidoPago();
        const a = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        expect(a.ref.startsWith(`${compra.id}.`)).toBe(true);
        expect(a.motoboy).toMatchObject({ valor: 14, aceito_em: null, nome: null });
        expect(a.resumo).toMatchObject({
            retirada: { bairro: 'Savassi', cidade: 'Belo Horizonte', uf: 'MG' },
            entrega: { bairro: 'Funcionários', cidade: 'Belo Horizonte', uf: 'MG' },
            distancia_km: 4.5, valor: 14, volumes: 2,
        });
        expect(JSON.stringify(a.resumo)).not.toMatch(/Rua|9999/);
        const b = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        expect(b.ref).toBe(a.ref);
        // Novo valor oferecido, enquanto ninguém aceitou.
        const c = await CompraService.chamarMotoboy(compra.id, vendedor.id, 18);
        expect(c.resumo.valor).toBe(18);
        expect(c.ref).toBe(a.ref);
    });

    it('só quem pode dar a baixa chama; pedido não pago ou de retirada não chama', async () => {
        const compra = await pedidoPago();
        await expect(CompraService.chamarMotoboy(compra.id, outro.id)).rejects.toThrow(/permissão/);
        await expect(CompraService.chamarMotoboy(compra.id, comprador.id)).rejects.toThrow(/permissão/);
        await prisma.compra.update({ where: { id: compra.id }, data: { status: 'pending' } });
        await expect(CompraService.chamarMotoboy(compra.id, vendedor.id)).rejects.toThrow(/pago/);
    });

    it('página pública: aberta mostra só o resumo; o primeiro aceita, o segundo não; a chave abre os detalhes', async () => {
        const compra = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(compra.id, vendedor.id);

        const aberta: any = await CompraService.verCorrida(ref, null);
        expect(aberta.situacao).toBe('aberta');
        expect(aberta.detalhes).toBeUndefined();
        expect(JSON.stringify(aberta)).not.toMatch(/Rua|9999/);

        await expect(CompraService.aceitarCorrida(ref, { nome: 'Z', whatsapp: '31988887777' })).rejects.toThrow(/nome/);
        await expect(CompraService.aceitarCorrida(ref, { nome: 'Zé Moto', whatsapp: '123' })).rejects.toThrow(/WhatsApp/);

        const aceite = await CompraService.aceitarCorrida(ref, { nome: '  Zé   Moto ', whatsapp: '(31) 98888-7777' });
        expect(aceite.situacao).toBe('sua');
        expect(aceite.detalhes.retirada.endereco).toMatchObject({ logradouro: 'Rua da Horta', complemento: 'nº 10, ap 2' });
        expect(aceite.detalhes.retirada.whatsapp).toBe('31999990001');
        expect(aceite.detalhes.entrega.endereco).toMatchObject({ logradouro: 'Rua do Comprador' });
        expect(aceite.detalhes.entrega.whatsapp).toBe('31999990002');
        expect(aceite.detalhes.itens).toEqual([{ titulo: 'Alface crespa', quantidade: 2 }]);

        await expect(CompraService.aceitarCorrida(ref, { nome: 'Outro Moto', whatsapp: '31977776666' })).rejects.toThrow(/já foi aceita/);

        // Quem só tem o link do grupo não vê nada; chave errada também não.
        expect(await CompraService.verCorrida(ref, null)).toEqual({ situacao: 'aceita' });
        expect(await CompraService.verCorrida(ref, 'x'.repeat(43))).toEqual({ situacao: 'aceita' });
        const minha: any = await CompraService.verCorrida(ref, aceite.chave);
        expect(minha.situacao).toBe('sua');
        expect(minha.detalhes.entrega.nome).toBeTruthy();

        // Quem vende vê quem aceitou, na fila; quem comprou, só o nome.
        const fila: any[] = await CompraService.listEntregas(vendedor.id);
        expect(fila.find((e) => e.id === compra.id).motoboy).toMatchObject({ nome: 'Zé Moto', whatsapp: '31988887777' });
        const doComprador: any = await CompraService.getById(compra.id, comprador.id);
        expect(doComprador.frete.motoboy).toEqual({ nome: 'Zé Moto' });
        // Histórico e aviso a quem vende.
        const acoes = (await prisma.compraStatusEvento.findMany({ where: { compra_id: compra.id }, select: { acao: true } })).map((e) => e.acao);
        expect(acoes).toEqual(expect.arrayContaining(['chamar_motoboy', 'motoboy_aceitou']));
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedor.id, tipo: 'motoboy_aceitou' } })).toBe(1);
    });

    it('dois aceites ao mesmo tempo: um só leva', async () => {
        const compra = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        const r = await Promise.allSettled([
            CompraService.aceitarCorrida(ref, { nome: 'Moto Um', whatsapp: '31911112222' }),
            CompraService.aceitarCorrida(ref, { nome: 'Moto Dois', whatsapp: '31933334444' }),
        ]);
        expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    });

    it('cancelar mata o link e a chave; chamar de novo gera outro link', async () => {
        const compra = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        const aceite = await CompraService.aceitarCorrida(ref, { nome: 'Zé Moto', whatsapp: '31988887777' });
        expect(await CompraService.cancelarMotoboy(compra.id, vendedor.id)).toEqual({ motoboy: null });
        await expect(CompraService.verCorrida(ref, aceite.chave)).rejects.toThrow(/não encontrad/i);
        await expect(CompraService.aceitarCorrida(ref, { nome: 'Zé Moto', whatsapp: '31988887777' })).rejects.toThrow(/não encontrad/i);
        const nova = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        expect(nova.ref).not.toBe(ref);
        expect(nova.motoboy).toMatchObject({ aceito_em: null, nome: null });
        const doComprador: any = await CompraService.getById(compra.id, comprador.id);
        expect(doComprador.frete.motoboy).toBeNull();
    });

    it('pedido entregue ou cancelado: a página diz "encerrada" e não mostra dado nenhum, nem com a chave', async () => {
        const compra = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        const aceite = await CompraService.aceitarCorrida(ref, { nome: 'Zé Moto', whatsapp: '31988887777' });
        await prisma.compra.update({ where: { id: compra.id }, data: { status: 'entregue' } });
        expect(await CompraService.verCorrida(ref, aceite.chave)).toEqual({ situacao: 'encerrada' });
    });

    it('link de outro pedido ou adulterado não abre', async () => {
        const a = await pedidoPago();
        const b = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(a.id, vendedor.id);
        await CompraService.chamarMotoboy(b.id, vendedor.id);
        const assinatura = ref.split('.')[1];
        await expect(CompraService.verCorrida(`${b.id}.${assinatura}`, null)).rejects.toThrow(/não encontrad/i);
        await expect(CompraService.verCorrida(`${a.id}.${'A'.repeat(43)}`, null)).rejects.toThrow(/não encontrad/i);
        await expect(CompraService.verCorrida('qualquer-coisa', null)).rejects.toThrow(/não encontrad/i);
    });
});
