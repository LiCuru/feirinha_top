// O que todas as partes do pedido usam: quem pode fazer o quê, os avisos,
// a história do pedido (eventos e mudança de etapa) e as constantes de etapa.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { somenteDigitos } from '../fiscal/documentos';
import { AccessGrantService } from '../security/accessGrantService';
import { NotificacaoService } from './notificacaoService';
import { FreteService, FreteMetodo } from './freteService';
import { DonoConta } from './melhorEnvioService';
import { GrupoAuthService } from '../grupo/grupoAuthService';

// ── About this service ──────────────────────────────────────────────────────
// Phase A multi-variant marketplace. The buyer transacts on a variant
// (produto_unidade_tipo), not on the listing. Stock is claimed per variant
// via SELECT … FOR UPDATE SKIP LOCKED on produto_unidade, which makes
// concurrent buyers race-safe without per-listing serialization.
//
// State machine on each pack (produto_unidade):
//   disponivel ──claim──► reservado ──paid──► vendido ──refund──► devolvido
//                            │
//                            ├──unpaid order expires──► disponivel (expirarPedidosNaoPagos)
//                            └──cancel/refund-while-reservado──► disponivel

export class CompraBase {

    /**
     * D55 — no modo manual o CARRINHO segura o pedido até o comprovante.
     * "Reserva aberta" é o pedido `pending` de Pix manual sem nenhum
     * comprovante: para o comprador ele ainda é carrinho (as linhas ficam lá),
     * e é ele que "Finalizar com PIX" reaproveita (linhas iguais) ou substitui
     * (linhas mudaram). As unidades continuam reservadas — é o que impede
     * outro comprador de levar o estoque enquanto este paga.
     */
    static reservaAbertaWhere(userId: string): Prisma.CompraWhereInput {
        return { usuario_comprador_id: userId, ...CompraBase.reservaAbertaSemCompradorWhere() };
    }
    /** A mesma reserva aberta, de qualquer comprador (para as listas de quem vende). */
    static reservaAbertaSemCompradorWhere(): Prisma.CompraWhereInput {
        return {
            status: 'pending',
            pagamento: { is: { split_mode: 'manual', pix_status: 'pending', comprovantes: { none: {} } } },
        };
    }

    /**
     * Tira do carrinho do comprador as linhas que viraram pedido de verdade.
     * No modo PSP isso acontece na transação do checkout; no manual (D55) só
     * quando o comprovante entra ou o vendedor dá a baixa — antes disso o
     * pedido "mora" no carrinho.
     */
    static async tirarDoCarrinho(
        db: { carrinhoItem: { deleteMany: (args: any) => Promise<unknown> } },
        compradorId: string,
        tipoIds: string[],
    ): Promise<void> {
        if (tipoIds.length === 0) return;
        await db.carrinhoItem.deleteMany({
            where: { usuario_id: compradorId, produto_unidade_tipo_id: { in: tipoIds } },
        });
    }

    /**
     * Moderação (moderacao/gerenciar) ou segurança (seguranca/gerenciar|
     * visualizar) — os únicos terceiros que abrem o comprovante de um pedido
     * alheio, com registro em admin_action_log (finalidade: analisar
     * denúncia). Resolve os ids por nome, como adminAuth.
     */
    // Os ids do catálogo (funcionalidade, acesso) não mudam com o servidor de
    // pé: lidos uma vez, em vez de quatro consultas a cada download de
    // comprovante. Se a leitura falhar, a próxima chamada tenta de novo.
    private static idsModeracaoSeguranca: Promise<Array<{ id: string } | null>> | null = null;
    static async ehModeracaoOuSeguranca(userId: string): Promise<boolean> {
        CompraBase.idsModeracaoSeguranca ??= Promise.all([
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prisma.funcionalidade.findUnique({ where: { funcionalidade: 'seguranca' }, select: { id: true } }),
            prisma.acesso.findUnique({ where: { acesso: 'gerenciar' }, select: { id: true } }),
            prisma.acesso.findUnique({ where: { acesso: 'visualizar' }, select: { id: true } }),
        ]).catch((e) => { CompraBase.idsModeracaoSeguranca = null; throw e; });
        const [moderacao, seguranca, gerenciar, visualizar] = await CompraBase.idsModeracaoSeguranca;
        const pares: Array<[{ id: string } | null, { id: string } | null]> = [[moderacao, gerenciar], [seguranca, gerenciar], [seguranca, visualizar]];
        for (const [f, a] of pares) {
            if (f && a && (await AccessGrantService.userHasAccess(userId, f.id, a.id))) return true;
        }
        return false;
    }

    /** Pedido ENCERRADO: não muda mais sozinho nem pede ação de ninguém. */
    static readonly STATUS_ENCERRADO = ['entregue', 'cancelado', 'reembolsado'];

    /** Paid orders still awaiting their hand-off to the buyer. */
    static readonly AGUARDANDO_ENTREGA = ['pago', 'separado', 'conferido'];

    /**
     * De quais estados cada etapa do workflow do vendedor pode partir. Tudo
     * exige pedido PAGO; nada parte de 'entregue' (a entrega não se desfaz nem
     * se repete) nem de 'pending'. Conferida por `transicionar`.
     */
    private static readonly ORIGENS_DA_ETAPA: Record<string, readonly string[]> = {
        separar:  ['pago'],
        conferir: ['pago', 'separado'],
        entregar: ['pago', 'separado', 'conferido'],
        reverter: ['separado', 'conferido'],
    };

    /** Funcionalidade que autoriza o hand-off de cada método de entrega. */
    static readonly ENTREGA_FUNCIONALIDADE: Record<FreteMetodo, string> = {
        local: 'entrega_local',
        correios: 'entrega_correios',
        retirada: 'entrega_retirada',
    };

    /**
     * Append one row to compra_status_evento. Takes a Prisma client OR a
     * transaction client (structural type) so callers can log inside the same
     * tx that mutates the order. `atorId` NULL = a system/webhook event.
     */
    static async logEvento(
        db: { compraStatusEvento: { create: (args: any) => Promise<unknown> } },
        compraId: string, deStatus: string | null, paraStatus: string,
        acao: string, atorId: string | null, nota: string | null = null,
        imagemId: string | null = null, atorGrupoId: string | null = null,
    ): Promise<void> {
        await db.compraStatusEvento.create({
            data: { compra_id: compraId, de_status: deStatus, para_status: paraStatus, acao, ator_id: atorId, ator_grupo_id: atorGrupoId, nota, imagem_id: imagemId },
        });
    }

    /**
     * Update compra.status (the cache) and append the matching audit event in one
     * transaction. Reads the current status inside the tx so the event's
     * de_status is accurate. Used by the simple status transitions.
     */
    static async transicionar(
        id: string, paraStatus: string, acao: string, atorId: string | null, nota: string | null = null,
        imagemId: string | null = null, atorGrupoId: string | null = null,
        // O que precisa ser gravado JUNTO com a etapa: ou tudo entra, ou nada.
        junto?: (tx: Prisma.TransactionClient) => Promise<void>,
    ): Promise<void> {
        await prisma.$transaction(async (tx) => {
            const cur = await tx.compra.findUnique({ where: { id }, select: { status: true } });
            if (!cur) throw new NotFoundError('Pedido');
            // Estados terminais/disputa não aceitam os passos do workflow do
            // vendedor: marcarEntregue num pedido com devolução solicitada
            // apagaria a solicitação silenciosamente.
            const TRAVADOS = ['cancelado', 'reembolsado', 'devolucao_solicitada'];
            const ACOES_DE_DEVOLUCAO = ['solicitar_devolucao', 'aceitar_devolucao'];
            if (TRAVADOS.includes(cur.status) && !ACOES_DE_DEVOLUCAO.includes(acao)) {
                throw new ValidationError(`Pedido está "${cur.status}" — etapa não pode ser alterada`);
            }
            // Cada passo do vendedor só parte dos estados de onde faz sentido
            // (lido AQUI, dentro da transação). Sem esta tabela qualquer salto
            // era aceito: "separar" um pedido já entregue o tirava de
            // 'entregue' e abria o cancelamento de um pedido pago; "entregar"
            // de novo trocava quem recebe o repasse do frete; "entregar" um
            // pedido não pago o dava por entregue.
            const origens = CompraBase.ORIGENS_DA_ETAPA[acao];
            if (origens && !origens.includes(cur.status)) {
                throw new ValidationError(`Pedido está "${cur.status}" — esta etapa não se aplica`);
            }
            // Só grava se o pedido AINDA está no status que acabamos de ler.
            // Sem a condição, dois toques simultâneos em "marcar entregue"
            // gravavam duas vezes, e uma etapa lida antes de um reembolso
            // escrevia por cima de 'reembolsado'.
            const { count } = await tx.compra.updateMany({ where: { id, status: cur.status }, data: { status: paraStatus } });
            if (count === 0) throw new ValidationError('O pedido mudou de etapa agora há pouco — atualize a tela e confira');
            await CompraBase.logEvento(tx, id, cur.status, paraStatus, acao, atorId, nota, imagemId, atorGrupoId);
            if (junto) await junto(tx);
        });
    }

    /** Operador da plataforma (grant moderacao/gerenciar). */
    static async isOperador(userId: string): Promise<boolean> {
        const [f, a] = await Promise.all([
            prisma.funcionalidade.findFirst({ where: { funcionalidade: 'moderacao' }, select: { id: true } }),
            prisma.acesso.findFirst({ where: { acesso: 'gerenciar' }, select: { id: true } }),
        ]);
        if (!f || !a) return false;
        return AccessGrantService.userHasAccess(userId, f.id, a.id);
    }

    /**
     * Quem age como COMPRADOR de um pedido: a pessoa que comprou, ou — em
     * compra em nome de grupo — membro com `compras/<nivel>` no grupo
     * comprador (`visualizar` lê; `gerenciar` age).
     */
    static async podeAtuarComoComprador(
        c: { usuario_comprador_id: string; grupo_comprador_id: string | null },
        userId: string,
        nivel: 'visualizar' | 'gerenciar',
    ): Promise<boolean> {
        if (c.usuario_comprador_id === userId && !c.grupo_comprador_id) return true;
        if (c.grupo_comprador_id) {
            if (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_comprador_id, 'compras', nivel)) return true;
            // Quem clicou sempre pode LER a própria compra.
            if (nivel === 'visualizar' && c.usuario_comprador_id === userId) return true;
        }
        return false;
    }

    static async assertPodeAtuarComoComprador(
        c: { usuario_comprador_id: string; grupo_comprador_id: string | null },
        userId: string,
        nivel: 'visualizar' | 'gerenciar',
    ): Promise<void> {
        if (!(await CompraBase.podeAtuarComoComprador(c, userId, nivel))) {
            throw new ForbiddenError(
                c.grupo_comprador_id
                    ? (nivel === 'gerenciar' ? 'Você não tem permissão para agir nas compras deste grupo' : 'Você não tem acesso às compras deste grupo')
                    : 'Apenas o comprador pode fazer isso',
            );
        }
    }

    /**
     * Notifica o lado COMPRADOR: a pessoa que comprou e, em compra em nome de
     * grupo, os membros com `compras/gerenciar` (dedupe).
     */
    static async notifyBuyers(compraId: string, actorId: string, tipo: string, titulo: string, corpo: string): Promise<void> {
        const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { usuario_comprador_id: true, grupo_comprador_id: true } });
        if (!c) return;
        const alvos = new Set<string>([c.usuario_comprador_id]);
        if (c.grupo_comprador_id) {
            for (const id of await GrupoAuthService.usuariosComGrant(c.grupo_comprador_id, 'compras', 'gerenciar')) alvos.add(id);
        }
        // Compra em nome de grupo: o aviso é sobre a compra do grupo — rotula
        // todos os destinatários (inclusive quem clicou) com o grupo.
        for (const alvo of alvos) await CompraBase.notify(alvo, actorId, tipo, titulo, corpo, compraId, c.grupo_comprador_id ?? null);
    }

    /** Estados de onde o pedido não se cancela mais (sai por reembolso/devolução, ou já acabou). */
    static readonly STATUS_NAO_CANCELAVEL = ['pago', 'paid', 'entregue', 'cancelado', 'reembolsado', 'devolucao_solicitada'] as const;

    /** Comprovante (imagem/PDF privado) precisa existir e ser de quem anexa. */
    static async validarImagemComprovante(imagemId: string, userId: string) {
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(imagemId)) {
            throw new ValidationError('imagem_id inválido');
        }
        const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
        if (!img || img.deleted || img.uploaded_by !== userId) {
            throw new ValidationError('Comprovante inválido — envie o arquivo pela sua conta e tente de novo');
        }
    }

    /** Identificador Pix (E2E): E + ISPB(8) + AAAAMMDDhhmm(12) + 11 alfanuméricos. */
    private static readonly E2E_RE = /^E\d{8}\d{12}[A-Za-z0-9]{11}$/;

    /**
     * E2E informado junto com o comprovante do reembolso. Opcional (parte do
     * público não acha o E2E no app do banco — exigir travaria reembolsos
     * honestos); quando vem, precisa ter formato de Pix e ser inédito: o
     * mesmo identificador reaproveitado em outro pedido — como reembolso ou
     * como pagamento original — é o sinal barato de comprovante reciclado.
     * O servidor não verifica a transferência; é o comprador quem confere
     * o E2E no extrato.
     */
    /**
     * Reserva o E2E no registro único (pix_e2e_usado), dentro da transação que
     * grava o comprovante. A busca de "inédito" em normalizarE2e é feita antes
     * e fora da transação: duas requisições juntas passavam as duas. Aqui a
     * chave primária decide. O mesmo pedido reenviando o próprio E2E na mesma
     * perna passa; qualquer outro uso é recusado.
     */
    static async reservarE2e(tx: Prisma.TransactionClient, e2e: string | null, compraId: string, perna: 'pagamento' | 'reembolso'): Promise<void> {
        if (!e2e) return;
        await tx.$executeRaw`INSERT INTO pix_e2e_usado (e2e_id, compra_id, perna) VALUES (${e2e}, ${compraId}::uuid, ${perna}) ON CONFLICT (e2e_id) DO NOTHING`;
        const [dono] = await tx.$queryRaw<{ compra_id: string; perna: string }[]>`SELECT compra_id::text AS compra_id, perna FROM pix_e2e_usado WHERE e2e_id = ${e2e}`;
        if (!dono || dono.compra_id !== compraId || dono.perna !== perna) {
            throw new ValidationError('Este identificador Pix já foi usado em outro pedido');
        }
    }

    static async normalizarE2eReembolso(raw: string | null | undefined, compraId: string): Promise<string | null> {
        return CompraBase.normalizarE2e(raw, { compraId, reembolsoDe: compraId });
    }

    /**
     * Régua única do E2E nas duas pernas (pagamento do comprador, D37, e
     * reembolso do vendedor, D36): formato de Pix e inédito em QUALQUER
     * lugar — comprovante de pagamento de qualquer pedido, reembolso de outro
     * pedido, ou end_to_end_id de cobrança via PSP. `reembolsoDe` isenta o
     * próprio pedido no reembolso (reenvio com o mesmo E2E é legítimo).
     */
    static async normalizarE2e(raw: string | null | undefined, ctx: { compraId: string; reembolsoDe?: string }): Promise<string | null> {
        const e2e = (raw ?? '').trim().toUpperCase();
        if (!e2e) return null;
        if (!CompraBase.E2E_RE.test(e2e)) throw new ValidationError('Identificador Pix (E2E) inválido — confira no comprovante: começa com E e tem 32 caracteres');
        const [reembolso, pagamento, comprovante] = await Promise.all([
            prisma.compra.findFirst({ where: { reembolso_e2e_id: e2e, ...(ctx.reembolsoDe ? { id: { not: ctx.reembolsoDe } } : {}) }, select: { id: true } }),
            prisma.pagamentoPix.findFirst({ where: { end_to_end_id: e2e }, select: { id: true } }),
            prisma.pagamentoPixComprovante.findFirst({ where: { e2e_id: e2e }, select: { id: true } }),
        ]);
        if (reembolso || pagamento || comprovante) throw new ValidationError('Este identificador Pix já foi usado em outro pedido');
        return e2e;
    }


    static async notify(
        recipientId: string | null | undefined,
        actorId: string | null,
        tipo: string,
        titulo: string,
        corpo: string,
        compraId: string,
        grupoId: string | null = null,
    ): Promise<void> {
        if (!recipientId) return;
        await NotificacaoService.emit({
            usuarioId: recipientId, tipo, titulo, corpo, refTipo: 'compra', refId: compraId, createdBy: actorId, grupoId,
        });
    }

    /**
     * Quem age como "vendedor" de um pedido:
     *   • o vendedor de registro (usuario_vendedor_id) — vendas pessoais e
     *     vendas de grupo com um único produtor;
     *   • numa venda GRUPO-BRANDED (grupo_vendedor_id set — inclusive as
     *     multi-produtor, onde usuario_vendedor_id é NULL): qualquer produtor
     *     de um item do pedido, ou qualquer membro com o grant
     *     `produtos / gerenciar` no grupo (é o grupo quem organiza a entrega).
     */
    static async isSellerParty(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null },
        userId: string,
    ): Promise<boolean> {
        if (c.usuario_vendedor_id === userId) return true;
        if (!c.grupo_vendedor_id) return false;
        if (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, 'produtos', 'gerenciar')) return true;
        const item = await prisma.compraProduto.findFirst({
            where: { compra_id: c.id, tipo: { produto: { usuario_vendedor_id: userId } } },
            select: { id: true },
        });
        return !!item;
    }

    /**
     * ALT-5 (decidida em 2026-12-12): quem mexe na BAIXA do Pix manual —
     * confirmar que o dinheiro chegou, dizer que o comprovante não confere,
     * desfazer uma baixa.
     *   • venda PESSOAL: quem vende (a conta é dela);
     *   • venda de GRUPO: só quem tem `financeiro / gerenciar` no grupo —
     *     quem cuida do caixa e vê o extrato da conta do grupo. Antes
     *     bastava `produtos / gerenciar` (quem cadastra anúncio), e quem
     *     cadastra produto não é necessariamente quem vê a conta: "duas
     *     pessoas para mexer com dinheiro". Ser a produtora de um item
     *     também não basta. Criadora do grupo e `perfil / gerenciar` passam,
     *     como em todo grant (GrupoAuthService.hasGrupoGrant).
     * A trava "quem comprou não confirma o próprio pagamento" continua em
     * confirmarPagamento e vale para qualquer pessoa, com ou sem o grant.
     */
    static async assertPodeMexerNaBaixa(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null },
        userId: string,
    ): Promise<void> {
        if (!c.grupo_vendedor_id) {
            if (!(await CompraBase.isSellerParty(c, userId))) throw new ForbiddenError('Só quem vende (o vendedor do pedido) pode confirmar ou recusar o pagamento');
            return;
        }
        if (!(await GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, 'financeiro', 'gerenciar'))) {
            throw new ForbiddenError('Numa venda do grupo, quem confirma ou recusa o Pix é quem cuida do financeiro do grupo');
        }
    }

    static async assertSeller(id: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await CompraBase.isSellerParty(c, userId))) {
            throw new ForbiddenError('Apenas o vendedor pode atualizar o pedido');
        }
    }

    /**
     * Quem pode dar o hand-off (marcar entregue) de um pedido: qualquer
     * seller party, ou — numa venda de grupo — o titular do grant
     * `entrega_<metodo> / entregar` correspondente ao frete da compra
     * (gerenciar implica entregar; ver GrupoAuthService.hasGrupoGrant).
     * Os demais passos do workflow (separar/conferir/reverter) continuam
     * exclusivos do vendedor — entregar é a única responsabilidade delegada.
     */
    static async podeEntregar(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null; frete_metodo: string | null },
        userId: string,
    ): Promise<boolean> {
        if (await CompraBase.isSellerParty(c, userId)) return true;
        if (!c.grupo_vendedor_id || !c.frete_metodo) return false;
        const func = CompraBase.ENTREGA_FUNCIONALIDADE[c.frete_metodo as FreteMetodo];
        if (!func) return false;
        return GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, func, 'entregar');
    }

    /**
     * Quem vê os detalhes de uma entrega (ex.: o recibo da postagem): quem
     * pode dar a baixa dela, ou — numa venda de grupo — quem tem `gerenciar`
     * em qualquer tipo de entrega, o mesmo gate do Histórico de entregas
     * (gerenciar entrega na cidade mostra o histórico dos Correios também).
     */
    static async podeVerEntrega(
        c: { id: string; usuario_vendedor_id: string | null; grupo_vendedor_id: string | null; frete_metodo: string | null },
        userId: string,
    ): Promise<boolean> {
        if (await CompraBase.podeEntregar(c, userId)) return true;
        if (!c.grupo_vendedor_id) return false;
        for (const func of Object.values(CompraBase.ENTREGA_FUNCIONALIDADE)) {
            if (await GrupoAuthService.hasGrupoGrant(userId, c.grupo_vendedor_id, func, 'gerenciar')) return true;
        }
        return false;
    }

    // ── Etiqueta do Melhor Envio (2026-11-29) ────────────────────────────────
    //
    // Pedido com despacho por transportadora (`frete_metodo = 'correios'`) de
    // um vendedor/grupo com a conta do Melhor Envio conectada: quem pode dar a
    // baixa compra a etiqueta pelo pedido. Sai do saldo da conta conectada (a
    // do grupo, numa venda de grupo); o valor vira o `frete_custo_real`.

    /** A conta do Melhor Envio que responde por um pedido: a do grupo (venda de grupo) ou a de quem vende. */
    static donoMelhorEnvio(c: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null }): DonoConta | null {
        if (c.grupo_vendedor_id) return { grupoId: c.grupo_vendedor_id };
        if (c.usuario_vendedor_id) return { usuarioId: c.usuario_vendedor_id };
        return null;
    }

    /** Quem vende (grupo ou pessoa): nome, contato, documento e o endereço de onde o pedido sai. */
    static async dadosDeQuemVende(c: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null }) {
        const sel = { cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true } as const;
        if (c.grupo_vendedor_id) {
            const grupoId = c.grupo_vendedor_id;
            const [g, nome, zap, ends] = await Promise.all([
                prisma.grupo.findUnique({ where: { id: grupoId }, select: { cnpj: true, razao_social: true, inscricao_estadual: true } }),
                prisma.grupoNome.findFirst({ where: { grupo_id: grupoId }, orderBy: { created_at: 'desc' }, select: { nome: true } }),
                prisma.grupoWhatsapp.findFirst({ where: { grupo_id: grupoId, deleted_at: null }, orderBy: { added_at: 'desc' }, select: { whatsapp_number: true } }),
                prisma.grupoEndereco.findMany({ where: { grupo_id: grupoId, deleted: false }, orderBy: [{ principal: 'desc' }, { created_at: 'desc' }], take: 1, include: { endereco: { select: sel } } }),
            ]);
            return {
                quem: 'do grupo', grupo: true,
                base: {
                    nome: g?.razao_social ?? nome?.nome ?? null, telefone: zap?.whatsapp_number ?? null,
                    cpf: null as string | null, cnpj: somenteDigitos(g?.cnpj ?? '') || null, inscricaoEstadual: g?.inscricao_estadual ?? null,
                },
                // Na rua, o nome que o motoboy procura é o do grupo, não a razão social.
                nomeDeBalcao: nome?.nome ?? g?.razao_social ?? null,
                endereco: ends[0]?.endereco ?? null,
            };
        }
        const usuarioId = c.usuario_vendedor_id as string;
        const [u, nome, zap, eventos] = await Promise.all([
            prisma.usuario.findUnique({ where: { id: usuarioId }, select: { cpf: true, cnpj: true, razao_social: true, inscricao_estadual: true } }),
            prisma.usuarioNome.findFirst({ where: { usuario_id: usuarioId }, orderBy: { timestamp: 'desc' }, select: { nome: true } }),
            prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: usuarioId, deleted_at: null }, orderBy: { added_at: 'desc' }, select: { whatsapp_number: true } }),
            prisma.usuarioEndereco.findMany({ where: { usuario_id: usuarioId }, orderBy: { timestamp: 'desc' }, include: { endereco: { select: sel } } }),
        ]);
        // Mesmo critério do FreteService: o endereço atual é o do evento mais
        // recente que não é DELETE.
        const vistos = new Set<string>();
        let origem: (typeof eventos)[number]['endereco'] | null = null;
        for (const ev of eventos) {
            if (vistos.has(ev.endereco_id)) continue;
            vistos.add(ev.endereco_id);
            if (ev.modification_type !== 'DELETE') { origem = ev.endereco; break; }
        }
        const cnpj = somenteDigitos(u?.cnpj ?? '');
        return {
            quem: 'de quem vende', grupo: false,
            base: {
                nome: (cnpj ? u?.razao_social : null) ?? nome?.nome ?? null, telefone: zap?.whatsapp_number ?? null,
                cpf: cnpj ? null : somenteDigitos(u?.cpf ?? '') || null, cnpj: cnpj || null, inscricaoEstadual: u?.inscricao_estadual ?? null,
            },
            nomeDeBalcao: nome?.nome ?? null,
            endereco: origem,
        };
    }

    /**
     * Compra a etiqueta do pedido no Melhor Envio. Quem pode: quem pode dar a
     * baixa da entrega. O pedido precisa estar pago e ainda não despachado.
     * Uma etiqueta por pedido: tocar de novo devolve a que já existe.
     */
    /**
     * Onde acompanhar um código de rastreio (2026-12-13): código no formato
     * dos Correios abre o rastreamento deles; qualquer outro vai ao Melhor
     * Rastreio, o site de rastreio do Melhor Envio (aceita o código sem login).
     * A mesma regra do link ao lado do código, na tela.
     */
    static linkDeRastreio(codigo: string, comEtiqueta = false): string {
        const c = codigo.trim().toUpperCase();
        // Pedido com etiqueta do Melhor Envio: o código é o do Melhor Envio,
        // e quem o acompanha é o Melhor Rastreio — mesmo que ele tenha a
        // cara de um código dos Correios (2026-12-20).
        return !comEtiqueta && /^[A-Z]{2}\d{9}[A-Z]{2}$/.test(c)
            ? `https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(c)}`
            : `https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(c)}`;
    }

    /**
     * Postagem digitada (sem etiqueta): NÃO vale mais para pedido nenhum
     * (pedido dela, 2026-12-20). Despacho só com a etiqueta do Melhor Envio
     * gerada pelo pedido. Antes havia duas exceções (pedido anterior à D117
     * e compra em nome de grupo); as duas saíram. O campo `balcao` continua
     * indo para a tela, sempre falso.
     */
    static postagemDeBalcaoPermitida(_c: { frete_metodo?: string | null; frete_me_servico_id?: number | null; grupo_comprador_id?: string | null }): boolean {
        return false;
    }

    static async assertPodeEntregar(id: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_metodo: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await CompraBase.podeEntregar(c, userId))) {
            throw new ForbiddenError('Você não tem permissão para marcar este pedido como entregue');
        }
    }

    /** Produtores distintos dos itens — destinatários das notificações quando
     *  a compra de grupo não tem um vendedor de registro (multi-produtor). */
    static async produtoresDaCompra(compraId: string): Promise<string[]> {
        const itens = await prisma.compraProduto.findMany({
            where: { compra_id: compraId },
            select: { tipo: { select: { produto: { select: { usuario_vendedor_id: true } } } } },
        });
        return [...new Set(
            itens.map((i) => i.tipo.produto.usuario_vendedor_id).filter((v): v is string => !!v),
        )];
    }

    /** Notifica o(s) vendedor(es) do pedido — o vendedor de registro, ou todos
     *  os produtores dos itens numa compra de grupo multi-produtor. Com
     *  `incluirGestaoDeVendas`, numa venda do grupo também quem gerencia as
     *  vendas dele: quem criou, `perfil / gerenciar` (2026-10-26: a venda
     *  nasce para o grupo quando o comprovante entra, e é a gestão do grupo
     *  que confere o extrato da conta do grupo — não só a produtora do item)
     *  e, desde 2026-11-23, quem tem `produtos / gerenciar` — a mesma régua
     *  de `isSellerParty`: quem pode dar a baixa e tocar o pedido fica
     *  sabendo que ele chegou. `produtos / visualizar` e `aprovar` não. */
    static async notifySellers(
        compraId: string,
        vendedorId: string | null | undefined,
        actorId: string | null,
        tipo: string,
        titulo: string,
        corpo: string,
        incluirGestaoDeVendas = false,
    ): Promise<void> {
        // Venda grupo-branded (grupo_vendedor_id set): o aviso é sobre a venda
        // do grupo — rotula os destinatários com o grupo. Venda pessoal = null.
        const c = await prisma.compra.findUnique({ where: { id: compraId }, select: { grupo_vendedor_id: true } });
        const grupoId = c?.grupo_vendedor_id ?? null;
        const alvos = new Set<string>(vendedorId ? [vendedorId] : await CompraBase.produtoresDaCompra(compraId));
        if (incluirGestaoDeVendas && grupoId) {
            // usuariosComGrant já traz criador + perfil/gerenciar; conta apagada
            // ou banida não recebe aviso.
            const ids = await GrupoAuthService.usuariosComGrant(grupoId, 'produtos', 'gerenciar');
            const vivos = ids.length
                ? await prisma.usuario.findMany({ where: { id: { in: ids }, deleted: false, banned: false }, select: { id: true } })
                : [];
            for (const u of vivos) alvos.add(u.id);
        }
        for (const alvo of alvos) {
            await CompraBase.notify(alvo, actorId, tipo, titulo, corpo, compraId, grupoId);
        }
    }

    /**
     * Baixa do pagamento: o comprador pagou direto na chave do vendedor/grupo
     * e anexou o comprovante (ou mandou por fora); quem vende confere o
     * extrato e confirma aqui (markPaidByTxid, com ator no evento — a
     * auditoria mostra QUEM deu a baixa).
     *
     * Só um seller party confirma (assertSeller): é quem vê o dinheiro na
     * própria conta — não existe confirmação de graça por terceiros.
     */
    /** Quem pode LER a compra (comprador, ou quem vê as compras do grupo comprador). */
    static async podeLerCompra(c: { usuario_comprador_id: string; grupo_comprador_id: string | null }, userId: string): Promise<boolean> {
        return CompraBase.podeAtuarComoComprador(c, userId, 'visualizar');
    }
}
