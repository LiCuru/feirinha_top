import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoWhatsappService } from '../../src/services/grupo/grupoWhatsappService';
import { GrupoVendedorAutorizacaoService } from '../../src/services/marketplace/grupoVendedorAutorizacaoService';
import { IdentidadeService } from '../../src/services/user/identidadeService';
import { destinosDe } from '../../src/services/marketplace/notificacaoService';

// Fila de venda do GRUPO: reverter revogação + histórico de decisões, e o
// solicitante identificado (CPF + identidade aprovada) ao pedir e ao aprovar.
// (Os gates fiscais da fila vivem em fiscalCadastro.test.ts.)

let dono: { id: string };
let admin: { id: string };
let grupoId: string;

/** CPF válido a partir de 9 dígitos aleatórios (dígitos verificadores calculados). */
function cpfValido(): string {
    const d = Array.from({ length: 9 }, () => Math.floor(Math.random() * 10));
    const dv = (base: number[]) => {
        const soma = base.reduce((acc, n, i) => acc + n * (base.length + 1 - i), 0);
        const r = (soma * 10) % 11;
        return r === 10 ? 0 : r;
    };
    d.push(dv(d)); d.push(dv(d));
    return d.join('');
}

async function novaImagem(userId: string): Promise<string> {
    const img = await prisma.imagem.create({ data: { imagem_url: `documentos/${randomUUID()}.jpg`, uploaded_by: userId }, select: { id: true } });
    return img.id;
}

/** Deixa a pessoa identificada: CPF válido + documento aprovado pela moderação. */
async function identificar(userId: string, moderadorId: string) {
    await prisma.usuario.update({ where: { id: userId }, data: { cpf: cpfValido() } });
    await IdentidadeService.enviar(userId, await novaImagem(userId));
    const ident = await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: userId }, select: { id: true } });
    await IdentidadeService.aprovar(ident.id, moderadorId);
}

beforeAll(async () => {
    dono = await createUserWithPassword({ email: `gva-dono-${randomUUID()}@example.com`, senha: 'Senha123!' });
    admin = await createUserWithPassword({ email: `gva-admin-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await identificar(dono.id, admin.id);
    const g = await GrupoService.create(dono.id, { nome: 'Grupo Reativar' });
    grupoId = g.id;
    await GrupoWhatsappService.add(dono.id, grupoId, '13999990000', true);
});

afterAll(async () => {
    await prisma.grupo.deleteMany({ where: { created_by: dono.id } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: dono.id } });
    await prisma.usuario.deleteMany({ where: { id: { in: [dono.id, admin.id] } } });
});

describe('GrupoVendedorAutorizacaoService — solicitante identificado (2026-10-26)', () => {
    let outro: { id: string };
    let grupo2: string;
    beforeAll(async () => {
        outro = await createUserWithPassword({ email: `gva-outro-${randomUUID()}@example.com`, senha: 'Senha123!', cpf: false });
        grupo2 = (await GrupoService.create(outro.id, { nome: 'Grupo Sem Identidade' })).id;
    });
    afterAll(async () => {
        await prisma.grupo.deleteMany({ where: { created_by: outro.id } });
        await prisma.imagem.deleteMany({ where: { uploaded_by: outro.id } });
        await prisma.usuario.deleteMany({ where: { id: outro.id } });
    });

    // D143 (2026-12-15): para PEDIR basta o documento enviado; a aprovação
    // da venda do grupo é que exige a identidade aprovada.
    let pedidoId: string;
    it('sem CPF, sem nome ou sem documento não solicita; com o documento enviado (ainda em análise) o pedido sai', async () => {
        await expect(GrupoVendedorAutorizacaoService.request(grupo2, outro.id)).rejects.toThrow(/CPF/);
        await prisma.usuario.update({ where: { id: outro.id }, data: { cpf: cpfValido() } });
        const nomes = await prisma.usuarioNome.findMany({ where: { usuario_id: outro.id } });
        await prisma.usuarioNome.deleteMany({ where: { usuario_id: outro.id } });
        await expect(GrupoVendedorAutorizacaoService.request(grupo2, outro.id)).rejects.toThrow(/nome/i);
        expect((await GrupoVendedorAutorizacaoService.statusDoGrupo(grupo2, outro.id)).requisitos_solicitante).toMatchObject({ nome_preenchido: false });
        await prisma.usuarioNome.createMany({ data: nomes });
        await expect(GrupoVendedorAutorizacaoService.request(grupo2, outro.id)).rejects.toThrow(/Envie o seu documento de identidade/);
        await IdentidadeService.enviar(outro.id, await novaImagem(outro.id));
        const st = await GrupoVendedorAutorizacaoService.statusDoGrupo(grupo2, outro.id);
        expect(st.requisitos_solicitante).toMatchObject({ nome_preenchido: true, cpf_valido: true, identidade: 'pendente' });
        // D144: sem o WhatsApp do grupo o pedido não sai.
        expect(st.requisitos_grupo.whatsapp_cadastrado).toBe(false);
        await expect(GrupoVendedorAutorizacaoService.request(grupo2, outro.id)).rejects.toThrow(/WhatsApp do grupo/);
        await GrupoWhatsappService.add(outro.id, grupo2, '13999990000', true);
        expect((await GrupoVendedorAutorizacaoService.statusDoGrupo(grupo2, outro.id)).requisitos_grupo.whatsapp_cadastrado).toBe(true);
        const req = await GrupoVendedorAutorizacaoService.request(grupo2, outro.id);
        expect(req.grupo_whatsapp).toBe('13999990000');
        expect(req.status).toBe('pendente');
        pedidoId = req.id;
        // Com o documento ainda em análise a moderação não aprova a venda do grupo.
        await expect(GrupoVendedorAutorizacaoService.approve(req.id, admin.id)).rejects.toThrow(/aprove a identidade primeiro/);
    });

    it('documento recusado não deixa pedir de novo até enviar outro', async () => {
        const ident = await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: outro.id }, select: { id: true } });
        await GrupoVendedorAutorizacaoService.reject(pedidoId, admin.id, 'refazer o pedido');
        await prisma.usuarioIdentidade.update({ where: { id: ident.id }, data: { status: 'rejeitada' } });
        await expect(GrupoVendedorAutorizacaoService.request(grupo2, outro.id)).rejects.toThrow(/não foi aceito/);
        await prisma.usuarioIdentidade.update({ where: { id: ident.id }, data: { status: 'pendente' } });
    });

    it('identificado: solicita; a fila traz dados fiscais do grupo e de quem pediu; aprovar re-checa a identidade', async () => {
        const ident = await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: outro.id }, select: { id: true } });
        await IdentidadeService.aprovar(ident.id, admin.id);
        const req = await GrupoVendedorAutorizacaoService.request(grupo2, outro.id);
        expect(req.status).toBe('pendente');
        expect(req.grupo_fiscal).toMatchObject({ perfil_fiscal: 'nao_contribuinte' });
        expect(req.solicitante_dados).toMatchObject({
            cpf_valido: true,
            vendedor_aprovado: false,
            identidade: { id: ident.id, status: 'aprovada', arquivo_url: `/auth/moderacao/identidades/${ident.id}/arquivo` },
        });
        expect(req.solicitante_dados!.cpf_mascarado).toMatch(/^\*\*\*\.\d{3}\.\d{3}-\*\*$/);
        expect(req.solicitante?.id).toBe(outro.id);

        // A identidade caiu depois do pedido (reenvio → pendente): a moderação não aprova.
        await prisma.usuarioIdentidade.update({ where: { id: ident.id }, data: { status: 'pendente' } });
        await expect(GrupoVendedorAutorizacaoService.approve(req.id, admin.id)).rejects.toThrow(/identidade/i);
        await prisma.usuarioIdentidade.update({ where: { id: ident.id }, data: { status: 'aprovada' } });
        const ok = await GrupoVendedorAutorizacaoService.approve(req.id, admin.id);
        expect(ok.status).toBe('aprovada');
    });
});

describe('GrupoVendedorAutorizacaoService — reativar e histórico', () => {
    it('reactivate reverte a revogação, religa is_vendedor e o histórico guarda cada decisão', async () => {
        const req = await GrupoVendedorAutorizacaoService.request(grupoId, dono.id);
        await expect(GrupoVendedorAutorizacaoService.reactivate(req.id, admin.id, 'x')).rejects.toThrow(/revogada/i);

        await GrupoVendedorAutorizacaoService.approve(req.id, admin.id);
        expect(await GrupoVendedorAutorizacaoService.isApproved(grupoId)).toBe(true);
        await GrupoVendedorAutorizacaoService.revoke(req.id, admin.id, 'Violação dos termos');
        expect(await GrupoVendedorAutorizacaoService.isApproved(grupoId)).toBe(false);
        await expect(GrupoVendedorAutorizacaoService.reactivate(req.id, admin.id, '')).rejects.toThrow(/obrigatório/i);

        const back = await GrupoVendedorAutorizacaoService.reactivate(req.id, admin.id, 'Violação sanada');
        expect(back.status).toBe('aprovada');
        expect(back.rejection_reason).toBeNull();
        expect(await GrupoVendedorAutorizacaoService.isApproved(grupoId)).toBe(true);
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { is_vendedor: true } });
        expect(g?.is_vendedor).toBe(true);

        expect(back.historico.map((h: any) => h.acao)).toEqual(['aprovada', 'revogada', 'reativada']);
        expect(back.historico[1].motivo).toBe('Violação dos termos');
        expect(back.historico[2].motivo).toBe('Violação sanada');
        expect(back.historico[2].por?.id).toBe(admin.id);

        // Já aprovada de novo: reverter outra vez não faz sentido.
        await expect(GrupoVendedorAutorizacaoService.reactivate(req.id, admin.id, 'de novo')).rejects.toThrow(/revogada/i);
    });
});

// D173 (2026-12-27): o interruptor "Vender pelo grupo" para e retoma a venda de verdade.
describe('GrupoService — parar e voltar a vender pelo grupo (D173)', () => {
    it('desligar pausa os anúncios e trava os novos; ligar destrava sem religar anúncio nem pedir outra aprovação', async () => {
        expect(await GrupoVendedorAutorizacaoService.isApproved(grupoId)).toBe(true); // do teste anterior
        const novo = (ativo: boolean) => prisma.produtoVenda.create({ data: { grupo_vendedor_id: grupoId, ativo } as any, select: { id: true } });
        const noAr = await novo(true); const jaPausado = await novo(false);
        const ativo = async (id: string) => (await prisma.produtoVenda.findUnique({ where: { id }, select: { ativo: true } }))!.ativo;
        try {
            await expect(GrupoVendedorAutorizacaoService.exigirVendaLigada(grupoId)).resolves.toBeUndefined();
            await GrupoService.update(grupoId, dono.id, { is_vendedor: false } as any);
            expect(await ativo(noAr.id)).toBe(false);
            const eventos = await prisma.produtoEvento.findMany({ where: { produto_id: { in: [noAr.id, jaPausado.id] }, detalhe: 'o grupo parou de vender' } });
            expect(eventos.map((e) => e.produto_id)).toEqual([noAr.id]);
            await expect(GrupoVendedorAutorizacaoService.exigirVendaLigada(grupoId)).rejects.toThrow(/parou de vender/);
            expect(await GrupoVendedorAutorizacaoService.isApproved(grupoId)).toBe(true);
            await GrupoService.update(grupoId, dono.id, { is_vendedor: true } as any);
            await expect(GrupoVendedorAutorizacaoService.exigirVendaLigada(grupoId)).resolves.toBeUndefined();
            expect(await ativo(noAr.id)).toBe(false);
        } finally {
            await prisma.produtoEvento.deleteMany({ where: { produto_id: { in: [noAr.id, jaPausado.id] } } });
            await prisma.produtoVenda.deleteMany({ where: { id: { in: [noAr.id, jaPausado.id] } } });
        }
    });
});

// D136 (2026-12-13): a moderação pede um documento ao grupo antes de aprovar.
describe('GrupoVendedorAutorizacaoService — pedir documento ao grupo (D136)', () => {
    let grupo3: string;
    let estranho: { id: string };
    beforeAll(async () => {
        grupo3 = (await GrupoService.create(dono.id, { nome: 'Grupo Documento' })).id;
        await GrupoWhatsappService.add(dono.id, grupo3, '13999990000', true);
        estranho = await createUserWithPassword({ email: `gva-estranho-${randomUUID()}@example.com`, senha: 'Senha123!' });
    });
    afterAll(async () => {
        await prisma.imagem.deleteMany({ where: { uploaded_by: estranho.id } });
        await prisma.usuario.deleteMany({ where: { id: estranho.id } });
    });

    it('pedido de documento, aprovação e reativação chegam a todas as gestoras, na lente do grupo; quem não administra não recebe', async () => {
        const g = (await GrupoService.create(dono.id, { nome: 'Grupo Duas Gestoras' })).id;
        await GrupoWhatsappService.add(dono.id, g, '13999990001', true);
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'perfil' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        await prisma.grupoUsuarioFuncionalidadeAcesso.create({ data: { grupo_id: g, usuario_id: estranho.id, funcionalidade_id: f!.id, acesso_id: a!.id, granted_by: dono.id, accepted_at: new Date() } });
        const req = await GrupoVendedorAutorizacaoService.request(g, dono.id);
        await GrupoVendedorAutorizacaoService.pedirDocumento(req.id, admin.id, 'Contrato social', 'Falta este.');
        await GrupoVendedorAutorizacaoService.approve(req.id, admin.id);
        await GrupoVendedorAutorizacaoService.revoke(req.id, admin.id, 'teste');
        await GrupoVendedorAutorizacaoService.reactivate(req.id, admin.id, 'resolvido');
        for (const quem of [dono.id, estranho.id]) {
            const avisos = await prisma.notificacao.findMany({ where: { usuario_id: quem, ref_id: req.id }, orderBy: { created_at: 'asc' } });
            const destinos = (await destinosDe(avisos)).filter((d) => d.url);
            expect(destinos.every((d) => d.lente === g)).toBe(true);
            expect(destinos.map((d) => d.url!.replace(/aviso=.*/, 'aviso='))).toEqual(['/mercado?vender=1', '/mercado?aba=vendas&aviso=', '/mercado?aba=vendas']);
        }
        const deFora = await prisma.notificacao.count({ where: { ref_id: req.id, tipo: 'grupo_vendedor_autorizado', usuario_id: { notIn: [dono.id, estranho.id] } } });
        expect(deFora).toBe(0);
        await prisma.grupo.delete({ where: { id: g } });
    });

    it('pedir → o pedido espera o grupo; quem administra envia → volta à fila com o documento; aprovar limpa o pedido', async () => {
        const req = await GrupoVendedorAutorizacaoService.request(grupo3, dono.id);
        await expect(GrupoVendedorAutorizacaoService.pedirDocumento(req.id, admin.id, '', 'x')).rejects.toThrow(/qual documento/i);
        await expect(GrupoVendedorAutorizacaoService.pedirDocumento(req.id, admin.id, 'Contrato social', ' ')).rejects.toThrow(/mensagem/i);

        const pedido = await GrupoVendedorAutorizacaoService.pedirDocumento(req.id, admin.id, ' Contrato social ', 'Precisamos ver quem responde pelo grupo.');
        expect(pedido).toMatchObject({ status: 'aguardando_documento', documento_pedido: 'Contrato social', documento_pedido_mensagem: 'Precisamos ver quem responde pelo grupo.' });
        // Quem pediu a venda foi avisado.
        const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: dono.id, ref_id: req.id }, orderBy: { created_at: 'desc' } });
        expect(aviso?.titulo).toContain('Contrato social');
        // D163: o toque no aviso abre o "Vender pelo grupo", na lente do grupo.
        const [destino] = await destinosDe([{ usuario_id: dono.id, tipo: aviso!.tipo, ref_tipo: aviso!.ref_tipo, ref_id: aviso!.ref_id, dados: aviso!.dados }]);
        expect(destino).toMatchObject({ lente: grupo3, url: '/mercado?vender=1' });
        // Esperando documento: o grupo não faz OUTRO pedido de venda.
        await expect(GrupoVendedorAutorizacaoService.request(grupo3, dono.id)).rejects.toThrow(/envie o documento/i);
        // O grupo vê o que foi pedido.
        const st = await GrupoVendedorAutorizacaoService.statusDoGrupo(grupo3, dono.id);
        expect(st.ultima).toMatchObject({ status: 'aguardando_documento', documento_pedido: 'Contrato social' });

        // Quem não administra o grupo não envia (e não descobre que o pedido existe).
        const alheia = await novaImagem(estranho.id);
        await expect(GrupoVendedorAutorizacaoService.enviarDocumentoPedido(req.id, estranho.id, alheia)).rejects.toThrow(/Solicitação/);
        // Imagem que não é de quem envia: recusada.
        await expect(GrupoVendedorAutorizacaoService.enviarDocumentoPedido(req.id, dono.id, alheia)).rejects.toThrow(/você mesmo enviou/i);

        const doc = await novaImagem(dono.id);
        expect(await GrupoVendedorAutorizacaoService.enviarDocumentoPedido(req.id, dono.id, doc)).toEqual({ id: req.id, status: 'pendente' });
        // Não está mais esperando: segundo envio é recusado.
        await expect(GrupoVendedorAutorizacaoService.enviarDocumentoPedido(req.id, dono.id, doc)).rejects.toThrow(/não está esperando/i);

        const naFila = (await GrupoVendedorAutorizacaoService.list({ status: 'pendente' })).find((a) => a.id === req.id)!;
        expect(naFila.documento_pedido).toBeNull();
        expect(naFila.documentos).toHaveLength(1);
        expect(naFila.documentos[0]).toMatchObject({ descricao: 'Contrato social', imagem_url: `/auth/grupo-vendedor/autorizacao/${req.id}/documentos/${naFila.documentos[0].id}/arquivo` });
        expect(naFila.historico.map((h: any) => h.acao)).toEqual(['documento_pedido', 'documento_enviado']);
        // O arquivo só sai pelo vínculo documento → pedido.
        await expect(GrupoVendedorAutorizacaoService.documentoArquivo(randomUUID(), naFila.documentos[0].id, admin.id)).rejects.toThrow(/Documento/);

        const aprovada = await GrupoVendedorAutorizacaoService.approve(req.id, admin.id);
        expect(aprovada.status).toBe('aprovada');
        expect(aprovada.documentos).toHaveLength(1);
        await expect(GrupoVendedorAutorizacaoService.pedirDocumento(req.id, admin.id, 'Outro', 'x')).rejects.toThrow(/já está aprovada/i);
    });

    it('D146: várias fotos do mesmo documento entram juntas, na ordem; com uma foto alheia no meio não entra nenhuma', async () => {
        const g = (await GrupoService.create(dono.id, { nome: 'Grupo Varias Fotos' })).id;
        await GrupoWhatsappService.add(dono.id, g, '13999990000', true);
        const req = await GrupoVendedorAutorizacaoService.request(g, dono.id);
        await GrupoVendedorAutorizacaoService.pedirDocumento(req.id, admin.id, 'RG', 'Frente e verso.');
        const fotos = [await novaImagem(dono.id), await novaImagem(dono.id), await novaImagem(dono.id)];
        await expect(GrupoVendedorAutorizacaoService.enviarDocumentoPedido(req.id, dono.id, [fotos[0], await novaImagem(admin.id)])).rejects.toThrow(/você mesmo enviou/i);
        expect(await prisma.grupoVendedorDocumentoImagem.count({ where: { autorizacao_id: req.id } })).toBe(0);
        await GrupoVendedorAutorizacaoService.enviarDocumentoPedido(req.id, dono.id, fotos);
        const salvas = await prisma.grupoVendedorDocumentoImagem.findMany({ where: { autorizacao_id: req.id }, orderBy: { uploaded_at: 'asc' } });
        expect(salvas.map((d) => d.imagem_id)).toEqual(fotos);
        const ev = await prisma.grupoVendedorAutorizacaoEvento.findFirst({ where: { autorizacao_id: req.id, acao: 'documento_enviado' } });
        expect(ev!.motivo).toBe('RG (3 fotos)');
    });

    it('aguardando documento também pode ser rejeitado (a moderação desiste de esperar)', async () => {
        const g = (await GrupoService.create(dono.id, { nome: 'Grupo Documento 2' })).id;
        await GrupoWhatsappService.add(dono.id, g, '13999990000', true);
        const req = await GrupoVendedorAutorizacaoService.request(g, dono.id);
        await GrupoVendedorAutorizacaoService.pedirDocumento(req.id, admin.id, 'Ata', 'Envie a ata.');
        const rej = await GrupoVendedorAutorizacaoService.reject(req.id, admin.id, 'Sem resposta');
        expect(rej).toMatchObject({ status: 'rejeitada', documento_pedido: null });
    });
});
