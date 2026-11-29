import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { UserWhatsappService } from '../../src/services/user/userWhatsappService';
import { UserSocialProfileService } from '../../src/services/user/userSocialProfileService';
import { UserEnderecoService } from '../../src/services/user/userEnderecoService';
import { GrupoWhatsappService } from '../../src/services/grupo/grupoWhatsappService';
import { GrupoSocialProfileService } from '../../src/services/grupo/grupoSocialProfileService';
import { GrupoEnderecoService } from '../../src/services/grupo/grupoEnderecoService';

// 2026-11-27 — um contato já cadastrado (WhatsApp, rede social, endereço)
// passa de privado para público e de volta, na pessoa e no grupo. Antes só
// dava para escolher ao cadastrar.

let dona: { id: string };
let outra: { id: string };
let grupoId: string;
let enderecoId: string;

beforeAll(async () => {
    dona = await createUserWithPassword({ email: `cp-dona-${randomUUID()}@example.com`, senha: 'Senha123!' });
    outra = await createUserWithPassword({ email: `cp-outra-${randomUUID()}@example.com`, senha: 'Senha123!' });
    grupoId = (await GrupoService.create(dona.id, { nome: 'Grupo Contato Público' })).id;
    // Endereço direto no banco: o cadastro normal consulta o CEP fora.
    enderecoId = (await prisma.endereco.create({ data: { cep: '86010000', created_by: dona.id } as any, select: { id: true } })).id;
});

afterAll(async () => {
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: dona.id } });
    await prisma.grupoEndereco.deleteMany({ where: { grupo_id: grupoId } });
    await prisma.endereco.deleteMany({ where: { id: enderecoId } });
    await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: dona.id } });
    await prisma.usuarioSocialProfile.deleteMany({ where: { usuario_id: dona.id } });
    await prisma.grupo.deleteMany({ where: { created_by: dona.id } });
    await prisma.usuario.deleteMany({ where: { id: { in: [dona.id, outra.id] } } });
});

describe('contato da pessoa: público ↔ privado', () => {
    it('WhatsApp e rede social: troca nos dois sentidos; outra pessoa e contato removido dão 404', async () => {
        const w = await UserWhatsappService.add(dona.id, '43999990000', false);
        await UserWhatsappService.setPublico(dona.id, w.id, true);
        expect((await UserWhatsappService.list(dona.id)).find((x) => x.id === w.id)?.publico).toBe(true);
        await UserWhatsappService.setPublico(dona.id, w.id, false);
        expect((await UserWhatsappService.list(dona.id)).find((x) => x.id === w.id)?.publico).toBe(false);
        await expect(UserWhatsappService.setPublico(outra.id, w.id, true)).rejects.toMatchObject({ statusCode: 404 });
        await UserWhatsappService.remove(dona.id, w.id);
        await expect(UserWhatsappService.setPublico(dona.id, w.id, true)).rejects.toMatchObject({ statusCode: 404 });

        const s = await UserSocialProfileService.add(dona.id, 'instagram.com/feirinha', false);
        await UserSocialProfileService.setPublico(dona.id, s.id, true);
        expect((await UserSocialProfileService.list(dona.id)).find((x) => x.id === s.id)?.publico).toBe(true);
        await expect(UserSocialProfileService.setPublico(outra.id, s.id, false)).rejects.toMatchObject({ statusCode: 404 });
    });

    it('endereço: a troca entra como evento novo e o endereço continua um só na lista', async () => {
        await prisma.usuarioEndereco.create({ data: { usuario_id: dona.id, endereco_id: enderecoId, modified_by: dona.id, modification_type: 'CREATE', publico: false } });
        await UserEnderecoService.setPublico(dona.id, enderecoId, true);
        let lista = await UserEnderecoService.listEnderecos(dona.id);
        expect(lista).toHaveLength(1);
        expect(lista[0]).toMatchObject({ id: enderecoId, publico: true });
        await UserEnderecoService.setPublico(dona.id, enderecoId, true); // repetir não cria evento
        expect(await prisma.usuarioEndereco.count({ where: { usuario_id: dona.id, endereco_id: enderecoId } })).toBe(2);
        await UserEnderecoService.setPublico(dona.id, enderecoId, false);
        lista = await UserEnderecoService.listEnderecos(dona.id);
        expect(lista[0]?.publico).toBe(false);
        await expect(UserEnderecoService.setPublico(outra.id, enderecoId, true)).rejects.toMatchObject({ statusCode: 404 });
        await UserEnderecoService.removeEndereco(dona.id, enderecoId);
        await expect(UserEnderecoService.setPublico(dona.id, enderecoId, true)).rejects.toMatchObject({ statusCode: 404 });
    });
});

describe('contato do grupo: público ↔ privado', () => {
    it('quem administra troca; quem não é do grupo é barrada', async () => {
        const w = await GrupoWhatsappService.add(dona.id, grupoId, '43988880000', false);
        await GrupoWhatsappService.setPublico(dona.id, grupoId, w.id, true);
        expect((await GrupoWhatsappService.list(dona.id, grupoId)).find((x: any) => x.id === w.id)?.publico).toBe(true);
        await expect(GrupoWhatsappService.setPublico(outra.id, grupoId, w.id, false)).rejects.toMatchObject({ statusCode: expect.any(Number) });
        expect((await GrupoWhatsappService.list(dona.id, grupoId)).find((x: any) => x.id === w.id)?.publico).toBe(true);

        const s = await GrupoSocialProfileService.add(dona.id, grupoId, 'instagram.com/grupo', true);
        await GrupoSocialProfileService.setPublico(dona.id, grupoId, s.id, false);
        expect((await GrupoSocialProfileService.list(dona.id, grupoId)).find((x: any) => x.id === s.id)?.publico).toBe(false);

        await prisma.grupoEndereco.create({ data: { grupo_id: grupoId, endereco_id: enderecoId, publico: false, principal: true, created_by: dona.id } });
        await GrupoEnderecoService.setPublico(dona.id, grupoId, enderecoId, true);
        expect((await GrupoEnderecoService.list(dona.id, grupoId))[0]).toMatchObject({ publico: true, principal: true });
        await expect(GrupoEnderecoService.setPublico(dona.id, grupoId, randomUUID(), true)).rejects.toMatchObject({ statusCode: 404 });
    });
});
