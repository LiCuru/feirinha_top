import { prisma } from '../../prismaClient';
import { AfiliacaoService } from './afiliacaoService';
import { CompraService } from './compraService';
import { FiscalService } from '../fiscal/fiscalService';

/**
 * Venda interna da assinatura (2026-10-23).
 *
 * A Feirinha vende a própria assinatura pelo grupo da plataforma
 * (GRUPO_PLATAFORMA_ID). Cada assinatura PAGA vira uma compra já paga e
 * entregue de um anúncio INTERNO desse grupo, com o split congelado como em
 * qualquer venda: a parte do grupo (percentual em Configurações → Split) fica
 * com a Feirinha; o resto é o quinhão de quem indicou a conta/grupo pelo
 * link (AfiliacaoService.pessoaIndicadora) e entra nos lotes de repasse.
 * Sem indicação válida, a venda é "do grupo" (sem quinhão).
 *
 * Por que uma compra de verdade: Finanças do grupo, Comissão, Repasses,
 * Minhas finanças e o conferir-financas já leem compra + pagamento; nada
 * novo para manter. O que a difere de uma compra do Mercado: nasce
 * `entregue`, sem frete (fora das filas de entrega), com `liberacao_prevista`
 * imediata (é dinheiro da própria empresa), e sem cobrança Pix (o dinheiro já
 * entrou pela cobrança da assinatura). Quem paga vê a linha em Compras feitas
 * — um recibo da mensalidade.
 *
 * Best-effort: quem chama (AssinaturaService.registrar) nunca deixa de
 * registrar o pagamento por causa daqui.
 */
type AssinaturaRow = {
    id: string; usuario_id: string | null; grupo_id: string | null; plano: string; tipo: string;
    valor_centavos: number; valido_de: Date; valido_ate: Date; pix_e2e?: string | null; marcado_por: string; compra_id?: string | null;
};
const ROTULO_PLANO: Record<string, string> = {
    individual: 'Vendedor individual', grupo_ate_10: 'Grupo até 10 membros', grupo_ate_25: 'Grupo até 25 membros', grupo_acima: 'Grupo acima de 25 membros',
};

export class AssinaturaVendaService {
    static readonly TITULO = 'Assinatura Feirinha Top';

    static async registrar(a: AssinaturaRow): Promise<string | null> {
        const plataforma = AfiliacaoService.grupoPlataformaId();
        if (!plataforma) return null;
        if (a.tipo !== 'paga' || !a.valor_centavos || a.valor_centavos <= 0) return null;
        if (a.compra_id) return a.compra_id;
        // A própria Feirinha não vende a assinatura para si.
        if (a.grupo_id === plataforma) return null;
        const grupo = await prisma.grupo.findUnique({ where: { id: plataforma }, select: { id: true, created_by: true } });
        if (!grupo) return null;

        const anuncio = await this.anuncioInterno(plataforma, grupo.created_by ?? a.marcado_por);
        // D71: a pessoa que indicou (se ainda gera comissão) e a parte do grupo
        // congelada na indicação — a da vendedora não muda depois.
        const indicacao = await AfiliacaoService.indicacaoDaVenda({ usuario_id: a.usuario_id, grupo_id: a.grupo_id });
        const pessoaId = indicacao.pessoaId;
        const valor = Math.round(a.valor_centavos) / 100;
        const split = await CompraService.computeSplit(
            [{ sellerId: anuncio.usuario_vendedor_id, pessoaId, subtotal: valor, doGrupo: !pessoaId, postId: anuncio.id }],
            plataforma,
            0,
            { grupoPercentFixo: pessoaId ? indicacao.grupoPercent : null },
        );
        const compradorId = a.usuario_id
            ?? (a.grupo_id ? (await prisma.grupo.findUnique({ where: { id: a.grupo_id }, select: { created_by: true } }))?.created_by ?? null : null)
            ?? a.marcado_por;
        const emitente = await FiscalService.snapshotEmitente(anuncio.usuario_vendedor_id, plataforma).catch(() => ({} as Record<string, unknown>));
        const meses = Math.max(1, Math.round((a.valido_ate.getTime() - a.valido_de.getTime()) / (30 * 86400000)));
        const rotulo = `${ROTULO_PLANO[a.plano] ?? a.plano} · ${meses} ${meses === 1 ? 'mês' : 'meses'}`;
        const agora = new Date();

        return prisma.$transaction(async (tx) => {
            const c = await tx.compra.create({
                data: {
                    usuario_comprador_id: compradorId,
                    grupo_comprador_id: a.grupo_id,
                    usuario_vendedor_id: anuncio.usuario_vendedor_id,
                    grupo_vendedor_id: plataforma,
                    status: 'entregue',
                    payment_method: 'pix',
                    total_amount: split.total,
                    paid_at: agora,
                    timestamp: agora,
                    frete_metodo: null,
                    liberacao_prevista: agora,
                    ...(emitente as any),
                },
                select: { id: true },
            });
            await tx.compraProduto.create({
                data: {
                    compra_id: c.id, post_id: anuncio.id, produto_unidade_tipo_id: anuncio.tipoId,
                    quantidade: 1, preco_unitario_snapshot: valor, quantidade_por_unidade_snapshot: 1,
                    titulo_snapshot: this.TITULO,
                    descricao_snapshot: `Mensalidade da Feirinha — ${rotulo}.`,
                    unidade_snapshot: 'mês', rotulo_snapshot: rotulo.slice(0, 120),
                },
            });
            await tx.pagamentoPix.create({
                data: {
                    compra_id: c.id, pix_amount: split.total, pix_status: 'paid', paid_at: agora,
                    end_to_end_id: a.pix_e2e ?? null,
                    seller_amount: split.seller_amount, platform_amount: split.platform_amount,
                    splits: split.splits, split_mode: 'manual',
                },
            });
            // Trilha: ator nulo = sistema. Nasce paga e entregue.
            await tx.compraStatusEvento.create({ data: { compra_id: c.id, de_status: 'pending', para_status: 'pago', acao: 'pagar', ator_id: null, nota: 'Assinatura paga (venda interna)' } });
            await tx.compraStatusEvento.create({ data: { compra_id: c.id, de_status: 'pago', para_status: 'entregue', acao: 'entregar', ator_id: null, nota: 'Venda interna da assinatura' } });
            await tx.assinatura.update({ where: { id: a.id }, data: { compra_id: c.id } });
            return c.id;
        });
    }

    /** O anúncio interno do grupo da plataforma — criado na primeira venda. */
    private static async anuncioInterno(plataforma: string, criadorId: string): Promise<{ id: string; usuario_vendedor_id: string | null; tipoId: string }> {
        const existente = await prisma.produtoVenda.findFirst({
            where: { grupo_vendedor_id: plataforma, interno: true, excluido_em: null },
            orderBy: { created_at: 'asc' },
            select: { id: true, usuario_vendedor_id: true, unidades_tipo: { where: { deleted_at: null }, orderBy: { created_at: 'asc' }, take: 1, select: { id: true } } },
        });
        if (existente?.unidades_tipo[0]) return { id: existente.id, usuario_vendedor_id: existente.usuario_vendedor_id, tipoId: existente.unidades_tipo[0].id };
        const unidade = await prisma.postUnidade.upsert({ where: { unidade: 'mês' }, update: {}, create: { unidade: 'mês' }, select: { id: true } });
        return prisma.$transaction(async (tx) => {
            const pv = existente
                ? { id: existente.id, usuario_vendedor_id: existente.usuario_vendedor_id }
                : await tx.produtoVenda.create({
                    data: {
                        grupo_vendedor_id: plataforma, usuario_vendedor_id: criadorId,
                        interno: true, do_grupo: false, ativo: true,
                        aprovado_em: new Date(), aprovado_por: criadorId,
                    },
                    select: { id: true, usuario_vendedor_id: true },
                });
            if (!existente) {
                await tx.produtoTitulo.create({ data: { produto_id: pv.id, titulo: this.TITULO, created_by: criadorId } });
                await tx.produtoDescricao.create({ data: { produto_id: pv.id, descricao: 'Anúncio interno: cada mensalidade paga da Feirinha vira uma venda deste anúncio, com o quinhão de quem indicou pelo link. Não aparece no Mercado e não se compra pelo app.', created_by: criadorId } });
            }
            const tipo = await tx.produtoUnidadeTipo.create({
                data: { produto_id: pv.id, unidade_id: unidade.id, quantidade_por_unidade: 1, rotulo: 'mês', created_by: criadorId },
                select: { id: true },
            });
            await tx.produtoPrecoUnitario.create({ data: { produto_unidade_tipo_id: tipo.id, preco_unitario: 0, created_by: criadorId } });
            return { id: pv.id, usuario_vendedor_id: pv.usuario_vendedor_id, tipoId: tipo.id };
        });
    }
}
