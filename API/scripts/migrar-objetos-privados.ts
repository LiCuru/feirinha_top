/**
 * Migra para o bucket PRIVADO os objetos que nasceram no bucket público antes
 * de SPACES_PRIVATE_BUCKET existir: documentos de identidade e de vendedor
 * (`documentos/`), comprovantes de Pix, reembolso, repasse, assinatura e notas
 * (`comprovantes/`) e QR arquivados (`qrcodes/`).
 *
 * Por que precisa existir: o banco guarda só a KEY do objeto. Depois que a
 * variável é ligada, a API passa a LER essas keys no bucket privado — sem a
 * cópia, cada arquivo antigo vira 404 no proxy autenticado.
 *
 * Como roda (de dentro do container, que já tem as credenciais):
 *   docker exec api npx ts-node --transpile-only scripts/migrar-objetos-privados.ts            # só lista (dry-run)
 *   docker exec api npx ts-node --transpile-only scripts/migrar-objetos-privados.ts --copiar   # copia
 *   docker exec api npx ts-node --transpile-only scripts/migrar-objetos-privados.ts --copiar --apagar-origem
 *
 * Idempotente: objeto já presente no destino (mesmo tamanho) é pulado.
 * `--apagar-origem` só apaga depois de confirmar que a cópia existe no destino.
 */
import { S3Client, ListObjectsV2Command, CopyObjectCommand, HeadObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';

const PREFIXOS = ['documentos/', 'comprovantes/', 'qrcodes/'];

const endpoint = process.env.SPACES_ENDPOINT;
const origem = process.env.SPACES_BUCKET;
const destino = process.env.SPACES_PRIVATE_BUCKET;
const accessKeyId = process.env.SPACES_ACCESS_KEY;
const secretAccessKey = process.env.SPACES_SECRET_KEY;
const copiar = process.argv.includes('--copiar');
const apagarOrigem = process.argv.includes('--apagar-origem');

if (!endpoint || !origem || !destino || !accessKeyId || !secretAccessKey) {
    console.error('Faltam SPACES_ENDPOINT, SPACES_BUCKET, SPACES_PRIVATE_BUCKET, SPACES_ACCESS_KEY ou SPACES_SECRET_KEY no ambiente.');
    process.exit(2);
}
if (origem === destino) {
    console.error('SPACES_PRIVATE_BUCKET é igual ao SPACES_BUCKET — nada a migrar. Crie o bucket privado e aponte a variável para ele.');
    process.exit(2);
}

const isR2 = /r2\.cloudflarestorage\.com/.test(endpoint);
const s3 = new S3Client({
    endpoint: endpoint.startsWith('http') ? endpoint : `https://${endpoint}`,
    region: process.env.SPACES_REGION || (isR2 ? 'auto' : 'nyc3'),
    credentials: { accessKeyId, secretAccessKey },
    forcePathStyle: isR2,
});

async function existeNoDestino(key: string, tamanho?: number): Promise<boolean> {
    try {
        const h = await s3.send(new HeadObjectCommand({ Bucket: destino, Key: key }));
        return tamanho == null || h.ContentLength === tamanho;
    } catch {
        return false;
    }
}

async function main() {
    let total = 0, copiados = 0, pulados = 0, apagados = 0, erros = 0;
    console.log(`${copiar ? 'COPIANDO' : 'DRY-RUN (só listando)'} ${origem} → ${destino}${apagarOrigem ? ' + apagar origem' : ''}`);
    for (const prefixo of PREFIXOS) {
        let token: string | undefined;
        do {
            const page = await s3.send(new ListObjectsV2Command({ Bucket: origem, Prefix: prefixo, ContinuationToken: token }));
            for (const obj of page.Contents ?? []) {
                if (!obj.Key) continue;
                total++;
                const ja = await existeNoDestino(obj.Key, obj.Size);
                if (ja) { pulados++; console.log(`  = ${obj.Key} (já no destino)`); }
                else if (!copiar) { console.log(`  → ${obj.Key} (${obj.Size ?? '?'} bytes) seria copiado`); }
                else {
                    try {
                        await s3.send(new CopyObjectCommand({ Bucket: destino, Key: obj.Key, CopySource: `/${origem}/${encodeURIComponent(obj.Key)}` }));
                        copiados++; console.log(`  + ${obj.Key} copiado`);
                    } catch (e: any) { erros++; console.error(`  ! ${obj.Key}: ${e?.message}`); continue; }
                }
                if (copiar && apagarOrigem && (ja || await existeNoDestino(obj.Key, obj.Size))) {
                    try { await s3.send(new DeleteObjectCommand({ Bucket: origem, Key: obj.Key })); apagados++; }
                    catch (e: any) { erros++; console.error(`  ! apagar ${obj.Key}: ${e?.message}`); }
                }
            }
            token = page.IsTruncated ? page.NextContinuationToken : undefined;
        } while (token);
    }
    console.log(`\nTotal ${total} · copiados ${copiados} · já estavam ${pulados} · apagados da origem ${apagados} · erros ${erros}`);
    if (erros) process.exit(1);
}

main().catch((e) => { console.error(e); process.exit(1); });
