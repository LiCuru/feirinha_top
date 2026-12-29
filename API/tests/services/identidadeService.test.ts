import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { Request } from 'express';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { IdentidadeService } from '../../src/services/user/identidadeService';
import { ImageService } from '../../src/services/content/imageService';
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
    // D137 (2026-12-14): a lente só pede identidade em grupo que VENDE.
    it('grupo que não vende: a lente abre sem documento; quando a venda do grupo é aprovada, fecha', async () => {
        expect(await IdentidadeService.status(membro.id, grupoId)).toMatchObject({ status: 'nenhum', exigida: false });
        expect(await resolveGrupoContexto(reqWith(grupoId), membro.id, 'producao', 'visualizar')).toBe(grupoId);
        // pedido ainda na fila não muda nada
        const pedido = await prisma.grupoVendedorAutorizacao.create({ data: { grupo_id: grupoId, requested_by: membro.id, status: 'pendente' }, select: { id: true } });
        expect(await resolveGrupoContexto(reqWith(grupoId), membro.id, 'producao', 'visualizar')).toBe(grupoId);
        await prisma.grupoVendedorAutorizacao.update({ where: { id: pedido.id }, data: { status: 'aprovada' } });
        expect((await IdentidadeService.status(membro.id, grupoId)).exigida).toBe(true);
    });

    it('sem documento: lente do grupo que vende fechada até para o CRIADOR do grupo', async () => {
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

    // D138 (2026-12-14): a moderação só consulta documento alheio identificada, e a consulta fica na trilha.
    it('moderador sem identidade aprovada não abre o documento de outra pessoa; identificado, abre e a consulta fica registrada', async () => {
        const f = await prisma.funcionalidade.upsert({ where: { funcionalidade: 'moderacao' }, update: {}, create: { funcionalidade: 'moderacao' }, select: { id: true } });
        const a = await prisma.acesso.upsert({ where: { acesso: 'gerenciar' }, update: {}, create: { acesso: 'gerenciar' }, select: { id: true } });
        await prisma.usuarioFuncionalidadeAcesso.create({ data: { usuario_id: moderador.id, funcionalidade_id: f.id, acesso_id: a.id, granted_by: moderador.id } });
        const linha = await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: membro.id }, select: { id: true } });
        const consultas = () => prisma.moderacaoEvento.count({ where: { alvo_tipo: 'identidade', alvo_id: linha.id, acao: 'documento_consultado', registrado_por: moderador.id } });

        await expect(IdentidadeService.arquivo(linha.id, moderador.id)).rejects.toThrow(/envie o seu próprio documento/);
        expect(await consultas()).toBe(0);

        // identificada: a trava passa e a consulta é registrada ANTES de o arquivo sair
        // (o arquivo em si não existe no teste, então a leitura falha depois do registro).
        await prisma.usuarioIdentidade.create({ data: { usuario_id: moderador.id, imagem_id: await novaImagem(moderador.id), status: 'aprovada' } });
        await IdentidadeService.arquivo(linha.id, moderador.id).catch(() => undefined);
        expect(await consultas()).toBe(1);
        await IdentidadeService.arquivo(linha.id, moderador.id).catch(() => undefined);
        expect(await consultas()).toBe(2);

        // 2026-12-26: se o registro da consulta falhar, o arquivo NÃO sai.
        const lerArquivo = jest.spyOn(ImageService, 'resolveArquivoPrivado');
        const gravar = jest.spyOn(prisma.moderacaoEvento, 'create').mockRejectedValueOnce(new Error('banco fora') as never);
        try {
            lerArquivo.mockClear();
            await expect(IdentidadeService.arquivo(linha.id, moderador.id)).rejects.toThrow(/registrar esta consulta/);
            expect(lerArquivo).not.toHaveBeenCalled();
            expect(await consultas()).toBe(2);
        } finally {
            gravar.mockRestore();
            lerArquivo.mockRestore();
        }

        // a própria pessoa vê o que é dela sem registro de consulta
        await IdentidadeService.arquivo(linha.id, membro.id).catch(() => undefined);
        expect(await prisma.moderacaoEvento.count({ where: { alvo_id: linha.id, acao: 'documento_consultado' } })).toBe(2);
        await prisma.usuarioIdentidade.deleteMany({ where: { usuario_id: moderador.id } });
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
