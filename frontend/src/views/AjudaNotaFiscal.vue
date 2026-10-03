<template>
  <!--
    Página de ajuda estática: a seção "em português simples" de
    docs/NOTA_FISCAL.md, para o link "o que é isso?" do cadastro fiscal e do
    bloco da nota no pedido. Sem chamadas à API.
  -->
  <div class="ajuda">
    <div class="container">
      <n-button quaternary size="small" @click="voltar">← Voltar</n-button>
      <h1 class="titulo">Nota fiscal na feirinha — o que o site faz e o que você faz</h1>
      <p class="sub">Versão em português simples. O site <strong>não cobra, não calcula, não recolhe</strong> imposto de ninguém e <strong>não emite nota de produto</strong> de ninguém. Ele é um caderno: anota quem vendeu o quê, por quanto, para quem — e, para quem é obrigado a emitir nota, cobra a <em>nota</em>, não o imposto.</p>

      <h2>Qual destes você tem?</h2>
      <p>No cadastro de quem vende perguntamos qual documento você tem — não "você emite nota?" (essa é pergunta de advogado). O site deriva o seu perfil fiscal a partir do documento:</p>
      <ul>
        <li><strong>Nenhum (só CPF)</strong> → agricultor/artesão informal. Não há nota a emitir nem imposto novo sobre a venda. Fim. Não usa Correios (mercadoria sem nota pode ser apreendida na estrada).</li>
        <li><strong>MEI</strong> → dispensado de emitir para pessoa física; emite se o comprador pedir ou se o comprador for empresa. Nos Correios, sempre.</li>
        <li><strong>Inscrição Estadual de produtor rural</strong> (no Paraná, CAD/PRO) → emite nota de produtor (NFP-e); pode haver dispensa na venda direta ao consumidor — estamos confirmando com o contador.</li>
        <li><strong>CNPJ</strong> (cooperativa, empresa, agroindústria) → emite sempre.</li>
      </ul>
      <p>"Perecível" não entra na conta — a lei olha quem vende, para quem e se a mercadoria cruza fronteira, não se o produto estraga.</p>

      <h2>Quando o site pede a nota</h2>
      <p>A nota não entra no checkout (o comprador paga antes de você saber da venda). Entra <strong>depois</strong>, no clique que corresponde ao momento legal da nota:</p>
      <ul>
        <li>entrega / retirada → você não consegue marcar <strong>"entregue"</strong> sem anexar a nota;</li>
        <li>Correios → não consegue marcar <strong>"postado"</strong> (a nota viaja no pacote).</li>
      </ul>
      <p>Nunca trava a entrega física nem o pagamento; trava o clique administrativo que vem depois.</p>

      <h2>O que você anexa — e o que o site nunca pede</h2>
      <p>Você emite a nota <strong>no seu sistema</strong> (SEFAZ, app do MEI, sistema da cooperativa), como já faz. Toda nota eletrônica sai com uma <strong>chave de acesso de 44 dígitos</strong>, impressa no DANFE/cupom e no PDF — é o "número" da nota em versão longa. É um identificador público, não um segredo. No pedido você cola essa chave e/ou anexa o PDF/foto.</p>
      <p>O site só confere o óbvio na chave: 44 dígitos, estado = seu estado, documento do emitente = documento cadastrado, modelo (55 NF-e / 65 NFC-e; venda para empresa exige 55).</p>
      <p><strong>O site nunca pede certificado digital, senha da SEFAZ ou qualquer código de emissão.</strong></p>

      <h2>Direito do comprador</h2>
      <p>Quem compra de MEI pode pedir nota fiscal pelo botão "Quero nota fiscal" no pedido. A partir daí o pedido mostra que a nota é exigida, para quem vende e para quem compra. O site avisa e registra o aviso, mas não trava a entrega: emitir e anexar é responsabilidade do vendedor.</p>

      <h2>Compra em nome de um grupo (CNPJ)</h2>
      <p>Um grupo com CNPJ cadastrado pode comprar em nome próprio. Nesse caso a nota é sempre exigida (NF-e modelo 55) e não há direito de arrependimento de 7 dias (CDC art. 49) — ele é só do consumidor pessoa física.</p>

      <h2>Nos Termos</h2>
      <p>"Cada vendedor é responsável pelos próprios tributos e pela emissão da nota fiscal. A plataforma não emite nota de produto, não recolhe e não calcula imposto de vendas." É verdade — e ser verdade é o que protege todo mundo.</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'
const router = useRouter()
function voltar() { if (window.history.length > 1) router.back(); else void router.push({ name: 'perfil' }) }
</script>

<style scoped>
.ajuda { padding: 12px 0 40px; }
.container { max-width: 720px; margin: 0 auto; padding: 0 16px; line-height: 1.5; }
.titulo { font-size: 1.3rem; margin: 12px 0 6px; }
.sub { color: #555; }
h2 { font-size: 1.05rem; margin: 18px 0 6px; }
ul { padding-left: 20px; }
li { margin-bottom: 6px; }
</style>
