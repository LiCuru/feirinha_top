import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoRepasseService } from '../../src/services/marketplace/grupoRepasseService';

// Trava de identidade (revisão de segurança 2026-10-06, BAI-16): as rotas de
// repasse de grupo passaram a exigir documento aprovado, como o resto da lente.
// Esta suíte testa o repasse, não a trava — ela fica desligada aqui e é coberta
// em grupoRepasseIdentidade.test.ts.
process.env.IDENTIDADE_EXIGIR = 'false';

// ── About this suite ─────────────────────────────────────────────────────────
// Aviso ao produtor quando o admin anexa o COMPROVANTE do repasse
// (GrupoRepasseService.anexarComprovante):
//   • fluxo combinado "pagar + anexar num passo só" (primeiro comprovante logo
//     após o pagamento) NÃO avisa — o `repasse_pago` acabou de sair;
//   • anexo tardio (lote pago há mais de 5 min, sem comprovante) avisa;
//   • segundo comprovante (reenvio após recusa) avisa sempre.
// Lote e imagem são criados direto no banco: o caminho pagar() completo tem
// suíte própria de fixtures de venda; aqui o alvo é só a regra do aviso.

let criador: any; let produtor: any;
let grupoId: string;

async function novaImagem(userId: string): Promise<string> {
    const img = await prisma.imagem.create({
        data: { imagem_url: `https://example.com/${randomUUID()}.png`, uploaded_by: userId },
        select: { id: true },
    });
    return img.id;
}

async function novoLote(pagoEm: Date): Promise<string> {
    const lote = await prisma.grupoRepasseLote.create({
        data: { grupo_id: grupoId, produtor_id: produtor.id, valor: 42.5, pago_por: criador.id, pago_em: pagoEm },
        select: { id: true },
    });
    return lote.id;
}

function avisos(loteId: string) {
    return prisma.notificacao.findMany({
        where: { usuario_id: produtor.id, tipo: 'repasse_comprovante', ref_id: loteId },
        orderBy: { created_at: 'asc' },
    });
}

beforeAll(async () => {
    const mk = (tag: string) => createUserWithPassword({ email: `grc-${tag}-${randomUUID()}@example.com`, senha: 'Senha123!' });
    [criador, produtor] = await Promise.all([mk('criador'), mk('produtor')]);
    const g = await GrupoService.create(criador.id, { nome: 'Grupo Repasse Aviso' });
    grupoId = g.id;
});

afterAll(async () => {
    const ids = [criador.id, produtor.id];
    await prisma.grupoRepasseLote.deleteMany({ where: { grupo_id: grupoId } });
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: { in: ids } } });
    await prisma.grupo.deleteMany({ where: { id: grupoId } });
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } });
});

describe('GrupoRepasseService.anexarComprovante — aviso ao produtor', () => {
    it('primeiro comprovante logo após pagar (fluxo combinado) não duplica o aviso do repasse_pago', async () => {
        const loteId = await novoLote(new Date());
        await GrupoRepasseService.anexarComprovante(loteId, criador.id, await novaImagem(criador.id));
        expect(await avisos(loteId)).toHaveLength(0);
    });

    it('anexo tardio avisa; reenvio (segundo comprovante) avisa de novo com título de "novo"', async () => {
        const loteId = await novoLote(new Date(Date.now() - 10 * 60 * 1000));
        await GrupoRepasseService.anexarComprovante(loteId, criador.id, await novaImagem(criador.id));
        let n = await avisos(loteId);
        expect(n).toHaveLength(1);
        expect(n[0].titulo).toBe('Comprovante do repasse anexado');
        expect(n[0].corpo).toMatch(/R\$ 42,50 de Grupo Repasse Aviso/);
        expect(n[0].corpo).toMatch(/conta como pago/);
        expect(n[0].corpo).not.toMatch(/confirme o recebimento/);

        await GrupoRepasseService.anexarComprovante(loteId, criador.id, await novaImagem(criador.id));
        n = await avisos(loteId);
        expect(n).toHaveLength(2);
        expect(n[1].titulo).toBe('Novo comprovante do repasse');
    });

    it('produtor confirmou → sela: anexar recusa e nada é enviado', async () => {
        const loteId = await novoLote(new Date(Date.now() - 10 * 60 * 1000));
        await prisma.grupoRepasseLote.update({ where: { id: loteId }, data: { confirmado_em: new Date() } });
        await expect(GrupoRepasseService.anexarComprovante(loteId, criador.id, await novaImagem(criador.id)))
            .rejects.toThrow(/já confirmou/);
        expect(await avisos(loteId)).toHaveLength(0);
    });
});

// Reenvio do MESMO arquivo em seguida (02/11/2026): no celular, pelo túnel, a
// conexão caía enquanto a imagem era moderada, o app dizia "falha" e a gestora
// mandava de novo — comprovante em dobro no lote. Mesmo lote, mesma pessoa,
// mesmo tamanho e tipo, em 15 min → o segundo é ignorado.
describe('GrupoRepasseService.anexarComprovante — reenvio do mesmo arquivo', () => {
    async function imagemCom(userId: string, file_size: number, mime_type = 'image/jpeg'): Promise<string> {
        const img = await prisma.imagem.create({
            data: { imagem_url: `https://example.com/${randomUUID()}.jpg`, uploaded_by: userId, file_size, mime_type },
            select: { id: true },
        });
        return img.id;
    }
    const comprovantes = (loteId: string) => prisma.grupoRepasseComprovante.findMany({ where: { lote_id: loteId } });

    it('mesmo tamanho e tipo logo depois: não duplica; tamanho diferente: anexa', async () => {
        const loteId = await novoLote(new Date());
        await GrupoRepasseService.anexarComprovante(loteId, criador.id, await imagemCom(criador.id, 712690));
        await GrupoRepasseService.anexarComprovante(loteId, criador.id, await imagemCom(criador.id, 712690));
        expect(await comprovantes(loteId)).toHaveLength(1);
        await GrupoRepasseService.anexarComprovante(loteId, criador.id, await imagemCom(criador.id, 712691));
        expect(await comprovantes(loteId)).toHaveLength(2);
    });

    it('o igual já recusado não conta: o reenvio depois da recusa anexa', async () => {
        const loteId = await novoLote(new Date());
        await GrupoRepasseService.anexarComprovante(loteId, criador.id, await imagemCom(criador.id, 500));
        await prisma.grupoRepasseComprovante.updateMany({ where: { lote_id: loteId }, data: { rejeitado_em: new Date(), rejeitado_por: produtor.id } });
        await GrupoRepasseService.anexarComprovante(loteId, criador.id, await imagemCom(criador.id, 500));
        expect(await comprovantes(loteId)).toHaveLength(2);
    });
});
