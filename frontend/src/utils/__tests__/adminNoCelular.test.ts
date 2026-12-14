import { describe, it, expect, beforeEach } from 'vitest'
import { rotularTabelas } from '../adminNoCelular'

/** Tabela no formato que o n-data-table produz (cabeçalho e corpo podem vir em <table> separadas). */
function montar(html: string): HTMLElement {
  document.body.innerHTML = html
  return document.body
}

describe('rotularTabelas — o título da coluna vai para cada célula', () => {
  beforeEach(() => { document.body.innerHTML = '' })

  it('copia o título para data-rotulo, casando pela chave da coluna', () => {
    const raiz = montar(`
      <div class="n-data-table">
        <table><thead><tr>
          <th data-col-key="data">Data</th>
          <th data-col-key="ip">  Endereço
             IP </th>
        </tr></thead></table>
        <table><tbody>
          <tr><td data-col-key="data">13/12</td><td data-col-key="ip">10.0.0.1</td></tr>
          <tr><td data-col-key="data">12/12</td><td data-col-key="ip">10.0.0.2</td></tr>
        </tbody></table>
      </div>`)
    expect(rotularTabelas(raiz)).toBe(4)
    const celulas = [...raiz.querySelectorAll('td')].map((td) => td.getAttribute('data-rotulo'))
    expect(celulas).toEqual(['Data', 'Endereço IP', 'Data', 'Endereço IP'])
  })

  it('coluna com campo de filtro no cabeçalho: usa só o nome, não o campo', () => {
    const raiz = montar(`
      <div class="n-data-table"><table>
        <thead><tr><th data-col-key="u"><div class="col-header"><span class="col-label">Usuário</span><input placeholder="🔍" value="ana"></div></th></tr></thead>
        <tbody><tr><td data-col-key="u">Ana</td></tr></tbody>
      </table></div>`)
    rotularTabelas(raiz)
    expect(raiz.querySelector('td')!.getAttribute('data-rotulo')).toBe('Usuário')
  })

  it('coluna sem título (seleção, expandir) fica sem rótulo', () => {
    const raiz = montar(`
      <div class="n-data-table"><table>
        <thead><tr><th data-col-key="x"></th><th data-col-key="n">Nome</th></tr></thead>
        <tbody><tr><td data-col-key="x" data-rotulo="velho">▸</td><td data-col-key="n">Ana</td></tr></tbody>
      </table></div>`)
    rotularTabelas(raiz)
    const [x, n] = [...raiz.querySelectorAll('td')]
    expect(x!.hasAttribute('data-rotulo')).toBe(false)
    expect(n!.getAttribute('data-rotulo')).toBe('Nome')
  })

  it('rodar de novo não mexe no que já está certo; linha nova é rotulada', () => {
    const raiz = montar(`
      <div class="n-data-table"><table>
        <thead><tr><th data-col-key="n">Nome</th></tr></thead>
        <tbody><tr><td data-col-key="n">Ana</td></tr></tbody>
      </table></div>`)
    expect(rotularTabelas(raiz)).toBe(1)
    expect(rotularTabelas(raiz)).toBe(0)
    const linha = document.createElement('tr')
    const celula = document.createElement('td')
    celula.setAttribute('data-col-key', 'n')
    celula.textContent = 'Bia'
    linha.appendChild(celula)
    raiz.querySelector('tbody')!.appendChild(linha)
    expect(rotularTabelas(raiz)).toBe(1)
  })

  it('cada tabela usa o próprio cabeçalho; tabela que não é n-data-table fica intocada', () => {
    const raiz = montar(`
      <div class="n-data-table"><table><thead><tr><th data-col-key="a">Um</th></tr></thead><tbody><tr><td data-col-key="a">1</td></tr></tbody></table></div>
      <div class="n-data-table"><table><thead><tr><th data-col-key="a">Dois</th></tr></thead><tbody><tr><td data-col-key="a">2</td></tr></tbody></table></div>
      <table class="outra"><thead><tr><th data-col-key="a">Três</th></tr></thead><tbody><tr><td data-col-key="a">3</td></tr></tbody></table>`)
    rotularTabelas(raiz)
    expect([...raiz.querySelectorAll('td')].map((td) => td.getAttribute('data-rotulo'))).toEqual(['Um', 'Dois', null])
  })
})
