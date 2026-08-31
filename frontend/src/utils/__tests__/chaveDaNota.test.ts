import { describe, it, expect } from 'vitest'
import { chaveNoTexto } from '../chaveDaNota'
import { parseChaveNfe, formatarChaveNfe } from '../chaveNfe'

// Uma chave sinteticamente válida: 43 dígitos + DV calculado por força bruta
// contra o MESMO parse usado em produção (módulo 11).
function chaveValidaSintetica(modelo = '55'): string {
  const base43 = `4126${'08'}11222333000181${modelo}001000000001112345678`.slice(0, 43)
  for (let dv = 0; dv <= 9; dv++) {
    const c = `${base43}${dv}`
    if (parseChaveNfe(c)?.dvValido) return c
  }
  throw new Error('sem DV válido')
}

describe('chaveNoTexto — chave de acesso no meio de texto/rawValue', () => {
  const chave = chaveValidaSintetica()

  it('acha a chave contínua (rawValue do código de barras)', () => {
    expect(chaveNoTexto(chave)).toBe(chave)
  })

  it('acha a chave impressa em grupos de 4 (texto do PDF do DANFE)', () => {
    const texto = `DANFE — Documento Auxiliar\nCHAVE DE ACESSO\n${formatarChaveNfe(chave)}\nProtocolo 123`
    expect(chaveNoTexto(texto)).toBe(chave)
  })

  it('acha a chave dentro da URL do QR da NFC-e', () => {
    const url = `https://www.fazenda.pr.gov.br/nfce/qrcode?p=${chave}|2|1|1|HASH`
    expect(chaveNoTexto(url)).toBe(chave)
  })

  it('ignora números longos que não fecham o DV / não são nota', () => {
    const errada = chave.slice(0, 43) + ((Number(chave[43]) + 1) % 10)
    expect(chaveNoTexto(errada)).toBeNull()
    expect(chaveNoTexto('1'.repeat(60))).toBeNull()
    expect(chaveNoTexto('')).toBeNull()
    expect(chaveNoTexto(null)).toBeNull()
  })

  it('modelo que não é nota (55/65) não passa, mesmo com DV bom', () => {
    // Constrói uma "chave" DV-válida com modelo 99.
    const base43 = `4126${'08'}11222333000181${'99'}001000000001112345678`.slice(0, 43)
    for (let dv = 0; dv <= 9; dv++) {
      const c = `${base43}${dv}`
      const p = parseChaveNfe(c)
      if (p?.dvValido) { expect(chaveNoTexto(c)).toBeNull(); return }
    }
  })
})

// ── PDF de verdade ───────────────────────────────────────────────────────────
// Monta um PDF mínimo válido (xref calculado) com a chave impressa em grupos
// de 4 — como num DANFE — e passa pelo MESMO caminho do anexo:
// extrairChaveDaNota(File) → pdf.js → chaveNoTexto.
import { extrairChaveDaNota } from '../chaveDaNota'
import { beforeAll } from 'vitest'

beforeAll(async () => {
  // No browser o worker chega pelo `?url` do Vite; no Node do vitest esse
  // caminho não é importável — aponta direto para o arquivo do pacote.
  const pdfjs = await import('pdfjs-dist')
  // Sem `node:module`/`node:url` (o tsconfig do app não carrega os tipos do
  // Node). O caminho fica numa variável de propósito: com literal, o Vite
  // reescreve `new URL(..., import.meta.url)` para uma URL http do dev server.
  const workerRel = '../../../node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs'
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(workerRel, import.meta.url).href
})

function pdfComTexto(linhas: string[]): Uint8Array {
  const enc = new TextEncoder()
  const conteudo = [
    'BT', '/F1 10 Tf', '1 0 0 1 40 700 Tm', '12 TL',
    ...linhas.map((l) => `(${l.replace(/[\\()]/g, (c) => `\\${c}`)}) Tj T*`),
    'ET',
  ].join('\n')
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${enc.encode(conteudo).length} >>\nstream\n${conteudo}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  let corpo = '%PDF-1.4\n'
  const offsets: number[] = []
  objs.forEach((o, i) => {
    offsets.push(enc.encode(corpo).length)
    corpo += `${i + 1} 0 obj\n${o}\nendobj\n`
  })
  const xrefPos = enc.encode(corpo).length
  corpo += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`
  for (const off of offsets) corpo += `${String(off).padStart(10, '0')} 00000 n \n`
  corpo += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`
  return enc.encode(corpo)
}

describe('extrairChaveDaNota — PDF real com a chave impressa', () => {
  const chave = chaveValidaSintetica()

  it('lê a chave (em grupos de 4) do texto do PDF', async () => {
    const bytes = pdfComTexto([
      'DANFE - Documento Auxiliar da Nota Fiscal Eletronica',
      'CHAVE DE ACESSO',
      formatarChaveNfe(chave),
      'Consulta de autenticidade no portal nacional da NF-e',
    ])
    const file = new File([bytes.slice().buffer as ArrayBuffer], 'danfe.pdf', { type: 'application/pdf' })
    await expect(extrairChaveDaNota(file)).resolves.toBe(chave)
  }, 30000)

  it('PDF sem chave → null (sem erro)', async () => {
    const bytes = pdfComTexto(['Recibo qualquer', 'Total R$ 12,50', 'Obrigado!'])
    const file = new File([bytes.slice().buffer as ArrayBuffer], 'recibo.pdf', { type: 'application/pdf' })
    await expect(extrairChaveDaNota(file)).resolves.toBeNull()
  }, 30000)
})
