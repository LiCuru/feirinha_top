<template>
  <div class="aviso-venda-teste">
    <h3 v-if="comTitulo">{{ TITULO_VENDA_EM_TESTE }}</h3>
    <AvisoConfiguracao v-if="compacto" class="resumo-teste">
      Por enquanto, só convidados podem vender. A mensalidade começa depois do teste.
    </AvisoConfiguracao>
    <div v-else class="aviso-texto">
      <p>
        Estamos em fase de teste.&nbsp;<svg
          class="robo-pixel" viewBox="0 0 14 12" width="28" height="24"
          shape-rendering="crispEdges" role="img" aria-label="Robozinho pixelado"
        >
          <path fill="#ff907e" d="M6 0h2v2H6z" />
          <path fill="#54aa99" d="M6 2h2v2H6zM0 6h2v4H0zM12 6h2v4h-2zM3 11h8v1H3z" />
          <path fill="#95efc3" d="M3 3h8v1h1v7H2V4h1z" />
          <path fill="#15313b" d="M3 5h8v5H3z" />
          <path fill="#fff5bd" d="M4 6h1v2H4zM9 6h1v2H9zM6 8h2v1H6z" />
        </svg>
        Isso significa que a venda está <strong>restrita a pessoas e grupos
        convidados</strong> e que, durante o teste, ainda não há cobrança pelo uso da {{ NOME_DA_FEIRINHA }}.
        Mas haverá futuramente.
      </p>
      <template v-if="whatsapp">
        <p>
          Mesmo em fase de teste, caso você tenha interesse em vender na {{ NOME_DA_FEIRINHA }},
          me mande uma mensagem e vamos conversar! 😊
        </p>
        <p>Meu nome é <strong>Lígia</strong>. Seja bem-vind@! 🌻</p>
      </template>
    </div>
    <a
      v-if="whatsapp"
      class="contato-whatsapp"
      :href="linkWhatsapp(whatsapp)"
      target="_blank"
      rel="noopener noreferrer"
      data-test="whatsapp-venda-teste"
    >
      <LogoWhatsapp aria-hidden="true" />
      <span>Falar com a Lígia no WhatsApp<small>{{ formatarTelefone(whatsapp) }}</small></span>
    </a>
  </div>
</template>

<script lang="ts">
export const TITULO_VENDA_EM_TESTE = 'Gratidão pelo interesse!'
</script>

<script setup lang="ts">
import AvisoConfiguracao from './AvisoConfiguracao.vue'
import { LogoWhatsapp } from '@vicons/ionicons5'
import { formatarTelefone, linkWhatsapp } from '../utils/contatoFormat'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'

defineProps<{ comTitulo?: boolean; compacto?: boolean }>()

// Cada instalação tem sua própria moderação.
const whatsapp = NOME_DA_FEIRINHA === 'Feirinha Top' ? '13991590770' : ''
</script>

<style scoped>
.aviso-venda-teste {
  font-size: .96rem;
  line-height: 1.55;
  text-align: left;
}
.resumo-teste { margin-bottom: 10px; }
.aviso-texto {
  display: grid;
  gap: 14px;
  padding-block: 30px;
}
.aviso-venda-teste h3 {
  color: var(--janela-destaque);
  font: 600 1rem var(--janela-fonte);
  margin: 12px 0 0;
}
.aviso-venda-teste p { margin: 0 !important; }
.robo-pixel { display: inline-block; vertical-align: -.3em; }
.contato-whatsapp {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  padding: 12px;
  border-radius: 8px;
  background: #83e7ae;
  color: #10261b;
  font-weight: 600;
  text-align: center;
  text-decoration: none;
}
.contato-whatsapp svg { flex: none; width: 24px; height: 24px; }
.contato-whatsapp small { display: block; font: 500 .85rem var(--janela-fonte); }
.contato-whatsapp:hover { background: #a6f3c6; }
.contato-whatsapp:focus-visible { outline: 2px solid var(--janela-destaque); outline-offset: 3px; }
</style>
