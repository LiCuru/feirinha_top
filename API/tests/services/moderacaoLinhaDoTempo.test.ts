import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { DenunciaService } from '../../src/services/social/denunciaService';
import { IdentidadeService } from '../../src/services/user/identidadeService';
import { UsuarioSuspensaoService } from '../../src/services/user/usuarioSuspensaoService';
import { ModeracaoEventoService } from '../../src/services/security/moderacaoEventoService';

// ── About this suite ─────────────────────────────────────────────────────────
// D81 (2026-11-01): a moderação precisa saber dizer o que fez, quando e por quê.
// Aqui: a retirada de anúncio por denúncia deixa rastro no anúncio e na trilha;
// a identidade reenviada não apaga a rejeição anterior; a linha do tempo por
// anúncio e por conta junta tudo (denúncia, decisão, retirada, identidade,
// suspensão) sem expor quem denunciou.

const email = (l: string) => `test-lt-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
let vendedorId: string; let moderadorId: string; let denuncianteId: string; let produtoId: string;

beforeAll(async () => {
    vendedorId = (await prisma.usuario.create({ data: { email: email('vend'), email_validado: true, pix_key: 'lt@pix.test', pix_key_type: 'email', retirada_local: true } })).id;
    moderadorId = (await prisma.usuario.create({ data: { email: email('mod'), email_validado: true } })).id;
    denuncianteId = (await prisma.usuario.create({ data: { email: email('den'), email_validado: true } })).id;
    const e = await prisma.endereco.create({ data: { cep: '30110-002', localidade: 'Belo Horizonte', uf: 'MG', ibge_code: '3106200', created_by: vendedorId }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: vendedorId, endereco_id: e.id, modified_by: vendedorId, modification_type: 'CREATE' } });
    const p: any = await ProdutoVendaService.create(vendedorId, {
        titulo: 'Queijo sem selo', unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 40, quantidade_inicial: 3 }], perecivel: true,
    } as any);
    produtoId = p.id;
});

afterAll(async () => {
    const ids = [vendedorId, moderadorId, denuncianteId];
    await prisma.moderacaoEvento.deleteMany({ where: { OR: [{ usuario_id: { in: ids } }, { registrado_por: { in: ids } }] } }).catch(() => {});
    await prisma.denuncia.deleteMany({ where: { denunciante_id: { in: ids } } }).catch(() => {});
    await prisma.adminActionLog.deleteMany({ where: { admin_id: { in: ids } } }).catch(() => {});
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } }).catch(() => {});
    await prisma.produtoUnidade.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } }).catch(() => {});
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
    await prisma.endereco.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

describe('D81 — denúncia de anúncio', () => {
    it('retirar o anúncio deixa rastro no anúncio, na trilha e na linha do tempo do anúncio e da vendedora; o denunciante não aparece', async () => {
        const d: any = await DenunciaService.file(denuncianteId, 'produto', produtoId, { motivo: 'outro', detalhe: 'queijo sem inspeção' } as any);
        await DenunciaService.review(d.id, moderadorId, 'procedente', 'remover_produto', 'Sem registro de inspeção sanitária');
        const anuncio = await ModeracaoEventoService.linhaDoTempo('produto', produtoId);
        const acoes = anuncio.map((i) => i.acao);
        expect(acoes).toEqual(expect.arrayContaining(['denuncia_recebida', 'denuncia_procedente', 'produto_removido', 'retirado_moderacao']));
        const removido = anuncio.find((i) => i.acao === 'produto_removido')!;
        expect(removido.por?.id).toBe(moderadorId);
        expect(removido.motivo).toBe('Sem registro de inspeção sanitária');
        expect(removido.denuncia_id).toBe(d.id);
        const recebida = anuncio.find((i) => i.acao === 'denuncia_recebida')!;
        expect(recebida.por).toBeNull();
        expect(recebida.motivo).toContain('queijo sem inspeção');
        expect(JSON.stringify(anuncio)).not.toContain(denuncianteId);
        // Mais recente primeiro.
        for (let i = 1; i < anuncio.length; i++) expect(anuncio[i - 1]!.em.getTime()).toBeGreaterThanOrEqual(anuncio[i]!.em.getTime());
        // A vendedora: a mesma retirada aparece na linha do tempo da conta dela.
        const conta = await ModeracaoEventoService.linhaDoTempo('usuario', vendedorId);
        expect(conta.map((i) => i.acao)).toEqual(expect.arrayContaining(['denuncia_recebida', 'produto_removido']));
        expect(conta.find((i) => i.acao === 'produto_removido')?.produto_id).toBe(produtoId);
    });
    // A01-1 (2026-12-21): a dona NÃO religa o que a moderação retirou; só
    // depois de a moderação devolver o anúncio.
    it('a dona não reativa o anúncio retirado; depois da devolução pela moderação, sim — e aparece como "ativado"', async () => {
        await expect(ProdutoVendaService.update(produtoId, vendedorId, { ativo: true } as any)).rejects.toThrow(/retirado pela moderação/);
        expect((await prisma.produtoVenda.findUnique({ where: { id: produtoId }, select: { ativo: true } }))!.ativo).toBe(false);
        await ProdutoVendaService.devolverPelaModeracao(produtoId, moderadorId, 'engano na retirada');
        await ProdutoVendaService.update(produtoId, vendedorId, { ativo: true } as any);
        const anuncio = await ModeracaoEventoService.linhaDoTempo('produto', produtoId);
        expect(anuncio[0]!.acao).toBe('ativado');
    });
});

describe('D81 — identidade e suspensão na linha do tempo da conta', () => {
    it('reenviar o documento não apaga a rejeição anterior', async () => {
        const img = async () => (await prisma.imagem.create({ data: { imagem_url: `doc-${Math.random()}`, uploaded_by: vendedorId }, select: { id: true } })).id;
        await IdentidadeService.enviar(vendedorId, await img());
        const linha = await prisma.usuarioIdentidade.findUnique({ where: { usuario_id: vendedorId }, select: { id: true } });
        await IdentidadeService.rejeitar(linha!.id, moderadorId, 'Documento ilegível');
        await IdentidadeService.enviar(vendedorId, await img());
        await IdentidadeService.aprovar(linha!.id, moderadorId);
        const conta = await ModeracaoEventoService.linhaDoTempo('usuario', vendedorId);
        const ident = conta.filter((i) => i.acao.startsWith('identidade_')).map((i) => i.acao);
        expect(ident).toEqual(['identidade_aprovada', 'identidade_enviada', 'identidade_rejeitada', 'identidade_enviada']);
        expect(conta.find((i) => i.acao === 'identidade_rejeitada')?.motivo).toBe('Documento ilegível');
        expect(conta.find((i) => i.acao === 'identidade_enviada')?.por?.id).toBe(vendedorId);
    });
    it('suspensão e reativação entram pela trilha que já existia (admin_action_log)', async () => {
        // Registros de antes de D178: a ação saiu, a história continua legível.
        const log = (action: string, reason: string, created_at: Date) => prisma.adminActionLog.create({ data: { admin_id: moderadorId, action, target_type: 'usuario', target_id: vendedorId, reason, created_at } as any });
        await log('suspender_usuario', 'Reincidência', new Date(Date.now() + 1000));
        await log('reativar_usuario', 'Regularizou', new Date(Date.now() + 2000));
        const conta = await ModeracaoEventoService.linhaDoTempo('usuario', vendedorId);
        expect(conta.slice(0, 2).map((i) => i.acao)).toEqual(['reativar_usuario', 'suspender_usuario']);
        expect(conta[1]!.rotulo).toBe('Conta suspensa pela moderação');
        expect(conta[1]!.motivo).toBe('Reincidência');
    });
    it('alvo inexistente dá 404', async () => {
        await expect(ModeracaoEventoService.linhaDoTempo('usuario', '00000000-0000-4000-8000-000000000000')).rejects.toThrow();
    });
});
