import { Request, Response } from 'express';
import { PreviaLinkService, PreviaLink, NOME_DO_SITE } from '../services/social/previaLinkService';
import { PreviaImagemService } from '../services/social/previaImagemService';

/**
 * GET /previa/produto/:produtoId · /previa/u/:username_slug · /previa/g/:username_slug
 *
 * Devolve um HTML mínimo só com as tags Open Graph / Twitter Card da página,
 * para o robô de prévia do WhatsApp, Telegram, Facebook etc. Quem chega aqui é
 * o proxy na frente do app, que reconhece o User-Agent do robô e reescreve
 * /produto/X para /previa/produto/X (plugin do Vite na dev, Caddy no VPS).
 * Uma pessoa que abra este endereço por engano é levada para a página real
 * pelo `meta refresh`, usando FRONTEND_BASE_URL (a mesma base dos links de
 * e-mail: é o endereço público do APP, não da API).
 *
 * Sem script inline (a CSP da API é script-src 'self'); só meta tags e um
 * link. Tudo que entra no HTML passa por `escapar`.
 */

function escapar(s: string): string {
    return s
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/** Base pública do app (https://feirinhatop.com), sem barra no fim; null quando não configurada. */
export function appPublicUrl(): string | null {
    const raw = (process.env.FRONTEND_BASE_URL || '').trim().replace(/\/+$/, '');
    return /^https?:\/\/[^\s/]+$/.test(raw) ? raw : null;
}

/** Só URLs http(s) absolutas viram og:image — o robô ignora qualquer outra coisa. */
function imagemAbsoluta(url: string | null): string | null {
    return url && /^https?:\/\//i.test(url) ? url : null;
}

/**
 * Sem foto (anúncio sem imagem, perfil sem avatar, perfil privado), a prévia
 * usa a logo do app — servida pelo próprio front (frontend/public/icons) —
 * para o card do WhatsApp nunca sair "cego". Só quando FRONTEND_BASE_URL
 * está definido; sem ele não há como montar a URL absoluta.
 */
export function logoDeReserva(): string | null {
    const app = appPublicUrl();
    return app ? `${app}/icons/icon-512.png` : null;
}

export function renderPrevia(p: PreviaLink): string {
    const app = appPublicUrl();
    const urlCompleta = app ? `${app}${p.caminho}` : null;
    // Foto do nosso bucket → versão carimbada com a logo, servida pelo app
    // (/previa/imagem/<tipo>/<chave>.jpg, ver previaImagemService.ts). Foto
    // de fora do bucket → como está. Sem foto → logo de reserva.
    const carimbada = app && PreviaImagemService.carimbavel(p.imagem) ? `${app}/previa/imagem${p.caminho}.jpg` : null;
    const foto = carimbada ?? imagemAbsoluta(p.imagem);
    const imagem = foto ?? logoDeReserva();
    const titulo = escapar(p.titulo);
    const descricao = escapar(p.descricao);

    const tags = [
        `<meta charset="utf-8">`,
        `<meta name="viewport" content="width=device-width, initial-scale=1">`,
        `<title>${titulo} · ${NOME_DO_SITE}</title>`,
        `<meta name="description" content="${descricao}">`,
        `<meta property="og:type" content="website">`,
        `<meta property="og:site_name" content="${NOME_DO_SITE}">`,
        `<meta property="og:locale" content="pt_BR">`,
        `<meta property="og:title" content="${titulo}">`,
        `<meta property="og:description" content="${descricao}">`,
        // Foto de verdade → card grande; logo de reserva → card pequeno.
        `<meta name="twitter:card" content="${foto ? 'summary_large_image' : 'summary'}">`,
        `<meta name="twitter:title" content="${titulo}">`,
        `<meta name="twitter:description" content="${descricao}">`,
    ];
    if (imagem) {
        tags.push(`<meta property="og:image" content="${escapar(imagem)}">`);
        tags.push(`<meta property="og:image:alt" content="${foto ? titulo : NOME_DO_SITE}">`);
        if (carimbada) tags.push(`<meta property="og:image:type" content="image/jpeg">`);
        tags.push(`<meta name="twitter:image" content="${escapar(imagem)}">`);
    }
    if (urlCompleta) {
        const u = escapar(urlCompleta);
        tags.push(`<meta property="og:url" content="${u}">`);
        tags.push(`<link rel="canonical" href="${u}">`);
        tags.push(`<meta http-equiv="refresh" content="0; url=${u}">`);
    }

    const corpo = urlCompleta
        ? `<p>Abrindo <a href="${escapar(urlCompleta)}">${titulo}</a> na ${NOME_DO_SITE}…</p>`
        : `<p>${titulo}</p><p>${descricao}</p>`;

    return `<!doctype html>\n<html lang="pt-BR">\n<head>\n${tags.join('\n')}\n</head>\n<body>\n${corpo}\n</body>\n</html>\n`;
}

function responder(res: Response, previa: PreviaLink | null): void {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    // Robôs revisitam o link a cada compartilhamento: 5 min de cache poupa o
    // banco sem deixar um preço trocado envelhecer demais.
    res.setHeader('Cache-Control', 'public, max-age=300');
    if (!previa) {
        res.status(404).send(renderPrevia({
            titulo: 'Página não encontrada',
            descricao: `Este link não existe mais na ${NOME_DO_SITE}.`,
            imagem: null,
            caminho: '/',
        }));
        return;
    }
    res.status(200).send(renderPrevia(previa));
}

export const previaProduto = async (req: Request, res: Response): Promise<void> => {
    try {
        responder(res, await PreviaLinkService.produto(req.params.produtoId));
    } catch (e) {
        console.error('[previaLink] produto', e);
        responder(res, null);
    }
};

export const previaUsuario = async (req: Request, res: Response): Promise<void> => {
    try {
        responder(res, await PreviaLinkService.usuario(req.params.username_slug));
    } catch (e) {
        console.error('[previaLink] usuario', e);
        responder(res, null);
    }
};

export const previaGrupo = async (req: Request, res: Response): Promise<void> => {
    try {
        responder(res, await PreviaLinkService.grupo(req.params.username_slug));
    } catch (e) {
        console.error('[previaLink] grupo', e);
        responder(res, null);
    }
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CHAVE_RE = /^[A-Za-z0-9._-]{1,120}$/;

/**
 * GET /previa/imagem/:tipo/:chave.jpg — a foto da prévia com a logo no canto.
 * Resolve a entidade de novo (mesmo portão público) e só carimba foto do
 * nosso bucket. Se não der para compor, redireciona para a foto original,
 * para o card não sair sem imagem.
 */
export const previaImagem = async (req: Request, res: Response): Promise<void> => {
    try {
        const tipo = String(req.params.tipo);
        // Minúsculas: id e @ não diferenciam caixa, mas a chave do cache sim —
        // cada variação de maiúsculas do mesmo id furava o cache e forçava
        // uma recomposição da imagem.
        const chave = String(req.params.chave).replace(/\.jpe?g$/i, '').toLowerCase();
        if (!CHAVE_RE.test(chave)) { res.status(404).end(); return; }
        let previa: PreviaLink | null = null;
        if (tipo === 'produto') previa = UUID_RE.test(chave) ? await PreviaLinkService.produto(chave) : null;
        else if (tipo === 'u') previa = await PreviaLinkService.usuario(chave);
        else if (tipo === 'g') previa = await PreviaLinkService.grupo(chave);
        if (!previa?.imagem) { res.status(404).end(); return; }

        const buf = await PreviaImagemService.imagemCarimbada(`${tipo}/${chave}`, previa.imagem);
        if (!buf) {
            const original = imagemAbsoluta(previa.imagem);
            if (original) { res.redirect(302, original); return; }
            res.status(404).end();
            return;
        }
        res.setHeader('Content-Type', 'image/jpeg');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.status(200).end(buf);
    } catch (e) {
        console.error('[previaLink] imagem', e);
        res.status(404).end();
    }
};
