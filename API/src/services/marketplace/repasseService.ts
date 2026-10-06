import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { fetchUserProfiles, fetchGrupoRefs, decToNum } from './marketplaceUtils';
import { EfiPixService } from './efiPixService';

/**
 * Repasses aos vendedores/grupos — o painel "Repasses" do /financeiro.
 *
 * A fila de pendências é DERIVADA, nunca armazenada:
 *
 *   compras com pagamento pago
 *     ∧ status 'entregue'                (o fluxo chegou ao fim)
 *     ∧ liberacao_prevista ≤ agora       (janela do CDC art. 49 vencida —
 *                                         estampada na entrega pelo
 *                                         CompraService.estamparLiberacao)
 *     ∧ sem linha em `repasse` para aquele favorecido
 *
 * Reembolso dentro da janela → status vira 'reembolsado' → a compra sai da
 * fila sozinha. Cada compra rende até DOIS repasses (produtor e grupo), com
 * os valores congelados em pagamento_pix.splits na hora da venda.
 *
 * Execução:
 *   pix_manual : admin pagou por fora (app do banco) e registra aqui;
 *   efi_envio  : Envio Pix da Efí (escopo pix.send + EFI_ENVIO_ENABLED);
 *   simulado   : modo EFI_FAKE — o botão funciona em dev sem rede.
 */

export interface RepassePendente {
    compra_id: string;
    favorecido_tipo: 'produtor' | 'grupo';
    favorecido_id: string;
    favorecido_nome: string | null;
    pix_key: string | null;
    valor: number;
    entregue_em: string | Date | null;
    liberado_em: string | Date;
}

export class RepasseService {
    /**
     * Fila de repasses liberados e ainda não pagos + os que ainda aguardam a
     * janela (aguardando = entregues com liberação futura, para o admin ver o
     * que vem pela frente).
     */
    static async fila() {
        const agora = new Date();
        const compras = await prisma.compra.findMany({
            where: {
                status: 'entregue',
                liberacao_prevista: { not: null },
                pagamento: { pix_status: 'paid' },
            },
            select: {
                id: true,
                usuario_vendedor_id: true,
                grupo_vendedor_id: true,
                liberacao_prevista: true,
                paid_at: true,
                pagamento: { select: { splits: true } },
                repasses: { select: { usuario_id: true, grupo_id: true } },
                eventos: {
                    where: { para_status: 'entregue' },
                    orderBy: { criado_em: 'desc' },
                    take: 1,
                    select: { criado_em: true },
                },
            },
        });

        const liberados: RepassePendente[] = [];
        const aguardando: RepassePendente[] = [];
        for (const c of compras) {
            const sp: any = c.pagamento?.splits ?? null;
            if (!sp) continue;
            const entregueEm = c.eventos[0]?.criado_em ?? null;
            const jaPagoGrupo = c.repasses.some((r) => r.grupo_id != null);

            const push = (item: RepassePendente) =>
                (c.liberacao_prevista! <= agora ? liberados : aguardando).push(item);

            // Compras novas gravam `produtores` (um por produtor — compras de
            // grupo multi-produtor rendem VÁRIOS repasses de produtor);
            // compras antigas só têm o `produtor` único.
            const produtoresSp: Array<{ id: string | null; pessoa_id?: string | null; pix_key: string | null; amount: number }> =
                Array.isArray(sp.produtores) && sp.produtores.length > 0
                    ? sp.produtores
                    : sp.produtor
                    ? [{ ...sp.produtor, id: sp.produtor.id ?? c.usuario_vendedor_id }]
                    : [];
            for (const p of produtoresSp) {
                // D42: entrada com pessoa_id sem conta vinculada não tem conta
                // para a plataforma pagar — é repasse interno do grupo.
                const favorecidoId = p.id ?? (p.pessoa_id ? null : c.usuario_vendedor_id);
                const amount = Number(p.amount ?? 0);
                if (!favorecidoId || amount <= 0) continue;
                if (c.repasses.some((r) => r.usuario_id === favorecidoId)) continue;
                push({
                    compra_id: c.id,
                    favorecido_tipo: 'produtor',
                    favorecido_id: favorecidoId,
                    favorecido_nome: null,
                    pix_key: p.pix_key ?? null,
                    valor: amount,
                    entregue_em: entregueEm,
                    liberado_em: c.liberacao_prevista!,
                });
            }
            const grupoAmount = Number(sp.grupo?.amount ?? 0);
            if (c.grupo_vendedor_id && grupoAmount > 0 && !jaPagoGrupo) {
                push({
                    compra_id: c.id,
                    favorecido_tipo: 'grupo',
                    favorecido_id: c.grupo_vendedor_id,
                    favorecido_nome: null,
                    pix_key: sp.grupo?.pix_key ?? null,
                    valor: grupoAmount,
                    entregue_em: entregueEm,
                    liberado_em: c.liberacao_prevista!,
                });
            }
        }

        // Nomes dos favorecidos, num lote só.
        const userIds = [...liberados, ...aguardando].filter((r) => r.favorecido_tipo === 'produtor').map((r) => r.favorecido_id);
        const grupoIds = [...liberados, ...aguardando].filter((r) => r.favorecido_tipo === 'grupo').map((r) => r.favorecido_id);
        const [users, grupos] = await Promise.all([fetchUserProfiles(userIds), fetchGrupoRefs(grupoIds)]);
        for (const r of [...liberados, ...aguardando]) {
            r.favorecido_nome = r.favorecido_tipo === 'produtor'
                ? users.get(r.favorecido_id)?.nome ?? null
                : grupos.get(r.favorecido_id)?.nome ?? null;
        }

        // Histórico recente de repasses executados.
        const historico = await prisma.repasse.findMany({
            orderBy: { pago_em: 'desc' },
            take: 30,
            select: {
                id: true, compra_id: true, usuario_id: true, grupo_id: true,
                valor: true, pix_key: true, metodo: true, e2e_id: true, pago_em: true, pago_por: true,
            },
        });
        const histUsers = await fetchUserProfiles([
            ...historico.map((h) => h.usuario_id),
            ...historico.map((h) => h.pago_por),
        ]);
        const histGrupos = await fetchGrupoRefs(historico.map((h) => h.grupo_id));

        return {
            envio_automatico: EfiPixService.isEnvioEnabled(),
            simulado: EfiPixService.isFake(),
            liberados,
            aguardando,
            historico: historico.map((h) => ({
                id: h.id,
                compra_id: h.compra_id,
                favorecido: h.usuario_id
                    ? histUsers.get(h.usuario_id)?.nome ?? 'Produtor'
                    : histGrupos.get(h.grupo_id ?? '')?.nome ?? 'Grupo',
                valor: decToNum(h.valor),
                pix_key: h.pix_key,
                metodo: h.metodo,
                e2e_id: h.e2e_id,
                pago_em: h.pago_em,
                pago_por: histUsers.get(h.pago_por)?.nome ?? null,
            })),
        };
    }

    /**
     * Executa (ou registra) UM repasse. `automatico=true` dispara o Envio Pix
     * da Efí; false só registra que o admin pagou por fora. Idempotente pela
     * UNIQUE (compra × favorecido) — pagar duas vezes dá erro claro, não Pix
     * duplicado.
     */
    static async pagar(
        adminId: string,
        input: {
            compra_id: string;
            favorecido_tipo: 'produtor' | 'grupo';
            /** Obrigatório para desambiguar o produtor numa compra de grupo
             *  multi-produtor; opcional quando a compra tem um produtor só. */
            favorecido_id?: string | null;
            automatico?: boolean;
            observacao?: string | null;
            /** Pagamento manual: E2E do Pix feito por fora, se o admin informar. */
            e2e_id?: string | null;
        },
    ) {
        const compra = await prisma.compra.findUnique({
            where: { id: input.compra_id },
            select: {
                id: true, status: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                liberacao_prevista: true,
                pagamento: { select: { pix_status: true, splits: true } },
            },
        });
        if (!compra) throw new NotFoundError('Compra');
        if (compra.pagamento?.pix_status !== 'paid') throw new ValidationError('Compra ainda não paga');
        if (compra.status !== 'entregue') throw new ValidationError('Compra ainda não entregue');
        if (!compra.liberacao_prevista || compra.liberacao_prevista > new Date()) {
            throw new ValidationError('Repasse ainda não liberado (janela de arrependimento do CDC em curso)');
        }
        const sp: any = compra.pagamento.splits ?? {};
        const ehProdutor = input.favorecido_tipo === 'produtor';
        let favorecidoId: string | null;
        let valor: number;
        let pixKey: string | null;
        if (ehProdutor) {
            const produtoresSp: Array<{ id: string | null; pessoa_id?: string | null; pix_key: string | null; amount: number }> =
                Array.isArray(sp.produtores) && sp.produtores.length > 0
                    ? sp.produtores
                    : sp.produtor
                    ? [{ ...sp.produtor, id: sp.produtor.id ?? compra.usuario_vendedor_id }]
                    : [];
            const alvo = input.favorecido_id
                ? produtoresSp.find((p) => (p.id ?? compra.usuario_vendedor_id) === input.favorecido_id)
                : produtoresSp.length === 1
                ? produtoresSp[0]
                : null;
            if (!alvo && produtoresSp.length > 1) {
                throw new ValidationError('Compra com vários produtores — informe favorecido_id');
            }
            favorecidoId = alvo ? (alvo.id ?? compra.usuario_vendedor_id) : null;
            valor = Number(alvo?.amount ?? 0);
            pixKey = alvo?.pix_key ?? null;
        } else {
            favorecidoId = compra.grupo_vendedor_id;
            valor = Number(sp.grupo?.amount ?? 0);
            pixKey = sp.grupo?.pix_key ?? null;
        }
        if (!favorecidoId || valor <= 0) throw new ValidationError('Nada a repassar para este favorecido');

        const jaExiste = await prisma.repasse.findFirst({
            where: {
                compra_id: compra.id,
                ...(ehProdutor ? { usuario_id: favorecidoId } : { grupo_id: favorecidoId }),
            },
            select: { id: true },
        });
        if (jaExiste) throw new ValidationError('Repasse já registrado para este favorecido');

        let metodo = 'pix_manual';
        let e2e: string | null = input.e2e_id?.trim() || null;
        if (input.automatico) {
            if (!pixKey) throw new ValidationError('Favorecido sem chave Pix — registre o pagamento manual');
            metodo = EfiPixService.isFake() ? 'simulado' : 'efi_envio';
        }

        // A LINHA vem antes do dinheiro. A UNIQUE de `repasse` (compra,
        // favorecido, papel) é a trava de concorrência: dois cliques (ou duas
        // abas) disputam o INSERT e só um segue para o envio. Antes o Pix saía
        // primeiro e a linha depois — os dois pedidos passavam pelo
        // "já existe?" e mandavam dois Pix.
        let linha: { id: string };
        try {
            linha = await prisma.repasse.create({
                data: {
                    compra_id: compra.id,
                    usuario_id: ehProdutor ? favorecidoId : null,
                    grupo_id: ehProdutor ? null : favorecidoId,
                    valor,
                    pix_key: pixKey,
                    metodo,
                    e2e_id: input.automatico ? null : e2e,
                    observacao: input.observacao ?? null,
                    pago_por: adminId,
                },
                select: { id: true },
            });
        } catch (e: any) {
            if (e?.code === 'P2002') throw new ValidationError('Repasse já registrado para este favorecido');
            throw e;
        }

        if (input.automatico) {
            // idEnvio DETERMINÍSTICO por (compra, favorecido): é a chave de
            // idempotência do lado da Efí — repetir o envio do mesmo repasse
            // não gera um segundo Pix. (Tinha um sufixo aleatório, que anulava
            // exatamente isso.)
            const idEnvio = `rep${compra.id.replace(/-/g, '').slice(0, 20)}${ehProdutor ? 'p' : 'g'}${favorecidoId.replace(/-/g, '').slice(0, 8)}`;
            try {
                const envio = await EfiPixService.enviarPix({
                    idEnvio,
                    chaveFavorecido: pixKey!,
                    valorReais: valor,
                    descricao: `Repasse Feirinha — pedido ${compra.id.slice(0, 8)}`,
                });
                e2e = envio.e2e_id;
                await prisma.repasse.update({ where: { id: linha.id }, data: { e2e_id: e2e } });
            } catch (e) {
                // O envio falhou: a reserva sai para o repasse poder ser refeito.
                await prisma.repasse.delete({ where: { id: linha.id } }).catch(() => { /* fica para conferência manual */ });
                throw e;
            }
        }
        return { ok: true, metodo, e2e_id: e2e, valor };
    }
}
