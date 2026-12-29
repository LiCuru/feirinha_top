import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ligarMelhorEnvioDeTeste, desligarMelhorEnvioDeTeste, conectarMelhorEnvioDeTeste, desconectarMelhorEnvioDeTeste, cotacaoFixaDoMelhorEnvio } from '../helpers/melhorEnvioDeTeste';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { FiscalService } from '../../src/services/fiscal/fiscalService';
import { NotificacaoService } from '../../src/services/marketplace/notificacaoService';
import { montarChaveNFe } from '../../src/services/fiscal/documentos';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoService } from '../../src/services/grupo/grupoService';

// ── About this suite ─────────────────────────────────────────────────────────
// Nota fiscal no pedido (sprint fiscal, etapas 5–6):
//   • snapshot do emitente no checkout (perfil/documento/UF da VENDA);
//   • anexar chave (DV/UF/emitente/modelo/mês → 422) e/ou arquivo (privado);
//   • comprador pede nota (MEI) — idempotente; perfil errado → 422;
//   • gate em marcarEntregue por perfil × frete × solicitada, com a flag
//     FISCAL_PRODUTOR_IE_DISPENSA_PF on/off; informal nunca trava;
//   • evento com ator; proxy; CSV do operador + admin_action_log.

const CNPJ_OK = '11222333000181';
const CPF_VALIDO = '52998224725';
const MUNICIPIO = { localidade: 'Curitiba', uf: 'PR', ibge_code: '4106902' };
const AAMM = () => { const d = new Date(); return `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}`; };
const chave = (p: Partial<Parameters<typeof montarChaveNFe>[0]> = {}) =>
    montarChaveNFe({ ufCodigo: '41', anoMes: AAMM(), emitente: CNPJ_OK, modelo: '55', ...p });

let vendedor: any; let comprador: any; let terceiro: any; let operador: any;
let enderecoComprador: string;

async function criarEndereco(userId: string, cep: string) {
    const e = await prisma.endereco.create({ data: { cep, ...MUNICIPIO, created_by: userId }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e.id;
}
async function limpar(ids: string[]) {
    await prisma.compra.deleteMany({ where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] } });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
}
async function novoProduto(opts: { enviavel?: boolean } = {}) {
    const created: any = await ProdutoVendaService.create(vendedor.id, {
        titulo: 'Produto NF', perecivel: !opts.enviavel,
        unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 30, quantidade_inicial: 5 }],
        enviavel_correios: !!opts.enviavel, ...(opts.enviavel ? { peso_gramas: 500 } : {}),
    } as any);
    return created.variantes[0].id as string;
}
async function setPerfil(userId: string, perfil: 'nao_contribuinte' | 'mei_dispensado_pf' | 'produtor_ie' | 'obrigado_sempre') {
    // "Só CPF" não é mais aceito no cadastro (D161): para testar pedidos de
    // quem ficou assim antes da regra, a linha é gravada direto no banco.
    if (perfil === 'nao_contribuinte') {
        await prisma.usuario.update({ where: { id: userId }, data: { cnpj: null, razao_social: null, mei: null, inscricao_estadual: null, inscricao_estadual_uf: null, perfil_fiscal: 'nao_contribuinte', perfil_fiscal_em: new Date() } });
        return;
    }
    const docs = perfil === 'mei_dispensado_pf' ? { cnpj: CNPJ_OK, razaoSocial: 'Maria MEI', mei: true }
        : perfil === 'produtor_ie' ? { inscricaoEstadual: '1234567850', inscricaoEstadualUf: 'PR' }
        : { cnpj: CNPJ_OK, razaoSocial: 'Coop X', mei: false };
    await FiscalService.atualizarCadastro({ usuarioId: userId }, docs, userId);
}
async function pedidoPago(tipoId: string, frete: 'retirada' | 'correios' = 'retirada'): Promise<string> {
    const compra: any = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador, frete_metodo: frete === 'correios' ? 'correios' : null });
    await (CompraService as any).markPaidByTxid(compra.pix.txid, 'E2E-TEST', {});
    await CompraService.marcarSeparado(compra.id, vendedor.id);
    await CompraService.marcarConferido(compra.id, vendedor.id);
    return compra.id;
}
async function imagemDe(userId: string) {
    const img = await prisma.imagem.create({ data: { imagem_url: 'data:image/png;base64,iVBORw0KGgo=', mime_type: 'image/png', uploaded_by: userId }, select: { id: true } });
    return img.id;
}
async function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
    const prev: Record<string, string | undefined> = {};
    for (const k of Object.keys(vars)) { prev[k] = process.env[k]; if (vars[k] === undefined) delete process.env[k]; else process.env[k] = vars[k]; }
    try { await fn(); } finally { for (const k of Object.keys(vars)) { if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k]; } }
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `nf-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `nf-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    terceiro = await createUserWithPassword({ email: `nf-terc-${randomUUID()}@example.com`, senha: 'Senha123!' });
    operador = await createUserWithPassword({ email: `nf-op-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { cpf: CPF_VALIDO, pix_key: 'nf@pix.test', pix_key_type: 'email', retirada_local: true, envio_correios: true } });
    // operador: grant moderacao/gerenciar de plataforma
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
    ]);
    await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: operador.id, funcionalidade_id: f!.id, acesso_id: a!.id, granted_by: operador.id } as any });
});

afterAll(async () => {
    const ids = [vendedor.id, comprador.id, terceiro.id, operador.id];
    await limpar(ids);
    await prisma.cadastroFiscalHistorico.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.adminActionLog.deleteMany({ where: { admin_id: operador.id } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

beforeEach(async () => {
    await limpar([vendedor.id, comprador.id, terceiro.id]);
    await criarEndereco(vendedor.id, '80010-002');
    enderecoComprador = await criarEndereco(comprador.id, '80010-001');
});

describe('snapshot do emitente no checkout', () => {
    it('grava perfil/documento/UF da venda; mudar o cadastro depois não muda o pedido', async () => {
        await setPerfil(vendedor.id, 'mei_dispensado_pf');
        const id = await pedidoPago(await novoProduto());
        let c = await prisma.compra.findUnique({ where: { id }, select: { vendedor_perfil_fiscal: true, vendedor_documento: true, vendedor_uf: true } });
        expect(c).toEqual({ vendedor_perfil_fiscal: 'mei_dispensado_pf', vendedor_documento: CNPJ_OK, vendedor_uf: 'PR' });
        await setPerfil(vendedor.id, 'nao_contribuinte');
        c = await prisma.compra.findUnique({ where: { id }, select: { vendedor_perfil_fiscal: true, vendedor_documento: true, vendedor_uf: true } });
        expect(c?.vendedor_perfil_fiscal).toBe('mei_dispensado_pf');
        // informal: documento = CPF
        const id2 = await pedidoPago(await novoProduto());
        const c2 = await prisma.compra.findUnique({ where: { id: id2 }, select: { vendedor_perfil_fiscal: true, vendedor_documento: true } });
        expect(c2).toEqual({ vendedor_perfil_fiscal: 'nao_contribuinte', vendedor_documento: CPF_VALIDO });
    });
});

describe('anexar nota fiscal', () => {
    beforeEach(async () => { await setPerfil(vendedor.id, 'obrigado_sempre'); });

    it('chave com DV errado / UF errada / emitente errado / modelo inválido / mês futuro → 422', async () => {
        const id = await pedidoPago(await novoProduto());
        const boa = chave();
        const dvErrado = boa.slice(0, 43) + String((Number(boa[43]) + 1) % 10);
        await expect(CompraService.anexarNotaFiscal(id, vendedor.id, { chave: dvErrado })).rejects.toThrow(/verificador/);
        await expect(CompraService.anexarNotaFiscal(id, vendedor.id, { chave: chave({ ufCodigo: '35' }) })).rejects.toThrow(/SP/);
        await expect(CompraService.anexarNotaFiscal(id, vendedor.id, { chave: chave({ emitente: '11444777000161' }) })).rejects.toThrow(/emitente/);
        await expect(CompraService.anexarNotaFiscal(id, vendedor.id, { chave: chave({ modelo: '57' }) })).rejects.toThrow(/modelo 55/);
        await expect(CompraService.anexarNotaFiscal(id, vendedor.id, { chave: chave({ anoMes: '9912' }) })).rejects.toThrow(/futuro/);
        await expect(CompraService.anexarNotaFiscal(id, vendedor.id, { chave: '123' })).rejects.toThrow(/44 dígitos/);
        await expect(CompraService.anexarNotaFiscal(id, vendedor.id, {})).rejects.toThrow(/Informe a chave/);
    });

    it('chave válida grava, evento anexar_nota com ator, comprador notificado; reenvio substitui', async () => {
        const id = await pedidoPago(await novoProduto());
        const k1 = chave({ numero: '000000001' });
        const dto: any = await CompraService.anexarNotaFiscal(id, vendedor.id, { chave: k1 });
        expect(dto.nota_fiscal.chave).toBe(k1);
        expect(dto.nota_fiscal.modelo).toBe('55');
        expect(dto.nota_fiscal.anexada).toBe(true);
        expect(dto.nota_fiscal.exigida).toBe(true);
        expect(dto.nota_fiscal.motivo).toBe('perfil');
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: id, acao: 'anexar_nota' } });
        expect(ev?.ator_id).toBe(vendedor.id);
        expect(ev?.de_status).toBe(ev?.para_status);
        const n = await prisma.notificacao.findFirst({ where: { usuario_id: comprador.id, tipo: 'nota_anexada', ref_id: id } });
        expect(n).not.toBeNull();
        const k2 = chave({ numero: '000000002', modelo: '65' });
        const dto2: any = await CompraService.anexarNotaFiscal(id, vendedor.id, { chave: k2 });
        expect(dto2.nota_fiscal.chave).toBe(k2);
        expect(dto2.nota_fiscal.modelo).toBe('65');
    });

    it('terceiro não anexa (403); arquivo de outra conta → 422; proxy: comprador OK, terceiro 403, operador OK', async () => {
        const id = await pedidoPago(await novoProduto());
        await expect(CompraService.anexarNotaFiscal(id, terceiro.id, { chave: chave() })).rejects.toMatchObject({ statusCode: 403 });
        const alheia = await imagemDe(terceiro.id);
        await expect(CompraService.anexarNotaFiscal(id, vendedor.id, { imagemId: alheia })).rejects.toThrow(/sua conta/);
        const minha = await imagemDe(vendedor.id);
        const dto: any = await CompraService.anexarNotaFiscal(id, vendedor.id, { imagemId: minha });
        expect(dto.nota_fiscal.tem_arquivo).toBe(true);
        expect(dto.nota_fiscal.arquivo_url).toBe(`/auth/compras/${id}/nota-fiscal/arquivo`);
        const arq = await CompraService.getNotaFiscalArquivo(id, comprador.id);
        expect(arq.contentType).toBe('image/png');
        await expect(CompraService.getNotaFiscalArquivo(id, terceiro.id)).rejects.toMatchObject({ statusCode: 403 });
        await expect(CompraService.getNotaFiscalArquivo(id, operador.id)).resolves.toBeTruthy();
    });
});

describe('solicitar nota (comprador)', () => {
    it('MEI: comprador pede, idempotente, vendedor notificado; informal/CNPJ → 422; terceiro → 403', async () => {
        await setPerfil(vendedor.id, 'mei_dispensado_pf');
        const id = await pedidoPago(await novoProduto());
        let dto: any = await CompraService.getById(id, comprador.id);
        expect(dto.nota_fiscal.exigida).toBe(false);
        expect(dto.nota_fiscal.pode_solicitar).toBe(true);
        await expect(CompraService.solicitarNotaFiscal(id, terceiro.id)).rejects.toMatchObject({ statusCode: 403 });
        dto = await CompraService.solicitarNotaFiscal(id, comprador.id);
        expect(dto.nota_fiscal.solicitada_em).not.toBeNull();
        expect(dto.nota_fiscal.exigida).toBe(true);
        expect(dto.nota_fiscal.motivo).toBe('solicitada');
        expect(dto.nota_fiscal.pode_solicitar).toBe(false);
        const antes = await prisma.compraStatusEvento.count({ where: { compra_id: id, acao: 'solicitar_nota' } });
        await CompraService.solicitarNotaFiscal(id, comprador.id); // idempotente
        expect(await prisma.compraStatusEvento.count({ where: { compra_id: id, acao: 'solicitar_nota' } })).toBe(antes);
        expect(await prisma.notificacao.findFirst({ where: { usuario_id: vendedor.id, tipo: 'nota_solicitada', ref_id: id } })).not.toBeNull();

        await setPerfil(vendedor.id, 'nao_contribuinte');
        const id2 = await pedidoPago(await novoProduto());
        await expect(CompraService.solicitarNotaFiscal(id2, comprador.id)).rejects.toThrow(/não emite nota/);
        await setPerfil(vendedor.id, 'obrigado_sempre');
        const id3 = await pedidoPago(await novoProduto());
        await expect(CompraService.solicitarNotaFiscal(id3, comprador.id)).rejects.toThrow(/já é obrigado/);
    });
});

describe('gate em marcarEntregue — perfil × frete × solicitada', () => {
    it('informal nunca trava (retirada)', async () => {
        await setPerfil(vendedor.id, 'nao_contribuinte');
        const id = await pedidoPago(await novoProduto());
        const dto: any = await CompraService.marcarEntregue(id, vendedor.id);
        expect(dto.status).toBe('entregue');
    });

    it('venda antiga SEM snapshot (NULL) não é informal: preenche com o perfil atual do emitente e avisa', async () => {
        await setPerfil(vendedor.id, 'obrigado_sempre');
        const id = await pedidoPago(await novoProduto());
        // Simula a venda de antes do sprint fiscal: nenhum snapshot gravado.
        await prisma.compra.update({ where: { id }, data: { vendedor_perfil_fiscal: null, vendedor_documento: null, vendedor_uf: null } });
        // Leitura já cura e expõe a exigência.
        const dto: any = await CompraService.getById(id, vendedor.id);
        expect(dto.nota_fiscal.exigida).toBe(true);
        expect(dto.nota_fiscal.motivo).toBe('perfil');
        const curado = await prisma.compra.findUnique({ where: { id }, select: { vendedor_perfil_fiscal: true, vendedor_documento: true } });
        expect(curado).toEqual({ vendedor_perfil_fiscal: 'obrigado_sempre', vendedor_documento: CNPJ_OK });
        // A baixa NÃO trava (aviso sem trava), mas registra que a nota era
        // exigida e faltou — mesmo partindo de NULL direto no aviso.
        await prisma.compra.update({ where: { id }, data: { vendedor_perfil_fiscal: null } });
        expect(((await CompraService.marcarEntregue(id, vendedor.id)) as any).status).toBe('entregue');
        const ev = await prisma.compraStatusEvento.findFirst({ where: { compra_id: id, acao: 'entregue_sem_nota' } });
        expect(ev?.nota).toMatch(/aviso: perfil/);
        // A nota continua anexável depois da entrega.
        const dto2: any = await CompraService.anexarNotaFiscal(id, vendedor.id, { chave: chave() });
        expect(dto2.nota_fiscal.anexada).toBe(true);
    });

    it('CNPJ: com a nota anexada a baixa não registra aviso', async () => {
        await setPerfil(vendedor.id, 'obrigado_sempre');
        const id = await pedidoPago(await novoProduto());
        expect(((await CompraService.getById(id, vendedor.id)) as any).nota_fiscal.mensagem).toMatch(/A lei exige nota fiscal/);
        await CompraService.anexarNotaFiscal(id, vendedor.id, { chave: chave() });
        const dto: any = await CompraService.marcarEntregue(id, vendedor.id);
        expect(dto.status).toBe('entregue');
        expect(await prisma.compraStatusEvento.count({ where: { compra_id: id, acao: 'entregue_sem_nota' } })).toBe(0);
    });

    it('MEI: livre a PF sem aviso; avisado depois que o comprador pede; Correios sempre exige (aviso de postagem)', async () => {
        await setPerfil(vendedor.id, 'mei_dispensado_pf');
        const idLivre = await pedidoPago(await novoProduto());
        expect(((await CompraService.marcarEntregue(idLivre, vendedor.id)) as any).status).toBe('entregue');
        expect(await prisma.compraStatusEvento.count({ where: { compra_id: idLivre, acao: 'entregue_sem_nota' } })).toBe(0);

        const idPedida = await pedidoPago(await novoProduto());
        await CompraService.solicitarNotaFiscal(idPedida, comprador.id);
        expect(((await CompraService.getById(idPedida, vendedor.id)) as any).nota_fiscal.mensagem).toMatch(/comprador pediu nota fiscal/);
        expect(((await CompraService.marcarEntregue(idPedida, vendedor.id)) as any).status).toBe('entregue');
        const evPedida = await prisma.compraStatusEvento.findFirst({ where: { compra_id: idPedida, acao: 'entregue_sem_nota' } });
        expect(evPedida?.nota).toMatch(/aviso: solicitada/);

        // D178: a moderação não é avisada na entrega, só 7 dias depois (vendasSemNota.test.ts).
        expect(await prisma.notificacao.count({ where: { tipo: { startsWith: 'moderacao_' }, ref_id: idPedida } })).toBe(0);

        // D117: o despacho só existe com a conta do Melhor Envio conectada.
        ligarMelhorEnvioDeTeste();
        await conectarMelhorEnvioDeTeste({ usuarioId: vendedor.id }, vendedor.id);
        cotacaoFixaDoMelhorEnvio();
        const idCorreios = await pedidoPago(await novoProduto({ enviavel: true }), 'correios');
        const dto: any = await CompraService.getById(idCorreios, vendedor.id);
        expect(dto.nota_fiscal.motivo).toBe('correios');
        expect(dto.nota_fiscal.mensagem).toMatch(/etiqueta só é gerada com a nota fiscal/);
        // A nota não trava a baixa; o que a baixa do despacho exige é a etiqueta.
        await expect(CompraService.marcarEntregue(idCorreios, vendedor.id, 'AA123456789BR', 20)).rejects.toThrow(/Gere a etiqueta pelo Melhor Envio/);
        // 2026-12-20: nem o pedido antigo (cotado antes da D117) despacha sem etiqueta.
        await prisma.compra.update({ where: { id: idCorreios }, data: { frete_me_servico_id: null } });
        await expect(CompraService.marcarEntregue(idCorreios, vendedor.id, 'AA123456789BR', 20)).rejects.toThrow(/Gere a etiqueta pelo Melhor Envio/);
        await desconectarMelhorEnvioDeTeste({ usuarioId: vendedor.id });
        desligarMelhorEnvioDeTeste();
    });

    it('produtor com IE: exigida por padrão; com FISCAL_PRODUTOR_IE_DISPENSA_PF=true vira "pode pedir"', async () => {
        await setPerfil(vendedor.id, 'produtor_ie');
        const id = await pedidoPago(await novoProduto());
        await withEnv({ FISCAL_PRODUTOR_IE_DISPENSA_PF: undefined }, async () => {
            const dto: any = await CompraService.getById(id, comprador.id);
            expect(dto.nota_fiscal.exigida).toBe(true);
            expect(dto.nota_fiscal.pode_solicitar).toBe(false);
        });
        await withEnv({ FISCAL_PRODUTOR_IE_DISPENSA_PF: 'true' }, async () => {
            const dto: any = await CompraService.getById(id, comprador.id);
            expect(dto.nota_fiscal.exigida).toBe(false);
            expect(dto.nota_fiscal.pode_solicitar).toBe(true);
            expect(((await CompraService.marcarEntregue(id, vendedor.id)) as any).status).toBe('entregue');
        });
    });
});

describe('lembrete e CSV', () => {
    it('lembrarNotasPendentes avisa o vendedor uma vez por dia', async () => {
        await setPerfil(vendedor.id, 'obrigado_sempre');
        await pedidoPago(await novoProduto());
        await pedidoPago(await novoProduto());
        expect(await CompraService.lembrarNotasPendentes()).toBe(1);
        const n = await prisma.notificacao.findFirst({ where: { usuario_id: vendedor.id, tipo: 'nota_lembrete' }, orderBy: { created_at: 'desc' } });
        expect(n?.titulo).toMatch(/2 pedidos aguardando nota fiscal/);
        expect(await CompraService.lembrarNotasPendentes()).toBe(0); // dedupe
    });

    it('lembrete de venda do grupo vai separado e abre Vendas na lente do grupo', async () => {
        await prisma.notificacao.deleteMany({ where: { usuario_id: vendedor.id, tipo: 'nota_lembrete' } });
        await setPerfil(vendedor.id, 'obrigado_sempre');
        const g: any = await GrupoService.create(vendedor.id, { nome: 'Grupo da nota' });
        const id = await pedidoPago(await novoProduto());
        await pedidoPago(await novoProduto());
        await prisma.compra.update({ where: { id }, data: { grupo_vendedor_id: g.id } });
        try {
            expect(await CompraService.lembrarNotasPendentes()).toBe(2);
            const avisos: any[] = (await NotificacaoService.list(vendedor.id, {})).filter((n: any) => n.tipo === 'nota_lembrete');
            expect(avisos.map((n) => n.lente).sort()).toEqual(['eu', g.id].sort());
            expect(avisos.every((n) => n.url === '/mercado?aba=vendas')).toBe(true);
            expect(avisos.find((n) => n.lente === g.id).titulo).toBe('1 pedido aguardando nota fiscal');
            expect(await CompraService.lembrarNotasPendentes()).toBe(0);
        } finally { await prisma.grupo.delete({ where: { id: g.id } }); }
    });

    it('linhasCsvFiscal traz vendedor/comprador/chave por período', async () => {
        await setPerfil(vendedor.id, 'obrigado_sempre');
        const id = await pedidoPago(await novoProduto());
        const k = chave();
        await CompraService.anexarNotaFiscal(id, vendedor.id, { chave: k });
        const linhas = await CompraService.linhasCsvFiscal(new Date(Date.now() - 3600_000), new Date(Date.now() + 3600_000));
        const l = linhas.find((x) => x.pedido_id === id)!;
        expect(l.vendedor_perfil_fiscal).toBe('obrigado_sempre');
        expect(l.vendedor_documento).toBe('11.222.333/0001-81');
        expect(l.nota_chave).toBe(k);
        expect(l.comprador_tipo).toBe('pessoa');
    });

    it('linhasCsvVendas devolve só as vendas de quem exporta, no período', async () => {
        await setPerfil(vendedor.id, 'obrigado_sempre');
        const id = await pedidoPago(await novoProduto());
        const de = new Date(Date.now() - 3600_000); const ate = new Date(Date.now() + 3600_000);
        const minhas = await CompraService.linhasCsvVendas(vendedor.id, null, de, ate);
        expect(minhas.map((x) => x.pedido_id)).toContain(id);
        expect(minhas.every((x) => x.vendedor_documento === '11.222.333/0001-81')).toBe(true);
        // Outro usuário não vê a venda; fora do período, nem o próprio vendedor.
        expect((await CompraService.linhasCsvVendas(terceiro.id, null, de, ate)).map((x) => x.pedido_id)).not.toContain(id);
        expect((await CompraService.linhasCsvVendas(vendedor.id, null, new Date(Date.now() - 7200_000), de)).map((x) => x.pedido_id)).not.toContain(id);
    });
});
