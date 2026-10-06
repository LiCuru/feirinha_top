"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.VitrineVisitaService = exports.diaLocal = void 0;
exports.navegadorEmbutidoDoUA = navegadorEmbutidoDoUA;
exports.classificarOrigem = classificarOrigem;
const prismaClient_1 = require("../../prismaClient");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
const limpar = (v, max) => {
    if (typeof v !== 'string')
        return null;
    const t = v.trim();
    return t ? t.slice(0, max) : null;
};
function navegadorEmbutidoDoUA(ua) {
    const u = ua ?? '';
    if (/\bInstagram\b/i.test(u))
        return 'instagram';
    if (/\bFBAN\b|\bFBAV\b|\bFB_IAB\b|\bFBIOS\b/i.test(u))
        return 'facebook';
    if (/\bWhatsApp\b/i.test(u))
        return 'whatsapp';
    if (/\bTikTok\b|\bmusical_ly\b|\bBytedanceWebview\b/i.test(u))
        return 'tiktok';
    if (/\bTelegram\b/i.test(u))
        return 'telegram';
    return null;
}
function hostDe(url) {
    if (!url)
        return null;
    try {
        return new URL(url).host.toLowerCase() || null;
    }
    catch {
        return null;
    }
}
function origemPorUtm(utm) {
    const u = utm.toLowerCase();
    if (/instagram|^ig$|^insta$/.test(u))
        return 'instagram';
    if (/whatsapp|^wa$|^zap$/.test(u))
        return 'whatsapp';
    if (/facebook|^fb$/.test(u))
        return 'facebook';
    if (/telegram|^tg$/.test(u))
        return 'telegram';
    if (/tiktok/.test(u))
        return 'tiktok';
    if (/google/.test(u))
        return 'google';
    return null;
}
function origemPorHost(host) {
    if (/(^|\.)instagram\.com$/.test(host))
        return 'instagram';
    if (/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)messenger\.com$/.test(host))
        return 'facebook';
    if (/(^|\.)whatsapp\.com$|(^|\.)whatsapp\.net$|^wa\.me$/.test(host))
        return 'whatsapp';
    if (/(^|\.)telegram\.org$|(^|\.)telegram\.me$|^t\.me$/.test(host))
        return 'telegram';
    if (/(^|\.)tiktok\.com$/.test(host))
        return 'tiktok';
    if (/(^|\.)google\./.test(host))
        return 'google';
    return null;
}
function classificarOrigem(e, userAgent) {
    const embutido = navegadorEmbutidoDoUA(userAgent);
    const utm = limpar(e.utm_source, 100);
    if (utm) {
        const o = origemPorUtm(utm);
        return { origem: o ?? 'outro', origem_detalhe: o ? null : utm, navegador_embutido: embutido };
    }
    const refHost = hostDe(e.referrer);
    const appHost = limpar(e.host, 255)?.toLowerCase() ?? null;
    if (refHost && appHost && refHost === appHost) {
        return { origem: 'interno', origem_detalhe: null, navegador_embutido: embutido };
    }
    if (embutido) {
        return { origem: embutido, origem_detalhe: null, navegador_embutido: embutido };
    }
    if (refHost) {
        const o = origemPorHost(refHost);
        return { origem: o ?? 'outro', origem_detalhe: o ? null : refHost.slice(0, 200), navegador_embutido: null };
    }
    return { origem: 'direto', origem_detalhe: null, navegador_embutido: null };
}
// "AAAA-MM-DD" do instante em America/Sao_Paulo (o Brasil não tem horário de
// verão desde 2019, então um dia são sempre 24 h). Formato en-CA é o ISO.
const FMT_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
const diaLocal = (d) => FMT_DIA.format(d);
exports.diaLocal = diaLocal;
class VitrineVisitaService {
    /**
     * Quem pode ver o resumo da vitrine: a própria dona (vitrine de pessoa) ou
     * quem gerencia o grupo (criadora ou grant perfil/gerenciar). O resumo é
     * ferramenta de decisão sobre canal, não métrica pública — visitante e
     * membro comum não veem (POSICIONAMENTO §3, "o que NÃO fazer").
     */
    static async podeVerResumo(tipo, slug, usuarioId) {
        if (tipo === 'usuario') {
            const u = await prismaClient_1.prisma.usuario.findUnique({ where: { username_slug: slug }, select: { id: true } });
            if (!u)
                return 'nao_encontrado';
            return u.id === usuarioId ? 'ok' : 'sem_permissao';
        }
        const g = await prismaClient_1.prisma.grupo.findUnique({ where: { username_slug: slug }, select: { id: true } });
        if (!g)
            return 'nao_encontrado';
        return (await grupoAuthService_1.GrupoAuthService.canManage(usuarioId, g.id)) ? 'ok' : 'sem_permissao';
    }
    /** A linha da vitrine para a dona: total e por origem nos últimos `dias`. */
    static async resumoDaVitrine(tipo, slug, dias = 30) {
        const d = Math.min(Math.max(Math.floor(dias) || 30, 1), 365);
        const where = { vitrine_tipo: tipo, vitrine_slug: slug, created_at: { gte: new Date(Date.now() - d * 24 * 3600000) } };
        const rows = await prismaClient_1.prisma.vitrineVisita.groupBy({ by: ['origem'], where, _count: { _all: true } });
        const por_origem = rows.map((r) => ({ origem: r.origem, total: r._count._all })).sort((a, b) => b.total - a.total);
        return { periodo_dias: d, total: por_origem.reduce((s, r) => s + r.total, 0), por_origem };
    }
    /**
     * Série da vitrine para o gráfico da dona: visitas por dia e por origem na
     * janela [desde, ate]. `desde`/`ate` são os instantes exatos que os
     * seletores de data da tela produzem (mesma convenção dos repasses);
     * sem `desde` ("Tudo"), começa no dia da primeira visita; sem `ate`,
     * termina hoje. Dias sem visita entram com zero para a linha não ter
     * buracos. O dia é o de America/Sao_Paulo — o fuso do app inteiro.
     */
    static async serieDaVitrine(tipo, slug, janela = {}) {
        const ate = janela.ate ?? new Date();
        const createdAt = { lte: ate };
        if (janela.desde)
            createdAt.gte = janela.desde;
        const linhas = await prismaClient_1.prisma.vitrineVisita.findMany({
            where: { vitrine_tipo: tipo, vitrine_slug: slug, created_at: createdAt },
            select: { created_at: true, origem: true },
            orderBy: { created_at: 'asc' },
        });
        // Sem `desde`, a janela começa na primeira visita (ou hoje, se não há nenhuma).
        const desde = janela.desde ?? linhas[0]?.created_at ?? ate;
        const porDia = new Map();
        const porOrigem = new Map();
        for (const l of linhas) {
            const dia = (0, exports.diaLocal)(l.created_at);
            const d = porDia.get(dia) ?? { total: 0, origens: {} };
            d.total += 1;
            d.origens[l.origem] = (d.origens[l.origem] ?? 0) + 1;
            porDia.set(dia, d);
            porOrigem.set(l.origem, (porOrigem.get(l.origem) ?? 0) + 1);
        }
        // Todos os dias da janela, com zero onde não houve visita (no máximo
        // 400 dias — a janela da tela nunca passa de um ano e pouco).
        const por_dia = [];
        const ultimo = (0, exports.diaLocal)(ate);
        for (let t = desde.getTime(), n = 0; n < 400; t += 24 * 3600000, n++) {
            const dia = (0, exports.diaLocal)(new Date(t));
            if (dia > ultimo)
                break;
            const d = porDia.get(dia) ?? { total: 0, origens: {} };
            por_dia.push({ dia, total: d.total, origens: d.origens });
            if (dia === ultimo)
                break;
        }
        return {
            desde: desde.toISOString(),
            ate: ate.toISOString(),
            total: linhas.length,
            por_origem: [...porOrigem.entries()].map(([origem, total]) => ({ origem, total })).sort((a, b) => b.total - a.total),
            por_dia,
        };
    }
    /** Grava uma visita. Nunca lança por dado ruim: o registro é melhor-esforço e não pode atrapalhar a vitrine. */
    static async registrar(e, userAgent) {
        const c = classificarOrigem(e, userAgent);
        await prismaClient_1.prisma.vitrineVisita.create({
            data: {
                vitrine_tipo: e.vitrine_tipo,
                vitrine_slug: e.vitrine_slug.trim().slice(0, 100),
                produto_id: limpar(e.produto_id, 36),
                origem: c.origem,
                origem_detalhe: c.origem_detalhe,
                navegador_embutido: c.navegador_embutido,
                utm_source: limpar(e.utm_source, 100),
                utm_medium: limpar(e.utm_medium, 100),
                utm_campaign: limpar(e.utm_campaign, 100),
                visitante_logado: e.visitante_logado === true,
            },
        });
    }
    /**
     * Resumo para o operador: total, por origem, por navegador embutido e por
     * vitrine (com a origem dentro de cada uma), nos últimos `dias` dias.
     */
    static async resumo(dias = 30) {
        const d = Math.min(Math.max(Math.floor(dias) || 30, 1), 365);
        const desde = new Date(Date.now() - d * 24 * 3600000);
        const where = { created_at: { gte: desde } };
        const [total, porOrigem, porEmbutido, porVitrineOrigem] = await Promise.all([
            prismaClient_1.prisma.vitrineVisita.count({ where }),
            prismaClient_1.prisma.vitrineVisita.groupBy({ by: ['origem'], where, _count: { _all: true }, orderBy: { _count: { origem: 'desc' } } }),
            prismaClient_1.prisma.vitrineVisita.groupBy({ by: ['navegador_embutido'], where: { ...where, navegador_embutido: { not: null } }, _count: { _all: true } }),
            prismaClient_1.prisma.vitrineVisita.groupBy({ by: ['vitrine_tipo', 'vitrine_slug', 'origem'], where, _count: { _all: true } }),
        ]);
        const vitrines = new Map();
        for (const r of porVitrineOrigem) {
            const k = `${r.vitrine_tipo}|${r.vitrine_slug}`;
            const v = vitrines.get(k) ?? { vitrine_tipo: r.vitrine_tipo, vitrine_slug: r.vitrine_slug, total: 0, por_origem: {} };
            v.total += r._count._all;
            v.por_origem[r.origem] = (v.por_origem[r.origem] ?? 0) + r._count._all;
            vitrines.set(k, v);
        }
        return {
            periodo_dias: d,
            desde: desde.toISOString(),
            total,
            por_origem: porOrigem.map((r) => ({ origem: r.origem, total: r._count._all })),
            por_navegador_embutido: porEmbutido
                .filter((r) => r.navegador_embutido)
                .map((r) => ({ navegador_embutido: r.navegador_embutido, total: r._count._all }))
                .sort((a, b) => b.total - a.total),
            por_vitrine: [...vitrines.values()].sort((a, b) => b.total - a.total).slice(0, 100),
        };
    }
}
exports.VitrineVisitaService = VitrineVisitaService;
//# sourceMappingURL=vitrineVisitaService.js.map