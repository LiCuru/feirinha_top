"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PreviaLinkService = exports.NOME_DO_SITE = void 0;
exports.textoDePreco = textoDePreco;
const prismaClient_1 = require("../../prismaClient");
const produtoVendaService_1 = require("../marketplace/produtoVendaService");
const userService_1 = require("../user/userService");
const grupoService_1 = require("../grupo/grupoService");
const usuarioSuspensaoService_1 = require("../user/usuarioSuspensaoService");
exports.NOME_DO_SITE = 'Feirinha Top';
const moedaBRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
function formatarQuantidade(q) {
    return Number.isInteger(q) ? String(q) : String(q).replace('.', ',');
}
/** "R$ 8,00 por kg", "R$ 5,00 por 500 g" ou o rótulo que a vendedora deu à variante. */
function textoDePreco(produto) {
    const variantes = (produto?.variantes ?? []).filter((v) => v?.preco != null && v.ativo !== false);
    if (variantes.length === 0)
        return null;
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
function resumir(texto, max = 140) {
    if (!texto)
        return null;
    const limpo = texto.replace(/\s+/g, ' ').trim();
    if (!limpo)
        return null;
    return limpo.length > max ? `${limpo.slice(0, max - 1).trimEnd()}…` : limpo;
}
class PreviaLinkService {
    /**
     * Anúncio. Mesmo portão da vitrine pública (`ProdutoVendaService.search`):
     * não excluído, aprovado quando é de grupo, vendedor não suspenso. Anúncio
     * PAUSADO ainda gera prévia (a página mostra o status), mas a descrição
     * avisa.
     */
    static async produto(produtoId) {
        const gate = await prismaClient_1.prisma.produtoVenda.findUnique({
            where: { id: produtoId },
            select: { excluido_em: true, grupo_vendedor_id: true, aprovado_em: true, usuario_vendedor_id: true, interno: true },
        });
        if (!gate || gate.excluido_em || gate.interno)
            return null;
        if (gate.grupo_vendedor_id && !gate.aprovado_em)
            return null;
        if (gate.usuario_vendedor_id) {
            const suspensos = await usuarioSuspensaoService_1.UsuarioSuspensaoService.bannedSellerIds();
            if (suspensos.includes(gate.usuario_vendedor_id))
                return null;
        }
        const p = await produtoVendaService_1.ProdutoVendaService.getById(produtoId, null, null);
        const titulo = resumir(p.titulo, 90) ?? 'Anúncio';
        const preco = textoDePreco(p);
        const quemVende = p.grupo_vendedor?.nome ?? p.vendedor?.nome ?? null;
        const partes = [];
        if (!p.ativo)
            partes.push('Anúncio pausado');
        if (preco)
            partes.push(preco);
        if (quemVende)
            partes.push(`de ${quemVende}`);
        const descricaoCurta = resumir(p.descricao, 100);
        if (descricaoCurta)
            partes.push(descricaoCurta);
        const imagens = p.imagens ?? [];
        const principal = imagens.find((i) => i.principal && i.imagem_url) ?? imagens.find((i) => i.imagem_url);
        return {
            titulo,
            descricao: partes.length ? partes.join(' · ') : `Anúncio na ${exports.NOME_DO_SITE}`,
            imagem: principal?.imagem_url ?? null,
            caminho: `/produto/${produtoId}`,
        };
    }
    /**
     * Vitrine da pessoa. Perfil privado devolve uma prévia genérica (só o @):
     * é exatamente o que a página mostra a um visitante deslogado.
     */
    static async usuario(slug) {
        let u;
        try {
            u = await userService_1.UserService.getUserByUsernameSlug(slug);
        }
        catch {
            return null;
        }
        if (!u)
            return null;
        const caminho = `/u/${encodeURIComponent(slug)}`;
        if (!u.perfil_publico) {
            return { titulo: `@${slug}`, descricao: `Perfil privado na ${exports.NOME_DO_SITE}`, imagem: null, caminho };
        }
        return {
            titulo: resumir(u.nome, 90) ?? `@${slug}`,
            descricao: resumir(u.bio) ?? `Vitrine de @${slug} na ${exports.NOME_DO_SITE}`,
            imagem: u.avatar_url ?? null,
            caminho,
        };
    }
    /** Vitrine do grupo. Mesmo serviço público de /g/:slug. */
    static async grupo(slug) {
        let g;
        try {
            g = await grupoService_1.GrupoService.getPublicBySlug(slug);
        }
        catch {
            return null;
        }
        if (!g)
            return null;
        // @ antigo (grupo trocou de nome): a prévia já sai apontando para o atual.
        const caminho = `/g/${encodeURIComponent(g.username_slug ?? slug)}`;
        if (!g.perfil_publico) {
            return { titulo: `@${slug}`, descricao: `Grupo com vitrine privada na ${exports.NOME_DO_SITE}`, imagem: null, caminho };
        }
        return {
            titulo: resumir(g.nome, 90) ?? `@${slug}`,
            descricao: resumir(g.bio) ?? `Anúncios do grupo @${slug} na ${exports.NOME_DO_SITE}`,
            imagem: g.logo_url ?? null,
            caminho,
        };
    }
}
exports.PreviaLinkService = PreviaLinkService;
//# sourceMappingURL=previaLinkService.js.map