import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { AssinaturaService } from '../../src/services/marketplace/assinaturaService';
import { AfiliacaoService } from '../../src/services/marketplace/afiliacaoService';

// ── Sobre esta suíte ─────────────────────────────────────────────────────────
// D71 (2026-10-24): cupom de quem vende a Feirinha. Tabela R$ 99, com cupom
// R$ 75 PARA SEMPRE (também nos planos de grupo); 1/3 do que o cliente paga é
// da vendedora, em cada mensalidade, enquanto ela estiver no grupo da Feirinha.
// A parte do grupo fica congelada na indicação. Ninguém usa o próprio cupom
// nem o de alguém do próprio grupo; a primeira indicação vale. Desativar o
// cupom impede usos novos e não tira o desconto de quem já tem.

process.env.IDENTIDADE_EXIGIR = 'false';

const EMAIL = (l: string) => `test-cupom-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
const sufixo = Date.now().toString(36);
let donaId: string; let amigaId: string; let antigaId: string; let clienteId: string; let digitaId: string; let outroId: string;
let grupoId: string; let clienteGrupoId: string;
const amigaSlug = `amiga-${sufixo}`;
let envAntes: string | undefined;

async function makeUser(label: string, extra: Record<string, unknown> = {}) {
    return (await prisma.usuario.create({ data: { email: EMAIL(label), email_validado: true, ...extra } as any })).id;
}
async function grant(gid: string, granter: string, target: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade: 'producao' }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso: 'visualizar' }, select: { id: true } }),
    ]);
    const c = await GrupoMemberService.grantAccess({ granterId: granter, grupoId: gid, targetUserId: target, funcionalidadeId: f!.id, acessoId: a!.id }) as any;
    if (c.pending) await GrupoMemberService.acceptInvite(target, gid);
}
async function comissaoDaAmiga(assinaturaId: string): Promise<number | null> {
    const a = await prisma.assinatura.findUnique({ where: { id: assinaturaId }, select: { compra_id: true } });
    const p = await prisma.pagamentoPix.findUnique({ where: { compra_id: a!.compra_id! }, select: { splits: true } });
    const pessoa = await GrupoPessoaService.pessoaIdDoUsuario(grupoId, amigaId);
    const prod = ((p?.splits as any)?.produtores ?? []).find((x: any) => x.pessoa_id === pessoa);
    return prod ? Number(prod.amount) : null;
}

beforeAll(async () => {
    envAntes = process.env.GRUPO_PLATAFORMA_ID;
    donaId = await makeUser('dona', { pix_key: 'dona@pix', username_slug: `dona-${sufixo}` });
    amigaId = await makeUser('amiga', { pix_key: 'amiga@pix', username_slug: amigaSlug });
    antigaId = await makeUser('antiga', { pix_key: 'antiga@pix', username_slug: `antiga-${sufixo}` });
    clienteId = await makeUser('cliente');
    digitaId = await makeUser('digita');
    outroId = await makeUser('outro', { username_slug: `outro-${sufixo}` });
    grupoId = (await GrupoService.create(donaId, { nome: 'Feirinha Top (cupom)', repasse_ciclo: 'semanal', repasse_dia: 5, pix_key: 'feirinha@pix', pix_key_type: 'email' } as any)).id;
    process.env.GRUPO_PLATAFORMA_ID = grupoId;
    await prisma.grupoCommission.create({ data: { grupo_id: grupoId, commission_percent: 66.67, created_by: donaId } });
    await grant(grupoId, donaId, amigaId);
    await grant(grupoId, donaId, antigaId);
    clienteGrupoId = (await GrupoService.create(outroId, { nome: 'Associação cliente', repasse_ciclo: 'semanal', repasse_dia: 2 })).id;
});

afterAll(async () => {
    process.env.GRUPO_PLATAFORMA_ID = envAntes;
    const ids = [donaId, amigaId, antigaId, clienteId, digitaId, outroId];
    const gids = [grupoId, clienteGrupoId];
    await prisma.assinatura.deleteMany({ where: { OR: [{ usuario_id: { in: ids } }, { grupo_id: { in: gids } }] } }).catch(() => {});
    const cids = (await prisma.compra.findMany({ where: { grupo_vendedor_id: grupoId }, select: { id: true } })).map((c) => c.id);
    await prisma.repasse.deleteMany({ where: { compra_id: { in: cids } } }).catch(() => {});
    await prisma.compraStatusEvento.deleteMany({ where: { compra_id: { in: cids } } }).catch(() => {});
    await prisma.compraProduto.deleteMany({ where: { compra_id: { in: cids } } }).catch(() => {});
    await prisma.pagamentoPix.deleteMany({ where: { compra_id: { in: cids } } }).catch(() => {});
    await prisma.compra.deleteMany({ where: { id: { in: cids } } }).catch(() => {});
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
    await prisma.produtoVenda.deleteMany({ where: { grupo_vendedor_id: grupoId } }).catch(() => {});
    await prisma.usuario.updateMany({ where: { id: { in: ids } }, data: { cupom_id: null } }).catch(() => {});
    await prisma.grupo.updateMany({ where: { id: { in: gids } }, data: { cupom_id: null } }).catch(() => {});
    await prisma.cupomAfiliado.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
    await prisma.afiliacaoAceite.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupoPessoa.deleteMany({ where: { grupo_id: { in: gids } } }).catch(() => {});
    await prisma.grupoCommission.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: { in: gids } } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: { in: gids } } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

describe('Cupom de quem vende (D71)', () => {
    it('o aceite da versão vigente cria o cupom pessoal (código = o @)', async () => {
        const s = await AfiliacaoService.aceitar(amigaId, grupoId, { ip: '127.0.0.1', userAgent: 'jest' });
        expect(s.cupom).toMatchObject({ codigo: amigaSlug, ativo: true });
        // Idempotente.
        expect((await AfiliacaoService.garantirCupom(amigaId)).codigo).toBe(amigaSlug);
    });

    it('pelo link: desconto para sempre, R$ 75 em vez de R$ 99, e R$ 25 (1/3) para a vendedora a cada mês', async () => {
        expect(await AfiliacaoService.registrarIndicacaoUsuario(clienteId, `@${amigaSlug}`)).toBe(amigaId);
        const preco = await AssinaturaService.precoMensal('individual', { usuarioId: clienteId });
        expect(preco).toMatchObject({ tabela: 9900, cobrado: 7500, com_cupom: true });
        const u = await prisma.usuario.findUnique({ where: { id: clienteId }, select: { indicacao_grupo_percent: true, cupom_id: true } });
        expect(Number(u?.indicacao_grupo_percent)).toBe(66.67);

        const m1: any = await AssinaturaService.registrar({ alvo: { usuarioId: clienteId }, plano: 'individual', tipo: 'paga', meses: 1, atorId: clienteId });
        expect(m1.valor_centavos ?? (await prisma.assinatura.findUnique({ where: { id: m1.id } }))!.valor_centavos).toBe(7500);
        const r1 = await prisma.assinatura.findUnique({ where: { id: m1.id }, select: { valor_centavos: true, valor_tabela_centavos: true, cupom_id: true } });
        expect(r1).toMatchObject({ valor_centavos: 7500, valor_tabela_centavos: 9900, cupom_id: u!.cupom_id });
        expect(await comissaoDaAmiga(m1.id)).toBe(25);

        // A parte do grupo mudou depois: a da vendedora segue congelada na indicação.
        await prisma.grupoCommission.create({ data: { grupo_id: grupoId, commission_percent: 80, created_by: donaId } });
        const m2: any = await AssinaturaService.registrar({ alvo: { usuarioId: clienteId }, plano: 'individual', tipo: 'paga', meses: 1, atorId: clienteId });
        expect(await comissaoDaAmiga(m2.id)).toBe(25);
        await prisma.grupoCommission.create({ data: { grupo_id: grupoId, commission_percent: 66.67, created_by: donaId } });

        // Sem indicação: preço de tabela.
        expect((await AssinaturaService.precoMensal('individual', { usuarioId: outroId })).cobrado).toBe(9900);
    });

    it('digitado na assinatura: vale para pessoa e para grupo; travas de auto-indicação e de indicação anterior', async () => {
        await expect(AfiliacaoService.aplicarCupom({ usuarioId: amigaId, codigo: amigaSlug, atorId: amigaId })).rejects.toThrow(/próprio cupom/);
        await expect(AfiliacaoService.aplicarCupom({ usuarioId: digitaId, codigo: 'nao-existe', atorId: digitaId })).rejects.toThrow(/Cupom/);
        await expect(AfiliacaoService.aplicarCupom({ usuarioId: digitaId, codigo: amigaSlug, atorId: outroId })).rejects.toThrow(/sua própria/);
        expect(await AfiliacaoService.aplicarCupom({ usuarioId: digitaId, codigo: `@${amigaSlug.toUpperCase()}`, atorId: digitaId })).toMatchObject({ aplicado: true });
        expect((await AssinaturaService.precoMensal('individual', { usuarioId: digitaId })).cobrado).toBe(7500);

        // Grupo: quem gerencia aplica; plano de grupo com cupom.
        await expect(AfiliacaoService.aplicarCupom({ grupoId: clienteGrupoId, codigo: amigaSlug, atorId: digitaId })).rejects.toThrow();
        await AfiliacaoService.aplicarCupom({ grupoId: clienteGrupoId, codigo: amigaSlug, atorId: outroId });
        expect(await AssinaturaService.precoMensal('grupo_ate_10', { grupoId: clienteGrupoId })).toMatchObject({ tabela: 46200, cobrado: 35000 });

        // A vendedora entra no grupo cliente: deixa de receber por ele (não indica o próprio grupo).
        await grant(clienteGrupoId, outroId, amigaId);
        expect((await AfiliacaoService.indicacaoDaVenda({ usuario_id: null, grupo_id: clienteGrupoId })).pessoaId).toBeNull();
        await expect(AfiliacaoService.aplicarCupom({ grupoId: clienteGrupoId, codigo: amigaSlug, atorId: outroId })).rejects.toThrow(/próprio grupo/);
        // O desconto que o grupo já tinha continua.
        expect((await AssinaturaService.precoMensal('grupo_ate_10', { grupoId: clienteGrupoId })).cobrado).toBe(35000);

        // Conta indicada por outra pessoa não troca de indicação pelo cupom.
        await AfiliacaoService.aceitar(antigaId, grupoId, {});
        const antigaCodigo = (await prisma.cupomAfiliado.findUnique({ where: { usuario_id: antigaId } }))!.codigo;
        await expect(AfiliacaoService.aplicarCupom({ usuarioId: digitaId, codigo: antigaCodigo, atorId: digitaId })).rejects.toThrow(/indicada por outra/);
    });

    it('desativar o cupom impede usos novos; quem já tinha mantém o desconto', async () => {
        const cupom = (await prisma.cupomAfiliado.findUnique({ where: { usuario_id: amigaId } }))!;
        await expect(AfiliacaoService.definirCupomAtivo(amigaId, cupom.id, false)).rejects.toThrow(/financeiro/);
        await AfiliacaoService.definirCupomAtivo(donaId, cupom.id, false);
        const novo = await makeUser('novo');
        await expect(AfiliacaoService.aplicarCupom({ usuarioId: novo, codigo: amigaSlug, atorId: novo })).rejects.toThrow(/não está ativo/);
        // Pelo link a indicação ainda vale (comissão), mas sem desconto.
        await AfiliacaoService.registrarIndicacaoUsuario(novo, amigaSlug);
        expect((await AssinaturaService.precoMensal('individual', { usuarioId: novo })).cobrado).toBe(9900);
        expect((await AssinaturaService.precoMensal('individual', { usuarioId: clienteId })).cobrado).toBe(7500);
        const lista = await AfiliacaoService.listarCupons(donaId);
        expect(lista.find((c) => c.codigo === amigaSlug)).toMatchObject({ ativo: false });
        await AfiliacaoService.definirCupomAtivo(donaId, cupom.id, true);
        await prisma.usuario.delete({ where: { id: novo } });
    });

    it('aceite de versão anterior: a comissão continua; o cupom não gera desconto até aceitar a vigente', async () => {
        const velha = await makeUser('velha', { username_slug: `velha-${sufixo}` });
        await grant(grupoId, donaId, velha);
        await prisma.afiliacaoAceite.create({ data: { usuario_id: velha, grupo_id: grupoId, versao: '2026-10-23' } });
        await AfiliacaoService.garantirCupom(velha);
        const st = await AfiliacaoService.status(velha, grupoId);
        expect(st).toMatchObject({ aceito: false, aceito_versao_anterior: '2026-10-23' });
        const c2 = await makeUser('c2');
        await AfiliacaoService.registrarIndicacaoUsuario(c2, `velha-${sufixo}`);
        expect((await AssinaturaService.precoMensal('individual', { usuarioId: c2 })).cobrado).toBe(9900);
        expect((await AfiliacaoService.indicacaoDaVenda({ usuario_id: c2, grupo_id: null })).pessoaId).not.toBeNull();
        await prisma.usuario.updateMany({ where: { id: { in: [c2] } }, data: { cupom_id: null } });
        await prisma.cupomAfiliado.deleteMany({ where: { usuario_id: velha } });
        await prisma.afiliacaoAceite.deleteMany({ where: { usuario_id: velha } });
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { usuario_id: velha } });
        await prisma.grupoPessoa.deleteMany({ where: { usuario_id: velha } });
        await prisma.usuario.deleteMany({ where: { id: { in: [c2, velha] } } });
    });

    it('painel de quem vende: clientes (sem contato), vendas com comissão e repasse; sair do grupo encerra a comissão', async () => {
        const p: any = await AfiliacaoService.painel(amigaId);
        expect(p).toMatchObject({ disponivel: true, membro: true, aceito: true });
        expect(p.cupom.codigo).toBe(amigaSlug);
        const cliente = p.clientes.find((c: any) => c.tipo === 'pessoa' && c.com_cupom && c.situacao === 'ativa');
        expect(cliente).toBeDefined();
        expect(Object.keys(cliente).sort()).toEqual(['com_cupom', 'desde', 'nome', 'plano', 'situacao', 'tipo']);
        expect(p.vendas.length).toBe(2);
        expect(p.vendas.every((v: any) => v.comissao_centavos === 2500 && v.valor_pago_centavos === 7500 && v.repasse === 'a_receber')).toBe(true);
        expect(p.totais).toMatchObject({ comissao_total_centavos: 5000, a_receber_centavos: 5000, recebido_centavos: 0 });
        // Quem não é do grupo da Feirinha não tem painel.
        expect(await AfiliacaoService.painel(clienteId)).toMatchObject({ disponivel: true, membro: false });

        // Saiu do grupo: a próxima mensalidade não gera comissão (venda "do grupo").
        await prisma.grupoUsuarioFuncionalidadeAcesso.updateMany({ where: { grupo_id: grupoId, usuario_id: amigaId }, data: { deleted_at: new Date() } });
        const m3: any = await AssinaturaService.registrar({ alvo: { usuarioId: clienteId }, plano: 'individual', tipo: 'paga', meses: 1, atorId: clienteId });
        expect(await comissaoDaAmiga(m3.id)).toBeNull();
        // O desconto do cliente continua.
        expect((await prisma.assinatura.findUnique({ where: { id: m3.id } }))!.valor_centavos).toBe(7500);
    });
});
