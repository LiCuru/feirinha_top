/**
 * Trava de configuração do boot (production/staging).
 *
 * Cada item aqui é uma variável cuja AUSÊNCIA (ou presença) fazia a API subir
 * num modo inseguro em silêncio — captcha que aprova tudo, arquivos "privados"
 * num bucket público, pagamento simulado ligado. Num ambiente exposto isso não
 * pode ser um aviso perdido no log: o processo se recusa a subir e diz o que
 * falta. Em development/test nada é exigido — mas NODE_ENV tem de ser um dos
 * quatro valores conhecidos (2026-12-21).
 *
 * Ver docs/CORRECOES_SEGURANCA_2026-10-06.md (ALT-7, MED-4, MED-21, BAI-6).
 */

/** Os únicos valores de NODE_ENV que o código conhece. */
const AMBIENTES_CONHECIDOS = ['production', 'staging', 'development', 'test'];

/**
 * Textos de exemplo que estão no repositório público (exemplo.env.*). Um
 * segredo igual a um deles é um segredo que qualquer pessoa conhece.
 */
const SEGREDOS_DE_EXEMPLO = [
    'crie_uma_secret_extensa_e_aleatoria',
    'test_secret_please_change',
    'your_random_session_secret',
];

/**
 * Chaves de desenvolvimento que NÃO podem estar ligadas num servidor exposto.
 * O código já ignora várias delas em produção; a segunda trava é o servidor
 * nem subir com a linha presente (revisão de 2026-12-21, A05-1).
 */
const CHAVES_SO_DE_DESENVOLVIMENTO: Array<[nome: string, ligada: (v: string) => boolean, porque: string]> = [
    ['PERMISSIVE_DEV_CORS', (v) => v === 'true', 'aceita pedidos de qualquer site com as credenciais de quem está logada'],
    ['DEBUG_FORCE_PERMISSIVE', (v) => v === 'true', 'aceita pedidos de qualquer site com as credenciais de quem está logada'],
    ['DEV_DISABLE_RATE_LIMIT', (v) => v === 'true', 'desliga os limites de tentativas'],
    ['DEV_CORS_ALLOW_ORIGINS', (v) => v !== '', 'lista de sites de desenvolvimento (em produção use CORS_EXTRA_ORIGINS)'],
    ['FEDERACAO_DEV_INSEGURO', (v) => v === 'true', 'a busca de catálogos alcançaria a rede interna do servidor'],
    ['PIX_BANCO_SIMULADOR', (v) => v === 'true', 'banco de mentira: qualquer pessoa marcaria um pedido como pago'],
    ['CORS_DEBUG', (v) => v === 'true', 'página de depuração que mostra cabeçalhos'],
    ['ENABLE_DEBUG_ROUTES', (v) => v === 'true', 'rotas de depuração'],
    ['DEBUG_HTTP', (v) => v === 'true', 'registra o endereço completo de cada pedido'],
    ['IDENTIDADE_EXIGIR', (v) => v === 'false', 'a moderação abriria documentos sem ter a própria identidade conferida'],
    ['PIX_BANCO_SO_WEBHOOK', (v) => v === 'true', 'modo de teste: o servidor deixaria de perguntar ao banco, e um aviso perdido deixaria o pedido preso'],
    ['DOIS_FATORES_EXIGIR', (v) => v === 'false', 'quem tomasse uma sessão trocaria chave Pix, contatos e endereço sem o segundo fator'],
];

export function problemasDeConfiguracao(env: NodeJS.ProcessEnv = process.env): string[] {
    const ambiente = (env.NODE_ENV ?? '').trim();
    // A05-1: o código pergunta "é produção?" em dezenas de lugares e, se a
    // resposta não for exatamente sim, age como desenvolvimento. Um NODE_ENV
    // vazio, "prod" ou "Production" abria tudo em silêncio. Valor fora da
    // lista não sobe.
    if (!AMBIENTES_CONHECIDOS.includes(ambiente)) {
        return [`NODE_ENV="${ambiente}" não é um valor conhecido (use production, staging, development ou test): com outro valor a API funcionaria em modo de desenvolvimento`];
    }
    const exposto = ambiente === 'production' || ambiente === 'staging';
    if (!exposto) return [];

    const vazio = (nome: string) => !(env[nome] ?? '').trim();
    const problemas: string[] = [];

    if (vazio('TURNSTILE_SECRET_KEY')) {
        problemas.push('TURNSTILE_SECRET_KEY ausente: o captcha do login não tem como ser conferido');
    }
    if (vazio('FRONTEND_BASE_URL')) {
        problemas.push('FRONTEND_BASE_URL ausente: os links dos e-mails (verificação, redefinição de senha) não têm para onde apontar');
    }
    if (vazio('EMAIL_VERIFY_SECRET')) {
        problemas.push('EMAIL_VERIFY_SECRET ausente: os tokens de verificação de e-mail e da etapa de 2FA não podem ser assinados');
    }
    // A05-2: segredo presente não basta — tem de ser um segredo. O texto de
    // exemplo está no repositório público; com ele se forjam o token de
    // verificação de e-mail, o da etapa de 2FA, o descadastro e o link do motoboy.
    for (const nome of ['EMAIL_VERIFY_SECRET', 'TWO_FACTOR_PENDING_SECRET', 'PASSWORD_PEPPER', 'SESSION_TOKEN_PEPPER', 'ARGON2_PEPPER']) {
        const valor = (env[nome] ?? '').trim();
        if (!valor) continue;
        if (SEGREDOS_DE_EXEMPLO.includes(valor)) {
            problemas.push(`${nome} está com o texto de exemplo do repositório: gere um valor próprio (openssl rand -base64 48)`);
        } else if (valor.length < 32) {
            problemas.push(`${nome} tem menos de 32 caracteres: gere um valor próprio (openssl rand -base64 48)`);
        }
    }
    if (vazio('PASSWORD_PEPPER')) {
        problemas.push('PASSWORD_PEPPER ausente: as senhas ficariam sem a camada que protege contra uma cópia vazada do banco');
    }
    if (vazio('SESSION_TOKEN_PEPPER') && vazio('ARGON2_PEPPER')) {
        problemas.push('SESSION_TOKEN_PEPPER (ou ARGON2_PEPPER) ausente: as sessões ficariam sem a camada que protege contra uma cópia vazada do banco');
    }
    // A02-1: sem a chave, a semente do 2FA de aplicativo iria em claro para o
    // banco e para o backup.
    if (!/^[0-9a-fA-F]{64}$/.test((env.TWO_FACTOR_SECRET_KEY ?? '').trim())) {
        problemas.push('TWO_FACTOR_SECRET_KEY ausente ou inválida (64 caracteres hexadecimais: openssl rand -hex 32): a semente do 2FA ficaria em texto puro no banco e no backup');
    }
    const r2 = /r2\.cloudflarestorage\.com/i.test(env.SPACES_ENDPOINT ?? '');
    if (r2 && vazio('SPACES_PRIVATE_BUCKET')) {
        problemas.push('SPACES_PRIVATE_BUCKET ausente com R2: comprovantes e documentos de identidade cairiam no bucket público');
    }
    for (const [nome, ligada, porque] of CHAVES_SO_DE_DESENVOLVIMENTO) {
        if (ligada((env[nome] ?? '').trim().toLowerCase())) problemas.push(`${nome} não pode estar ligada num servidor exposto: ${porque}`);
    }
    // PIX_BANCO_<n>_SIMULADOR (várias contas, D124).
    for (const nome of Object.keys(env)) {
        if (/^PIX_BANCO_\d+_SIMULADOR$/.test(nome) && (env[nome] ?? '').trim().toLowerCase() === 'true') {
            problemas.push(`${nome} não pode estar ligada num servidor exposto: banco de mentira`);
        }
    }
    return problemas;
}

/** Chamado antes do listen: em production/staging, configuração insegura derruba o boot. */
export function exigirConfiguracaoSegura(): void {
    const problemas = problemasDeConfiguracao();
    if (problemas.length === 0) return;
    console.error('[config] A API não vai subir com esta configuração:');
    for (const p of problemas) console.error(`[config]  - ${p}`);
    process.exit(1);
}
