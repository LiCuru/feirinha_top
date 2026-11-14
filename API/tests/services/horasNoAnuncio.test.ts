import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { ProdutoArtesanalDescricaoService } from '../../src/services/produtoArtesanal/produtoArtesanalDescricaoService';
import { GastoService } from '../../src/services/gasto/gastoService';

// ── Sobre esta suíte ─────────────────────────────────────────────────────────
// 2026-10-23: (1) o ANÚNCIO é alvo de horas trabalhadas (produto_venda_id) —
// o card de Finanças é o anúncio (D67); (2) na lente do grupo, as horas são as
// DA PESSOA (created_by) e o resumo devolve só as minhas; (3) o resumo traz a
// descrição e as fotos (com id) da entidade da linha (anúncio / produto
// artesanal) para o card mostrar e editar.

const TEST_EMAIL = (label: string) =>
    `test-horas-an-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;

let criadorId: string;
let membroId: string;   // membro sem grant de financeiro — registra as próprias horas
let grupoId: string;

async function makeUser(label: string): Promise<string> {
    const u = await prisma.usuario.create({ data: { email: TEST_EMAIL(label), email_validado: true } });
    return u.id;
}
async function grant(targetUserId: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    const created = await GrupoMemberService.grantAccess({ granterId: criadorId, grupoId, targetUserId, funcionalidadeId: f!.id, acessoId: a!.id }) as any;
    if (created.pending) await GrupoMemberService.acceptInvite(targetUserId, grupoId);
}
async function enderecoPessoal(uid: string) {
    const end = await prisma.endereco.create({ data: { cep: '01310-200', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: uid }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: uid, endereco_id: end.id, modified_by: uid, modification_type: 'CREATE' } });
}

beforeAll(async () => {
    criadorId = await makeUser('criador');
    membroId = await makeUser('membro');
    for (const uid of [criadorId, membroId]) await enderecoPessoal(uid);
    const g = await GrupoService.create(criadorId, { nome: 'Associação Horas', repasse_ciclo: 'semanal', repasse_dia: 5 });
    grupoId = g.id;
    const endGrupo = await prisma.endereco.create({ data: { cep: '01310-100', localidade: 'São Paulo', uf: 'SP', ibge_code: '3550308', created_by: criadorId }, select: { id: true } });
    await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: endGrupo.id, principal: true, created_by: criadorId } });
    await grant(membroId, 'producao', 'visualizar');
});

afterAll(async () => {
    const ids = [criadorId, membroId];
    await prisma.trabalhoRegistro.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: { in: ids } } }).catch(() => {});
    await prisma.produtoArtesanal.deleteMany({ where: { created_by: { in: ids } } }).catch(() => {});
    await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

const anuncio = (uid: string, titulo: string, grupo?: string) =>
    ProdutoVendaService.create(uid, {
        titulo, descricao: `descrição de ${titulo}`,
        unidades_tipo: [{ unidade: 'un', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }],
    } as any, grupo) as Promise<any>;

describe('Horas no anúncio e na lente do grupo', () => {
    it('lente pessoal: horas no anúncio caem na linha do anúncio do resumo, com R$/h; só quem publicou registra', async () => {
        const an = await anuncio(criadorId, 'Mel pessoal');
        const h = await GastoService.addHoras(criadorId, { horas: 2, nota: 'envasar', produto_venda_id: an.id }, null) as any;
        expect(h.produto_venda_id).toBe(an.id);
        expect(h.grupo_id).toBeNull();
        // Não pode junto com espécie/produto; outra pessoa não registra.
        await expect(GastoService.addHoras(criadorId, { horas: 1, produto_venda_id: an.id, produto_artesanal_id: an.id }, null)).rejects.toThrow(/um alvo só/);
        await expect(GastoService.addHoras(membroId, { horas: 1, produto_venda_id: an.id }, null)).rejects.toThrow(/Só quem publicou/);

        const resumo: any = await GastoService.resumo(criadorId, { from: null, to: null }, null);
        const linha = resumo.por_especie.find((e: any) => e.produto_row_id === an.id);
        expect(linha).toBeDefined();
        expect(linha.horas).toBe(2);
        expect(linha.registros_horas.map((r: any) => r.id)).toEqual([h.id]);
        // Sem venda e sem gasto: saldo 0 → R$ 0/h (derivado, não null).
        expect(linha.valor_hora).toBe(0);
        // Descrição e fotos editáveis da entidade (anúncio) vêm na linha.
        expect(linha.descricao).toBe('descrição de Mel pessoal');
        expect(Array.isArray(linha.fotos_editaveis)).toBe(true);
    });

    it('lente do grupo: cada membro registra as SUAS horas no anúncio do grupo; o resumo da lente devolve só as minhas, sem R$/h do grupo', async () => {
        const an = await anuncio(criadorId, 'Cesta do grupo', grupoId);
        // Anúncio do grupo não aceita horas fora da lente; na lente, aceita de quem é membro.
        await expect(GastoService.addHoras(criadorId, { horas: 1, produto_venda_id: an.id }, null)).rejects.toThrow(/lente do grupo/);
        const minhas = await GastoService.addHoras(membroId, { horas: 3, produto_venda_id: an.id }, grupoId) as any;
        const doCriador = await GastoService.addHoras(criadorId, { horas: 1.5, produto_venda_id: an.id }, grupoId) as any;
        expect(minhas.grupo_id).toBe(grupoId);

        const comoMembro: any = await GastoService.resumo(membroId, { from: null, to: null }, grupoId);
        const linhaM = comoMembro.por_especie.find((e: any) => e.produto_row_id === an.id);
        expect(linhaM.horas).toBe(3);
        expect(linhaM.registros_horas.map((r: any) => r.id)).toEqual([minhas.id]);
        expect(linhaM.valor_hora).toBeNull(); // o R$/h da pessoa vem do quinhão, no front

        const comoCriador: any = await GastoService.resumo(criadorId, { from: null, to: null }, grupoId);
        const linhaC = comoCriador.por_especie.find((e: any) => e.produto_row_id === an.id);
        expect(linhaC.horas).toBe(1.5);
        expect(linhaC.registros_horas.map((r: any) => r.id)).toEqual([doCriador.id]);

        // As minhas eu edito e apago sem financeiro/gerenciar; as de outro, não.
        const editado = await GastoService.updateHoras(membroId, minhas.id, { horas: 4 }) as any;
        expect(editado.horas).toBe(4);
        expect(editado.produto_venda_id).toBe(an.id);
        await expect(GastoService.updateHoras(membroId, doCriador.id, { horas: 9 })).rejects.toThrow();
        await GastoService.removeHoras(membroId, minhas.id);
        expect(await prisma.trabalhoRegistro.findUnique({ where: { id: minhas.id } })).toBeNull();
        // Quem gere o financeiro (criador) apaga as de qualquer um.
        await GastoService.removeHoras(criadorId, doCriador.id);
    });

    it('lente do grupo: produto artesanal DO GRUPO recebe as horas da pessoa; o pessoal e o de outra lente, não', async () => {
        // Bug 2026-10-23: a lente recusava todo produto artesanal ("não pertence
        // à lente de grupo"), resquício de antes de produto_artesanal.grupo_id.
        const doGrupo = await ProdutoArtesanalService.create(criadorId, { nome: 'Sabonete do grupo', grupo_id: grupoId }) as any;
        const pessoal = await ProdutoArtesanalService.create(criadorId, { nome: 'Vela pessoal' }) as any;

        const minhas = await GastoService.addHoras(membroId, { horas: 2, produto_artesanal_id: doGrupo.id }, grupoId) as any;
        expect(minhas.grupo_id).toBe(grupoId);
        expect(minhas.produto_artesanal_id).toBe(doGrupo.id);
        // Partição: produto do grupo não recebe horas fora da lente; pessoal não entra na lente.
        await expect(GastoService.addHoras(criadorId, { horas: 1, produto_artesanal_id: doGrupo.id }, null)).rejects.toThrow(/Produto artesanal/);
        await expect(GastoService.addHoras(criadorId, { horas: 1, produto_artesanal_id: pessoal.id }, grupoId)).rejects.toThrow(/Produto artesanal/);
        // Fora da lente, o pessoal continua aceito só para quem o criou.
        await GastoService.addHoras(criadorId, { horas: 1, produto_artesanal_id: pessoal.id }, null);
        await expect(GastoService.addHoras(membroId, { horas: 1, produto_artesanal_id: pessoal.id }, null)).rejects.toThrow(/Produto artesanal/);

        const resumo: any = await GastoService.resumo(membroId, { from: null, to: null }, grupoId);
        const linha = resumo.por_especie.find((e: any) => e.produto_artesanal_id === doGrupo.id);
        expect(linha).toBeDefined();
        expect(linha.horas).toBe(2);
        expect(linha.registros_horas.map((r: any) => r.id)).toEqual([minhas.id]);
    });

    it('linha de produto artesanal traz descrição e fotos editáveis', async () => {
        const pa = await ProdutoArtesanalService.create(criadorId, { nome: 'Geleia descrita' }) as any;
        await ProdutoArtesanalDescricaoService.update(pa.id, criadorId, 'geleia de goiaba, sem açúcar');
        const resumo: any = await GastoService.resumo(criadorId, { from: null, to: null }, null);
        const linha = resumo.por_especie.find((e: any) => e.produto_artesanal_id === pa.id);
        expect(linha).toBeDefined();
        expect(linha.descricao).toBe('geleia de goiaba, sem açúcar');
        expect(linha.fotos_editaveis).toEqual([]);
    });
});
