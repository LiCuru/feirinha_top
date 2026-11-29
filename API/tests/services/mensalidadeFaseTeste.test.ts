import { describe, it, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { MensalidadeService, TOLERANCIA_DIAS } from '../../src/services/marketplace/mensalidadeService';

/**
 * Fase de teste (2026-11-27): com o teste fechado ligado
 * (MODO_TESTE_FECHADO=true) ninguém é cobrado.
 *  • publicar não começa o mês de teste;
 *  • quem estava suspenso volta a publicar, à vitrine e a receber pedido;
 *  • a caixa das Configurações diz "fase de teste", sem Pix nem valor;
 *  • comprovante é recusado; os avisos de vencimento não saem;
 *  • a varredura não começa o mês de teste de ninguém;
 *  • desligado o modo, tudo volta a valer: o mês de teste de quem já vende
 *    começa na varredura, e o período gravado antes conta como está.
 */
const EMAIL = (l: string) => `test-mensft-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
const DIA = 24 * 3600 * 1000;

async function makeUser(label: string) {
    const u = await prisma.usuario.create({ data: { email: EMAIL(label), email_validado: true } });
    await prisma.usuarioNome.create({ data: { usuario_id: u.id, nome: label } });
    return u.id;
}
const ligar = () => { process.env.MODO_TESTE_FECHADO = 'true'; };
const desligar = () => { delete process.env.MODO_TESTE_FECHADO; };
const avisos = (usuarioId: string) => prisma.notificacao.count({ where: { usuario_id: usuarioId, tipo: { startsWith: 'mensalidade_' } } });

describe('Mensalidade — na fase de teste ninguém é cobrado', () => {
    let novaId: string; let antigaId: string; let plataformaId: string;
    const envPlataforma = process.env.GRUPO_PLATAFORMA_ID;
    const envModo = process.env.MODO_TESTE_FECHADO;

    beforeAll(async () => {
        desligar();
        [novaId, antigaId] = await Promise.all(['nova', 'antiga'].map(makeUser));
        const g = await prisma.grupo.create({ data: { created_by: antigaId, pix_key: 'pix@plataforma.example.com', pix_key_type: 'email' } });
        plataformaId = g.id;
        process.env.GRUPO_PLATAFORMA_ID = plataformaId;
        // A "antiga" já tinha um mês de teste, vencido além da tolerância: suspensa.
        const ate = new Date(Date.now() - (TOLERANCIA_DIAS + 3) * DIA);
        await prisma.mensalidade.create({
            data: { usuario_id: antigaId, grupo_id: null, tipo: 'teste', meses: 1, valor_centavos: 0, valido_de: new Date(ate.getTime() - 30 * DIA), valido_ate: ate },
        });
    });
    afterEach(desligar);
    afterAll(() => {
        if (envPlataforma === undefined) delete process.env.GRUPO_PLATAFORMA_ID; else process.env.GRUPO_PLATAFORMA_ID = envPlataforma;
        if (envModo === undefined) delete process.env.MODO_TESTE_FECHADO; else process.env.MODO_TESTE_FECHADO = envModo;
    });

    it('publicar na fase de teste não começa o mês de teste nem avisa', async () => {
        ligar();
        await MensalidadeService.exigirLiberada({ usuarioId: novaId });
        expect(await prisma.mensalidade.count({ where: { usuario_id: novaId } })).toBe(0);
        expect(await avisos(novaId)).toBe(0);
        expect((await MensalidadeService.statusDe({ usuarioId: novaId })).situacao).toBe('fase_teste');
    });

    it('quem estava suspensa volta a publicar, à vitrine e a receber pedido enquanto o modo está ligado', async () => {
        expect((await MensalidadeService.statusDe({ usuarioId: antigaId })).situacao).toBe('suspensa');
        expect((await MensalidadeService.suspensos()).usuarios).toContain(antigaId);
        await expect(MensalidadeService.exigirLiberada({ usuarioId: antigaId })).rejects.toThrow(/mensalidade venceu/);

        ligar();
        expect((await MensalidadeService.statusDe({ usuarioId: antigaId })).situacao).toBe('fase_teste');
        expect((await MensalidadeService.suspensos()).usuarios).not.toContain(antigaId);
        expect(await MensalidadeService.vendaSuspensa({ usuario_vendedor_id: antigaId, grupo_vendedor_id: null })).toBe(false);
        await expect(MensalidadeService.exigirLiberada({ usuarioId: antigaId })).resolves.toBeUndefined();
    });

    it('a caixa das Configurações diz fase de teste, sem Pix; comprovante é recusado', async () => {
        ligar();
        const r = await MensalidadeService.resumo({ usuarioId: antigaId }, antigaId);
        expect(r.situacao).toBe('fase_teste');
        expect(r.pagamento).toBeNull();
        const img = await prisma.imagem.create({ data: { imagem_url: 'data:image/png;base64,AAAA', uploaded_by: antigaId, mime_type: 'image/png' } });
        await expect(MensalidadeService.enviarComprovante({ alvo: { usuarioId: antigaId }, atorId: antigaId, imagemId: img.id }))
            .rejects.toThrow(/fase de teste/);
        expect(await prisma.mensalidadeComprovante.count({ where: { usuario_id: antigaId } })).toBe(0);
    });

    it('a varredura não começa mês de teste nem manda aviso de vencimento; o painel avisa a operadora', async () => {
        await prisma.produtoVenda.create({ data: { usuario_vendedor_id: novaId, ativo: true } });
        ligar();
        const antes = await avisos(antigaId);
        const { testes, avisos: enviados } = await MensalidadeService.varrer();
        expect(testes).toBe(0);
        expect(enviados).toBe(0);
        expect(await prisma.mensalidade.count({ where: { usuario_id: novaId } })).toBe(0);
        expect(await avisos(antigaId)).toBe(antes);
        expect((await MensalidadeService.painel()).cobranca_desligada).toBe(true);
    });

    it('desligado o modo, o mês de teste de quem já vende começa na varredura e o período antigo volta a contar', async () => {
        expect((await MensalidadeService.painel()).cobranca_desligada).toBe(false);
        await MensalidadeService.iniciarTestesDeQuemJaVende();
        const linhas = await prisma.mensalidade.findMany({ where: { usuario_id: novaId } });
        expect(linhas).toHaveLength(1);
        expect(linhas[0].tipo).toBe('teste');
        expect((await MensalidadeService.statusDe({ usuarioId: novaId })).situacao).toBe('teste');
        expect((await MensalidadeService.statusDe({ usuarioId: antigaId })).situacao).toBe('suspensa');
    });
});
