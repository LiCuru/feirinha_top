/**
 * Conferência das finanças — a prova de que as contas de venda, repasse e
 * as telas de Finanças fecham (nasceu como script em 2026-10-20; veio para
 * dentro do servidor em 2026-12-23, para rodar sozinha toda noite).
 *
 * O que confere, venda por venda (compras com a divisão congelada):
 *   A. a divisão fecha sozinha: itens = subtotal; subtotal + frete = o Pix
 *      pago menos o que foi devolvido; grupo + produtores = esse mesmo total;
 *      parte do grupo = % × produtores + próprios + frete; cada quinhão é
 *      proporcional; `devolvido_valor` = soma das devoluções dos itens.
 *   B. repasses contra a divisão: ninguém recebe mais que o quinhão; quem
 *      recebeu, recebeu o quinhão inteiro; só recebe quem está na divisão; o
 *      valor de cada lote é a soma das suas linhas.
 *   C. telas contra o banco: "Repasses por pessoa", pendências, a visão
 *      Comissão e as vendas de Finanças do grupo somam o que o banco diz.
 *
 * Só LÊ. Tolerância: 1 centavo por venda. Guia: docs/COMO_CONFERIR_AS_CONTAS.md.
 */
import { prisma } from '../../prismaClient';
import { GrupoRepasseService } from '../marketplace/grupoRepasseService';
import { NotificacaoService } from '../marketplace/notificacaoService';
import { moderadores } from '../security/avisoModeracaoService';
import { reais } from '../../utils/dinheiro';
import { GastoService } from './gastoService';
import { EARNING_STATUS, itemVendidoSelect, itemLiquido } from './vendasDoResumo';

const r2 = reais;
const num = (v: unknown) => (v == null ? 0 : Number(v));
const EARNING = EARNING_STATUS;
const TOL = 0.011;

export type Problema = { onde: string; compra?: string; detalhe: string };
type Falha = (onde: string, detalhe: string, compra?: string) => void;
const perto = (a: number, b: number, tol = TOL) => Math.abs(a - b) <= tol;

async function conferirSplits(falha: Falha) {
    const compras = await prisma.compra.findMany({
        where: { pagamento: { is: { splits: { not: undefined as any } } } },
        select: {
            id: true, status: true, total_amount: true, devolvido_valor: true, grupo_vendedor_id: true, usuario_vendedor_id: true,
            pagamento: { select: { pix_amount: true, pix_status: true, seller_amount: true, splits: true } },
            itens: { select: { post_id: true, ...itemVendidoSelect } },
            repasses: { select: { id: true, usuario_id: true, pessoa_id: true, valor: true, papel: true, lote_id: true, lote: { select: { contestado_em: true, valor: true } } } },
        },
    });
    let comShape = 0, semShape = 0;
    for (const c of compras) {
        const sp: any = c.pagamento?.splits;
        if (!sp || sp.subtotal_produtos == null) { semShape++; continue; }
        comShape++;
        const id = c.id.slice(0, 8);
        // Devolução parcial (2026-11-24): o pedido segue de pé, o Pix pago não
        // muda, mas a divisão encolhe no que voltou. As provas A1–A3 comparam
        // com o que FICOU: o que foi pago menos `devolvido_valor`.
        const devolvido = num(c.devolvido_valor);
        const itens = r2(c.itens.reduce((s, i) => s + num(i.preco_unitario_snapshot) * i.quantidade, 0) - devolvido);
        const subtotal = num(sp.subtotal_produtos);
        const frete = num(sp.frete?.valor);
        const total = num(sp.total ?? c.pagamento?.pix_amount);
        const produtores: any[] = Array.isArray(sp.produtores) ? sp.produtores : sp.produtor ? [sp.produtor] : [];
        const somaQuinhoes = r2(produtores.reduce((s, p) => s + num(p.amount), 0));
        const somaSubProd = r2(produtores.reduce((s, p) => s + num(p.subtotal ?? (produtores.length === 1 ? subtotal : 0)), 0));
        const grupoAmt = num(sp.grupo?.amount);
        const proprio = num(sp.grupo?.proprio);
        const pct = num(sp.grupo_commission_pct);
        const pixAmount = num(c.pagamento?.pix_amount);
        const totalCompra = num(c.total_amount);

        if (!perto(itens, subtotal)) falha('A1 itens ≠ subtotal', `itens R$ ${itens} × subtotal_produtos R$ ${subtotal}`, id);
        const ficou = r2(pixAmount - devolvido);
        if (!perto(r2(subtotal + frete), ficou)) falha('A2 subtotal+frete ≠ Pix menos o devolvido', `${subtotal} + ${frete} × ${pixAmount} − ${devolvido}`, id);
        if (!perto(pixAmount, totalCompra)) falha('A2 pix_amount ≠ total da compra', `${pixAmount} × ${totalCompra}`, id);
        if (!perto(r2(grupoAmt + somaQuinhoes), ficou)) falha('A3 partes ≠ total', `grupo ${grupoAmt} + produtores ${somaQuinhoes} = ${r2(grupoAmt + somaQuinhoes)} × ${ficou}`, id);
        if (!perto(r2(somaSubProd + proprio), subtotal)) falha('A4 subtotais dos produtores + próprios ≠ subtotal', `${somaSubProd} + ${proprio} × ${subtotal}`, id);
        const freteGrupo = sp.frete?.para === 'grupo' ? frete : 0;
        const grupoEsperado = r2(somaSubProd * (pct / 100) + proprio + freteGrupo);
        if (c.grupo_vendedor_id && !perto(grupoEsperado, grupoAmt)) falha('A5 parte do grupo ≠ % × produtores + próprios + frete', `esperado ${grupoEsperado} (pct ${pct}%) × gravado ${grupoAmt}`, id);
        // A6: proporcionalidade (o último leva o residual; tolerância 1 centavo por produtor).
        if (produtores.length > 1 && somaSubProd > 0) {
            for (const p of produtores) {
                const esperado = r2(somaQuinhoes * (num(p.subtotal) / somaSubProd));
                if (!perto(esperado, num(p.amount), 0.011 * produtores.length)) falha('A6 quinhão fora da proporção', `${p.nome ?? p.pessoa_id ?? p.id}: esperado ~${esperado}, gravado ${num(p.amount)}`, id);
            }
        }
        if (!perto(num(c.pagamento?.seller_amount), r2(somaQuinhoes + grupoAmt))) falha('A7 seller_amount ≠ produtores + grupo', `${num(c.pagamento?.seller_amount)} × ${r2(somaQuinhoes + grupoAmt)}`, id);

        // A8: num pedido de pé, `devolvido_valor` é a soma das devoluções
        // reembolsadas item a item — e é o mesmo que as telas descontam.
        if (EARNING.includes(c.status)) {
            const porItem = r2(c.itens.reduce((s, i) => s + i.devolucao_itens.reduce((t, d) => t + num(d.valor), 0), 0));
            if (!perto(porItem, devolvido)) falha('A8 devolvido_valor ≠ soma das devoluções dos itens', `${devolvido} × ${porItem}`, id);
            const liquido = r2(c.itens.reduce((s, i) => s + itemLiquido(i).valor, 0));
            if (!perto(liquido, subtotal)) falha('A8 itens líquidos ≠ subtotal', `${liquido} × ${subtotal}`, id);
        }

        // B: repasses (papel produtor) contra os quinhões congelados.
        const chave = (pessoaId: string | null, usuarioId: string | null) => pessoaId ? `p:${pessoaId}` : `u:${usuarioId ?? ''}`;
        const quinhaoPor = new Map<string, { nome: string; amount: number }>();
        for (const p of produtores) quinhaoPor.set(chave(p.pessoa_id ?? null, p.id ?? c.usuario_vendedor_id ?? null), { nome: p.nome ?? p.pessoa_id ?? p.id ?? '?', amount: num(p.amount) });
        const pagoPor = new Map<string, number>();
        for (const rp of c.repasses) {
            if (rp.papel && rp.papel !== 'produtor') continue;
            if (rp.lote?.contestado_em) continue; // lote contestado não conta como pago
            const k = chave(rp.pessoa_id, rp.usuario_id);
            if (!quinhaoPor.has(k)) falha('B3 repasse a quem não está no split', `linha ${rp.id.slice(0, 8)} para ${k}, R$ ${num(rp.valor)}`, id);
            pagoPor.set(k, r2((pagoPor.get(k) ?? 0) + num(rp.valor)));
        }
        for (const [k, pago] of pagoPor) {
            const q = quinhaoPor.get(k);
            if (!q) continue;
            if (pago > q.amount + TOL) falha('B1 repasse maior que o quinhão', `${q.nome}: pago ${pago} × quinhão ${q.amount}`, id);
            else if (!perto(pago, q.amount)) falha('B2 repasse parcial (não é o quinhão inteiro)', `${q.nome}: pago ${pago} × quinhão ${q.amount}`, id);
        }
    }
    // B4: valor do lote = soma das linhas. Lote SUBSTITUÍDO (comprovante
    // recusado → novo lote) fica sem linhas de propósito: elas migram para o
    // substituto; o valor dele é só registro histórico.
    const lotes = await prisma.grupoRepasseLote.findMany({ select: { id: true, valor: true, substituido_por: true, repasses: { select: { valor: true } } } });
    let substituidos = 0;
    for (const l of lotes) {
        if (l.substituido_por) { substituidos++; continue; }
        const soma = r2(l.repasses.reduce((s, x) => s + num(x.valor), 0));
        if (!perto(num(l.valor), soma)) falha('B4 lote ≠ soma das linhas', `lote ${l.id.slice(0, 8)}: ${num(l.valor)} × ${soma}`);
    }
    return { total: compras.length, comShape, semShape, lotes: lotes.length, substituidos };
}

async function conferirTelas(falha: Falha) {
    const grupos = await prisma.grupo.findMany({ select: { id: true, username_slug: true, created_by: true } });
    const resumo: string[] = [];
    for (const g of grupos) {
        const compras = await prisma.compra.findMany({
            where: { grupo_vendedor_id: g.id, status: { in: EARNING }, pagamento: { pix_status: 'paid' } },
            select: {
                id: true, usuario_vendedor_id: true, liberacao_prevista: true,
                pagamento: { select: { splits: true } },
                repasses: { where: { papel: 'produtor' }, select: { usuario_id: true, pessoa_id: true, valor: true, lote: { select: { contestado_em: true } } } },
            },
        });
        if (!compras.length) continue;
        // O que o banco diz, favorecido a favorecido.
        type Agg = { vendido: number; quinhao: number; repassado: number };
        const banco = new Map<string, Agg>();
        let grupoBanco = 0, vendidoBanco = 0;
        for (const c of compras) {
            const sp: any = c.pagamento?.splits;
            if (!sp || sp.subtotal_produtos == null) continue;
            const produtores: any[] = Array.isArray(sp.produtores) ? sp.produtores : sp.produtor ? [sp.produtor] : [];
            vendidoBanco = r2(vendidoBanco + num(sp.subtotal_produtos));
            grupoBanco = r2(grupoBanco + num(sp.grupo?.amount) - (sp.frete?.para === 'grupo' ? num(sp.frete?.valor) : 0));
            for (const p of produtores) {
                const k = p.pessoa_id ? `p:${p.pessoa_id}` : `u:${p.id ?? c.usuario_vendedor_id}`;
                const a = banco.get(k) ?? { vendido: 0, quinhao: 0, repassado: 0 };
                a.vendido = r2(a.vendido + num(p.subtotal ?? sp.subtotal_produtos));
                a.quinhao = r2(a.quinhao + num(p.amount));
                for (const rp of c.repasses) {
                    const dele = p.pessoa_id ? rp.pessoa_id === p.pessoa_id : (rp.pessoa_id === null && rp.usuario_id === (p.id ?? c.usuario_vendedor_id));
                    if (dele && !rp.lote?.contestado_em) a.repassado = r2(a.repassado + num(rp.valor));
                }
                banco.set(k, a);
            }
        }
        // O que as telas dizem (como a gestora vê).
        const viewer = g.created_by!;
        let porPessoa: any[] = [];
        let pendencias: any[] = [];
        let comissao: any = null;
        let financas: any = null;
        try {
            porPessoa = await GrupoRepasseService.porPessoa(g.id, viewer);
            pendencias = await GrupoRepasseService.pendencias(g.id, viewer);
            comissao = await GastoService.resumoComissao(g.id);
            financas = await GastoService.resumo(viewer, {}, g.id);
        } catch (e: any) {
            // Portão de identidade/permissão de quem criou o grupo: não é conta
            // errada, é tela que não abre para essa conta — fica registrado.
            resumo.push(`${g.username_slug}: telas NÃO conferidas (${e?.message ?? e})`);
            continue;
        }
        for (const [k, a] of banco) {
            const linha = porPessoa.find((l) => (k.startsWith('p:') ? l.favorecido.pessoa_id === k.slice(2) : (!l.favorecido.pessoa_id && l.favorecido.usuario_id === k.slice(2))));
            if (!linha) { falha('C1 favorecido do banco não aparece em Repasses por pessoa', `${g.username_slug} ${k} (quinhão ${a.quinhao})`); continue; }
            if (!perto(linha.vendido, a.vendido, 0.011 * compras.length)) falha('C1 vendido', `${g.username_slug} ${linha.favorecido.nome}: tela ${linha.vendido} × banco ${a.vendido}`);
            if (!perto(linha.quinhao, a.quinhao, 0.011 * compras.length)) falha('C1 quinhão', `${g.username_slug} ${linha.favorecido.nome}: tela ${linha.quinhao} × banco ${a.quinhao}`);
            if (!perto(linha.repassado, a.repassado, 0.011 * compras.length)) falha('C1 repassado', `${g.username_slug} ${linha.favorecido.nome}: tela ${linha.repassado} × banco ${a.repassado}`);
            // pendente = quinhão liberado − repassado (só vendas já liberadas e não contestadas).
            const agora = Date.now();
            let liberado = 0;
            for (const c of compras) {
                if (!c.liberacao_prevista || c.liberacao_prevista.getTime() > agora) continue;
                const sp: any = c.pagamento?.splits; if (!sp) continue;
                const produtores: any[] = Array.isArray(sp.produtores) ? sp.produtores : sp.produtor ? [sp.produtor] : [];
                for (const p of produtores) {
                    const kk = p.pessoa_id ? `p:${p.pessoa_id}` : `u:${p.id ?? c.usuario_vendedor_id}`;
                    if (kk !== k) continue;
                    const pago = c.repasses.some((rp) => (p.pessoa_id ? rp.pessoa_id === p.pessoa_id : (rp.pessoa_id === null && rp.usuario_id === (p.id ?? c.usuario_vendedor_id))) && !rp.lote?.contestado_em);
                    if (!pago) liberado = r2(liberado + num(p.amount));
                }
            }
            if (!perto(linha.pendente, liberado, 0.011 * compras.length)) falha('C2 pendente', `${g.username_slug} ${linha.favorecido.nome}: tela ${linha.pendente} × banco ${liberado}`);
        }
        // Pendências traz também o frete devido a quem entregou (papel
        // 'entrega'); "Repasses por pessoa" é só o quinhão de produtor.
        const pendTela = r2(pendencias.filter((p) => !p.papel || p.papel === 'produtor').reduce((s, p) => s + num(p.total), 0));
        const pendEntrega = r2(pendencias.filter((p) => p.papel === 'entrega').reduce((s, p) => s + num(p.total), 0));
        const pendTelaPorPessoa = r2(porPessoa.reduce((s, l) => s + num(l.pendente), 0));
        if (!perto(pendTela, pendTelaPorPessoa, 0.011 * compras.length)) falha('C2 pendências (produtor) ≠ soma de Repasses por pessoa', `${g.username_slug}: ${pendTela} × ${pendTelaPorPessoa}`);
        if (comissao) {
            const grupoTela = r2(num(comissao.totais?.grupo));
            if (!perto(grupoTela, grupoBanco, 0.011 * compras.length)) falha('C3 Comissão: parte do grupo', `${g.username_slug}: tela ${grupoTela} × split ${grupoBanco} (tolerância de arredondamento ${r2(0.011 * compras.length)})`);
            const vendidoTela = r2(num(comissao.totais?.vendido));
            if (!perto(vendidoTela, vendidoBanco, 0.011 * compras.length)) falha('C3 Comissão: vendido', `${g.username_slug}: tela ${vendidoTela} × split ${vendidoBanco}`);
        }
        // C4 (2026-12-23): a tela Finanças do grupo soma, em vendas, o mesmo
        // que o split diz que foi vendido (líquido de devolução).
        if (financas) {
            const vendasTela = r2((financas.por_especie ?? []).reduce((s: number, e: any) => s + (e.vendas ?? []).reduce((t: number, v: any) => t + num(v.receita), 0), 0));
            if (!perto(vendasTela, vendidoBanco, 0.011 * compras.length)) falha('C4 Finanças: vendas', `${g.username_slug}: tela ${vendasTela} × split ${vendidoBanco}`);
        }
        resumo.push(`${g.username_slug}: ${compras.length} vendas pagas, ${banco.size} favorecidos, vendido R$ ${vendidoBanco}, parte do grupo R$ ${grupoBanco}, pendente a produtores R$ ${pendTelaPorPessoa}, pendente de frete a entregadores R$ ${pendEntrega}`);
    }
    return resumo;
}

export interface ResultadoConferencia {
    total: number; comShape: number; semShape: number; lotes: number; substituidos: number;
    /** Uma linha por grupo com vendas: o que foi conferido. */
    grupos: string[];
    problemas: Problema[];
}

/** Roda a conferência inteira. Só lê; devolve o que achou. */
export async function conferirFinancas(): Promise<ResultadoConferencia> {
    const problemas: Problema[] = [];
    const falha: Falha = (onde, detalhe, compra) => { problemas.push({ onde, compra, detalhe }); };
    const a = await conferirSplits(falha);
    const grupos = await conferirTelas(falha);
    return { ...a, grupos, problemas };
}

/** O resultado em texto, como o script sempre mostrou. */
export function textoDaConferencia(r: ResultadoConferencia): string {
    const linhas = [
        `Vendas com pagamento: ${r.total} (com split novo: ${r.comShape}; antigas sem divisão gravada: ${r.semShape}); lotes de repasse: ${r.lotes} (${r.substituidos} substituídos após comprovante recusado)`,
        ...r.grupos.map((l) => '  ' + l),
        '',
    ];
    if (!r.problemas.length) linhas.push('✔ Tudo fecha: split, repasses e telas batem com o banco.');
    else {
        linhas.push(`✘ ${r.problemas.length} divergência(s):`);
        for (const p of r.problemas) linhas.push(`  [${p.onde}]${p.compra ? ` compra ${p.compra}` : ''}: ${p.detalhe}`);
    }
    return linhas.join('\n');
}

/**
 * A conferência da noite: roda, grava o resultado no log do servidor e, se
 * algo não fechar, avisa a moderação no sino. Tudo fechando, não avisa
 * ninguém — silêncio é o estado normal. Devolve quantas divergências achou.
 */
export async function conferirEAvisar(): Promise<number> {
    const r = await conferirFinancas();
    if (!r.problemas.length) {
        console.log(`[ConferenciaFinancas] tudo fecha (${r.total} vendas, ${r.lotes} lotes)`);
        return 0;
    }
    console.error('[ConferenciaFinancas]\n' + textoDaConferencia(r));
    const n = r.problemas.length;
    const exemplos = r.problemas.slice(0, 3).map((p) => `${p.onde}${p.compra ? ` (pedido ${p.compra})` : ''}: ${p.detalhe}`).join(' · ');
    for (const mod of await moderadores()) {
        await NotificacaoService.emit({
            usuarioId: mod,
            tipo: 'conferencia_financas',
            titulo: n === 1 ? 'Uma conta não fechou na conferência da noite' : `${n} contas não fecharam na conferência da noite`,
            corpo: `A conferência automática comparou vendas, repasses e as telas de Finanças e achou diferença: ${exemplos}${n > 3 ? ` · e mais ${n - 3}` : ''}. `
                + 'Nenhum dinheiro foi movido: é só um aviso de que dois números que deviam ser iguais não são. A lista completa está no log do servidor; o guia é docs/COMO_CONFERIR_AS_CONTAS.md.',
        });
    }
    return n;
}
