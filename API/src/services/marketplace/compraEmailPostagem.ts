/**
 * E-mail da postagem (2026-12-20): quando o pedido de despacho é postado,
 * quem comprou recebe por e-mail os dados do pedido, o código de rastreio e
 * o link para acompanhar. É o aviso que chega mesmo sem o aplicativo aberto.
 *
 * Só sai COM o código de rastreio (pedido dela, 2026-12-20). Com etiqueta do
 * Melhor Envio o código pode demorar até um dia útil depois da postagem:
 * nesse caso nada sai na baixa, e o e-mail sai quando o código é gravado no
 * pedido (a varredura de hora em hora, ou quem vende abrindo a etiqueta).
 *
 * Best-effort: nada aqui pode derrubar a baixa da postagem.
 */
import { prisma } from '../../prismaClient';
import { decToNum, fetchUserProfiles, fetchGrupoRefs } from './marketplaceUtils';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { EmailAvisoService } from '../infra/emailAvisoService';
import { CompraBase } from './compraBase';
import { reais } from '../../utils/dinheiro';

export interface DadosEmailPostagem {
    compraId: string;
    feitoEm: Date;
    vendedor: string | null;
    itens: Array<{ titulo: string; quantidade: number; rotulo: string | null; subtotal: number | null }>;
    frete: number | null;
    total: number | null;
    servico: string | null;
    endereco: string | null;
    rastreio: string;
    linkRastreio: string;
    /** Caminho do pedido no aplicativo (o serviço de e-mail põe o domínio). */
    url: string;
}

export class CompraEmailPostagem {
    /** Monta os dados do pedido para o e-mail. Null se o pedido não é de despacho ou ainda não tem código. */
    static async dados(compraId: string): Promise<{ dados: DadosEmailPostagem; alvos: string[] } | null> {
        const c = await prisma.compra.findUnique({
            where: { id: compraId },
            select: {
                id: true, timestamp: true, total_amount: true, frete_metodo: true, frete_valor: true, frete_servico: true, frete_rastreio: true, frete_me_ordem_id: true,
                usuario_comprador_id: true, grupo_comprador_id: true, usuario_vendedor_id: true, grupo_vendedor_id: true,
                endereco: { select: { cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true } },
                itens: { select: { titulo_snapshot: true, quantidade: true, rotulo_snapshot: true, preco_unitario_snapshot: true } },
            },
        });
        const rastreio = c?.frete_rastreio?.trim() || null;
        if (!c || c.frete_metodo !== 'correios' || !rastreio) return null;
        const [perfis, grupos] = await Promise.all([fetchUserProfiles([c.usuario_vendedor_id]), fetchGrupoRefs([c.grupo_vendedor_id])]);
        const vendedor = (c.grupo_vendedor_id ? grupos.get(c.grupo_vendedor_id)?.nome : null)
            ?? (c.usuario_vendedor_id ? perfis.get(c.usuario_vendedor_id)?.nome : null) ?? null;
        const e = c.endereco;
        const endereco = e
            ? [[e.logradouro, e.complemento, e.bairro, e.localidade, e.uf].filter(Boolean).join(', '), e.cep ? `CEP ${e.cep}` : null].filter(Boolean).join(' · ')
            : null;
        // Os mesmos destinatários do aviso do sino: quem comprou e, na compra
        // em nome de grupo, quem gerencia as compras dele.
        const alvos = new Set<string>([c.usuario_comprador_id]);
        if (c.grupo_comprador_id) {
            for (const id of await GrupoAuthService.usuariosComGrant(c.grupo_comprador_id, 'compras', 'gerenciar')) alvos.add(id);
        }
        return {
            alvos: [...alvos],
            dados: {
                compraId: c.id,
                feitoEm: c.timestamp,
                vendedor,
                itens: c.itens.map((i) => {
                    const preco = decToNum(i.preco_unitario_snapshot);
                    return {
                        titulo: i.titulo_snapshot ?? 'Item',
                        quantidade: i.quantidade,
                        rotulo: i.rotulo_snapshot ?? null,
                        subtotal: preco != null ? reais(preco * i.quantidade) : null,
                    };
                }),
                frete: decToNum(c.frete_valor),
                total: decToNum(c.total_amount),
                servico: c.frete_servico ?? null,
                endereco,
                rastreio,
                linkRastreio: CompraBase.linkDeRastreio(rastreio, !!c.frete_me_ordem_id),
                url: `/mercado?compra=${c.id}`,
            },
        };
    }

    /** Manda o e-mail a cada destinatário que não se descadastrou. Nunca lança. */
    static async avisar(compraId: string): Promise<number> {
        try {
            const r = await CompraEmailPostagem.dados(compraId);
            if (!r) return 0;
            let enviados = 0;
            for (const alvo of r.alvos) {
                try {
                    if (await EmailAvisoService.enviarPedidoPostado(alvo, r.dados)) enviados++;
                } catch (e) {
                    console.error('[CompraEmailPostagem] e-mail da postagem falhou:', e);
                }
            }
            return enviados;
        } catch (e) {
            console.error('[CompraEmailPostagem] falhou ao montar o e-mail da postagem:', e);
            return 0;
        }
    }
}
