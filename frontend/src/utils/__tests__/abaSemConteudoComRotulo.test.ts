import { describe, it, expect } from 'vitest'

// No naive-ui 2.45 uma <n-tab-pane> SEM conteúdo e com o rótulo na propriedade
// (`<n-tab-pane name="x" tab="Entrar" />`) é desenhada com o rótulo vazio: a
// biblioteca cria um slot vazio que vence a propriedade `tab`. Foi assim que a
// aba "Entrar" e as abas da Moderação sumiram em 2026-12-22. Nessas abas o
// rótulo vai no slot: <n-tab-pane name="x"><template #tab>Entrar</template></n-tab-pane>
const fontes = import.meta.glob('../../**/*.vue', { query: '?raw', import: 'default', eager: true }) as Record<string, string>

describe('n-tab-pane sem conteúdo', () => {
  it('não leva o rótulo na propriedade tab', () => {
    const achados: string[] = []
    for (const [arquivo, texto] of Object.entries(fontes)) {
      const vazias = texto.match(/<n-tab-pane\b[^>]*?(\/>|>\s*<\/n-tab-pane>)/gs) ?? []
      for (const aba of vazias) {
        if (/\s:?(tab|label)=/.test(aba)) achados.push(`${arquivo}: ${aba.replace(/\s+/g, ' ')}`)
      }
    }
    expect(Object.keys(fontes).length).toBeGreaterThan(50)
    expect(achados).toEqual([])
  })
})
