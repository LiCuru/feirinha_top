<!--
  Modais de quem vende: etapas do pedido, baixa do pagamento, recusa de
  comprovante, devolução recebida, reembolso, cancelar, denúncia, resumo
  do ano, histórico e os pedidos de autorização de venda.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <n-modal :mask-closable="false" v-model:show="showDenunciaCompradorModal" preset="card" title="Denunciar comprador" style="width: 92vw; max-width: 460px;">
    <p class="modal-sub" style="margin-bottom: 8px;">
      O arrependimento em 7 dias é um <strong>direito do consumidor</strong> —
      o reembolso não pode ser negado. Se você acredita que este comprador
      está abusando (produto consumido/danificado, padrão de golpe), aceite
      a devolução e registre a denúncia: a <strong>moderação</strong> analisa a
      conta dele.
    </p>
    <n-select
      v-model:value="denunciaCompradorMotivo"
      :options="[
        { label: 'Golpe / má-fé', value: 'golpe' },
        { label: 'Comportamento ofensivo', value: 'ofensivo' },
        { label: 'Assédio', value: 'assedio' },
        { label: 'Outro', value: 'outro' },
      ]"
      placeholder="Motivo"
      style="margin-bottom: 8px;"
    />
    <n-input
      v-model:value="denunciaCompradorDetalhe"
      type="textarea"
      :rows="3"
      :maxlength="2000"
      placeholder="Detalhe o que aconteceu (vai para a moderação)"
    />
    <n-space justify="end" style="margin-top: 12px;">
      <n-button @click="showDenunciaCompradorModal = false">Voltar</n-button>
      <n-button type="error" :disabled="!denunciaCompradorMotivo" :loading="devolucaoBusy !== null" @click="confirmarDenunciaComprador">
        Enviar denúncia
      </n-button>
    </n-space>
  </n-modal>


  <!-- ══════════════ ONBOARDING DE VENDEDOR (Tier 0) ══════════════ -->
  <VendedorOnboarding v-model:show="showVendedorOnboarding" />

  <!-- O mesmo formulário, para o GRUPO sem a venda aprovada (2026-12-13). -->
  <GrupoVendedorOnboarding v-model:show="showGrupoVendedorOnboarding" :grupo-id="grupoContexto?.id ?? null" :grupo-nome="grupoContexto?.nome ?? null" />


  <!-- Porta do carrinho: sem endereço cadastrado (fora da lente do
       grupo) este modal abre POR CIMA do carrinho, com o aviso e os
       campos para cadastrar; o carrinho fica visível atrás. Fica DEPOIS
       do carrinho no template para ativar o foco por último quando os
       dois abrem no mesmo tick. Ver `carrinhoSemEndereco`. -->
  <!-- RESUMO DO ANO PARA A DECLARAÇÃO (2026-11-22) -->
  <n-modal v-model:show="showResumoAno" preset="card" title="Resumo do ano para a declaração" style="width: 96vw; max-width: 620px;">
    <div class="resumo-ano" data-test="resumo-ano">
      <p class="modal-sub">
        O que entrou em cada mês e no ano, pela data em que o pagamento foi confirmado.
        {{ resumoAno?.de_grupo ? 'São as vendas do grupo.' : 'São as suas vendas pessoais.' }}
        Pedido pago e depois reembolsado aparece em "devolvido" e sai do líquido.
      </p>
      <n-select v-model:value="resumoAnoSel" :options="resumoAnoOpcoes" size="small" style="max-width: 140px;" data-test="resumo-ano-select" @update:value="carregarResumoAno" />
      <n-spin v-if="resumoAnoCarregando" size="small" />
      <div v-else-if="resumoAno" class="resumo-ano-rolagem">
        <table class="resumo-ano-tabela">
          <thead>
            <tr><th>Mês</th><th>Vendas</th><th>Produtos</th><th>Frete</th><th>Recebido</th><th>Devolvido</th><th>Líquido</th></tr>
          </thead>
          <tbody>
            <tr v-for="m in resumoAno.meses" :key="m.mes" :class="{ 'resumo-ano-vazio': m.vendas === 0 }">
              <td>{{ MESES_NOME[m.mes - 1] }}</td><td>{{ m.vendas }}</td><td>{{ formatBRL(m.produtos) }}</td><td>{{ formatBRL(m.frete) }}</td>
              <td>{{ formatBRL(m.recebido) }}</td><td>{{ formatBRL(m.devolvido) }}</td><td>{{ formatBRL(m.liquido) }}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr data-test="resumo-ano-total">
              <td>Total de {{ resumoAno.ano }}</td><td>{{ resumoAno.total.vendas }}</td><td>{{ formatBRL(resumoAno.total.produtos) }}</td><td>{{ formatBRL(resumoAno.total.frete) }}</td>
              <td>{{ formatBRL(resumoAno.total.recebido) }}</td><td>{{ formatBRL(resumoAno.total.devolvido) }}</td><td>{{ formatBRL(resumoAno.total.liquido) }}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <n-button size="small" tertiary :loading="resumoAnoBaixando" :disabled="!resumoAno" data-test="resumo-ano-csv" @click="baixarResumoAno">
        Baixar este resumo (CSV)
      </n-button>
      <p class="modal-sub">
        A planilha "Exportar CSV" traz venda por venda, com o CPF de quem comprou. Confirme com quem faz sua contabilidade quais colunas entram na sua declaração.
      </p>
    </div>
  </n-modal>


  <!--
    Confirmar cancelamento de uma venda ainda não paga (Vendas feitas →
    "Cancelar pedido"). Mesma forma do confirm do comprador; o comprador
    recebe o motivo na notificação (D37).
  -->
  <n-modal :mask-closable="false"
    v-model:show="vendaCancelOpen"
    preset="card"
    :title="tituloComGrupo('Cancelar pedido?')"
    style="width: min(92vw, 420px);"
    size="small"
    :bordered="false"
  >
    <div class="confirm-form">
      <span class="confirm-hint">
        O pedido de <strong>{{ vendaToCancel ? (vendaToCancel.comprador_grupo ? (vendaToCancel.comprador_grupo.razao_social ?? vendaToCancel.comprador_grupo.nome) : nomeUser(vendaToCancel.comprador)) : '' }}</strong>
        no valor de <strong>{{ formatBRL(vendaToCancel?.total ?? null) }}</strong>
        será cancelado e os itens voltam para o seu estoque.
        O comprador é avisado com o motivo. Esta ação não pode ser desfeita.
      </span>
      <n-radio-group v-model:value="vendaCancelMotivo">
        <n-space vertical size="small">
          <n-radio value="sem_estoque">Sem estoque</n-radio>
          <n-radio value="outro">Outro motivo</n-radio>
        </n-space>
      </n-radio-group>
      <n-input
        v-if="vendaCancelMotivo === 'outro'"
        v-model:value="vendaCancelNota"
        type="textarea"
        :autosize="{ minRows: 2, maxRows: 4 }"
        maxlength="500"
        placeholder="Conte ao comprador o motivo"
      />
      <div class="confirm-acoes">
        <n-button size="small" secondary :disabled="cancelandoVenda" @click="vendaToCancel = null">
          Voltar
        </n-button>
        <n-button size="small" type="error" :loading="cancelandoVenda" :disabled="vendaCancelMotivo === 'outro' && !vendaCancelNota.trim()" @click="confirmarCancelamentoVenda">
          Cancelar pedido
        </n-button>
      </div>
    </div>
  </n-modal>


  <!--
    Seller workflow confirmation — guards every status change in "Vendas
    feitas" (separar / conferir / entregar) and the undo, so a mis-tap on
    the tick row can't silently advance or revert an order. `workflowPrompt`
    carries the kind + labels; either button or the mask clears it.
  -->
  <!-- "Entregue" é registrado em Entregas pendentes, não aqui. -->
  <n-modal :mask-closable="false"
    v-model:show="showIrEntregasModal"
    preset="card"
    title="🚚 Registrar a entrega"
    style="width: 92vw; max-width: 420px;"
  >
    <p style="margin: 0 0 8px; line-height: 1.45;">
      A entrega é registrada na aba <strong>Entregas pendentes</strong>, não por aqui.
      É lá que ficam o código de rastreio, o comprovante dos Correios, o valor pago no balcão e quem entregou
      <template v-if="irEntregasCompra?.frete?.metodo === 'retirada'"> — ou a confirmação de que o comprador retirou</template>.
    </p>
    <p class="pedido-sub" style="margin: 0 0 12px;">
      Este pedido já está conferido e aparece na fila de entregas.
    </p>
    <div style="display: flex; gap: 8px; justify-content: flex-end;">
      <n-button size="small" tertiary @click="showIrEntregasModal = false">Agora não</n-button>
      <n-button size="small" type="primary" @click="irParaEntregasPendentes">Ir para Entregas pendentes</n-button>
    </div>
  </n-modal>


  <n-modal :mask-closable="false"
    :show="workflowShow"
    preset="dialog"
    class="workflow-dialog"
    :type="workflowPrompt?.kind === 'undo' ? 'warning' : 'info'"
    :title="tituloComGrupo(workflowPrompt?.kind === 'undo' ? 'Desfazer etapa?' : 'Confirmar etapa?')"
    :positive-text="workflowPrompt?.kind === 'undo' ? 'Sim, desfazer' : 'Sim, confirmar'"
    negative-text="Cancelar"
    :positive-button-props="{
      type: workflowPrompt?.kind === 'undo' ? 'warning' : 'primary',
      disabled: (workflowPrecisaCustoCorreios && (!rastreioWorkflowOk || custoCorreiosWorkflow == null || !workflowPrompt?.compra.frete?.comprovante_postagem || (!!workflowPrompt?.compra.grupo_vendedor && !custoPagoPorWorkflow))) || conferirFotoUploading || freteComprovanteUploading,
    }"
    @positive-click="confirmarWorkflow"
    @negative-click="cancelarWorkflow"
    @close="cancelarWorkflow"
  >
    <!-- Sem `@mask-click` (2026-12-22): o Naive chama esse evento em QUALQUER
         toque fora desta janela, inclusive nos botões de uma janela aberta por
         cima. Tocar em "É esta, usar" na prévia da foto da conferência fechava
         esta janela por baixo e a foto se perdia: não dava para marcar
         "Conferido" com foto. Fechar é só pelo Cancelar, pelo X ou pelo Voltar. -->
    <template v-if="workflowPrompt">
      <p style="margin: 0 0 8px;">
        {{ workflowPrompt.kind === 'undo'
          ? `Voltar este pedido de “${workflowPrompt.fromLabel}” para “${workflowPrompt.toLabel}”?`
          : `Marcar este pedido como “${workflowPrompt.label}”? O comprador será notificado.` }}
      </p>
      <p v-if="workflowPrompt.kind === 'undo'" class="pedido-sub" style="margin: 0 0 8px;">
        {{ workflowPrompt.compra.status === 'pago'
          ? 'O pedido volta a aguardar pagamento e as unidades voltam a ficar reservadas. O comprador será avisado.'
          : 'O comprador será avisado de que a etapa foi desfeita.' }}
      </p>
      <!-- Correios: a baixa é a POSTAGEM — o código de rastreio (a
           resposta ao comprador) e o que foi pago no balcão (card de
           Frete do Gastos, fora dos totais de produção/produto). Os dois
           obrigatórios, mais o recibo abaixo. -->
      <n-input
        v-if="workflowPrecisaCustoCorreios"
        v-model:value="rastreioWorkflow"
        placeholder="Código de rastreio (ex.: AA123456789BR) — obrigatório"
        :maxlength="30"
        style="margin-bottom: 8px;"
      />
      <InputDecimalMascara
        v-if="workflowPrecisaCustoCorreios"
        v-model:value="custoCorreiosWorkflow"
        :min="0"
        placeholder="Quanto você pagou nos Correios?"
      >
        <template #prefix>R$</template>
      </InputDecimalMascara>
      <!-- Mesmo recibo da postagem do confirm da fila de entregas — sobe
           na escolha e fica no pedido; visível no Histórico de entregas.
           OBRIGATÓRIO no Correios (o servidor recusa a baixa sem ele). -->
      <div v-if="workflowPrecisaCustoCorreios" style="margin-top: 8px;">
        <FreteComprovanteBotao
          :compra-id="workflowPrompt.compra.id"
          :ja-anexado="!!workflowPrompt.compra.frete?.comprovante_postagem"
          rotulo="Anexar comprovante dos Correios (obrigatório)"
          @anexado="(cp: FreteComprovante) => { if (workflowPrompt?.compra.frete) { workflowPrompt.compra.frete.comprovante_postagem = true; workflowPrompt.compra.frete.comprovante = cp } }"
          @update:uploading="(v: boolean) => freteComprovanteUploading = v"
        />
        <!-- Venda de GRUPO: quem pagou a postagem (reembolso pelo grupo
             quando foi do bolso do membro). -->
        <div v-if="workflowPrompt.compra.grupo_vendedor" class="postagem-pago-por">
          <span class="confirm-hint">Quem pagou a postagem?</span>
          <n-radio-group v-model:value="custoPagoPorWorkflow" size="small">
            <n-radio value="membro">Do meu bolso</n-radio>
            <n-radio value="grupo">Dinheiro do grupo</n-radio>
          </n-radio-group>
        </div>
        <p v-if="!rastreioWorkflowOk || custoCorreiosWorkflow == null || !workflowPrompt.compra.frete?.comprovante_postagem || (workflowPrompt.compra.grupo_vendedor && !custoPagoPorWorkflow)" style="margin: 6px 0 0; font-size: 12px; opacity: .8;">
          A postagem só é registrada com o código de rastreio, o valor pago{{ workflowPrompt.compra.grupo_vendedor ? ', quem pagou' : '' }} e o comprovante dos Correios.
        </p>
      </div>
      <!--
        Conferido: foto opcional do pedido como ele sai para entrega.
        `capture="environment"` abre a câmera traseira direto no celular.
        A foto fica no histórico do pedido, visível para os dois lados —
        registro do estado real da mercadoria contra disputas com fotos
        adulteradas por IA.
      -->
      <template v-if="workflowPrompt.kind === 'forward' && workflowPrompt.action === 'conferir'">
        <input
          id="conferir-foto-input"
          type="file"
          accept="image/*"
          capture="environment"
          style="display: none"
          @change="onPickConferirFoto"
        />
        <div class="conferir-foto-bloco">
          <p class="conferir-foto-dica">
            📷 Tire uma foto do pedido como ele vai sair para entrega (opcional).
            Ela fica no histórico e protege você caso o cliente aja de má fé.
          </p>
          <div v-if="conferirFotoPreview" class="conferir-foto-preview">
            <img :src="conferirFotoPreview" alt="Foto da conferência" data-lightbox title="Toque para ver em tela cheia" />
            <n-button size="tiny" tertiary type="error" @click="removerConferirFoto">Remover</n-button>
          </div>
          <!-- Mesmo esquema do "Pagar com PIX" (fundo preto, borda e
               letras azuis, largura do texto), centrado e com 20px de
               respiro por cima (.pedido-acao-centro). -->
          <div v-else class="pedido-acao-centro">
            <n-button
              type="info"
              ghost
              size="small"
              class="cta-pix"
              tag="label"
              for="conferir-foto-input"
              :loading="conferirFotoUploading"
              :disabled="conferirFotoUploading"
            >
              📷 Tirar foto do pedido
            </n-button>
          </div>
        </div>
      </template>
    </template>
  </n-modal>


  <!-- Devolução recebida: foto obrigatória do produto como voltou, se ele
       pode ser vendido de novo e uma observação opcional. -->
  <n-modal :mask-closable="false"
    v-model:show="showDevolucaoRecebida"
    preset="card"
    :title="tituloComGrupo('Recebeu o produto de volta?')"
    style="width: 92vw; max-width: 440px;"
  >
    <template v-if="devolucaoRecebidaCompra">
      <div data-test="devolucao-recebida-form">
        <p class="modal-sub">
          {{ tituloPedido(devolucaoRecebidaCompra) }} · {{ nomeUser(devolucaoRecebidaCompra.comprador) }}
        </p>
        <p class="modal-sub">
          Fica registrado na história do pedido quem recebeu, quando e em que
          estado o produto voltou. Quem comprou é avisado. O reembolso não
          depende deste registro.
        </p>
        <input
          id="devolucao-foto-input"
          type="file"
          accept="image/*"
          capture="environment"
          style="display: none"
          @change="onPickDevolucaoFoto"
        />
        <div class="conferir-foto-bloco">
          <div v-if="devolucaoFotoPreview" class="conferir-foto-preview">
            <img :src="devolucaoFotoPreview" alt="Foto do produto devolvido" data-lightbox title="Toque para ver em tela cheia" />
            <n-button size="tiny" tertiary type="error" @click="devolucaoFotoId = null; devolucaoFotoPreview = null">Remover</n-button>
          </div>
          <div v-else class="pedido-acao-centro">
            <n-button type="info" ghost size="small" class="cta-pix" tag="label" for="devolucao-foto-input" :loading="devolucaoFotoUploading" :disabled="devolucaoFotoUploading">
              📷 Tirar foto do produto devolvido
            </n-button>
          </div>
        </div>
        <n-radio-group v-model:value="devolucaoVoltaAVenda" class="radios-azuis" style="margin-top: 14px;">
          <n-space vertical :size="12">
            <n-radio :value="true">Está em condições de voltar à venda</n-radio>
            <n-radio :value="false">Não volta à venda (usado, avariado…)</n-radio>
          </n-space>
        </n-radio-group>
        <n-input
          v-model:value="devolucaoObservacao"
          type="textarea"
          :autosize="{ minRows: 2, maxRows: 4 }"
          maxlength="500"
          placeholder="Quer acrescentar algum detalhe? (opcional)"
          style="margin-top: 12px;"
        />
        <p class="modal-sub" style="margin-top: 10px;">
          O estoque não muda sozinho: se o produto volta à venda, reponha a
          quantidade no anúncio.
        </p>
        <div class="pedido-acoes" style="margin-top: 12px;">
          <n-button size="small" tertiary :disabled="devolucaoRecebidaBusy" @click="showDevolucaoRecebida = false">Voltar</n-button>
          <n-button
            size="small"
            type="primary"
            data-test="devolucao-recebida-confirmar"
            :loading="devolucaoRecebidaBusy"
            :disabled="!devolucaoFotoId || devolucaoVoltaAVenda === null || devolucaoFotoUploading"
            @click="confirmarDevolucaoRecebida"
          >
            Registrar
          </n-button>
        </div>
      </div>
    </template>
  </n-modal>


  <!--
    Reembolsar / Aceitar devolução — confirmação ANTES de fechar o pedido.
    Reembolsar é irreversível (estoque vira "devolvido", comprador avisado)
    e no modo manual o dinheiro volta por transferência feita por fora: o
    comprovante dela é obrigatório AQUI — o pedido só vira "reembolsado"
    com a prova anexada (o servidor recusa sem). Um toque acidental no
    botão não faz mais nada sozinho.
  -->
  <n-modal :mask-closable="false"
    v-model:show="showReembolso"
    preset="card"
    :title="tituloComGrupo(reembolsoAceite ? 'Aceitar devolução e reembolsar?' : 'Reembolsar este pedido?')"
    style="width: 92vw; max-width: 440px;"
  >
    <template v-if="reembolsoCompra">
      <p class="modal-sub">
        {{ tituloPedido(reembolsoCompra) }} · {{ nomeUser(reembolsoCompra.comprador) }} ·
        <strong>{{ formatBRL(reembolsoAceite ? (reembolsoCompra.devolucao?.valor_pendente ?? reembolsoCompra.pix?.valor ?? reembolsoCompra.total) : (reembolsoCompra.pix?.valor ?? reembolsoCompra.total)) }}</strong>
        <template v-if="reembolsoAceite && reembolsoCompra.devolucao?.parcial"> (só os itens devolvidos; o frete fica com você — CDC art. 49)</template>
        <template v-else-if="reembolsoAceite"> (integral — produtos + frete, CDC art. 49)</template>
      </p>
      <template v-if="compraManual(reembolsoCompra)">
        <p class="modal-sub">
          Devolva o valor pelo seu banco (Pix para o comprador) e anexe o
          comprovante da transferência. Só com ele o pedido fecha como
          reembolsado — o comprador recebe o comprovante e confirma quando
          o dinheiro cair.
        </p>
        <div class="fc-bloco">
          <BotaoAdicionarFoto
            accept="image/*,application/pdf"
            size="small"
            :disabled="reembolsoBusy"
            :rotulo="reembolsoArquivo ? 'Trocar comprovante' : '+ comprovante do reembolso'"
            style="flex-basis: 100%;"
            @change="onPickReembolsoArquivo"
          />
          <span v-if="reembolsoArquivo" class="fc-ok">✓ {{ reembolsoArquivo.name }}</span>
        </div>
      </template>
      <p v-else class="modal-sub">
        O estorno é feito pelo PSP e o comprador é avisado. Esta ação não pode ser desfeita.
      </p>
      <p class="modal-sub">
        As unidades deste pedido ficam como <strong>devolvidas</strong> — elas NÃO voltam ao estoque
        sozinhas. Se a mercadoria voltou para você, reponha a quantidade no anúncio.
      </p>
      <div class="pedido-acoes" style="margin-top: 12px;">
        <!-- 2026-12-20: como nas outras janelas — o vermelho fica no
             Cancelar (contorno) e o Confirmar vai na cor cheia do tema. -->
        <n-button size="small" type="error" ghost :disabled="reembolsoBusy" data-test="reembolso-cancelar" @click="showReembolso = false">Cancelar</n-button>
        <n-button
          size="small"
          type="primary"
          data-test="reembolso-confirmar"
          :loading="reembolsoBusy"
          :disabled="reembolsoBusy || (compraManual(reembolsoCompra) && !reembolsoArquivo)"
          @click="confirmarReembolsoVendedor"
        >
          {{ reembolsoAceite ? 'Aceitar e reembolsar' : 'Confirmar reembolso' }}
        </n-button>
      </div>
    </template>
  </n-modal>


  <!--
    Baixa manual do Pix (modo PAGAMENTO_MANUAL) — confirmação antes de
    marcar como pago: a baixa vende o estoque reservado e notifica o
    comprador, então só depois de conferir o comprovante × extrato.
  -->
  <n-modal :mask-closable="false"
    :show="confirmarPagShow"
    preset="dialog"
    type="info"
    :title="tituloComGrupo('Confirmar pagamento recebido?')"
    :content="confirmarPagCompra
      ? `Você conferiu que o Pix de ${formatBRL(confirmarPagCompra.pix?.valor ?? confirmarPagCompra.total)} de ${nomeUser(confirmarPagCompra.comprador)} caiu na conta? O pedido vira “pago” e o comprador é notificado.`
      : ''"
    positive-text="Sim, recebi o Pix"
    negative-text="Cancelar"
    :positive-button-props="{ type: 'primary' }"
    @positive-click="confirmarPagamentoRecebido"
    @negative-click="confirmarPagShow = false"
    @close="confirmarPagShow = false"
    @mask-click="confirmarPagShow = false"
  />


  <!--
    Recusar comprovante (D37): motivo em chips, nunca campo aberto
    obrigatório ('outro' pede nota). O pedido segue pendente; o comprador
    é avisado para conferir e reenviar.
  -->
  <n-modal :mask-closable="false"
    v-model:show="recusaOpen"
    preset="card"
    :title="tituloComGrupo('Comprovante não confere')"
    style="width: min(92vw, 440px);"
    size="small"
    :bordered="false"
  >
    <div class="confirm-form">
      <span class="confirm-hint">
        Você conferiu o extrato e o Pix de
        <strong>{{ formatBRL(recusaCompra?.pix?.valor ?? recusaCompra?.total ?? null) }}</strong>
        de <strong>{{ recusaCompra ? nomeUser(recusaCompra.comprador) : '' }}</strong> não está lá?
        O comprador será avisado do motivo e poderá enviar outro comprovante. O pedido continua aguardando.
      </span>
      <n-radio-group v-model:value="recusaMotivo">
        <n-space vertical size="small">
          <n-radio v-for="m in RECUSA_MOTIVOS" :key="m.value" :value="m.value">{{ m.label }}</n-radio>
        </n-space>
      </n-radio-group>
      <n-input
        v-model:value="recusaNota"
        type="textarea"
        :autosize="{ minRows: 2, maxRows: 4 }"
        maxlength="500"
        :placeholder="recusaMotivo === 'outro' ? 'Explique o que não confere (obrigatório)' : 'Detalhe (opcional)'"
      />
      <!-- D56: quem olhou o extrato tem o fato. Denunciar manda o pedido
           para a moderação; bloquear cancela os pedidos pendentes desta
           pessoa com você, devolve o estoque e já abre a denúncia. -->
      <n-checkbox v-model:checked="recusaDenunciar" :disabled="recusaBloquear || recusando">
        Denunciar à moderação (suspeita de comprovante falso)
      </n-checkbox>
      <n-checkbox v-model:checked="recusaBloquear" :disabled="recusando">
        Bloquear este comprador — cancela os pedidos pendentes dele com você e devolve o estoque
      </n-checkbox>
      <span v-if="recusaBloquear" class="confirm-hint">
        Pedidos já pagos não são tocados. A denúncia à moderação é aberta junto. Você desfaz o bloqueio quando quiser em Perfil → Compradores bloqueados.
      </span>
      <div class="confirm-acoes">
        <n-button size="small" secondary :disabled="recusando" @click="recusaOpen = false">Voltar</n-button>
        <n-button
          size="small"
          type="error"
          :loading="recusando"
          :disabled="!recusaMotivo || (recusaMotivo === 'outro' && !recusaNota.trim())"
          @click="confirmarRecusaComprovante"
        >
          {{ recusaBloquear ? 'Recusar e bloquear' : 'Recusar comprovante' }}
        </n-button>
      </div>
    </div>
  </n-modal>


  <!--
    Phase 8 — workflow audit. Opens when the seller taps a venda row.
    Shows each step in chronological order with the actor's name + the
    timestamp. Cancelled/refunded steps are only rendered if the
    timestamp is set, so a healthy `entregue` order doesn't display a
    ghost "cancelado: —" line. The dispute (non-delivery) row appears
    below the workflow when applicable, with the buyer's note.
  -->
  <n-modal :mask-closable="false"
    v-model:show="showAuditoria"
    preset="card"
    :title="auditoriaCompra ? `Histórico — ${tituloPedido(auditoriaCompra)}` : 'Histórico'"
    style="width: 92vw; max-width: 440px;"
  >
    <template v-if="auditoriaCompra">
      <div v-for="row in auditoriaRows(auditoriaCompra)" :key="row.key" class="audit-row">
        <div class="audit-row-head">
          <span class="audit-row-icon" :class="`audit-row-icon-${row.tone}`">✓</span>
          <span class="audit-row-label">{{ row.label }}</span>
        </div>
        <div class="audit-row-meta">
          por <strong>{{ nomeUser(row.por) }}</strong>
          · {{ formatDataHora(row.at) }}
        </div>
        <!-- Foto tirada na etapa (conferência) — abre em tamanho cheio. -->
        <a v-if="row.imagem_url" :href="row.imagem_url" target="_blank" rel="noopener" class="audit-row-foto">
          <img :src="row.imagem_url" alt="Foto da etapa" />
        </a>
      </div>
      <div v-if="temNaoEntregue(auditoriaCompra)" class="audit-row">
        <div class="audit-row-head">
          <span class="audit-row-icon audit-row-icon-error">⚠</span>
          <span class="audit-row-label">Comprador reportou não recebimento</span>
        </div>
        <div class="audit-row-meta">
          {{ auditoriaCompra.itens.find((i) => i.nao_entregue)?.nao_entregue_note || '—' }}
          <template v-if="auditoriaCompra.itens.find((i) => i.nao_entregue)?.nao_entregue_at">
            · {{ formatDataHora(auditoriaCompra.itens.find((i) => i.nao_entregue)!.nao_entregue_at!) }}
          </template>
        </div>
      </div>
    </template>
  </n-modal>
</template>

<script setup lang="ts">
import { grupoContexto } from '../../stores/GrupoContexto'
import VendedorOnboarding from '../../components/VendedorOnboarding.vue'
import GrupoVendedorOnboarding from '../../components/GrupoVendedorOnboarding.vue'
import FreteComprovanteBotao, { type FreteComprovante } from '../../components/FreteComprovanteBotao.vue'
import InputDecimalMascara from '../../components/InputDecimalMascara.vue'
import BotaoAdicionarFoto from '../../components/BotaoAdicionarFoto.vue'
import { useMercadoCtx } from './useMercado'
import { formatBRL, formatDataHora, nomeUser, tituloPedido, tituloComGrupo } from './useMercadoBase'
import { auditoriaRows, temNaoEntregue } from './useMercadoCompras'
import { MESES_NOME, RECUSA_MOTIVOS } from './useMercadoVendas'

const {
  auditoriaCompra, baixarResumoAno, cancelandoVenda, cancelarWorkflow, carregarResumoAno, compraManual,
  conferirFotoPreview, conferirFotoUploading, confirmarCancelamentoVenda, confirmarDenunciaComprador,
  confirmarDevolucaoRecebida, confirmarPagCompra, confirmarPagShow, confirmarPagamentoRecebido,
  confirmarRecusaComprovante, confirmarReembolsoVendedor, confirmarWorkflow, custoCorreiosWorkflow,
  custoPagoPorWorkflow, denunciaCompradorDetalhe, denunciaCompradorMotivo, devolucaoBusy,
  devolucaoFotoId, devolucaoFotoPreview, devolucaoFotoUploading, devolucaoObservacao,
  devolucaoRecebidaBusy, devolucaoRecebidaCompra, devolucaoVoltaAVenda, freteComprovanteUploading,
  irEntregasCompra, irParaEntregasPendentes, onPickConferirFoto, onPickDevolucaoFoto,
  onPickReembolsoArquivo, rastreioWorkflow, rastreioWorkflowOk, recusaBloquear, recusaCompra,
  recusaDenunciar, recusaMotivo, recusaNota, recusaOpen, recusando, reembolsoAceite, reembolsoArquivo,
  reembolsoBusy, reembolsoCompra, removerConferirFoto, resumoAno, resumoAnoBaixando,
  resumoAnoCarregando, resumoAnoOpcoes, resumoAnoSel, showAuditoria, showDenunciaCompradorModal,
  showDevolucaoRecebida, showGrupoVendedorOnboarding, showIrEntregasModal, showReembolso,
  showResumoAno, showVendedorOnboarding, vendaCancelMotivo, vendaCancelNota, vendaCancelOpen,
  vendaToCancel, workflowPrecisaCustoCorreios, workflowPrompt, workflowShow,
} = useMercadoCtx()
</script>

<style scoped lang="sass">
.mercado
  // App.vue's global `.filler` (5.5rem) is sized for a non-Mercado TopMenu —
  // its empty `.iconsRow` is ~32px. Mercado teleports an n-tabs strip into
  // that row, which pushes its height to ~46px (default n-tabs vertical
  // padding), leaving ~14px of bar overhanging the spacer. Without this
  // extra top-padding the first content row (the `.view-titulo` heading
  // for whichever sub-view is active) sits visually clipped under the
  // iconsRow. 1.25rem (20px) covers the overhang with a hair of breathing
  // room. Trimming the n-tabs padding further (see `.mercado-subtabs`
  // below) would shrink the bar but risks breaking the line indicator
  // alignment — the extra padding here is the safer lever.
  padding-top: 1.25rem
  padding-bottom: 20px

.produto-nota.muted
  color: rgba(255, 255, 255, 0.4)

// Lazy-loaded reviews accordion under the rating row. Self-contained scroll
// (capped height) so a chatty seller doesn't push the buy controls off the
// card on mobile.
.avaliacoes-inline
  margin-top: 8px
  padding: 8px 10px
  background-color: rgba(255, 255, 255, 0.03)
  border-radius: 4px
  max-height: 220px
  overflow-y: auto
  display: flex
  flex-direction: column
  gap: 8px

  .muted
    color: rgba(255, 255, 255, 0.5)
    font-size: 0.8rem
    text-align: center

// Bullet marcado em azul (--cor-link) em vez do laranja primário — usado no
// endereço do carrinho e na forma de entrega do modal de frete. O Naive injeta
// as cores do radio como variáveis inline no .n-radio, então sobrescrever a
// variável por classe não pega: miramos o círculo em si.
.radios-azuis
  :deep(.n-radio:hover .n-radio__dot),
  :deep(.n-radio__dot.n-radio__dot--checked)
    box-shadow: inset 0 0 0 1px var(--cor-link)
  :deep(.n-radio--focus:not(:active) .n-radio__dot)
    box-shadow: inset 0 0 0 1px var(--cor-link), 0 0 0 2px rgba(112, 192, 232, 0.3)
  :deep(.n-radio__dot.n-radio__dot--checked::before)
    background: var(--cor-link)

// "Pagar com PIX" no esquema do "Entrar para comprar".
.cta-pix
  display: flex
  margin: 8px auto 0
  width: max-content
  background-color: rgb(24, 24, 28)

// Título e descrição de um item do carrinho como link para o anúncio: sem
// cara de botão, título no azul `info` do Compartilhar (inline), descrição apagada, sublinha
// no hover para dizer que abre algo.
.cart-item-link
  display: flex
  flex-direction: column
  align-items: flex-start
  min-width: 0
  background: none
  border: none
  padding: 0
  cursor: pointer
  color: inherit
  font: inherit
  text-align: left
  .pedido-sub
    display: block
  &:hover .pedido-titulo,
  &:hover .pedido-sub
    text-decoration: underline

.pedido-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  margin-top: 2px

.pedido-acoes
  display: flex
  justify-content: space-between
  gap: 8px
  margin-top: 8px

// Uma ação sozinha na linha, centrada, com 20px de respiro por cima
// (Pagar com PIX, Cancelar). O .cta-pix traz margem própria de 8px — zerada
// aqui para o respiro ser exatamente os 20px da linha.
.pedido-acao-centro
  display: flex
  justify-content: center
  margin-top: 20px
  .cta-pix
    margin-top: 0

// Confirmação com os botões espalhados (space-around) — usada no cancelamento
// de pedido em Minhas Compras.
.confirm-form
  display: flex
  flex-direction: column
  gap: 12px

.confirm-hint
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  line-height: 1.4

.postagem-pago-por
  display: flex
  flex-direction: column
  gap: 4px
  margin-top: 8px

.confirm-acoes
  display: flex
  justify-content: space-around
  align-items: center
  gap: 8px

// Confirm de cancelar pedido (Minhas Compras): título centrado e 35px de
// respiro acima e abaixo do texto explicativo e acima dos botões. Só este
// confirm — os outros .confirm-form seguem com o gap de 12px.
// O .confirm-form já separa os filhos com gap de 12px, então as margens
// internas são 35 − 12 = 23px para o respiro total dar exatos 35px.
.confirm-form-cancelar
  .confirm-hint
    margin: 35px 0 23px
  .confirm-acoes
    margin-top: 23px

// "Minhas Compras" batch card — same surface as .pedido-row, but the header is
// a tap-target that toggles the item listing below it.
.batch-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  overflow: hidden
  &.aberto
    background-color: rgba(255, 255, 255, 0.06)

// Audit modal rows — one per workflow step that actually fired. Vertical
// stack with a tiny accent dot per row, label on top + actor/timestamp
// meta beneath. Tones mirror the status tag colors: ok=primary green,
// error=red (cancel), muted=neutral (refund).
.audit-row
  padding: 10px 0
  border-bottom: 1px solid rgba(255, 255, 255, 0.06)

  &:last-child
    border-bottom: none

.audit-row-head
  display: flex
  align-items: center
  gap: 8px

.audit-row-icon
  display: inline-flex
  align-items: center
  justify-content: center
  width: 20px
  height: 20px
  border-radius: 50%
  font-size: 0.75rem
  font-weight: 600
  color: #000

.audit-row-icon-ok
  background-color: #7fe7c4

.audit-row-icon-error
  background-color: #e88c8c

.audit-row-icon-muted
  background-color: rgba(255, 255, 255, 0.4)

.audit-row-label
  font-weight: 500
  color: rgba(255, 255, 255, 0.9)

.audit-row-meta
  margin-top: 4px
  margin-left: 28px
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)

// Foto presa a uma etapa do workflow (conferência) — miniatura clicável que
// abre o arquivo original em outra aba.
.audit-row-foto
  display: block
  margin: 6px 0 0 28px
  width: 96px

  img
    width: 100%
    border-radius: 6px
    display: block

// Bloco "tirar foto do pedido" no modal de confirmação da etapa Conferido.
.conferir-foto-bloco
  margin-top: 10px

.conferir-foto-dica
  margin: 0 0 8px
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.65)

// Foto já enviada, grande (antes era uma miniatura de 110px) e com toque
// para tela cheia (data-lightbox → FotoLightbox).
.conferir-foto-preview
  display: flex
  flex-direction: column
  align-items: center
  gap: 8px

  img
    max-width: 100%
    max-height: 50vh
    object-fit: contain
    border-radius: 6px
    display: block
    cursor: zoom-in

// Foto da conferência no card do pedido (lado do comprador).
.conferir-foto-registro
  margin: 6px 0

  .audit-row-foto
    margin-left: 0

.campo
  display: flex
  flex-direction: column
  gap: 6px
  flex: 1
  min-width: 0
  margin-top: 10px

.modal-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.55)
  margin-bottom: 6px

// Picker do comprovante no modal de reembolso (mesmo visual do FreteComprovanteBotao).
.fc-bloco
  display: flex
  align-items: center
  gap: 8px
  flex-wrap: wrap
  margin: 8px 0

.fc-ok
  font-size: 12px
  opacity: 0.8
  overflow: hidden
  text-overflow: ellipsis
  max-width: 100%

.evento-timeline
  margin-top: 8px
  max-height: 45vh
  overflow-y: auto
  // Neste modal todo tique é verde: a linha do tempo do comprador conta a
  // história, não julga as etapas (o modal de auditoria do vendedor mantém
  // os tons vermelho/cinza).
  .audit-row-icon
    background-color: #7fe7c4

.venda-detalhe
  > .pedido-sub-titulo
    text-align: center
    margin-top: 30px
  > .pedido-sub-titulo + .pedido-sub
    text-align: center
  > .rastreio-linha
    justify-content: center

.resumo-ano
  display: flex
  flex-direction: column
  gap: 12px

.resumo-ano-rolagem
  overflow-x: auto

.resumo-ano-tabela
  width: 100%
  border-collapse: collapse
  font-size: 0.8rem
  font-variant-numeric: tabular-nums
  th, td
    padding: 4px 6px
    text-align: right
    white-space: nowrap
  th:first-child, td:first-child
    text-align: left
  thead th
    border-bottom: 1px solid rgba(128, 128, 128, 0.4)
  tfoot td
    border-top: 1px solid rgba(128, 128, 128, 0.4)
    font-weight: 700

.resumo-ano-vazio
  opacity: 0.45
</style>
