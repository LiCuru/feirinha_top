import { Request, Response } from 'express';
import { sanitizeBody, sanitizeText } from '../src/middleware/validation';

// Regressão: o whitelist 'name' em todo campo `nome` e o 'general' sem vírgula
// engoliam números e preços em silêncio — "Geleia 500g" virava "Geleia g" e
// "Feira 12/08, R$ 5,50" virava "Feira 1208 R 550" (Minhas finanças).
describe('sanitizeBody — texto de venda sobrevive', () => {
    function run(body: Record<string, unknown>) {
        const req = { body, url: '/auth/gastos', method: 'POST' } as unknown as Request;
        sanitizeBody(req, {} as Response, () => {});
        return req.body;
    }

    it('nome/titulo/nota/categoria mantêm números, vírgula, R$, /, %, +', () => {
        const out = run({
            nome: 'Geleia 500g',
            titulo: 'Feira 12/08, R$ 5,50',
            nota: '3 un. + frete — 50% off',
            categoria: 'Lote nº 2',
        });
        expect(out.nome).toBe('Geleia 500g');
        expect(out.titulo).toBe('Feira 12/08, R$ 5,50');
        expect(out.nota).toBe('3 un. + frete — 50% off');
        expect(out.categoria).toBe('Lote nº 2');
    });

    // Segredos e tokens assinados têm de chegar byte a byte: tirar um `_` de
    // um base64url quebra a assinatura (login com 2FA e com Google).
    it('senha e tokens assinados passam intactos', () => {
        const jwt = 'eyJhbGciOi.eyJpc3MiOiJodHRwczovL2Fj_Y291bnRz-x.sig_na-ture';
        const out = run({ twoFactorToken: `v1.${jwt}`, credential: jwt, token: `a_b-c.${jwt}`, senha: 'S_e<n>ha#1_' });
        expect(out.twoFactorToken).toBe(`v1.${jwt}`);
        expect(out.credential).toBe(jwt);
        expect(out.token).toBe(`a_b-c.${jwt}`);
        expect(out.senha).toBe('S_e<n>ha#1_');
    });

    it('ainda remove tags, javascript: e handlers', () => {
        const out = run({ nome: '<script>alert(1)</script>Doce <b>2</b>', titulo: 'javascript:x onclick=y' });
        expect(out.nome).toBe('Doce 2');
        expect(out.titulo).not.toMatch(/javascript:|onclick=/);
        expect(out.titulo).not.toMatch(/[<>]/);
    });

    // Regressão 2026-11-19: `motivo` é texto livre num endpoint e lista
    // fechada em outro. Sem o `_`, "nao_postado" virava "naopostado" e o Joi
    // recusava ("Dados de entrada inválidos" ao registrar entrega não feita
    // pelos Correios).
    it('valores de lista com sublinhado chegam inteiros', () => {
        for (const motivo of ['nao_postado', 'nao_retirou', 'endereco_nao_encontrado', 'valor_diferente', 'nao_esta_no_extrato', 'sem_estoque', 'sementes_ilegais']) {
            expect(run({ motivo }).motivo).toBe(motivo);
        }
    });

    it("tipo 'name' continua estrito para quem o pede explicitamente", () => {
        expect(sanitizeText('Ana 123', 'name')).toBe('Ana');
    });
});

// Endurecimento 2026-09-20 (achado XSS): o whitelist de `url` mantém `:`, então
// um esquema sobrevive à sanitização de caractere. sanitizeHtml de passada única
// era furável por aninhamento ("javascriptjavascript::" deixava "javascript:").
// Agora sanitizeHtml roda em loop e o tipo 'url' rejeita esquema não-http(s).
describe('sanitizeText — esquema perigoso em campo url (XSS via href javascript:)', () => {
    it('remove javascript: simples em qualquer texto', () => {
        expect(sanitizeText('javascript:alert(1)', 'general')).not.toMatch(/javascript:/i);
    });
    it('resiste ao bypass aninhado javascriptjavascript::', () => {
        const out = sanitizeText('javascriptjavascript::alert(1)', 'general');
        expect(out.toLowerCase()).not.toContain('javascript:');
    });
    it('campo url: neutraliza javascript:, data:, vbscript:, file:', () => {
        expect(sanitizeText('javascript:alert(1)', 'url')).toBe('');
        expect(sanitizeText('data:text/html,<b>x</b>', 'url')).toBe('');
        expect(sanitizeText('vbscript:msgbox(1)', 'url')).toBe('');
        expect(sanitizeText('file:///etc/passwd', 'url')).toBe('');
    });
    it('campo url: preserva http(s) e domínio/handle sem esquema', () => {
        expect(sanitizeText('https://youtu.be/abc12345678', 'url')).toBe('https://youtu.be/abc12345678');
        expect(sanitizeText('http://exemplo.com/x', 'url')).toBe('http://exemplo.com/x');
        expect(sanitizeText('instagram.com/fulano', 'url')).toBe('instagram.com/fulano');
        expect(sanitizeText('@fulano', 'url')).toBe('@fulano');
    });
    it('prosa comum com "data:" ou "javascript" NÃO é destruída no texto geral', () => {
        // 'data:' em prose não deve sumir (só é neutralizado em campo url)
        expect(sanitizeText('big data: o futuro', 'general')).toContain('data:');
    });
});

// A03-1 (revisão de 2026-12-21): o saneamento tem de ser linear. Antes, 1 MB
// de `<` num campo qualquer travava o servidor por minutos, sem login.
describe('sanitizeText — tempo linear com entrada hostil', () => {
    const MB = 1024 * 1024;
    const casos: Array<[string, string]> = [
        ['só "<"', '<'.repeat(MB)],
        ['"<script" repetido', '<script'.repeat(Math.floor(MB / 7))],
        ['"ona" repetido', 'ona'.repeat(Math.floor(MB / 3))],
        ['tags aninhadas', '<'.repeat(MB / 2) + '>'.repeat(MB / 2)],
        ['esquema aninhado', 'java'.repeat(50_000) + 'javascript' + ':script:'.repeat(50_000)],
        ['handler aninhado', 'on'.repeat(100_000) + 'x=' + '='.repeat(100_000)],
        ['"javascript" + espaços', ('javascript' + ' '.repeat(500)).repeat(2_000)],
    ];
    it.each(casos)('%s termina rápido e sai limpo', (_nome, entrada) => {
        const t0 = Date.now();
        const out = sanitizeText(entrada, 'general');
        // Folga larga: a suíte roda em paralelo e a máquina fica ocupada. A versão
        // quadrática levava MINUTOS aqui; a linear leva dezenas de milissegundos.
        expect(Date.now() - t0).toBeLessThan(10_000);
        expect(out).not.toMatch(/<[^<>]*>/);
        expect(out).not.toMatch(/javascript\s{0,20}:/i);
        expect(out).not.toMatch(/on[a-z]{1,30}\s{0,5}=/i);
    });
    it('tag aninhada "<scr<script>ipt>" não sobra como tag', () => {
        expect(sanitizeText('<scr<script>ipt>alert(1)</scr</script>ipt>', 'general')).not.toMatch(/[<>]/);
    });
    it('texto comum passa igual', () => {
        expect(sanitizeText('Geleia 500g, R$ 5,50 (feira 12/08)', 'general')).toBe('Geleia 500g, R$ 5,50 (feira 12/08)');
    });
});
