// A etiqueta de despacho pelo Melhor Envio (D117): gerar, imprimir e cancelar.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ConflictError } from '../../middleware/errorHandler';
import { decToNum } from './marketplaceUtils';
import { somenteDigitos } from '../fiscal/documentos';
import { MelhorEnvioService, PessoaEtiqueta, valorSegurado } from './melhorEnvioService';
import { PESO_DEFAULT_GRAMAS, DIM_MINIMA } from './pacoteFrete';
import { CompraBase } from './compraBase';
import { CompraConsulta } from './compraConsulta';
import { CompraEmailPostagem } from './compraEmailPostagem';

export class CompraEtiqueta {

    /** Trava de compra em andamento esquecida (servidor caiu no meio): liberada depois disto. */
    private static readonly ETIQUETA_TRAVA_MS = 5 * 60_000;

    private static pessoaEtiqueta(
        quem: string,
        base: { nome: string | null; telefone: string | null; cpf: string | null; cnpj: string | null; inscricaoEstadual: string | null },
        e: { cep: string; logradouro: string | null; complemento: string | null; bairro: string | null; localidade: string | null; uf: string | null } | null,
    ): PessoaEtiqueta {
        if (!base.nome) throw new ValidationError(`Falta o nome ${quem} para a etiqueta`);
        if (!base.cpf && !base.cnpj) {
            throw new ValidationError(`Falta o CPF ${quem} — a transportadora exige o documento de quem envia e de quem recebe`);
        }
        if (!e?.cep || !e.localidade || !e.uf) throw new ValidationError(`Falta o endereço ${quem} para a etiqueta`);
        // O cadastro de endereço do site não tem campo de número: a pessoa
        // escreve número e apartamento no complemento. A etiqueta leva "S/N"
        // no número e o complemento inteiro logo ao lado.
        const logradouro = (e.logradouro ?? '').trim() || (e.complemento ?? '').trim();
        if (!logradouro) throw new ValidationError(`O endereço ${quem} não tem rua nem complemento — complete o endereço antes de gerar a etiqueta`);
        return {
            ...base,
            nome: base.nome,
            logradouro: logradouro.slice(0, 120),
            numero: 'S/N',
            complemento: (e.complemento ?? '').trim().slice(0, 120) || null,
            bairro: (e.bairro ?? '').trim() || 'Não informado',
            cidade: e.localidade,
            uf: e.uf,
            cep: e.cep,
        };
    }

    /** Remetente: o grupo (venda de grupo) ou a pessoa que vende, com o endereço de onde o pacote sai. */
    private static async remetenteEtiqueta(c: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null }): Promise<PessoaEtiqueta> {
        const d = await CompraBase.dadosDeQuemVende(c);
        if (d.grupo && !d.base.cnpj) throw new ValidationError('O grupo precisa ter CNPJ cadastrado para despachar com etiqueta — a transportadora exige o documento de quem envia');
        return CompraEtiqueta.pessoaEtiqueta(d.quem, d.base, d.endereco);
    }

    static async gerarEtiqueta(id: string, userId: string) {
        if (!MelhorEnvioService.isConfigured()) throw new ValidationError('A etiqueta pelo Melhor Envio não está disponível neste servidor');
        await CompraBase.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({
            where: { id },
            select: {
                id: true, status: true, frete_metodo: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                usuario_comprador_id: true, grupo_comprador_id: true, comprador_documento: true, nota_fiscal_chave: true,
                frete_me_servico_id: true, frete_me_ordem_id: true, frete_seguro: true,
                endereco: { select: { cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true } },
                itens: {
                    select: {
                        quantidade: true, preco_unitario_snapshot: true, titulo_snapshot: true, nao_entregue: true,
                        tipo: { select: { produto: { select: { peso_gramas: true, altura_cm: true, largura_cm: true, comprimento_cm: true } } } },
                    },
                },
            },
        });
        if (!c) throw new NotFoundError('Pedido');
        if (c.frete_me_ordem_id) return CompraConsulta.getById(id, userId);
        if (c.frete_metodo !== 'correios') throw new ValidationError('Este pedido não é de despacho por transportadora');
        if (!CompraBase.AGUARDANDO_ENTREGA.includes(c.status)) throw new ValidationError('Só dá para gerar a etiqueta de um pedido pago que ainda não foi despachado');
        if (c.grupo_comprador_id) throw new ValidationError('Etiqueta para compra em nome de grupo ainda não é suportada, e sem etiqueta o pedido não pode ser despachado. Combine com quem comprou e reembolse o pedido');
        // D158 (2026-12-20): todo despacho sai com nota fiscal. Sem a chave
        // no pedido não há etiqueta (e, pela D156, sem etiqueta não há
        // despacho). O arquivo sozinho não serve: o Melhor Envio pede a chave.
        if (!c.nota_fiscal_chave) {
            throw new ValidationError('Anexe a chave da nota fiscal (44 dígitos) ao pedido antes de gerar a etiqueta: o despacho só sai com nota');
        }
        const dono = CompraBase.donoMelhorEnvio(c);
        if (!dono || !(await MelhorEnvioService.conectada(dono))) {
            throw new ValidationError('Conecte a conta do Melhor Envio em Configurações para gerar a etiqueta');
        }

        // Dados de quem envia e de quem recebe — conferidos ANTES de qualquer
        // chamada que custe dinheiro.
        const de = await CompraEtiqueta.remetenteEtiqueta(c);
        const [nomeComprador, zapComprador] = await Promise.all([
            prisma.usuarioNome.findFirst({ where: { usuario_id: c.usuario_comprador_id }, orderBy: { timestamp: 'desc' }, select: { nome: true } }),
            prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: c.usuario_comprador_id, deleted_at: null }, orderBy: { added_at: 'desc' }, select: { whatsapp_number: true } }),
        ]);
        const docComprador = somenteDigitos(c.comprador_documento ?? '');
        const para = CompraEtiqueta.pessoaEtiqueta('de quem comprou', {
            nome: nomeComprador?.nome ?? null, telefone: zapComprador?.whatsapp_number ?? null,
            cpf: docComprador.length === 11 ? docComprador : null, cnpj: docComprador.length === 14 ? docComprador : null, inscricaoEstadual: null,
        }, c.endereco);
        const itens = c.itens.filter((i) => !i.nao_entregue);
        if (itens.length === 0) throw new ValidationError('O pedido não tem itens a despachar');
        // Um volume só, como na cotação: peso somado, maior medida por eixo.
        const pacote = {
            pesoGramas: itens.reduce((s, i) => s + (i.tipo.produto.peso_gramas ?? PESO_DEFAULT_GRAMAS) * i.quantidade, 0),
            alturaCm: Math.max(...itens.map((i) => i.tipo.produto.altura_cm ?? DIM_MINIMA.alturaCm)),
            larguraCm: Math.max(...itens.map((i) => i.tipo.produto.largura_cm ?? DIM_MINIMA.larguraCm)),
            comprimentoCm: Math.max(...itens.map((i) => i.tipo.produto.comprimento_cm ?? DIM_MINIMA.comprimentoCm)),
        };
        // Os produtos da etiqueta: lista de conteúdo e base do valor segurado.
        const produtosEtiqueta = itens.map((i) => ({
            nome: i.titulo_snapshot ?? 'Produto',
            quantidade: i.quantidade,
            valorUnitario: decToNum(i.preco_unitario_snapshot) ?? 0,
        }));
        // Pedido cotado pela estimativa (a conta foi conectada depois da
        // compra): escolhe o serviço agora, pela mesma regra do checkout.
        let servicoId = c.frete_me_servico_id;
        if (servicoId == null) {
            const s = MelhorEnvioService.escolher(
                await MelhorEnvioService.cotar(dono, de.cep, para.cep, pacote, c.frete_seguro === true || c.nota_fiscal_chave ? valorSegurado(produtosEtiqueta) : 0).catch(() => []),
            );
            if (!s) throw new ValidationError('O Melhor Envio não tem serviço para este trecho agora. Tente de novo mais tarde; sem etiqueta o pedido não pode ser despachado');
            servicoId = s.id;
        }

        // Trava: dois toques (ou duas pessoas do grupo) não compram duas
        // etiquetas. A trava esquecida por uma queda do servidor vence sozinha.
        const agora = new Date();
        const travou = await prisma.compra.updateMany({
            where: {
                id, frete_me_ordem_id: null, status: { in: [...CompraBase.AGUARDANDO_ENTREGA] },
                OR: [
                    { frete_me_status: null },
                    { frete_me_status: 'comprando', frete_me_etiqueta_em: { lt: new Date(agora.getTime() - CompraEtiqueta.ETIQUETA_TRAVA_MS) } },
                ],
            },
            data: { frete_me_status: 'comprando', frete_me_etiqueta_em: agora },
        });
        if (travou.count === 0) throw new ConflictError('A etiqueta deste pedido já está sendo gerada — aguarde um instante');
        let etiqueta;
        try {
            etiqueta = await MelhorEnvioService.comprarEtiqueta(dono, {
                servicoId,
                de,
                para,
                produtos: produtosEtiqueta,
                pacote,
                notaFiscalChave: c.nota_fiscal_chave ?? null,
                // Igual à cotação. Pedido anterior ao seguro (NULL) foi cotado sem.
                comSeguro: c.frete_seguro === true,
            });
        } catch (e) {
            await prisma.compra.updateMany({ where: { id, frete_me_status: 'comprando', frete_me_ordem_id: null }, data: { frete_me_status: null, frete_me_etiqueta_em: null } });
            throw e;
        }
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({
                where: { id },
                data: {
                    frete_me_servico_id: servicoId,
                    frete_me_ordem_id: etiqueta.ordemId,
                    frete_me_protocolo: etiqueta.protocolo,
                    frete_me_status: 'generated',
                    frete_me_etiqueta_em: new Date(),
                    frete_coleta: etiqueta.coleta,
                    frete_custo_real: etiqueta.valor,
                    // Venda de grupo: saiu da carteira do Melhor Envio DO GRUPO —
                    // ninguém a reembolsar.
                    ...(c.grupo_vendedor_id ? { frete_custo_pago_por: 'grupo' } : {}),
                },
            });
            await CompraBase.logEvento(tx, id, c.status, c.status, 'gerar_etiqueta', userId, `Melhor Envio ${etiqueta.protocolo ?? ''} — R$ ${etiqueta.valor.toFixed(2)}`.trim());
        });
        return CompraConsulta.getById(id, userId);
    }

    private static async etiquetaDoPedido(id: string, userId: string) {
        await CompraBase.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({
            where: { id },
            select: { id: true, status: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_me_ordem_id: true, frete_me_status: true, frete_rastreio: true },
        });
        if (!c) throw new NotFoundError('Pedido');
        const dono = CompraBase.donoMelhorEnvio(c);
        if (!c.frete_me_ordem_id || !dono) throw new NotFoundError('Etiqueta');
        return { c, dono, ordemId: c.frete_me_ordem_id };
    }

    /**
     * Link de impressão da etiqueta (privado: abre para quem está logado na
     * conta do Melhor Envio que a comprou). Aproveita a visita para trazer o
     * status e o código de rastreio, que só existem depois da postagem.
     */
    static async imprimirEtiqueta(id: string, userId: string): Promise<{ url: string; status: string | null; rastreio: string | null }> {
        const { c, dono, ordemId } = await CompraEtiqueta.etiquetaDoPedido(id, userId);
        const url = await MelhorEnvioService.linkDeImpressao(dono, ordemId);
        const r = await MelhorEnvioService.rastrear(dono, ordemId).catch(() => null);
        if (r && (r.status !== c.frete_me_status || (r.rastreio && !c.frete_rastreio))) {
            if (r.status && r.status !== c.frete_me_status) {
                await prisma.compra.update({ where: { id }, data: { frete_me_status: r.status } });
            }
            if (r.rastreio && !c.frete_rastreio) {
                // Grava só se ainda não há código (a varredura automática
                // pode ter chegado antes) — e só quem grava manda o e-mail.
                const gravou = await prisma.compra.updateMany({ where: { id, frete_rastreio: null }, data: { frete_rastreio: r.rastreio } });
                // 2026-12-20: o código chegou DEPOIS da postagem (na baixa
                // nada saiu, por falta dele) — agora sai o e-mail da postagem.
                if (gravou.count === 1 && c.status === 'entregue') void CompraEmailPostagem.avisar(id);
            }
        }
        return { url, status: r?.status ?? c.frete_me_status, rastreio: c.frete_rastreio ?? r?.rastreio ?? null };
    }

    /** Até quantos dias depois da postagem a varredura ainda procura o código. */
    static readonly RASTREIO_BUSCA_DIAS = 15;

    /**
     * Varredura (2026-12-20): pedidos POSTADOS com etiqueta do Melhor Envio
     * e ainda sem código de rastreio. O código costuma sair em até um dia
     * útil depois da postagem; antes desta tarefa ele só entrava no pedido
     * quando quem vende abria a etiqueta de novo. Achado o código, grava no
     * pedido e manda o e-mail da postagem a quem comprou.
     *
     * Só os postados nos últimos RASTREIO_BUSCA_DIAS dias, 50 por rodada, os
     * mais antigos primeiro. Falha num pedido (conta desconectada, Melhor
     * Envio fora do ar) não derruba a rodada: fica para a próxima.
     */
    static async buscarRastreiosPendentes(): Promise<{ verificados: number; encontrados: number }> {
        const desde = new Date(Date.now() - CompraEtiqueta.RASTREIO_BUSCA_DIAS * 24 * 60 * 60 * 1000);
        const pendentes = await prisma.compra.findMany({
            where: {
                status: 'entregue',
                frete_metodo: 'correios',
                frete_me_ordem_id: { not: null },
                frete_rastreio: null,
                eventos: { some: { acao: 'entregar', criado_em: { gte: desde } } },
            },
            orderBy: { timestamp: 'asc' },
            take: 50,
            select: { id: true, usuario_vendedor_id: true, grupo_vendedor_id: true, frete_me_ordem_id: true, frete_me_status: true },
        });
        let encontrados = 0;
        for (const c of pendentes) {
            try {
                const dono = CompraBase.donoMelhorEnvio(c);
                if (!dono || !c.frete_me_ordem_id) continue;
                const r = await MelhorEnvioService.rastrear(dono, c.frete_me_ordem_id);
                if (r.status && r.status !== c.frete_me_status) {
                    await prisma.compra.update({ where: { id: c.id }, data: { frete_me_status: r.status } });
                }
                if (!r.rastreio) continue;
                // Só quem GRAVA o código manda o e-mail: se quem vende abriu a
                // etiqueta no mesmo instante, um dos dois não acha a linha.
                const gravou = await prisma.compra.updateMany({ where: { id: c.id, frete_rastreio: null }, data: { frete_rastreio: r.rastreio } });
                if (gravou.count === 1) {
                    encontrados++;
                    await CompraEmailPostagem.avisar(c.id);
                }
            } catch (e) {
                console.error(`buscarRastreiosPendentes: falha na compra ${c.id} — fica para a próxima rodada:`, (e as any)?.message ?? e);
            }
        }
        return { verificados: pendentes.length, encontrados };
    }

    /** Cancela a etiqueta de um pedido ainda não despachado; o pedido volta ao que era antes dela. */
    static async cancelarEtiqueta(id: string, userId: string) {
        const { c, dono, ordemId } = await CompraEtiqueta.etiquetaDoPedido(id, userId);
        if (!CompraBase.AGUARDANDO_ENTREGA.includes(c.status)) throw new ValidationError('O pedido já foi despachado — a etiqueta não pode mais ser cancelada por aqui');
        await MelhorEnvioService.cancelar(dono, ordemId);
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({
                where: { id },
                data: {
                    frete_me_ordem_id: null, frete_me_protocolo: null, frete_me_status: null, frete_me_etiqueta_em: null,
                    frete_custo_real: null, frete_custo_pago_por: null,
                },
            });
            await CompraBase.logEvento(tx, id, c.status, c.status, 'cancelar_etiqueta', userId, 'Melhor Envio');
        });
        return CompraConsulta.getById(id, userId);
    }
}
