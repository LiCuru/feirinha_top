// Extração da chave de acesso (44 dígitos) direto do ARQUIVO da nota que o
// vendedor anexa — para ninguém precisar digitar/colar a chave quando ela já
// está no que foi enviado:
//
//   • PDF (DANFE/cupom emitido pelo app da SEFAZ/prefeitura): o texto da
//     página traz a chave impressa, quase sempre em grupos de 4 dígitos.
//     pdf.js (já usado no preview de comprovante) lê o texto; aqui só se
//     procura uma janela de 44 dígitos que feche o DV.
//   • Foto/imagem: o DANFE traz a chave em código de barras (CODE-128) e a
//     NFC-e traz um QR cuja URL contém a chave. `BarcodeDetector` é a API
//     nativa do Chrome/Android — o público do app — e sai de graça; onde não
//     existe (iOS Safari), a extração devolve null e o fluxo segue como hoje
//     (arquivo sem chave, campo manual continua lá).
//
// Tudo best-effort: qualquer falha vira `null`, nunca um erro — a chave lida
// errada é barrada pelo DV local e, depois, pelas conferências do servidor
// (UF, emitente, modelo). O servidor é quem manda; isto aqui é conveniência.
import { parseChaveNfe } from './chaveNfe'

/** 44 dígitos com DV válido e modelo de nota (55/65)? Devolve a chave ou null. */
function chaveValida(digits: string): string | null {
  const p = parseChaveNfe(digits)
  return p && p.dvValido && (p.modelo === '55' || p.modelo === '65') ? p.chave : null
}

/**
 * Procura uma chave válida num texto qualquer (texto do PDF, rawValue de um
 * código de barras/QR). A chave impressa vem em grupos de 4 ("4126 0811 …"),
 * então dígitos separados só por espaço/ponto/hífen são emendados antes de
 * deslizar a janela de 44. O DV (1 em 11 de passar por acaso) + o modelo
 * filtram falsos positivos de emendas acidentais.
 */
export function chaveNoTexto(texto: string | null | undefined): string | null {
  if (!texto) return null
  const compacto = texto.replace(/(\d)[ . -]+(?=\d)/g, '$1')
  for (const run of compacto.match(/\d{44,}/g) ?? []) {
    for (let i = 0; i + 44 <= run.length; i++) {
      const ok = chaveValida(run.slice(i, i + 44))
      if (ok) return ok
    }
  }
  return null
}

/** Texto das primeiras páginas do PDF → chave. pdf.js importado sob demanda. */
async function extrairDePdf(file: File): Promise<string | null> {
  const pdfjs = await import('pdfjs-dist')
  // Respeita um workerSrc já configurado (outro código — ou o ambiente de
  // teste, onde o `?url` do Vite não resolve — pode ter apontado antes).
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  }
  const task = pdfjs.getDocument({ data: await file.arrayBuffer() })
  const pdf = await task.promise
  try {
    const ate = Math.min(pdf.numPages, 3)
    for (let n = 1; n <= ate; n++) {
      const page = await pdf.getPage(n)
      const conteudo = await page.getTextContent()
      const texto = conteudo.items.map((i: any) => i.str ?? '').join(' ')
      const chave = chaveNoTexto(texto)
      if (chave) return chave
    }
    return null
  } finally {
    void task.destroy().catch(() => undefined)
  }
}

// BarcodeDetector ainda não está no lib.dom do TS — declaração mínima.
interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue: string }>>
}
interface BarcodeDetectorCtor {
  new (opts?: { formats?: string[] }): BarcodeDetectorLike
  getSupportedFormats(): Promise<string[]>
}

/** Código de barras (DANFE) / QR (NFC-e) na foto → chave. */
async function extrairDeImagem(file: File): Promise<string | null> {
  const Detector = (globalThis as any).BarcodeDetector as BarcodeDetectorCtor | undefined
  if (!Detector) return null
  const desejados = ['code_128', 'qr_code', 'itf']
  const suportados = await Detector.getSupportedFormats().catch(() => [] as string[])
  const formats = desejados.filter((f) => suportados.includes(f))
  if (formats.length === 0) return null
  const bitmap = await createImageBitmap(file)
  try {
    const achados = await new Detector({ formats }).detect(bitmap)
    for (const a of achados) {
      const chave = chaveNoTexto(a.rawValue)
      if (chave) return chave
    }
    return null
  } finally {
    bitmap.close()
  }
}

/**
 * Chave de acesso lida do arquivo da nota (PDF ou foto), ou null quando não
 * há como ler neste aparelho / o arquivo não traz uma chave legível.
 */
export async function extrairChaveDaNota(file: File): Promise<string | null> {
  try {
    if (file.type === 'application/pdf') return await extrairDePdf(file)
    if (file.type.startsWith('image/')) return await extrairDeImagem(file)
    return null
  } catch {
    return null
  }
}
