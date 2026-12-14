import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoMemberService } from '../../src/services/grupo/grupoMemberService';
import { GrupoPessoaService } from '../../src/services/grupo/grupoPessoaService';
import { GastoService, caminhoComprovanteGasto } from '../../src/services/gasto/gastoService';
import { ImageService } from '../../src/services/content/imageService';

// ── About this suite ─────────────────────────────────────────────────────────
// 2026-12-12: o comprovante de um GASTO mora no cofre (bucket privado). Ele
// não tem endereço público: o resumo devolve o caminho de um proxy
// autenticado, e o proxy só serve o arquivo a quem tem acesso às finanças
// daquele livro. Aqui: quem abre e quem não abre, a foto certa para cada lado
// do lançamento, e que a chave do arquivo nunca aparece numa resposta.
// O armazenamento não é tocado: `resolveArquivoPrivado` é espionado.

const EMAIL = (l: string) => `test-cofre-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
const CHAVE = (l: string) => `comprovantes/cofre-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;
const PUBLICA = (l: string) => `https://test-bucket.nyc3.digitaloceanspaces.com/imagens/${l}-${Date.now()}-${Math.random().toString(36).slice(2)}.jpg`;

let gestoraId: string, financeiroId: string, producaoId: string, vendedoraId: string, compradoraId: string, soloId: string;
let grupoId: string;
let gastoGrupoId: string, gastoProprioId: string, gastoPessoalId: string;
let imgGrupoId: string, imgProprioId: string, imgPessoalId: string;
const ids = () => [gestoraId, financeiroId, producaoId, vendedoraId, compradoraId, soloId];
const envAntes = process.env.GRUPO_PLATAFORMA_ID;
let espia: any;

const usuario = async (l: string) => (await prisma.usuario.create({ data: { email: EMAIL(l), email_validado: true } })).id;
const arquivoDoCofre = async (dono: string, l: string) => (await prisma.imagem.create({ data: { imagem_url: CHAVE(l), uploaded_by: dono, mime_type: 'image/jpeg' }, select: { id: true } })).id;
const fotoComum = async (dono: string, l: string) => (await prisma.imagem.create({ data: { imagem_url: PUBLICA(l), uploaded_by: dono, mime_type: 'image/jpeg' }, select: { id: true } })).id;
async function darAcesso(alvo: string, funcionalidade: string, acesso: string) {
    const [f, a] = await Promise.all([
        prisma.funcionalidade.findFirst({ where: { funcionalidade }, select: { id: true } }),
        prisma.acesso.findFirst({ where: { acesso }, select: { id: true } }),
    ]);
    const r = await GrupoMemberService.grantAccess({ granterId: gestoraId, grupoId, targetUserId: alvo, funcionalidadeId: f!.id, acessoId: a!.id }) as any;
    if (r.pending) await GrupoMemberService.acceptInvite(alvo, grupoId);
}

beforeAll(async () => {
    espia = jest.spyOn(ImageService, 'resolveArquivoPrivado').mockImplementation(async (id: string) => ({ buffer: Buffer.from(`bytes-de-${id}`), contentType: 'image/jpeg', isPdf: false }));
    gestoraId = await usuario('gestora'); financeiroId = await usuario('financeiro'); producaoId = await usuario('producao');
    vendedoraId = await usuario('vendedora'); compradoraId = await usuario('compradora'); soloId = await usuario('solo');
    const img = await prisma.imagem.create({ data: { imagem_url: `doc-${gestoraId}`, uploaded_by: gestoraId }, select: { id: true } });
    await prisma.usuarioIdentidade.create({ data: { usuario_id: gestoraId, imagem_id: img.id, status: 'aprovada' } });
    grupoId = (await GrupoService.create(gestoraId, { nome: 'Feirinha do cofre' })).id;
    process.env.GRUPO_PLATAFORMA_ID = grupoId;                       // é o grupo da prestação de contas
    await prisma.usuarioVendedorAutorizacao.create({ data: { usuario_id: vendedoraId, status: 'aprovada' } }); // consulta, não é do grupo
    await darAcesso(financeiroId, 'financeiro', 'visualizar');
    await darAcesso(producaoId, 'producao', 'visualizar');
    await GrupoPessoaService.garantirParaMembros(grupoId);
    const pessoaProducao = (await GrupoPessoaService.pessoaIdsDoUsuario(grupoId, producaoId))[0]!;

    // Gasto do grupo, com comprovante no cofre, anexado pela gestora.
    imgGrupoId = await arquivoDoCofre(gestoraId, 'grupo');
    gastoGrupoId = (await GastoService.addAtividade(gestoraId, { tipo: 'gasto', nome: 'servidor', valor: 150, data_atividade: null, imagem_ids: [imgGrupoId] }, grupoId) as any).id;
    // Gasto "próprio": feito pela integrante de produção, em nome dela.
    const avulsa = await prisma.atividadeFinanceira.findUniqueOrThrow({ where: { id: gastoGrupoId }, select: { atividade_avulsa_id: true } });
    imgProprioId = await arquivoDoCofre(producaoId, 'proprio');
    gastoProprioId = (await prisma.atividadeFinanceira.create({
        data: { tipo: 'gasto', nome: 'adubo da integrante', valor: 40, grupo_id: grupoId, created_by: producaoId, responsavel_pessoa_id: pessoaProducao, atividade_avulsa_id: avulsa.atividade_avulsa_id },
        select: { id: true },
    })).id;
    await prisma.atividadeFinanceiraImagem.create({ data: { atividade_financeira_id: gastoProprioId, imagem_id: imgProprioId, principal: true, created_by: producaoId } });
    // Gasto do livro pessoal de uma pessoa sem grupo.
    imgPessoalId = await arquivoDoCofre(soloId, 'pessoal');
    gastoPessoalId = (await GastoService.addAtividade(soloId, { tipo: 'gasto', nome: 'embalagem', valor: 12, data_atividade: null, imagem_ids: [imgPessoalId] }) as any).id;
});

afterAll(async () => {
    espia?.mockRestore();
    if (envAntes === undefined) delete process.env.GRUPO_PLATAFORMA_ID; else process.env.GRUPO_PLATAFORMA_ID = envAntes;
    await prisma.cardHistorico.deleteMany({ where: { OR: [{ usuario_id: { in: ids() } }, { grupo_id: grupoId }] } }).catch(() => {});
    await prisma.atividadeFinanceiraImagem.deleteMany({ where: { created_by: { in: ids() } } }).catch(() => {});
    await prisma.atividadeFinanceira.deleteMany({ where: { created_by: { in: ids() } } }).catch(() => {});
    await prisma.atividadeAvulsa.deleteMany({ where: { created_by: { in: ids() } } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
    await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: { in: ids() } } }).catch(() => {});
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids() } } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids() } } }).catch(() => {});
});

const abre = (quem: string, imagem: string) => GastoService.comprovanteArquivo(quem, imagem);

describe('quem abre o comprovante de um gasto do GRUPO', () => {
    it('a gestora e quem tem financeiro / visualizar abrem', async () => {
        await expect(abre(gestoraId, imgGrupoId)).resolves.toMatchObject({ contentType: 'image/jpeg' });
        await expect(abre(financeiroId, imgGrupoId)).resolves.toMatchObject({ contentType: 'image/jpeg' });
    });
    it('integrante sem acesso a finanças NÃO abre o comprovante do grupo', async () => {
        await expect(abre(producaoId, imgGrupoId)).rejects.toThrow(/não encontrad/i);
    });
    it('quem só consulta a prestação de contas (vendedora de fora) NÃO abre', async () => {
        await expect(abre(vendedoraId, imgGrupoId)).rejects.toThrow(/não encontrad/i);
        await expect(abre(vendedoraId, imgProprioId)).rejects.toThrow(/não encontrad/i);
    });
    it('quem só compra e quem é de outro livro NÃO abrem', async () => {
        await expect(abre(compradoraId, imgGrupoId)).rejects.toThrow(/não encontrad/i);
        await expect(abre(soloId, imgGrupoId)).rejects.toThrow(/não encontrad/i);
    });
    it('o gasto que a integrante fez em nome dela: ela abre, a gestora abre, o resto não', async () => {
        await expect(abre(producaoId, imgProprioId)).resolves.toBeDefined();
        await expect(abre(gestoraId, imgProprioId)).resolves.toBeDefined();
        await expect(abre(compradoraId, imgProprioId)).rejects.toThrow(/não encontrad/i);
    });
    it('a recusa é igual à de um arquivo que não existe', async () => {
        const inexistente = '11111111-1111-4111-8111-111111111111';
        const a = await abre(compradoraId, imgGrupoId).catch((e) => e.message);
        const b = await abre(compradoraId, inexistente).catch((e) => e.message);
        expect(a).toBe(b);
    });
});

describe('quem abre o comprovante de um gasto do livro PESSOAL', () => {
    it('só a dona', async () => {
        await expect(abre(soloId, imgPessoalId)).resolves.toBeDefined();
        for (const outro of [gestoraId, financeiroId, vendedoraId, compradoraId]) await expect(abre(outro, imgPessoalId)).rejects.toThrow(/não encontrad/i);
    });
});

describe('arquivo enviado e ainda solto (a prévia do formulário)', () => {
    it('quem enviou abre; ninguém mais', async () => {
        const solto = await arquivoDoCofre(soloId, 'solto');
        await expect(abre(soloId, solto)).resolves.toBeDefined();
        await expect(abre(gestoraId, solto)).rejects.toThrow(/não encontrad/i);
    });
    it('a rota não vira atalho para foto comum nem para outro documento privado', async () => {
        const comum = await fotoComum(soloId, 'comum');
        await expect(abre(soloId, comum)).rejects.toThrow(/não encontrad/i);
        const doc = await arquivoDoCofre(soloId, 'identidade');
        await prisma.usuarioIdentidade.create({ data: { usuario_id: soloId, imagem_id: doc, status: 'pendente' } });
        await expect(abre(soloId, doc)).rejects.toThrow(/não encontrad/i);
    });
});

describe('comprovante retirado ou gasto apagado', () => {
    it('deixa de abrir até para a gestora', async () => {
        const img = await arquivoDoCofre(gestoraId, 'retirado');
        const link = await GastoService.addImagemAtividade(gestoraId, gastoGrupoId, img) as any;
        await expect(abre(gestoraId, img)).resolves.toBeDefined();
        await GastoService.removeImagemAtividade(gestoraId, gastoGrupoId, link.id);
        await expect(abre(gestoraId, img)).rejects.toThrow(/não encontrad/i);
    });
});

describe('toda foto de lançamento mora no cofre', () => {
    it('gasto recusa foto comum (endereço público), ao criar e ao anexar', async () => {
        const comum = await fotoComum(gestoraId, 'gasto-comum');
        await expect(GastoService.addAtividade(gestoraId, { tipo: 'gasto', nome: 'com foto comum', valor: 5, data_atividade: null, imagem_ids: [comum] }, grupoId)).rejects.toThrow(/arquivo privado/);
        await expect(GastoService.addImagemAtividade(gestoraId, gastoGrupoId, comum)).rejects.toThrow(/arquivo privado/);
    });
    it('ganho segue a mesma regra: aceita arquivo do cofre, recusa foto comum, e só abre para quem tem acesso', async () => {
        const comum = await fotoComum(gestoraId, 'ganho-comum');
        await expect(GastoService.addAtividade(gestoraId, { tipo: 'ganho', nome: 'venda com foto comum', valor: 5, data_atividade: null, imagem_ids: [comum] }, grupoId)).rejects.toThrow(/arquivo privado/);
        const cofre = await arquivoDoCofre(gestoraId, 'ganho-cofre');
        const ganho = await GastoService.addAtividade(gestoraId, { tipo: 'ganho', nome: 'venda direta', valor: 5, data_atividade: null, imagem_ids: [cofre] }, grupoId) as any;
        await expect(abre(gestoraId, cofre)).resolves.toBeDefined();
        await expect(abre(financeiroId, cofre)).resolves.toBeDefined();
        for (const fora of [producaoId, vendedoraId, compradoraId]) await expect(abre(fora, cofre)).rejects.toThrow(/não encontrad/i);
        const r = await GastoService.resumo(gestoraId, {}, grupoId) as any;
        expect(r.atividades.find((a: any) => a.id === ganho.id).imagens[0]).toMatchObject({ url: caminhoComprovanteGasto(cofre), privado: true });
    });
    it('trocar um lançamento com foto entre gasto e ganho não muda quem abre o arquivo', async () => {
        const img = await arquivoDoCofre(gestoraId, 'troca');
        const g = await GastoService.addAtividade(gestoraId, { tipo: 'gasto', nome: 'lançado do lado errado', valor: 9, data_atividade: null, imagem_ids: [img] }, grupoId) as any;
        await GastoService.updateAtividade(gestoraId, g.id, { tipo: 'ganho' });
        await expect(abre(gestoraId, img)).resolves.toBeDefined();
        await expect(abre(vendedoraId, img)).rejects.toThrow(/não encontrad/i);
        const c = await GastoService.resumo(vendedoraId, {}, grupoId, null, { consulta: true }) as any;
        expect(c.atividades.find((a: any) => a.id === g.id).imagens).toEqual([]);
    });
    it('ninguém anexa o arquivo que outra pessoa enviou', async () => {
        const alheio = await arquivoDoCofre(soloId, 'alheio');
        await expect(GastoService.addImagemAtividade(gestoraId, gastoGrupoId, alheio)).rejects.toThrow();
    });
});

describe('o que o servidor responde', () => {
    it('o resumo da gestora traz o caminho do proxy, nunca a chave do arquivo', async () => {
        const r = await GastoService.resumo(gestoraId, {}, grupoId) as any;
        const g = r.atividades.find((a: any) => a.id === gastoGrupoId);
        expect(g.imagens).toHaveLength(1);
        expect(g.imagens[0]).toMatchObject({ url: caminhoComprovanteGasto(imgGrupoId), privado: true, is_pdf: false });
        expect(JSON.stringify(r)).not.toContain('comprovantes/cofre-');
    });
    it('quem consulta não recebe nem o caminho do proxy', async () => {
        const c = await GastoService.resumo(vendedoraId, {}, grupoId, null, { consulta: true }) as any;
        expect(JSON.stringify(c)).not.toContain('/auth/gastos/comprovantes/');
        expect(JSON.stringify(c)).not.toContain('comprovantes/cofre-');
        expect(c.atividades.find((a: any) => a.id === gastoGrupoId).imagens).toEqual([]);
    });
    it('o arquivo preso a um gasto conta como prova: quem enviou não o apaga pela rota de imagens', async () => {
        expect(await ImageService.emUsoComoProva(imgGrupoId)).toBe(true);
    });
});
