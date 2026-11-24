import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { MensalidadeService, TOLERANCIA_DIAS } from '../../src/services/marketplace/mensalidadeService';

/**
 * Mensalidade de quem vende (D93):
 *  • o primeiro anúncio começa o mês de teste (uma vez só);
 *  • vencida dentro da tolerância não muda nada; depois dela, suspensa:
 *    não publica, sai da vitrine (`suspensos`) e não recebe pedido novo;
 *  • comprovante aguardando conferência segura a suspensão;
 *  • confirmar libera por mais 1 mês; pagar adiantado não perde dias;
 *  • cortesia de N meses, sem valor, guardando o preço de tabela;
 *  • o grupo da plataforma é isento; só a operadora mexe — e operadora é
 *    quem tem a permissão de PLATAFORMA mensalidades/gerenciar (2026-11-23),
 *    não quem cuida das finanças do grupo da plataforma;
 *  • aviso de vencimento 7 dias antes, ao cliente e à operadora, uma vez;
 *  • o painel soma quanto entrou e quanto entraria se todos pagassem.
 */
const EMAIL = (l: string) => `test-mens-${l}-${Date.now()}-${Math.random().toString(36).slice(2)}@example.com`;
const DIA = 24 * 3600 * 1000;

async function makeUser(label: string) {
    const u = await prisma.usuario.create({ data: { email: EMAIL(label), email_validado: true } });
    await prisma.usuarioNome.create({ data: { usuario_id: u.id, nome: label } });
    return u.id;
}
async function makeGrupo(criadorId: string, nome: string, pix: string | null = null) {
    const g = await prisma.grupo.create({ data: { created_by: criadorId, pix_key: pix, pix_key_type: pix ? 'email' : null } });
    await prisma.grupoNome.create({ data: { grupo_id: g.id, nome, created_by: criadorId } });
    return g.id;
}
async function makeImagem(userId: string) {
    return (await prisma.imagem.create({ data: { imagem_url: 'data:image/png;base64,AAAA', uploaded_by: userId, mime_type: 'image/png' } })).id;
}
/** Empurra o fim do período vigente para `dias` a partir de hoje (negativo = já venceu). */
async function vencerEm(alvo: { usuario_id?: string; grupo_id?: string }, dias: number) {
    const u = await prisma.mensalidade.findFirst({ where: alvo, orderBy: { valido_ate: 'desc' } });
    const ate = new Date(Date.now() + dias * DIA);
    await prisma.mensalidade.update({ where: { id: u!.id }, data: { valido_de: new Date(ate.getTime() - 30 * DIA), valido_ate: ate } });
}
const avisos = (usuarioId: string, tipo: string) => prisma.notificacao.count({ where: { usuario_id: usuarioId, tipo } });

describe('Mensalidade — teste, tolerância, suspensão, comprovante e cortesia', () => {
    let operadoraId: string; let anaId: string; let beaId: string; let gestoraId: string; let estranhaId: string;
    let plataformaId: string; let grupoId: string;
    const envAntes = process.env.GRUPO_PLATAFORMA_ID;

    beforeAll(async () => {
        [operadoraId, anaId, beaId, gestoraId, estranhaId] = await Promise.all(['operadora', 'ana', 'bea', 'gestora', 'estranha'].map(makeUser));
        plataformaId = await makeGrupo(operadoraId, 'Plataforma de Teste', 'pix@plataforma.example.com');
        grupoId = await makeGrupo(gestoraId, 'Grupo das Hortas');
        process.env.GRUPO_PLATAFORMA_ID = plataformaId;
    });
    afterAll(() => {
        if (envAntes === undefined) delete process.env.GRUPO_PLATAFORMA_ID; else process.env.GRUPO_PLATAFORMA_ID = envAntes;
    });

    it('operadora é quem tem a permissão de plataforma mensalidades/gerenciar — cuidar das finanças do grupo da plataforma não basta', async () => {
        // Criou o grupo da plataforma (tem financeiro/gerenciar nele): era a regra antiga, não vale mais.
        expect(await MensalidadeService.ehOperadora(operadoraId)).toBe(false);
        expect(await MensalidadeService.operadoras()).not.toContain(operadoraId);
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'mensalidades' } }),
            prisma.acesso.findUnique({ where: { acesso: 'gerenciar' } }),
        ]);
        const grant = await prisma.usuarioFuncionalidadeAcesso.create({
            data: { usuario_id: operadoraId, funcionalidade_id: f!.id, acesso_id: a!.id, granted_by: operadoraId },
        });
        expect(await MensalidadeService.ehOperadora(operadoraId)).toBe(true);
        expect(await MensalidadeService.operadoras()).toContain(operadoraId);
        expect(await MensalidadeService.ehOperadora(anaId)).toBe(false);
        // Permissão revogada deixa de valer; devolvida, volta.
        await prisma.usuarioFuncionalidadeAcesso.update({ where: { id: grant.id }, data: { deleted_at: new Date(), deleted_by: operadoraId } });
        expect(await MensalidadeService.ehOperadora(operadoraId)).toBe(false);
        await prisma.usuarioFuncionalidadeAcesso.update({ where: { id: grant.id }, data: { deleted_at: null, deleted_by: null } });
        expect(await MensalidadeService.ehOperadora(operadoraId)).toBe(true);
    });

    it('o primeiro anúncio começa o mês de teste, uma vez só, e avisa', async () => {
        expect((await MensalidadeService.statusDe({ usuarioId: anaId })).situacao).toBe('sem_uso');
        await MensalidadeService.exigirLiberada({ usuarioId: anaId });
        await MensalidadeService.exigirLiberada({ usuarioId: anaId });
        const linhas = await prisma.mensalidade.findMany({ where: { usuario_id: anaId } });
        expect(linhas).toHaveLength(1);
        expect(linhas[0].tipo).toBe('teste');
        const s = await MensalidadeService.statusDe({ usuarioId: anaId });
        expect(s.situacao).toBe('teste');
        expect(s.dias_restantes).toBeGreaterThanOrEqual(28);
        expect(await avisos(anaId, 'mensalidade_teste')).toBe(1);
    });

    it('em dia e longe do vencimento: o Pix fica escondido e o comprovante é recusado (evita pagamento por engano)', async () => {
        const r = await MensalidadeService.resumo({ usuarioId: anaId }, anaId);
        expect(r.pagamento).toMatchObject({ disponivel: false, em_dia: true, copia_cola: null, qr_code_base64: null });
        expect(r.pagamento!.motivo).toMatch(/Não há o que pagar agora/);
        await expect(MensalidadeService.enviarComprovante({ alvo: { usuarioId: anaId }, atorId: anaId, imagemId: await makeImagem(anaId) }))
            .rejects.toThrow(/Não há o que pagar agora/);
        // Quem ainda nem começou o teste também não vê Pix.
        expect((await MensalidadeService.resumo({ grupoId }, gestoraId)).pagamento).toMatchObject({ disponivel: false, em_dia: true });
    });

    it('a 7 dias do vencimento o Pix aparece; sem preço definido não há como pagar; com preço, sai para a chave do grupo da plataforma', async () => {
        await vencerEm({ usuario_id: anaId }, 5);
        const antes = await MensalidadeService.resumo({ usuarioId: anaId }, anaId);
        expect(antes.pagamento).toMatchObject({ disponivel: false, valor_centavos: null });
        await expect(MensalidadeService.enviarComprovante({ alvo: { usuarioId: anaId }, atorId: anaId, imagemId: await makeImagem(anaId) }))
            .rejects.toThrow(/ainda não foi definido/);

        await expect(MensalidadeService.definirPrecos(operadoraId, { usuarioCentavos: -1, grupoCentavos: 100 })).rejects.toThrow(/Preço inválido/);
        expect(await MensalidadeService.definirPrecos(operadoraId, { usuarioCentavos: 5000, grupoCentavos: 20000 }))
            .toEqual({ usuario_centavos: 5000, grupo_centavos: 20000 });
        const depois = await MensalidadeService.resumo({ usuarioId: anaId }, anaId);
        expect(depois.pagamento).toMatchObject({ disponivel: true, valor_centavos: 5000, recebedor: 'Plataforma de Teste' });
        expect(depois.pagamento!.copia_cola).toContain('pix@plataforma.example.com');
        expect(depois.pagamento!.copia_cola).toContain('50.00');
    });

    it('ninguém vê nem paga a mensalidade de outra pessoa ou de um grupo que não administra', async () => {
        await expect(MensalidadeService.resumo({ usuarioId: anaId }, estranhaId)).rejects.toThrow(/sua própria mensalidade/);
        await expect(MensalidadeService.resumo({ grupoId }, estranhaId)).rejects.toThrow(/permissão/);
        expect((await MensalidadeService.resumo({ grupoId }, gestoraId)).situacao).toBe('sem_uso');
    });

    it('vencida dentro da tolerância: nada muda; passada a tolerância: suspensa', async () => {
        await vencerEm({ usuario_id: anaId }, -1);
        expect((await MensalidadeService.statusDe({ usuarioId: anaId })).situacao).toBe('vencida');
        await expect(MensalidadeService.exigirLiberada({ usuarioId: anaId })).resolves.toBeUndefined();
        expect(await MensalidadeService.vendaSuspensa({ usuario_vendedor_id: anaId, grupo_vendedor_id: null })).toBe(false);

        await vencerEm({ usuario_id: anaId }, -(TOLERANCIA_DIAS + 1));
        expect((await MensalidadeService.statusDe({ usuarioId: anaId })).situacao).toBe('suspensa');
        await expect(MensalidadeService.exigirLiberada({ usuarioId: anaId })).rejects.toThrow(/Sua mensalidade venceu/);
        expect((await MensalidadeService.suspensos()).usuarios).toContain(anaId);
        expect(await MensalidadeService.vendaSuspensa({ usuario_vendedor_id: anaId, grupo_vendedor_id: null })).toBe(true);
        // Anúncio de GRUPO responde pelo grupo, não por quem produziu.
        expect(await MensalidadeService.vendaSuspensa({ usuario_vendedor_id: anaId, grupo_vendedor_id: grupoId })).toBe(false);
    });

    let comprovanteId: string;
    it('comprovante aguardando conferência segura a suspensão e avisa a operadora; só cabe um por vez', async () => {
        const c = await MensalidadeService.enviarComprovante({ alvo: { usuarioId: anaId }, atorId: anaId, imagemId: await makeImagem(anaId), observacao: 'paguei hoje' });
        comprovanteId = c.id;
        expect(c).toMatchObject({ status: 'pendente', valor_centavos: 5000 });
        expect((await MensalidadeService.statusDe({ usuarioId: anaId })).situacao).toBe('vencida');
        expect((await MensalidadeService.suspensos()).usuarios).not.toContain(anaId);
        await expect(MensalidadeService.exigirLiberada({ usuarioId: anaId })).resolves.toBeUndefined();
        expect(await avisos(operadoraId, 'mensalidade_comprovante_recebido')).toBe(1);
        // Aviso pessoal: administração não vive sob a lente de um grupo.
        const aviso = await prisma.notificacao.findFirst({ where: { usuario_id: operadoraId, tipo: 'mensalidade_comprovante_recebido' } });
        expect((aviso!.dados as any)?.grupo).toBeUndefined();
        expect(aviso!.corpo).toContain('na aba Mensalidades');
        await expect(MensalidadeService.enviarComprovante({ alvo: { usuarioId: anaId }, atorId: anaId, imagemId: await makeImagem(anaId) }))
            .rejects.toThrow(/aguardando conferência/);
        // O arquivo: a dona lê, a estranha não, a operadora lê pela rota dela.
        await expect(MensalidadeService.getComprovanteArquivo(comprovanteId, estranhaId, false)).rejects.toThrow();
        expect((await MensalidadeService.getComprovanteArquivo(comprovanteId, anaId, false)).contentType).toBe('image/png');
        expect((await MensalidadeService.getComprovanteArquivo(comprovanteId, operadoraId, true)).contentType).toBe('image/png');
    });

    it('recusar exige motivo, avisa a cliente e a suspensão volta', async () => {
        await expect(MensalidadeService.recusarComprovante(comprovanteId, operadoraId, '  ')).rejects.toThrow(/motivo/);
        const r = await MensalidadeService.recusarComprovante(comprovanteId, operadoraId, 'valor diferente do extrato');
        expect(r).toMatchObject({ status: 'recusado', motivo_recusa: 'valor diferente do extrato' });
        expect(await avisos(anaId, 'mensalidade_comprovante_recusado')).toBe(1);
        expect((await MensalidadeService.statusDe({ usuarioId: anaId })).situacao).toBe('suspensa');
        await expect(MensalidadeService.confirmarComprovante(comprovanteId, operadoraId)).rejects.toThrow(/já foi recusado/);
    });

    it('confirmar libera por mais 1 mês a partir de hoje, pelo valor da tabela, e não vale duas vezes', async () => {
        const c = await MensalidadeService.enviarComprovante({ alvo: { usuarioId: anaId }, atorId: anaId, imagemId: await makeImagem(anaId) });
        const { periodo } = await MensalidadeService.confirmarComprovante(c.id, operadoraId);
        expect(periodo).toMatchObject({ tipo: 'paga', meses: 1, valor_centavos: 5000, valor_tabela_centavos: 5000 });
        expect(Math.abs(periodo.valido_de.getTime() - Date.now())).toBeLessThan(60_000);
        const s = await MensalidadeService.statusDe({ usuarioId: anaId });
        expect(s.situacao).toBe('ativa');
        expect(s.dias_restantes).toBeGreaterThanOrEqual(28);
        expect((await MensalidadeService.suspensos()).usuarios).not.toContain(anaId);
        expect(await avisos(anaId, 'mensalidade_registrada')).toBe(1);
        await expect(MensalidadeService.confirmarComprovante(c.id, operadoraId)).rejects.toThrow(/já foi confirmado/);
        expect(await prisma.mensalidade.count({ where: { usuario_id: anaId, tipo: 'paga' } })).toBe(1);
    });

    it('pagar na última semana não perde dias: o mês novo começa onde o vigente termina', async () => {
        await vencerEm({ usuario_id: anaId }, 4);
        const vigente = await prisma.mensalidade.findFirst({ where: { usuario_id: anaId }, orderBy: { valido_ate: 'desc' } });
        const c = await MensalidadeService.enviarComprovante({ alvo: { usuarioId: anaId }, atorId: anaId, imagemId: await makeImagem(anaId) });
        const { periodo } = await MensalidadeService.confirmarComprovante(c.id, operadoraId);
        expect(periodo.valido_de.getTime()).toBe(vigente!.valido_ate.getTime());
        expect((await MensalidadeService.statusDe({ usuarioId: anaId })).dias_restantes).toBeGreaterThanOrEqual(31);
    });

    it('cortesia: de 1 a 12 meses, sem valor, guardando o preço de tabela; vale para grupo', async () => {
        await expect(MensalidadeService.concederCortesia(operadoraId, { grupoId }, 13)).rejects.toThrow(/Meses/);
        const row = await MensalidadeService.concederCortesia(operadoraId, { grupoId }, 3, 'grupo piloto');
        expect(row).toMatchObject({ tipo: 'cortesia', meses: 3, valor_centavos: 0, valor_tabela_centavos: 60000, motivo: 'grupo piloto' });
        const s = await MensalidadeService.statusDe({ grupoId });
        expect(s.situacao).toBe('cortesia');
        expect(s.dias_restantes).toBeGreaterThanOrEqual(88);
        expect(await avisos(gestoraId, 'mensalidade_registrada')).toBe(1);
    });

    it('o grupo da plataforma é isento: não entra em teste, não paga, não recebe cortesia', async () => {
        await MensalidadeService.exigirLiberada({ grupoId: plataformaId });
        expect(await prisma.mensalidade.count({ where: { grupo_id: plataformaId } })).toBe(0);
        expect((await MensalidadeService.statusDe({ grupoId: plataformaId })).situacao).toBe('isenta');
        await expect(MensalidadeService.concederCortesia(operadoraId, { grupoId: plataformaId }, 1)).rejects.toThrow(/isento/);
    });

    it('7 dias antes do vencimento: avisa a cliente e a operadora, uma vez só por período', async () => {
        await MensalidadeService.exigirLiberada({ usuarioId: beaId }); // mês de teste da Bea
        await vencerEm({ usuario_id: beaId }, 5);
        await MensalidadeService.avisarVencimentos();
        await MensalidadeService.avisarVencimentos();
        expect(await avisos(beaId, 'mensalidade_vence')).toBe(1);
        const daOperadora = await prisma.notificacao.findMany({ where: { usuario_id: operadoraId, tipo: 'mensalidade_vence_operadora' } });
        expect(daOperadora).toHaveLength(1);
        expect(daOperadora[0].titulo).toMatch(/bea vence em 5 dias/);
        // Venceu: aviso de tolerância; passou a tolerância: aviso de suspensão.
        await vencerEm({ usuario_id: beaId }, -1);
        await MensalidadeService.avisarVencimentos();
        await MensalidadeService.avisarVencimentos();
        expect(await avisos(beaId, 'mensalidade_vencida')).toBe(1);
        await vencerEm({ usuario_id: beaId }, -(TOLERANCIA_DIAS + 1));
        await MensalidadeService.avisarVencimentos();
        expect(await avisos(beaId, 'mensalidade_suspensa')).toBe(1);
    });

    it('o painel da operadora faz as contas: recebido, dispensado e quanto entraria se todos pagassem', async () => {
        const p = await MensalidadeService.painel();
        const meu = (id: string) => p.clientes.find((c) => c.alvo.id === id);
        expect(meu(anaId)).toMatchObject({ situacao: 'ativa', preco_centavos: 5000 });
        expect(meu(beaId)).toMatchObject({ situacao: 'suspensa' });
        expect(meu(grupoId)).toMatchObject({ situacao: 'cortesia', preco_centavos: 20000, alvo: { tipo: 'grupo', nome: 'Grupo das Hortas' } });
        expect(meu(plataformaId)).toBeUndefined();
        // Outras suítes podem ter deixado clientes no banco: confere pelo que esta criou.
        const destes = p.clientes.filter((c) => [anaId, beaId, grupoId].includes(c.alvo.id));
        const deHoje = destes.filter((c) => c.situacao !== 'suspensa');
        expect(deHoje.reduce((t, c) => t + (c.preco_centavos ?? 0), 0)).toBe(25000);
        expect(p.resumo.potencial_mensal_centavos).toBeGreaterThanOrEqual(25000);
        expect(p.resumo.pagantes_mensal_centavos).toBeGreaterThanOrEqual(5000);
        expect(p.resumo.recebido_total_centavos).toBeGreaterThanOrEqual(10000);
        const mes = p.meses[0];
        expect(mes.recebido_centavos).toBeGreaterThanOrEqual(10000);
        expect(mes.pagamentos).toBeGreaterThanOrEqual(2);
        expect(mes.cortesia_centavos).toBeGreaterThanOrEqual(60000);
        // Os comprovantes não vêm mais no painel: só as contagens.
        expect((p as any).comprovantes).toBeUndefined();
        expect(p.comprovantes_conferidos).toBeGreaterThanOrEqual(3);
        expect(p.comprovantes_pendentes).toBeGreaterThanOrEqual(0);
    });

    it('comprovantes chegam em páginas: conferidos do mais recente, fila do mais antigo, nunca mais de 50 por vez', async () => {
        const p1 = await MensalidadeService.listarComprovantes({ status: 'conferidos', pagina: 1, porPagina: 2 });
        expect(p1.itens).toHaveLength(2);
        expect(p1).toMatchObject({ pagina: 1, por_pagina: 2 });
        expect(p1.total).toBeGreaterThanOrEqual(3);
        expect(p1.paginas).toBe(Math.ceil(p1.total / 2));
        expect(p1.itens[0].decidido_em!.getTime()).toBeGreaterThanOrEqual(p1.itens[1].decidido_em!.getTime());
        expect(p1.itens[0]).toMatchObject({ alvo: { tipo: 'usuario' }, is_pdf: false });
        expect(p1.itens.every((c) => c.status !== 'pendente')).toBe(true);
        const p2 = await MensalidadeService.listarComprovantes({ status: 'conferidos', pagina: 2, porPagina: 2 });
        expect(p2.itens.length).toBeGreaterThanOrEqual(1);
        expect(p2.itens.map((c) => c.id)).not.toContain(p1.itens[0].id);
        // Página além do fim cai na última; tamanho absurdo é limitado a 50.
        expect((await MensalidadeService.listarComprovantes({ status: 'conferidos', pagina: 9999, porPagina: 2 })).pagina).toBe(p1.paginas);
        expect((await MensalidadeService.listarComprovantes({ status: 'conferidos', porPagina: 100000 })).por_pagina).toBe(50);

        // A fila: um comprovante novo da Bea aparece em `pendente`, e não em `conferidos`.
        await vencerEm({ usuario_id: beaId }, -1);
        const novo = await MensalidadeService.enviarComprovante({ alvo: { usuarioId: beaId }, atorId: beaId, imagemId: await makeImagem(beaId) });
        const fila = await MensalidadeService.listarComprovantes({ status: 'pendente', porPagina: 50 });
        expect(fila.itens.map((c) => c.id)).toContain(novo.id);
        expect(fila.itens.every((c) => c.status === 'pendente')).toBe(true);
        expect(fila.itens.find((c) => c.id === novo.id)).toMatchObject({ alvo: { id: beaId, nome: 'bea' }, enviado_por: 'bea' });

        // O histórico de UM cliente traz os períodos e os comprovantes dele, e só dele.
        const h = await MensalidadeService.historico({ usuarioId: anaId });
        expect(h.periodos.length).toBeGreaterThanOrEqual(3);
        expect(h.comprovantes).toHaveLength(3);
        expect(h.comprovantes.every((c) => c.alvo.id === anaId)).toBe(true);
    });

    it('cada mensalidade paga vira um ganho no card "Mensalidades" das Finanças do grupo da plataforma, uma vez só', async () => {
        const doLivro = () => prisma.atividadeFinanceira.findMany({
            where: { grupo_id: plataformaId, deleted: false }, orderBy: { created_at: 'asc' },
            select: { tipo: true, nome: true, valor: true, chave_envio: true, atividade_avulsa_id: true, created_by: true },
        });
        // Os dois pagamentos da Ana já entraram na hora da confirmação.
        const antes = await doLivro();
        expect(antes).toHaveLength(2);
        expect(antes.every((l) => l.tipo === 'ganho' && Number(l.valor) === 50 && l.nome === 'Mensalidade de ana' && l.created_by === operadoraId)).toBe(true);
        const card = await prisma.atividadeAvulsa.findUnique({ where: { id: antes[0].atividade_avulsa_id! }, select: { nome: true, grupo_id: true } });
        expect(card).toEqual({ nome: 'Mensalidades', grupo_id: plataformaId });
        expect(antes[1].atividade_avulsa_id).toBe(antes[0].atividade_avulsa_id);
        // Cortesia e teste não entram; recusado também não.
        const confirmados = await prisma.mensalidadeComprovante.findMany({ where: { status: 'confirmado', usuario_id: anaId }, select: { id: true } });
        expect(antes.map((l) => l.chave_envio).sort()).toEqual(confirmados.map((c) => c.id).sort());

        // A varredura não duplica; e repõe um lançamento que tenha faltado.
        expect(await MensalidadeService.contabilizarPagos()).toBe(0);
        await prisma.atividadeFinanceira.deleteMany({ where: { chave_envio: antes[1].chave_envio } });
        expect(await MensalidadeService.contabilizarPagos()).toBe(1);
        expect(await MensalidadeService.contabilizarPagos()).toBe(0);
        expect(await doLivro()).toHaveLength(2);
    });

    it('quem já vende e não tem período entra no mês de teste pela varredura', async () => {
        const caioId = await makeUser('caio');
        await prisma.produtoVenda.create({ data: { usuario_vendedor_id: caioId, ativo: true } });
        await MensalidadeService.iniciarTestesDeQuemJaVende();
        await MensalidadeService.iniciarTestesDeQuemJaVende();
        expect(await prisma.mensalidade.count({ where: { usuario_id: caioId, tipo: 'teste' } })).toBe(1);
    });
});
