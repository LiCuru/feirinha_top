/**
 * Markdown → HTML para os guias embutidos no app (texto nosso, não do
 * usuário). Cobre só o que os guias usam: títulos, parágrafos, listas,
 * tabelas, negrito, código inline, citação e linha. Sem dependência: o
 * container do frontend não ganha pacote novo por causa de um guia.
 * Todo texto é escapado antes de virar HTML.
 */
function escapar(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function inline(s: string): string {
  return escapar(s)
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/g, '<em>$1</em>')
}

export function markdownParaHtml(md: string): string {
  const linhas = md.replace(/\r\n/g, '\n').split('\n')
  const out: string[] = []
  let i = 0
  const ehTabela = (l: string) => /^\s*\|.*\|\s*$/.test(l)
  const ehSeparador = (l: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(l)

  while (i < linhas.length) {
    const l = linhas[i]
    if (!l.trim()) { i++; continue }

    const h = /^(#{1,4})\s+(.*)$/.exec(l)
    if (h) { out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`); i++; continue }

    if (/^\s*---+\s*$/.test(l)) { out.push('<hr>'); i++; continue }

    if (/^\s*>\s?/.test(l)) {
      const buf: string[] = []
      while (i < linhas.length && /^\s*>\s?/.test(linhas[i])) buf.push(linhas[i].replace(/^\s*>\s?/, '')), i++
      out.push(`<blockquote><p>${inline(buf.join(' '))}</p></blockquote>`)
      continue
    }

    if (ehTabela(l) && i + 1 < linhas.length && ehSeparador(linhas[i + 1])) {
      const celulas = (x: string) => x.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(c => c.trim())
      const cab = celulas(l)
      i += 2
      const corpo: string[][] = []
      while (i < linhas.length && ehTabela(linhas[i])) corpo.push(celulas(linhas[i])), i++
      out.push('<table><thead><tr>' + cab.map(c => `<th>${inline(c)}</th>`).join('') + '</tr></thead><tbody>'
        + corpo.map(r => '<tr>' + r.map(c => `<td>${inline(c)}</td>`).join('') + '</tr>').join('') + '</tbody></table>')
      continue
    }

    const li = /^\s*([-*]|\d+\.)\s+/.exec(l)
    if (li) {
      const ordenada = /\d+\./.test(li[1])
      const itens: string[] = []
      while (i < linhas.length) {
        const m = /^\s*([-*]|\d+\.)\s+(.*)$/.exec(linhas[i])
        if (!m) break
        let texto = m[2]
        i++
        // continuação indentada do mesmo item
        while (i < linhas.length && /^\s{2,}\S/.test(linhas[i]) && !/^\s*([-*]|\d+\.)\s+/.test(linhas[i])) texto += ' ' + linhas[i].trim(), i++
        itens.push(`<li>${inline(texto)}</li>`)
      }
      out.push(ordenada ? `<ol>${itens.join('')}</ol>` : `<ul>${itens.join('')}</ul>`)
      continue
    }

    const par: string[] = [l]
    i++
    while (i < linhas.length && linhas[i].trim() && !/^(#{1,4})\s/.test(linhas[i]) && !/^\s*([-*]|\d+\.)\s+/.test(linhas[i]) && !ehTabela(linhas[i]) && !/^\s*>/.test(linhas[i])) par.push(linhas[i]), i++
    out.push(`<p>${inline(par.join(' '))}</p>`)
  }
  return out.join('\n')
}
