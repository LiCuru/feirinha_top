import { describe, it, expect, beforeEach, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { PlantaService } from '../../src/services/planta/plantaService';
import { PlantaNomeService } from '../../src/services/planta/plantaNomeService';
import type { Visibility } from '../../src/services/social/socialGraphService';

// ── Test fixtures ─────────────────────────────────────────────────────────────
// All test users use @example.com so the global clearDatabase scope can reap
// anything this suite misses. Plantas/especies/variedades/grupos are not in that
// scope, so this suite cleans them explicitly in afterEach.

let userIds: string[] = [];
let grupoIds: string[] = [];
let especieIds: Set<string> = new Set();

async function makeUser(label: string): Promise<string> {
  const u = await prisma.usuario.create({
    data: {
      email: `test-planta-${label}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`,
      email_validado: true,
    },
  });
  userIds.push(u.id);
  return u.id;
}

async function makeImagem(ownerId: string, opts: { deleted?: boolean } = {}) {
  return prisma.imagem.create({
    data: {
      imagem_url: `https://example.com/${Math.random().toString(36).slice(2)}.jpg`,
      uploaded_by: ownerId,
      deleted: opts.deleted ?? false,
    },
  });
}

async function makeEspecie(nomeCientifico?: string): Promise<string> {
  const e = await prisma.especie.create({
    data: nomeCientifico ? { nome_cientifico: nomeCientifico } : {},
  });
  especieIds.add(e.id);
  return e.id;
}

async function makeVariedade(
  especieId: string,
  creatorId: string,
  opts: { nome?: string; banned?: boolean } = {},
): Promise<string> {
  const v = await prisma.variedade.create({
    data: {
      especie_id: especieId,
      nome: opts.nome ?? 'Variedade Teste',
      is_crioula: false,
      banned: opts.banned ?? false,
      created_by: creatorId,
    },
  });
  return v.id;
}

async function makeGrupo(creatorId: string): Promise<string> {
  const g = await prisma.grupo.create({ data: { created_by: creatorId } });
  grupoIds.push(g.id);
  return g.id;
}

// Wrapper that records the resolved especie so afterEach can delete it.
async function createPlanta(creatorId: string, input: Parameters<typeof PlantaService.create>[1]) {
  const planta = await PlantaService.create(creatorId, input);
  especieIds.add(planta.especie_id);
  return planta;
}

describe('PlantaService', () => {
  let owner: string;

  beforeEach(async () => {
    userIds = [];
    grupoIds = [];
    especieIds = new Set();
    owner = await makeUser('owner');
  });

  afterEach(async () => {
    // FK-safe order: plantas (cascade nome/descricao/imagem) → variedades →
    // especies → grupos → images → users.
    await prisma.plantaOuSemente.deleteMany({ where: { created_by: { in: userIds } } }).catch(() => {});
    await prisma.variedade.deleteMany({ where: { created_by: { in: userIds } } }).catch(() => {});
    if (especieIds.size) {
      await prisma.especie.deleteMany({ where: { id: { in: [...especieIds] } } }).catch(() => {});
    }
    if (grupoIds.length) {
      await prisma.grupo.deleteMany({ where: { id: { in: grupoIds } } }).catch(() => {});
    }
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: userIds } } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: userIds } } }).catch(() => {});
  });

  // ── Basic creation ──────────────────────────────────────────────────────────
  describe('basic creation', () => {
    it('creates a planta with just a name and an initial planta_nome row', async () => {
      const planta = await createPlanta(owner, { nome: 'Meu Tomateiro' });

      expect(planta.nome).toBe('Meu Tomateiro');
      expect(planta.created_by).toBe(owner);
      expect(planta.is_owner).toBe(true);
      expect(planta.descricao).toBeNull();

      const row = await prisma.plantaOuSemente.findUnique({ where: { id: planta.id } });
      expect(row).not.toBeNull();
      expect(row!.created_by).toBe(owner);

      const nomes = await prisma.plantaNome.findMany({ where: { planta_ou_semente_id: planta.id } });
      expect(nomes).toHaveLength(1);
      expect(nomes[0].nome).toBe('Meu Tomateiro');
      expect(nomes[0].created_by).toBe(owner);
    });

    it('always creates the planta as private (LGPD opt-in sharing)', async () => {
      const planta = await createPlanta(owner, { nome: 'Privada por padrão' });
      expect(planta.visibility).toBe('private');
      expect(planta.public).toBe(false);
    });

    it('trims whitespace around the name', async () => {
      const planta = await createPlanta(owner, { nome: '   Manjericão   ' });
      expect(planta.nome).toBe('Manjericão');
    });

    it('stores a description and creates a planta_descricao row', async () => {
      const planta = await createPlanta(owner, { nome: 'Alface', descricao: '  Crespa roxa  ' });
      expect(planta.descricao).toBe('Crespa roxa');

      const descs = await prisma.plantaDescricao.findMany({ where: { planta_ou_semente_id: planta.id } });
      expect(descs).toHaveLength(1);
      expect(descs[0].descricao).toBe('Crespa roxa');
    });

    it('treats a whitespace-only description as no description', async () => {
      const planta = await createPlanta(owner, { nome: 'Cebolinha', descricao: '    ' });
      expect(planta.descricao).toBeNull();
      const descs = await prisma.plantaDescricao.findMany({ where: { planta_ou_semente_id: planta.id } });
      expect(descs).toHaveLength(0);
    });

    it('links the planta to a grupo when grupo_id is provided', async () => {
      const grupoId = await makeGrupo(owner);
      const planta = await createPlanta(owner, { nome: 'Planta do Grupo', grupo_id: grupoId });
      expect(planta.grupo_id).toBe(grupoId);
    });
  });

  // ── Name / description validation ───────────────────────────────────────────
  describe('name and description validation', () => {
    it('rejects a name shorter than 2 characters', async () => {
      await expect(createPlanta(owner, { nome: 'a' })).rejects.toThrow('ao menos 2 caracteres');
    });

    it('rejects a whitespace-only name', async () => {
      await expect(createPlanta(owner, { nome: '   ' })).rejects.toThrow('ao menos 2 caracteres');
    });

    it('rejects a name longer than 255 characters', async () => {
      await expect(createPlanta(owner, { nome: 'a'.repeat(256) })).rejects.toThrow('muito longo');
    });

    it('rejects a description longer than 5000 characters', async () => {
      await expect(
        createPlanta(owner, { nome: 'Planta', descricao: 'x'.repeat(5001) }),
      ).rejects.toThrow('Descrição muito longa');
    });
  });

  // ── PlantaNomeService — contributes the new name to especie_nome_popular ──
  describe('PlantaNomeService.update', () => {
    it('contributes the new planta name to the species popular-name catalog', async () => {
      const planta = await createPlanta(owner, { nome: 'Tomate' });
      await PlantaNomeService.update(planta.id, owner, 'Tomatinho cereja');

      const rows = await prisma.especieNomePopular.findMany({
        where: { especie_id: planta.especie_id, nome_popular: 'Tomatinho cereja' },
      });
      expect(rows).toHaveLength(1);
      expect(rows[0].created_by).toBe(owner);
    });

    it('is idempotent — same name twice for the same species yields one popular-name row', async () => {
      const planta = await createPlanta(owner, { nome: 'Manjericão' });
      await PlantaNomeService.update(planta.id, owner, 'Manjericão roxo');
      await PlantaNomeService.update(planta.id, owner, 'Manjericão roxo');

      const rows = await prisma.especieNomePopular.findMany({
        where: { especie_id: planta.especie_id, nome_popular: { equals: 'Manjericão roxo', mode: 'insensitive' } },
      });
      expect(rows).toHaveLength(1);
    });

    it('case-insensitive de-dup — "Tomate" and "tomate" collapse to one row', async () => {
      const planta = await createPlanta(owner, { nome: 'Sem nome' });
      await PlantaNomeService.update(planta.id, owner, 'Tomate');
      await PlantaNomeService.update(planta.id, owner, 'tomate');

      const rows = await prisma.especieNomePopular.findMany({
        where: { especie_id: planta.especie_id, nome_popular: { equals: 'tomate', mode: 'insensitive' } },
      });
      expect(rows).toHaveLength(1);
    });

    it('still rejects names that fail the basic validation, without touching especie_nome_popular', async () => {
      const planta = await createPlanta(owner, { nome: 'Planta válida' });
      await expect(
        PlantaNomeService.update(planta.id, owner, 'a'),
      ).rejects.toThrow('ao menos 2 caracteres');

      const rows = await prisma.especieNomePopular.findMany({
        where: { especie_id: planta.especie_id, nome_popular: 'a' },
      });
      expect(rows).toHaveLength(0);
    });
  });

  // ── Espécie resolution ──────────────────────────────────────────────────────
  describe('espécie resolution', () => {
    it('creates an anonymous espécie when no species info is given', async () => {
      const planta = await createPlanta(owner, { nome: 'Sem espécie' });
      expect(planta.especie_id).toBeTruthy();
      expect(planta.especie.nome_cientifico).toBeNull();
    });

    it('creates a named espécie from especie_nome_cientifico', async () => {
      const nome = `Solanum lycopersicum ${Date.now()}`;
      const planta = await createPlanta(owner, { nome: 'Tomate', especie_nome_cientifico: nome });
      especieIds.add(planta.especie_id);
      expect(planta.especie.nome_cientifico).toBe(nome);
    });

    it('reuses an existing espécie matching the scientific name case-insensitively', async () => {
      const nome = `Ocimum basilicum ${Date.now()}`;
      const first = await createPlanta(owner, { nome: 'Manjericão 1', especie_nome_cientifico: nome });
      const second = await createPlanta(owner, {
        nome: 'Manjericão 2',
        especie_nome_cientifico: nome.toUpperCase(),
      });

      expect(second.especie_id).toBe(first.especie_id);
      const count = await prisma.especie.count({
        where: { nome_cientifico: { equals: nome, mode: 'insensitive' } },
      });
      expect(count).toBe(1);
    });

    it('uses an existing espécie when especie_id is provided', async () => {
      const especieId = await makeEspecie(`Mentha spicata ${Date.now()}`);
      const planta = await createPlanta(owner, { nome: 'Hortelã', especie_id: especieId });
      expect(planta.especie_id).toBe(especieId);
    });

    it('rejects a non-existent especie_id', async () => {
      await expect(
        createPlanta(owner, { nome: 'Fantasma', especie_id: '00000000-0000-0000-0000-000000000000' }),
      ).rejects.toThrow('Espécie não encontrado');
    });

    it('rejects a scientific name longer than 255 characters', async () => {
      await expect(
        createPlanta(owner, { nome: 'Planta', especie_nome_cientifico: 'x'.repeat(256) }),
      ).rejects.toThrow('Nome científico muito longo');
    });
  });

  // ── Variedade validation ────────────────────────────────────────────────────
  describe('variedade validation', () => {
    it('links a variedade that belongs to the resolved espécie', async () => {
      const especieId = await makeEspecie(`Capsicum annuum ${Date.now()}`);
      const variedadeId = await makeVariedade(especieId, owner, { nome: 'Dedo-de-moça' });

      const planta = await createPlanta(owner, {
        nome: 'Pimenta',
        especie_id: especieId,
        variedade_id: variedadeId,
      });

      const row = await prisma.plantaOuSemente.findUnique({ where: { id: planta.id } });
      expect(row!.variedade_id).toBe(variedadeId);
    });

    it('rejects a variedade that belongs to a different espécie', async () => {
      const especieA = await makeEspecie(`Especie A ${Date.now()}`);
      const especieB = await makeEspecie(`Especie B ${Date.now()}`);
      const variedadeOfB = await makeVariedade(especieB, owner);

      await expect(
        createPlanta(owner, { nome: 'Planta', especie_id: especieA, variedade_id: variedadeOfB }),
      ).rejects.toThrow('não pertence à espécie');
    });

    it('rejects a non-existent variedade_id', async () => {
      const especieId = await makeEspecie(`Especie ${Date.now()}`);
      await expect(
        createPlanta(owner, {
          nome: 'Planta',
          especie_id: especieId,
          variedade_id: '00000000-0000-0000-0000-000000000000',
        }),
      ).rejects.toThrow('Variedade não encontrado');
    });

    it('rejects a banned variedade', async () => {
      const especieId = await makeEspecie(`Especie ${Date.now()}`);
      const bannedVariedade = await makeVariedade(especieId, owner, { banned: true });
      await expect(
        createPlanta(owner, { nome: 'Planta', especie_id: especieId, variedade_id: bannedVariedade }),
      ).rejects.toThrow('Variedade não encontrado');
    });
  });

  // ── Image attachment ────────────────────────────────────────────────────────
  describe('image attachment', () => {
    it('attaches a single image via imagem_id', async () => {
      const img = await makeImagem(owner);
      const planta = await createPlanta(owner, { nome: 'Com Foto', imagem_id: img.id });

      const imgs = await prisma.plantaImagem.findMany({ where: { planta_ou_semente_id: planta.id } });
      expect(imgs).toHaveLength(1);
      expect(imgs[0].imagem_id).toBe(img.id);
      expect(imgs[0].principal).toBe(true);
    });

    it('attaches multiple images and marks the first as principal', async () => {
      const img1 = await makeImagem(owner);
      const img2 = await makeImagem(owner);
      const img3 = await makeImagem(owner);

      const planta = await createPlanta(owner, {
        nome: 'Galeria',
        imagem_ids: [img1.id, img2.id, img3.id],
      });

      const imgs = await prisma.plantaImagem.findMany({ where: { planta_ou_semente_id: planta.id } });
      expect(imgs).toHaveLength(3);
      const principal = imgs.filter((i) => i.principal);
      expect(principal).toHaveLength(1);
      expect(principal[0].imagem_id).toBe(img1.id);
    });

    it('prefers imagem_ids over imagem_id when both are provided', async () => {
      const single = await makeImagem(owner);
      const multi1 = await makeImagem(owner);
      const multi2 = await makeImagem(owner);

      const planta = await createPlanta(owner, {
        nome: 'Conflito',
        imagem_id: single.id,
        imagem_ids: [multi1.id, multi2.id],
      });

      const imgs = await prisma.plantaImagem.findMany({ where: { planta_ou_semente_id: planta.id } });
      expect(imgs.map((i) => i.imagem_id).sort()).toEqual([multi1.id, multi2.id].sort());
    });

    it('rejects an image uploaded by another user', async () => {
      const stranger = await makeUser('stranger');
      const strangerImg = await makeImagem(stranger);
      await expect(
        createPlanta(owner, { nome: 'Foto Alheia', imagem_id: strangerImg.id }),
      ).rejects.toThrow('imagens que você mesmo enviou');
    });

    it('rejects a non-existent image', async () => {
      await expect(
        createPlanta(owner, { nome: 'Planta', imagem_id: '00000000-0000-0000-0000-000000000000' }),
      ).rejects.toThrow('Imagem não encontrado');
    });

    it('rejects a soft-deleted image', async () => {
      const deletedImg = await makeImagem(owner, { deleted: true });
      await expect(
        createPlanta(owner, { nome: 'Planta', imagem_id: deletedImg.id }),
      ).rejects.toThrow('Imagem não encontrado');
    });

    it('does not persist the planta when an image is invalid', async () => {
      const before = await prisma.plantaOuSemente.count({ where: { created_by: owner } });
      await expect(
        createPlanta(owner, { nome: 'Planta', imagem_id: '00000000-0000-0000-0000-000000000000' }),
      ).rejects.toThrow();
      const after = await prisma.plantaOuSemente.count({ where: { created_by: owner } });
      expect(after).toBe(before);
    });
  });

  // ── READ ────────────────────────────────────────────────────────────────────
  describe('listMine', () => {
    it('returns an empty array for a user with no plantas', async () => {
      expect(await PlantaService.listMine(owner)).toEqual([]);
    });

    it('returns the user\'s plantas, most-recent first', async () => {
      const first = await createPlanta(owner, { nome: 'Primeira' });
      await new Promise((r) => setTimeout(r, 5));
      const second = await createPlanta(owner, { nome: 'Segunda' });

      const list = await PlantaService.listMine(owner);
      expect(list.map((p) => p.id)).toEqual([second.id, first.id]);
    });

    it('does not return plantas owned by other users', async () => {
      const stranger = await makeUser('listmine-stranger');
      await createPlanta(stranger, { nome: 'Alheia' });
      const mine = await createPlanta(owner, { nome: 'Minha' });

      const list = await PlantaService.listMine(owner);
      expect(list.map((p) => p.id)).toEqual([mine.id]);
    });
  });

  describe('listPublic', () => {
    it('returns super_public plantas from other users', async () => {
      const other = await makeUser('listpublic-other');
      const planta = await createPlanta(other, { nome: 'Pública' });
      await PlantaService.setVisibility(planta.id, other, 'super_public');

      const list = await PlantaService.listPublic(owner);
      expect(list.map((p) => p.id)).toContain(planta.id);
    });

    it('excludes private plantas', async () => {
      const other = await makeUser('listpublic-priv');
      const planta = await createPlanta(other, { nome: 'Privada' });

      const list = await PlantaService.listPublic(owner);
      expect(list.map((p) => p.id)).not.toContain(planta.id);
    });

    it('excludes the viewer\'s own plantas', async () => {
      const mine = await createPlanta(owner, { nome: 'Minha Pública' });
      await PlantaService.setVisibility(mine.id, owner, 'super_public');

      const list = await PlantaService.listPublic(owner);
      expect(list.map((p) => p.id)).not.toContain(mine.id);
    });
  });

  describe('getById', () => {
    it('returns the planta for its owner with is_owner true', async () => {
      const planta = await createPlanta(owner, { nome: 'Detalhe' });
      const fetched = await PlantaService.getById(planta.id, owner);
      expect(fetched.id).toBe(planta.id);
      expect(fetched.nome).toBe('Detalhe');
      expect(fetched.is_owner).toBe(true);
    });

    it('throws for a non-owner viewing a private planta', async () => {
      const stranger = await makeUser('getbyid-stranger');
      const planta = await createPlanta(owner, { nome: 'Privada' });
      await expect(PlantaService.getById(planta.id, stranger)).rejects.toThrow();
    });

    it('returns a super_public planta to a non-owner with is_owner false', async () => {
      const stranger = await makeUser('getbyid-viewer');
      const planta = await createPlanta(owner, { nome: 'Compartilhada' });
      await PlantaService.setVisibility(planta.id, owner, 'super_public');

      const fetched = await PlantaService.getById(planta.id, stranger);
      expect(fetched.id).toBe(planta.id);
      expect(fetched.is_owner).toBe(false);
    });

    it('throws for an unknown planta id', async () => {
      await expect(
        PlantaService.getById('00000000-0000-0000-0000-000000000000', owner),
      ).rejects.toThrow();
    });
  });

  // ── UPDATE ──────────────────────────────────────────────────────────────────
  describe('setVisibility', () => {
    it('changes private → super_public and records a history row', async () => {
      const planta = await createPlanta(owner, { nome: 'Planta' });
      const res = await PlantaService.setVisibility(planta.id, owner, 'super_public');
      expect(res.visibility).toBe('super_public');
      expect(res.public).toBe(true);

      const history = await prisma.plantaOuSementePublic.findMany({
        where: { planta_ou_semente_id: planta.id },
      });
      expect(history).toHaveLength(1);
      expect(history[0].visibility).toBe('super_public');
    });

    it('supports the intermediate "public" (friends) tier', async () => {
      const planta = await createPlanta(owner, { nome: 'Planta' });
      const res = await PlantaService.setVisibility(planta.id, owner, 'public');
      expect(res.visibility).toBe('public');
      expect(res.public).toBe(false);
    });

    it('rejects an invalid visibility value', async () => {
      const planta = await createPlanta(owner, { nome: 'Planta' });
      await expect(
        PlantaService.setVisibility(planta.id, owner, 'bogus' as Visibility),
      ).rejects.toThrow('inválida');
    });

    it('rejects a non-owner', async () => {
      const stranger = await makeUser('setvis-stranger');
      const planta = await createPlanta(owner, { nome: 'Planta' });
      await expect(
        PlantaService.setVisibility(planta.id, stranger, 'super_public'),
      ).rejects.toThrow();
    });

    it('is a no-op when the planta is already at that visibility', async () => {
      const planta = await createPlanta(owner, { nome: 'Planta' });
      await PlantaService.setVisibility(planta.id, owner, 'private');
      const history = await prisma.plantaOuSementePublic.findMany({
        where: { planta_ou_semente_id: planta.id },
      });
      expect(history).toHaveLength(0);
    });
  });

  describe('setPublic', () => {
    it('maps true → super_public and false → private', async () => {
      const planta = await createPlanta(owner, { nome: 'Planta' });
      expect((await PlantaService.setPublic(planta.id, owner, true)).visibility).toBe('super_public');
      expect((await PlantaService.setPublic(planta.id, owner, false)).visibility).toBe('private');
    });
  });

  describe('setEspecieByName', () => {
    it('switches the planta to a newly created espécie', async () => {
      const planta = await createPlanta(owner, { nome: 'Planta' });
      const nome = `Solanum tuberosum ${Date.now()}`;
      const res = await PlantaService.setEspecieByName(planta.id, owner, nome);
      especieIds.add(res.especie_id);
      expect(res.nome_cientifico).toBe(nome);

      const fetched = await PlantaService.getById(planta.id, owner);
      expect(fetched.especie_id).toBe(res.especie_id);
    });

    it('is a no-op when the name matches the current espécie', async () => {
      const nome = `Zea mays ${Date.now()}`;
      const planta = await createPlanta(owner, { nome: 'Milho', especie_nome_cientifico: nome });
      const res = await PlantaService.setEspecieByName(planta.id, owner, nome);
      expect(res.especie_id).toBe(planta.especie_id);
    });

    it('rejects a non-owner', async () => {
      const stranger = await makeUser('especie-stranger');
      const planta = await createPlanta(owner, { nome: 'Planta' });
      await expect(
        PlantaService.setEspecieByName(planta.id, stranger, 'Whatever'),
      ).rejects.toThrow();
    });
  });

  // ── DELETE ──────────────────────────────────────────────────────────────────
  describe('remove', () => {
    it('soft-deletes the planta (stamps deleted_at / deleted_by, preserves name history)', async () => {
      const planta = await createPlanta(owner, { nome: 'Para Remover' });
      await PlantaService.remove(planta.id, owner);

      // remove() is a soft-delete so the user can restore() it from the
      // recovery list. Hard-deletion would lose append-only history rows
      // (planta_nome, planta_descricao, …) that the wiki workflow depends on.
      const row = await prisma.plantaOuSemente.findUnique({ where: { id: planta.id } });
      expect(row).not.toBeNull();
      expect(row?.deleted_at).not.toBeNull();
      expect(row?.deleted_by).toBe(owner);

      // Name history is preserved (append-only); it's not cascaded by remove.
      const nomes = await prisma.plantaNome.findMany({ where: { planta_ou_semente_id: planta.id } });
      expect(nomes.length).toBeGreaterThan(0);
    });

    it('rejects a non-owner', async () => {
      const stranger = await makeUser('remove-stranger');
      const planta = await createPlanta(owner, { nome: 'Planta' });
      await expect(PlantaService.remove(planta.id, stranger)).rejects.toThrow();

      expect(await prisma.plantaOuSemente.findUnique({ where: { id: planta.id } })).not.toBeNull();
    });

    it('throws for an unknown planta id', async () => {
      await expect(
        PlantaService.remove('00000000-0000-0000-0000-000000000000', owner),
      ).rejects.toThrow();
    });
  });
});
