import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { GrupoAuthService } from '../grupo/grupoAuthService';

/**
 * Origem das visitas às vitrines públicas (/u/:slug, /g/:slug).
 *
 * Por que existe: POSICIONAMENTO_NO_MERCADO §11 — "em um ano, responder com
 * números se o Instagram vale o esforço" (Instagram × WhatsApp × boca a boca).
 * O app manda um POST por carregamento de vitrine; aqui a origem é
 * classificada e gravada. Sem IP, sem identificação do visitante.
 *
 * Ordem de classificação (a primeira que decide, vence):
 *   1. utm_source no link — intenção explícita de quem montou o link.
 *   2. referrer da própria aplicação — navegação interna, mesmo que o
 *      navegador embutido seja o do Instagram (senão a pessoa que anda pelo
 *      app dentro do Instagram viraria dez "visitas do Instagram").
 *   3. navegador embutido (User-Agent) — Instagram/Facebook/WhatsApp costumam
 *      NÃO mandar referrer; o UA é a única pista.
 *   4. host do referrer externo.
 *   5. sem referrer → "direto" (link colado, favorito, WhatsApp no desktop…).
 */
export type OrigemVisita =
    | 'instagram' | 'facebook' | 'whatsapp' | 'telegram' | 'tiktok' | 'google'
    | 'interno' | 'direto' | 'outro';

export type NavegadorEmbutido = 'instagram' | 'facebook' | 'whatsapp' | 'tiktok' | 'telegram';

export interface EntradaVisita {
    vitrine_tipo: 'usuario' | 'grupo';
    vitrine_slug: string;
    produto_id?: string | null;
    referrer?: string | null;
    /** Host da própria aplicação (location.host no app) — para reconhecer o referrer interno. */
    host?: string | null;
    utm_source?: string | null;
    utm_medium?: string | null;
    utm_campaign?: string | null;
    visitante_logado?: boolean;
}

export interface Classificacao {
    origem: OrigemVisita;
    origem_detalhe: string | null;
    navegador_embutido: NavegadorEmbutido | null;
}

const limpar = (v: unknown, max: number): string | null => {
    if (typeof v !== 'string') return null;
    const t = v.trim();
    return t ? t.slice(0, max) : null;
};

export function navegadorEmbutidoDoUA(ua: string | null | undefined): NavegadorEmbutido | null {
    const u = ua ?? '';
    if (/\bInstagram\b/i.test(u)) return 'instagram';
    if (/\bFBAN\b|\bFBAV\b|\bFB_IAB\b|\bFBIOS\b/i.test(u)) return 'facebook';
    if (/\bWhatsApp\b/i.test(u)) return 'whatsapp';
    if (/\bTikTok\b|\bmusical_ly\b|\bBytedanceWebview\b/i.test(u)) return 'tiktok';
    if (/\bTelegram\b/i.test(u)) return 'telegram';
    return null;
}

function hostDe(url: string | null | undefined): string | null {
    if (!url) return null;
    try { return new URL(url).host.toLowerCase() || null; } catch { return null; }
}

function origemPorUtm(utm: string): OrigemVisita | null {
    const u = utm.toLowerCase();
    if (/instagram|^ig$|^insta$/.test(u)) return 'instagram';
    if (/whatsapp|^wa$|^zap$/.test(u)) return 'whatsapp';
    if (/facebook|^fb$/.test(u)) return 'facebook';
    if (/telegram|^tg$/.test(u)) return 'telegram';
    if (/tiktok/.test(u)) return 'tiktok';
    if (/google/.test(u)) return 'google';
    return null;
}

function origemPorHost(host: string): OrigemVisita | null {
    if (/(^|\.)instagram\.com$/.test(host)) return 'instagram';
    if (/(^|\.)facebook\.com$|(^|\.)fb\.com$|(^|\.)messenger\.com$/.test(host)) return 'facebook';
    if (/(^|\.)whatsapp\.com$|(^|\.)whatsapp\.net$|^wa\.me$/.test(host)) return 'whatsapp';
    if (/(^|\.)telegram\.org$|(^|\.)telegram\.me$|^t\.me$/.test(host)) return 'telegram';
    if (/(^|\.)tiktok\.com$/.test(host)) return 'tiktok';
    if (/(^|\.)google\./.test(host)) return 'google';
    return null;
}

export function classificarOrigem(e: { referrer?: string | null; host?: string | null; utm_source?: string | null }, userAgent: string | null | undefined): Classificacao {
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

export type TipoVitrine = 'usuario' | 'grupo';

// "AAAA-MM-DD" do instante em America/Sao_Paulo (o Brasil não tem horário de
// verão desde 2019, então um dia são sempre 24 h). Formato en-CA é o ISO.
const FMT_DIA = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' });
export const diaLocal = (d: Date): string => FMT_DIA.format(d);
// Hora cheia (0–23) do instante em America/Sao_Paulo. h23 e não hour12:false
// porque este último devolve "24" à meia-noite em alguns Node.
const FMT_HORA = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Sao_Paulo', hour: '2-digit', hourCycle: 'h23' });
export const horaLocal = (d: Date): number => Number(FMT_HORA.format(d)) % 24;

export interface PontoSerie { total: number; origens: Record<string, number> }

export class VitrineVisitaService {
    /**
     * Quem pode ver o resumo da vitrine: a própria dona (vitrine de pessoa) ou
     * quem gerencia o grupo (criadora ou grant perfil/gerenciar). O resumo é
     * ferramenta de decisão sobre canal, não métrica pública — visitante e
     * membro comum não veem (POSICIONAMENTO §3, "o que NÃO fazer").
     */
    static async podeVerResumo(tipo: TipoVitrine, slug: string, usuarioId: string): Promise<'ok' | 'nao_encontrado' | 'sem_permissao'> {
        if (tipo === 'usuario') {
            const u = await prisma.usuario.findUnique({ where: { username_slug: slug }, select: { id: true } });
            if (!u) return 'nao_encontrado';
            return u.id === usuarioId ? 'ok' : 'sem_permissao';
        }
        const g = await prisma.grupo.findUnique({ where: { username_slug: slug }, select: { id: true } });
        if (!g) return 'nao_encontrado';
        return (await GrupoAuthService.canManage(usuarioId, g.id)) ? 'ok' : 'sem_permissao';
    }

    /** A linha da vitrine para a dona: total e por origem nos últimos `dias`. */
    static async resumoDaVitrine(tipo: TipoVitrine, slug: string, dias = 30): Promise<{
        periodo_dias: number;
        total: number;
        por_origem: { origem: string; total: number }[];
    }> {
        const d = Math.min(Math.max(Math.floor(dias) || 30, 1), 365);
        const where = { vitrine_tipo: tipo, vitrine_slug: slug, created_at: { gte: new Date(Date.now() - d * 24 * 3600_000) } };
        const rows = await prisma.vitrineVisita.groupBy({ by: ['origem'], where, _count: { _all: true } });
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
     *
     * Janela de UM dia (desde e ate caem no mesmo dia local): além de
     * `por_dia` (um ponto só, inútil num gráfico) vem `por_hora`, hora a hora
     * desde a 0h daquele dia — até a hora atual se o dia é hoje (a linha vai
     * crescendo conforme o dia passa), até as 23h se já passou. Horas sem
     * visita vêm zeradas, como os dias. `granularidade` diz qual lista o
     * gráfico deve desenhar.
     */
    static async serieDaVitrine(tipo: TipoVitrine, slug: string, janela: { desde?: Date | null; ate?: Date | null } = {}): Promise<{
        desde: string;
        ate: string;
        granularidade: 'dia' | 'hora';
        total: number;
        por_origem: { origem: string; total: number }[];
        por_dia: ({ dia: string } & PontoSerie)[];
        /** Só quando granularidade === 'hora'. `hora` é "AAAA-MM-DDTHH" (hora local cheia). */
        por_hora?: ({ hora: string } & PontoSerie)[];
    }> {
        const ate = janela.ate ?? new Date();
        const createdAt: { gte?: Date; lte: Date } = { lte: ate };
        if (janela.desde) createdAt.gte = janela.desde;
        const where = { vitrine_tipo: tipo, vitrine_slug: slug, created_at: createdAt };
        // A soma por dia e por origem é feita NO BANCO (uma linha por
        // dia × origem). Antes vinha uma linha por visita e a soma era aqui;
        // é a tabela que mais cresce, alimentada por rota pública. O dia é o
        // de America/Sao_Paulo: a coluna guarda UTC sem fuso, daí os dois
        // AT TIME ZONE (o mesmo dia que diaLocal() calcula).
        const [agregado, primeira] = await Promise.all([
            prisma.$queryRaw<{ dia: string; origem: string; n: number }[]>(Prisma.sql`
                SELECT to_char(created_at AT TIME ZONE 'UTC' AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM-DD') AS dia,
                       origem, count(*)::int AS n
                  FROM vitrine_visita
                 WHERE vitrine_tipo = ${tipo} AND vitrine_slug = ${slug}
                   AND created_at <= ${ate}
                   ${janela.desde ? Prisma.sql`AND created_at >= ${janela.desde}` : Prisma.empty}
                 GROUP BY 1, 2`),
            janela.desde ? null : prisma.vitrineVisita.aggregate({ where, _min: { created_at: true } }),
        ]);
        // Sem `desde`, a janela começa na primeira visita (ou hoje, se não há nenhuma).
        const desde = janela.desde ?? primeira?._min.created_at ?? ate;

        const chaveHora = (d: Date) => `${diaLocal(d)}T${String(horaLocal(d)).padStart(2, '0')}`;
        const porDia = new Map<string, PontoSerie>();
        const porHora = new Map<string, PontoSerie>();
        const porOrigem = new Map<string, number>();
        const somar = (mapa: Map<string, PontoSerie>, chave: string, origem: string, n = 1) => {
            const p = mapa.get(chave) ?? { total: 0, origens: {} };
            p.total += n;
            p.origens[origem] = (p.origens[origem] ?? 0) + n;
            mapa.set(chave, p);
        };
        let total = 0;
        for (const a of agregado) {
            somar(porDia, a.dia, a.origem, a.n);
            porOrigem.set(a.origem, (porOrigem.get(a.origem) ?? 0) + a.n);
            total += a.n;
        }
        // Todos os dias da janela, com zero onde não houve visita (no máximo
        // 400 dias — a janela da tela nunca passa de um ano e pouco).
        const por_dia: ({ dia: string } & PontoSerie)[] = [];
        const ultimo = diaLocal(ate);
        for (let t = desde.getTime(), n = 0; n < 400; t += 24 * 3600_000, n++) {
            const dia = diaLocal(new Date(t));
            if (dia > ultimo) break;
            const d = porDia.get(dia) ?? { total: 0, origens: {} };
            por_dia.push({ dia, total: d.total, origens: d.origens });
            if (dia === ultimo) break;
        }

        // Um dia só: hora a hora, da 0h até a última hora que já começou
        // (a hora de agora, se o dia é hoje e a janela termina no futuro).
        const granularidade: 'dia' | 'hora' = por_dia.length === 1 ? 'hora' : 'dia';
        let por_hora: ({ hora: string } & PontoSerie)[] | undefined;
        if (granularidade === 'hora') {
            // Só aqui as visitas vêm uma a uma, e são as de um dia só.
            const linhas = await prisma.vitrineVisita.findMany({ where, select: { created_at: true, origem: true } });
            for (const l of linhas) somar(porHora, chaveHora(l.created_at), l.origem);
            const dia = por_dia[0].dia;
            const fim = ate.getTime() > Date.now() ? new Date() : ate;
            const ultimaHora = diaLocal(fim) === dia ? horaLocal(fim) : 23;
            por_hora = [];
            for (let h = 0; h <= ultimaHora; h++) {
                const hora = `${dia}T${String(h).padStart(2, '0')}`;
                const p = porHora.get(hora) ?? { total: 0, origens: {} };
                por_hora.push({ hora, total: p.total, origens: p.origens });
            }
        }
        return {
            desde: desde.toISOString(),
            ate: ate.toISOString(),
            granularidade,
            total,
            por_origem: [...porOrigem.entries()].map(([origem, total]) => ({ origem, total })).sort((a, b) => b.total - a.total),
            por_dia,
            ...(por_hora ? { por_hora } : {}),
        };
    }

    /** Grava uma visita. Nunca lança por dado ruim: o registro é melhor-esforço e não pode atrapalhar a vitrine. */
    static async registrar(e: EntradaVisita, userAgent: string | null | undefined): Promise<void> {
        const c = classificarOrigem(e, userAgent);
        await prisma.vitrineVisita.create({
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
    static async resumo(dias = 30): Promise<{
        periodo_dias: number;
        desde: string;
        total: number;
        por_origem: { origem: string; total: number }[];
        por_navegador_embutido: { navegador_embutido: string; total: number }[];
        por_vitrine: { vitrine_tipo: string; vitrine_slug: string; total: number; por_origem: Record<string, number> }[];
    }> {
        const d = Math.min(Math.max(Math.floor(dias) || 30, 1), 365);
        const desde = new Date(Date.now() - d * 24 * 3600_000);
        const where = { created_at: { gte: desde } };
        const [total, porOrigem, porEmbutido, porVitrineOrigem] = await Promise.all([
            prisma.vitrineVisita.count({ where }),
            prisma.vitrineVisita.groupBy({ by: ['origem'], where, _count: { _all: true }, orderBy: { _count: { origem: 'desc' } } }),
            prisma.vitrineVisita.groupBy({ by: ['navegador_embutido'], where: { ...where, navegador_embutido: { not: null } }, _count: { _all: true } }),
            prisma.vitrineVisita.groupBy({ by: ['vitrine_tipo', 'vitrine_slug', 'origem'], where, _count: { _all: true } }),
        ]);
        const vitrines = new Map<string, { vitrine_tipo: string; vitrine_slug: string; total: number; por_origem: Record<string, number> }>();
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
                .map((r) => ({ navegador_embutido: r.navegador_embutido as string, total: r._count._all }))
                .sort((a, b) => b.total - a.total),
            por_vitrine: [...vitrines.values()].sort((a, b) => b.total - a.total).slice(0, 100),
        };
    }
}
