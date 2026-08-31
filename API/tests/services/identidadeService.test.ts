import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { Request } from 'express';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { IdentidadeService } from '../../src/services/user/identidadeService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { resolveGrupoContexto } from '../../src/middleware/grupoContexto';

// ── About this suite ─────────────────────────────────────────────────────────
// Identidade do usuário (documento no bucket privado) como PRÉ-REQUISITO da
// lente de grupo: enviar → pendente → aprovar/rejeitar (com aviso), reenvio
// após rejeição, e o gate em resolveGrupoContexto (mesmo o CRIADOR do grupo
// não age pela lente sem identidade aprovada).

let membro: any; let moderador: any;
let grupoId: string;

const reqWith = (header?: string) =>
    ({ headers: header === undefined ? {} : { 'x-grupo-contexto': header } } as unknown as Request);

async function novaImagem(userId: string): Promise<string> {
    const img = await prisma.imagem.create({
        data: { imagem_url: `documentos/${randomUUID()}.jpg`, uploaded_by: userId },
        select: { id: true },
    });
    return img.id;
}

function avisos(uid: string, tipo: string) {
    return prisma.notificacao.findMany({ where: { usuario_id: uid, tipo } });
}

beforeAll(async () => {
    const mk = (tag: string) => createUserWithPassword({ email: `ident-${tag}-${randomUUID()}@example.com`, senha: 'Senha123!' });
    [membro, moderador] = await Promise.all([mk('membro'), mk('mod')]);
    const g = await GrupoService.create(membro.id, { nome: 'Grupo Identidade' });
    grupoId = g.id;
});

afterAll(async () => {
    const ids = [membro.id, moderador.id];
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.grupo.deleteMany({ where: { id: grupoId } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

describe('IdentidadeService — ciclo enviar → aprovar/rejeitar', () => {
    it('sem documento: lente fechada até para o CRIADOR do grupo', async () => {
        expect((await IdentidadeService.status(membro.id)).status).toBe('nenhum');
        await expect(resolveGrupoContexto(reqWith(grupoId), membro.id, 'producao', 'visualizar'))
            .rejects.toThrow(/documento de identidade/);
    });

    it('enviar → pendente (lente segue fechada, mensagem muda); rejeitar → motivo + aviso; reenviar → pendente', async () => {
        const s1 = await IdentidadeService.enviar(membro.id, await novaImagem(membro.id));
        expect(s1.status).toBe('pendente');
        await expect(resolveGrupoContexto(reqWith(grupoId), membro.id, 'producao', 'visualizar'))
            .rejects.toThrow(/em análise/);

        const fila = await IdentidadeService.listar('pendente');
        const minha = fila.find((f) => f.usuario.id === membro.id)!;
        expect(minha).toBeTruthy();
        await expect(IdentidadeService.rejeitar(minha.id, moderador.id, '')).rejects.toThrow(/motivo/);
        await IdentidadeService.rejeitar(minha.id, moderador.id, 'Foto ilegível');
        expect((await IdentidadeService.status(membro.id))).toMatchObject({ status: 'rejeitada', motivo: 'Foto ilegível' });
        expect(await avisos(membro.id, 'identidade_rejeitada')).toHaveLength(1);

        const s2 = await IdentidadeService.enviar(membro.id, await novaImagem(membro.id));
        expect(s2.status).toBe('pendente');
        expect((await IdentidadeService.status(membro.id)).motivo).toBeNull();
    });

    it('aprovar → aviso + lente abre; reenviar depois de aprovado é recusado', async () => {
        const fila = await IdentidadeService.listar('pendente');
        const minha = fila.find((f) => f.usuario.id === membro.id)!;
        await IdentidadeService.aprovar(minha.id, moderador.id);
        expect((await IdentidadeService.status(membro.id)).status).toBe('aprovada');
        expect(await avisos(membro.id, 'identidade_aprovada')).toHaveLength(1);
        expect(await resolveGrupoContexto(reqWith(grupoId), membro.id, 'producao', 'visualizar')).toBe(grupoId);
        await expect(IdentidadeService.enviar(membro.id, await novaImagem(membro.id))).rejects.toThrow(/já foi aprovada/);
    });

    it('imagem de outra conta é recusada; kill-switch IDENTIDADE_EXIGIR=false abre o gate', async () => {
        await expect(IdentidadeService.enviar(moderador.id, await novaImagem(membro.id))).rejects.toThrow(/upload seu/);
        const prev = process.env.IDENTIDADE_EXIGIR;
        process.env.IDENTIDADE_EXIGIR = 'false';
        try {
            await expect(IdentidadeService.exigirAprovada(moderador.id)).resolves.toBeUndefined();
        } finally {
            if (prev === undefined) delete process.env.IDENTIDADE_EXIGIR; else process.env.IDENTIDADE_EXIGIR = prev;
        }
    });
});
