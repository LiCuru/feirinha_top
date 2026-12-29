import { describe, it, expect, beforeAll, beforeEach, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { VendedorContatoService } from '../../src/services/marketplace/vendedorContatoService';
import { VendedorAutorizacaoService } from '../../src/services/marketplace/vendedorAutorizacaoService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { CompraService } from '../../src/services/marketplace/compraService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { isValidCpf } from '../../src/services/marketplace/marketplaceUtils';

// ── About this suite ─────────────────────────────────────────────────────────
// Covers the seller-onboarding tiers added for the payments MVP:
//   Tier 0 — manual approval queue (usuario_vendedor_autorizacao) gating
//            listing creation (env MARKETPLACE_EXIGIR_VENDEDOR_APROVADO);
//   Tier 1 — Pix key required at checkout (env MARKETPLACE_EXIGIR_PIX_VENDEDOR);
//   grupo split — GrupoService.setComissao feeding CompraService.computeSplit
//            (platform % + grupo % + produtor residual, frozen in pagamento_pix).
// Runs against the real test database. The global test env
// turns both gates OFF (tests/test-environment.ts); the gate tests flip them
// ON locally and restore in finally.

// CPF with valid check digits (well-known test number).
const CPF_VALIDO = '52998224725';

let vendedor: any;
let comprador: any;

async function novaImagem(userId: string): Promise<string> {
    const img = await prisma.imagem.create({
        data: { imagem_url: `https://cdn.example.com/${randomUUID()}.jpg`, uploaded_by: userId },
        select: { id: true },
    });
    return img.id;
}

// Toda compra passa pelo FreteService: sem método escolhido o pedido é a
// retirada combinada, que só vale na área atendida pelo dono da venda (o
// grupo num anúncio grupo-branded, senão o vendedor).
let enderecoComprador: string;
const MUNICIPIO = { localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200' };

async function criarEndereco(userId: string, cep: string) {
    const e = await prisma.endereco.create({
        data: { cep, ...MUNICIPIO, created_by: userId },
        select: { id: true },
    });
    await prisma.usuarioEndereco.create({
        data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' },
    });
    return e.id;
}

/** Grupo com endereço no município do comprador e retirada ligada. */
async function habilitarRetiradaDoGrupo(grupoId: string, userId: string) {
    const e = await prisma.endereco.create({
        data: { cep: '30110-003', ...MUNICIPIO, created_by: userId },
        select: { id: true },
    });
    await prisma.grupoEndereco.create({
        data: { grupo_id: grupoId, endereco_id: e.id, principal: true, created_by: userId },
    });
    // Venda do grupo: o Pix vai para a chave do grupo.
    await prisma.grupo.update({ where: { id: grupoId }, data: { retirada_local: true, pix_key: 'grupo-vaut@pix.test', pix_key_type: 'email' } });
}

async function limpar(ids: string[]): Promise<void> {
    if (!ids.length) return;
    await prisma.compra.deleteMany({
        where: { OR: [{ usuario_comprador_id: { in: ids } }, { usuario_vendedor_id: { in: ids } }] },
    });
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    // usuario_vendedor_autorizacao + vendedor_documento_imagem cascade on user
    // delete, but between tests we clear them explicitly so isApproved resets.
    await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } });
}

beforeAll(async () => {
    vendedor = await createUserWithPassword({ email: `vaut-vend-${randomUUID()}@example.com`, senha: 'Senha123!' });
    comprador = await createUserWithPassword({ email: `vaut-comp-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { cpf: CPF_VALIDO } });
    // D132: sem conversa registrada a moderação não aprova. O vendedor destes
    // testes já foi "conversado"; a trava tem o próprio teste, com outra conta.
    await prisma.vendedorContato.create({ data: { usuario_id: vendedor.id, tipo: 'conversa', feito_em: new Date('2026-12-01T00:00:00.000Z'), registrado_por: comprador.id } });
});

afterAll(async () => {
    await limpar([vendedor.id, comprador.id]);
    await prisma.grupo.deleteMany({ where: { created_by: { in: [vendedor.id, comprador.id] } } });
    await prisma.usuario.deleteMany({ where: { id: { in: [vendedor.id, comprador.id] } } });
});

beforeEach(async () => {
    await limpar([vendedor.id, comprador.id]);
    await criarEndereco(vendedor.id, '30110-002');
    enderecoComprador = await criarEndereco(comprador.id, '30110-001');
    await prisma.usuario.update({ where: { id: vendedor.id }, data: { retirada_local: true } });
});

describe('isValidCpf', () => {
    it('accepts a well-formed CPF (punctuated or bare) and rejects bad digits', () => {
        expect(isValidCpf(CPF_VALIDO)).toBe(true);
        expect(isValidCpf('529.982.247-25')).toBe(true);
        expect(isValidCpf('52998224724')).toBe(false); // wrong check digit
        expect(isValidCpf('11111111111')).toBe(false); // repeated digits
        expect(isValidCpf('123')).toBe(false);
        expect(isValidCpf(null)).toBe(false);
    });
});

describe('VendedorAutorizacaoService — fila de aprovação (Tier 0)', () => {
    it('rejects a request from a user without a valid CPF on file', async () => {
        const semCpf = await createUserWithPassword({ email: `nocpf-${randomUUID()}@example.com`, senha: 'Senha123!', cpf: false });
        try {
            await expect(
                VendedorAutorizacaoService.request(semCpf.id, { documentos: [{ imagem_id: randomUUID() }] }),
            ).rejects.toThrow(/CPF válido/);
        } finally {
            await prisma.usuario.delete({ where: { id: semCpf.id } });
        }
    });

    // 2026-12-13: a moderação aprova uma pessoa; sem nome o pedido não entra.
    it('recusa o pedido de quem não informou o nome; com o nome, passa', async () => {
        const semNome = await createUserWithPassword({ email: `nonome-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await prisma.usuario.update({ where: { id: semNome.id }, data: { cpf: '39053344705' } });
            await prisma.usuarioNome.deleteMany({ where: { usuario_id: semNome.id } });
            expect((await VendedorAutorizacaoService.tierStatus(semNome.id)).anunciar.requisitos.nome_preenchido).toBe(false);
            const doc = await novaImagem(semNome.id);
            await expect(
                VendedorAutorizacaoService.request(semNome.id, { documentos: [{ imagem_id: doc }] }),
            ).rejects.toThrow(/Informe o seu nome/);

            await prisma.usuarioNome.create({ data: { usuario_id: semNome.id, nome: '  Maria das Dores ' } });
            expect((await VendedorAutorizacaoService.tierStatus(semNome.id)).anunciar.requisitos.nome_preenchido).toBe(true);
            // D143: quem modera é avisada do pedido novo, com o nome de quem pediu.
            const moderadora = await createUserWithPassword({ email: `mod-aviso-${randomUUID()}@example.com`, senha: 'Senha123!' });
            const [f, a] = await Promise.all([
                prisma.funcionalidade.findFirst({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
                prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
            ]);
            await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: moderadora.id, funcionalidade_id: f!.id, acesso_id: a!.id, granted_by: moderadora.id } });
            try {
                const req = await VendedorAutorizacaoService.request(semNome.id, { documentos: [{ imagem_id: doc }] });
                expect(req.status).toBe('pendente');
                const [aviso] = await prisma.notificacao.findMany({ where: { usuario_id: moderadora.id, tipo: 'moderacao_vendedor_pedido' } });
                expect(aviso.corpo).toContain('Maria das Dores pediu para vender');
                expect(aviso.ref_id).toBe(req.id);
            } finally {
                await prisma.usuario.delete({ where: { id: moderadora.id } });
            }
        } finally {
            await prisma.imagem.deleteMany({ where: { uploaded_by: semNome.id } });
            await prisma.usuario.delete({ where: { id: semNome.id } });
        }
    });

    // D132 (2026-12-13): aprovar exige uma conversa, vídeo ou visita registrada.
    it('não aprova sem conversa registrada; registro tirado não conta; com registro, aprova', async () => {
        const nova = await createUserWithPassword({ email: `semconversa-${randomUUID()}@example.com`, senha: 'Senha123!' });
        try {
            await prisma.usuario.update({ where: { id: nova.id }, data: { cpf: '39053344705' } });
            const doc = await novaImagem(nova.id);
            const req = await VendedorAutorizacaoService.request(nova.id, { documentos: [{ imagem_id: doc }] });
            await expect(VendedorAutorizacaoService.approve(req.id, comprador.id)).rejects.toThrow(/Registre a conversa/);
            expect(await VendedorAutorizacaoService.isApproved(nova.id)).toBe(false);

            const { id: contatoId } = await VendedorContatoService.registrar({ usuario_id: nova.id }, { tipo: 'conversa', feito_em: '2026-12-01', nota: 'Falamos por WhatsApp' }, comprador.id);
            await VendedorContatoService.remover(contatoId, comprador.id);
            await expect(VendedorAutorizacaoService.approve(req.id, comprador.id)).rejects.toThrow(/Registre a conversa/);

            await VendedorContatoService.registrar({ usuario_id: nova.id }, { tipo: 'visita', feito_em: '2026-12-02', nota: 'Visitei o ateliê.' }, comprador.id);
            expect((await VendedorAutorizacaoService.approve(req.id, comprador.id)).status).toBe('aprovada');

            // Histórico completo: os dois registros, o tirado com quem tirou e quando.
            const hist = await VendedorContatoService.historico({ usuario_id: nova.id });
            expect(hist.map((h) => [h.tipo, h.feito_em, h.removido_em !== null])).toEqual([['visita', '2026-12-02', false], ['conversa', '2026-12-01', true]]);
            expect(hist[1]!.nota).toBe('Falamos por WhatsApp');
            // A lista do card continua só com o que vale.
            expect(await VendedorContatoService.doAlvo({ usuario_id: nova.id })).toHaveLength(1);
            await expect(VendedorContatoService.historico({})).rejects.toThrow(/pessoa ou o grupo/);
        } finally {
            await prisma.imagem.deleteMany({ where: { uploaded_by: nova.id } });
            await prisma.usuario.delete({ where: { id: nova.id } });
        }
    });

    // 2026-12-13: o documento do pedido de venda aprovado vale como identidade.
    it('aprovar a venda aprova a identidade com o mesmo documento; rejeitada não é sobrescrita; antiga é aproveitada na consulta', async () => {
        const { IdentidadeService } = await import('../../src/services/user/identidadeService');
        const nova = await createUserWithPassword({ email: `ident-${randomUUID()}@example.com`, senha: 'Senha123!' });
        const antiga = await createUserWithPassword({ email: `ident-antiga-${randomUUID()}@example.com`, senha: 'Senha123!' });
        const recusada = await createUserWithPassword({ email: `ident-rej-${randomUUID()}@example.com`, senha: 'Senha123!' });
        const ids = [nova.id, antiga.id, recusada.id];
        try {
            await prisma.usuario.updateMany({ where: { id: { in: ids } }, data: { cpf: '39053344705' } }).catch(() => undefined);
            // CPF é único: um por conta.
            await prisma.usuario.update({ where: { id: nova.id }, data: { cpf: '39053344705' } });
            await prisma.usuario.update({ where: { id: antiga.id }, data: { cpf: '11144477735' } });
            await prisma.usuario.update({ where: { id: recusada.id }, data: { cpf: '86288366757' } });
            for (const id of ids) await prisma.vendedorContato.create({ data: { usuario_id: id, tipo: 'conversa', feito_em: new Date('2026-12-01T00:00:00.000Z'), nota: 'ok', registrado_por: comprador.id } });

            // 1) Aprovação de hoje: a identidade nasce aprovada, com o documento do pedido.
            expect((await IdentidadeService.status(nova.id)).status).toBe('nenhum');
            const doc = await novaImagem(nova.id);
            const req = await VendedorAutorizacaoService.request(nova.id, { documentos: [{ imagem_id: doc }] });
            expect((await IdentidadeService.status(nova.id)).status).toBe('nenhum');
            await VendedorAutorizacaoService.approve(req.id, comprador.id);
            const linha = await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: nova.id } });
            expect(linha).toMatchObject({ status: 'aprovada', imagem_id: doc, reviewed_by: comprador.id });
            await expect(IdentidadeService.exigirAprovada(nova.id)).resolves.toBeUndefined();

            // 2) Aprovada ANTES desta regra (sem linha de identidade): aproveitada na primeira consulta.
            const docAntiga = await novaImagem(antiga.id);
            const aut = await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: antiga.id, status: 'aprovada', reviewed_by: comprador.id, reviewed_at: new Date() } });
            await prisma.vendedorDocumentoImagem.create({ data: { autorizacao_id: aut.id, imagem_id: docAntiga } });
            expect(await prisma.usuarioIdentidade.count({ where: { usuario_id: antiga.id } })).toBe(0);
            await expect(IdentidadeService.exigirAprovada(antiga.id)).resolves.toBeUndefined();
            expect((await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: antiga.id } })).imagem_id).toBe(docAntiga);

            // 3) Identidade REJEITADA pela moderação não vira aprovada por causa da venda.
            const docRej = await novaImagem(recusada.id);
            await IdentidadeService.enviar(recusada.id, docRej);
            const idRej = (await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: recusada.id } })).id;
            await IdentidadeService.rejeitar(idRej, comprador.id, 'Foto ilegível');
            const reqRej = await VendedorAutorizacaoService.request(recusada.id, { documentos: [{ imagem_id: docRej }] });
            await VendedorAutorizacaoService.approve(reqRej.id, comprador.id);
            expect((await IdentidadeService.status(recusada.id)).status).toBe('rejeitada');
            await expect(IdentidadeService.exigirAprovada(recusada.id)).rejects.toThrow();

            // Busca na fila da moderação, pelo nome ou pelo @.
            await prisma.usuarioNome.create({ data: { usuario_id: nova.id, nome: 'Zuleica Busca Única' } });
            await prisma.usuario.update({ where: { id: antiga.id }, data: { username_slug: `arroba-unico-${nova.id.slice(0, 8)}` } });
            const porNome = await IdentidadeService.listar('aprovada', 50, 'zuleica busca');
            expect(porNome.map((i) => i.usuario.id)).toEqual([nova.id]);
            const porArroba = await IdentidadeService.listar('aprovada', 50, `@ARROBA-UNICO-${nova.id.slice(0, 8)}`);
            expect(porArroba.map((i) => i.usuario.id)).toEqual([antiga.id]);
            expect(await IdentidadeService.listar('aprovada', 50, 'ninguém-com-este-nome-xyz')).toEqual([]);
        } finally {
            await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: { in: ids } } });
            await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: { in: ids } } });
            await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
            await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
        }
    });

    // 2026-12-13: o card da moderação mostra nome, CPF, WhatsApp e cidade.
    it('a lista da moderação traz nome, CPF, WhatsApp e cidade de quem pede', async () => {
        await prisma.usuarioNome.create({ data: { usuario_id: vendedor.id, nome: 'Joana da Feira' } });
        const antigo = await prisma.usuarioWhatsapp.create({ data: { usuario_id: vendedor.id, whatsapp_number: '43911112222', added_by: vendedor.id, added_at: new Date(Date.now() - 60_000) } });
        const apagado = await prisma.usuarioWhatsapp.create({ data: { usuario_id: vendedor.id, whatsapp_number: '43900000000', added_by: vendedor.id, deleted_at: new Date(), deleted_by: vendedor.id } });
        const atual = await prisma.usuarioWhatsapp.create({ data: { usuario_id: vendedor.id, whatsapp_number: '43999998888', added_by: vendedor.id } });
        try {
            const doc = await novaImagem(vendedor.id);
            const req = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc }] });
            const lista = await VendedorAutorizacaoService.list({ status: 'pendente' });
            const linha = lista.find((l) => l.id === req.id)!;
            expect(linha.cadastro).toEqual({
                nome: 'Joana da Feira',
                cpf: CPF_VALIDO,
                // o mais recente que não foi apagado
                whatsapp: '43999998888',
                // o endereço do beforeEach (CEP 30110-002)
                cidade: expect.any(String),
                uf: expect.stringMatching(/^[A-Z]{2}$/),
            });
        } finally {
            await prisma.usuarioWhatsapp.deleteMany({ where: { id: { in: [antigo.id, apagado.id, atual.id] } } });
            await prisma.usuarioNome.deleteMany({ where: { usuario_id: vendedor.id, nome: 'Joana da Feira' } });
        }
    });

    it('rejects a request without documents', async () => {
        await expect(VendedorAutorizacaoService.request(vendedor.id, { documentos: [] }))
            .rejects.toThrow(/ao menos um documento/i);
    });

    it('rejects attaching an image the requester does not own', async () => {
        const alheia = await novaImagem(comprador.id);
        await expect(
            VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: alheia }] }),
        ).rejects.toThrow(/você mesmo enviou/i);
    });

    it('request → approve flips isApproved; only one pending at a time', async () => {
        const doc = await novaImagem(vendedor.id);
        const req = await VendedorAutorizacaoService.request(vendedor.id, {
            documentos: [{ imagem_id: doc, descricao: 'CPF' }],
            observacao: 'Quero vender tomates',
        });
        expect(req.status).toBe('pendente');
        expect(req.documentos).toHaveLength(1);
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(false);

        // Second pending request is refused.
        await expect(
            VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc }] }),
        ).rejects.toThrow(/aguardando revisão/i);

        const aprovada = await VendedorAutorizacaoService.approve(req.id, comprador.id);
        expect(aprovada.status).toBe('aprovada');
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(true);

        // Requester got the notification.
        const notif = await prisma.notificacao.findFirst({
            where: { usuario_id: vendedor.id, tipo: 'vendedor_autorizado' },
        });
        expect(notif).not.toBeNull();
    });

    it('reject requires a reason and keeps isApproved false; revoke flips an approval back off', async () => {
        const doc = await novaImagem(vendedor.id);
        const req = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc }] });
        await expect(VendedorAutorizacaoService.reject(req.id, comprador.id, '')).rejects.toThrow(/obrigatório/i);
        await VendedorAutorizacaoService.reject(req.id, comprador.id, 'Documento ilegível');
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(false);

        const doc2 = await novaImagem(vendedor.id);
        const req2 = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc2 }] });
        await VendedorAutorizacaoService.approve(req2.id, comprador.id);
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(true);
        await VendedorAutorizacaoService.revoke(req2.id, comprador.id, 'Violação dos termos');
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(false);
    });

    it('reactivate reverte a revogação e o histórico guarda cada decisão', async () => {
        const doc = await novaImagem(vendedor.id);
        const req = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc }] });
        // Só revogada pode ser reativada.
        await expect(VendedorAutorizacaoService.reactivate(req.id, comprador.id, 'x')).rejects.toThrow(/revogada/i);
        await VendedorAutorizacaoService.approve(req.id, comprador.id);
        await VendedorAutorizacaoService.revoke(req.id, comprador.id, 'Violação dos termos');
        await expect(VendedorAutorizacaoService.reactivate(req.id, comprador.id, '')).rejects.toThrow(/obrigatório/i);

        const back = await VendedorAutorizacaoService.reactivate(req.id, comprador.id, 'Violação sanada');
        expect(back.status).toBe('aprovada');
        expect(back.rejection_reason).toBeNull();
        expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(true);
        expect(back.historico.map((h: any) => h.acao)).toEqual(['aprovada', 'revogada', 'reativada']);
        expect(back.historico[1].motivo).toBe('Violação dos termos');
        expect(back.historico[2].motivo).toBe('Violação sanada');
        expect(back.historico[2].por?.id).toBe(comprador.id);
    });

    it('documentos são RETIDOS após a decisão (não há mais purga — registro de quem vende)', async () => {
        const doc = await novaImagem(vendedor.id);
        const req: any = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc, descricao: 'RG' }] });
        await VendedorAutorizacaoService.approve(req.id, comprador.id);
        // A máquina de purga saiu — reter é a política (registro de quem vende).
        expect((VendedorAutorizacaoService as any).purgeDocumentos).toBeUndefined();
        const docs = await prisma.vendedorDocumentoImagem.findMany({ where: { autorizacao_id: req.id } });
        expect(docs).toHaveLength(1);
        const img = await prisma.imagem.findUnique({ where: { id: docs[0].imagem_id }, select: { deleted: true } });
        expect(img?.deleted).toBe(false);
    });

    it('gates listing creation when MARKETPLACE_EXIGIR_VENDEDOR_APROVADO=true', async () => {
        const prev = process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO;
        process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO = 'true';
        try {
            await expect(ProdutoVendaService.create(vendedor.id, {
                titulo: 'Tomate',
                unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }],
            } as any)).rejects.toThrow(/não foi aprovado/i);

            const doc = await novaImagem(vendedor.id);
            const req = await VendedorAutorizacaoService.request(vendedor.id, { documentos: [{ imagem_id: doc }] });
            await VendedorAutorizacaoService.approve(req.id, comprador.id);

            const p = await ProdutoVendaService.create(vendedor.id, {
                titulo: 'Tomate',
                unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }],
            } as any);
            expect((p as any).id).toBeTruthy();
        } finally {
            process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO = prev;
        }
    });

    // D152 (2026-12-20): pelo grupo não se pede o cadastro de vendedora da
    // pessoa. Valem a venda do grupo aprovada e a identidade de quem anuncia.
    it('anúncio pelo grupo: não exige a pessoa aprovada como vendedora; exige a venda do grupo e a identidade', async () => {
        const prev = process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO;
        process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO = 'true';
        const anuncio = { titulo: 'Geleia do grupo', unidades_tipo: [{ unidade: 'pote', quantidade_por_unidade: 1, preco: 12, quantidade_inicial: 2 }] } as any;
        const g = await GrupoService.create(vendedor.id, { nome: `Grupo D152 ${randomUUID().slice(0, 8)}`, repasse_ciclo: 'semanal', repasse_dia: 5 });
        await habilitarRetiradaDoGrupo(g.id, vendedor.id);
        await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: vendedor.id } });
        try {
            // A pessoa NÃO é vendedora aprovada (o beforeEach limpou os pedidos).
            expect(await VendedorAutorizacaoService.isApproved(vendedor.id)).toBe(false);
            // Grupo sem a venda aprovada: recusa pelo grupo, não pela pessoa.
            await expect(ProdutoVendaService.create(vendedor.id, anuncio, g.id)).rejects.toThrow(/grupo ainda não tem autorização de venda/);

            await prisma.grupoVendedorAutorizacao.create({ data: { grupo_id: g.id, requested_by: vendedor.id, status: 'aprovada', reviewed_by: comprador.id, reviewed_at: new Date() } });
            // D173: autorizado, mas com a venda desligada pelo próprio grupo.
            await expect(ProdutoVendaService.create(vendedor.id, anuncio, g.id)).rejects.toThrow(/parou de vender/);
            await prisma.grupo.update({ where: { id: g.id }, data: { is_vendedor: true } }); // como a aprovação faz
            // Venda do grupo aprovada, identidade ainda não: a trava da lente.
            await expect(ProdutoVendaService.create(vendedor.id, anuncio, g.id)).rejects.toThrow(/identidade/i);

            const doc = await novaImagem(vendedor.id);
            await prisma.usuarioIdentidade.create({ data: { usuario_id: vendedor.id, imagem_id: doc, status: 'aprovada', reviewed_by: comprador.id, reviewed_at: new Date() } });
            const p = await ProdutoVendaService.create(vendedor.id, anuncio, g.id);
            expect((p as any).id).toBeTruthy();
            // Continua sem o cadastro de vendedora: em nome próprio não anuncia.
            await expect(ProdutoVendaService.create(vendedor.id, anuncio)).rejects.toThrow(/não foi aprovado/i);
            expect((await VendedorAutorizacaoService.tierStatus(vendedor.id)).anunciar.liberado_pelo_grupo).toBe(true);
        } finally {
            process.env.MARKETPLACE_EXIGIR_VENDEDOR_APROVADO = prev;
            await prisma.produtoVenda.deleteMany({ where: { grupo_vendedor_id: g.id } });
            await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: vendedor.id } });
            await prisma.grupo.delete({ where: { id: g.id } });
        }
    });

    // 2026-12-13: sem forma de entrega valendo não anuncia; o despacho só
    // vale com a conta do Melhor Envio conectada.
    it('MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA: sem entrega não anuncia; despacho sem conta não conta; com retirada, anuncia', async () => {
        const prev = process.env.MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA;
        process.env.MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA = 'true';
        const anuncio = { titulo: 'Tomate', unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }] } as any;
        try {
            // Nenhuma forma de entrega.
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { retirada_local: false, entrega_local_valor: null, envio_correios: false } });
            await expect(ProdutoVendaService.create(vendedor.id, anuncio)).rejects.toThrow(/ao menos uma forma de entrega/);
            let t = await VendedorAutorizacaoService.tierStatus(vendedor.id);
            expect(t.anunciar.requisitos.entrega_configurada).toBe(false);
            expect(t.anunciar.requisitos.despacho_sem_conta).toBe(false);
            expect(t.anunciar.liberado).toBe(false);
            // Pelo grupo, a entrega pessoal não trava a pessoa.
            expect(t.anunciar.liberado_pelo_grupo).toBe(true);

            // Só o despacho ligado, sem conta do Melhor Envio conectada.
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: true } });
            await expect(ProdutoVendaService.create(vendedor.id, anuncio)).rejects.toThrow(/conta do Melhor Envio conectada/);
            t = await VendedorAutorizacaoService.tierStatus(vendedor.id);
            expect(t.anunciar.requisitos.entrega_configurada).toBe(false);
            expect(t.anunciar.requisitos.despacho_sem_conta).toBe(true);
            expect(t.anunciar.liberado).toBe(false);

            // Entrega na cidade (mesmo grátis) já vale.
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: false, entrega_local_valor: 0 } });
            const p = await ProdutoVendaService.create(vendedor.id, anuncio);
            expect((p as any).id).toBeTruthy();
            t = await VendedorAutorizacaoService.tierStatus(vendedor.id);
            expect(t.anunciar.requisitos.entrega_configurada).toBe(true);
            expect(t.anunciar.liberado).toBe(true);
        } finally {
            process.env.MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA = prev;
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { envio_correios: false, entrega_local_valor: null } });
        }
    });

    it('anúncio pelo grupo: vale a forma de entrega DO GRUPO', async () => {
        const prev = process.env.MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA;
        process.env.MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA = 'true';
        const { exigirFormaDeEntrega, estadoDaEntrega } = await import('../../src/services/marketplace/marketplaceUtils');
        const g = await prisma.grupo.create({ data: { created_by: vendedor.id }, select: { id: true } });
        try {
            expect(await estadoDaEntrega(null, g.id)).toEqual({ configurada: false, despacho_sem_conta: false });
            await expect(exigirFormaDeEntrega(null, g.id)).rejects.toThrow(/Configurações do grupo/);
            await prisma.grupo.update({ where: { id: g.id }, data: { envio_correios: true } });
            await expect(exigirFormaDeEntrega(null, g.id)).rejects.toThrow(/conta do Melhor Envio conectada/);
            await prisma.grupo.update({ where: { id: g.id }, data: { envio_correios: false, retirada_local: true } });
            await expect(exigirFormaDeEntrega(null, g.id)).resolves.toBeUndefined();
        } finally {
            process.env.MARKETPLACE_EXIGIR_FORMA_DE_ENTREGA = prev;
            await prisma.grupo.delete({ where: { id: g.id } });
        }
    });

    it('tierStatus reports the full checklist', async () => {
        const t = await VendedorAutorizacaoService.tierStatus(vendedor.id);
        expect(t.anunciar.requisitos.cpf_valido).toBe(true);
        expect(t.anunciar.requisitos.aprovado_como_vendedor).toBe(false);
        expect(t.receber.pix_configurado).toBe(false);
        // Gate is off in the test env → anunciar liberado even without approval.
        expect(t.anunciar.aprovacao_exigida).toBe(false);
        // O beforeEach dá endereço ao vendedor — o outro requisito do Tier 0.
        expect(t.anunciar.requisitos.endereco_definido).toBe(true);
        expect(t.anunciar.liberado).toBe(true);
    });

    // Endereço trava o Tier 0 junto com a aprovação: é ele que define a região
    // atendida, e sem isso o anúncio não alcança comprador nenhum.
    it('tierStatus trava anunciar enquanto não houver endereço com município', async () => {
        const semEndereco = await createUserWithPassword({
            email: `vaut-semend-${randomUUID()}@example.com`, senha: 'Senha123!',
        });
        try {
            const antes = await VendedorAutorizacaoService.tierStatus(semEndereco.id);
            expect(antes.anunciar.requisitos.endereco_definido).toBe(false);
            expect(antes.anunciar.liberado).toBe(false);

            await criarEndereco(semEndereco.id, '30110-009');
            const depois = await VendedorAutorizacaoService.tierStatus(semEndereco.id);
            expect(depois.anunciar.requisitos.endereco_definido).toBe(true);
            expect(depois.anunciar.liberado).toBe(true);
        } finally {
            await limpar([semEndereco.id]);
            await prisma.usuario.deleteMany({ where: { id: semEndereco.id } });
        }
    });
});

describe('Split de pagamento — grupo × produtor × plataforma', () => {
    async function novoProdutoDoGrupo(grupoId: string | null = null) {
        const created = await ProdutoVendaService.create(vendedor.id, {
            titulo: 'Cesta da Feira',
            unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 100, quantidade_inicial: 5 }],
        } as any, grupoId);
        // Anúncio de grupo só fica à venda com o endosso do grupo (aprovado_em).
        if (grupoId) {
            await prisma.produtoVenda.update({
                where: { id: (created as any).id },
                data: { aprovado_em: new Date(), aprovado_por: vendedor.id },
            });
        }
        return { produtoId: (created as any).id, tipoId: (created as any).variantes[0].id };
    }

    it('freezes the grupo split (set at the grupo profile) into pagamento_pix', async () => {
        const g = await GrupoService.create(vendedor.id, { nome: `Grupo Split ${randomUUID().slice(0, 8)}`, repasse_ciclo: 'semanal', repasse_dia: 5 });
        // Managers set the split on the grupo profile: 20% grupo / 80% produtor.
        await habilitarRetiradaDoGrupo(g.id, vendedor.id);
        const comissao = await GrupoService.setComissao(g.id, vendedor.id, 20);
        expect(comissao.percentual_grupo).toBe(20);
        expect(comissao.percentual_produtor).toBe(80);

        const { tipoId } = await novoProdutoDoGrupo(g.id);
        const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador });

        const pag = await prisma.pagamentoPix.findFirst({
            where: { compra: { usuario_comprador_id: comprador.id } },
            orderBy: { created_at: 'desc' },
        });
        expect(pag).not.toBeNull();
        const splits = pag!.splits as any;
        // R$100: grupo 20, produtor 80 (residual) — a feirinha não fica com nada.
        expect(splits.grupo_commission_pct).toBe(20);
        expect(splits.grupo.amount).toBeCloseTo(20, 2);
        expect(splits.produtor.amount).toBeCloseTo(80, 2);
        // seller_amount: tudo que quem vende recebe (produtor + grupo) = total.
        expect(Number(pag!.seller_amount)).toBeCloseTo(100, 2);
        // Pix manual direto para a chave do grupo — a divisão é informativa.
        expect(pag!.split_mode).toBe('manual');
        // The compra carries the grupo lens for the sales partition.
        expect((compra as any).id).toBeTruthy();
        const compraRow = await prisma.compra.findUnique({
            where: { id: (compra as any).id }, select: { grupo_vendedor_id: true },
        });
        expect(compraRow?.grupo_vendedor_id).toBe(g.id);
    });

    it('personal listings: tudo vai ao produtor (no grupo cut)', async () => {
        await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: CPF_VALIDO, pix_key_type: 'cpf' } });
        try {
            const { tipoId } = await novoProdutoDoGrupo(null);
            await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador });
            const pag = await prisma.pagamentoPix.findFirst({
                where: { compra: { usuario_comprador_id: comprador.id } },
                orderBy: { created_at: 'desc' },
            });
            const splits = pag!.splits as any;
            expect(splits.grupo).toBeNull();
            expect(splits.produtor.amount).toBeCloseTo(100, 2);
            expect(Number(pag!.seller_amount)).toBeCloseTo(100, 2);
        } finally {
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: null, pix_key_type: null } });
        }
    });

    it('Tier 1: blocks checkout when the seller has no Pix key (env-gated)', async () => {
        const prev = process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR;
        process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR = 'true';
        try {
            const { tipoId } = await novoProdutoDoGrupo(null);
            await expect(CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador }))
                .rejects.toThrow(/chave Pix/i);

            await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: CPF_VALIDO, pix_key_type: 'cpf' } });
            const compra = await CompraService.create(comprador.id, { produto_unidade_tipo_id: tipoId, endereco_id: enderecoComprador });
            expect((compra as any).pix).toBeTruthy();
        } finally {
            process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR = prev;
            await prisma.usuario.update({ where: { id: vendedor.id }, data: { pix_key: null, pix_key_type: null } });
        }
    });
});
