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
import { IdentidadeService } from '../../src/services/user/identidadeService';

// ── About this suite ─────────────────────────────────────────────────────────
// D114 (2026-11-30): Delivery por distância e motoboy chamado pelo WhatsApp.
//   - valor = taxa fixa + R$/km × km de rota; mapa fora do ar → só a taxa;
//   - o checkout grava os km no pedido;
//   - chamar o motoboy devolve o link assinado; a página pública mostra só
//     bairros/valor; cancelar mata o link.
// D125 (2026-12-11): entregador identificado e confirmado.
//   - só pede a corrida quem tem conta com identidade aprovada;
//   - quem vende confirma ou recusa; só o confirmado vê endereços e contatos;
//   - o confirmado avisa que entregou; a baixa continua com quem vende.
// O serviço de mapas é sempre simulado (RotaService.distanciaKm).

let vendedor: any;
let comprador: any;
let outro: any;
// Entregadores: `moto` e `moto2` têm identidade aprovada; `semDoc` não enviou documento.
let moto: any;
let moto2: any;
let semDoc: any;
let enderecoComprador: string;

/** CPF fictício único (o banco não aceita o mesmo CPF em duas contas; aqui só importa existir). */
const cpfDeTeste = () => String(Math.floor(Math.random() * 1e11)).padStart(11, '0');

async function novoEntregador(nome: string, whatsapp: string, identidade: 'aprovada' | 'pendente' | null, comCpf = true) {
    const u = await createUserWithPassword({ email: `moto-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: u.id }, data: { cpf: comCpf ? cpfDeTeste() : null } });
    await prisma.usuarioNome.deleteMany({ where: { usuario_id: u.id } });
    await prisma.usuarioNome.create({ data: { usuario_id: u.id, nome } });
    await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: u.id } });
    await prisma.usuarioWhatsapp.create({ data: { usuario_id: u.id, whatsapp_number: whatsapp, added_by: u.id } });
    if (identidade) {
        const img = await prisma.imagem.create({ data: { imagem_url: `doc-${u.id}`, uploaded_by: u.id }, select: { id: true } });
        await prisma.usuarioIdentidade.create({ data: { usuario_id: u.id, imagem_id: img.id, status: identidade } });
    }
    return u;
}

/** Chama, o entregador pede e quem vende confirma: a corrida fica com `quem`. */
async function corridaConfirmada(compraId: string, quem: any = moto) {
    const { ref } = await CompraService.chamarMotoboy(compraId, vendedor.id);
    await CompraService.pedirCorrida(ref, quem.id, { whatsapp: '31988887777' });
    await CompraService.confirmarMotoboy(compraId, vendedor.id);
    return ref;
}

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
    moto = await novoEntregador('Zé Moto', '31988887777', 'aprovada');
    moto2 = await novoEntregador('Ana Moto', '31977776666', 'aprovada');
    semDoc = await novoEntregador('Sem Documento', '31966665555', null);
});

afterAll(async () => {
    const ids = [vendedor.id, comprador.id, outro.id, moto.id, moto2.id, semDoc.id];
    await limpar(ids);
    await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

beforeEach(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [moto.id, moto2.id, semDoc.id] } } });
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

    it('abrir o link: sem login vê só o resumo; logado recebe os dados da própria conta e o estado do documento', async () => {
        const compra = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        const anonima: any = await CompraService.verCorrida(ref, null);
        expect(anonima.situacao).toBe('aberta');
        expect(anonima.voce).toBeNull();
        expect(anonima.detalhes).toBeUndefined();
        expect(JSON.stringify(anonima)).not.toMatch(/Rua|9999/);

        const logada: any = await CompraService.verCorrida(ref, moto.id);
        expect(logada.voce).toMatchObject({ nome: 'Zé Moto', whatsapp: '31988887777', identidade: 'aprovada', pode: true });
        expect(logada.voce.cpf).toMatch(/^\d{11}$/);
        expect(JSON.stringify(logada)).not.toMatch(/Rua|31999990001|31999990002/);
        const semDocumento: any = await CompraService.verCorrida(ref, semDoc.id);
        expect(semDocumento.voce).toMatchObject({ identidade: 'nenhum', pode: false });
    });

    it('só pede a corrida quem tem identidade aprovada; documento em análise ou ausente não pede', async () => {
        const compra = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        await expect(CompraService.pedirCorrida(ref, semDoc.id, { whatsapp: '31966665555' })).rejects.toThrow(/documento de identidade/);
        const pendente = await novoEntregador('Em Análise', '31955554444', 'pendente');
        try {
            await expect(CompraService.pedirCorrida(ref, pendente.id, { whatsapp: '31955554444' })).rejects.toThrow(/em análise/);
        } finally {
            await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: pendente.id } });
            await prisma.imagem.deleteMany({ where: { uploaded_by: pendente.id } });
            await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: pendente.id } });
            await prisma.usuario.deleteMany({ where: { id: pendente.id } });
        }
        await expect(CompraService.pedirCorrida(ref, moto.id, { whatsapp: '123' })).rejects.toThrow(/WhatsApp/);
        // Identidade aprovada mas sem CPF na conta: não pede, e `pode` diz isso.
        const semCpf = await novoEntregador('Sem CPF', '31944443333', 'aprovada', false);
        try {
            expect(((await CompraService.verCorrida(ref, semCpf.id)) as any).voce).toMatchObject({ cpf: null, identidade: 'aprovada', pode: false });
            await expect(CompraService.pedirCorrida(ref, semCpf.id, { whatsapp: '31944443333' })).rejects.toThrow(/CPF/);
        } finally {
            await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: semCpf.id } });
            await prisma.imagem.deleteMany({ where: { uploaded_by: semCpf.id } });
            await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: semCpf.id } });
            await prisma.usuario.deleteMany({ where: { id: semCpf.id } });
        }
        // Quem comprou e quem vende o pedido não pedem a própria corrida, nem com identidade aprovada.
        for (const u of [comprador, vendedor]) {
            const img = await prisma.imagem.create({ data: { imagem_url: `doc-${u.id}`, uploaded_by: u.id }, select: { id: true } });
            await prisma.usuarioIdentidade.create({ data: { usuario_id: u.id, imagem_id: img.id, status: 'aprovada' } });
        }
        await expect(CompraService.pedirCorrida(ref, comprador.id, { whatsapp: '31999990002' })).rejects.toThrow(/quem comprou/);
        await expect(CompraService.pedirCorrida(ref, vendedor.id, { whatsapp: '31999990001' })).rejects.toThrow(/quem vende/);
        // Nada foi gravado: a corrida continua aberta.
        expect(((await CompraService.verCorrida(ref, null)) as any).situacao).toBe('aberta');
        // Com o gate de identidade desligado (desenvolvimento), quem não tem documento pede.
        const prev = process.env.IDENTIDADE_EXIGIR;
        process.env.IDENTIDADE_EXIGIR = 'false';
        try {
            expect(IdentidadeService.exigida()).toBe(false);
            expect(((await CompraService.pedirCorrida(ref, semDoc.id, { whatsapp: '31966665555' })) as any).situacao).toBe('aguardando');
        } finally {
            if (prev === undefined) delete process.env.IDENTIDADE_EXIGIR; else process.env.IDENTIDADE_EXIGIR = prev;
        }
    });

    it('pedir não mostra endereço; quem vende confirma e só então os endereços abrem, e só para ele', async () => {
        const compra = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(compra.id, vendedor.id);

        const pedido: any = await CompraService.pedirCorrida(ref, moto.id, { whatsapp: '(31) 98888-7777' });
        expect(pedido.situacao).toBe('aguardando');
        expect(pedido.detalhes).toBeUndefined();
        expect(JSON.stringify(pedido)).not.toMatch(/Rua|31999990001|31999990002/);
        // Outro entregador, e quem só tem o link: nada, nem o resumo.
        await expect(CompraService.pedirCorrida(ref, moto2.id, { whatsapp: '31977776666' })).rejects.toThrow(/já pediu/);
        expect(await CompraService.verCorrida(ref, moto2.id)).toEqual({ situacao: 'reservada' });
        expect(await CompraService.verCorrida(ref, null)).toEqual({ situacao: 'reservada' });
        // Sem confirmação, não há o que avisar.
        await expect(CompraService.avisarEntregaDaCorrida(ref, moto.id)).rejects.toThrow(/não encontrad/i);

        // Quem vende vê quem pediu (nome da CONTA, não um nome digitado) e é avisado.
        let fila: any[] = await CompraService.listEntregas(vendedor.id);
        expect(fila.find((e) => e.id === compra.id).motoboy).toMatchObject({ nome: 'Zé Moto', whatsapp: '31988887777', aceito_em: null, identificado: true });
        expect(fila.find((e) => e.id === compra.id).motoboy.pedido_em).toBeInstanceOf(Date);
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedor.id, tipo: 'motoboy_pediu' } })).toBe(1);
        // Quem comprou ainda não vê entregador nenhum.
        expect(((await CompraService.getById(compra.id, comprador.id)) as any).frete.motoboy).toBeNull();

        // Só quem pode dar a baixa confirma.
        await expect(CompraService.confirmarMotoboy(compra.id, moto.id)).rejects.toThrow(/permissão/);
        const conf: any = await CompraService.confirmarMotoboy(compra.id, vendedor.id);
        expect(conf.motoboy.aceito_em).toBeInstanceOf(Date);
        expect(await prisma.notificacao.count({ where: { usuario_id: moto.id, tipo: 'corrida_confirmada' } })).toBe(1);

        const minha: any = await CompraService.verCorrida(ref, moto.id);
        expect(minha.situacao).toBe('sua');
        expect(minha.detalhes.retirada.endereco).toMatchObject({ logradouro: 'Rua da Horta', complemento: 'nº 10, ap 2' });
        expect(minha.detalhes.retirada.whatsapp).toBe('31999990001');
        expect(minha.detalhes.entrega.endereco).toMatchObject({ logradouro: 'Rua do Comprador' });
        expect(minha.detalhes.entrega.whatsapp).toBe('31999990002');
        expect(minha.detalhes.itens).toEqual([{ titulo: 'Alface crespa', quantidade: 2 }]);
        expect(await CompraService.verCorrida(ref, moto2.id)).toEqual({ situacao: 'aceita' });
        expect(await CompraService.verCorrida(ref, null)).toEqual({ situacao: 'aceita' });

        // Depois de confirmado: quem comprou vê o nome; recusar não cabe mais.
        expect(((await CompraService.getById(compra.id, comprador.id)) as any).frete.motoboy).toEqual({ nome: 'Zé Moto' });
        await expect(CompraService.recusarMotoboy(compra.id, vendedor.id)).rejects.toThrow(/Trocar de motoboy/);
        const acoes = (await prisma.compraStatusEvento.findMany({ where: { compra_id: compra.id }, select: { acao: true } })).map((e) => e.acao);
        expect(acoes).toEqual(expect.arrayContaining(['chamar_motoboy', 'motoboy_pediu', 'confirmar_motoboy']));
    });

    it('recusar apaga o pedido do entregador e o mesmo link volta a abrir para outro', async () => {
        const compra = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        await expect(CompraService.recusarMotoboy(compra.id, vendedor.id)).rejects.toThrow(/Nenhum entregador/);
        await expect(CompraService.confirmarMotoboy(compra.id, vendedor.id)).rejects.toThrow(/Nenhum entregador/);
        await CompraService.pedirCorrida(ref, moto.id, { whatsapp: '31988887777' });
        const r: any = await CompraService.recusarMotoboy(compra.id, vendedor.id);
        expect(r.motoboy).toMatchObject({ pedido_em: null, aceito_em: null, nome: null, whatsapp: null });
        expect(await prisma.notificacao.count({ where: { usuario_id: moto.id, tipo: 'corrida_recusada' } })).toBe(1);
        // O recusado volta a ver a corrida aberta, sem endereço; outro pede.
        expect(((await CompraService.verCorrida(ref, moto.id)) as any).situacao).toBe('aberta');
        expect(((await CompraService.pedirCorrida(ref, moto2.id, { whatsapp: '31977776666' })) as any).situacao).toBe('aguardando');
        expect(await CompraService.verCorrida(ref, moto.id)).toEqual({ situacao: 'reservada' });
    });

    it('dois pedidos ao mesmo tempo: um só reserva', async () => {
        const compra = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        const r = await Promise.allSettled([
            CompraService.pedirCorrida(ref, moto.id, { whatsapp: '31988887777' }),
            CompraService.pedirCorrida(ref, moto2.id, { whatsapp: '31977776666' }),
        ]);
        expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    });

    it('cancelar mata o link, tira a corrida do entregador e o avisa; chamar de novo gera outro link', async () => {
        const compra = await pedidoPago();
        const ref = await corridaConfirmada(compra.id);
        expect(await CompraService.cancelarMotoboy(compra.id, vendedor.id)).toEqual({ motoboy: null });
        await expect(CompraService.verCorrida(ref, moto.id)).rejects.toThrow(/não encontrad/i);
        await expect(CompraService.pedirCorrida(ref, moto.id, { whatsapp: '31988887777' })).rejects.toThrow(/não encontrad/i);
        expect(await prisma.notificacao.count({ where: { usuario_id: moto.id, tipo: 'corrida_cancelada' } })).toBe(1);
        const nova = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        expect(nova.ref).not.toBe(ref);
        expect(nova.motoboy).toMatchObject({ pedido_em: null, aceito_em: null, nome: null });
        // A corrida nova não é de ninguém: o entregador antigo a vê aberta, sem endereço.
        expect(((await CompraService.verCorrida(nova.ref, moto.id)) as any).situacao).toBe('aberta');
        const doComprador: any = await CompraService.getById(compra.id, comprador.id);
        expect(doComprador.frete.motoboy).toBeNull();
    });

    it('pedido entregue ou cancelado: a página diz "encerrada" e não mostra dado nenhum, nem ao entregador', async () => {
        const compra = await pedidoPago();
        const ref = await corridaConfirmada(compra.id);
        await prisma.compra.update({ where: { id: compra.id }, data: { status: 'entregue' } });
        expect(await CompraService.verCorrida(ref, moto.id)).toEqual({ situacao: 'encerrada' });
    });

    it('avisar que entregou: só o entregador confirmado; não dá a baixa; avisa quem vende uma vez só', async () => {
        const compra = await pedidoPago();
        const ref = await corridaConfirmada(compra.id);
        // Outra conta, mesmo com identidade aprovada, não avisa.
        await expect(CompraService.avisarEntregaDaCorrida(ref, moto2.id)).rejects.toThrow(/não encontrad/i);
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedor.id, tipo: 'motoboy_avisou' } })).toBe(0);

        const aviso: any = await CompraService.avisarEntregaDaCorrida(ref, moto.id);
        expect(aviso.situacao).toBe('sua');
        expect(aviso.avisou_entrega_em).toBeInstanceOf(Date);
        // O pedido continua aguardando a baixa de quem vende.
        const depois = await prisma.compra.findUniqueOrThrow({ where: { id: compra.id }, select: { status: true } });
        expect(depois.status).toBe('pago');
        expect((await CompraService.historicoEntregas(vendedor.id)).entregas.find((e: any) => e.id === compra.id)).toBeUndefined();
        // Quem vende vê o aviso no card da fila e recebe a notificação.
        const fila: any[] = await CompraService.listEntregas(vendedor.id);
        expect(fila.find((e) => e.id === compra.id).motoboy.avisou_entrega_em).toEqual(aviso.avisou_entrega_em);
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedor.id, tipo: 'motoboy_avisou' } })).toBe(1);
        const acoes = (await prisma.compraStatusEvento.findMany({ where: { compra_id: compra.id }, select: { acao: true } })).map((e) => e.acao);
        expect(acoes).toContain('motoboy_avisou');

        // Avisar de novo: a mesma hora, sem segunda notificação.
        const deNovo: any = await CompraService.avisarEntregaDaCorrida(ref, moto.id);
        expect(deNovo.avisou_entrega_em).toEqual(aviso.avisou_entrega_em);
        expect(await prisma.notificacao.count({ where: { usuario_id: vendedor.id, tipo: 'motoboy_avisou' } })).toBe(1);

        // Quem vende dá a baixa: o pedido entra no histórico com o nome do entregador.
        await CompraService.marcarEntregue(compra.id, vendedor.id);
        const hist = await CompraService.historicoEntregas(vendedor.id);
        expect((hist.entregas.find((e: any) => e.id === compra.id) as any).motoboy).toBe('Zé Moto');
        // Pedido entregue: o aviso não vale mais.
        await expect(CompraService.avisarEntregaDaCorrida(ref, moto.id)).rejects.toThrow(/encerrada/);
    });

    it('trocar de motoboy apaga o aviso de entrega e a conta antiga não avisa na corrida nova', async () => {
        const compra = await pedidoPago();
        const ref = await corridaConfirmada(compra.id);
        await CompraService.avisarEntregaDaCorrida(ref, moto.id);
        await CompraService.cancelarMotoboy(compra.id, vendedor.id);
        const nova = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        expect(nova.motoboy).toMatchObject({ aceito_em: null, avisou_entrega_em: null });
        await CompraService.pedirCorrida(nova.ref, moto2.id, { whatsapp: '31977776666' });
        await CompraService.confirmarMotoboy(compra.id, vendedor.id);
        expect(((await CompraService.verCorrida(nova.ref, moto2.id)) as any).avisou_entrega_em).toBeNull();
        await expect(CompraService.avisarEntregaDaCorrida(nova.ref, moto.id)).rejects.toThrow(/não encontrad/i);
    });

    it('o valor oferecido só muda enquanto ninguém pediu a corrida', async () => {
        const compra = await pedidoPago();
        const { ref } = await CompraService.chamarMotoboy(compra.id, vendedor.id);
        await CompraService.pedirCorrida(ref, moto.id, { whatsapp: '31988887777' });
        const depois = await CompraService.chamarMotoboy(compra.id, vendedor.id, 99);
        expect(depois.resumo.valor).toBe(14);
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
