"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FreteService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const marketplaceUtils_1 = require("./marketplaceUtils");
const correiosFreteService_1 = require("./correiosFreteService");
/** Endereço da retirada em uma linha, para o comprador saber onde buscar. */
function enderecoLegivel(e) {
    if (!e)
        return null;
    const cidade = e.localidade && e.uf ? `${e.localidade}/${e.uf}` : e.localidade ?? null;
    const partes = [e.logradouro, e.bairro, cidade].filter(Boolean);
    return partes.length > 0 ? partes.join(', ') : null;
}
/** Último evento não-DELETE por endereço → endereço "atual" do usuário. */
async function enderecoAtualDoUsuario(usuarioId) {
    const events = await prismaClient_1.prisma.usuarioEndereco.findMany({
        where: { usuario_id: usuarioId },
        orderBy: { timestamp: 'desc' },
        include: { endereco: { select: { cep: true, localidade: true, uf: true, ibge_code: true, logradouro: true, bairro: true } } },
    });
    const seen = new Set();
    for (const ev of events) {
        if (seen.has(ev.endereco_id))
            continue;
        seen.add(ev.endereco_id);
        if (ev.modification_type !== 'DELETE')
            return ev.endereco;
    }
    return null;
}
async function enderecoDoGrupo(grupoId) {
    const row = (await prismaClient_1.prisma.grupoEndereco.findFirst({
        where: { grupo_id: grupoId, deleted: false, principal: true },
        orderBy: { created_at: 'desc' },
        include: { endereco: { select: { cep: true, localidade: true, uf: true, ibge_code: true, logradouro: true, bairro: true } } },
    })) ??
        (await prismaClient_1.prisma.grupoEndereco.findFirst({
            where: { grupo_id: grupoId, deleted: false },
            orderBy: { created_at: 'desc' },
            include: { endereco: { select: { cep: true, localidade: true, uf: true, ibge_code: true, logradouro: true, bairro: true } } },
        }));
    return row?.endereco ?? null;
}
/** Config de entrega do "dono" da venda: o grupo (listing grupo-branded) ou o usuário. */
async function entregaConfig(sellerId, grupoId) {
    if (grupoId) {
        const [g, cidades] = await Promise.all([
            prismaClient_1.prisma.grupo.findUnique({
                where: { id: grupoId },
                select: { entrega_local_valor: true, envio_correios: true, retirada_local: true },
            }),
            prismaClient_1.prisma.entregaLocalCidade.findMany({
                where: { grupo_id: grupoId },
                select: { cidade: true, uf: true, ibge_code: true },
            }),
        ]);
        return {
            entrega_local_valor: g ? (0, marketplaceUtils_1.decToNum)(g.entrega_local_valor) : null,
            envio_correios: g?.envio_correios ?? false,
            retirada_local: g?.retirada_local ?? false,
            origem: await enderecoDoGrupo(grupoId),
            cidades,
        };
    }
    if (sellerId) {
        const [u, cidades] = await Promise.all([
            prismaClient_1.prisma.usuario.findUnique({
                where: { id: sellerId },
                select: { entrega_local_valor: true, envio_correios: true, retirada_local: true },
            }),
            prismaClient_1.prisma.entregaLocalCidade.findMany({
                where: { usuario_id: sellerId },
                select: { cidade: true, uf: true, ibge_code: true },
            }),
        ]);
        return {
            entrega_local_valor: u ? (0, marketplaceUtils_1.decToNum)(u.entrega_local_valor) : null,
            envio_correios: u?.envio_correios ?? false,
            retirada_local: u?.retirada_local ?? false,
            origem: await enderecoAtualDoUsuario(sellerId),
            cidades,
        };
    }
    return { entrega_local_valor: null, envio_correios: false, retirada_local: false, origem: null, cidades: [] };
}
class FreteService {
    /**
     * Avalia a entrega de um carrinho para um endereço de destino. `itens` no
     * mesmo shape do checkout (produto_unidade_tipo_id + quantidade).
     */
    static async avaliar(userId, itens, enderecoId, grupoCompradorId = null) {
        if (!Array.isArray(itens) || itens.length === 0)
            throw new errorHandler_1.ValidationError('Carrinho vazio');
        const destino = await this.destinoDoComprador(userId, enderecoId, grupoCompradorId);
        // Merge de linhas duplicadas (mesma variante).
        const merged = new Map();
        for (const it of itens) {
            const qty = it.quantidade ?? 1;
            if (!Number.isInteger(qty) || qty < 1)
                throw new errorHandler_1.ValidationError('Quantidade inválida');
            merged.set(it.produto_unidade_tipo_id, (merged.get(it.produto_unidade_tipo_id) ?? 0) + qty);
        }
        const tipos = await prismaClient_1.prisma.produtoUnidadeTipo.findMany({
            where: { id: { in: [...merged.keys()] } },
            select: {
                id: true,
                produto: {
                    select: {
                        usuario_vendedor_id: true,
                        grupo_vendedor_id: true,
                        enviavel_correios: true,
                        peso_gramas: true,
                        altura_cm: true,
                        largura_cm: true,
                        comprimento_cm: true,
                        titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } },
                    },
                },
            },
        });
        if (tipos.length !== merged.size)
            throw new errorHandler_1.NotFoundError('Variante');
        // Particionamento igual ao do checkout: anúncios grupo-branded agrupam
        // pelo GRUPO (produtores diferentes do mesmo grupo compartilham uma
        // entrega — é o grupo quem entrega); anúncios pessoais, pelo vendedor.
        const grupos = new Map();
        for (const t of tipos) {
            const p = t.produto;
            const key = p.grupo_vendedor_id ? `g:${p.grupo_vendedor_id}` : `u:${p.usuario_vendedor_id ?? ''}`;
            const g = grupos.get(key) ?? {
                sellerId: p.grupo_vendedor_id ? null : p.usuario_vendedor_id,
                grupoId: p.grupo_vendedor_id,
                itens: [],
            };
            g.itens.push({
                produto_unidade_tipo_id: t.id,
                quantidade: merged.get(t.id),
                titulo: p.titulos[0]?.titulo ?? null,
                enviavel_correios: p.enviavel_correios,
                peso_gramas: p.peso_gramas ?? correiosFreteService_1.PESO_DEFAULT_GRAMAS,
                altura_cm: p.altura_cm ?? correiosFreteService_1.DIM_MINIMA.alturaCm,
                largura_cm: p.largura_cm ?? correiosFreteService_1.DIM_MINIMA.larguraCm,
                comprimento_cm: p.comprimento_cm ?? correiosFreteService_1.DIM_MINIMA.comprimentoCm,
            });
            grupos.set(key, g);
        }
        const out = [];
        for (const g of grupos.values()) {
            out.push(await this.avaliarGrupo(g.sellerId, g.grupoId, g.itens, destino));
        }
        return { grupos: out };
    }
    static async avaliarGrupo(sellerId, grupoId, itens, destino) {
        const cfg = await entregaConfig(sellerId, grupoId);
        // Área atendida: o próprio município do vendedor + as cidades que ele
        // declarou (entrega_local_cidade). Vale para os DOIS métodos presenciais
        // — entrega local (ele leva) e retirada (o comprador busca).
        const cobreDestino = (0, marketplaceUtils_1.areaCobreDestino)(cfg.origem, cfg.cidades, destino);
        const localDisponivel = cfg.entrega_local_valor != null && cobreDestino;
        const retiradaDisponivel = cfg.retirada_local && cobreDestino;
        const enviaveis = itens.filter((i) => i.enviavel_correios);
        const naoEnviaveis = itens.filter((i) => !i.enviavel_correios);
        const correiosDisponivel = cfg.envio_correios && enviaveis.length > 0 && Boolean(cfg.origem?.cep) && Boolean(destino.cep);
        const opcoes = [];
        if (localDisponivel) {
            opcoes.push({ metodo: 'local', valor: Math.round((cfg.entrega_local_valor ?? 0) * 100) / 100 });
        }
        // Retirada: sem custo, na mesma área da entrega local.
        if (retiradaDisponivel) {
            opcoes.push({ metodo: 'retirada', valor: 0, endereco: enderecoLegivel(cfg.origem) });
        }
        if (correiosDisponivel) {
            // Peso = Σ qty × peso; dimensões = máximo por eixo (aproximação de
            // um volume só — bom o bastante para o MVP).
            const peso = enviaveis.reduce((s, i) => s + i.peso_gramas * i.quantidade, 0);
            const cot = await correiosFreteService_1.CorreiosFreteService.cotar({
                cepOrigem: cfg.origem.cep,
                cepDestino: destino.cep,
                pesoGramas: peso,
                alturaCm: Math.max(...enviaveis.map((i) => i.altura_cm)),
                larguraCm: Math.max(...enviaveis.map((i) => i.largura_cm)),
                comprimentoCm: Math.max(...enviaveis.map((i) => i.comprimento_cm)),
            });
            opcoes.push({ metodo: 'correios', ...cot });
        }
        // Retirada disponível cobre tudo (o comprador busca no local), então
        // nada fica órfão. Sem entrega local nem retirada: perecíveis
        // ficam órfãos mesmo que o correios cubra o resto; sem método nenhum,
        // TODOS os itens ficam órfãos.
        const itens_sem_entrega = [];
        if (!localDisponivel && !retiradaDisponivel) {
            const orfaos = correiosDisponivel || opcoes.length > 0 ? naoEnviaveis : itens;
            for (const i of orfaos) {
                itens_sem_entrega.push({
                    produto_unidade_tipo_id: i.produto_unidade_tipo_id,
                    titulo: i.titulo,
                    motivo: i.enviavel_correios
                        ? 'Vendedor não entrega na sua região'
                        : 'Produto perecível — só por Delivery do vendedor, e ele não entrega na sua região',
                });
            }
        }
        return {
            usuario_vendedor_id: sellerId,
            grupo_vendedor_id: grupoId,
            opcoes,
            itens_sem_entrega,
            itens_so_correios: !localDisponivel && !retiradaDisponivel && correiosDisponivel
                ? enviaveis.map((i) => i.produto_unidade_tipo_id)
                : [],
        };
    }
    /**
     * Resolve e valida a escolha de frete de UM grupo de venda no checkout —
     * recalcula o valor no servidor (nunca confia no cliente). Devolve o que
     * o CompraService grava na compra.
     */
    static async resolverEscolha(sellerId, grupoId, itens, destino, metodo) {
        const aval = await this.avaliarGrupo(sellerId, grupoId, itens, destino);
        if (aval.itens_sem_entrega.length > 0) {
            const nomes = aval.itens_sem_entrega.map((i) => i.titulo ?? i.produto_unidade_tipo_id).join(', ');
            throw new errorHandler_1.ValidationError(`Itens sem opção de entrega para o seu endereço: ${nomes}. Remova-os do carrinho.`);
        }
        const opcao = aval.opcoes.find((o) => o.metodo === metodo);
        if (!opcao)
            throw new errorHandler_1.ValidationError(`Método de entrega "${metodo}" indisponível para este vendedor`);
        if (opcao.metodo === 'local') {
            return { metodo: 'local', valor: opcao.valor, servico: 'local', prazo_dias: null };
        }
        // Retirada não tem frete nem prazo: o comprador busca quando combinar.
        if (opcao.metodo === 'retirada') {
            return { metodo: 'retirada', valor: 0, servico: 'retirada', prazo_dias: null };
        }
        return { metodo: 'correios', valor: opcao.valor, servico: opcao.servico, prazo_dias: opcao.prazo_dias };
    }
    /** Monta os ItemAvaliado a partir dos tipos já carregados pelo checkout. */
    static itemAvaliado(t) {
        return {
            produto_unidade_tipo_id: t.id,
            quantidade: t.quantidade,
            titulo: t.titulo,
            enviavel_correios: t.produto.enviavel_correios,
            peso_gramas: t.produto.peso_gramas ?? correiosFreteService_1.PESO_DEFAULT_GRAMAS,
            altura_cm: t.produto.altura_cm ?? correiosFreteService_1.DIM_MINIMA.alturaCm,
            largura_cm: t.produto.largura_cm ?? correiosFreteService_1.DIM_MINIMA.larguraCm,
            comprimento_cm: t.produto.comprimento_cm ?? correiosFreteService_1.DIM_MINIMA.comprimentoCm,
        };
    }
    /**
     * Endereço-resumo do destino a partir de um endereco_id do comprador —
     * ou, em compra em nome do grupo, de um endereço DO GRUPO (não deletado).
     * A posse do endereço é conferida aqui; o grant no grupo é conferido por
     * quem chama (checkout).
     */
    static async destinoDoComprador(userId, enderecoId, grupoCompradorId = null) {
        const sel = { select: { cep: true, localidade: true, uf: true, ibge_code: true } };
        if (grupoCompradorId) {
            const link = await prismaClient_1.prisma.grupoEndereco.findFirst({
                where: { grupo_id: grupoCompradorId, endereco_id: enderecoId, deleted: false },
                include: { endereco: sel },
            });
            if (!link)
                throw new errorHandler_1.ValidationError('Escolha um endereço do grupo para a entrega — endereço pessoal não vale em compra em nome do grupo');
            return link.endereco;
        }
        const link = await prismaClient_1.prisma.usuarioEndereco.findFirst({
            where: { usuario_id: userId, endereco_id: enderecoId },
            include: { endereco: sel },
        });
        if (!link)
            throw new errorHandler_1.ValidationError('Endereço de entrega inválido');
        return link.endereco;
    }
}
exports.FreteService = FreteService;
//# sourceMappingURL=freteService.js.map