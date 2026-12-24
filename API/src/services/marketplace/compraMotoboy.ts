// Entrega por motoboy (D114/D125): chamar, a pessoa entregadora pedir a
// corrida, quem vende confirmar ou recusar, e o aviso de entrega.
//
// Parte do serviço de pedidos. O resto do sistema chama tudo por `CompraService`
// (compraService.ts), que é a porta de entrada; não importe este arquivo direto.

import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError, ConflictError } from '../../middleware/errorHandler';
import { decToNum } from './marketplaceUtils';
import { RotaService } from './rotaService';
import { novoNonce, refDaCorrida, lerRef, refConfere, whatsappBr } from './motoboyService';
import { IdentidadeService } from '../user/identidadeService';
import { CompraBase } from './compraBase';
import { reais } from '../../utils/dinheiro';

export class CompraMotoboy {

    // ── Motoboy chamado pelo WhatsApp (2026-11-30, D114) ─────────────────────
    //
    // Pedido de Delivery (`frete_metodo = 'local'`) pago e ainda não entregue:
    // quem pode dar a baixa "chama o motoboy". O site devolve o link da
    // corrida e os dados da mensagem; a pessoa envia ao grupo de WhatsApp dos
    // motoboys pelo WhatsApp dela (o site não manda mensagem nenhuma). O
    // primeiro que aceitar pelo link leva. O pagamento do motoboy é por fora,
    // de quem vende para ele; a baixa do pedido continua manual. Ver
    // motoboyService.ts (assinaturas do link) e docs/FRETE_E_POSTAGEM.md §8.

    private static readonly MOTOBOY_SELECT = {
        id: true, status: true, frete_metodo: true, frete_valor: true, frete_distancia_km: true,
        usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true, grupo_comprador_id: true,
        frete_motoboy_nonce: true, frete_motoboy_chamado_em: true, frete_motoboy_valor: true,
        frete_motoboy_nome: true, frete_motoboy_whatsapp: true, frete_motoboy_aceito_em: true, frete_motoboy_avisou_em: true,
        frete_motoboy_usuario_id: true, frete_motoboy_pedido_em: true,
        endereco: { select: { cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true } },
        itens: { select: { titulo_snapshot: true, quantidade: true, nao_entregue: true } },
    } as const;

    /**
     * O estado da chamada para quem vende (fila de Entregas).
     *   pedido_em sem aceito_em : um entregador pediu e espera a confirmação
     *                             (nome e WhatsApp já aparecem, para decidir);
     *   aceito_em               : quem vende confirmou; os endereços abriram.
     */
    static motoboyDto(c: {
        frete_motoboy_nonce: string | null; frete_motoboy_chamado_em: Date | null; frete_motoboy_valor: unknown;
        frete_motoboy_nome: string | null; frete_motoboy_whatsapp: string | null; frete_motoboy_aceito_em: Date | null;
        frete_motoboy_avisou_em: Date | null; frete_motoboy_usuario_id: string | null; frete_motoboy_pedido_em: Date | null;
    }) {
        if (!c.frete_motoboy_nonce) return null;
        const alguem = !!(c.frete_motoboy_pedido_em || c.frete_motoboy_aceito_em);
        return {
            chamado_em: c.frete_motoboy_chamado_em,
            valor: decToNum(c.frete_motoboy_valor as any),
            pedido_em: c.frete_motoboy_pedido_em,
            aceito_em: c.frete_motoboy_aceito_em,
            nome: alguem ? c.frete_motoboy_nome : null,
            whatsapp: alguem ? c.frete_motoboy_whatsapp : null,
            // O entregador avisou que entregou. Não é a baixa: falta "Registrar entrega".
            avisou_entrega_em: c.frete_motoboy_aceito_em ? c.frete_motoboy_avisou_em : null,
            // Tem conta com documento de identidade aprovado pela moderação
            // (falso só com IDENTIDADE_EXIGIR=false, em desenvolvimento).
            identificado: alguem && !!c.frete_motoboy_usuario_id && IdentidadeService.exigida(),
        };
    }

    private static pontoResumo(e: { bairro: string | null; localidade: string | null; uf: string | null } | null) {
        return { bairro: (e?.bairro ?? '').trim() || null, cidade: e?.localidade ?? null, uf: e?.uf ?? null };
    }

    private static enderecoCompleto(e: { cep: string; logradouro: string | null; complemento: string | null; bairro: string | null; localidade: string | null; uf: string | null }) {
        return {
            logradouro: (e.logradouro ?? '').trim() || null,
            complemento: (e.complemento ?? '').trim() || null,
            bairro: (e.bairro ?? '').trim() || null,
            cidade: e.localidade, uf: e.uf, cep: e.cep,
        };
    }

    /** O que o grupo de motoboys pode ler antes de aceitar: bairros, distância e valor. Nada de rua, nome de quem compra ou telefone. */
    private static async resumoDaCorrida(c: Prisma.CompraGetPayload<{ select: typeof CompraMotoboy.MOTOBOY_SELECT }>) {
        const v = await CompraBase.dadosDeQuemVende(c);
        return {
            loja: v.nomeDeBalcao ?? v.base.nome,
            retirada: CompraMotoboy.pontoResumo(v.endereco),
            entrega: CompraMotoboy.pontoResumo(c.endereco),
            distancia_km: decToNum(c.frete_distancia_km),
            valor: decToNum(c.frete_motoboy_valor) ?? decToNum(c.frete_valor) ?? 0,
            volumes: c.itens.filter((i) => !i.nao_entregue).reduce((s, i) => s + i.quantidade, 0),
        };
    }

    /**
     * Chama o motoboy (ou devolve a chamada que já existe, para enviar de
     * novo). `valor` = quanto quem vende oferece pela corrida; sem ele, vale
     * a taxa de Delivery que o comprador pagou. Só muda enquanto ninguém aceitou.
     */
    static async chamarMotoboy(id: string, userId: string, valor: number | null = null) {
        await CompraBase.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({ where: { id }, select: CompraMotoboy.MOTOBOY_SELECT });
        if (!c) throw new NotFoundError('Pedido');
        if (c.frete_metodo !== 'local') throw new ValidationError('Este pedido não é de Delivery');
        if (!CompraBase.AGUARDANDO_ENTREGA.includes(c.status)) throw new ValidationError('Só dá para chamar o motoboy de um pedido pago que ainda não foi entregue');
        if (c.grupo_comprador_id) throw new ValidationError('Motoboy para compra em nome de grupo ainda não é suportado — entregue por conta própria');
        if (valor != null && (!Number.isFinite(valor) || valor < 0 || valor > 9999)) throw new ValidationError('Valor da corrida inválido');

        // Confere, antes de chamar, o que o motoboy vai precisar ao aceitar.
        const v = await CompraBase.dadosDeQuemVende(c);
        if (!v.endereco?.localidade) throw new ValidationError(`Falta o endereço ${v.quem} — é de lá que o motoboy retira o pedido`);
        if (!v.base.telefone) throw new ValidationError(`Falta o WhatsApp ${v.quem} — o motoboy precisa de um contato na retirada`);
        if (!c.endereco) throw new ValidationError('O pedido não tem endereço de entrega');

        let nonce = c.frete_motoboy_nonce;
        if (!nonce) {
            // Taxa fixa (ou mapa fora do ar no checkout): mede a rota agora,
            // se der, para a mensagem dizer a distância.
            let km = decToNum(c.frete_distancia_km);
            if (km == null) km = await RotaService.distanciaKm(v.endereco, c.endereco);
            nonce = novoNonce();
            const oferta = reais(valor ?? decToNum(c.frete_valor) ?? 0);
            const travou = await prisma.compra.updateMany({
                where: { id, frete_motoboy_nonce: null, status: { in: [...CompraBase.AGUARDANDO_ENTREGA] } },
                data: { frete_motoboy_nonce: nonce, frete_motoboy_chamado_em: new Date(), frete_motoboy_valor: oferta, ...(km != null ? { frete_distancia_km: km } : {}) },
            });
            if (travou.count === 0) {
                // Outra pessoa do grupo chamou no mesmo instante: vale a dela.
                const atual = await prisma.compra.findUnique({ where: { id }, select: { frete_motoboy_nonce: true } });
                if (!atual?.frete_motoboy_nonce) throw new ConflictError('O pedido mudou de estado — atualize a tela');
                nonce = atual.frete_motoboy_nonce;
            } else {
                await CompraBase.logEvento(prisma, id, c.status, c.status, 'chamar_motoboy', userId, `R$ ${oferta.toFixed(2)}`);
            }
        } else if (valor != null && !c.frete_motoboy_aceito_em && !c.frete_motoboy_pedido_em) {
            // O valor só muda enquanto ninguém pediu a corrida.
            await prisma.compra.updateMany({
                where: { id, frete_motoboy_nonce: nonce, frete_motoboy_aceito_em: null, frete_motoboy_pedido_em: null },
                data: { frete_motoboy_valor: reais(valor) },
            });
        }
        const fresco = await prisma.compra.findUniqueOrThrow({ where: { id }, select: CompraMotoboy.MOTOBOY_SELECT });
        return {
            ref: refDaCorrida(id, fresco.frete_motoboy_nonce as string),
            motoboy: CompraMotoboy.motoboyDto(fresco),
            resumo: await CompraMotoboy.resumoDaCorrida(fresco),
        };
    }

    /**
     * Desfaz a chamada: o link deixa de valer e, se alguém já tinha aceitado,
     * perde o acesso aos endereços. Serve para trocar de motoboy ou para
     * entregar por conta própria.
     */
    static async cancelarMotoboy(id: string, userId: string) {
        await CompraBase.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({ where: { id }, select: { status: true, frete_motoboy_nonce: true, frete_motoboy_nome: true, frete_motoboy_usuario_id: true, frete_motoboy_aceito_em: true } });
        if (!c) throw new NotFoundError('Pedido');
        if (!c.frete_motoboy_nonce) return { motoboy: null };
        await prisma.$transaction(async (tx) => {
            await tx.compra.update({ where: { id }, data: CompraMotoboy.MOTOBOY_LIMPO });
            const nota = !c.frete_motoboy_nome ? 'Ninguém tinha pedido' : c.frete_motoboy_aceito_em ? `Estava com: ${c.frete_motoboy_nome}` : `Tinha pedido: ${c.frete_motoboy_nome}`;
            await CompraBase.logEvento(tx, id, c.status, c.status, 'cancelar_motoboy', userId, nota);
        });
        // O entregador tem conta: fica sabendo que a corrida não é mais dele.
        await CompraBase.notify(c.frete_motoboy_usuario_id, userId, 'corrida_cancelada', 'Corrida cancelada', 'Quem vende cancelou a chamada desta entrega. Você não precisa mais ir.', id);
        return { motoboy: null };
    }

    private static readonly MOTOBOY_LIMPO = {
        frete_motoboy_nonce: null, frete_motoboy_chamado_em: null, frete_motoboy_valor: null,
        frete_motoboy_nome: null, frete_motoboy_whatsapp: null, frete_motoboy_aceito_em: null,
        frete_motoboy_avisou_em: null, frete_motoboy_usuario_id: null, frete_motoboy_pedido_em: null,
    } as const;

    /** O pedido do link, se o link ainda vale. Link errado, cancelado ou de outro pedido: "não existe". */
    private static async corridaPorRef(ref: unknown) {
        const lido = lerRef(ref);
        const c = lido ? await prisma.compra.findUnique({ where: { id: lido.compraId }, select: CompraMotoboy.MOTOBOY_SELECT }) : null;
        if (!lido || !c || !refConfere(c.id, c.frete_motoboy_nonce, lido.assinatura)) {
            throw new NotFoundError('Corrida');
        }
        return c;
    }

    /** Endereços completos e contatos: só para o entregador que quem vende confirmou, enquanto o pedido aguarda entrega. */
    private static async detalhesDaCorrida(c: Prisma.CompraGetPayload<{ select: typeof CompraMotoboy.MOTOBOY_SELECT }>) {
        const v = await CompraBase.dadosDeQuemVende(c);
        const [nomeComprador, zapComprador] = await Promise.all([
            prisma.usuarioNome.findFirst({ where: { usuario_id: c.usuario_comprador_id }, orderBy: { timestamp: 'desc' }, select: { nome: true } }),
            prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: c.usuario_comprador_id, deleted_at: null }, orderBy: { added_at: 'asc' }, select: { whatsapp_number: true } }),
        ]);
        return {
            retirada: { nome: v.nomeDeBalcao ?? v.base.nome, whatsapp: v.base.telefone, endereco: v.endereco ? CompraMotoboy.enderecoCompleto(v.endereco) : null },
            entrega: { nome: nomeComprador?.nome ?? null, whatsapp: zapComprador?.whatsapp_number ?? null, endereco: c.endereco ? CompraMotoboy.enderecoCompleto(c.endereco) : null },
            itens: c.itens.filter((i) => !i.nao_entregue).map((i) => ({ titulo: i.titulo_snapshot, quantidade: i.quantidade })),
        };
    }

    /** Quem está logado é o entregador que pediu (ou levou) esta corrida? */
    private static corridaEhDe(c: { frete_motoboy_usuario_id: string | null }, userId: string | null): boolean {
        return !!userId && c.frete_motoboy_usuario_id === userId;
    }

    /**
     * O que a página da corrida e a de cadastro mostram a quem está logado:
     * nome, CPF e WhatsApp da conta e o estado do documento de identidade.
     * `pode` = já pode pedir corridas (nome, CPF e identidade aprovada). O
     * CPF é o da própria pessoa; ninguém mais recebe este retorno.
     */
    static async situacaoDoEntregador(userId: string) {
        const [nome, conta, zap, identidade] = await Promise.all([
            prisma.usuarioNome.findFirst({ where: { usuario_id: userId }, orderBy: { timestamp: 'desc' }, select: { nome: true } }),
            prisma.usuario.findUnique({ where: { id: userId }, select: { cpf: true } }),
            prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: userId, deleted_at: null }, orderBy: { added_at: 'asc' }, select: { whatsapp_number: true } }),
            IdentidadeService.status(userId),
        ]);
        const nomeDaConta = (nome?.nome ?? '').replace(/\s+/g, ' ').trim() || null;
        const identidadeOk = identidade.status === 'aprovada' || !IdentidadeService.exigida();
        const cpf = conta?.cpf ?? null;
        return {
            nome: nomeDaConta,
            cpf,
            whatsapp: zap?.whatsapp_number ?? null,
            identidade: identidade.status,
            identidade_motivo: identidade.motivo,
            pode: identidadeOk && !!nomeDaConta && !!cpf,
        };
    }

    /**
     * A página da corrida. Abrir é público (o login é opcional): quem só tem
     * o link vê bairros, distância e valor. `userId` = quem está logado.
     *   aberta     : ninguém pediu — resumo; logado, também `voce`.
     *   aguardando : quem pede é o entregador que pediu e espera quem vende.
     *   reservada  : outro entregador pediu e espera — nenhum dado.
     *   sua        : quem vende confirmou você — resumo + endereços e contatos.
     *   aceita     : quem vende confirmou outro — nenhum dado.
     *   encerrada  : o pedido já foi entregue ou cancelado — nenhum dado.
     */
    static async verCorrida(ref: unknown, userId: string | null = null) {
        const c = await CompraMotoboy.corridaPorRef(ref);
        if (!CompraBase.AGUARDANDO_ENTREGA.includes(c.status)) return { situacao: 'encerrada' as const };
        const meu = CompraMotoboy.corridaEhDe(c, userId);
        if (c.frete_motoboy_aceito_em) {
            if (!meu) return { situacao: 'aceita' as const };
            return {
                situacao: 'sua' as const, avisou_entrega_em: c.frete_motoboy_avisou_em,
                resumo: await CompraMotoboy.resumoDaCorrida(c), detalhes: await CompraMotoboy.detalhesDaCorrida(c),
            };
        }
        if (c.frete_motoboy_pedido_em) {
            if (!meu) return { situacao: 'reservada' as const };
            return { situacao: 'aguardando' as const, resumo: await CompraMotoboy.resumoDaCorrida(c) };
        }
        return { situacao: 'aberta' as const, resumo: await CompraMotoboy.resumoDaCorrida(c), voce: userId ? await CompraMotoboy.situacaoDoEntregador(userId) : null };
    }

    /**
     * O entregador pede a corrida (D125). Só com conta e documento de
     * identidade aprovado pela moderação. O nome é o da conta; o WhatsApp é o
     * que ele confirma no formulário. O primeiro a pedir reserva a corrida,
     * mas NÃO vê endereço nenhum: quem vende confirma ou recusa.
     */
    static async pedirCorrida(ref: unknown, userId: string, entrada: { whatsapp?: unknown }) {
        const c = await CompraMotoboy.corridaPorRef(ref);
        if (!CompraBase.AGUARDANDO_ENTREGA.includes(c.status)) throw new ConflictError('Esta corrida já foi encerrada');
        // Quem comprou e quem vende este pedido não são o entregador dele.
        if (c.usuario_comprador_id === userId) throw new ValidationError('Este pedido é seu: quem comprou não pode pedir a corrida da própria entrega');
        if (await CompraBase.isSellerParty(c, userId)) throw new ValidationError('Você é quem vende este pedido: para entregar por conta própria, cancele a chamada do motoboy');
        const eu = await CompraMotoboy.situacaoDoEntregador(userId);
        if (!eu.nome) throw new ValidationError('Cadastre o seu nome na conta antes de pedir uma corrida');
        if (!eu.cpf) throw new ValidationError('Cadastre o seu CPF na conta antes de pedir uma corrida');
        if (!eu.pode) {
            throw new ForbiddenError(eu.identidade === 'pendente'
                ? 'Seu documento de identidade está em análise. Você poderá pedir corridas quando a moderação aprovar'
                : 'Para pedir corridas, envie o seu documento de identidade e aguarde a aprovação');
        }
        const whatsapp = whatsappBr(entrada?.whatsapp);
        if (!whatsapp) throw new ValidationError('Informe o seu WhatsApp com DDD');
        const nome = eu.nome.slice(0, 80);
        const pediu = await prisma.compra.updateMany({
            where: {
                id: c.id, frete_motoboy_nonce: c.frete_motoboy_nonce, frete_motoboy_pedido_em: null, frete_motoboy_aceito_em: null,
                status: { in: [...CompraBase.AGUARDANDO_ENTREGA] },
            },
            data: { frete_motoboy_nome: nome, frete_motoboy_whatsapp: whatsapp, frete_motoboy_usuario_id: userId, frete_motoboy_pedido_em: new Date() },
        });
        if (pediu.count === 0) throw new ConflictError('Outro entregador já pediu esta corrida');
        await CompraBase.logEvento(prisma, c.id, c.status, c.status, 'motoboy_pediu', userId, nome);
        await CompraBase.notifySellers(c.id, c.usuario_vendedor_id, userId, 'motoboy_pediu', 'Entregador quer a corrida', `${nome} quer fazer a entrega do pedido. Confirme ou recuse no card do pedido, em Entregas.`, true);
        return CompraMotoboy.verCorrida(ref, userId);
    }

    /**
     * Quem vende confirma o entregador que pediu: só agora os endereços e
     * contatos abrem para ele. A escolha de quem entrega é de quem vende.
     */
    static async confirmarMotoboy(id: string, userId: string) {
        await CompraBase.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({ where: { id }, select: CompraMotoboy.MOTOBOY_SELECT });
        if (!c) throw new NotFoundError('Pedido');
        if (!c.frete_motoboy_pedido_em || !c.frete_motoboy_usuario_id) throw new ValidationError('Nenhum entregador pediu esta corrida');
        if (!c.frete_motoboy_aceito_em) {
            const confirmou = await prisma.compra.updateMany({
                where: {
                    id, frete_motoboy_nonce: c.frete_motoboy_nonce, frete_motoboy_usuario_id: c.frete_motoboy_usuario_id,
                    frete_motoboy_aceito_em: null, status: { in: [...CompraBase.AGUARDANDO_ENTREGA] },
                },
                data: { frete_motoboy_aceito_em: new Date() },
            });
            if (confirmou.count === 0) throw new ConflictError('O pedido mudou de estado — atualize a tela');
            await CompraBase.logEvento(prisma, id, c.status, c.status, 'confirmar_motoboy', userId, c.frete_motoboy_nome);
            await CompraBase.notify(c.frete_motoboy_usuario_id, userId, 'corrida_confirmada', 'Corrida confirmada', 'Quem vende confirmou você para a entrega. Abra o link da corrida para ver os endereços e os contatos.', id);
        }
        const fresco = await prisma.compra.findUniqueOrThrow({ where: { id }, select: CompraMotoboy.MOTOBOY_SELECT });
        return { motoboy: CompraMotoboy.motoboyDto(fresco) };
    }

    /**
     * Quem vende recusa o entregador que pediu: o pedido dele é apagado e o
     * mesmo link volta a ficar aberto para outro. (Depois de confirmado, o
     * caminho é "Trocar de motoboy", que mata o link.)
     */
    static async recusarMotoboy(id: string, userId: string) {
        await CompraBase.assertPodeEntregar(id, userId);
        const c = await prisma.compra.findUnique({ where: { id }, select: CompraMotoboy.MOTOBOY_SELECT });
        if (!c) throw new NotFoundError('Pedido');
        if (!c.frete_motoboy_pedido_em) throw new ValidationError('Nenhum entregador pediu esta corrida');
        if (c.frete_motoboy_aceito_em) throw new ValidationError('Este entregador já foi confirmado. Para tirar a corrida dele, use "Trocar de motoboy"');
        const recusou = await prisma.compra.updateMany({
            where: { id, frete_motoboy_nonce: c.frete_motoboy_nonce, frete_motoboy_usuario_id: c.frete_motoboy_usuario_id, frete_motoboy_aceito_em: null },
            data: { frete_motoboy_nome: null, frete_motoboy_whatsapp: null, frete_motoboy_usuario_id: null, frete_motoboy_pedido_em: null },
        });
        if (recusou.count === 0) throw new ConflictError('O pedido mudou de estado — atualize a tela');
        await CompraBase.logEvento(prisma, id, c.status, c.status, 'recusar_motoboy', userId, c.frete_motoboy_nome);
        await CompraBase.notify(c.frete_motoboy_usuario_id, userId, 'corrida_recusada', 'Corrida não confirmada', 'Quem vende não confirmou você para esta entrega.', id);
        const fresco = await prisma.compra.findUniqueOrThrow({ where: { id }, select: CompraMotoboy.MOTOBOY_SELECT });
        return { motoboy: CompraMotoboy.motoboyDto(fresco) };
    }

    /**
     * O entregador confirmado avisa que entregou (2026-12-11). NÃO dá a
     * baixa: a baixa começa o prazo de arrependimento e libera o repasse, e é
     * de quem vende. O aviso grava o instante, entra no histórico do pedido e
     * manda uma notificação a quem vende, que confere e toca em "Registrar
     * entrega". Avisar de novo não repete a notificação.
     */
    static async avisarEntregaDaCorrida(ref: unknown, userId: string) {
        const c = await CompraMotoboy.corridaPorRef(ref);
        if (!CompraBase.AGUARDANDO_ENTREGA.includes(c.status)) throw new ConflictError('Esta corrida já foi encerrada');
        // Não confirmado, ou de outra pessoa: a mesma resposta de link que não existe.
        if (!c.frete_motoboy_aceito_em || !CompraMotoboy.corridaEhDe(c, userId)) throw new NotFoundError('Corrida');
        const avisou = await prisma.compra.updateMany({
            where: {
                id: c.id, frete_motoboy_nonce: c.frete_motoboy_nonce, frete_motoboy_usuario_id: userId,
                frete_motoboy_aceito_em: { not: null }, frete_motoboy_avisou_em: null,
                status: { in: [...CompraBase.AGUARDANDO_ENTREGA] },
            },
            data: { frete_motoboy_avisou_em: new Date() },
        });
        if (avisou.count === 1) {
            const nome = c.frete_motoboy_nome ?? 'O entregador';
            await CompraBase.logEvento(prisma, c.id, c.status, c.status, 'motoboy_avisou', userId, c.frete_motoboy_nome);
            await CompraBase.notifySellers(c.id, c.usuario_vendedor_id, userId, 'motoboy_avisou', 'Motoboy avisou que entregou', `${nome} avisou que entregou o pedido. Confira e toque em "Registrar entrega", em Entregas.`, true);
        }
        // Lê de novo: entre o aviso e a leitura quem vende pode ter cancelado
        // a chamada ou registrado a entrega.
        return CompraMotoboy.verCorrida(ref, userId);
    }
}
