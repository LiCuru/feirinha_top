import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { decToNum, areaCobreDestino, CidadeCobertura } from './marketplaceUtils';
import { CotacaoFrete, PESO_DEFAULT_GRAMAS, DIM_MINIMA } from './pacoteFrete';
import { MelhorEnvioService, valorSegurado, despachoLevaSeguro } from './melhorEnvioService';
import { RotaService, valorDelivery } from './rotaService';

/**
 * Avaliação de entrega do carrinho — decide, por grupo de venda (vendedor ×
 * grupo), quais métodos de entrega existem e o que cada um custa:
 *
 *   local    : Delivery — o vendedor entrega (ele mesmo ou por motoboy).
 *              Taxa fixa (usuario/grupo.entrega_local_valor; NULL = não
 *              oferece) mais, desde 2026-11-30 (D114), um valor por km de
 *              rota (entrega_local_km_valor; NULL = só a taxa). Os km vêm
 *              do RotaService, medidos entre o endereço de quem vende e o
 *              de quem compra. Se o mapa não responder, cobra-se só a taxa
 *              fixa (`estimado: true`): a diferença fica com quem vende, e
 *              o checkout não cai.
 *              Disponível quando o comprador está no MESMO município do
 *              vendedor (ibge_code do endereço, com fallback localidade+UF)
 *              OU numa das cidades que o vendedor declarou atender
 *              (entrega_local_cidade — configurável no perfil/grupo).
 *   correios : despacho por transportadora — SÓ pelo Melhor Envio desde
 *              2026-12-05 (D117). Exige o opt-in do vendedor
 *              (envio_correios), a conta do Melhor Envio dele (ou do grupo)
 *              CONECTADA, e vale só para os itens com
 *              produto_venda.enviavel_correios = TRUE (não perecíveis). A
 *              cotação vem da conta dele — o preço que ele paga ao comprar a
 *              etiqueta pelo pedido — e a opção diz a transportadora e se há
 *              coleta. O nome do método ficou 'correios' por história:
 *              permissões, baixa e histórico são os mesmos. NÃO há mais
 *              estimativa: sem conta conectada, sem serviço para o trecho ou
 *              com a API deles fora do ar, a opção de despacho simplesmente
 *              não aparece (os outros métodos seguem; o checkout não cai).
 *   retirada : o COMPRADOR busca no endereço do vendedor (opt-in
 *              retirada_local). Frete 0, e vale para a MESMA área da entrega
 *              local (município do vendedor + cidades declaradas) — é a
 *              região que o vendedor atende, seja levando ou recebendo.
 *
 * Itens perecíveis (enviavel_correios = FALSE) de um vendedor sem entrega
 * local NEM retirada disponível entram em `itens_sem_entrega` — o frontend
 * avisa com um modal e os remove do carrinho antes do checkout.
 *
 * O frete NÃO entra na base de comissão: é somado ao total e creditado 100%
 * ao produtor (ver CompraService.computeSplit).
 */

export type FreteMetodo = 'local' | 'correios' | 'retirada';

export interface FreteEscolha {
    usuario_vendedor_id: string | null;
    grupo_vendedor_id: string | null;
    metodo: FreteMetodo;
}

interface EnderecoResumo {
    cep: string | null;
    localidade: string | null;
    uf: string | null;
    ibge_code: string | null;
    // Na ORIGEM (endereço do vendedor/grupo) é o que o comprador lê para ir
    // buscar na retirada; nos dois lados, o que mede a rota do Delivery por km.
    logradouro?: string | null;
    bairro?: string | null;
}

/** Endereço da retirada em uma linha, para o comprador saber onde buscar. */
function enderecoLegivel(e: EnderecoResumo | null): string | null {
    if (!e) return null;
    const cidade = e.localidade && e.uf ? `${e.localidade}/${e.uf}` : e.localidade ?? null;
    const partes = [e.logradouro, e.bairro, cidade].filter(Boolean);
    return partes.length > 0 ? partes.join(', ') : null;
}

// A regra de cobertura (mesmo município OU cidade declarada) vive em
// marketplaceUtils — o selo do card no browse usa exatamente a mesma, para
// que o que o comprador vê na vitrine case com o que o checkout aceita.
type CidadeEntrega = CidadeCobertura;

/** Último evento não-DELETE por endereço → endereço "atual" do usuário. */
async function enderecoAtualDoUsuario(usuarioId: string): Promise<EnderecoResumo | null> {
    const events = await prisma.usuarioEndereco.findMany({
        where: { usuario_id: usuarioId },
        orderBy: { timestamp: 'desc' },
        include: { endereco: { select: { cep: true, localidade: true, uf: true, ibge_code: true, logradouro: true, bairro: true } } },
    });
    const seen = new Set<string>();
    for (const ev of events) {
        if (seen.has(ev.endereco_id)) continue;
        seen.add(ev.endereco_id);
        if (ev.modification_type !== 'DELETE') return ev.endereco;
    }
    return null;
}

async function enderecoDoGrupo(grupoId: string): Promise<EnderecoResumo | null> {
    const row =
        (await prisma.grupoEndereco.findFirst({
            where: { grupo_id: grupoId, deleted: false, principal: true },
            orderBy: { created_at: 'desc' },
            include: { endereco: { select: { cep: true, localidade: true, uf: true, ibge_code: true, logradouro: true, bairro: true } } },
        })) ??
        (await prisma.grupoEndereco.findFirst({
            where: { grupo_id: grupoId, deleted: false },
            orderBy: { created_at: 'desc' },
            include: { endereco: { select: { cep: true, localidade: true, uf: true, ibge_code: true, logradouro: true, bairro: true } } },
        }));
    return row?.endereco ?? null;
}

interface EntregaConfig {
    entrega_local_valor: number | null;
    /** R$ por km de rota, somado à taxa. NULL = só a taxa fixa. */
    entrega_local_km_valor: number | null;
    envio_correios: boolean;
    /** O despacho leva seguro (chave de quem vende + perfil fiscal; ver despachoLevaSeguro). */
    despacho_com_seguro: boolean;
    /** Opt-in de retirada no local (o comprador busca no endereço do vendedor). */
    retirada_local: boolean;
    origem: EnderecoResumo | null;
    /** Cidades que o vendedor declarou atender na entrega local (além do próprio município). */
    cidades: CidadeEntrega[];
}

/** Config de entrega do "dono" da venda: o grupo (listing grupo-branded) ou o usuário. */
async function entregaConfig(sellerId: string | null, grupoId: string | null): Promise<EntregaConfig> {
    if (grupoId) {
        const [g, cidades] = await Promise.all([
            prisma.grupo.findUnique({
                where: { id: grupoId },
                select: { entrega_local_valor: true, entrega_local_km_valor: true, envio_correios: true, retirada_local: true, despacho_com_seguro: true, perfil_fiscal: true },
            }),
            prisma.entregaLocalCidade.findMany({
                where: { grupo_id: grupoId },
                select: { cidade: true, uf: true, ibge_code: true },
            }),
        ]);
        return {
            entrega_local_valor: g ? decToNum(g.entrega_local_valor) : null,
            entrega_local_km_valor: g ? decToNum(g.entrega_local_km_valor) : null,
            envio_correios: g?.envio_correios ?? false,
            despacho_com_seguro: despachoLevaSeguro(g?.perfil_fiscal, g?.despacho_com_seguro ?? true),
            retirada_local: g?.retirada_local ?? false,
            origem: await enderecoDoGrupo(grupoId),
            cidades,
        };
    }
    if (sellerId) {
        const [u, cidades] = await Promise.all([
            prisma.usuario.findUnique({
                where: { id: sellerId },
                select: { entrega_local_valor: true, entrega_local_km_valor: true, envio_correios: true, retirada_local: true, despacho_com_seguro: true, perfil_fiscal: true },
            }),
            prisma.entregaLocalCidade.findMany({
                where: { usuario_id: sellerId },
                select: { cidade: true, uf: true, ibge_code: true },
            }),
        ]);
        return {
            entrega_local_valor: u ? decToNum(u.entrega_local_valor) : null,
            entrega_local_km_valor: u ? decToNum(u.entrega_local_km_valor) : null,
            envio_correios: u?.envio_correios ?? false,
            despacho_com_seguro: despachoLevaSeguro(u?.perfil_fiscal, u?.despacho_com_seguro ?? true),
            retirada_local: u?.retirada_local ?? false,
            origem: await enderecoAtualDoUsuario(sellerId),
            cidades,
        };
    }
    return { entrega_local_valor: null, entrega_local_km_valor: null, envio_correios: false, despacho_com_seguro: true, retirada_local: false, origem: null, cidades: [] };
}

interface ItemAvaliado {
    produto_unidade_tipo_id: string;
    quantidade: number;
    titulo: string | null;
    enviavel_correios: boolean;
    /** Preço atual da variante: entra no valor segurado da cotação do despacho. */
    preco_unitario: number;
    peso_gramas: number;
    altura_cm: number;
    largura_cm: number;
    comprimento_cm: number;
}

export interface GrupoFreteAvaliado {
    usuario_vendedor_id: string | null;
    grupo_vendedor_id: string | null;
    opcoes: Array<
        // Com valor por km: `distancia_km` medida e `por_km` cobrado.
        // `estimado` = o mapa não respondeu e o valor é só a taxa fixa.
        | { metodo: 'local'; valor: number; distancia_km?: number | null; por_km?: number | null; estimado?: boolean }
        | ({ metodo: 'correios' } & CotacaoFrete)
        // `endereco` = onde buscar (para o comprador ler antes de escolher).
        | { metodo: 'retirada'; valor: 0; endereco: string | null }
    >;
    /** Itens que NENHUM método cobre (perecível + sem entrega local e sem
     *  retirada) — o frontend remove do carrinho após avisar com o modal. */
    itens_sem_entrega: Array<{ produto_unidade_tipo_id: string; titulo: string | null; motivo: string }>;
    /** Itens cobertos apenas pelo correios (informativo para o front). */
    itens_so_correios: string[];
}

export class FreteService {
    /**
     * Avalia a entrega de um carrinho para um endereço de destino. `itens` no
     * mesmo shape do checkout (produto_unidade_tipo_id + quantidade).
     */
    static async avaliar(
        userId: string,
        itens: { produto_unidade_tipo_id: string; quantidade?: number | null }[],
        enderecoId: string,
        grupoCompradorId: string | null = null,
    ): Promise<{ grupos: GrupoFreteAvaliado[] }> {
        if (!Array.isArray(itens) || itens.length === 0) throw new ValidationError('Carrinho vazio');
        const destino = await this.destinoDoComprador(userId, enderecoId, grupoCompradorId);

        // Merge de linhas duplicadas (mesma variante).
        const merged = new Map<string, number>();
        for (const it of itens) {
            const qty = it.quantidade ?? 1;
            if (!Number.isInteger(qty) || qty < 1) throw new ValidationError('Quantidade inválida');
            merged.set(it.produto_unidade_tipo_id, (merged.get(it.produto_unidade_tipo_id) ?? 0) + qty);
        }

        const tipos = await prisma.produtoUnidadeTipo.findMany({
            where: { id: { in: [...merged.keys()] } },
            select: {
                id: true,
                precos: { orderBy: { created_at: 'desc' }, take: 1, select: { preco_unitario: true } },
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
        if (tipos.length !== merged.size) throw new NotFoundError('Variante');

        // Particionamento igual ao do checkout: anúncios grupo-branded agrupam
        // pelo GRUPO (produtores diferentes do mesmo grupo compartilham uma
        // entrega — é o grupo quem entrega); anúncios pessoais, pelo vendedor.
        const grupos = new Map<string, { sellerId: string | null; grupoId: string | null; itens: ItemAvaliado[] }>();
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
                quantidade: merged.get(t.id)!,
                titulo: p.titulos[0]?.titulo ?? null,
                enviavel_correios: p.enviavel_correios,
                preco_unitario: Number(t.precos[0]?.preco_unitario ?? 0),
                peso_gramas: p.peso_gramas ?? PESO_DEFAULT_GRAMAS,
                altura_cm: p.altura_cm ?? DIM_MINIMA.alturaCm,
                largura_cm: p.largura_cm ?? DIM_MINIMA.larguraCm,
                comprimento_cm: p.comprimento_cm ?? DIM_MINIMA.comprimentoCm,
            });
            grupos.set(key, g);
        }

        const out: GrupoFreteAvaliado[] = [];
        for (const g of grupos.values()) {
            out.push(await this.avaliarGrupo(g.sellerId, g.grupoId, g.itens, destino));
        }
        return { grupos: out };
    }

    private static async avaliarGrupo(
        sellerId: string | null,
        grupoId: string | null,
        itens: ItemAvaliado[],
        destino: EnderecoResumo,
    ): Promise<GrupoFreteAvaliado> {
        const cfg = await entregaConfig(sellerId, grupoId);
        // Área atendida: o próprio município do vendedor + as cidades que ele
        // declarou (entrega_local_cidade). Vale para os DOIS métodos presenciais
        // — entrega local (ele leva) e retirada (o comprador busca).
        const cobreDestino = areaCobreDestino(cfg.origem, cfg.cidades, destino);
        const localDisponivel = cfg.entrega_local_valor != null && cobreDestino;
        const retiradaDisponivel = cfg.retirada_local && cobreDestino;
        const enviaveis = itens.filter((i) => i.enviavel_correios);
        const naoEnviaveis = itens.filter((i) => !i.enviavel_correios);
        const despachoPossivel = cfg.envio_correios && enviaveis.length > 0 && Boolean(cfg.origem?.cep) && Boolean(destino.cep);
        // D117: o despacho só existe com cotação do Melhor Envio. Calculada
        // aqui em cima porque decide também quem fica sem entrega.
        let cotacaoDespacho: CotacaoFrete | null = null;
        if (despachoPossivel) {
            // Peso = Σ qty × peso; dimensões = máximo por eixo (aproximação de
            // um volume só).
            const pacote = {
                pesoGramas: enviaveis.reduce((s, i) => s + i.peso_gramas * i.quantidade, 0),
                alturaCm: Math.max(...enviaveis.map((i) => i.altura_cm)),
                larguraCm: Math.max(...enviaveis.map((i) => i.largura_cm)),
                comprimentoCm: Math.max(...enviaveis.map((i) => i.comprimento_cm)),
            };
            // Seguro no valor dos produtos, ou zero se quem vende (sem nota)
            // desligou. O pedido grava o que foi cotado (frete_seguro).
            const seguro = cfg.despacho_com_seguro
                ? valorSegurado(enviaveis.map((i) => ({ quantidade: i.quantidade, valorUnitario: i.preco_unitario })))
                : 0;
            cotacaoDespacho = await this.cotarMelhorEnvio(sellerId, grupoId, cfg.origem!.cep!, destino.cep!, pacote, seguro);
        }
        const correiosDisponivel = cotacaoDespacho != null;

        const opcoes: GrupoFreteAvaliado['opcoes'] = [];
        if (localDisponivel) {
            const taxa = cfg.entrega_local_valor ?? 0;
            const porKm = cfg.entrega_local_km_valor != null && cfg.entrega_local_km_valor > 0 ? cfg.entrega_local_km_valor : null;
            if (porKm == null) {
                opcoes.push({ metodo: 'local', valor: valorDelivery(taxa, null, null) });
            } else {
                const km = cfg.origem ? await RotaService.distanciaKm(cfg.origem, destino) : null;
                opcoes.push({ metodo: 'local', valor: valorDelivery(taxa, porKm, km), distancia_km: km, por_km: porKm, estimado: km == null });
            }
        }
        // Retirada: sem custo, na mesma área da entrega local.
        if (retiradaDisponivel) {
            opcoes.push({ metodo: 'retirada', valor: 0, endereco: enderecoLegivel(cfg.origem) });
        }
        if (cotacaoDespacho) opcoes.push({ metodo: 'correios', ...cotacaoDespacho });

        // Retirada disponível cobre tudo (o comprador busca no local), então
        // nada fica órfão. Sem entrega local nem retirada: perecíveis
        // ficam órfãos mesmo que o correios cubra o resto; sem método nenhum,
        // TODOS os itens ficam órfãos.
        const itens_sem_entrega: GrupoFreteAvaliado['itens_sem_entrega'] = [];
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
     * Cotação pela conta do Melhor Envio de quem vende, ou null quando não há
     * conta conectada, nenhum serviço atende o trecho ou a API falhou — e
     * então NÃO HÁ despacho para este carrinho (D117: sem estimativa). A
     * cotação vem do mesmo canal que vai receber o pagamento da etiqueta — a
     * invariante do FRETE_E_POSTAGEM.md.
     */
    private static async cotarMelhorEnvio(
        sellerId: string | null,
        grupoId: string | null,
        cepOrigem: string,
        cepDestino: string,
        pacote: { pesoGramas: number; alturaCm: number; larguraCm: number; comprimentoCm: number },
        seguro: number,
    ): Promise<CotacaoFrete | null> {
        const dono = grupoId ? { grupoId } : sellerId ? { usuarioId: sellerId } : null;
        if (!dono) return null;
        try {
            if (!(await MelhorEnvioService.conectada(dono))) return null;
            const s = MelhorEnvioService.escolher(await MelhorEnvioService.cotar(dono, cepOrigem, cepDestino, pacote, seguro));
            if (!s) return null;
            return {
                valor: s.valor,
                prazo_dias: s.prazo_dias,
                servico: `${s.transportadora} ${s.nome}`.trim().slice(0, 30),
                estimado: false,
                coleta: s.coleta,
                me_servico_id: s.id,
                seguro: seguro > 0,
            };
        } catch (e) {
            console.error('FreteService: cotação do Melhor Envio falhou; despacho indisponível neste carrinho', (e as Error)?.message);
            return null;
        }
    }

    /**
     * Resolve e valida a escolha de frete de UM grupo de venda no checkout —
     * recalcula o valor no servidor (nunca confia no cliente). Devolve o que
     * o CompraService grava na compra.
     */
    static async resolverEscolha(
        sellerId: string | null,
        grupoId: string | null,
        itens: ItemAvaliado[],
        destino: EnderecoResumo,
        metodo: FreteMetodo,
    ): Promise<{ metodo: string; valor: number; servico: string; prazo_dias: number | null; me_servico_id?: number | null; coleta?: boolean | null; distancia_km?: number | null; seguro?: boolean | null }> {
        const aval = await this.avaliarGrupo(sellerId, grupoId, itens, destino);
        if (aval.itens_sem_entrega.length > 0) {
            const nomes = aval.itens_sem_entrega.map((i) => i.titulo ?? i.produto_unidade_tipo_id).join(', ');
            throw new ValidationError(`Itens sem opção de entrega para o seu endereço: ${nomes}. Remova-os do carrinho.`);
        }
        const opcao = aval.opcoes.find((o) => o.metodo === metodo);
        if (!opcao) throw new ValidationError(`Método de entrega "${metodo}" indisponível para este vendedor`);
        if (opcao.metodo === 'local') {
            return { metodo: 'local', valor: opcao.valor, servico: 'local', prazo_dias: null, distancia_km: opcao.distancia_km ?? null };
        }
        // Retirada não tem frete nem prazo: o comprador busca quando combinar.
        if (opcao.metodo === 'retirada') {
            return { metodo: 'retirada', valor: 0, servico: 'retirada', prazo_dias: null };
        }
        return {
            metodo: 'correios', valor: opcao.valor, servico: opcao.servico, prazo_dias: opcao.prazo_dias,
            me_servico_id: opcao.me_servico_id ?? null, coleta: opcao.coleta ?? null,
            seguro: opcao.seguro ?? null,
        };
    }

    /** Monta os ItemAvaliado a partir dos tipos já carregados pelo checkout. */
    static itemAvaliado(t: {
        id: string;
        quantidade: number;
        titulo: string | null;
        /** Preço unitário que o pedido vai gravar: base do valor segurado. */
        preco: number;
        produto: {
            enviavel_correios: boolean;
            peso_gramas: number | null;
            altura_cm: number | null;
            largura_cm: number | null;
            comprimento_cm: number | null;
        };
    }): ItemAvaliado {
        return {
            produto_unidade_tipo_id: t.id,
            quantidade: t.quantidade,
            titulo: t.titulo,
            enviavel_correios: t.produto.enviavel_correios,
            preco_unitario: t.preco,
            peso_gramas: t.produto.peso_gramas ?? PESO_DEFAULT_GRAMAS,
            altura_cm: t.produto.altura_cm ?? DIM_MINIMA.alturaCm,
            largura_cm: t.produto.largura_cm ?? DIM_MINIMA.larguraCm,
            comprimento_cm: t.produto.comprimento_cm ?? DIM_MINIMA.comprimentoCm,
        };
    }

    /**
     * Endereço-resumo do destino a partir de um endereco_id do comprador —
     * ou, em compra em nome do grupo, de um endereço DO GRUPO (não deletado).
     * A posse do endereço é conferida aqui; o grant no grupo é conferido por
     * quem chama (checkout).
     */
    static async destinoDoComprador(userId: string, enderecoId: string, grupoCompradorId: string | null = null): Promise<EnderecoResumo> {
        const sel = { select: { cep: true, localidade: true, uf: true, ibge_code: true, logradouro: true, bairro: true } };
        if (grupoCompradorId) {
            const link = await prisma.grupoEndereco.findFirst({
                where: { grupo_id: grupoCompradorId, endereco_id: enderecoId, deleted: false },
                include: { endereco: sel },
            });
            if (!link) throw new ValidationError('Escolha um endereço do grupo para a entrega — endereço pessoal não vale em compra em nome do grupo');
            return link.endereco;
        }
        const link = await prisma.usuarioEndereco.findFirst({
            where: { usuario_id: userId, endereco_id: enderecoId },
            include: { endereco: sel },
        });
        if (!link) throw new ValidationError('Endereço de entrega inválido');
        return link.endereco;
    }
}
