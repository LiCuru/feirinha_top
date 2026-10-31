import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { PlantaService } from '../../src/services/planta/plantaService';
import { AtividadeService } from '../../src/services/atividade/atividadeService';
import { ProdutoArtesanalService } from '../../src/services/produtoArtesanal/produtoArtesanalService';
import { PlantaParaProdutoService } from '../../src/services/producao/plantaParaProdutoService';

process.env.IDENTIDADE_EXIGIR = 'false';

// Plantas → produtos (2026-10-26): a planta vira produto com o MESMO id, com
// nome, descrição, fotos e produções; a produção guarda a espécie; a planta
// fica excluída; rodar de novo não duplica. Só migra os ids pedidos aqui —
// outras suítes criam plantas ao mesmo tempo.

let dona: { id: string };
let grupoId: string; let especieId: string;
let plantaGrupo: any; let plantaPessoal: any;
let producaoGrupo: any; let producaoPessoal: any;
let imagemId: string;

beforeAll(async () => {
    dona = await createUserWithPassword({ email: `p2p-${randomUUID()}@example.com`, senha: 'Senha123!' });
    grupoId = (await GrupoService.create(dona.id, { nome: 'Horta da Dona' })).id;
    especieId = (await prisma.especie.create({ data: { nome_cientifico: `Solanum p2p ${randomUUID().slice(0, 8)}`, created_by: dona.id } })).id;
    plantaGrupo = await PlantaService.create(dona.id, { especie_id: especieId, grupo_id: grupoId, nome: 'Tomate da horta', descricao: 'cereja' } as any);
    plantaPessoal = await PlantaService.create(dona.id, { especie_id: especieId, nome: 'Batata-doce', descricao: null } as any);
    imagemId = (await prisma.imagem.create({ data: { imagem_url: `https://cdn.example.com/${randomUUID()}.jpg`, uploaded_by: dona.id }, select: { id: true } })).id;
    await prisma.plantaImagem.create({ data: { planta_ou_semente_id: plantaGrupo.id, imagem_id: imagemId, principal: true, created_by: dona.id } });
    producaoGrupo = await AtividadeService.create(dona.id, { tipo: 'producao', planta_ou_semente_id: plantaGrupo.id, data: '2026-09-07' }, grupoId);
    producaoPessoal = await AtividadeService.create(dona.id, { tipo: 'producao', planta_ou_semente_id: plantaPessoal.id, data: '2026-09-08' });
});

afterAll(async () => {
    await prisma.grupo.deleteMany({ where: { created_by: dona.id } });
    await prisma.especie.deleteMany({ where: { id: especieId } });
    await prisma.usuario.deleteMany({ where: { id: dona.id } });
});

describe('PlantaParaProdutoService', () => {
    it('a planta vira produto com o mesmo id, nome, descrição, foto, grupo e autoria; as produções passam a pendurar nele com a espécie; a planta fica excluída', async () => {
        const r = await PlantaParaProdutoService.migrarTodas({ ids: [plantaGrupo.id, plantaPessoal.id] });
        expect(r.migradas.sort()).toEqual([plantaGrupo.id, plantaPessoal.id].sort());
        expect(r.ja_migradas).toBe(0);

        const produto = await prisma.produtoArtesanal.findUnique({
            where: { id: plantaGrupo.id },
            include: { produto_nomes: true, produto_descricoes: true, produto_imagens: true, atividades: { select: { id: true, especie_id: true, planta_ou_semente_id: true } } },
        });
        expect(produto).toMatchObject({ grupo_id: grupoId, created_by: dona.id, deleted_at: null });
        expect(produto!.produto_nomes.map((n) => n.nome)).toEqual(['Tomate da horta']);
        expect(produto!.produto_descricoes.map((d) => d.descricao)).toEqual(['cereja']);
        expect(produto!.produto_imagens.map((i) => i.imagem_id)).toEqual([imagemId]);
        expect(produto!.atividades).toEqual([{ id: producaoGrupo.id, especie_id: especieId, planta_ou_semente_id: null }]);

        const planta = await prisma.plantaOuSemente.findUnique({ where: { id: plantaGrupo.id }, select: { deleted_at: true, deleted_by: true } });
        expect(planta!.deleted_at).not.toBeNull();
        expect(planta!.deleted_by).toBe(dona.id);

        // Aparece onde o produto aparece: Produção do grupo e seletor do anúncio.
        const cards = await ProdutoArtesanalService.listForGrupo(grupoId);
        expect(cards.map((c: any) => c.nome)).toContain('Tomate da horta');
        const producoes = await AtividadeService.listMine(dona.id, grupoId);
        const minha: any = producoes.find((a: any) => a.id === producaoGrupo.id);
        expect(minha.produto_artesanal?.id).toBe(plantaGrupo.id);
        expect(minha.planta_ou_semente_id ?? minha.planta ?? null).toBeFalsy();

        // Pessoal idem, na lente pessoal.
        const pessoais = await ProdutoArtesanalService.listMine(dona.id);
        expect(pessoais.map((c: any) => c.nome)).toContain('Batata-doce');
        expect((await AtividadeService.listMine(dona.id)).some((a: any) => a.id === producaoPessoal.id)).toBe(true);
    });

    it('rodar de novo não duplica nada', async () => {
        const r = await PlantaParaProdutoService.migrarTodas({ ids: [plantaGrupo.id, plantaPessoal.id] });
        expect(r.migradas).toEqual([]);
        expect(r.ja_migradas).toBe(2);
        expect(await prisma.produtoArtesanalNome.count({ where: { produto_artesanal_id: plantaGrupo.id } })).toBe(1);
        expect(await PlantaParaProdutoService.migrarPlanta(randomUUID())).toBe('nao_existe');
    });
});
