import { describe, it, expect, beforeAll, afterAll, jest } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { NotificacaoService, destinosDe } from '../../src/services/marketplace/notificacaoService';
import { PushService } from '../../src/services/infra/pushService';

// Cada notificação sai da API com a LENTE em que o destino existe e a URL que
// o clique abre — resolvidas pela referência (pedido, anúncio…)
// quando o emissor não carimbou `dados.grupo` (avisos antigos), e pelo lado
// de quem recebe (comprador × vendedor) para o mesmo tipo abrir a aba certa.

let comprador: any; let vendedor: any; let admin: any;
let grupoId: string;
let compraId: string;

beforeAll(async () => {
    const tag = randomUUID();
    comprador = await createUserWithPassword({ email: `nd-comprador-${tag}@example.com`, senha: 'Senha123!' });
    vendedor = await createUserWithPassword({ email: `nd-vendedor-${tag}@example.com`, senha: 'Senha123!' });
    admin = await createUserWithPassword({ email: `nd-admin-${tag}@example.com`, senha: 'Senha123!' });
    grupoId = (await GrupoService.create(admin.id, { nome: 'Grupo Destino' })).id;
    compraId = (await prisma.compra.create({
        data: {
            usuario_comprador_id: comprador.id,
            usuario_vendedor_id: vendedor.id,
            grupo_vendedor_id: grupoId,
            status: 'pago',
            payment_method: 'pix',
            total_amount: 10,
        },
        select: { id: true },
    })).id;
});

afterAll(async () => {
    const ids = [comprador.id, vendedor.id, admin.id];
    await prisma.notificacao.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
    await prisma.compra.deleteMany({ where: { id: compraId } }).catch(() => {});
    await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
    await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
    await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
});

describe('destinosDe — lente e URL de cada notificação', () => {
    it('aviso antigo de pedido (sem dados.grupo): vendedor da venda do grupo → lente do grupo, Vendas feitas', async () => {
        const [d] = await destinosDe([{ usuario_id: vendedor.id, tipo: 'pedido_cancelado', ref_tipo: 'compra', ref_id: compraId, dados: null }]);
        expect(d.lente).toBe(grupoId);
        expect(d.url).toBe(`/mercado?venda=${compraId}`);
        expect(d.grupo).toEqual({ id: grupoId, nome: 'Grupo Destino' });
    });

    it('mesmo tipo, lado do comprador (pessoa física) → lente pessoal, Compras feitas com o evento', async () => {
        const [d] = await destinosDe([{ usuario_id: comprador.id, tipo: 'pedido_cancelado', ref_tipo: 'compra', ref_id: compraId, dados: null }]);
        expect(d.lente).toBe('eu');
        expect(d.url).toBe(`/mercado?compra=${compraId}&evento=pedido_cancelado`);
        expect(d.grupo).toBeNull();
    });

    it('mensalidade confirmada ou recusada abre as Configurações já na caixa da Mensalidade (grupo e pessoa)', async () => {
        const [conf, rec, pessoa, outro] = await destinosDe([
            { usuario_id: admin.id, tipo: 'mensalidade_registrada', ref_tipo: 'grupo', ref_id: grupoId, dados: { grupo: { id: grupoId, nome: 'Grupo Destino' } } },
            { usuario_id: admin.id, tipo: 'mensalidade_comprovante_recusado', ref_tipo: 'grupo', ref_id: grupoId, dados: { grupo: { id: grupoId, nome: 'Grupo Destino' } } },
            { usuario_id: vendedor.id, tipo: 'mensalidade_registrada', ref_tipo: 'mensalidade', ref_id: vendedor.id, dados: null },
            // Outro aviso de grupo continua abrindo a página do grupo, sem rolar.
            { usuario_id: admin.id, tipo: 'grupo_acesso_concedido', ref_tipo: 'grupo', ref_id: grupoId, dados: null },
        ]);
        expect(conf).toMatchObject({ lente: grupoId, url: `/grupos/${grupoId}?mensalidade=1` });
        expect(rec).toMatchObject({ lente: grupoId, url: `/grupos/${grupoId}?mensalidade=1` });
        expect(pessoa).toMatchObject({ lente: 'eu', url: '/perfil?mensalidade=1' });
        expect(outro.url).toBe(`/grupos/${grupoId}`);
    });

    it('avisos da operadora das mensalidades abrem a aba de administração, na lente pessoal — mesmo os antigos, carimbados com o grupo da plataforma', async () => {
        const [novo, antigo, vence] = await destinosDe([
            { usuario_id: admin.id, tipo: 'mensalidade_comprovante_recebido', ref_tipo: 'mensalidade_comprovante', ref_id: randomUUID(), dados: null },
            { usuario_id: admin.id, tipo: 'mensalidade_comprovante_recebido', ref_tipo: 'mensalidade_comprovante', ref_id: randomUUID(), dados: { grupo: { id: grupoId, nome: 'Grupo Destino' } } },
            { usuario_id: admin.id, tipo: 'mensalidade_vence_operadora', ref_tipo: 'mensalidade_cliente', ref_id: vendedor.id, dados: { grupo: { id: grupoId, nome: 'Grupo Destino' } } },
        ]);
        for (const d of [novo, antigo, vence]) expect(d).toMatchObject({ lente: 'eu', url: '/mensalidades', grupo: null });
    });

    it('convite é para a pessoa: lente pessoal mesmo com dados.grupo carimbado', async () => {
        const [d] = await destinosDe([{
            usuario_id: comprador.id, tipo: 'grupo_convite', ref_tipo: 'grupo_convite', ref_id: grupoId,
            dados: { grupo: { id: grupoId, nome: 'Grupo Destino' } },
        }]);
        expect(d.lente).toBe('eu');
        expect(d.url).toBe('/grupos');
    });

    it('dados.grupo carimbado pelo emissor vale como lente; repasse abre /repasses', async () => {
        const loteId = randomUUID();
        const [d] = await destinosDe([{
            usuario_id: vendedor.id, tipo: 'repasse_pago', ref_tipo: 'grupo_repasse_lote', ref_id: loteId,
            dados: { grupo: { id: grupoId, nome: 'Nome Carimbado' } },
        }]);
        expect(d.lente).toBe(grupoId);
        // D53: o aviso abre o lote certo, na face de quem recebe.
        expect(d.url).toBe(`/repasses?face=meus&lote=${loteId}`);
        expect(d.grupo).toEqual({ id: grupoId, nome: 'Nome Carimbado' });
    });

    it('aviso sem tela própria: url null', async () => {
        const [d] = await destinosDe([{ usuario_id: vendedor.id, tipo: 'tipo_sem_tela', ref_tipo: 'usuario_identidade', ref_id: randomUUID(), dados: null }]);
        expect(d.lente).toBe('eu');
        expect(d.url).toBeNull();
    });

    it('resultado da conferência do documento (D125): abre a página do entregador, onde se vê o estado e se envia outro', async () => {
        const destinos = await destinosDe([
            { usuario_id: vendedor.id, tipo: 'identidade_aprovada', ref_tipo: 'usuario_identidade', ref_id: randomUUID(), dados: null },
            { usuario_id: vendedor.id, tipo: 'identidade_rejeitada', ref_tipo: 'usuario_identidade', ref_id: randomUUID(), dados: null },
        ]);
        expect(destinos.map((d) => d.url)).toEqual(['/entregador', '/entregador']);
        expect(destinos.every((d) => d.lente === 'eu')).toBe(true);
    });

    it('D151: aprovações levam o id do aviso no link (o app abre com o modal); recusa e revogação seguem sem destino', async () => {
        const id = randomUUID();
        const base = { usuario_id: vendedor.id, ref_id: randomUUID() };
        const [ident, pessoa, grupo, recusa, antiga] = await destinosDe([
            { ...base, id, tipo: 'identidade_aprovada', ref_tipo: 'usuario_identidade', dados: null },
            { ...base, id, tipo: 'vendedor_autorizado', ref_tipo: 'usuario_vendedor_autorizacao', dados: { evento: 'aprovada' } },
            { ...base, id, tipo: 'grupo_vendedor_autorizado', ref_tipo: 'grupo_vendedor_autorizacao', dados: { evento: 'aprovada', grupo: { id: grupoId, nome: 'Grupo Destino' } } },
            { ...base, id, tipo: 'vendedor_autorizado', ref_tipo: 'usuario_vendedor_autorizacao', dados: null },
            { ...base, id, tipo: 'grupo_vendedor_autorizado', ref_tipo: 'grupo_vendedor_autorizacao', dados: { grupo: { id: grupoId, nome: 'Grupo Destino' } } },
        ]);
        expect(ident).toMatchObject({ url: `/entregador?aviso=${id}`, lente: 'eu' });
        expect(pessoa).toMatchObject({ url: `/mercado?aba=vendas&aviso=${id}`, lente: 'eu' });
        // 2026-12-27: as duas aprovações abrem Vendas, cada uma na sua lente.
        expect(grupo).toMatchObject({ url: `/mercado?aba=vendas&aviso=${id}`, lente: grupoId });
        expect(recusa.url).toBeNull();
        expect(antiga.url).toBeNull();
    });

    it('D151: a aprovação da venda sai por push com o link do modal; a recusa não sai', async () => {
        const push = jest.spyOn(PushService, 'sendToUser').mockResolvedValue(undefined as any);
        const criado = await NotificacaoService.create({ usuarioId: vendedor.id, tipo: 'vendedor_autorizado', titulo: 'Cadastro de vendedor aprovado', refTipo: 'usuario_vendedor_autorizacao', refId: randomUUID(), dados: { evento: 'aprovada' } });
        await NotificacaoService.create({ usuarioId: vendedor.id, tipo: 'vendedor_autorizado', titulo: 'rejeitada', refTipo: 'usuario_vendedor_autorizacao', refId: randomUUID() });
        expect(push).toHaveBeenCalledTimes(1);
        expect((push.mock.calls[0] as any[])[1].url).toBe(`/mercado?aba=vendas&aviso=${criado!.id}&lente=eu`);
        push.mockRestore();
    });
});

describe('convite para um grupo (2026-12-26)', () => {
    it('chega ao celular e o toque abre Meus grupos, na lente pessoal', async () => {
        const push = jest.spyOn(PushService, 'sendToUser').mockResolvedValue(undefined as any);
        await NotificacaoService.create({ usuarioId: comprador.id, tipo: 'grupo_convite', titulo: 'Convite para o grupo Grupo Destino', refTipo: 'grupo_convite', refId: grupoId, grupoId, createdBy: vendedor.id });
        expect(push).toHaveBeenCalledTimes(1);
        expect((push.mock.calls[0] as any[])[0]).toBe(comprador.id);
        expect((push.mock.calls[0] as any[])[1].url).toBe('/grupos?lente=eu');
        push.mockRestore();
    });
});

describe('create + list — push e sino abrem a mesma tela na mesma lente', () => {
    it('push carimba a lente deduzida do pedido; a lista devolve lente/url/dados.grupo', async () => {
        const push = jest.spyOn(PushService, 'sendToUser').mockResolvedValue(undefined as any);
        // Emissor NÃO passa grupoId — a lente ainda sai certa, pelo pedido.
        const criada = await NotificacaoService.create({
            usuarioId: vendedor.id, tipo: 'comprovante_recebido', titulo: 'Comprovante enviado',
            refTipo: 'compra', refId: compraId, createdBy: comprador.id,
        });
        expect(criada).not.toBeNull();
        const chamada = push.mock.calls.find((c) => c[0] === vendedor.id && (c[1] as any).tipo === 'comprovante_recebido');
        expect(chamada).toBeDefined();
        expect((chamada![1] as any).url).toBe(`/mercado?venda=${compraId}&lente=${grupoId}`);

        const lista = await NotificacaoService.list(vendedor.id, {});
        const n = lista.find((x) => x.id === criada!.id)!;
        expect(n.lente).toBe(grupoId);
        expect(n.url).toBe(`/mercado?venda=${compraId}`);
        expect(n.dados?.grupo).toEqual({ id: grupoId, nome: 'Grupo Destino' });
        push.mockRestore();
    });
});
