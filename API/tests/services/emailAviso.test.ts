import { describe, it, expect, beforeAll, afterAll, afterEach, jest } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { EmailAvisoService } from '../../src/services/infra/emailAvisoService';
import * as emailService from '../../src/services/infra/emailService';
import { NotificacaoService } from '../../src/services/marketplace/notificacaoService';

// D53 — avisos de repasse por e-mail: ligado por padrão, com descadastro por
// link assinado; o tipo decide (só o que é de repasse), e quem se descadastrou
// não recebe. O transporte é mockado: aqui interessa a decisão de enviar.

let userId: string;

beforeAll(async () => {
    process.env.EMAIL_VERIFY_SECRET = process.env.EMAIL_VERIFY_SECRET || 'segredo-de-teste';
    const u = await prisma.usuario.create({ data: { email: `test-aviso-${Date.now()}@example.com`, email_validado: true } });
    userId = u.id;
});
afterAll(async () => {
    await prisma.notificacao.deleteMany({ where: { usuario_id: userId } }).catch(() => {});
    await prisma.usuarioEmailOptOut.deleteMany({ where: { usuario_id: userId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: userId } }).catch(() => {});
});
afterEach(() => { jest.restoreAllMocks(); });

describe('EmailAvisoService', () => {
    it('aviso de repasse sai por e-mail com o link da tela e o de descadastro; aviso de pedido não', async () => {
        const send = jest.spyOn(emailService, 'sendAvisoEmail').mockResolvedValue(undefined);
        await NotificacaoService.create({ usuarioId: userId, tipo: 'repasse_pago', titulo: 'Repasse do grupo a caminho', corpo: 'R$ 10,00', refTipo: 'grupo_repasse_lote', refId: null });
        await new Promise((r) => setTimeout(r, 50)); // o e-mail é best-effort, fora do await
        expect(send).toHaveBeenCalledTimes(1);
        const [to, aviso] = send.mock.calls[0] as any[];
        expect(to).toMatch(/@example\.com$/);
        expect(aviso.url).toMatch(/\/repasses\?face=meus&lente=eu$/);
        expect(aviso.descadastroUrl).toMatch(/\/avisos\/descadastrar\?token=/);

        await NotificacaoService.create({ usuarioId: userId, tipo: 'pedido_pago', titulo: 'Pedido pago' });
        await new Promise((r) => setTimeout(r, 50));
        expect(send).toHaveBeenCalledTimes(1);
    });

    it('D125: a aprovação (e a recusa) do documento de identidade sai por e-mail, com o link da página do entregador e descadastro próprio', async () => {
        const send = jest.spyOn(emailService, 'sendAvisoEmail').mockResolvedValue(undefined);
        await NotificacaoService.create({ usuarioId: userId, tipo: 'identidade_aprovada', titulo: 'Identidade aprovada', corpo: 'Seu documento de identidade foi aprovado.', refTipo: 'usuario_identidade' });
        await new Promise((r) => setTimeout(r, 50));
        expect(send).toHaveBeenCalledTimes(1);
        const [, aviso] = send.mock.calls[0] as any[];
        expect(aviso.titulo).toBe('Identidade aprovada');
        // D151: o link leva o id do aviso, para o app abrir com o modal.
        expect(aviso.url).toMatch(/\/entregador\?aviso=[0-9a-f-]{36}&lente=eu$/);
        expect(aviso.descadastroUrl).toMatch(/\/avisos\/descadastrar\?token=/);
        // A categoria é própria: descadastrar dela não mexe nos e-mails de repasse.
        expect((await EmailAvisoService.estado(userId)).map((c) => c.categoria).sort()).toEqual(['identidade', 'notas_atrasadas', 'postagem', 'repasses']);
        await EmailAvisoService.definir(userId, 'identidade', false);
        await NotificacaoService.create({ usuarioId: userId, tipo: 'identidade_rejeitada', titulo: 'Documento não aceito', corpo: 'foto ilegível', refTipo: 'usuario_identidade' });
        await new Promise((r) => setTimeout(r, 50));
        expect(send).toHaveBeenCalledTimes(1);
        await EmailAvisoService.definir(userId, 'identidade', true);
        await NotificacaoService.create({ usuarioId: userId, tipo: 'identidade_rejeitada', titulo: 'Documento não aceito', corpo: 'foto ilegível', refTipo: 'usuario_identidade' });
        await new Promise((r) => setTimeout(r, 50));
        expect(send).toHaveBeenCalledTimes(2);
    });

    it('D178: a nota fiscal atrasada sai por e-mail para quem modera, abrindo a aba Notas fiscais', async () => {
        const send = jest.spyOn(emailService, 'sendAvisoEmail').mockResolvedValue(undefined);
        send.mockClear();
        await NotificacaoService.create({ usuarioId: userId, tipo: 'moderacao_nota_atrasada', titulo: 'Nota fiscal não cadastrada', corpo: 'Uma entrega completou 7 dias sem a nota fiscal exigida. Veja em Notas fiscais.' });
        await new Promise((r) => setTimeout(r, 50));
        expect(send).toHaveBeenCalledTimes(1);
        const [, aviso] = send.mock.calls[0] as any[];
        expect(aviso.url).toMatch(/\/moderacao\?aba=notas/);
        // O rodapé diz por que a pessoa recebe: ela cuida da moderação, não "participa de um grupo que vende".
        expect(aviso).toMatchObject({ categoriaRotulo: 'notas fiscais atrasadas', porque: 'cuida da moderação' });
    });

    it('o link do e-mail descadastra a categoria; token adulterado é recusado; religar pela conta volta a enviar', async () => {
        const token = EmailAvisoService.tokenDescadastro(userId, 'repasses')!;
        expect(token).toBeTruthy();
        await expect(EmailAvisoService.descadastrarPorToken(token.slice(0, -2) + 'xx')).rejects.toThrow(/inválido/);
        expect((await EmailAvisoService.descadastrarPorToken(token)).categoria).toBe('repasses');
        expect((await EmailAvisoService.estado(userId)).find((c) => c.categoria === 'repasses')?.ativo).toBe(false);

        const send = jest.spyOn(emailService, 'sendAvisoEmail').mockResolvedValue(undefined);
        expect(await EmailAvisoService.enviar(userId, { categoria: 'repasses', titulo: 't', corpo: null, url: null })).toBe(false);
        expect(send).not.toHaveBeenCalled();

        await EmailAvisoService.definir(userId, 'repasses', true);
        expect(await EmailAvisoService.enviar(userId, { categoria: 'repasses', titulo: 't', corpo: null, url: null })).toBe(true);
        expect(send).toHaveBeenCalledTimes(1);
        await expect(EmailAvisoService.definir(userId, 'inexistente', true)).rejects.toThrow(/desconhecida/);
    });
});
