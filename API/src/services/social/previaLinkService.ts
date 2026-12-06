import { prisma } from '../../prismaClient';
import { ProdutoVendaService } from '../marketplace/produtoVendaService';
import { UserService } from '../user/userService';
import { GrupoService } from '../grupo/grupoService';
import { UsuarioSuspensaoService } from '../user/usuarioSuspensaoService';
import { GrupoSuspensaoService } from '../grupo/grupoSuspensaoService';
import { nomeDaFeirinha } from '../../utils/nomeDaFeirinha';

/**
 * Prévia de link (Open Graph) das três páginas que se compartilham no boca a
 * boca: anúncio (/produto/:id), vitrine da pessoa (/u/:slug) e vitrine do
 * grupo (/g/:slug).
 *
 * Por quê: o front é uma SPA; quando alguém cola um link no WhatsApp, o robô
 * de prévia não executa JavaScript e vê só "Feirinha Top", sem foto nem
 * preço. Um link sem foto num grupo de WhatsApp é ignorado. Esta camada monta
 * os dados que a rota /previa/* transforma em HTML só com as tags de prévia
 * (ver previaLink.controllers.ts); quem manda o robô para lá é o proxy que
 * está na frente do app (plugin do Vite na dev, Caddy no VPS).
 *
 * Regra de ouro: NADA aqui pode mostrar mais do que a página pública já
 * mostra a um visitante deslogado. Reusa os mesmos serviços/portões dela e
 * devolve `null` para o que não é público (anúncio excluído ou sem
 * aprovação, vendedor suspenso, vitrine privada).
 */
export interface PreviaLink {
    /** Título curto (og:title). */
    titulo: string;
    /** Uma linha de descrição (og:description). */
    descricao: string;
    /** Foto principal, URL absoluta, ou null quando não há foto pública. */
    imagem: string | null;
    /** Caminho no app, começando com "/". */
    caminho: string;
}

export const NOME_DO_SITE = nomeDaFeirinha();

const moedaBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

function formatarQuantidade(q: number): string {
    return Number.isInteger(q) ? String(q) : String(q).replace('.', ',');
}

/** "R$ 8,00 por kg", "R$ 5,00 por 500 g" ou o rótulo que a vendedora deu à variante. */
export function textoDePreco(produto: any): string | null {
    const variantes: any[] = (produto?.variantes ?? []).filter((v: any) => v?.preco != null && v.ativo !== false);
    if (variantes.length === 0) return null;
    const maisBarata = variantes.reduce((a, b) => (a.preco <= b.preco ? a : b));
    const precos = new Set(variantes.map((v) => v.preco));
    const valor = moedaBRL.format(maisBarata.preco);
    const medida = maisBarata.rotulo
        ?? (maisBarata.unidade
            ? (Number(maisBarata.quantidade_por_unidade) === 1
                ? maisBarata.unidade
                : `${formatarQuantidade(Number(maisBarata.quantidade_por_unidade))} ${maisBarata.unidade}`)
            : null);
    const base = medida ? `${valor} por ${medida}` : valor;
    return precos.size > 1 ? `a partir de ${base}` : base;
}

function resumir(texto: string | null | undefined, max = 140): string | null {
    if (!texto) return null;
    const limpo = texto.replace(/\s+/g, ' ').trim();
    if (!limpo) return null;
    return limpo.length > max ? `${limpo.slice(0, max - 1).trimEnd()}…` : limpo;
}

export class PreviaLinkService {
    /**
     * Anúncio. Mesmo portão da vitrine pública (`ProdutoVendaService.search`):
     * não excluído, aprovado quando é de grupo, vendedor não suspenso. Anúncio
     * PAUSADO ainda gera prévia (a página mostra o status), mas a descrição
     * avisa.
     */
    static async produto(produtoId: string): Promise<PreviaLink | null> {
        const gate = await prisma.produtoVenda.findUnique({
            where: { id: produtoId },
            select: { excluido_em: true, grupo_vendedor_id: true, aprovado_em: true, usuario_vendedor_id: true },
        });
        if (!gate || gate.excluido_em) return null;
        if (gate.grupo_vendedor_id && !gate.aprovado_em) return null;
        if (await GrupoSuspensaoService.estaSuspenso(gate.grupo_vendedor_id)) return null;
        if (gate.usuario_vendedor_id) {
            const suspensos = await UsuarioSuspensaoService.bannedSellerIds();
            if (suspensos.includes(gate.usuario_vendedor_id)) return null;
        }

        const p: any = await ProdutoVendaService.getById(produtoId, null, null);
        const titulo = resumir(p.titulo, 90) ?? 'Anúncio';
        const preco = textoDePreco(p);
        const quemVende = p.grupo_vendedor?.nome ?? p.vendedor?.nome ?? null;

        const partes: string[] = [];
        if (!p.ativo) partes.push('Anúncio pausado');
        if (preco) partes.push(preco);
        if (quemVende) partes.push(`de ${quemVende}`);
        const descricaoCurta = resumir(p.descricao, 100);
        if (descricaoCurta) partes.push(descricaoCurta);

        const imagens: any[] = p.imagens ?? [];
        const principal = imagens.find((i) => i.principal && i.imagem_url) ?? imagens.find((i) => i.imagem_url);

        return {
            titulo,
            descricao: partes.length ? partes.join(' · ') : `Anúncio na ${NOME_DO_SITE}`,
            imagem: principal?.imagem_url ?? null,
            caminho: `/produto/${produtoId}`,
        };
    }

    /**
     * Vitrine da pessoa. Perfil privado devolve uma prévia genérica (só o @):
     * é exatamente o que a página mostra a um visitante deslogado.
     */
    static async usuario(slug: string): Promise<PreviaLink | null> {
        let u: any;
        try {
            u = await UserService.getUserByUsernameSlug(slug);
        } catch {
            return null;
        }
        if (!u) return null;
        const caminho = `/u/${encodeURIComponent(slug)}`;
        if (!u.perfil_publico) {
            return { titulo: `@${slug}`, descricao: `Perfil privado na ${NOME_DO_SITE}`, imagem: null, caminho };
        }
        return {
            titulo: resumir(u.nome, 90) ?? `@${slug}`,
            descricao: resumir(u.bio) ?? `Vitrine de @${slug} na ${NOME_DO_SITE}`,
            imagem: u.avatar_url ?? null,
            caminho,
        };
    }

    /** Vitrine do grupo. Mesmo serviço público de /g/:slug. */
    static async grupo(slug: string): Promise<PreviaLink | null> {
        let g: any;
        try {
            g = await GrupoService.getPublicBySlug(slug);
        } catch {
            return null;
        }
        if (!g) return null;
        // @ antigo (grupo trocou de nome): a prévia já sai apontando para o atual.
        const caminho = `/g/${encodeURIComponent(g.username_slug ?? slug)}`;
        if (!g.perfil_publico) {
            return { titulo: `@${slug}`, descricao: `Grupo com vitrine privada na ${NOME_DO_SITE}`, imagem: null, caminho };
        }
        return {
            titulo: resumir(g.nome, 90) ?? `@${slug}`,
            descricao: resumir(g.bio) ?? `Anúncios do grupo @${slug} na ${NOME_DO_SITE}`,
            imagem: g.logo_url ?? null,
            caminho,
        };
    }
}
