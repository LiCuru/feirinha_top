import { describe, it, expect, beforeAll, beforeEach, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GastoService } from '../../src/services/gasto/gastoService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { PixBancoService } from '../../src/services/marketplace/pixBanco/pixBancoService';
import { BancoSimulador } from '../../src/services/marketplace/pixBanco/bancoSimulador';
import { lerConfigPixBanco, lerContasPixBanco } from '../../src/services/marketplace/pixBanco/configPixBanco';
import { receberAvisoPixBanco } from '../../src/controllers/pixSimulador.controllers';
import { PixBancoAvisoService } from '../../src/services/marketplace/pixBanco/pixBancoAvisoService';
import type { Transporte } from '../../src/services/marketplace/pixBanco/clienteApiPix';
import { bancoDoEndereco, conferirCopiaECola } from '../../src/services/marketplace/pixBanco/bancosAceitos';
import { conferirLigacaoDasContas, impressaoDaLigacao } from '../../src/services/marketplace/pixBanco/pixBancoLigacao';
import { crc16, PixManualService } from '../../src/services/marketplace/pixManualService';

process.env.IDENTIDADE_EXIGIR = 'false';

/**
 * Pix conferido pelo banco (D123, 2026-12-09): quem faz o deploy liga, por
 * PIX_BANCO_*, a conta de UM grupo. O banco aqui é o Banco de Mentira (a API
 * Pix do BC respondida em processo), então a suíte percorre o caminho real:
 * checkout de verdade → cobrança no "banco" → varredura → baixa.
 */
const CHAVE_BANCO = 'conta-do-grupo@banco.example';
const CHAVE_GRUPO = 'grupo@pix.example';
/** Um "copia e cola" de COBRANÇA bem formado, apontando para `endereco` (domínio/caminho). */
function codigoDeCobranca(endereco: string): string {
    const campo = (id: string, v: string) => `${id}${String(v.length).padStart(2, '0')}${v}`;
    const semCrc = campo('00', '01') + campo('01', '12') + campo('26', campo('00', 'BR.GOV.BCB.PIX') + campo('25', endereco))
        + campo('52', '0000') + campo('53', '986') + campo('58', 'BR') + campo('59', 'BANCO') + campo('60', 'SAOPAULO')
        + campo('62', campo('05', '***')) + '6304';
    return semCrc + crc16(semCrc);
}
const CODIGO_BOM = codigoDeCobranca('cobrancas.banco.example/v2/' + 'a'.repeat(32));

/** Apaga todo PIX_BANCO_* do ambiente (blocos numerados inclusive). */
function limparVars() {
    for (const v of Object.keys(process.env)) if (v.startsWith('PIX_BANCO_')) delete process.env[v];
}

const EMAIL = (l: string) => `test-pixbanco-${l}-${randomUUID()}@example.com`;

async function makeUser(label: string, _nome: string, pix: string | null = null) {
    // O helper já entrega o que o checkout exige de quem compra: nome, CPF e WhatsApp.
    const u = await createUserWithPassword({ email: EMAIL(label), senha: 'Senha123!', email_validado: true });
    await prisma.usuario.update({ where: { id: u.id }, data: { pix_key: pix, retirada_local: true } });
    return u.id as string;
}

async function enderecoDe(userId: string, cep: string) {
    const e = await prisma.endereco.create({ data: { cep, logradouro: 'Av Paulista', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: userId } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e.id;
}

describe('Pix conferido pelo banco (contas ligadas por PIX_BANCO_*)', () => {
    let gestoraId: string; let compradorId: string; let outraId: string;
    let grupoId: string; let outroGrupoId: string;
    let tipoGrupo: string; let tipoOutroGrupo: string; let tipoPessoal: string;
    let enderecoId: string;

    function ligar(extra: Record<string, string> = {}) {
        limparVars();
        Object.assign(process.env, { PIX_BANCO_GRUPO_ID: grupoId, PIX_BANCO_CHAVE: CHAVE_BANCO, PIX_BANCO_SIMULADOR: 'true', ...extra });
        PixBancoService.reiniciar();
    }

    /** A conta do grupo ligado, como o serviço a enxerga. */
    const conta = () => PixBancoService.contaDe({ grupoId });

    async function pedidoDoGrupo(tipoId = tipoGrupo): Promise<any> {
        const [c] = await CompraService.createFromCart(compradorId, [{ produto_unidade_tipo_id: tipoId, quantidade: 1 }], enderecoId);
        return c;
    }
    const txidDe = async (compraId: string) => (await prisma.pagamentoPix.findUnique({ where: { compra_id: compraId }, select: { txid: true } }))!.txid!;

    async function grupoComAnuncio(nome: string, chave: string) {
        const id = (await GrupoService.create(gestoraId, { nome, repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
        await prisma.grupo.update({ where: { id }, data: { pix_key: chave, pix_key_type: 'email', retirada_local: true } });
        const end = await prisma.endereco.create({ data: { cep: '01310-200', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: gestoraId }, select: { id: true } });
        await prisma.grupoEndereco.create({ data: { grupo_id: id, endereco_id: end.id, principal: true, created_by: gestoraId } });
        const anuncio: any = await ProdutoVendaService.create(gestoraId, {
            titulo: `Mel ${nome}`, unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 12.5, quantidade_inicial: 50 }],
        } as any, id);
        // Anúncio de grupo só vende depois de aprovado pelo grupo.
        await prisma.produtoVenda.update({ where: { id: anuncio.id }, data: { aprovado_em: new Date(), aprovado_por: gestoraId } });
        const tipo = (await prisma.produtoUnidadeTipo.findFirst({ where: { produto_id: anuncio.id }, select: { id: true } }))!.id;
        return { id, tipo };
    }

    beforeAll(async () => {
        BancoSimulador.arquivo = null; // só memória
        gestoraId = await makeUser('gestora', 'Maria Gestora', 'maria@pix.example');
        compradorId = await makeUser('comprador', 'Pedro Comprador');
        outraId = await makeUser('outra', 'Ana de Fora');
        await enderecoDe(gestoraId, '01310-200');
        enderecoId = await enderecoDe(compradorId, '01310-100');
        ({ id: grupoId, tipo: tipoGrupo } = await grupoComAnuncio('Associação do Banco', CHAVE_GRUPO));
        ({ id: outroGrupoId, tipo: tipoOutroGrupo } = await grupoComAnuncio('Outro Grupo', 'outro@pix.example'));
        const pessoal: any = await ProdutoVendaService.create(gestoraId, {
            titulo: 'Alface', unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 8, quantidade_inicial: 50 }],
        } as any);
        tipoPessoal = pessoal.variantes[0].id;
    });

    beforeEach(async () => {
        await prisma.compra.deleteMany({ where: { usuario_comprador_id: compradorId } });
        await prisma.carrinhoItem.deleteMany({ where: { usuario_id: compradorId } }).catch(() => {});
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [gestoraId, compradorId, outraId] } } });
        BancoSimulador.limpar();
        ligar();
    });

    afterAll(async () => {
        limparVars();
        PixBancoService.reiniciar();
        const ids = [gestoraId, compradorId, outraId];
        const grupos = [grupoId, outroGrupoId];
        await prisma.compra.deleteMany({ where: { usuario_comprador_id: { in: ids } } }).catch(() => {});
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.produtoVenda.deleteMany({ where: { OR: [{ grupo_vendedor_id: { in: grupos } }, { usuario_vendedor_id: { in: ids } }] } }).catch(() => {});
        await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.grupoPessoa.deleteMany({ where: { grupo_id: { in: grupos } } }).catch(() => {});
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: { in: grupos } } }).catch(() => {});
        await prisma.grupoEndereco.deleteMany({ where: { grupo_id: { in: grupos } } }).catch(() => {});
        await prisma.grupoNome.deleteMany({ where: { grupo_id: { in: grupos } } }).catch(() => {});
        await prisma.grupo.deleteMany({ where: { id: { in: grupos } } }).catch(() => {});
        await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
        await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    });

    it('o pedido do grupo ligado nasce como cobrança no banco, na chave da conta', async () => {
        const c = await pedidoDoGrupo();
        expect(c.status).toBe('pending');
        expect(c.pix.confirmacao_automatica).toBe(true);
        expect(c.pix.chave).toBe(CHAVE_BANCO);
        expect(c.pix.copia_cola).toContain('/pix-simulador/pagar/');
        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id } });
        expect(pag?.cobranca_banco).toBe('bacen');
        expect(pag?.split_mode).toBe('manual'); // a baixa manual continua valendo como reserva
        const cob = BancoSimulador.cob(pag!.txid!);
        expect(cob?.status).toBe('ATIVA');
        expect(cob?.valor.original).toBe('12.50');
        expect(cob?.chave).toBe(CHAVE_BANCO);
    });

    it('outro grupo e venda pessoal continuam no Pix estático', async () => {
        const g = await pedidoDoGrupo(tipoOutroGrupo);
        expect(g.pix.confirmacao_automatica).toBe(false);
        expect(g.pix.copia_cola).toContain('br.gov.bcb.pix');
        expect(g.pix.chave).toBe('outro@pix.example');
        const p = await pedidoDoGrupo(tipoPessoal);
        expect(p.pix.confirmacao_automatica).toBe(false);
        expect(p.pix.chave).toBe('maria@pix.example');
        expect((await prisma.pagamentoPix.count({ where: { compra_id: { in: [g.id, p.id] }, cobranca_banco: { not: null } } }))).toBe(0);
    });

    it('sem pagamento a varredura não confirma nada; pago no banco, o pedido fecha sozinho', async () => {
        const c = await pedidoDoGrupo();
        expect(await CompraService.varrerPixDoBanco()).toEqual({ conferidos: 1, confirmados: 0 });
        expect((await prisma.compra.findUnique({ where: { id: c.id } }))?.status).toBe('pending');

        const txid = await txidDe(c.id);
        BancoSimulador.pagar(txid);
        expect(await CompraService.varrerPixDoBanco()).toEqual({ conferidos: 1, confirmados: 1 });

        const depois: any = await CompraService.getById(c.id, compradorId);
        expect(depois.status).toBe('pago');
        expect(depois.pix.status).toBe('paid');
        expect(depois.pix.confirmado_pelo_banco).toBe(true);
        expect(depois.pix.confirmacao_automatica).toBe(false);
        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id } });
        expect(pag?.end_to_end_id).toBe(BancoSimulador.cob(txid)!.pix[0].endToEndId);
        expect(pag?.cobranca_banco_encerrada_em).not.toBeNull();
        // A baixa é do sistema (ator nulo), e os dois lados são avisados.
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: c.id, acao: 'pagar' } });
        expect(ev?.ator_id).toBeNull();
        expect(await prisma.notificacao.count({ where: { usuario_id: compradorId, tipo: 'pedido_pago' } })).toBe(1);
        expect(await prisma.notificacao.count({ where: { usuario_id: gestoraId, tipo: 'pagamento_recebido' } })).toBe(1);
        // Encerrada: a rodada seguinte não pergunta mais por ela.
        expect(await CompraService.varrerPixDoBanco()).toEqual({ conferidos: 0, confirmados: 0 });
        // Baixa do banco não se desfaz pelo botão de "desfazer baixa".
        await expect(CompraService.reverterStatus(c.id, gestoraId)).rejects.toThrow(/confirmado pelo banco/i);
    });

    // 2026-12-22: tarifa do banco nas Finanças (pedido dela).
    it('com o percentual informado, a tarifa estimada é gravada na confirmação e aparece nas Finanças do grupo; sem ele, nada', async () => {
        // Sem PIX_BANCO_TARIFA_PERCENTUAL (o beforeEach liga assim): nada é gravado.
        const sem = await pedidoDoGrupo();
        BancoSimulador.pagar(await txidDe(sem.id));
        await CompraService.varrerPixDoBanco();
        expect((await prisma.pagamentoPix.findUnique({ where: { compra_id: sem.id } }))?.tarifa_banco).toBeNull();
        expect(((await GastoService.resumo(gestoraId, {}, grupoId)) as any).tarifa_banco).toBeNull();

        ligar({ PIX_BANCO_TARIFA_PERCENTUAL: '1,19' });
        expect(conta()?.tarifaPercentual).toBe(1.19);
        const c = await pedidoDoGrupo();
        BancoSimulador.pagar(await txidDe(c.id));
        expect(await CompraService.varrerPixDoBanco()).toEqual({ conferidos: 1, confirmados: 1 });
        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id } });
        // 1,19% do valor do Pix, em centavos inteiros.
        const esperado = Math.round(Math.round(Number(pag!.pix_amount) * 100) * 1.19 / 100) / 100;
        expect(esperado).toBeGreaterThan(0);
        expect(Number(pag!.tarifa_banco)).toBe(esperado);

        const r: any = await GastoService.resumo(gestoraId, {}, grupoId);
        expect(r.tarifa_banco).toMatchObject({ recebido: Number(pag!.pix_amount), tarifa: esperado });
        expect(r.tarifa_banco.pedidos).toEqual([expect.objectContaining({ compra_id: c.id, tarifa: esperado })]);
        // Custo do grupo: o split do pedido (quinhões) não muda por causa da tarifa.
        expect(pag!.splits).toEqual((await prisma.pagamentoPix.findUnique({ where: { compra_id: sem.id } }))!.splits);
        // Prestação de contas (consulta): o total aparece, a lista de pedidos não.
        const consulta: any = await GastoService.resumo(gestoraId, {}, grupoId, null, { consulta: true });
        expect(consulta.tarifa_banco.tarifa).toBe(esperado);
        expect(consulta.tarifa_banco.pedidos).toEqual([]);
        // Mudar o percentual depois não reescreve o que já foi gravado.
        ligar({ PIX_BANCO_TARIFA_PERCENTUAL: '3' });
        expect(Number((await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id } }))!.tarifa_banco)).toBe(esperado);
    });

    it('percentual mal escrito não liga a conta', () => {
        ligar({ PIX_BANCO_TARIFA_PERCENTUAL: 'um por cento' });
        const l = lerConfigPixBanco();
        expect(l.estado).toBe('invalido');
        expect(l.estado === 'invalido' ? l.problemas.join(' | ') : '').toMatch(/PIX_BANCO_TARIFA_PERCENTUAL precisa ser um número/);
    });

    it('Pix de valor menor que o do pedido não dá baixa', async () => {
        const c = await pedidoDoGrupo();
        const txid = await txidDe(c.id);
        const cob = BancoSimulador.pagar(txid)!;
        cob.pix[0].valor = '1.00';
        await CompraService.varrerPixDoBanco();
        expect((await prisma.compra.findUnique({ where: { id: c.id } }))?.status).toBe('pending');
    });

    it('"Já paguei": quem comprou pede a conferência agora; gente de fora toma 403', async () => {
        const c = await pedidoDoGrupo();
        await expect(CompraService.conferirPixDoPedido(c.id, outraId)).rejects.toThrow(/acesso/i);
        BancoSimulador.pagar(await txidDe(c.id));
        const r: any = await CompraService.conferirPixDoPedido(c.id, compradorId);
        expect(r.status).toBe('pago');
        // Em pedido sem cobrança no banco não faz nada (e não dá erro).
        const p = await pedidoDoGrupo(tipoPessoal);
        expect((await CompraService.conferirPixDoPedido(p.id, compradorId) as any).status).toBe('pending');
    });

    it('pedido cancelado: a varredura remove a cobrança no banco', async () => {
        const c = await pedidoDoGrupo();
        const txid = await txidDe(c.id);
        await CompraService.cancelar(c.id, compradorId);
        await CompraService.varrerPixDoBanco();
        expect(BancoSimulador.cob(txid)?.status).toBe('REMOVIDA_PELO_USUARIO_RECEBEDOR');
        expect((await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id } }))?.cobranca_banco_encerrada_em).not.toBeNull();
    });

    it('Pix que entrou depois do cancelamento não ressuscita o pedido: avisa os dois lados', async () => {
        const c = await pedidoDoGrupo();
        const txid = await txidDe(c.id);
        await CompraService.cancelar(c.id, compradorId);
        BancoSimulador.pagar(txid); // pagou antes de a varredura remover a cobrança
        await prisma.notificacao.deleteMany({ where: { usuario_id: { in: [gestoraId, compradorId] } } });
        await CompraService.varrerPixDoBanco();
        expect((await prisma.compra.findUnique({ where: { id: c.id } }))?.status).toBe('cancelado');
        const pag = await prisma.pagamentoPix.findUnique({ where: { compra_id: c.id } });
        expect(pag?.pix_status).not.toBe('paid');
        expect(pag?.last_webhook_type).toBe('pix_sem_pedido');
        expect(pag?.end_to_end_id).toBeTruthy();
        expect(await prisma.notificacao.count({ where: { usuario_id: gestoraId, titulo: { contains: 'pedido cancelado' } } })).toBe(1);
        expect(await prisma.notificacao.count({ where: { usuario_id: compradorId, titulo: { contains: 'depois do cancelamento' } } })).toBe(1);
        // Avisa uma vez só.
        await CompraService.varrerPixDoBanco();
        expect(await prisma.notificacao.count({ where: { usuario_id: gestoraId, titulo: { contains: 'pedido cancelado' } } })).toBe(1);
    });

    it('baixa manual continua valendo; depois dela a cobrança é removida no banco', async () => {
        const c = await pedidoDoGrupo();
        const txid = await txidDe(c.id);
        const pago: any = await CompraService.confirmarPagamento(c.id, gestoraId);
        expect(pago.status).toBe('pago');
        expect(pago.pix.confirmado_pelo_banco).toBe(false);
        await CompraService.varrerPixDoBanco();
        expect(BancoSimulador.cob(txid)?.status).toBe('REMOVIDA_PELO_USUARIO_RECEBEDOR');
    });

    it('credencial que pode mais do que cobrar é recusada; o pedido cai no Pix estático do grupo', async () => {
        ligar({ PIX_BANCO_CLIENT_ID: 'feirinha-send', PIX_BANCO_CLIENT_SECRET: 'segredo-dev' }); // o banco de mentira concede pix.send
        const est = await PixBancoService.estado(conta());
        expect(est.ligado).toBe(false);
        expect(est.ligado === false && est.motivo).toBe('recusado');
        expect(est.ligado === false && est.detalhe).toMatch(/pix\.send/);
        const c = await pedidoDoGrupo();
        expect(c.pix.confirmacao_automatica).toBe(false);
        expect(c.pix.copia_cola).toContain('br.gov.bcb.pix');
        expect(c.pix.chave).toBe(CHAVE_GRUPO);
        expect(await CompraService.varrerPixDoBanco()).toEqual({ conferidos: 0, confirmados: 0 });
    });

    it('recusa token sem permissões mesmo com a antiga exceção ativada', async () => {
        const semEscopo: Transporte = async (req) => {
            const r = await BancoSimulador.transporte(req);
            if (req.method === 'POST' && r.data?.access_token) delete r.data.scope;
            return r;
        };
        ligar();
        PixBancoService.reiniciar(semEscopo);
        const est = await PixBancoService.estado(conta());
        expect(est.ligado === false && est.motivo).toBe('recusado');
        ligar({ PIX_BANCO_ACEITAR_SEM_ESCOPOS: 'true' });
        PixBancoService.reiniciar(semEscopo);
        expect(await PixBancoService.estado(conta())).toMatchObject({ ligado: false, motivo: 'recusado' });
        expect((await pedidoDoGrupo()).pix.confirmacao_automatica).toBe(false);
    });

    it('a lista é fixa mesmo em conta numerada que omite scope no pedido de token', async () => {
        limparVars();
        Object.assign(process.env, {
            PIX_BANCO_1_GRUPO_ID: grupoId, PIX_BANCO_1_CHAVE: CHAVE_BANCO,
            PIX_BANCO_1_URL_API: 'https://banco.example/v2', PIX_BANCO_1_URL_TOKEN: 'https://banco.example/oauth/token',
            PIX_BANCO_1_CLIENT_ID: 'cliente', PIX_BANCO_1_CLIENT_SECRET: 'segredo-do-banco',
            PIX_BANCO_1_TOKEN_FORMATO: 'json', PIX_BANCO_1_ESCOPOS: 'nenhum',
            PIX_BANCO_1_ACEITAR_SEM_ESCOPOS: 'true', PIX_BANCO_1_ESCOPOS_PERMITIDOS: 'cob.read cob.write pix.send pix.read',
        });
        for (const scope of [undefined, '', '  ', ['cob.read', 'cob.write'], 'cob.read', 'cob.write',
            'cob.write cob.read pix.send', 'cob.write cob.read pix.read', 'cob.write cob.read webhook.write',
            'cob.write cob.read webhook.read', 'cob.write cob.read cobv.read', 'cob.write cob.read payloadlocation.write']) {
            PixBancoService.reiniciar(async () => ({ status: 200, data: { access_token: 'tk', scope } }));
            expect(await PixBancoService.estado(conta())).toMatchObject({ ligado: false, motivo: 'recusado' });
        }
        PixBancoService.reiniciar(async (req) => {
            expect(req.body).toEqual({ grant_type: 'client_credentials' });
            return { status: 200, data: { access_token: 'tk', scope: 'cob.read cob.write' } };
        });
        expect((await PixBancoService.estado(conta())).ligado).toBe(true);

        process.env.PIX_BANCO_1_ESCOPOS = 'cob.read cob.write pix.send';
        expect(lerContasPixBanco().invalidas[0]?.problemas.join(' ')).toMatch(/PIX_BANCO_1_ESCOPOS/);
    });

    it('revalida cada renovação antes da consulta, remoção, criação ou cadastro do aviso', async () => {
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: SEGREDO });
        const chamadas: string[] = [];
        PixBancoService.reiniciar(async (req) => {
            chamadas.push(req.method);
            const scope = chamadas.length === 1 ? 'cob.write cob.read webhook.write' : 'cob.write cob.read webhook.write pix.write';
            return { status: 200, data: { access_token: 'tk', expires_in: 30, scope } };
        });
        const c = conta()!;
        const txid = 'a'.repeat(32);
        expect((await PixBancoService.estado(c)).ligado).toBe(true);
        await expect(PixBancoService.consultar(c, txid)).rejects.toThrow(/pix\.write/);
        await expect(PixBancoService.remover(c, txid)).rejects.toThrow(/pix\.write/);
        expect(await PixBancoAvisoService.registrarNoBanco(c)).toMatchObject({ resultado: 'falhou' });
        expect(await PixBancoService.criarCobranca(c, { txid, valorCentavos: 100, expiracaoSegundos: 3600 })).toBeNull();
        expect(await PixBancoService.estado(c)).toMatchObject({ ligado: false, motivo: 'recusado' });
        expect(chamadas).toEqual(['POST', 'POST', 'POST', 'POST', 'POST']);
    });

    it('banco fora do ar: o pedido sai pelo Pix estático e a venda não para', async () => {
        ligar();
        PixBancoService.reiniciar(async () => { throw new Error('ECONNREFUSED'); });
        const est = await PixBancoService.estado(conta());
        expect(est.ligado === false && est.motivo).toBe('banco_fora');
        const c = await pedidoDoGrupo();
        expect(c.pix.confirmacao_automatica).toBe(false);
        expect(c.pix.chave).toBe(CHAVE_GRUPO);
    });

    it('banco de verdade: o token vai como formulário com Basic, e os cabeçalhos extras acompanham', async () => {
        const vistos: any[] = [];
        const falso: Transporte = async (req) => {
            vistos.push(req);
            if (req.url === 'https://banco.example/oauth/token') return { status: 200, data: { access_token: 'tk', expires_in: 600, scope: 'cob.write cob.read' } };
            if (req.method === 'PUT') return { status: 201, data: { txid: 'x', status: 'ATIVA', pixCopiaECola: CODIGO_BOM } };
            return { status: 404, data: {} };
        };
        ligar({
            PIX_BANCO_SIMULADOR: 'false', PIX_BANCO_URL_API: 'https://banco.example/pix/v2/', PIX_BANCO_URL_TOKEN: 'https://banco.example/oauth/token',
            PIX_BANCO_CLIENT_ID: 'cid', PIX_BANCO_CLIENT_SECRET: 'sec', PIX_BANCO_CABECALHOS: '{"x-conta":"123"}',
        });
        PixBancoService.reiniciar(falso);
        const txid = 'a'.repeat(32);
        const r = await PixBancoService.criarCobranca(conta()!, { txid, valorCentavos: 1250, expiracaoSegundos: 3600 });
        expect(r?.pixCopiaCola).toBe(CODIGO_BOM);
        const [token, put] = vistos;
        expect(token.headers.Authorization).toBe(`Basic ${Buffer.from('cid:sec').toString('base64')}`);
        expect(token.headers['Content-Type']).toBe('application/x-www-form-urlencoded');
        expect(token.body).toBe('grant_type=client_credentials&scope=cob.write+cob.read');
        expect(put.url).toBe(`https://banco.example/pix/v2/cob/${txid}`);
        expect(put.headers['x-conta']).toBe('123');
        expect(put.body).toMatchObject({ chave: CHAVE_BANCO, valor: { original: '12.50' }, calendario: { expiracao: 3600 } });
        // Cobrança que o banco não conhece (404) não é erro: é "não existe".
        expect(await PixBancoService.consultar(conta()!, txid)).toBeNull();
    });

    // 2026-12-26 (S5 do mapa de riscos): só o arquivo de ambiente não aponta a conta para um banco falso.
    it('endereço de banco fora da lista do código não liga a conta', () => {
        limparVars();
        Object.assign(process.env, {
            PIX_BANCO_GRUPO_ID: grupoId, PIX_BANCO_CHAVE: CHAVE_BANCO, PIX_BANCO_CLIENT_ID: 'cid', PIX_BANCO_CLIENT_SECRET: 'sec',
            PIX_BANCO_URL_API: 'https://banco-do-invasor.test/v2', PIX_BANCO_URL_TOKEN: 'https://banco-do-invasor.test/oauth/token',
        });
        const l = lerConfigPixBanco();
        expect(l.estado).toBe('invalido');
        expect(l.estado === 'invalido' ? l.problemas.join(' | ') : '').toMatch(/PIX_BANCO_URL_API não é de um banco da lista aceita/);
        // Parecido não vale: sufixo colado, usuário no endereço e porta são recusados.
        for (const url of ['https://pix.api.efipay.com.br.invasor.test/v2', 'https://falsoefipay.com.br/v2', 'https://x@pix.api.efipay.com.br/v2', 'https://pix.api.efipay.com.br:8443/v2', 'http://pix.api.efipay.com.br/v2']) {
            expect(bancoDoEndereco(url)).toBeNull();
        }
        expect(bancoDoEndereco('https://pix.api.efipay.com.br/v2')?.nome).toBe('Efí');
        expect(bancoDoEndereco('https://pix-h.api.efipay.com.br/oauth/token')?.nome).toBe('Efí');
    });

    it('o "copia e cola" devolvido pelo banco é conferido: código que não é de cobrança do banco cai no Pix manual', async () => {
        const efi = bancoDoEndereco('https://pix-h.api.efipay.com.br/v2')!;
        // Código real de Homologação do Efí (25/12/2026): passa.
        expect(() => conferirCopiaECola('00020101021226850014BR.GOV.BCB.PIX2563qrcodespix-h.sejaefi.com.br/v2/9b3b98eca4a845bd8ec64e1d0268d1bc5204000053039865802BR5905EFISA6008SAOPAULO62070503***6304C324', efi)).not.toThrow();
        // Cobrança apontando para outro domínio, código de chave solta, CRC errado e lixo: recusados.
        expect(() => conferirCopiaECola(codigoDeCobranca('qrcodes.invasor.test/v2/abc'), efi)).toThrow(/não é um domínio do Efí/);
        expect(() => conferirCopiaECola(codigoDeCobranca('sejaefi.com.br.invasor.test/v2/abc'), efi)).toThrow(/não é um domínio do Efí/);
        expect(() => conferirCopiaECola(PixManualService.montarCopiaCola({ chave: 'invasor@pix.example', valor: 12.5, nome: 'Fulana' }), efi)).toThrow(/não é de cobrança/);
        expect(() => conferirCopiaECola(CODIGO_BOM.slice(0, -4) + '0000', bancoDoEndereco('https://banco.example/v2')!)).toThrow(/CRC/);
        expect(() => conferirCopiaECola('000201...', efi)).toThrow();

        // No caminho de verdade: o "banco" devolve um código de outro lugar e o pedido não usa a cobrança dele.
        const ruim = codigoDeCobranca('qrcodes.invasor.test/v2/abc');
        ligar({
            PIX_BANCO_SIMULADOR: 'false', PIX_BANCO_URL_API: 'https://banco.example/v2', PIX_BANCO_URL_TOKEN: 'https://banco.example/oauth/token',
            PIX_BANCO_CLIENT_ID: 'cid', PIX_BANCO_CLIENT_SECRET: 'sec',
        });
        PixBancoService.reiniciar(async (req) => {
            if (req.url === 'https://banco.example/oauth/token') return { status: 200, data: { access_token: 'tk', expires_in: 600, scope: 'cob.write cob.read' } };
            if (req.method === 'PUT') return { status: 201, data: { txid: 'x', status: 'ATIVA', pixCopiaECola: ruim } };
            return { status: 404, data: {} };
        });
        expect(await PixBancoService.criarCobranca(conta()!, { txid: 'b'.repeat(32), valorCentavos: 1250, expiracaoSegundos: 3600 })).toBeNull();
        const c = await pedidoDoGrupo();
        expect(c.pix.confirmacao_automatica).toBe(false);
        expect(c.pix.copia_cola).not.toBe(ruim);
    });

    it('a ligação da conta que muda entre partidas é registrada e conta como mudança; igual não', async () => {
        ligar({
            PIX_BANCO_SIMULADOR: 'false', PIX_BANCO_URL_API: 'https://banco.example/v2', PIX_BANCO_URL_TOKEN: 'https://banco.example/oauth/token',
            PIX_BANCO_CLIENT_ID: 'cid', PIX_BANCO_CLIENT_SECRET: 'sec',
        });
        const registros = () => prisma.moderacaoEvento.count({ where: { alvo_tipo: 'pix_banco', alvo_id: grupoId, acao: 'pix_banco_ligacao' } });
        await prisma.moderacaoEvento.deleteMany({ where: { alvo_tipo: 'pix_banco', alvo_id: grupoId } });
        const antes = conta()!;
        expect(impressaoDaLigacao(antes)).not.toContain(CHAVE_BANCO); // a chave não é gravada, só um resumo
        expect(impressaoDaLigacao(antes)).not.toContain('sec');
        expect(await conferirLigacaoDasContas([antes])).toBe(0); // primeira vez: só registra
        expect(await registros()).toBe(1);
        expect(await conferirLigacaoDasContas([antes])).toBe(0); // igual: nada
        expect(await registros()).toBe(1);
        process.env.PIX_BANCO_CHAVE = 'outra-conta@banco.example';
        PixBancoService.reiniciar();
        expect(await conferirLigacaoDasContas([conta()!])).toBe(1); // a chave mudou
        expect(await registros()).toBe(2);
        await prisma.moderacaoEvento.deleteMany({ where: { alvo_tipo: 'pix_banco', alvo_id: grupoId } });
    });

    it('configuração: desligado sem o grupo; incompleta ou insegura não liga', () => {
        limparVars();
        expect(lerConfigPixBanco().estado).toBe('desligado');
        process.env.PIX_BANCO_GRUPO_ID = grupoId;
        process.env.PIX_BANCO_CHAVE = CHAVE_BANCO;
        process.env.PIX_BANCO_URL_API = 'http://banco.example/v2'; // sem https
        const l = lerConfigPixBanco();
        expect(l.estado).toBe('invalido');
        const problemas = l.estado === 'invalido' ? l.problemas.join(' | ') : '';
        expect(problemas).toMatch(/PIX_BANCO_URL_API precisa começar com https/);
        expect(problemas).toMatch(/falta PIX_BANCO_URL_TOKEN/);
        expect(problemas).toMatch(/falta PIX_BANCO_CLIENT_ID/);
        process.env.PIX_BANCO_GRUPO_ID = 'nao-e-uuid';
        expect(lerConfigPixBanco().estado).toBe('invalido');
        // O banco de mentira não existe em produção.
        const antes = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        process.env.PIX_BANCO_GRUPO_ID = grupoId;
        process.env.PIX_BANCO_SIMULADOR = 'true';
        expect(lerConfigPixBanco().estado).toBe('invalido');
        process.env.NODE_ENV = antes;
    });
    // ── D124: quantas contas quiser, uma por dono, todas pelo ambiente ──────
    it('várias contas: dois grupos e uma pessoa, cada pedido nasce na conta de quem vendeu', async () => {
        limparVars();
        Object.assign(process.env, {
            PIX_BANCO_SIMULADOR: 'true',
            PIX_BANCO_1_GRUPO_ID: grupoId, PIX_BANCO_1_CHAVE: 'conta-1@banco.example',
            PIX_BANCO_2_GRUPO_ID: outroGrupoId, PIX_BANCO_2_CHAVE: 'conta-2@banco.example',
            PIX_BANCO_3_USUARIO_ID: gestoraId, PIX_BANCO_3_CHAVE: 'conta-da-maria@banco.example',
        });
        PixBancoService.reiniciar();
        expect(PixBancoService.contas().map((c) => c.rotulo)).toEqual(['PIX_BANCO_1', 'PIX_BANCO_2', 'PIX_BANCO_3']);

        const a = await pedidoDoGrupo(tipoGrupo);
        const b = await pedidoDoGrupo(tipoOutroGrupo);
        const p = await pedidoDoGrupo(tipoPessoal);
        expect([a, b, p].map((c) => c.pix.chave)).toEqual(['conta-1@banco.example', 'conta-2@banco.example', 'conta-da-maria@banco.example']);
        expect([a, b, p].every((c) => c.pix.confirmacao_automatica === true)).toBe(true);

        // Paga só a venda pessoal: só ela vira "pago".
        BancoSimulador.pagar(await txidDe(p.id));
        expect(await CompraService.varrerPixDoBanco()).toEqual({ conferidos: 3, confirmados: 1 });
        expect((await CompraService.getById(p.id, compradorId)).status).toBe('pago');
        expect((await CompraService.getById(a.id, compradorId)).status).toBe('pending');
    });

    it('a conta pessoal não vale para a venda que a pessoa faz pelo grupo', async () => {
        limparVars();
        Object.assign(process.env, { PIX_BANCO_SIMULADOR: 'true', PIX_BANCO_1_USUARIO_ID: gestoraId, PIX_BANCO_1_CHAVE: 'conta-da-maria@banco.example' });
        PixBancoService.reiniciar();
        const doGrupo = await pedidoDoGrupo(tipoGrupo);
        expect(doGrupo.pix.confirmacao_automatica).toBe(false);
        expect(doGrupo.pix.chave).toBe(CHAVE_GRUPO);
        const pessoal = await pedidoDoGrupo(tipoPessoal);
        expect(pessoal.pix.confirmacao_automatica).toBe(true);
    });

    it('uma conta recusada ou mal escrita não desliga as outras', async () => {
        limparVars();
        Object.assign(process.env, {
            PIX_BANCO_SIMULADOR: 'true',
            PIX_BANCO_1_GRUPO_ID: grupoId, PIX_BANCO_1_CHAVE: 'conta-1@banco.example',
            PIX_BANCO_1_CLIENT_ID: 'feirinha-send', PIX_BANCO_1_CLIENT_SECRET: 'segredo-dev', // pode enviar Pix: recusada
            PIX_BANCO_2_GRUPO_ID: outroGrupoId, PIX_BANCO_2_CHAVE: 'conta-2@banco.example',
            PIX_BANCO_3_USUARIO_ID: 'nao-e-uuid', PIX_BANCO_3_CHAVE: 'x',
            PIX_BANCO_4_GRUPO_ID: outroGrupoId, PIX_BANCO_4_CHAVE: 'repetida@banco.example', // mesmo dono do bloco 2
        });
        PixBancoService.reiniciar();
        expect(PixBancoService.invalidas().map((i) => i.rotulo)).toEqual(['PIX_BANCO_3', 'PIX_BANCO_4']);
        const recusado = await pedidoDoGrupo(tipoGrupo);
        expect(recusado.pix.confirmacao_automatica).toBe(false);
        expect(recusado.pix.chave).toBe(CHAVE_GRUPO);
        const ligado = await pedidoDoGrupo(tipoOutroGrupo);
        expect(ligado.pix.confirmacao_automatica).toBe(true);
        expect(ligado.pix.chave).toBe('conta-2@banco.example');
    });

    it('bloco tirado do ambiente: a cobrança aberta fica quieta e a baixa manual segue valendo', async () => {
        const c = await pedidoDoGrupo();
        const txid = await txidDe(c.id);
        BancoSimulador.pagar(txid);
        limparVars();
        PixBancoService.reiniciar();
        expect(lerContasPixBanco().contas).toHaveLength(0);
        await CompraService.conferirPixPorTxid(txid); // sem conta: não pergunta a ninguém
        expect((await CompraService.getById(c.id, compradorId)).status).toBe('pending');
        ligar();
        await CompraService.conferirPixPorTxid(txid);
        expect((await CompraService.getById(c.id, compradorId)).status).toBe('pago');
    });

    it('modo de teste do aviso (PIX_BANCO_SO_WEBHOOK): varredura e "Já paguei" não consultam o banco; só o aviso fecha o pedido', async () => {
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: 'c'.repeat(48), PIX_BANCO_SO_WEBHOOK: 'true' });
        expect(PixBancoService.somenteWebhook()).toBe(true);
        const c = await pedidoDoGrupo();
        const paga = BancoSimulador.pagar(await txidDe(c.id))!;
        // Pago no banco, mas ninguém pergunta: o pedido continua aguardando.
        expect(await CompraService.varrerPixDoBanco()).toEqual({ conferidos: 0, confirmados: 0 });
        expect((await CompraService.conferirPixDoPedido(c.id, compradorId)).status).toBe('pending');
        await CompraService.conferirPixPorTxid(paga.txid);
        expect((await prisma.compra.findUnique({ where: { id: c.id }, select: { status: true } }))?.status).toBe('pending');
        // Só o aviso do banco fecha.
        const contaDoAviso = PixBancoAvisoService.contaDoSegredo('c'.repeat(48))!;
        expect(await PixBancoAvisoService.processar(contaDoAviso, { pix: paga.pix })).toBe(1);
        expect((await prisma.compra.findUnique({ where: { id: c.id }, select: { status: true } }))?.status).toBe('pago');
        // Em produção a linha não vale, e a API nem sobe com ela.
        const antes = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try { expect(PixBancoService.somenteWebhook()).toBe(false); } finally { process.env.NODE_ENV = antes; }
        const { problemasDeConfiguracao } = await import('../../src/utils/configGuard');
        expect(problemasDeConfiguracao({ ...process.env, NODE_ENV: 'production', PIX_BANCO_SO_WEBHOOK: 'true' }).join(' ')).toMatch(/PIX_BANCO_SO_WEBHOOK/);
    });

    it('venda de grupo paga: avisa também quem cuida das finanças do grupo, com o valor e o nome do grupo, uma vez por pessoa', async () => {
        // `outraId` passa a gerenciar as finanças do grupo; não vendeu nem publicou nada.
        const par = await prisma.$transaction([
            prisma.funcionalidade.findFirstOrThrow({ where: { funcionalidade: 'financeiro' }, select: { id: true } }),
            prisma.acesso.findFirstOrThrow({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        const acesso = await prisma.grupoUsuarioFuncionalidadeAcesso.create({
            data: { grupo_id: grupoId, usuario_id: outraId, funcionalidade_id: par[0].id, acesso_id: par[1].id, granted_by: gestoraId, accepted_at: new Date() },
        });
        try {
            const c = await pedidoDoGrupo();
            BancoSimulador.pagar(await txidDe(c.id));
            expect(await CompraService.varrerPixDoBanco()).toEqual({ conferidos: 1, confirmados: 1 });
            const doFinanceiro = await prisma.notificacao.findMany({ where: { usuario_id: outraId, tipo: 'pagamento_recebido' } });
            expect(doFinanceiro).toHaveLength(1);
            expect(doFinanceiro[0].corpo).toMatch(/O grupo Associação do Banco recebeu um Pix de R\$\s?12,50 de um pedido\./);
            // Quem criou o grupo é também a vendedora do pedido: um aviso só.
            expect(await prisma.notificacao.count({ where: { usuario_id: gestoraId, tipo: 'pagamento_recebido' } })).toBe(1);
            // Quem comprou recebe o aviso dela, não o de quem vende.
            expect(await prisma.notificacao.count({ where: { usuario_id: compradorId, tipo: 'pagamento_recebido' } })).toBe(0);
        } finally {
            await prisma.grupoUsuarioFuncionalidadeAcesso.delete({ where: { id: acesso.id } });
        }
    });

    // ── Aviso do banco (webhook), D164 ──────────────────────────────────────
    const SEGREDO = 'a'.repeat(40) + '0123456789abcdefABCDEF_-';
    const OUTRO_SEGREDO = 'b'.repeat(64);
    const statusDe = async (id: string) => (await prisma.compra.findUnique({ where: { id }, select: { status: true } }))?.status;

    it('aviso: com o segredo certo o pedido fecha na hora, sem esperar a varredura', async () => {
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: SEGREDO });
        const c = await pedidoDoGrupo();
        const txid = await txidDe(c.id);
        const paga = BancoSimulador.pagar(txid)!;

        const contaDoAviso = PixBancoAvisoService.contaDoSegredo(SEGREDO);
        expect(contaDoAviso?.rotulo).toBe('PIX_BANCO');
        // O corpo é o do Banco Central: { pix: [{ endToEndId, txid, valor, horario }] }.
        expect(await PixBancoAvisoService.processar(contaDoAviso!, { pix: paga.pix })).toBe(1);

        const depois: any = await CompraService.getById(c.id, compradorId);
        expect(depois.status).toBe('pago');
        expect(depois.pix.confirmado_pelo_banco).toBe(true);
        expect(await prisma.notificacao.count({ where: { usuario_id: compradorId, tipo: 'pedido_pago' } })).toBe(1);
        // Aviso repetido (o banco reenvia): cobrança já encerrada, nada a fazer.
        expect(await PixBancoAvisoService.processar(contaDoAviso!, { pix: paga.pix })).toBe(0);
        expect(await prisma.notificacao.count({ where: { usuario_id: compradorId, tipo: 'pedido_pago' } })).toBe(1);
    });

    it('aviso falso não dá baixa: quem decide é a resposta do banco, não o que o aviso diz', async () => {
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: SEGREDO });
        const c = await pedidoDoGrupo();
        const txid = await txidDe(c.id);
        const contaDoAviso = PixBancoAvisoService.contaDoSegredo(SEGREDO)!;
        // Ninguém pagou no banco; o "aviso" jura que sim, com valor e tudo.
        const falso = { pix: [{ endToEndId: 'E00000000202612251200abcdefghijk', txid, valor: '12.50', horario: new Date().toISOString() }] };
        expect(await PixBancoAvisoService.processar(contaDoAviso, falso)).toBe(1); // perguntou ao banco…
        expect(await statusDe(c.id)).toBe('pending'); // …e o banco disse que não
        expect(BancoSimulador.cob(txid)?.status).toBe('ATIVA');
    });

    it('aviso: segredo errado, curto ou de conta sem aviso não acha conta nenhuma', async () => {
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: SEGREDO });
        expect(PixBancoAvisoService.contaDoSegredo(OUTRO_SEGREDO)).toBeNull();
        expect(PixBancoAvisoService.contaDoSegredo('curto')).toBeNull();
        expect(PixBancoAvisoService.contaDoSegredo(undefined)).toBeNull();
        expect(PixBancoAvisoService.contaDoSegredo(null)).toBeNull();
        ligar(); // conta ligada, mas sem aviso
        expect(PixBancoAvisoService.contaDoSegredo(SEGREDO)).toBeNull();
        expect(PixBancoAvisoService.urlDoAviso(conta()!)).toBeNull();
    });

    it('aviso: txid desconhecido, corpo torto e excesso de txids são ignorados sem consultar o banco', async () => {
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: SEGREDO });
        const contaDoAviso = PixBancoAvisoService.contaDoSegredo(SEGREDO)!;
        expect(await PixBancoAvisoService.processar(contaDoAviso, {})).toBe(0); // o teste de endereço do banco
        expect(await PixBancoAvisoService.processar(contaDoAviso, { pix: 'x' })).toBe(0);
        expect(await PixBancoAvisoService.processar(contaDoAviso, { pix: [{ txid: 'a'.repeat(30) }, { txid: "x' OR 1=1" }, null, 7] })).toBe(0);
        const muitos = Array.from({ length: 80 }, (_, i) => ({ txid: `${'t'.repeat(28)}${String(i).padStart(2, '0')}` }));
        expect(PixBancoAvisoService.txidsDoAviso({ pix: muitos })).toHaveLength(20);
    });

    it('aviso de uma conta não confere pedido de outra conta', async () => {
        limparVars();
        Object.assign(process.env, {
            PIX_BANCO_SIMULADOR: 'true',
            PIX_BANCO_1_GRUPO_ID: grupoId, PIX_BANCO_1_CHAVE: CHAVE_BANCO, PIX_BANCO_1_WEBHOOK_SEGREDO: SEGREDO,
            PIX_BANCO_2_GRUPO_ID: outroGrupoId, PIX_BANCO_2_CHAVE: 'outro@banco.example', PIX_BANCO_2_WEBHOOK_SEGREDO: OUTRO_SEGREDO,
        });
        PixBancoService.reiniciar();
        const c = await pedidoDoGrupo(); // pedido do grupo 1
        const txid = await txidDe(c.id);
        const paga = BancoSimulador.pagar(txid)!;
        const conta2 = PixBancoAvisoService.contaDoSegredo(OUTRO_SEGREDO)!;
        expect(conta2.rotulo).toBe('PIX_BANCO_2');
        expect(await PixBancoAvisoService.processar(conta2, { pix: paga.pix })).toBe(0);
        expect(await statusDe(c.id)).toBe('pending');
        const conta1 = PixBancoAvisoService.contaDoSegredo(SEGREDO)!;
        expect(await PixBancoAvisoService.processar(conta1, { pix: paga.pix })).toBe(1);
        expect(await statusDe(c.id)).toBe('pago');
    });

    it('aviso que chega logo depois de um "Já paguei" não se perde: confere quando a janela abre', async () => {
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: SEGREDO });
        const c = await pedidoDoGrupo();
        const txid = await txidDe(c.id);
        await CompraService.conferirPixDoPedido(c.id, compradorId); // consulta agora: ainda não pagou
        const paga = BancoSimulador.pagar(txid)!;
        const contaDoAviso = PixBancoAvisoService.contaDoSegredo(SEGREDO)!;
        expect(await PixBancoAvisoService.processar(contaDoAviso, { pix: paga.pix })).toBe(1); // agendada
        expect(await PixBancoAvisoService.processar(contaDoAviso, { pix: paga.pix })).toBe(1); // a mesma, não empilha
        expect(await statusDe(c.id)).toBe('pending');
        await new Promise((r) => setTimeout(r, 3600));
        expect(await statusDe(c.id)).toBe('pago');
    }, 15_000);

    it('aviso: o endereço é cadastrado no banco; credencial sem a permissão segue ligada, só sem aviso', async () => {
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: SEGREDO, PIX_BANCO_WEBHOOK_URL_BASE: 'https://api.feirinha.example/' });
        expect(await PixBancoAvisoService.registrarNoBanco(conta()!)).toEqual({ resultado: 'registrado' });
        const url = BancoSimulador.webhookDe(CHAVE_BANCO)!;
        expect(url).toBe(`https://api.feirinha.example/pix-banco/aviso/${SEGREDO}`);
        // O servidor tira o segredo da URL antes dos logs, com ou sem o "/pix" que há banco que acrescenta.
        expect(PixBancoAvisoService.separarSegredo(new URL(url).pathname)).toBe(SEGREDO);
        expect(PixBancoAvisoService.separarSegredo(`/pix-banco/aviso/${SEGREDO}/pix`)).toBe(SEGREDO);
        expect(PixBancoAvisoService.separarSegredo(`/pix-banco/aviso/${SEGREDO}/outra/coisa`)).toBeNull();
        expect(PixBancoAvisoService.separarSegredo('/pix-banco/aviso/')).toBeNull();

        BancoSimulador.limpar();
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: SEGREDO, PIX_BANCO_CLIENT_ID: 'feirinha-semaviso', PIX_BANCO_CLIENT_SECRET: 'segredo-dev' });
        const r = await PixBancoAvisoService.registrarNoBanco(conta()!);
        expect(r.resultado).toBe('sem_permissao');
        expect(BancoSimulador.webhookDe(CHAVE_BANCO)).toBeNull();
        expect((await PixBancoService.estado(conta())).ligado).toBe(true);
        expect((await pedidoDoGrupo()).pix.confirmacao_automatica).toBe(true);
    });

    it('aviso: banco de verdade pede https no endereço público e a permissão de cadastrar o aviso', () => {
        limparVars();
        Object.assign(process.env, {
            PIX_BANCO_GRUPO_ID: grupoId, PIX_BANCO_CHAVE: CHAVE_BANCO,
            PIX_BANCO_URL_API: 'https://banco.example/v2', PIX_BANCO_URL_TOKEN: 'https://banco.example/oauth/token',
            PIX_BANCO_CLIENT_ID: 'cliente', PIX_BANCO_CLIENT_SECRET: 'segredo-do-banco',
            PIX_BANCO_WEBHOOK_SEGREDO: SEGREDO,
        });
        const l = lerConfigPixBanco();
        expect(l.estado).toBe('ok');
        if (l.estado !== 'ok') return;
        expect(l.config.escopos).toEqual(['cob.write', 'cob.read', 'webhook.write']);
        expect(PixBancoAvisoService.urlDoAviso(l.config)).toBeNull(); // sem endereço público
        process.env.PIX_BANCO_WEBHOOK_URL_BASE = 'http://api.feirinha.example';
        expect(PixBancoAvisoService.urlDoAviso(l.config)).toBeNull(); // http não serve
        process.env.PIX_BANCO_WEBHOOK_URL_BASE = 'https://api.feirinha.example';
        expect(PixBancoAvisoService.urlDoAviso(l.config)).toBe(`https://api.feirinha.example/pix-banco/aviso/${SEGREDO}`);
        // Omitir scope no pedido não dispensa a conferência da resposta.
        process.env.PIX_BANCO_ESCOPOS = 'nenhum';
        expect((lerConfigPixBanco() as any).config.escopos).toEqual([]);
        delete process.env.PIX_BANCO_ESCOPOS; delete process.env.PIX_BANCO_WEBHOOK_SEGREDO;
        expect((lerConfigPixBanco() as any).config.escopos).toEqual(['cob.write', 'cob.read']);
    });

    it('aviso: segredo fraco não liga a conta, e duas contas não dividem o mesmo segredo', () => {
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: 'curto-demais' });
        const l = lerConfigPixBanco();
        expect(l.estado).toBe('invalido');
        expect(l.estado === 'invalido' && l.problemas.join(' ')).toMatch(/WEBHOOK_SEGREDO/);
        limparVars();
        Object.assign(process.env, {
            PIX_BANCO_SIMULADOR: 'true',
            PIX_BANCO_1_GRUPO_ID: grupoId, PIX_BANCO_1_CHAVE: CHAVE_BANCO, PIX_BANCO_1_WEBHOOK_SEGREDO: SEGREDO,
            PIX_BANCO_2_GRUPO_ID: outroGrupoId, PIX_BANCO_2_CHAVE: 'outro@banco.example', PIX_BANCO_2_WEBHOOK_SEGREDO: SEGREDO,
        });
        const contas = lerContasPixBanco();
        expect(contas.contas.map((x) => x.rotulo)).toEqual(['PIX_BANCO_1']);
        expect(contas.invalidas[0]?.problemas.join(' ')).toMatch(/repete o segredo/);
    });
    it('rota do aviso: 404 para segredo errado; 200 na hora para o certo, e o pedido fecha em seguida', async () => {
        ligar({ PIX_BANCO_WEBHOOK_SEGREDO: SEGREDO });
        const c = await pedidoDoGrupo();
        const paga = BancoSimulador.pagar(await txidDe(c.id))!;
        const chamar = async (segredo: string | null) => {
            const res: any = { codigo: 0, status(n: number) { this.codigo = n; return this; }, json() { return this; } };
            await receberAvisoPixBanco({ pixAvisoSegredo: segredo, body: { pix: paga.pix } } as any, res);
            return res.codigo as number;
        };
        expect(await chamar(OUTRO_SEGREDO)).toBe(404);
        expect(await chamar(null)).toBe(404);
        expect(await statusDe(c.id)).toBe('pending');
        expect(await chamar(SEGREDO)).toBe(200);
        for (let i = 0; i < 40 && (await statusDe(c.id)) !== 'pago'; i++) await new Promise((r) => setTimeout(r, 100));
        expect(await statusDe(c.id)).toBe('pago');
    });
});
