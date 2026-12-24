import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import axios from 'axios';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { MelhorEnvioService, cifrar, decifrar, valorSegurado, despachoLevaSeguro } from '../../src/services/marketplace/melhorEnvioService';
import { seguroForaDaCotacao } from '../../src/services/marketplace/pacoteFrete';
import { FreteService } from '../../src/services/marketplace/freteService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { UserProfileService } from '../../src/services/user/userProfileService';

// ── Sobre esta suíte ─────────────────────────────────────────────────────────
// Integração com o Melhor Envio, com a API DELES simulada (axios mockado):
// nada aqui prova que o Melhor Envio de verdade aceita estes pedidos — prova
// que o nosso lado faz as chamadas certas, na ordem certa, e trata as falhas.
//   - tokens cifrados no banco; `state` do OAuth assinado e amarrado à pessoa;
//   - cotação: conta conectada → preço do Melhor Envio; sem conta ou com a
//     API deles fora do ar → NÃO há despacho (D117: a estimativa saiu);
//   - etiqueta: carrinho → pagamento → geração; uma por pedido; pagamento
//     recusado desfaz a trava; baixa sem recibo de balcão; cancelamento;
//   - sem etiqueta não há baixa, salvo pedido antigo (cotado antes da D117).

jest.mock('axios');
const ax = axios as any;

const CEP_BH = '30110001';
const CEP_SP = '01001000';
const ORDEM = '9b2f0a3e-1c44-4a0e-8a50-3f5f6f6b7c11';

let vendedor: any;
let comprador: any;
let destinoId: string;
/** Chamadas feitas à API simulada: "POST /caminho". */
let chamadas: string[] = [];
let corpoDoCarrinho: any = null;
/** Liga uma falha no pagamento da etiqueta. */
let pagamentoFalha = false;
let cotacaoFalha = false;

const SERVICOS = [
    { id: 1, name: 'PAC', price: '25.10', custom_price: '21.37', delivery_time: 7, custom_delivery_time: 8, company: { name: 'Correios' }, additional_services: { collect: false } },
    { id: 3, name: '.Package', price: '30.00', custom_price: '28.90', delivery_time: 5, company: { name: 'Jadlog' }, additional_services: { collect: true } },
    { id: 4, name: '.Com', error: 'Serviço indisponível para o trecho' },
];

async function criarEndereco(userId: string, cep: string, localidade: string, uf: string, ibge: string) {
    const e = await prisma.endereco.create({
        data: { cep, localidade, uf, ibge_code: ibge, logradouro: 'Rua das Flores', complemento: 'nº 10, casa 2', bairro: 'Centro', created_by: userId },
        select: { id: true },
    });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e.id;
}

async function limpar(ids: string[]) {
    await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.melhorEnvioConta.deleteMany({ where: { usuario_id: { in: ids } } });
}

async function conectar(usuarioId: string) {
    await prisma.melhorEnvioConta.create({
        data: {
            usuario_id: usuarioId,
            access_token_cifrado: cifrar('access-de-teste'),
            refresh_token_cifrado: cifrar('refresh-de-teste'),
            access_expira_em: new Date(Date.now() + 20 * 24 * 3600_000),
            refresh_expira_em: new Date(Date.now() + 40 * 24 * 3600_000),
            conectado_por: usuarioId,
        },
    });
}

async function novoProduto() {
    const created = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Colar de Sementes',
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 40, quantidade_inicial: 5 }],
        enviavel_correios: true, perecivel: false, peso_gramas: 300,
    } as any);
    return (created as any).variantes[0].id as string;
}

const CHAVE_NOTA = '3'.repeat(44);

/**
 * Pedido pelo método correios, já pago. Por padrão já com a chave da nota
 * fiscal gravada (D158: sem ela não há etiqueta); `comNota: false` deixa sem.
 */
async function pedidoPago(opts: { comNota?: boolean } = {}): Promise<any> {
    const tipoId = await novoProduto();
    const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: destinoId, frete_metodo: 'correios' });
    await (CompraService as any).markPaidByTxid(compra.pix.txid, 'E2E-TEST', {});
    if (opts.comNota !== false) await prisma.compra.update({ where: { id: compra.id }, data: { nota_fiscal_chave: CHAVE_NOTA } });
    return compra;
}

beforeAll(async () => {
    process.env.MELHOR_ENVIO_CLIENT_ID = '123';
    process.env.MELHOR_ENVIO_CLIENT_SECRET = 'segredo-de-teste';
    process.env.MELHOR_ENVIO_REDIRECT_URI = 'https://exemplo.test/melhor-envio/retorno';
    process.env.MELHOR_ENVIO_USER_AGENT = 'Teste (teste@exemplo.test)';
    process.env.MELHOR_ENVIO_TOKEN_KEY = 'ab'.repeat(32);
    process.env.MELHOR_ENVIO_SANDBOX = 'true';
    vendedor = await createUserWithPassword({ email: `me-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `me-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: 'me@pix.test', pix_key_type: 'email' } });
});

afterAll(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
    for (const k of Object.keys(process.env)) if (k.startsWith('MELHOR_ENVIO_')) delete process.env[k];
});

beforeEach(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { entrega_local_valor: null, envio_correios: true, retirada_local: false } });
    await criarEndereco(vendedor.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
    destinoId = await criarEndereco(comprador.id, CEP_SP, 'São Paulo', 'SP', '3550308');
    chamadas = [];
    corpoDoCarrinho = null;
    pagamentoFalha = false;
    cotacaoFalha = false;
    process.env.MELHOR_ENVIO_PREFERIR_COLETA = 'true';
    ax.request.mockReset();
    ax.request.mockImplementation(async (cfg: any): Promise<any> => {
        const caminho = String(cfg.url).replace('https://sandbox.melhorenvio.com.br', '');
        chamadas.push(`${String(cfg.method).toUpperCase()} ${caminho}`);
        // Toda chamada vai com o token da conta e o User-Agent exigido.
        expect(cfg.headers.Authorization).toBe('Bearer access-de-teste');
        expect(cfg.headers['User-Agent']).toBe('Teste (teste@exemplo.test)');
        const falha = (status: number, data: unknown) => Object.assign(new Error('falha'), { response: { status, data } });
        if (caminho === '/api/v2/me/shipment/calculate') {
            if (cotacaoFalha) throw falha(500, { message: 'fora do ar' });
            return { data: SERVICOS };
        }
        if (caminho === '/api/v2/me/cart') { corpoDoCarrinho = cfg.data; return { data: { id: ORDEM, protocol: 'ORD-20261129', price: 28.9, collect: true } }; }
        if (caminho === '/api/v2/me/shipment/checkout') {
            if (pagamentoFalha) throw falha(422, { message: 'Saldo insuficiente' });
            return { data: { purchase: { status: 'paid' } } };
        }
        if (caminho === '/api/v2/me/shipment/generate') return { data: { [ORDEM]: { status: true } } };
        if (caminho === '/api/v2/me/shipment/print') return { data: { url: 'https://sandbox.melhorenvio.com.br/imprimir/abc' } };
        if (caminho === '/api/v2/me/shipment/tracking') return { data: { [ORDEM]: { status: 'posted', tracking: 'aa123456789br', melhorenvio_tracking: 'me26abc12de' } } };
        if (caminho === '/api/v2/me/shipment/cancellable') return { data: { [ORDEM]: { cancellable: true } } };
        if (caminho === '/api/v2/me/shipment/cancel') return { data: { [ORDEM]: { canceled: true } } };
        if (caminho === `/api/v2/me/cart/${ORDEM}`) return { data: {} };
        throw falha(404, { message: `rota não simulada: ${caminho}` });
    });
});

describe('Melhor Envio — guarda dos tokens e do state', () => {
    it('o token vai cifrado para o banco e volta igual', () => {
        const c = cifrar('token-secreto');
        expect(c).not.toContain('token-secreto');
        expect(decifrar(c)).toBe('token-secreto');
        // Mesma entrada, saídas diferentes (IV aleatório).
        expect(cifrar('token-secreto')).not.toBe(c);
    });

    it('o state só vale para quem pediu, sem adulteração', () => {
        const state = MelhorEnvioService.criarState({ usuarioId: vendedor.id }, vendedor.id);
        expect(MelhorEnvioService.lerState(state, vendedor.id)).toEqual({ usuarioId: vendedor.id });
        // Outra pessoa logada não aproveita o retorno.
        expect(() => MelhorEnvioService.lerState(state, comprador.id)).toThrow();
        // Trocar o alvo (ex.: para um grupo alheio) quebra a assinatura.
        const [, sig] = state.split('.');
        const forjado = Buffer.from(JSON.stringify({ a: `g:${randomUUID()}`, u: vendedor.id, e: Date.now() + 60_000 })).toString('base64url');
        expect(() => MelhorEnvioService.lerState(`${forjado}.${sig}`, vendedor.id)).toThrow();
        expect(() => MelhorEnvioService.lerState('lixo', vendedor.id)).toThrow();
    });

    it('a URL de autorização aponta para o sandbox e leva o state', () => {
        const url = new URL(MelhorEnvioService.urlDeAutorizacao({ usuarioId: vendedor.id }, vendedor.id));
        expect(url.origin).toBe('https://sandbox.melhorenvio.com.br');
        expect(url.searchParams.get('redirect_uri')).toBe('https://exemplo.test/melhor-envio/retorno');
        expect(url.searchParams.get('scope')).toContain('shipping-checkout');
        expect(MelhorEnvioService.lerState(url.searchParams.get('state') as string, vendedor.id)).toEqual({ usuarioId: vendedor.id });
    });

    it('concluir a conexão troca o code pelos tokens e guarda cifrado', async () => {
        ax.post.mockResolvedValueOnce({ data: { token_type: 'Bearer', expires_in: 2592000, access_token: 'novo-access', refresh_token: 'novo-refresh' } } as any);
        await MelhorEnvioService.concluirConexao({ usuarioId: vendedor.id }, 'codigo-do-retorno', vendedor.id);
        const [url, corpo] = ax.post.mock.calls[ax.post.mock.calls.length - 1] as any[];
        expect(url).toBe('https://sandbox.melhorenvio.com.br/oauth/token');
        expect(corpo).toMatchObject({ grant_type: 'authorization_code', code: 'codigo-do-retorno', client_id: '123' });
        const conta = await prisma.melhorEnvioConta.findFirstOrThrow({ where: { usuario_id: vendedor.id } });
        expect(conta.access_token_cifrado).not.toContain('novo-access');
        expect(decifrar(conta.access_token_cifrado)).toBe('novo-access');
        expect(await MelhorEnvioService.conectada({ usuarioId: vendedor.id })).not.toBeNull();
        await MelhorEnvioService.desconectar({ usuarioId: vendedor.id });
        expect(await MelhorEnvioService.conectada({ usuarioId: vendedor.id })).toBeNull();
    });

    // 2026-12-13: de quem é a conta do Melhor Envio, e onde mais ela está conectada.
    const TOKENS = { data: { token_type: 'Bearer', expires_in: 2592000, access_token: 'acc', refresh_token: 'ref' } } as any;
    const conta = (id: string, email: string) => ({ data: { id, email, firstname: 'Maria', lastname: 'das Dores', document: '00000000000' } } as any);

    it('a URL de autorização pede também a leitura dos dados da conta', () => {
        const url = new URL(MelhorEnvioService.urlDeAutorizacao({ usuarioId: vendedor.id }, vendedor.id));
        expect((url.searchParams.get('scope') as string).split(' ')).toContain('users-read');
    });

    it('na conexão, pergunta ao Melhor Envio de quem é a conta e guarda id, e-mail e nome (nada além)', async () => {
        ax.post.mockResolvedValueOnce(TOKENS);
        ax.get.mockResolvedValueOnce(conta('779f4d62-c5b4-41e3-b0b0-ae2eb1509825', 'Maria@Exemplo.Test'));
        await MelhorEnvioService.concluirConexao({ usuarioId: vendedor.id }, 'c1', vendedor.id);
        const [url, cfg] = ax.get.mock.calls[ax.get.mock.calls.length - 1] as any[];
        expect(url).toBe('https://sandbox.melhorenvio.com.br/api/v2/me');
        expect(cfg.headers.Authorization).toBe('Bearer acc');
        const linha = await prisma.melhorEnvioConta.findFirstOrThrow({ where: { usuario_id: vendedor.id } });
        expect(linha).toMatchObject({ me_conta_id: '779f4d62-c5b4-41e3-b0b0-ae2eb1509825', me_email: 'maria@exemplo.test', me_nome: 'Maria das Dores' });
        expect(JSON.stringify(linha)).not.toContain('00000000000');
        expect(await MelhorEnvioService.conectadaComIdentidade({ usuarioId: vendedor.id })).toMatchObject({
            conta: { email: 'maria@exemplo.test', nome: 'Maria das Dores' }, tambem_em: [],
        });
    });

    it('a mesma conta conectada em outra pessoa: as duas são avisadas, cada uma com o nome da outra; conta diferente não avisa', async () => {
        await prisma.usuarioNome.create({ data: { usuario_id: vendedor.id, nome: 'Vendedora da Feira' } });
        await prisma.usuarioNome.create({ data: { usuario_id: comprador.id, nome: 'Outra Conta' } });
        ax.post.mockResolvedValueOnce(TOKENS); ax.get.mockResolvedValueOnce(conta('me-1', 'a@exemplo.test'));
        await MelhorEnvioService.concluirConexao({ usuarioId: vendedor.id }, 'c1', vendedor.id);
        ax.post.mockResolvedValueOnce(TOKENS); ax.get.mockResolvedValueOnce(conta('me-1', 'a@exemplo.test'));
        await MelhorEnvioService.concluirConexao({ usuarioId: comprador.id }, 'c2', comprador.id);
        expect((await MelhorEnvioService.conectadaComIdentidade({ usuarioId: vendedor.id }))!.tambem_em).toEqual([{ tipo: 'pessoa', nome: 'Outra Conta' }]);
        expect((await MelhorEnvioService.conectadaComIdentidade({ usuarioId: comprador.id }))!.tambem_em).toEqual([{ tipo: 'pessoa', nome: 'Vendedora da Feira' }]);
        // A outra reconecta com OUTRA conta do Melhor Envio: o aviso some dos dois lados.
        ax.post.mockResolvedValueOnce(TOKENS); ax.get.mockResolvedValueOnce(conta('me-2', 'b@exemplo.test'));
        await MelhorEnvioService.concluirConexao({ usuarioId: comprador.id }, 'c3', comprador.id);
        expect((await MelhorEnvioService.conectadaComIdentidade({ usuarioId: vendedor.id }))!.tambem_em).toEqual([]);
        expect((await MelhorEnvioService.conectadaComIdentidade({ usuarioId: comprador.id }))!.tambem_em).toEqual([]);
        await prisma.melhorEnvioConta.deleteMany({ where: { usuario_id: comprador.id } });
    });

    it('se o Melhor Envio não informar a conta, a conexão vale do mesmo jeito, só fica sem identificação e sem aviso', async () => {
        ax.post.mockResolvedValueOnce(TOKENS);
        ax.get.mockRejectedValueOnce(new Error('403'));
        await MelhorEnvioService.concluirConexao({ usuarioId: vendedor.id }, 'c1', vendedor.id);
        expect(await MelhorEnvioService.conectada({ usuarioId: vendedor.id })).not.toBeNull();
        expect(await MelhorEnvioService.conectadaComIdentidade({ usuarioId: vendedor.id })).toMatchObject({ conta: null, tambem_em: [] });
    });
});

describe('Melhor Envio — cotação', () => {
    // D117 (2026-12-05): não há mais estimativa. Sem conta conectada o
    // despacho não existe para este vendedor.
    it('sem conta conectada não há opção de despacho, o item fica sem entrega e nada sai do servidor', async () => {
        const tipoId = await novoProduto();
        const { grupos } = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], destinoId);
        expect(grupos[0].opcoes.find((o) => o.metodo === 'correios')).toBeUndefined();
        expect(grupos[0].itens_sem_entrega).toHaveLength(1);
        expect(chamadas).toHaveLength(0);
        await expect(CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: destinoId, frete_metodo: 'correios' }))
            .rejects.toThrow(/sem opção de entrega/);
    });

    it('ligar o despacho nas Configurações exige a conta conectada; desligar, não', async () => {
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: false } });
        await expect(UserProfileService.updateEntrega(vendedor.id, { envio_correios: true })).rejects.toThrow(/Conecte a sua conta do Melhor Envio/);
        await conectar(vendedor.id);
        expect((await UserProfileService.updateEntrega(vendedor.id, { envio_correios: true })).envio_correios).toBe(true);
        await prisma.melhorEnvioConta.deleteMany({ where: { usuario_id: vendedor.id } });
        await expect(UserProfileService.updateEntrega(vendedor.id, { envio_correios: false })).resolves.toBeTruthy();
    });

    it('o selo de despacho na vitrine só aparece com a conta conectada, mesmo com a chave ligada', async () => {
        const tipoId = await novoProduto();
        const selo = async () => ((await ProdutoVendaService.search({ q: 'Colar de Sementes', pageSize: 60 })).items as any[])
            .find((i) => i.variantes?.some((v: any) => v.id === tipoId))?.entrega_correios_disponivel;
        expect(await selo()).toBe(false);
        await conectar(vendedor.id);
        expect(await selo()).toBe(true);
    });

    it('marcar um anúncio como enviável só liga o despacho sozinho com a conta conectada', async () => {
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: false } });
        await novoProduto();
        expect((await prisma.usuario.findUnique({ where: { id: vendedor.id }, select: { envio_correios: true } }))?.envio_correios).toBe(false);
        await conectar(vendedor.id);
        await novoProduto();
        expect((await prisma.usuario.findUnique({ where: { id: vendedor.id }, select: { envio_correios: true } }))?.envio_correios).toBe(true);
    });

    it('com conta conectada cota no Melhor Envio: prefere o serviço com coleta, usa o preço da conta e ignora serviço com erro', async () => {
        await conectar(vendedor.id);
        const tipoId = await novoProduto();
        const { grupos } = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 2 }], destinoId);
        const op = grupos[0].opcoes.find((o) => o.metodo === 'correios') as any;
        expect(op).toMatchObject({ estimado: false, valor: 28.9, servico: 'Jadlog .Package', coleta: true, me_servico_id: 3, prazo_dias: 5 });
        expect(chamadas).toEqual(['POST /api/v2/me/shipment/calculate']);
        const cfg = (ax.request.mock.calls[0] as any[])[0];
        // 2 × 300 g = 0,6 kg; CEPs só com dígitos.
        expect(cfg.data).toMatchObject({ from: { postal_code: CEP_BH }, to: { postal_code: CEP_SP }, package: { weight: 0.6 } });
        // O seguro da cotação é o valor dos produtos (2 × R$ 40,00): o mesmo que a etiqueta leva.
        expect(cfg.data.options).toMatchObject({ insurance_value: 80 });
    });

    it('MELHOR_ENVIO_PREFERIR_COLETA=false → o mais barato, com ou sem coleta', async () => {
        process.env.MELHOR_ENVIO_PREFERIR_COLETA = 'false';
        await conectar(vendedor.id);
        const tipoId = await novoProduto();
        const { grupos } = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], destinoId);
        const op = grupos[0].opcoes.find((o) => o.metodo === 'correios') as any;
        expect(op).toMatchObject({ valor: 21.37, servico: 'Correios PAC', coleta: false, me_servico_id: 1, prazo_dias: 8 });
    });

    it('API deles fora do ar → o despacho some desta avaliação, sem erro e sem preço inventado', async () => {
        await conectar(vendedor.id);
        cotacaoFalha = true;
        const tipoId = await novoProduto();
        jest.spyOn(console, 'error').mockImplementation(() => {});
        const { grupos } = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], destinoId);
        expect(grupos[0].opcoes.find((o) => o.metodo === 'correios')).toBeUndefined();
        // Com retirada ligada e o comprador na cidade, o carrinho segue pelos outros métodos.
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { retirada_local: true } });
        const perto = await criarEndereco(comprador.id, CEP_BH, 'Belo Horizonte', 'MG', '3106200');
        const local = await FreteService.avaliar(comprador.id, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], perto);
        expect(local.grupos[0].opcoes.map((o) => o.metodo)).toEqual(['retirada']);
        expect(local.grupos[0].itens_sem_entrega).toHaveLength(0);
    });
});

describe('Melhor Envio — quem despacha com seguro', () => {
    // D158: todo despacho sai com nota, e com nota o seguro é obrigatório.
    it('todo despacho leva seguro, qualquer que seja o perfil e a chave de quem vende', () => {
        for (const perfil of ['mei_dispensado_pf', 'obrigado_sempre', 'produtor_ie', 'nao_contribuinte', null]) {
            expect(despachoLevaSeguro(perfil, false)).toBe(true);
            expect(despachoLevaSeguro(perfil, true)).toBe(true);
        }
    });
    it('aviso "seguro fora da cotação": despacho sem etiqueta, com chave de nota, cotado sem seguro', () => {
        const base = { frete_metodo: 'correios', frete_me_ordem_id: null, frete_seguro: false, nota_fiscal_chave: '1'.repeat(44) };
        expect(seguroForaDaCotacao(base)).toBe(true);
        expect(seguroForaDaCotacao({ ...base, frete_seguro: null })).toBe(true); // pedido anterior ao seguro
        expect(seguroForaDaCotacao({ ...base, frete_seguro: true })).toBe(false);
        expect(seguroForaDaCotacao({ ...base, nota_fiscal_chave: null })).toBe(false);
        expect(seguroForaDaCotacao({ ...base, frete_me_ordem_id: 'x' })).toBe(false);
        expect(seguroForaDaCotacao({ ...base, frete_metodo: 'local' })).toBe(false);
    });
});

describe('Melhor Envio — valor segurado do despacho', () => {
    // 2026-12-07: com nota fiscal o Melhor Envio recusava a etiqueta ("O valor
    // segurado deve ser o mesmo da nota fiscal (se houver) e superior ou
    // igual a R$ 1,00"), porque o seguro ia sempre zerado. Agora todo
    // despacho leva seguro, igual na cotação e na etiqueta.
    it('a soma dos produtos, nunca menos de R$ 1,00', () => {
        expect(valorSegurado([{ quantidade: 1, valorUnitario: 40 }, { quantidade: 1, valorUnitario: 40 }])).toBe(80);
        expect(valorSegurado([{ quantidade: 3, valorUnitario: 0.1 }])).toBe(1);
        expect(valorSegurado([{ quantidade: 2, valorUnitario: 12.345 }])).toBe(24.69);
    });
});

describe('Melhor Envio — etiqueta do pedido', () => {
    // D158 (2026-12-20): a etiqueta só é gerada com a chave da nota no pedido.
    it('sem a chave da nota não há etiqueta e nada vai ao Melhor Envio; com a chave, envio comercial com seguro', async () => {
        await conectar(vendedor.id);
        // A chave antiga de "despachar sem seguro" não tem mais efeito: a cotação vai com seguro.
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { despacho_com_seguro: false } });
        try {
            const compra = await pedidoPago({ comNota: false });
            const cotacao = (ax.request.mock.calls as any[][]).map((c) => c[0]).filter((c) => String(c.url).endsWith('/shipment/calculate')).pop();
            expect(cotacao.data.options).toMatchObject({ insurance_value: 40 });
            expect(compra.frete).toMatchObject({ seguro: true, seguro_fora_da_cotacao: false });
            // Vende só com CPF: no despacho a nota é exigida do mesmo jeito.
            expect(compra.nota_fiscal).toMatchObject({ exigida: true, motivo: 'correios' });
            chamadas = [];
            await expect(CompraService.gerarEtiqueta(compra.id, vendedor.id)).rejects.toThrow(/Anexe a chave da nota fiscal/);
            expect(chamadas).toEqual([]);

            await prisma.compra.update({ where: { id: compra.id }, data: { nota_fiscal_chave: CHAVE_NOTA } });
            await CompraService.gerarEtiqueta(compra.id, vendedor.id);
            expect(corpoDoCarrinho.options).toMatchObject({ non_commercial: false, insurance_value: 40, invoice: { key: CHAVE_NOTA } });
        } finally {
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { despacho_com_seguro: true } });
        }
    });

    it('compra a etiqueta (carrinho → pagamento → geração), grava no pedido e não compra duas vezes', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        expect(compra.frete).toMatchObject({ metodo: 'correios', valor: 28.9, servico: 'Jadlog .Package', coleta: true, etiqueta: null });
        expect(compra.total).toBeCloseTo(68.9, 2);
        chamadas = [];

        const depois: any = await CompraService.gerarEtiqueta(compra.id, vendedor.id);
        expect(chamadas).toEqual(['POST /api/v2/me/cart', 'POST /api/v2/me/shipment/checkout', 'POST /api/v2/me/shipment/generate']);
        expect(depois.frete.etiqueta).toMatchObject({ status: 'generated' });
        expect(depois.frete.custo_real).toBe(28.9);
        // O que foi para o Melhor Envio: serviço do checkout, documentos, nota fiscal.
        expect(corpoDoCarrinho.service).toBe(3);
        expect(corpoDoCarrinho.from).toMatchObject({ postal_code: CEP_BH, city: 'Belo Horizonte', state_abbr: 'MG', number: 'S/N', complement: 'nº 10, casa 2' });
        expect(corpoDoCarrinho.from.document).toMatch(/^\d{11}$/);
        expect(corpoDoCarrinho.to.document).toMatch(/^\d{11}$/);
        expect(corpoDoCarrinho.to.postal_code).toBe(CEP_SP);
        expect(corpoDoCarrinho.products).toEqual([{ name: 'Colar de Sementes', quantity: '1', unitary_value: '40.00' }]);
        // Com a nota: envio comercial, com o seguro do valor dos produtos.
        expect(corpoDoCarrinho.options).toMatchObject({ non_commercial: false, insurance_value: 40, invoice: { key: CHAVE_NOTA } });
        const linha = await prisma.compra.findUniqueOrThrow({ where: { id: compra.id }, select: { frete_me_ordem_id: true, frete_me_protocolo: true } });
        expect(linha).toEqual({ frete_me_ordem_id: ORDEM, frete_me_protocolo: 'ORD-20261129' });
        const evento = await prisma.compraStatusEvento.findFirst({ where: { compra_id: compra.id, acao: 'gerar_etiqueta' } });
        expect(evento).not.toBeNull();

        // Segundo toque: devolve o pedido, sem gastar de novo.
        chamadas = [];
        await CompraService.gerarEtiqueta(compra.id, vendedor.id);
        expect(chamadas).toEqual([]);
    });

    it('só quem pode dar a baixa gera a etiqueta', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        chamadas = [];
        await expect(CompraService.gerarEtiqueta(compra.id, comprador.id)).rejects.toThrow();
        expect(chamadas).toEqual([]);
    });

    it('pagamento recusado: tira do carrinho, solta a trava e explica', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        pagamentoFalha = true;
        chamadas = [];
        await expect(CompraService.gerarEtiqueta(compra.id, vendedor.id)).rejects.toThrow(/Saldo insuficiente/);
        expect(chamadas).toEqual(['POST /api/v2/me/cart', 'POST /api/v2/me/shipment/checkout', `DELETE /api/v2/me/cart/${ORDEM}`]);
        const linha = await prisma.compra.findUniqueOrThrow({ where: { id: compra.id }, select: { frete_me_ordem_id: true, frete_me_status: true, frete_custo_real: true } });
        expect(linha).toEqual({ frete_me_ordem_id: null, frete_me_status: null, frete_custo_real: null });
        // Com saldo, a segunda tentativa passa.
        pagamentoFalha = false;
        const depois: any = await CompraService.gerarEtiqueta(compra.id, vendedor.id);
        expect(depois.frete.etiqueta).not.toBeNull();
    });

    it('imprimir devolve o link e traz o rastreio; a baixa não pede recibo de balcão', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        await CompraService.gerarEtiqueta(compra.id, vendedor.id);
        const imp = await CompraService.imprimirEtiqueta(compra.id, vendedor.id);
        expect(imp).toEqual({ url: 'https://sandbox.melhorenvio.com.br/imprimir/abc', status: 'posted', rastreio: 'ME26ABC12DE' });
        await CompraService.marcarSeparado(compra.id, vendedor.id);
        await CompraService.marcarConferido(compra.id, vendedor.id);
        // Sem código digitado, sem valor, sem recibo: tudo veio da etiqueta.
        const entregue: any = await CompraService.marcarEntregue(compra.id, vendedor.id);
        expect(entregue.status).toBe('entregue');
        expect(entregue.frete).toMatchObject({ rastreio: 'ME26ABC12DE', custo_real: 28.9 });
        // 2026-12-13: no despacho o aviso a quem comprou diz POSTADO, com o rastreio.
        const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: comprador.id, tipo: 'pedido_entregue', ref_id: compra.id }, orderBy: { created_at: 'desc' } });
        expect(aviso?.titulo).toBe('Pedido postado');
        expect(aviso?.corpo).toContain('postado na transportadora');
        expect(aviso?.corpo).toContain('ME26ABC12DE');
        // 2026-12-20: o código gravado é o DO MELHOR ENVIO (não o da transportadora),
        // e o link do pedido com etiqueta é sempre o Melhor Rastreio — mesmo para
        // um código com cara de Correios. Sem etiqueta (pedido antigo), o formato decide.
        expect(aviso?.corpo).toContain('https://www.melhorrastreio.com.br/rastreio/ME26ABC12DE');
        expect(CompraService.linkDeRastreio('AA123456789BR', true)).toBe('https://www.melhorrastreio.com.br/rastreio/AA123456789BR');
        expect(CompraService.linkDeRastreio('AA123456789BR')).toBe('https://rastreamento.correios.com.br/app/index.php?objetos=AA123456789BR');
        expect(CompraService.linkDeRastreio(' 604802117 ')).toBe('https://www.melhorrastreio.com.br/rastreio/604802117');
        expect(aviso?.corpo).not.toContain('entregue');
        // 2026-12-20: o Histórico de entregas mostra a nota fiscal e o rastreio do pedido.
        const hist: any = await CompraService.historicoEntregas(vendedor.id);
        const linha = (hist.entregas ?? hist).find((e: any) => e.id === compra.id);
        expect(linha.nota_fiscal).toMatchObject({ chave: CHAVE_NOTA });
        expect(linha).toMatchObject({ frete_rastreio: 'ME26ABC12DE', etiqueta: true });
        // Despachado: a etiqueta não se cancela mais por aqui.
        await expect(CompraService.cancelarEtiqueta(compra.id, vendedor.id)).rejects.toThrow();
    });

    // D117: a postagem digitada não vale mais para pedido novo.
    it('sem etiqueta não há baixa: nem com rastreio e valor digitados', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        expect(compra.frete.balcao).toBe(false);
        await expect(CompraService.marcarEntregue(compra.id, vendedor.id)).rejects.toThrow(/Gere a etiqueta pelo Melhor Envio/);
        await expect(CompraService.marcarEntregue(compra.id, vendedor.id, 'AA123456789BR', 20)).rejects.toThrow(/Gere a etiqueta pelo Melhor Envio/);
    });

    it('cancelar devolve o pedido ao estado de antes da etiqueta', async () => {
        await conectar(vendedor.id);
        const compra = await pedidoPago();
        await CompraService.gerarEtiqueta(compra.id, vendedor.id);
        chamadas = [];
        const depois: any = await CompraService.cancelarEtiqueta(compra.id, vendedor.id);
        expect(chamadas).toEqual(['POST /api/v2/me/shipment/cancellable', 'POST /api/v2/me/shipment/cancel']);
        expect(depois.frete.etiqueta).toBeNull();
        expect(depois.frete.custo_real).toBeNull();
    });

    // Pedido ANTIGO: feito antes da D117, cotado pela estimativa que existia
    // (sem serviço do Melhor Envio gravado). Desde 2026-12-20 também ele só
    // despacha com etiqueta; a etiqueta escolhe o serviço na hora.
    it('pedido antigo, cotado pela estimativa: não aceita mais a postagem digitada, mas pode ganhar etiqueta', async () => {
        await conectar(vendedor.id);
        const antigo = async () => {
            const c = await pedidoPago();
            await prisma.compra.update({ where: { id: c.id }, data: { frete_me_servico_id: null, frete_servico: 'estimado' } });
            return c.id as string;
        };
        const balcao = await antigo();
        expect(((await CompraService.getById(balcao, vendedor.id)) as any).frete.balcao).toBe(false);
        await expect(CompraService.marcarEntregue(balcao, vendedor.id)).rejects.toThrow(/Gere a etiqueta pelo Melhor Envio/);
        await expect(CompraService.marcarEntregue(balcao, vendedor.id, 'AA123456789BR', 20)).rejects.toThrow(/Gere a etiqueta pelo Melhor Envio/);

        const comEtiqueta = await antigo();
        chamadas = [];
        await CompraService.gerarEtiqueta(comEtiqueta, vendedor.id);
        expect(chamadas[0]).toBe('POST /api/v2/me/shipment/calculate');
        expect(corpoDoCarrinho.service).toBe(3);
    });
});
