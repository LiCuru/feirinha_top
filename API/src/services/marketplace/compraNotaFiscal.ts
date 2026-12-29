// A nota fiscal do pedido e os relatórios fiscais das vendas.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { fetchUserProfiles, fetchGrupoRefs, decToNum } from './marketplaceUtils';
import { FiscalService } from '../fiscal/fiscalService';
import { parseChaveNFe, somenteDigitos, formatarCnpj, formatarCpf } from '../fiscal/documentos';
import { NotificacaoService } from './notificacaoService';
import { ImageService } from '../content/imageService';
import { CompraBase } from './compraBase';
import { CompraConsulta } from './compraConsulta';
import { reais } from '../../utils/dinheiro';

export class CompraNotaFiscal {

    // ── Nota fiscal do pedido ────────────────────────────────────────────────

    /**
     * Anexa a nota fiscal ao pedido: chave de acesso (44 dígitos) e/ou o
     * arquivo (PDF/foto no bucket privado). Quem pode: o mesmo gate de
     * marcarEntregue (seller party ou titular de `entregar` no grupo). A
     * chave é conferida offline — DV, UF = UF do emitente na venda, documento
     * do emitente = documento da venda (CNPJ 14 dígitos; CPF: 11 últimos —
     * TODO [contador] layout do emitente na NFP-e), modelo 55/65 (comprador
     * CNPJ exige 55), competência ≤ mês atual. Reenviar substitui. Evento
     * `anexar_nota` com de_status = para_status; comprador é notificado.
     */
    static async anexarNotaFiscal(compraId: string, userId: string, input: { chave?: string | null; imagemId?: string | null }) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, status: true, usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true, frete_metodo: true,
                vendedor_documento: true, vendedor_uf: true, comprador_documento: true,
                nota_fiscal_chave: true, nota_fiscal_imagem_id: true, nota_fiscal_modelo: true,
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (!(await CompraBase.podeEntregar(c, userId))) {
            throw new ForbiddenError('Você não tem permissão para anexar a nota fiscal deste pedido');
        }
        if (['pending', 'cancelado', 'reembolsado'].includes(c.status)) {
            throw new ValidationError('A nota fiscal só pode ser anexada a um pedido pago');
        }
        const chaveRaw = (input.chave ?? '').trim();
        const imagemId = input.imagemId ?? null;
        if (!chaveRaw && !imagemId) throw new ValidationError('Informe a chave de acesso da nota ou anexe o arquivo');

        let chave: string | null = null;
        let modelo: string | null = null;
        if (chaveRaw) {
            const parsed = parseChaveNFe(chaveRaw);
            if (!parsed) throw new ValidationError('Chave de acesso inválida — são 44 dígitos (estão no DANFE/cupom e no PDF da nota)');
            if (!parsed.dvValido) throw new ValidationError('Chave de acesso inválida — dígito verificador não confere; confira os 44 dígitos');
            if (c.vendedor_uf && parsed.uf && parsed.uf !== c.vendedor_uf) {
                throw new ValidationError(`A chave é de uma nota emitida em ${parsed.uf}, mas o vendedor deste pedido é de ${c.vendedor_uf}`);
            }
            const docVenda = somenteDigitos(c.vendedor_documento);
            if (docVenda) {
                const emitenteOk = docVenda.length === 14
                    ? parsed.emitente === docVenda
                    // CPF (NFP-e): o campo do emitente tem 14 posições; compara os 11 últimos dígitos. TODO [contador] confirmar layout.
                    : parsed.emitente.slice(-11) === docVenda;
                if (!emitenteOk) throw new ValidationError('O emitente da chave não é o documento cadastrado do vendedor deste pedido');
            }
            if (parsed.modelo !== '55' && parsed.modelo !== '65') {
                throw new ValidationError('A chave precisa ser de NF-e (modelo 55) ou NFC-e (modelo 65)');
            }
            const compradorCnpj = !!c.comprador_documento && somenteDigitos(c.comprador_documento).length === 14;
            const exigido = FiscalService.modeloExigido(compradorCnpj);
            if (exigido && parsed.modelo !== exigido) {
                throw new ValidationError('Compra em nome de empresa exige NF-e (modelo 55) — NFC-e (65) é só para consumidor final');
            }
            // AAMM ≤ mês atual (nota do futuro é chave digitada errada).
            const agora = new Date();
            const atualAAMM = `${String(agora.getFullYear()).slice(2)}${String(agora.getMonth() + 1).padStart(2, '0')}`;
            if (parsed.anoMes > atualAAMM) throw new ValidationError('A competência (ano/mês) da chave está no futuro — confira os dígitos');
            chave = parsed.chave;
            modelo = parsed.modelo;
        }
        if (imagemId) {
            const img = await prisma.imagem.findUnique({ where: { id: imagemId }, select: { uploaded_by: true, deleted: true } });
            if (!img || img.deleted || img.uploaded_by !== userId) {
                throw new ValidationError('Arquivo inválido — envie a nota pela sua conta e tente de novo');
            }
        }
        const agora = new Date();
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({
                where: { id: compraId },
                data: {
                    ...(chave ? { nota_fiscal_chave: chave, nota_fiscal_modelo: modelo } : {}),
                    ...(imagemId ? { nota_fiscal_imagem_id: imagemId } : {}),
                    nota_fiscal_anexada_em: agora,
                    nota_fiscal_anexada_por: userId,
                },
            });
            await CompraBase.logEvento(tx, compraId, c.status, c.status, 'anexar_nota', userId, chave ? `chave ${chave}` : 'arquivo');
        });
        console.log(`[CompraService] Nota fiscal anexada: compra=${compraId} chave=${chave ?? '-'} imagem=${imagemId ?? '-'} por=${userId}`);
        await CompraBase.notifyBuyers(compraId, userId, 'nota_anexada', 'Nota fiscal anexada', 'O vendedor anexou a nota fiscal do seu pedido.');
        return CompraConsulta.getById(compraId, userId);
    }

    /**
     * Serve o arquivo da nota (bucket privado). Quem vê: comprador (ou membro
     * `compras/visualizar` do grupo comprador), seller party / quem vê a
     * entrega, e operador (`moderacao/gerenciar`).
     */
    static async getNotaFiscalArquivo(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_metodo: true, nota_fiscal_imagem_id: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        const pode = (await CompraBase.podeAtuarComoComprador(c, userId, 'visualizar'))
            || (await CompraBase.podeVerEntrega(c, userId))
            || (await CompraBase.isOperador(userId));
        if (!pode) throw new ForbiddenError('Você não tem acesso a esta nota fiscal');
        if (!c.nota_fiscal_imagem_id) throw new NotFoundError('Nota fiscal');
        console.log(`[CompraService] Nota fiscal servida: compra=${compraId} imagem=${c.nota_fiscal_imagem_id} leitor=${userId}`);
        return ImageService.resolveArquivoPrivado(c.nota_fiscal_imagem_id);
    }

    /**
     * Comprador PEDE nota fiscal (direito dele) — só faz sentido para o
     * emitente dispensado (MEI; produtor com IE quando a dispensa estadual
     * está confirmada): a partir daqui a nota vira obrigatória antes de
     * 'entregue'. Idempotente; sem efeito com nota já anexada.
     */
    static async solicitarNotaFiscal(compraId: string, userId: string) {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: { id: true, status: true, usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_chave: true, nota_fiscal_imagem_id: true, nota_fiscal_solicitada_em: true },
        });
        if (c) await FiscalService.preencherSnapshotEmitente([c]);
        if (!c) throw new NotFoundError('Pedido');
        await CompraBase.assertPodeAtuarComoComprador(c, userId, 'gerenciar');
        if (c.nota_fiscal_solicitada_em) return CompraConsulta.getById(compraId, userId);
        if (c.nota_fiscal_chave || c.nota_fiscal_imagem_id) throw new ValidationError('Este pedido já tem nota fiscal anexada');
        if (!FiscalService.podeSolicitarNota(c.vendedor_perfil_fiscal)) {
            throw new ValidationError(
                c.vendedor_perfil_fiscal === 'nao_contribuinte'
                    ? 'Este vendedor não emite nota fiscal (venda informal, só CPF)'
                    : 'Este vendedor já é obrigado a emitir nota neste pedido — ela será anexada antes da entrega',
            );
        }
        if (!['pago', 'separado', 'conferido'].includes(c.status)) {
            throw new ValidationError('A nota só pode ser pedida em um pedido pago e ainda não entregue');
        }
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({ where: { id: compraId }, data: { nota_fiscal_solicitada_em: new Date() } });
            await CompraBase.logEvento(tx, compraId, c.status, c.status, 'solicitar_nota', userId, null, null, c.grupo_comprador_id);
        });
        await CompraBase.notifySellers(compraId, c.usuario_vendedor_id, userId, 'nota_solicitada', 'Comprador pediu nota fiscal', 'O comprador pediu a nota fiscal deste pedido — anexe a chave ou o arquivo ao pedido.');
        return CompraConsulta.getById(compraId, userId);
    }

    /**
     * Linhas do CSV fiscal do operador (plano B.5): uma por pedido pago no
     * período — vendedor (perfil, documento), comprador (CNPJ do grupo ou,
     * desde 2026-11-22, o CPF gravado no pedido na hora da compra),
     * valores, datas, chave/modelo/arquivo da nota.
     */
    static async linhasCsvFiscal(de: Date, ate: Date) {
        return CompraNotaFiscal.csvFiscalLinhas({ paid_at: { gte: de, lte: ate } });
    }

    /**
     * Mesmas colunas do CSV do operador, restritas às vendas de quem exporta:
     * sob a lente, as vendas do grupo; fora dela, as pessoais (mesma partição
     * de listSales/entregas, para o arquivo bater com a tela "Vendas feitas").
     * Pedido pago no período — é o que o contador precisa.
     */
    static async linhasCsvVendas(userId: string, grupoId: string | null, de: Date, ate: Date) {
        const partition = await CompraConsulta.entregasPartition(userId, grupoId);
        return CompraNotaFiscal.csvFiscalLinhas({ ...partition, paid_at: { gte: de, lte: ate } });
    }

    /**
     * Resumo do ano para a declaração de quem vende (2026-11-22): o que entrou
     * mês a mês e no ano, pela data do PAGAMENTO (regime de caixa — é como a
     * Receita pede a atividade rural e o carnê-leão mês a mês, e o MEI o total
     * do ano). Mesma partição do CSV: sob a lente, as vendas do grupo.
     * Pedido pago e depois reembolsado ou cancelado entra em "devolvido", no
     * mês em que foi pago, e sai do líquido. O mês é o do horário de Brasília.
     */
    static async resumoFiscalVendas(userId: string, grupoId: string | null, ano: number) {
        const partition = await CompraConsulta.entregasPartition(userId, grupoId);
        // Brasília = UTC-3 o ano inteiro (sem horário de verão desde 2019).
        const FUSO_MS = 3 * 60 * 60 * 1000;
        const de = new Date(Date.UTC(ano, 0, 1) + FUSO_MS);
        const ate = new Date(Date.UTC(ano + 1, 0, 1) + FUSO_MS);
        const rows = await prisma.compra.findMany({
            where: { ...partition, paid_at: { gte: de, lt: ate } },
            select: { status: true, paid_at: true, total_amount: true, frete_valor: true, devolvido_valor: true },
        });
        const vazio = () => ({ vendas: 0, produtos: 0, frete: 0, recebido: 0, devolvidas: 0, devolvido: 0, liquido: 0 });
        const meses = Array.from({ length: 12 }, (_, i) => ({ mes: i + 1, ...vazio() }));
        const DEVOLVIDO = new Set(['reembolsado', 'cancelado', 'devolvido']);
        for (const r of rows) {
            if (!r.paid_at) continue;
            const m = meses[new Date(r.paid_at.getTime() - FUSO_MS).getUTCMonth()];
            const total = decToNum(r.total_amount) ?? 0;
            const frete = decToNum(r.frete_valor) ?? 0;
            m.vendas += 1;
            m.produtos += total - frete;
            m.frete += frete;
            m.recebido += total;
            if (DEVOLVIDO.has(r.status)) { m.devolvidas += 1; m.devolvido += total; }
            // Devolução PARCIAL: o pedido segue vendido; só o valor dos itens
            // que voltaram entra em "devolvido".
            else if ((decToNum(r.devolvido_valor) ?? 0) > 0) { m.devolvidas += 1; m.devolvido += decToNum(r.devolvido_valor) ?? 0; }
        }
        const c2 = reais;
        const totalAno = vazio();
        for (const m of meses) {
            m.produtos = c2(m.produtos); m.frete = c2(m.frete); m.recebido = c2(m.recebido); m.devolvido = c2(m.devolvido);
            m.liquido = c2(m.recebido - m.devolvido);
            totalAno.vendas += m.vendas; totalAno.devolvidas += m.devolvidas;
            totalAno.produtos += m.produtos; totalAno.frete += m.frete; totalAno.recebido += m.recebido; totalAno.devolvido += m.devolvido;
        }
        totalAno.produtos = c2(totalAno.produtos); totalAno.frete = c2(totalAno.frete);
        totalAno.recebido = c2(totalAno.recebido); totalAno.devolvido = c2(totalAno.devolvido);
        totalAno.liquido = c2(totalAno.recebido - totalAno.devolvido);
        return { ano, de_grupo: !!grupoId, meses, total: totalAno };
    }

    private static async csvFiscalLinhas(where: Record<string, unknown>) {
        const rows = await prisma.compra.findMany({
            where,
            orderBy: { paid_at: 'asc' },
            select: {
                id: true, status: true, paid_at: true, total_amount: true, frete_metodo: true, frete_valor: true,
                usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true,
                vendedor_perfil_fiscal: true, vendedor_documento: true, vendedor_uf: true,
                comprador_documento: true, comprador_razao_social: true,
                nota_fiscal_chave: true, nota_fiscal_modelo: true, nota_fiscal_imagem_id: true, nota_fiscal_anexada_em: true, nota_fiscal_solicitada_em: true,
                eventos: { where: { para_status: 'entregue', acao: 'entregar' }, orderBy: { criado_em: 'desc' as const }, take: 1, select: { criado_em: true } },
            },
        });
        const [perfis, grupos] = await Promise.all([
            fetchUserProfiles(rows.flatMap((r) => [r.usuario_vendedor_id, r.usuario_comprador_id])),
            fetchGrupoRefs(rows.flatMap((r) => [r.grupo_vendedor_id, r.grupo_comprador_id])),
        ]);
        const doc = (d: string | null) => { const x = somenteDigitos(d); return x.length === 14 ? formatarCnpj(x) : x.length === 11 ? formatarCpf(x) : x; };
        return rows.map((r) => ({
            pedido_id: r.id,
            status: r.status,
            pago_em: r.paid_at?.toISOString() ?? '',
            entregue_em: r.eventos[0]?.criado_em?.toISOString() ?? '',
            vendedor: r.grupo_vendedor_id ? (grupos.get(r.grupo_vendedor_id)?.nome ?? '') : (perfis.get(r.usuario_vendedor_id ?? '')?.nome ?? ''),
            vendedor_tipo: r.grupo_vendedor_id ? 'grupo' : 'pessoa',
            vendedor_perfil_fiscal: r.vendedor_perfil_fiscal ?? '',
            vendedor_documento: doc(r.vendedor_documento),
            vendedor_uf: r.vendedor_uf ?? '',
            comprador: r.grupo_comprador_id ? (r.comprador_razao_social ?? grupos.get(r.grupo_comprador_id)?.nome ?? '') : (perfis.get(r.usuario_comprador_id)?.nome ?? ''),
            comprador_tipo: r.grupo_comprador_id ? 'grupo' : 'pessoa',
            comprador_documento: doc(r.comprador_documento),
            total: decToNum(r.total_amount) ?? 0,
            frete_metodo: r.frete_metodo ?? '',
            frete_valor: decToNum(r.frete_valor) ?? 0,
            nota_chave: r.nota_fiscal_chave ?? '',
            nota_modelo: r.nota_fiscal_modelo ?? '',
            nota_arquivo: r.nota_fiscal_imagem_id ? 'sim' : 'nao',
            nota_anexada_em: r.nota_fiscal_anexada_em?.toISOString() ?? '',
            nota_solicitada_em: r.nota_fiscal_solicitada_em?.toISOString() ?? '',
        }));
    }

    /**
     * Lembrete matinal de NOTAS pendentes: pedidos pagos (ainda não
     * entregues) cuja nota é exigida e não foi anexada — um aviso por
     * vendedor por dia. É lembrete, não cobrança: nada trava sem a nota —
     * vendedor por dia ("{n} pedidos aguardando nota fiscal"), dedupe pela
     * tabela de notificação (tipo `nota_lembrete`, ref = vendedor, ou o grupo quando a venda é dele).
     */
    static async lembrarNotasPendentes(): Promise<number> {
        // Vendas antigas sem snapshot ficariam fora do `not: 'nao_contribuinte'`
        // (NULL não casa): preenche antes, com o perfil atual do emitente.
        await FiscalService.preencherSnapshotEmitente(await prisma.compra.findMany({
            where: { status: { in: ['pago', 'separado', 'conferido'] }, vendedor_perfil_fiscal: null },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, vendedor_perfil_fiscal: true },
        }));
        const abertos = await prisma.compra.findMany({
            where: {
                status: { in: ['pago', 'separado', 'conferido'] },
                nota_fiscal_chave: null,
                nota_fiscal_imagem_id: null,
                // Sem filtro de perfil: no despacho a nota é exigida de todos (D158).
            },
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_metodo: true, vendedor_perfil_fiscal: true, comprador_documento: true, nota_fiscal_solicitada_em: true },
        });
        // Venda do grupo e venda própria são avisos separados (2026-12-27): cada
        // um abre Vendas na lente em que aqueles pedidos aparecem.
        const porVendedor = new Map<string, { vendedorId: string; grupoId: string | null; n: number }>();
        for (const c of abertos) {
            const exige = FiscalService.notaObrigatoria({
                vendedorPerfil: c.vendedor_perfil_fiscal,
                freteMetodo: c.frete_metodo,
                compradorCnpj: !!c.comprador_documento && somenteDigitos(c.comprador_documento).length === 14,
                solicitada: !!c.nota_fiscal_solicitada_em,
            });
            if (!exige) continue;
            const alvos = c.usuario_vendedor_id ? [c.usuario_vendedor_id] : await CompraBase.produtoresDaCompra(c.id);
            for (const a of alvos) {
                const chave = `${a}|${c.grupo_vendedor_id ?? ''}`;
                const conta = porVendedor.get(chave) ?? { vendedorId: a, grupoId: c.grupo_vendedor_id, n: 0 };
                conta.n++;
                porVendedor.set(chave, conta);
            }
        }
        let enviados = 0;
        for (const { vendedorId, grupoId, n } of porVendedor.values()) {
            const ja = await prisma.notificacao.findFirst({
                where: { tipo: 'nota_lembrete', usuario_id: vendedorId, ref_id: grupoId ?? vendedorId, created_at: { gte: new Date(Date.now() - 20 * 3600_000) } },
                select: { id: true },
            });
            if (ja) continue;
            await NotificacaoService.emit({
                usuarioId: vendedorId,
                tipo: 'nota_lembrete',
                titulo: n === 1 ? '1 pedido aguardando nota fiscal' : `${n} pedidos aguardando nota fiscal`,
                corpo: 'A lei exige nota fiscal nesses pedidos. Anexe a chave de acesso ou o arquivo em Vendas feitas.',
                refTipo: grupoId ? 'grupo' : 'usuario',
                refId: grupoId ?? vendedorId,
                grupoId,
            });
            enviados++;
        }
        return enviados;
    }
}
