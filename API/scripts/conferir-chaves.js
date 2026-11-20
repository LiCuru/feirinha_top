/**
 * Confere, depois de uma troca de chaves, se cada serviço externo ainda
 * aceita as credenciais que a API está usando.
 *
 * Roda DENTRO do container da API, com o ambiente que ela recebeu. Não é
 * para chamar direto: use o atalho, que manda este arquivo para o container.
 *
 *   bash API/scripts/conferir-chaves.sh
 *
 * O que ele faz em cada serviço:
 *   banco        uma consulta "SELECT 1"
 *   buckets      grava, lê e apaga um arquivo de teste (_conferencia/) em cada um
 *   e-mail       SMTP: faz login no servidor, sem enviar nada
 *                Resend: pergunta à API se a chave vale, sem enviar nada
 *   captcha      pergunta ao Turnstile se a chave secreta é reconhecida
 *   push         confere se a chave pública VAPID é a da chave privada
 *   imagens      manda UMA foto do bucket público ao Sightengine (gasta uma
 *                análise da cota)
 *   município    uma consulta ao LocationIQ com uma coordenada fixa
 *   segredos     só confere que existem e têm tamanho razoável
 *
 * Nunca imprime o valor de nenhuma chave. Sai com código 1 se algo falhar.
 */

const crypto = require('crypto');

const resultados = [];
const anota = (estado, nome, detalhe) => {
    resultados.push({ estado, nome, detalhe });
    const marca = { ok: ' OK   ', falha: 'FALHA ', pulado: ' --   ' }[estado];
    console.log(`${marca} ${nome}${detalhe ? ' — ' + detalhe : ''}`);
};
const env = (n) => (process.env[n] || '').trim();
const erroCurto = (e) => {
    const status = e && e.$metadata && e.$metadata.httpStatusCode;
    const texto = String((e && (e.message || e.name)) || e).split('\n')[0].slice(0, 160);
    return status ? `${e.name || 'erro'} (HTTP ${status})` : texto;
};
const comPrazo = (promessa, ms, nome) => Promise.race([
    promessa,
    new Promise((_, rej) => setTimeout(() => rej(new Error(`sem resposta em ${ms / 1000}s (${nome})`)), ms)),
]);

async function banco() {
    const nome = 'Banco de dados (DATABASE_URL)';
    let prisma;
    try {
        const { PrismaClient } = require('@prisma/client');
        prisma = new PrismaClient();
        await comPrazo(prisma.$queryRawUnsafe('SELECT 1'), 15000, 'banco');
        anota('ok', nome);
    } catch (e) {
        anota('falha', nome, erroCurto(e));
    } finally {
        if (prisma) await prisma.$disconnect().catch(() => {});
    }
}

let s3 = null;
async function buckets() {
    const endpoint = env('SPACES_ENDPOINT');
    if (!endpoint || !env('SPACES_ACCESS_KEY') || !env('SPACES_SECRET_KEY')) {
        anota('falha', 'Buckets', 'faltam SPACES_ENDPOINT, SPACES_ACCESS_KEY ou SPACES_SECRET_KEY');
        return;
    }
    const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
    const r2 = /r2\.cloudflarestorage\.com/i.test(endpoint);
    s3 = new S3Client({
        endpoint: endpoint.startsWith('http') ? endpoint : `https://${endpoint}`,
        region: env('SPACES_REGION') || (r2 ? 'auto' : 'nyc3'),
        credentials: { accessKeyId: env('SPACES_ACCESS_KEY'), secretAccessKey: env('SPACES_SECRET_KEY') },
        forcePathStyle: r2,
    });

    const lista = [['Bucket público (SPACES_BUCKET)', env('SPACES_BUCKET')]];
    if (env('SPACES_PRIVATE_BUCKET')) {
        lista.push(['Bucket privado (SPACES_PRIVATE_BUCKET)', env('SPACES_PRIVATE_BUCKET')]);
    } else {
        anota(r2 ? 'falha' : 'pulado', 'Bucket privado (SPACES_PRIVATE_BUCKET)',
            'variável vazia: os arquivos privados estão indo para o bucket público');
    }

    for (const [nome, bucket] of lista) {
        if (!bucket) { anota('falha', nome, 'variável vazia'); continue; }
        const chave = `_conferencia/teste-${Date.now()}.txt`;
        try {
            await comPrazo(s3.send(new PutObjectCommand({ Bucket: bucket, Key: chave, Body: 'conferencia', ContentType: 'text/plain' })), 20000, 'gravar');
            const lido = await comPrazo(s3.send(new GetObjectCommand({ Bucket: bucket, Key: chave })), 20000, 'ler');
            const texto = await lido.Body.transformToString();
            await comPrazo(s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: chave })), 20000, 'apagar');
            if (texto !== 'conferencia') throw new Error('o arquivo lido não é o que foi gravado');
            anota('ok', nome, `gravou, leu e apagou em "${bucket}"`);
        } catch (e) {
            anota('falha', nome, `"${bucket}": ${erroCurto(e)}`);
        }
    }
}

async function email() {
    if (env('RESEND_API_KEY')) {
        const nome = 'E-mail pelo Resend (RESEND_API_KEY)';
        try {
            const r = await comPrazo(fetch('https://api.resend.com/domains', {
                headers: { Authorization: `Bearer ${env('RESEND_API_KEY')}` },
            }), 15000, 'Resend');
            const corpo = await r.json().catch(() => ({}));
            // Chave só de envio não pode listar domínios, mas é reconhecida.
            if (r.ok || corpo.name === 'restricted_api_key') anota('ok', nome, r.ok ? 'chave aceita' : 'chave aceita (só de envio)');
            else anota('falha', nome, `HTTP ${r.status}: ${corpo.message || corpo.name || 'recusada'}`);
        } catch (e) { anota('falha', nome, erroCurto(e)); }
        return;
    }
    const nome = 'E-mail por SMTP (SMTP_USER, SMTP_PASS)';
    if (!env('SMTP_HOST') || !env('SMTP_USER') || !env('SMTP_PASS')) {
        anota('falha', nome, 'nem Resend nem SMTP configurados: nenhum e-mail sai');
        return;
    }
    try {
        const nodemailer = require('nodemailer');
        const transporte = nodemailer.createTransport({
            host: env('SMTP_HOST'),
            port: parseInt(env('SMTP_PORT') || '587', 10),
            secure: env('SMTP_SECURE') === 'true',
            auth: { user: env('SMTP_USER'), pass: process.env.SMTP_PASS },
        });
        await comPrazo(transporte.verify(), 20000, 'SMTP');
        anota('ok', nome, 'o servidor aceitou o login (nenhum e-mail foi enviado)');
    } catch (e) { anota('falha', nome, erroCurto(e)); }
}

async function captcha() {
    const nome = 'Captcha (TURNSTILE_SECRET_KEY)';
    if (!env('TURNSTILE_SECRET_KEY')) {
        const exposto = ['production', 'staging'].includes(env('NODE_ENV'));
        anota(exposto ? 'falha' : 'pulado', nome, 'sem chave: em desenvolvimento o captcha é dispensado');
        return;
    }
    try {
        const r = await comPrazo(fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: new URLSearchParams({ secret: env('TURNSTILE_SECRET_KEY'), response: 'conferencia-de-chave' }),
        }), 15000, 'Turnstile');
        const corpo = await r.json();
        const codigos = corpo['error-codes'] || [];
        // A resposta de mentira é sempre recusada; o que interessa é POR QUÊ.
        if (codigos.includes('invalid-input-secret') || codigos.includes('missing-input-secret')) {
            anota('falha', nome, 'a Cloudflare não reconhece esta chave secreta');
        } else {
            anota('ok', nome, 'chave secreta reconhecida');
        }
    } catch (e) { anota('falha', nome, erroCurto(e)); }
}

function push() {
    const nome = 'Push (VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY)';
    const pub = env('VAPID_PUBLIC_KEY'), priv = env('VAPID_PRIVATE_KEY');
    if (!pub && !priv) { anota('pulado', nome, 'sem chaves: o push fica desligado, o sino continua'); return; }
    if (!pub || !priv) { anota('falha', nome, 'só uma das duas chaves está preenchida'); return; }
    try {
        const ecdh = crypto.createECDH('prime256v1');
        ecdh.setPrivateKey(Buffer.from(priv, 'base64url'));
        const derivada = ecdh.getPublicKey().toString('base64url');
        if (derivada === pub.replace(/=+$/, '')) anota('ok', nome, 'a chave pública é a da chave privada');
        else anota('falha', nome, 'a chave pública NÃO corresponde à privada (par misturado)');
    } catch (e) { anota('falha', nome, `chave em formato inválido: ${erroCurto(e)}`); }
}

async function imagens() {
    const nome = 'Moderação de imagens (SIGHTENGINE_API_USER, SIGHTENGINE_API_SECRET)';
    if (!env('SIGHTENGINE_API_USER') && !env('SIGHTENGINE_API_SECRET')) {
        anota('pulado', nome, 'sem chaves: o filtro de imagens não roda');
        return;
    }
    try {
        // Uma foto de verdade, do próprio bucket público, para não depender de site de fora.
        let foto = null;
        if (s3 && env('SPACES_BUCKET')) {
            const { ListObjectsV2Command, GetObjectCommand } = require('@aws-sdk/client-s3');
            const l = await comPrazo(s3.send(new ListObjectsV2Command({ Bucket: env('SPACES_BUCKET'), MaxKeys: 200 })), 20000, 'listar');
            const item = (l.Contents || []).find((o) => /\.(jpe?g|png|webp)$/i.test(o.Key) && o.Size > 5000 && o.Size < 3000000);
            if (item) {
                const o = await comPrazo(s3.send(new GetObjectCommand({ Bucket: env('SPACES_BUCKET'), Key: item.Key })), 20000, 'ler foto');
                foto = { bytes: Buffer.from(await o.Body.transformToByteArray()), nome: item.Key.split('/').pop() };
            }
        }
        if (!foto) { anota('pulado', nome, 'não achei uma foto no bucket público para mandar'); return; }

        const form = new FormData();
        form.append('api_user', env('SIGHTENGINE_API_USER'));
        form.append('api_secret', env('SIGHTENGINE_API_SECRET'));
        form.append('models', 'nudity');
        form.append('media', new Blob([foto.bytes]), foto.nome);
        const r = await comPrazo(fetch('https://api.sightengine.com/1.0/check.json', { method: 'POST', body: form }), 30000, 'Sightengine');
        const corpo = await r.json().catch(() => ({}));
        if (corpo.status === 'success') { anota('ok', nome, 'a análise de uma foto foi aceita'); return; }
        const msg = (corpo.error && (corpo.error.message || corpo.error.type)) || `HTTP ${r.status}`;
        anota('falha', nome, /user|secret|credential|auth/i.test(msg)
            ? `credenciais recusadas: ${msg}`
            : `o serviço respondeu erro (pode não ser a chave): ${msg}`);
    } catch (e) { anota('falha', nome, erroCurto(e)); }
}

async function municipio() {
    const nome = 'Município por GPS (LOCATIONIQ_API_KEY)';
    if (!env('LOCATIONIQ_API_KEY')) { anota('pulado', nome, 'sem chave: o ZARC responde "sem município"'); return; }
    try {
        const base = env('LOCATIONIQ_API_URL') || 'https://us1.locationiq.com/v1/reverse';
        // Praça dos Três Poderes: coordenada fixa, não é de ninguém.
        const url = `${base}?key=${encodeURIComponent(env('LOCATIONIQ_API_KEY'))}&lat=-15.7998&lon=-47.8645&format=json`;
        const r = await comPrazo(fetch(url), 15000, 'LocationIQ');
        if (r.ok) {
            const corpo = await r.json().catch(() => ({}));
            const cidade = corpo.address && (corpo.address.city || corpo.address.town || corpo.address.state);
            anota('ok', nome, cidade ? `respondeu "${cidade}"` : 'respondeu');
        } else if (r.status === 401 || r.status === 403) {
            anota('falha', nome, `chave recusada (HTTP ${r.status})`);
        } else {
            anota('falha', nome, `HTTP ${r.status} (429 = cota do minuto, tente de novo)`);
        }
    } catch (e) { anota('falha', nome, erroCurto(e)); }
}

function segredos() {
    const exposto = ['production', 'staging'].includes(env('NODE_ENV'));
    const lista = [
        ['EMAIL_VERIFY_SECRET', true],
        ['PASSWORD_PEPPER', false],
        ['SESSION_TOKEN_PEPPER', false],
        ['ARGON2_PEPPER', false],
        ['TWO_FACTOR_PENDING_SECRET', false],
        ['FRONTEND_BASE_URL', true],
    ];
    for (const [n, obrigatoria] of lista) {
        const v = env(n);
        const nome = `Segredo local ${n}`;
        if (!v) anota(obrigatoria || exposto ? 'falha' : 'pulado', nome, 'vazio');
        else if (n !== 'FRONTEND_BASE_URL' && v.length < 32) anota('falha', nome, `curto demais (${v.length} caracteres; use openssl rand -base64 48)`);
        else anota('ok', nome, n === 'FRONTEND_BASE_URL' ? v : `${v.length} caracteres`);
    }
}

(async () => {
    console.log(`Conferência das chaves — ambiente "${env('NODE_ENV') || 'sem NODE_ENV'}"\n`);
    await banco();
    await buckets();
    await email();
    await captcha();
    push();
    await imagens();
    await municipio();
    segredos();

    const falhas = resultados.filter((r) => r.estado === 'falha');
    const pulados = resultados.filter((r) => r.estado === 'pulado');
    console.log(`\n${resultados.length - falhas.length - pulados.length} ok · ${falhas.length} com falha · ${pulados.length} não configurados`);
    if (falhas.length) {
        console.log('\nCom falha:');
        for (const f of falhas) console.log(`  - ${f.nome}: ${f.detalhe || ''}`);
    }
    console.log('\nO que este script NÃO confere: os segredos locais (peppers) só são\n'
        + 'vistos por tamanho. Para esses, o teste é entrar com uma conta e pedir\n'
        + 'uma redefinição de senha.');
    process.exit(falhas.length ? 1 : 0);
})().catch((e) => { console.error('Erro inesperado:', erroCurto(e)); process.exit(2); });
