// Para quem vai o dinheiro de um pedido (o rateio entre quem produz, o grupo
// e o frete) e a cobrança Pix que nasce dele.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import { fetchUserProfiles, fetchGrupoRefs, decToNum } from './marketplaceUtils';
import { PixManualService } from './pixManualService';
import { PixBancoService } from './pixBanco/pixBancoService';
import { PixQrArquivoService } from './pixQrArquivoService';
import { paraCentavos, deCentavos, reais, porcentoDe, ratear } from '../../utils/dinheiro';

export class CompraRateio {

    /**
     * Arquiva o PNG do QR da cobrança no bucket privado e grava a KEY em
     * pagamento_pix.qr_code_image_url — o QR exatamente como o comprador viu,
     * congelado para auditoria. Best-effort: null/erro viram só log.
     */
    static async arquivarQrCobranca(compraId: string, copiaCola: string | null | undefined): Promise<void> {
        if (!copiaCola) return;
        const key = await PixQrArquivoService.arquivar({ pasta: 'pagamentos', id: compraId, copiaCola });
        if (!key) return;
        await prisma.pagamentoPix
            .update({ where: { compra_id: compraId }, data: { qr_code_image_url: key } })
            .catch((err: any) => console.error(`[CompraService] QR arquivado mas pointer não gravado (compra=${compraId}): ${err?.message}`));
    }

    /**
     * Freeze the payment split for one compra at purchase time.
     *
     * `produtoresInput` = um par (produtor, subtotal) por produtor da compra.
     * Vendas pessoais têm exatamente um; uma compra grupo-branded pode juntar
     * itens de VÁRIOS produtores do mesmo grupo (um pagamento só).
     *
     * Division of the subtotal (produtos, SEM frete) — a feirinha não fica
     * com nada (D40: sem comissão; D78: sem mensalidade):
     *   grupo      : latest grupo_commission.commission_percent — only for
     *                group-branded listings (grupoId set); the percent is set
     *                by the grupo's managers on the grupo profile
     *   produtores : o restante, rateado na proporção do subtotal de cada um
     *                (residual no último, para as partes somarem exatamente)
     *
     * `freteValor` fica FORA da base de comissão: soma no total e é creditado
     * 100% a quem organiza a entrega — o GRUPO numa venda grupo-branded,
     * senão o produtor único.
     *
     * Tier 1 gate: every produtor must have a Pix key before buyers can order
     * (and the grupo too when its cut is > 0) — otherwise there is no way to
     * pay the repasse. Skippable in dev via MARKETPLACE_EXIGIR_PIX_VENDEDOR=false.
     */
    static async computeSplit(
        produtoresInput: Array<{ sellerId: string | null; pessoaId?: string | null; subtotal: number; doGrupo?: boolean | null; postId?: string | null }>,
        grupoId: string | null = null,
        freteValor = 0,
    ) {
        // D42: o quinhão é da PESSOA responsável do anúncio quando há uma
        // (com ou sem conta); sem responsável vale quem publicou. Merge por
        // favorecido (dois itens da mesma pessoa na mesma compra).
        // 2026-10-20: item de anúncio DO GRUPO não tem produtor — o subtotal
        // dele vai inteiro para o grupo (`grupo.proprios`), fora do rateio e
        // da porcentagem; nada dele entra em Repasses.
        const proprios: { post_id: string | null; subtotal: number }[] = [];
        // `postIds`: os anúncios que compõem cada favorecido (2026-10-20) — o
        // comprovante do lote marca "meu" por aqui, não pela dona atual.
        const porProdutor = new Map<string, { sellerId: string | null; pessoaId: string | null; subtotal: number; postIds: string[] }>();
        for (const p of produtoresInput) {
            if (grupoId && p.doGrupo) {
                const cur = proprios.find((x) => x.post_id === (p.postId ?? null));
                if (cur) cur.subtotal = reais(cur.subtotal + p.subtotal);
                else proprios.push({ post_id: p.postId ?? null, subtotal: reais(p.subtotal) });
                continue;
            }
            const pessoaId = grupoId ? (p.pessoaId ?? null) : null;
            const key = pessoaId ? `p:${pessoaId}` : `u:${p.sellerId ?? ''}`;
            const cur = porProdutor.get(key) ?? { sellerId: p.sellerId, pessoaId, subtotal: 0, postIds: [] };
            cur.subtotal += p.subtotal;
            if (p.postId && !cur.postIds.includes(p.postId)) cur.postIds.push(p.postId);
            porProdutor.set(key, cur);
        }
        const pessoaIds = [...porProdutor.values()].map((e) => e.pessoaId).filter((x): x is string => !!x);
        const pessoas = pessoaIds.length
            ? await prisma.grupoPessoa.findMany({
                  where: { id: { in: pessoaIds } },
                  select: { id: true, nome: true, pix_key: true, usuario_id: true, usuario: { select: { pix_key: true, cpf: true, usuario_nomes: { orderBy: { timestamp: 'desc' as const }, take: 1, select: { nome: true } } } } },
              })
            : [];
        const pessoaById = new Map(pessoas.map((p) => [p.id, p]));
        const entradas = [...porProdutor.values()].map((e) => {
            const pessoa = e.pessoaId ? pessoaById.get(e.pessoaId) ?? null : null;
            return {
                // Com pessoa, o "id" (conta) é a conta VINCULADA à pessoa — nunca
                // quem publicou; sem conta fica null e o repasse é por pessoa_id.
                sellerId: pessoa ? pessoa.usuario_id : e.sellerId,
                pessoaId: pessoa ? pessoa.id : null,
                pessoa,
                subtotal: reais(e.subtotal),
                postIds: e.postIds,
            };
        });
        // `subtotal` = o dos PRODUTORES (base da porcentagem e do rateio);
        // `proprio` = o dos anúncios do grupo; `subtotal_produtos` = a soma.
        // A conta inteira é feita em CENTAVOS (utils/dinheiro.ts): inteiro soma
        // sem erro de ponto flutuante; só a porcentagem e o rateio arredondam.
        const subtotalC = entradas.reduce((s, e) => s + paraCentavos(e.subtotal), 0);
        const proprioC = proprios.reduce((s, e) => s + paraCentavos(e.subtotal), 0);
        const subtotalProdutosC = subtotalC + proprioC;
        const proprio = deCentavos(proprioC);
        const subtotalProdutos = deCentavos(subtotalProdutosC);

        const [vendedoresConta, grupo] = await Promise.all([
            Promise.all(entradas.map((e) =>
                e.sellerId && !e.pessoa
                    ? prisma.usuario.findUnique({
                          where: { id: e.sellerId },
                          select: { pix_key: true, cpf: true },
                      })
                    : Promise.resolve(null),
            )),
            grupoId
                ? prisma.grupo.findUnique({
                      where: { id: grupoId },
                      select: {
                          pix_key: true,
                          cnpj: true,
                          grupo_commissions: {
                              orderBy: { created_at: 'desc' as const },
                              take: 1,
                              select: { commission_percent: true },
                          },
                      },
                  })
                : Promise.resolve(null),
        ]);

        // Chave/conta de cada favorecido: da pessoa (a própria chave, senão a
        // da conta vinculada) ou da conta de quem publicou.
        const vendedores = entradas.map((e, i) => e.pessoa
            ? {
                  pix_key: e.pessoa.pix_key ?? e.pessoa.usuario?.pix_key ?? null,
                  cpf: e.pessoa.usuario?.cpf ?? null,
              }
            : vendedoresConta[i]);

        const exigirPix = process.env.MARKETPLACE_EXIGIR_PIX_VENDEDOR !== 'false';
        // Venda do GRUPO: o dinheiro entra na conta do grupo e o repasse ao
        // produtor é interno (D42) — a chave dele não bloqueia a venda. Venda
        // pessoal: quem vende precisa de onde receber.
        for (let i = 0; i < entradas.length; i++) {
            if (exigirPix && !grupoId && entradas[i].sellerId && !vendedores[i]?.pix_key) {
                throw new ValidationError(
                    'Um dos vendedores ainda não configurou o recebimento (chave Pix). Avise-o para completar o cadastro.',
                );
            }
        }

        const grupoPct = grupo
            ? Math.min(Math.max(decToNum(grupo.grupo_commissions[0]?.commission_percent) ?? 0, 0), 100)
            : 0;
        // O grupo recebe dinheiro quando tem comissão OU quando há frete numa
        // venda grupo-branded (o frete é dele) — nos dois casos precisa de Pix.
        if (exigirPix && grupo && !grupo.pix_key && (grupoPct > 0 || proprio > 0 || (freteValor || 0) > 0)) {
            throw new ValidationError(
                'O grupo deste anúncio ainda não configurou a chave Pix para receber sua parte.',
            );
        }

        const freteC = paraCentavos(freteValor || 0);
        const frete = deCentavos(freteC);
        const totalC = subtotalProdutosC + freteC;
        const total = deCentavos(totalC);
        // O frete vai para quem organiza a entrega: o GRUPO numa venda
        // grupo-branded, senão o produtor (único, nesse caso).
        const freteDoGrupo = Boolean(grupoId);
        // A comissão do grupo incide só sobre o SUBTOTAL dos produtos.
        const grupoC = porcentoDe(subtotalC, grupoPct) + proprioC + (freteDoGrupo ? freteC : 0);
        const grupo_amount = deCentavos(grupoC);
        // O bolo dos produtores é o residual — as partes sempre somam o total.
        const produtoresC = totalC - grupoC;
        const produtores_total = deCentavos(produtoresC);
        // Rateio proporcional ao subtotal de cada produtor; o último leva o
        // residual de arredondamento para fechar o centavo.
        const produtor_amounts = ratear(produtoresC, entradas.map((e) => paraCentavos(e.subtotal))).map(deCentavos);
        const produtor_amount = produtores_total;
        // seller_amount: tudo que quem vende recebe (produtores + grupo) — é o
        // total, porque a feirinha não fica com nada.
        const seller_amount = deCentavos(produtoresC + grupoC);

        // Estimativa INFORMATIVA de impostos (MARKETPLACE_IMPOSTOS_PCT, default
        // 0): nada é retido — vendedores da feirinha são em geral produtores
        // rurais PF não contribuintes. Quando > 0, o valor é exibido como
        // "incluído na parte do produtor/grupo", nunca subtraído do total.
        const impostosPct = Math.min(Math.max(Number(process.env.MARKETPLACE_IMPOSTOS_PCT ?? 0) || 0, 0), 100);
        const impostos_amount = deCentavos(porcentoDe(subtotalProdutosC, impostosPct));

        const unico = entradas.length === 1 ? entradas[0] : null;
        return {
            total,
            seller_amount,
            splits: {
                grupo_commission_pct: grupoPct,
                subtotal_produtos: subtotalProdutos,
                frete: frete > 0 ? { valor: frete, para: freteDoGrupo ? 'grupo' : 'produtor' } : null,
                // Informativo — nada é retido; estimativa incluída nos repasses.
                impostos: { pct: impostosPct, valor: impostos_amount, retido: false },
                // `produtor` mantido para consumidores antigos: presente só
                // quando há UM produtor; a forma canônica agora é `produtores`.
                produtor: unico
                    ? { id: unico.sellerId, pix_key: vendedores[0]?.pix_key ?? null, amount: produtor_amount }
                    : null,
                produtores: entradas.map((e, i) => ({
                    id: e.sellerId,
                    // D42: pessoa do grupo favorecida (com ou sem conta) + nome
                    // congelado, para o repasse saber a quem pagar mesmo sem conta.
                    pessoa_id: e.pessoaId,
                    nome: e.pessoa ? (e.pessoa.usuario?.usuario_nomes?.[0]?.nome ?? e.pessoa.nome) : null,
                    pix_key: vendedores[i]?.pix_key ?? null,
                    subtotal: e.subtotal,
                    amount: produtor_amounts[i],
                    // Anúncios deste favorecido na compra (2026-10-20): o destaque
                    // "meu" do comprovante do lote lê daqui, congelado — trocar a
                    // dona do anúncio depois não mexe no que já foi vendido.
                    post_ids: e.postIds,
                })),
                grupo: grupoId
                    // `proprio`/`proprios` (2026-10-20): o que veio de anúncios do
                    // grupo — sem produtor, sem repasse; por anúncio, para a
                    // visão Comissão não ratear isso como quinhão.
                    ? { id: grupoId, pix_key: grupo?.pix_key ?? null, amount: grupo_amount, proprio, proprios }
                    : null,
            },
        };
    }

    /**
     * A cobrança Pix de uma compra: BR Code estático direto para a chave de
     * quem organiza a venda — o GRUPO numa venda grupo-branded (é dele o
     * frete e o rateio interno), senão o produtor único. A plataforma nunca
     * recebe o dinheiro, então não há split executável: split_mode 'manual'
     * registra a divisão congelada em `splits` como informativa.
     *
     * Devolve também a pix_key a gravar no pagamento — a chave do favorecido
     * (o comprador paga NELA).
     */
    static async criarCobrancaPix(
        split: Awaited<ReturnType<typeof CompraRateio.computeSplit>>,
        grupoId: string | null,
    ): Promise<{
        charge: { txid: string; pixCopiaCola: string; expiracaoSegundos: number; banco?: string | null };
        pix_key: string | null;
    }> {
        const chave = grupoId ? split.splits.grupo?.pix_key : split.splits.produtor?.pix_key;
        if (!chave) {
            // O gate do computeSplit não exige a chave do grupo quando a
            // comissão e o frete são zero — aqui ela é sempre necessária:
            // é para ela que o comprador vai transferir.
            throw new ValidationError(
                grupoId
                    ? 'O grupo deste anúncio ainda não configurou a chave Pix para receber pagamentos.'
                    : 'O vendedor ainda não configurou a chave Pix para receber pagamentos.',
            );
        }
        let nome: string | null = null;
        if (grupoId) {
            nome = (await fetchGrupoRefs([grupoId])).get(grupoId)?.nome ?? null;
        } else if (split.splits.produtor?.id) {
            const perfil = (await fetchUserProfiles([split.splits.produtor.id])).get(split.splits.produtor.id);
            nome = perfil?.nome ?? perfil?.username_slug ?? null;
        }
        // D123/D124 (2026-12-09): quem vende (grupo, ou pessoa em nome
        // próprio) tem a conta ligada por PIX_BANCO_* por quem fez o deploy —
        // a cobrança nasce no banco DELE (QR dinâmico) e a varredura confere
        // o pagamento sozinha. Se o banco não responder, `criarCobranca`
        // devolve null e o pedido cai no Pix estático abaixo: a venda não
        // para por causa do banco.
        const conta = PixBancoService.contaDe({ grupoId, usuarioId: grupoId ? null : split.splits.produtor?.id });
        if (conta) {
            const txid = PixManualService.newTxid();
            const expiracaoSegundos = 24 * 3600;
            const noBanco = await PixBancoService.criarCobranca(conta, {
                txid, valorCentavos: paraCentavos(split.total), expiracaoSegundos,
                descricao: nome ? `Pedido na Feirinha - ${nome}` : 'Pedido na Feirinha',
            });
            if (noBanco) {
                return {
                    charge: { txid, pixCopiaCola: noBanco.pixCopiaCola, expiracaoSegundos, banco: 'bacen' },
                    pix_key: conta.chave,
                };
            }
        }
        // BR Code estático na chave do favorecido: o comprador paga no app do
        // banco dele e anexa o comprovante; quem vende confere e dá a baixa.
        const charge = PixManualService.criarCobranca({
            valorCentavos: paraCentavos(split.total),
            chave,
            nome,
        });
        return { charge, pix_key: chave };
    }
}
