<template>
  <!-- Texto da ajuda sobre nota fiscal: usado na página /ajuda/nota-fiscal e
       na janela aberta pelo "O que é isso?" do cadastro fiscal, que não tira a
       pessoa do formulário que ela está preenchendo. -->
  <div class="ajuda-texto">
    <p>Quem vende emite a nota no sistema que já usa e a anexa ao pedido. Quem compra recebe um aviso quando ela estiver disponível.</p>

    <section v-if="paraVendedor">
      <h2>Como emitir minha nota?</h2>
      <p>Você pode emitir a nota da venda pelo aplicativo gratuito <strong>Nota Fiscal Fácil (NFF)</strong>. Entre com sua conta gov.br e, se a emissão estiver disponível para o seu perfil, preencha os dados da venda, confira e envie a nota.</p>
      <p>Se a opção <strong>Operadores</strong> aparecer no aplicativo, você pode cadastrar o nome e o CPF de uma pessoa de confiança para emitir notas em seu nome. Ela usa a própria conta gov.br.</p>
    </section>

    <section v-else>
      <h2>Como peço minha nota?</h2>
      <ol>
        <li>Depois da confirmação do pagamento, abra o pedido em <strong>Compras</strong>.</li>
        <li>Se aparecer <strong>Quero nota fiscal</strong>, toque no botão antes da entrega. Se a nota já estiver <strong>pendente</strong>, basta aguardar.</li>
        <li>Volte ao pedido para copiar a chave ou, se houver um arquivo, toque em <strong>baixar nota</strong>.</li>
      </ol>
    </section>

    <section>
      <h2>Como anexo a nota da venda?</h2>
      <p>Para vender, cadastre seu MEI, sua Inscrição Estadual de produtor rural ou seu CNPJ. Nas vendas em nome do grupo, o grupo emite a nota.</p>
      <ol>
        <li>Em <strong>Vendas</strong>, abra o pedido pago e marque <strong>Nota fiscal</strong>.</li>
        <li>Toque em <strong>Anexar PDF/foto</strong>. A Feirinha tentará ler a chave de acesso da nota.</li>
        <li>Você também pode copiar os <strong>44 dígitos</strong> do campo “Chave de acesso” da nota, colar no pedido e tocar em <strong>Anexar chave</strong>.</li>
      </ol>
    </section>

    <section>
      <h2>O que muda na entrega?</h2>
      <ul>
        <li><strong>Entrega local ou retirada.</strong> Você pode confirmar a entrega mesmo com a nota pendente. Lembre-se de anexar a nota ao pedido.</li>
        <li><strong>Correios ou transportadora.</strong> O Melhor Envio precisa da chave para gerar a etiqueta. Se só o arquivo aparecer no pedido, anexe a chave também.</li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
defineProps<{ paraVendedor?: boolean }>()
</script>

<style scoped>
.ajuda-texto { line-height: 1.55; text-align: left; }
section { margin-top: 18px; padding: 16px; border: 1px solid var(--janela-borda); border-radius: 12px; background: var(--janela-fundo); }
h2 { font-size: 1.05rem; margin-bottom: 10px; }
p + p { margin-top: 10px; }
ol, ul { margin-top: 10px; padding-left: 1.4em; }
ol { list-style: decimal; }
ul { list-style: disc; }
li + li { margin-top: 8px; }
li::marker { color: var(--janela-destaque); font-weight: bold; }
</style>
