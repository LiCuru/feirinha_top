import { describe, it, expect, beforeAll, afterAll } from '@jest/globals';
import { prisma } from '../../src/prismaClient';
import { classificarOrigem, navegadorEmbutidoDoUA, diaLocal, horaLocal, VitrineVisitaService } from '../../src/services/marketplace/vitrineVisitaService';

// ── Classificação (pura, sem banco) ─────────────────────────────────────────
const UA_IG = 'Mozilla/5.0 (Linux; Android 14; SM-A546E) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36 Instagram 330.0.0.40.92 Android';
const UA_CHROME = 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/124.0 Mobile Safari/537.36';
const APP = 'feirinhatop.com';

// Começo e fim do dia em America/Sao_Paulo (UTC-3 fixo, sem horário de verão),
// o fuso em que o serviço conta os dias. Não usar setHours(): ele corta o dia
// no fuso da máquina, e no GitHub Actions (UTC) a janela de "hoje" pegava um
// pedaço do dia vizinho em São Paulo.
const inicioDoDiaSP = (d: Date): Date => new Date(`${diaLocal(d)}T00:00:00.000-03:00`);
const fimDoDiaSP = (d: Date): Date => new Date(inicioDoDiaSP(d).getTime() + 24 * 3600_000 - 1);

describe('classificarOrigem', () => {
  it('utm_source vence tudo', () => {
    const c = classificarOrigem({ utm_source: 'whatsapp', referrer: 'https://l.instagram.com/', host: APP }, UA_IG);
    expect(c.origem).toBe('whatsapp');
    expect(c.navegador_embutido).toBe('instagram');
  });

  it('utm_source desconhecido vira "outro" com o valor em detalhe', () => {
    const c = classificarOrigem({ utm_source: 'cartaz-feira' }, UA_CHROME);
    expect(c).toEqual({ origem: 'outro', origem_detalhe: 'cartaz-feira', navegador_embutido: null });
  });

  it('referrer do próprio app é "interno" mesmo dentro do navegador do Instagram', () => {
    const c = classificarOrigem({ referrer: `https://${APP}/g/associacao`, host: APP }, UA_IG);
    expect(c.origem).toBe('interno');
    expect(c.navegador_embutido).toBe('instagram');
  });

  it('navegador embutido sem referrer (o caso real do Instagram) → instagram', () => {
    const c = classificarOrigem({ referrer: '', host: APP }, UA_IG);
    expect(c.origem).toBe('instagram');
  });

  it('referrer externo conhecido classifica; desconhecido vira "outro" com o host', () => {
    expect(classificarOrigem({ referrer: 'https://l.facebook.com/l.php?u=x', host: APP }, UA_CHROME).origem).toBe('facebook');
    expect(classificarOrigem({ referrer: 'https://www.google.com.br/', host: APP }, UA_CHROME).origem).toBe('google');
    expect(classificarOrigem({ referrer: 'https://t.me/grupo', host: APP }, UA_CHROME).origem).toBe('telegram');
    const outro = classificarOrigem({ referrer: 'https://blog.exemplo.org/post', host: APP }, UA_CHROME);
    expect(outro).toEqual({ origem: 'outro', origem_detalhe: 'blog.exemplo.org', navegador_embutido: null });
  });

  it('sem referrer e sem app embutido → direto', () => {
    expect(classificarOrigem({ referrer: null, host: APP }, UA_CHROME)).toEqual({ origem: 'direto', origem_detalhe: null, navegador_embutido: null });
  });

  it('referrer inválido não derruba a classificação', () => {
    expect(classificarOrigem({ referrer: 'isso não é url', host: APP }, UA_CHROME).origem).toBe('direto');
  });

  it('reconhece os navegadores embutidos pelo User-Agent', () => {
    expect(navegadorEmbutidoDoUA('... FBAN/FB4A;FBAV/450 ...')).toBe('facebook');
    expect(navegadorEmbutidoDoUA('... WhatsApp/2.24.1 ...')).toBe('whatsapp');
    expect(navegadorEmbutidoDoUA('... BytedanceWebview/d8a21c6 ...')).toBe('tiktok');
    expect(navegadorEmbutidoDoUA(UA_CHROME)).toBeNull();
    expect(navegadorEmbutidoDoUA(undefined)).toBeNull();
  });
});

// ── Gravação e resumo (banco de teste) ──────────────────────────────────────
describe('VitrineVisitaService (banco)', () => {
  const slug = `vitrine-teste-${Date.now()}`;
  beforeAll(async () => { await prisma.vitrineVisita.deleteMany({ where: { vitrine_slug: slug } }); });
  afterAll(async () => { await prisma.vitrineVisita.deleteMany({ where: { vitrine_slug: slug } }); });

  it('registra com a origem classificada e resume por origem e por vitrine', async () => {
    await VitrineVisitaService.registrar({ vitrine_tipo: 'grupo', vitrine_slug: slug, referrer: '', host: APP }, UA_IG);
    await VitrineVisitaService.registrar({ vitrine_tipo: 'grupo', vitrine_slug: slug, referrer: '', host: APP, utm_source: 'whatsapp', visitante_logado: true }, UA_CHROME);
    await VitrineVisitaService.registrar({ vitrine_tipo: 'grupo', vitrine_slug: slug, referrer: null, host: APP, produto_id: '00000000-0000-4000-8000-000000000001' }, UA_CHROME);

    const linhas = await prisma.vitrineVisita.findMany({ where: { vitrine_slug: slug }, orderBy: { created_at: 'asc' } });
    expect(linhas.map((l) => l.origem)).toEqual(['instagram', 'whatsapp', 'direto']);
    expect(linhas[0].navegador_embutido).toBe('instagram');
    expect(linhas[1].visitante_logado).toBe(true);
    expect(linhas[2].produto_id).toBe('00000000-0000-4000-8000-000000000001');

    const r = await VitrineVisitaService.resumo(7);
    const v = r.por_vitrine.find((x) => x.vitrine_slug === slug);
    expect(v).toBeDefined();
    expect(v!.total).toBe(3);
    expect(v!.por_origem).toEqual({ instagram: 1, whatsapp: 1, direto: 1 });
    expect(r.total).toBeGreaterThanOrEqual(3);
    expect(r.por_navegador_embutido.find((x) => x.navegador_embutido === 'instagram')?.total).toBeGreaterThanOrEqual(1);
  });

  it('resumoDaVitrine devolve só a vitrine pedida, por origem', async () => {
    const r = await VitrineVisitaService.resumoDaVitrine('grupo', slug, 7);
    expect(r.total).toBe(3);
    expect(r.por_origem.map((x) => x.origem).sort()).toEqual(['direto', 'instagram', 'whatsapp']);
    expect((await VitrineVisitaService.resumoDaVitrine('usuario', slug, 7)).total).toBe(0);
  });

  it('serieDaVitrine: por dia e por origem, com zero nos dias sem visita e "Tudo" começando na primeira visita', async () => {
    const hoje = diaLocal(new Date());
    const r = await VitrineVisitaService.serieDaVitrine('grupo', slug);
    expect(r.total).toBe(3);
    expect(r.por_origem.map((x) => x.origem).sort()).toEqual(['direto', 'instagram', 'whatsapp']);
    // Todas as três visitas foram agora: a série tem só o dia de hoje.
    expect(r.por_dia).toEqual([{ dia: hoje, total: 3, origens: { instagram: 1, whatsapp: 1, direto: 1 } }]);

    // Janela de 3 dias terminando hoje: os dois dias anteriores entram zerados.
    const fimHoje = fimDoDiaSP(new Date());
    const inicio = new Date(fimHoje.getTime() - 3 * 24 * 3600_000 + 1);
    const j = await VitrineVisitaService.serieDaVitrine('grupo', slug, { desde: inicio, ate: fimHoje });
    expect(j.por_dia).toHaveLength(3);
    expect(j.por_dia[0].total).toBe(0);
    expect(j.por_dia[0].origens).toEqual({});
    expect(j.por_dia[2]).toEqual({ dia: hoje, total: 3, origens: { instagram: 1, whatsapp: 1, direto: 1 } });
    expect(j.por_dia.map((d) => d.dia)).toEqual([...j.por_dia.map((d) => d.dia)].sort());

    // Janela que termina ontem: nada, mas os dias ainda vêm (zerados).
    const ontemFim = new Date(fimHoje.getTime() - 24 * 3600_000);
    const o = await VitrineVisitaService.serieDaVitrine('grupo', slug, { desde: new Date(ontemFim.getTime() - 24 * 3600_000 + 1), ate: ontemFim });
    expect(o.total).toBe(0);
    expect(o.por_dia).toHaveLength(1);
    expect(o.por_dia[0].total).toBe(0);

    // Outra vitrine: vazio, "Tudo" sem visitas é só o dia de hoje zerado.
    const v = await VitrineVisitaService.serieDaVitrine('usuario', slug);
    expect(v.total).toBe(0);
    expect(v.por_dia).toEqual([{ dia: hoje, total: 0, origens: {} }]);

    // Janela de vários dias não traz por_hora.
    expect(j.granularidade).toBe('dia');
    expect(j.por_hora).toBeUndefined();
  });

  it('serieDaVitrine: janela de um dia vem hora a hora, da 0h até a hora de agora', async () => {
    const agora = new Date();
    const hoje = diaLocal(agora);
    const h = horaLocal(agora);
    const inicio = inicioDoDiaSP(agora);
    const fim = fimDoDiaSP(agora);
    const r = await VitrineVisitaService.serieDaVitrine('grupo', slug, { desde: inicio, ate: fim });
    expect(r.granularidade).toBe('hora');
    expect(r.total).toBe(3);
    expect(r.por_dia).toHaveLength(1);
    // Da 0h até a hora atual (inclusive): as horas que ainda não começaram não entram.
    expect(r.por_hora).toHaveLength(h + 1);
    expect(r.por_hora![0].hora).toBe(`${hoje}T00`);
    expect(r.por_hora![h]).toEqual({ hora: `${hoje}T${String(h).padStart(2, '0')}`, total: 3, origens: { instagram: 1, whatsapp: 1, direto: 1 } });
    expect(r.por_hora!.slice(0, h).every((p) => p.total === 0)).toBe(true);

    // "Tudo" com todas as visitas hoje também é um dia só → hora a hora.
    const t = await VitrineVisitaService.serieDaVitrine('grupo', slug);
    expect(t.granularidade).toBe('hora');
    expect(t.por_hora![0].hora).toBe(`${hoje}T00`);

    // Dia inteiro já passado: as 24 horas, zeradas.
    const ontemFim = new Date(inicio.getTime() - 1);
    const ontemIni = new Date(inicio.getTime() - 24 * 3600_000);
    const o = await VitrineVisitaService.serieDaVitrine('grupo', slug, { desde: ontemIni, ate: ontemFim });
    expect(o.granularidade).toBe('hora');
    expect(o.por_hora).toHaveLength(24);
    expect(o.por_hora!.every((p) => p.total === 0)).toBe(true);
  });

  it('podeVerResumo: slug inexistente → nao_encontrado', async () => {
    expect(await VitrineVisitaService.podeVerResumo('usuario', `nao-existe-${Date.now()}`, '00000000-0000-4000-8000-000000000001')).toBe('nao_encontrado');
    expect(await VitrineVisitaService.podeVerResumo('grupo', `nao-existe-${Date.now()}`, '00000000-0000-4000-8000-000000000001')).toBe('nao_encontrado');
  });

  it('resumo limita o período a [1, 365] dias', async () => {
    expect((await VitrineVisitaService.resumo(0)).periodo_dias).toBe(30);
    expect((await VitrineVisitaService.resumo(-5)).periodo_dias).toBe(1);
    expect((await VitrineVisitaService.resumo(9999)).periodo_dias).toBe(365);
  });
});
