<!--
  Minhas vendas: a lista de pedidos de quem vende.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <div class="painel-venda">
    <!-- Same permission surface as Nossos Anúncios (produtos). -->
    <AcessoTag :nivel="acessoDe('produtos')" :sem-acesso="semAcessoProdutos" />
    <!-- D93: mensalidade vencida ou suspensa → aviso ao entrar nas vendas. -->
    <MensalidadeAvisoVendas :grupo-id="grupoContexto?.id ?? null" />
    <!--
      Status filter — a row of `n-tag` chips, one per reachable status
      plus "Todos". Clicking one narrows `vendasFiltradas` (computed)
      to that status. Count badge after each label so the seller can
      see at a glance how many are stuck in `pago` waiting to be
      separated, etc. Chips are `checkable` so the active one inverts
      in the theme accent — same visual idiom as the n-tabs underline.
    -->
    <!--
      Convite de push, no lugar onde o valor dele é óbvio: quem está
      olhando as próprias vendas. Só aparece com permissão ainda não
      decidida e ao menos uma venda (pedir permissão a quem nunca vendeu
      é ruído). "Agora não" dispensa por sessão de navegador.
    -->
    <n-alert
      v-if="mostrarConvitePush && !semAcessoProdutos"
      type="info"
      style="margin-bottom: 12px;"
      :show-icon="false"
    >
      <strong>🔔 Saiba na hora que um comprovante chegar</strong>
      <div style="font-size: 13px; margin: 4px 0 8px;">
        Avisos no celular quando um comprador anexar o comprovante do Pix —
        você confere o extrato e dá a baixa em minutos, mesmo longe do app.
        Sem som entre 21h e 7h.
      </div>
      <n-space size="small">
        <n-button size="small" type="primary" :loading="ativandoPush" @click="onAtivarPush('vendas')">
          Ativar avisos
        </n-button>
        <n-button size="small" quaternary @click="dispensarConvitePush">
          Agora não
        </n-button>
      </n-space>
    </n-alert>

    <!-- Para colher e separar (2026-11-17): soma dos itens dos pedidos
         pagos e ainda não separados — por produtora sob a lente do
         grupo. Lê TODAS as vendas carregadas, não o recorte dos filtros
         abaixo (pedido em aberto sempre vem do servidor, em qualquer
         período): a lista do que colher não pode mudar porque alguém
         tocou num chip. -->
    <!-- Minhas Vendas (lente pessoal): o que a pessoa tem para colher
         num GRUPO não está na lista daqui (as vendas de grupo ficam nas
         Nossas Vendas) — vira um aviso por grupo, que leva até lá, onde
         a lista abre no que ela tem para separar (2026-11-19). -->
    <template v-if="!grupoContexto && !loadingPedidos">
      <n-alert
        v-for="g in pendenciasColheitaDeGrupo" :key="g.grupo_id"
        type="info" :show-icon="false" class="colheita-aviso-grupo" data-test="colheita-aviso-grupo"
      >
        <div class="colheita-aviso-texto">
          <template v-if="g.colher > 0">
            Você tem <strong>{{ g.colher }} {{ g.colher === 1 ? 'pedido pago' : 'pedidos pagos' }}</strong>
            para colher e separar no grupo <strong>{{ g.nome }}</strong>.
          </template>
          <template v-else>
            <strong>{{ g.aguardando }} {{ g.aguardando === 1 ? 'pedido' : 'pedidos' }}</strong>
            do grupo <strong>{{ g.nome }}</strong> {{ g.aguardando === 1 ? 'aguarda' : 'aguardam' }} a baixa do pagamento — ainda não colher.
          </template>
        </div>
        <n-button size="small" type="info" ghost class="colheita-aviso-botao" data-test="colheita-aviso-grupo-ir" @click="verColheitaDoGrupo(g.grupo_id)">
          Ver o que separar em {{ g.nome }}
        </n-button>
      </n-alert>
    </template>
    <ListaColheita
      v-if="!semAcessoProdutos && !loadingPedidos"
      :vendas="vendas"
      :agrupar="!!grupoContexto"
      :meu-id="authStore.user?.id != null ? String(authStore.user.id) : null"
      @ver-produto="(id: string) => router.push({ name: 'produto', params: { id } })"
    />

    <!-- Filtro de período — mesmo idioma de Minhas finanças e do
         histórico de entregas: presets + dois pickers, recorte no
         cliente. A data efetiva é a mesma das finanças (pago ??
         criação), então os dois concordam sobre o que é "julho".
         Fora do v-if de loading para o picker não desmontar no meio
         de uma seleção. Nada disso aparece na porta trancada (sem
         grant em produtos): o painel é todo o conteúdo. -->
    <div v-if="!semAcessoProdutos" class="hist-filtro hist-filtro--vendas">
      <div class="filtro-presets">
        <n-button size="small" :type="vendasPreset === '7' ? 'primary' : 'default'" @click="aplicarVendasPreset(7)">7 dias</n-button>
        <n-button size="small" :type="vendasPreset === '30' ? 'primary' : 'default'" @click="aplicarVendasPreset(30)">30 dias</n-button>
        <n-button size="small" :type="vendasPreset === 'all' ? 'primary' : 'default'" @click="aplicarVendasPreset('all')">Tudo</n-button>
      </div>
      <div class="filtro-datas">
        <n-date-picker
          v-model:value="vendasFromDate"
          type="date"
          size="small"
          clearable
          input-readonly
          format="dd/MM/yyyy"
          placeholder="Início"
          style="flex: 1;"
          @update:value="onVendasDateChange"
        />
        <span class="filtro-sep">→</span>
        <n-date-picker
          v-model:value="vendasToDate"
          type="date"
          size="small"
          clearable
          input-readonly
          format="dd/MM/yyyy"
          placeholder="Fim"
          style="flex: 1;"
          @update:value="onVendasDateChange"
        />
      </div>
      <!-- CSV do período acima (pedidos pagos nele): fechamento do mês
           com o contador, limite do MEI, pedidos sem nota. Sob a lente,
           são as vendas do grupo — mesma permissão da lista. -->
      <div class="vendas-csv">
        <span class="vendas-csv-label">Planilha das vendas pagas no período</span>
        <n-button size="small" tertiary :loading="vendasCsvBaixando" :disabled="vendas.length === 0" data-test="vendas-csv" @click="baixarVendasCsv">
          Exportar CSV
        </n-button>
        <!-- Resumo do ano (2026-11-22): o que entrou mês a mês e no ano,
             pela data do pagamento — os números da declaração. -->
        <n-button size="small" tertiary data-test="vendas-resumo-ano" @click="abrirResumoAno">
          Resumo do ano para a declaração
        </n-button>
      </div>
    </div>

    <!-- Título dos chips (pedido da operadora, 2026-10-27): negrito,
         maior, à esquerda; 40px acima dele, 60px abaixo do último chip. -->
    <div v-if="!semAcessoProdutos" class="estados-titulo">Estados da compra</div>
    <!-- Um chip por linha: cada status é uma escolha, lida de cima para
         baixo como uma lista, e não como uma nuvem de etiquetas. -->
    <div v-if="!semAcessoProdutos" class="status-filter-row status-filter-row--coluna status-filter-row--estados">
      <n-tag
        v-for="opt in vendasFilterOptions"
        :key="opt.value ?? 'all'"
        :checked="vendasStatusFiltro === opt.value"
        :type="opt.value ? statusType(opt.value) : 'default'"
        checkable
        round
        size="small"
        @update:checked="(v: boolean) => vendasStatusFiltro = v ? opt.value : null"
      >
        {{ opt.label }} <span class="status-filter-count">({{ opt.count }})</span>
      </n-tag>
    </div>

    <!-- Toggle "pendentes × entregues" (2026-10-27; a direita virou
         "entregues" em 2026-11-19 — antes contava TODAS as vendas do
         recorte, somando canceladas e reembolsadas num dinheiro que
         não entrou). Cada botão é também o contador do recorte
         (período + status): quantas vendas e quanto dinheiro — à
         esquerda as pendentes (o padrão ao abrir), à direita as
         entregues. O botão aceso diz o que a lista abaixo está
         mostrando; tocar de novo no botão aceso apaga os dois e a
         lista mostra todas as vendas do recorte (é assim que se
         vê tudo junto). Embaixo, na largura dos dois, o botão das
         canceladas ou reembolsadas (2026-12-07). Fica FORA da lista:
         com zero pendentes a lista some, e o toggle tem que
         continuar ali. -->
    <div v-if="!semAcessoProdutos && !loadingPedidos" class="filtro-presets vendas-toggle" data-test="vendas-toggle">
      <n-button size="small" :type="vendasModo === 'pendentes' ? 'primary' : 'default'" class="vendas-toggle-btn" @click="alternarVendasModo('pendentes')">
        <span class="vendas-toggle-num">{{ vendasPendentesRecorte.length }} {{ vendasPendentesRecorte.length === 1 ? 'pendente' : 'pendentes' }}</span>
        <span class="vendas-toggle-resto">{{ formatBRL(totalVendasPendentesRecorte) }} no recorte</span>
      </n-button>
      <n-button size="small" :type="vendasModo === 'entregues' ? 'primary' : 'default'" class="vendas-toggle-btn" data-test="vendas-toggle-entregues" @click="alternarVendasModo('entregues')">
        <span class="vendas-toggle-num">{{ vendasEntreguesRecorte.length }} {{ vendasEntreguesRecorte.length === 1 ? 'entregue' : 'entregues' }}</span>
        <span class="vendas-toggle-resto">{{ formatBRL(totalVendasEntreguesRecorte) }} no recorte</span>
      </n-button>
      <!-- Canceladas ou reembolsadas (2026-12-07): terceiro botão, na
           largura dos dois de cima somados. Antes só se chegava a elas
           apagando os dois botões, o que ninguém descobria. -->
      <n-button size="small" :type="vendasModo === 'canceladas' ? 'primary' : 'default'" class="vendas-toggle-btn vendas-toggle-btn--largo" data-test="vendas-toggle-canceladas" @click="alternarVendasModo('canceladas')">
        <span class="vendas-toggle-num">{{ vendasCanceladasRecorte.length }} {{ vendasCanceladasRecorte.length === 1 ? 'cancelado ou reembolsado' : 'cancelados ou reembolsados' }}</span>
        <span class="vendas-toggle-resto">{{ formatBRL(totalVendasCanceladasRecorte) }} no recorte</span>
      </n-button>
    </div>
    <n-spin v-if="loadingPedidos" />
    <GrupoAcessoPainel v-else-if="semAcessoProdutos" funcionalidade="produtos" titulo="Vendas do grupo" />
    <n-empty
      v-else-if="vendasFiltradas.length === 0"
      :description="vendasModo === 'pendentes'
        ? 'Nenhuma venda pendente nesse recorte'
        : vendasModo === 'entregues'
        ? 'Nenhuma venda entregue nesse recorte'
        : vendasModo === 'canceladas'
        ? 'Nenhuma venda cancelada ou reembolsada nesse recorte'
        : vendasStatusFiltro
          ? 'Nenhuma venda nesse status'
          : vendasPreset !== 'all' ? 'Nenhuma venda neste período' : 'Nenhuma venda ainda'"
    />
    <div v-else class="lista">
      <!--
        Same batch layout as "Minhas Compras": each sale is one Compra
        (a batch of units bought together by one buyer). The header is the
        tap-target showing buyer, total, date, state — and a batch-level
        "Comprador não recebeu" tag whenever any unit is flagged, so a
        non-delivery report reads as the *batch* being disputed rather than
        a single line. Expanding reveals the whole listing (with per-unit
        flags) plus the seller's workflow ticks and actions.
      -->
      <div
        v-for="c in vendasFiltradas"
        :id="`venda-card-${c.id}`"
        :key="c.id"
        class="batch-card"
        :class="{ aberto: vendasExpandidas[c.id] }"
      >
        <div
          class="batch-header"
          role="button"
          tabindex="0"
          :aria-expanded="!!vendasExpandidas[c.id]"
          @click="toggleVenda(c.id)"
          @keydown.enter.prevent="toggleVenda(c.id)"
          @keydown.space.prevent="toggleVenda(c.id)"
        >
          <!-- Cabeçalho no desenho das gavetas do Histórico de entregas
               (2026-11-19): etiqueta colorida do tipo de entrega, quem
               comprou em negrito, data e itens em letra miúda; o total
               à direita. As etiquetas de estado seguem embaixo. -->
          <div class="venda-header-linha">
            <div class="proc-header">
              <span v-if="c.frete" class="proc-badge" :class="'metodo-' + (c.frete.metodo ?? 'outro')">{{ metodoIcone(c.frete.metodo ?? null) }} {{ entregaTipo(c) }}</span>
              <span class="proc-rotulo pedido-titulo">{{ c.comprador_grupo ? `🏢 ${c.comprador_grupo.razao_social ?? c.comprador_grupo.nome}` : nomeUser(c.comprador) }}</span>
              <span class="proc-data">
                {{ formatDataHora(c.criado_em) }} ·
                {{ c.itens?.length ?? 0 }} {{ (c.itens?.length ?? 0) === 1 ? 'item' : 'itens' }}
              </span>
              <!-- Vendas do grupo: de QUEM é esta venda. Sem isto duas
                   vendas do mesmo comprador no mesmo estado são cards
                   idênticos, e o gestor age (comprovante do reembolso,
                   baixa) no pedido errado. -->
              <span v-if="grupoContexto && c.vendedor" class="proc-data venda-produtor">produção de <strong>{{ nomeUser(c.vendedor) }}</strong></span>
            </div>
            <span class="venda-header-direita">
              <strong class="proc-total">{{ formatBRL(c.total) }}</strong>
              <span class="batch-chevron">{{ vendasExpandidas[c.id] ? '▴' : '▾' }}</span>
            </span>
          </div>
          <span class="status-tags venda-header-tags">
            <!-- Jornada do Pix manual, no verbo de quem vende:
                 comprovante recebido → pagamento confirmado. Desde
                 2026-10-26 a reserva sem comprovante não entra na
                 lista (ainda é carrinho do comprador). -->
            <n-tag size="small" :type="compraStatusType(c)" round>{{ compraStatusLabel(c, 'vendedor') }}</n-tag>
            <n-tag v-if="temNaoEntregue(c)" size="small" type="error" round>Comprador não recebeu</n-tag>
          </span>
        </div>

        <!-- Mesmo desenho do card de Minhas compras (2026-11-23): a
             classe `compra-detalhe` traz os títulos de bloco grandes, o
             ar em volta do código Pix e o título dos comprovantes; a
             divisão do dinheiro e os comprovantes vêm em lista (nome /
             detalhe / valor), como lá. O que é só de quem vende — etapas,
             baixa, nota, reembolso, botões — continua como estava. -->
        <div v-if="vendasExpandidas[c.id]" class="batch-body venda-detalhe compra-detalhe" data-test="venda-detalhe">
          <!-- Compra EM NOME de grupo: destinatário da nota (razão
               social + CNPJ + endereço), copiável de uma vez. -->
          <div v-if="c.comprador_grupo" class="comprador-grupo-bloco">
            <div class="pedido-sub">
              🏢 Comprador: <strong>{{ c.comprador_grupo.razao_social ?? c.comprador_grupo.nome }}</strong>
              <template v-if="c.comprador_grupo.cnpj"> (CNPJ {{ c.comprador_grupo.cnpj }})</template>
              <template v-if="c.comprador_grupo.por"> — por {{ c.comprador_grupo.por }}</template>
            </div>
            <div v-if="c.comprador_grupo.endereco_completo" class="pedido-sub">{{ c.comprador_grupo.endereco_completo }}</div>
            <n-button size="tiny" tertiary @click="copiarDestinatarioNota(c)">Copiar destinatário da nota</n-button>
          </div>
          <!-- Mesmo bloco do card de Minhas Compras (2026-10-11): título
               em negrito, endereço de entrega do comprador embaixo. -->
          <!-- CPF gravado no pedido na hora da compra (2026-11-22): é o
               que vai na nota fiscal e na declaração de quem vende. -->
          <template v-if="c.comprador_cpf">
            <div class="pedido-sub pedido-sub-titulo">CPF de quem comprou</div>
            <div class="pedido-sub" data-test="venda-comprador-cpf">{{ c.comprador_cpf }}</div>
          </template>
          <template v-if="c.endereco">
            <div class="pedido-sub pedido-sub-titulo">Endereço de entrega</div>
            <div class="pedido-sub">{{ c.endereco.resumo }}</div>
          </template>
          <template v-if="c.frete?.rastreio">
            <div class="pedido-sub pedido-sub-titulo">Código de rastreio</div>
            <!-- O código é o botão: azul (cor de ação), toque copia. -->
            <div class="rastreio-linha">
              <button type="button" class="rastreio-codigo" title="Copiar o código de rastreio" @click="copiarRastreio(c.frete.rastreio)">
                <span>{{ c.frete.rastreio }}</span>
                <n-icon :size="15" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z" /></svg></n-icon>
              </button>
              <a v-if="ehCodigoDosCorreios(c.frete.rastreio) && !c.frete.etiqueta" class="rastreio-site" :href="linkRastreioCorreios(c.frete.rastreio)" target="_blank" rel="noopener" title="Acompanhar no site dos Correios">
                <span>Site dos</span><span>Correios</span>
              </a>
              <!-- Outras transportadoras (2026-12-13): o Melhor Rastreio, do
                   Melhor Envio, acompanha os códigos das etiquetas compradas por lá. -->
              <a v-else class="rastreio-site" :href="linkMelhorRastreio(c.frete.rastreio)" target="_blank" rel="noopener" title="Acompanhar no Melhor Rastreio" data-test="rastreio-melhor-rastreio">
                <span>Acompanhar</span><span>a entrega</span>
              </a>
            </div>
          </template>

          <!-- One warn line per flagged unit, so the seller sees exactly
               which items in the batch the buyer reported. -->
          <div
            v-for="it in c.itens.filter((i) => i.nao_entregue)"
            :key="'nr-' + it.id"
            class="pedido-sub pedido-sub-warn"
          >
            ⚠ {{ it.titulo || 'Item' }}: {{ it.nao_entregue_note || 'Comprador reportou não recebimento' }}
          </div>

          <!-- The whole listing; each unit shows its own não-recebido
               flag. Titles link to the product page (status shown there
               when the listing is gone); numa venda de grupo cada item
               credita seu produtor. -->
          <div class="pedido-sub pedido-sub-titulo">Itens do pedido</div>
          <ul class="batch-itens">
            <!-- O combinado de entrega — leva, posta ou o comprador vem
                 buscar — como primeira linha da lista, igual em Compras. -->
            <li v-if="c.frete" class="batch-item">
              <span class="batch-item-nome">Entrega</span>
              <span class="batch-item-qtd">{{ entregaTipo(c) }}</span>
              <span class="batch-item-sub">{{ formatBRL(c.frete.valor ?? 0) }}</span>
            </li>
            <!-- O nome de cada item é clicável (abre o anúncio) e vai
                 no azul do botão "Compartilhar" do card de produto
                 (2026-12-07; antes, na cor da lente). A quantidade ×
                 preço fica no branco de sempre. Os itens de
                 Minhas/Nossas compras seguem na cor da lente. -->
            <li v-for="it in c.itens" :key="it.id" class="batch-item batch-item-separar">
              <a
                class="batch-item-nome batch-item-link"
                :style="estiloItemClicavel"
                role="link"
                tabindex="0"
                title="Ver o anúncio deste produto"
                @click.stop="verProdutoDoItem(it)"
                @keydown.enter.prevent="verProdutoDoItem(it)"
              >{{ it.titulo || 'Item' }}</a>
              <!-- De quem é: a produtora congelada na compra (inclui pessoa sem
                   conta e "do grupo") — a mesma da lista Para colher e separar;
                   compra antiga sem esse dado mostra quem publicou. -->
              <span v-if="c.grupo_vendedor && (it.produtora || it.vendedor)" class="batch-item-produtor">
                {{ it.produtora ? (it.produtora.do_grupo ? 'do grupo' : `de ${it.produtora.nome ?? 'sem nome'}`) : `de ${nomeUser(it.vendedor)}` }}
              </span>
              <span class="batch-item-qtd">
                {{ it.quantidade }} × {{ formatBRL(it.preco_unitario) }}
              </span>
              <span class="batch-item-sub">{{ formatBRL((it.preco_unitario ?? 0) * it.quantidade) }}</span>
              <n-tag v-if="it.nao_entregue" size="tiny" type="error" round>não recebido</n-tag>
              <!-- Devolução por item (2026-11-24). -->
              <n-tag v-if="(it.devolvido ?? 0) > 0" size="tiny" type="warning" round data-test="item-devolvido">{{ it.devolvido === it.quantidade ? 'devolvido' : `${it.devolvido} devolvido(s)` }}</n-tag>
              <n-tag v-if="(it.devolucao_pendente ?? 0) > 0" size="tiny" type="warning" round data-test="item-devolucao-pedida">devolução pedida: {{ it.devolucao_pendente }}</n-tag>
            </li>
          </ul>

          <div class="batch-total-linha">
            <span>Total</span>
            <strong>{{ formatBRL(c.total) }}</strong>
          </div>

          <!-- Divisão do pagamento (grupo × frete × produtor), no mesmo
               desenho do card de Minhas Compras — título de bloco, lista
               nome / detalhe / valor e a linha de total (`divisaoLinhas`)
               —, no verbo de quem vende. -->
          <template v-if="divisaoLinhas(c).length">
            <div class="pedido-sub pedido-sub-titulo" data-test="venda-divisao-titulo">Para onde vai o dinheiro</div>
            <ul class="batch-itens" data-test="venda-divisao">
              <li v-for="(l, i) in divisaoLinhas(c)" :key="i" class="batch-item">
                <span class="batch-item-nome">{{ l.nome }}</span>
                <span class="batch-item-qtd">{{ l.detalhe }}</span>
                <span class="batch-item-sub">{{ formatBRL(l.valor) }}</span>
              </li>
            </ul>
            <div class="batch-total-linha">
              <span>Total</span>
              <strong>{{ formatBRL(c.total) }}</strong>
            </div>
          </template>

          <!--
            Workflow tick row. Reached steps are checked; the next
            reachable step is enabled and, when ticked, opens a
            confirmation modal (`pedirAvanco`) before advancing. To undo,
            the seller unchecks the *current* (latest) step — that opens
            the same confirmation (`pedirDesfazer`) and steps the order
            back one. Earlier steps stay locked (you can only undo the most
            recent one). Every step undoes EXCEPT `entregue` (it starts the
            payout clock); `pago` undoes only when the baixa was manual —
            the server refuses webhook-paid orders. "Entregue" is NOT
            registered here: ticking it opens a modal pointing to Entregas
            pendentes, where the delivery (rastreio, recibo, custo) lives.
            Terminal states (cancelado / reembolsado) hide the row.
          -->
          <div v-if="!['cancelado', 'reembolsado', 'devolucao_solicitada'].includes(c.status)" class="workflow-row" @click.stop>
            <template v-for="step in workflowSteps" :key="step.key">
              <!-- Nota fiscal, na MESMA fileira dos passos, logo DEPOIS
                   de Pago e ANTES de Separado — em sequência: enquanto a
                   nota for exigida (critério legal) e não anexada, o
                   passo mostra o aviso (`notaPendente`), sem travar. Quem não
                   emite nota (nao_contribuinte) não vê o passo. Marcada
                   quando anexada; o toque abre/fecha o form de anexar
                   (ou trocar) no bloco 🧾 logo abaixo. Nunca "desanexa"
                   — desmarcar só fecha. -->
              <n-checkbox
                v-if="step.key === 'separado' && mostraNotaFiscalVendedor(c)"
                :checked="c.nota_fiscal!.anexada || !!notaVendaAberta[c.id]"
                @update:checked="() => (notaVendaAberta[c.id] = !notaVendaAberta[c.id])"
              >
                Nota fiscal
              </n-checkbox>
              <n-checkbox
                :checked="isStepDone(c, step.key)"
                :disabled="!(isStepActionable(c, step.key) || isStepUndoable(c, step.key)) || acaoVendaPendente === c.id"
                :title="step.key === 'separado' && notaPendente(c) ? 'A lei exige nota fiscal nesta venda — anexe quando puder' : undefined"
                @update:checked="(v: boolean) => v ? (step.key === 'entregue' ? abrirIrEntregasModal(c) : pedirAvanco(c, step)) : pedirDesfazer(c)"
              >
                {{ step.key === 'entregue' && ehDespacho(c) ? 'Postado' : step.label }}
              </n-checkbox>
            </template>
          </div>

          <!-- Nota fiscal (vendedor): pendente/anexada + chave/arquivo.
               Só em pedidos pagos (antes disso não há venda). Logo abaixo
               das caixas de etapa (2026-12-07): a caixa "Nota fiscal" da
               fileira abre este bloco, e ele ficava longe, depois dos
               comprovantes e do reembolso. -->
          <NotaFiscalBloco
            v-if="mostraNotaFiscalVendedor(c)"
            :compra-id="c.id"
            :dto="c.nota_fiscal!"
            papel="vendedor"
            :form-aberto="!!notaVendaAberta[c.id]"
            @atualizado="(nova: any) => { aplicarCompraAtualizada(nova); notaVendaAberta[c.id] = false }"
          />
          <!-- Nota anexada num pedido cotado sem seguro: a etiqueta vai
               custar mais que o frete (2026-12-07). -->
          <AvisoSeguroEtiqueta v-if="c.frete?.seguro_fora_da_cotacao" :grupo-id="grupoContexto?.id ?? null" :anterior="c.frete.seguro == null" />

          <!--
            Comprovantes do Pix (modo manual) — histórico append-only,
            SEMPRE presente quando há algum, em qualquer status: mesmo
            depois da baixa a venda mantém os documentos à mão (disputa,
            conferência tardia, auditoria). O conferido na baixa fica
            marcado; anexos posteriores aparecem datados. Aberto, centrado
            e com título, igual ao card de Minhas Compras.
          -->
          <!-- Auditoria: o código Pix e o QR usados neste pedido, fechados
               até clicar. -->
          <PixUsado
            :codigo="c.pix?.copia_cola"
            :arquivo-url="`/auth/compras/${c.id}/qrcode/arquivo`"
            :qr-data-uri="c.pix?.qr_code_base64"
            centralizado
          />
          <ComprovantesPix
            :comprovantes="c.pix?.comprovantes ?? []"
            :pago="c.pix?.status === 'paid'"
            sem-dropdown
            centralizado
            em-lista
            titulo="Pagamento"
          />
          <!-- Recibo da postagem nos Correios (método correios): no mesmo
               visor e layout dos comprovantes — aberto, centrado, com título.
               Sem linha de estado: recibo não passa por conferência. -->
          <ComprovantesPix
            v-if="c.frete?.comprovante"
            :comprovantes="[c.frete.comprovante]"
            :pago="false"
            sem-dropdown
            centralizado
            em-lista
            sem-estado
            titulo="Correios"
            rotulo="Comprovante dos Correios"
          />
          <!--
            Reembolso por fora (modo manual): o vendedor devolve o Pix
            pelo banco e anexa a prova aqui; o comprador recebe o aviso,
            vê o comprovante (bucket privado) e confirma que o dinheiro
            voltou — isso fecha o ciclo dos dois lados.
          -->
          <!-- Reembolsado OU cancelado: no Pix manual o comprador pode
               ter pago antes do cancelamento, e a devolução precisa de
               comprovante do mesmo jeito. -->
          <div v-if="c.status === 'reembolsado' || c.status === 'cancelado' || (c.devolucao?.devolvido_valor ?? 0) > 0" class="reembolso-bloco" @click.stop>
            <div v-if="c.devolucao?.devolvido_valor && c.status !== 'reembolsado'" class="pedido-sub" data-test="devolucao-parcial-venda">
              Devolução de parte do pedido: <strong>{{ formatBRL(c.devolucao.devolvido_valor) }}</strong> a devolver a quem comprou. O pedido segue entregue.
            </div>
            <!-- Sob a lente, repete de quem é a venda bem ao lado do
                 botão de anexar: é aqui que o engano custa caro. -->
            <div v-if="grupoContexto && c.vendedor" class="pedido-sub">
              Reembolso da venda de <strong>{{ nomeUser(c.vendedor) }}</strong> para <strong>{{ nomeUser(c.comprador) }}</strong>.
            </div>
            <!-- Histórico inteiro, ABERTO (sem dropdown) e centrado: é a
                 prova que os dois lados precisam ver, não um anexo. -->
            <ComprovantesPix
              v-if="c.reembolso?.comprovante"
              :comprovantes="c.reembolso.comprovantes?.length ? c.reembolso.comprovantes : [c.reembolso.comprovante]"
              :pago="false"
              rotulo="Comprovante de reembolso"
              sem-dropdown
              centralizado
              em-lista
              titulo="Reembolso"
            />
            <div v-if="c.reembolso?.e2e_id" class="pedido-sub reembolso-e2e">
              Identificador Pix: <code>{{ c.reembolso.e2e_id }}</code>
            </div>
            <div v-if="c.reembolso?.confirmado_em" class="pedido-sub reembolso-ok">
              {{ c.reembolso.encerrado_auto
                ? `✅ Reembolso encerrado — o comprador não contestou no prazo · ${formatDataHora(c.reembolso.confirmado_em)}`
                : `✅ Comprador confirmou o reembolso · ${formatDataHora(c.reembolso.confirmado_em)}` }}
            </div>
            <template v-else>
              <!-- Contestação: visível para toda a parte vendedora (a
                   lente do grupo vê o mesmo card). Reenviar o
                   comprovante abre nova rodada e limpa o aviso. -->
              <div v-if="c.reembolso?.contestado_em" class="reembolso-contestado-badge">
                <strong>⚠️ Reembolso contestado</strong> · {{ formatDataHora(c.reembolso.contestado_em) }}
                <div>O comprador informou que o valor não caiu na conta.</div>
                <div v-if="c.reembolso.contestado_nota" class="reembolso-contestado-nota">“{{ c.reembolso.contestado_nota }}”</div>
                <div>Confira a transferência no seu banco e reenvie o comprovante (com o identificador Pix, se tiver).</div>
              </div>
              <div v-else class="pedido-sub">
                {{ c.reembolso?.comprovante
                  ? 'Aguardando o comprador confirmar que recebeu o reembolso.'
                  : c.status === 'cancelado'
                    ? (c.reembolso
                        ? 'O comprador enviou comprovante de pagamento antes do cancelamento: devolva o valor pelo banco e anexe o comprovante do reembolso — ele será avisado para confirmar.'
                        : 'Pedido cancelado. Se o comprador chegou a pagar, devolva o valor pelo banco e anexe o comprovante do reembolso — ele será avisado para confirmar.')
                    : 'Devolva o valor pelo banco e anexe o comprovante — o comprador será avisado para confirmar.' }}
              </div>
              <FreteComprovanteBotao
                :compra-id="c.id"
                tipo="reembolso"
                :ja-anexado="!!c.reembolso?.comprovante"
                @anexado="(cp: FreteComprovante) => aoAnexarReembolso(c, cp)"
              />
            </template>
          </div>

          <!-- Foto da conferência registrada no passo "Conferido" — a
               mesma que o comprador vê no card dele. Aqui no MESMO
               desenho do comprovante aberto logo acima (título centrado,
               linhas rótulo/valor, imagem centrada, toque para ampliar):
               é prova do estado em que o pedido saiu, não um anexo. -->
          <div v-if="c.workflow?.conferido?.imagem_url" class="conferencia-foto" data-test="conferencia-foto">
            <div class="pedido-sub pedido-sub-titulo conferencia-foto-titulo">Foto do pedido na conferência</div>
            <dl class="conferencia-foto-dados">
              <div v-if="c.workflow.conferido.at" class="conferencia-foto-dado">
                <dt>Data da conferência:</dt>
                <dd>{{ formatData(c.workflow.conferido.at) }}</dd>
              </div>
              <div v-if="c.workflow.conferido.por" class="conferencia-foto-dado">
                <dt>Conferido por:</dt>
                <dd>{{ nomeUser(c.workflow.conferido.por) }}</dd>
              </div>
            </dl>
            <div class="conferencia-foto-midia">
              <img
                :src="c.workflow.conferido.imagem_url"
                alt="Foto do pedido na conferência"
                title="Toque para ampliar"
                data-lightbox
              />
            </div>
          </div>
          <!-- Devolução (arrependimento): o produto voltou para quem
               vendeu (2026-11-19). Mesmo desenho da foto da conferência:
               quem recebeu, quando, em que estado, e a foto. -->
          <div v-if="devolucaoRecebidaDe(c)" class="conferencia-foto" data-test="devolucao-recebida-venda">
            <div class="pedido-sub pedido-sub-titulo conferencia-foto-titulo">Produto devolvido</div>
            <dl class="conferencia-foto-dados">
              <div v-if="devolucaoRecebidaDe(c)!.at" class="conferencia-foto-dado">
                <dt>Recebido de volta em:</dt>
                <dd>{{ formatDataHora(devolucaoRecebidaDe(c)!.at) }}</dd>
              </div>
              <div v-if="devolucaoRecebidaDe(c)!.por" class="conferencia-foto-dado">
                <dt>Recebido por:</dt>
                <dd>{{ nomeUser(devolucaoRecebidaDe(c)!.por) }}</dd>
              </div>
              <div v-if="devolucaoRecebidaDe(c)!.nota" class="conferencia-foto-dado">
                <dt>Estado:</dt>
                <dd>{{ devolucaoRecebidaDe(c)!.nota }}</dd>
              </div>
            </dl>
            <div v-if="devolucaoRecebidaDe(c)!.imagem_url" class="conferencia-foto-midia">
              <img
                :src="devolucaoRecebidaDe(c)!.imagem_url!"
                alt="Foto do produto devolvido"
                title="Toque para ampliar"
                data-lightbox
              />
            </div>
          </div>
          <!-- Ainda não registrado: quem vende registra que o produto
               voltou (foi buscar, ou quem comprou trouxe/postou). Não
               trava nem substitui o reembolso. -->
          <div v-else-if="podeRegistrarDevolucaoRecebida(c)" class="pedido-acao-centro" @click.stop>
            <n-button type="info" ghost size="small" class="cta-pix" data-test="registrar-devolucao-recebida" @click="abrirDevolucaoRecebida(c)">
              Registrar que recebi o produto de volta
            </n-button>
          </div>

          <!--
            Modo manual: a venda espera a AÇÃO do vendedor — conferir o
            comprovante acima (ou o extrato/WhatsApp) e dar a baixa.
          -->
          <template v-if="pagamentoManual && c.status === 'pending'">
            <div v-if="!c.pix?.comprovante" class="pedido-sub">
              Sem comprovante anexado ainda — confira o extrato ou o WhatsApp antes de confirmar.
            </div>
            <div v-else-if="c.pix.comprovante.rejeitado_em" class="pedido-sub">
              Comprovante recusado em {{ formatDataHora(c.pix.comprovante.rejeitado_em) }} — aguardando o comprador reenviar.
              Sem reenvio em {{ horasRecusa }}h o pedido é cancelado e o estoque liberado.
            </div>
            <div v-else-if="c.pix.comprovante.e2e_id" class="pedido-sub">
              Procure o identificador <code>{{ c.pix.comprovante.e2e_id }}</code> no extrato do seu banco.
            </div>
            <!-- ALT-5 (2026-12-12): numa venda do grupo, a baixa do Pix é
                 de quem cuida do financeiro. Quem só cadastra produto
                 vê o aviso no lugar dos dois botões. -->
            <div v-if="!podeMexerNaBaixa" class="pedido-sub" data-test="baixa-so-financeiro">
              Quem confirma ou recusa o Pix desta venda é quem cuida do financeiro do grupo.
            </div>
            <!-- Mesmo esquema do "Pagar com PIX" (fundo preto, borda e
                 letras na cor, largura do texto, centrado), mantendo a
                 cor: verde para confirmar, vermelho para "não confere". -->
            <n-button
              v-if="podeMexerNaBaixa"
              type="primary"
              ghost
              size="small"
              class="cta-pix"
              :loading="acaoVendaPendente === c.id"
              :disabled="acaoVendaPendente !== null"
              @click="pedirConfirmarPagamento(c)"
            >
              Confirmar pagamento recebido
            </n-button>
            <!-- "Não confere" (D37): só sobre o comprovante mais recente
                 ainda não recusado. O pedido continua pendente. 20px de
                 respiro por cima para não colar no confirmar. -->
            <n-button
              v-if="podeMexerNaBaixa && c.pix?.comprovante && !c.pix.comprovante.rejeitado_em"
              type="error"
              ghost
              size="small"
              class="cta-pix"
              style="margin-top: 20px;"
              :disabled="acaoVendaPendente !== null"
              @click="pedirRecusarComprovante(c)"
            >
              Comprovante não confere
            </n-button>
            <!-- "Denunciar comprador" (D56) fica por último no card. -->
          </template>

          <div v-if="c.status === 'devolucao_solicitada'" class="pedido-acoes">
            <!--
              Devolução solicitada (CDC art. 49): o arrependimento é
              direito potestativo — não existe recusa. Aceitar reembolsa
              integral (produtos + frete). Abuso claro (produto
              consumido, golpe) não bloqueia o reembolso: o vendedor
              denuncia o comprador e a moderação decide sobre a conta.
            -->
            <!-- Devolução por item (2026-11-24): o que volta e quanto reembolsar. -->
            <div class="pedido-sub" data-test="devolucao-pedida-venda" style="flex-basis: 100%;">
              <template v-if="c.devolucao?.parcial">
                Quer devolver <strong>parte do pedido</strong>:
                {{ c.itens.filter((i) => (i.devolucao_pendente ?? 0) > 0).map((i) => `${i.devolucao_pendente}× ${i.titulo || 'item'}`).join(', ') }}.
                Reembolso de <strong>{{ formatBRL(c.devolucao.valor_pendente) }}</strong> — o frete fica com você.
              </template>
              <template v-else>
                Quer devolver o <strong>pedido inteiro</strong>. Reembolso de
                <strong>{{ formatBRL(c.devolucao?.valor_pendente ?? c.pix?.valor ?? c.total) }}</strong>, frete incluído.
              </template>
            </div>
            <n-button size="tiny" type="primary" :loading="devolucaoBusy === c.id" @click="abrirReembolso(c, true)">Aceitar devolução</n-button>
            <n-tag v-if="devolucaoAutoAceiteDias" size="tiny" type="warning" round>
              aceite automático em {{ devolucaoAutoAceiteDias }} dia(s) sem resposta
            </n-tag>
          </div>
          <!-- Os dois toques de sempre, iguais ao card de Minhas Compras:
               falar com o comprador (WhatsApp) e ver a linha do tempo (o
               modal de auditoria do vendedor: cada etapa, quem fez e quando). -->
          <div class="pedido-cta">
            <n-button
              v-if="c.contato_whatsapp_comprador"
              size="medium"
              type="info"
              secondary
              title="Abre o WhatsApp de quem comprou"
              @click="conversarPedido(c, 'comprador')"
            >
              <template #icon>
                <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2m.01 1.67c4.55 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24-1.48 0-2.93-.39-4.19-1.15l-.3-.17-3.12.82.83-3.04-.2-.32a8.19 8.19 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24M8.53 7.33c-.16 0-.43.06-.66.31-.22.25-.87.86-.87 2.07 0 1.22.89 2.39 1 2.56.14.17 1.76 2.67 4.25 3.73.59.27 1.05.42 1.41.53.59.19 1.13.16 1.56.1.48-.07 1.46-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.07-.1-.23-.16-.48-.27-.25-.14-1.47-.74-1.69-.82-.23-.08-.37-.12-.56.12-.16.25-.64.81-.78.97-.15.17-.29.19-.53.07-.26-.13-1.06-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.12-.24-.01-.39.11-.5.11-.11.27-.29.37-.44.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.11-.56-1.35-.77-1.84-.2-.48-.4-.42-.56-.43-.14 0-.3-.01-.47-.01"/></svg></n-icon>
              </template>
              Conversar com o cliente
            </n-button>
            <n-button size="medium" type="info" secondary @click="abrirAuditoria(c)">
              <template #icon>
                <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3"/></svg></n-icon>
              </template>
              Linha do tempo do pedido
            </n-button>
          </div>
          <!-- Cancelar pelo vendedor (D37): só enquanto o pedido aguarda
               pagamento — depois da baixa o caminho é Reembolsar. Motivo
               obrigatório (sem estoque / outro). Sozinho e centrado no
               fim, como o Cancelar do comprador. -->
          <div v-if="c.status === 'pending'" class="pedido-acao-centro">
            <n-button size="medium" type="error" secondary :disabled="acaoVendaPendente !== null" @click="cancelarVenda(c)">Cancelar pedido</n-button>
          </div>
          <!-- D56: canal direto para a moderação a partir do pedido (a
               denúncia leva o id do pedido; a moderação abre os
               comprovantes). No estilo do "Cancelar pedido", com o
               mesmo símbolo do "denunciar" do canto do
               card de produto. Aparece quando o vendedor tem motivo para
               denunciar: Pix manual aguardando baixa ou devolução pedida. -->
          <div v-if="(pagamentoManual && c.status === 'pending') || c.status === 'devolucao_solicitada'" class="pedido-acao-centro">
            <n-button size="medium" type="error" secondary @click="abrirDenunciaComprador(c)">
              <template #icon>
                <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M13,14H11V10H13M13,18H11V16H13M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z"/></svg></n-icon>
              </template>
              Denunciar comprador
            </n-button>
          </div>
          <!-- Reembolsar: POR ÚLTIMO no card (2026-10-12), no mesmo
               desenho do "Conversar com o cliente" (medium, secondary,
               com ícone), só que em vermelho — é a ação que desfaz a
               venda, não deve ficar à mão no meio do fluxo. Só depois
               da baixa (pago/separado/conferido); antes dela o caminho
               é "Cancelar pedido". -->
          <div v-if="['pago', 'separado', 'conferido'].includes(c.status)" class="pedido-acao-centro">
            <n-button size="medium" type="error" secondary data-test="reembolsar" @click="abrirReembolso(c, false)">
              <template #icon>
                <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12.5,8C9.85,8 7.45,9 5.6,10.6L2,7V16H11L7.38,12.38C8.77,11.22 10.54,10.5 12.5,10.5C16.04,10.5 19.05,12.81 20.1,16L22.47,15.22C21.08,11.03 17.15,8 12.5,8Z"/></svg></n-icon>
              </template>
              Reembolsar
            </n-button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NTag } from 'naive-ui'
import { grupoContexto } from '../../stores/GrupoContexto'
import { acessoDe } from '../../stores/GrupoPermissoes'
import AcessoTag from '../../components/AcessoTag.vue'
import NotaFiscalBloco from '../../components/NotaFiscalBloco.vue'
import GrupoAcessoPainel from '../../components/GrupoAcessoPainel.vue'
import ComprovantesPix from '../../components/ComprovantesPix.vue'
import PixUsado from '../../components/PixUsado.vue'
import FreteComprovanteBotao, { type FreteComprovante } from '../../components/FreteComprovanteBotao.vue'
import AvisoSeguroEtiqueta from '../../components/AvisoSeguroEtiqueta.vue'
import ListaColheita from '../../components/ListaColheita.vue'
import MensalidadeAvisoVendas from '../../components/MensalidadeAvisoVendas.vue'
import { useMercadoCtx } from './useMercado'
import type { Compra } from './tipos'
import { ehDespacho, entregaTipo, formatBRL, formatData, formatDataHora, nomeUser, statusType } from './useMercadoBase'
import { divisaoLinhas, ehCodigoDosCorreios, horasRecusa, linkMelhorRastreio, linkRastreioCorreios } from './useMercadoCarrinho'
import { mostraNotaFiscalVendedor, notaPendente, onReembolsoComprovanteAnexado, temNaoEntregue } from './useMercadoCompras'
import { devolucaoRecebidaDe, isStepActionable, isStepDone, podeRegistrarDevolucaoRecebida, workflowSteps } from './useMercadoVendas'
import { metodoIcone } from './useMercadoEntregas'

const {
  abrirAuditoria, abrirDenunciaComprador, abrirDevolucaoRecebida, abrirIrEntregasModal, abrirReembolso,
  irMinhasVendas,
  abrirResumoAno, acaoVendaPendente, alternarVendasModo, aplicarCompraAtualizada, aplicarVendasPreset,
  ativandoPush, authStore, baixarVendasCsv, cancelarVenda, compraStatusLabel, compraStatusType,
  conversarPedido, copiarDestinatarioNota, copiarRastreio, devolucaoAutoAceiteDias, devolucaoBusy,
  dispensarConvitePush, estiloItemClicavel, isStepUndoable, loadingPedidos, mostrarConvitePush,
  notaVendaAberta, onAtivarPush, onVendasDateChange, pagamentoManual, pedirAvanco,
  pedirConfirmarPagamento, pedirDesfazer, pedirRecusarComprovante, pendenciasColheitaDeGrupo,
  podeMexerNaBaixa, router, semAcessoProdutos, toggleVenda, totalVendasCanceladasRecorte,
  totalVendasEntreguesRecorte, totalVendasPendentesRecorte, vendas, vendasCanceladasRecorte,
  vendasCsvBaixando, vendasEntreguesRecorte, vendasExpandidas, vendasFilterOptions, vendasFiltradas,
  vendasFromDate, vendasModo, vendasPendentesRecorte, vendasPreset, vendasStatusFiltro, vendasToDate,
  verColheitaDoGrupo, verProdutoDoItem,
} = useMercadoCtx()

// Comprovante do reembolso anexado: o card mostra na hora (cópia local) e a
// lista é buscada de novo no servidor, em silêncio — a tela fica igual ao que
// está gravado, sem a pessoa precisar sair e voltar (2026-12-22).
function aoAnexarReembolso(c: Compra, cp: FreteComprovante) {
  onReembolsoComprovanteAnexado(c, cp)
  void irMinhasVendas(true)
}
</script>

<style scoped lang="sass">

// Etiquetas (2026-10-26): sugestões para tocar e colocar.
.colheita-aviso-grupo
    margin: 0 0 12px
    text-align: left

.colheita-aviso-texto
    font-size: 0.9rem
    margin-bottom: 8px

.colheita-aviso-botao
    background-color: rgb(24, 24, 28)
    white-space: normal
    height: auto
    padding: 6px 12px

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

.lista
  display: flex
  flex-direction: column
  gap: 8px

.pedido-titulo
  font-weight: 600
  // Same muted-white used for the TopMenu inactive-tab icons and for the
  // .produto-titulo on the listing cards — keeps every "title of an item in
  // a list" reading in the same visual register across the view (Minhas
  // compras + Minhas vendas + Meus anúncios + the cart modal lines).
  color: rgba(255, 255, 255, 0.82)

.pedido-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  margin-top: 2px

// Título de um bloco de metadados ("Endereço de entrega"): mesmo tamanho,
// em negrito e um pouco mais claro, logo acima do dado.
.pedido-sub-titulo
  font-weight: 700
  color: rgba(255, 255, 255, 0.82)
  margin-top: 6px

// Warn-tone variant for the "Comprador reportou não recebimento" note on
// the seller's venda row. Same size + position as `.pedido-sub` so the
// metadata stack stays uniform, but a desaturated red so it reads as a
// flag without screaming red-on-dark.
.pedido-sub-warn
  color: #e88c8c

// Container for the status tag + (optional) "Comprador não recebeu"
// dispute tag. Inline-flex so they sit together on the right of
// `.pedido-topo` and wrap to a new line on a narrow phone instead of
// pushing the título off the row.
.status-tags
  display: inline-flex
  gap: 6px
  flex-wrap: wrap
  justify-content: flex-end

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

// Botões principais do card de compra (Conversar / Linha do tempo):
// centralizados, maiores que as ações miúdas acima, 20px de respiro por cima
// — também entre as linhas quando quebram no celular, para a Linha do tempo
// manter os mesmos 20px acima dela.
.pedido-cta
  display: flex
  flex-wrap: wrap
  justify-content: center
  gap: 20px 10px
  margin-top: 20px
  // Largura = conteúdo (ícone + rótulo), não esticada.
  .n-button
    flex: 0 0 auto
    width: min-content
    white-space: nowrap

// Código de rastreio: o próprio código é o botão de copiar — azul (--cor-link,
// a cor de ação do app), monoespaçado, com o ícone padrão de copiar ao lado.
.rastreio-codigo
  display: inline-flex
  align-items: center
  gap: 6px
  padding: 2px 0
  margin-top: 2px
  border: 0
  background: none
  cursor: pointer
  color: var(--cor-link)
  font: inherit
  font-weight: 700
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace
  letter-spacing: 0.04em
  text-align: left

  &:hover, &:focus-visible
    text-decoration: underline
    outline: none

// Linha do rastreio: código à esquerda, link "Site dos Correios" (em duas
// linhas) à direita, alinhados pelo centro vertical.
.rastreio-linha
  display: flex
  justify-content: space-between
  align-items: center
  gap: 12px

.rastreio-site
  display: flex
  flex-direction: column
  align-items: flex-end
  line-height: 1.15
  font-size: 0.85rem
  font-weight: 700
  color: var(--cor-link)
  text-decoration: none
  white-space: nowrap

  &:hover, &:focus-visible
    text-decoration: underline

.batch-header
  padding: 10px 12px
  cursor: pointer
  transition: background-color 0.15s
  &:hover
    background-color: rgba(255, 255, 255, 0.05)
  &:focus-visible
    outline: 2px solid rgba(255, 255, 255, 0.35)
    outline-offset: -2px

.batch-chevron
  margin-left: 4px
  color: rgba(255, 255, 255, 0.5)

.batch-body
  padding: 0 12px 12px
  border-top: 1px solid rgba(255, 255, 255, 0.06)
  padding-top: 8px

// The whole listing of units inside a batch.
.batch-itens
  list-style: none
  margin: 8px 0 0
  padding: 0
  display: flex
  flex-direction: column
  gap: 6px

.batch-item
  display: flex
  flex-wrap: wrap
  align-items: baseline
  gap: 4px 8px
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.82)

// Product title on its own full-width line so the whole title always fits
// (wraps instead of truncating); qty + subtotal flow onto the next line.
.batch-item-nome
  flex: 0 0 100%
  white-space: normal
  overflow-wrap: anywhere
  font-weight: 500

// Card da entrega pendente: os itens ficam no meio (2026-12-13).
.entrega-itens-centro
  align-items: stretch
  text-align: center
  .batch-item
    justify-content: center
    width: 100%
  // O título ocupa a linha inteira do item e fica no meio (no celular ele
  // aparecia encostado à esquerda da quantidade).
  .batch-item-nome,
  .batch-item-qtd
    flex: 0 0 100%
    text-align: center

// Item titles are links to the product page — underline on hover so the
// affordance is discoverable without shouting on every row.
.batch-item-link
  cursor: pointer
  text-decoration: none
  color: inherit
  &:hover, &:focus-visible
    text-decoration: underline

// "de Fulano" — o produtor do item numa compra/venda de grupo multi-produtor.
.batch-item-produtor
  flex: 0 0 100%
  margin-top: -2px
  color: rgba(255, 255, 255, 0.55)
  font-size: 0.75rem

.batch-item-qtd
  color: rgba(255, 255, 255, 0.6)
  font-size: 0.8rem

.batch-item-sub
  margin-left: auto
  font-variant-numeric: tabular-nums

// Item de uma VENDA: nome e quantidade na cor da lente, para saltar aos
// olhos na hora de separar. O subtotal fica neutro (não é o que se separa).
// A cor vem por estilo no próprio elemento (`estiloItemSeparar`): por
// v-bind() no CSS a variável não chegava ao item e ele ficava branco.
.batch-item-separar
  .batch-item-nome
    font-weight: 700
  .batch-item-qtd
    font-size: 0.85rem

.batch-total-linha
  display: flex
  justify-content: space-between
  align-items: baseline
  margin-top: 10px
  padding-top: 8px
  border-top: 1px solid rgba(255, 255, 255, 0.06)
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.82)

// Tick row of checkboxes for Pago / Separar / Conferir / Entregar. The
// per-step `disabled` state on the n-checkbox already greys out the
// non-actionable boxes; this row just lays them out evenly and gives the
// labels the same muted-white tone as the rest of the pedido metadata.
.workflow-row
  display: flex
  flex-wrap: wrap
  gap: 12px
  margin-top: 10px
  padding: 8px 10px
  background: rgba(255, 255, 255, 0.03)
  border-radius: 6px

  :deep(.n-checkbox)
    font-size: 0.82rem

// Status filter chips above the vendas list. `flex-wrap` so the row
// breaks cleanly on a phone (we have 8 chips, more than fit on one line).
.status-filter-row
  display: flex
  flex-wrap: wrap
  gap: 6px
  margin-bottom: 12px

// Vendas feitas e Histórico de entregas: um chip por linha (ver comentário no template).
.status-filter-row--coluna
  flex-direction: column
  align-items: flex-start

// Histórico de entregas: 30px de ar acima do chip "Todos …" que abre cada
// fileira (tipos de entrega, tipos de pagamento, entregadores).
.status-filter-row--coluna .chip-todos
  margin-top: 30px

.status-filter-count
  opacity: 0.65
  margin-left: 2px

// "Estados da compra" acima dos chips de Vendas feitas (2026-10-27).
.estados-titulo
  text-align: left
  font-size: 1.05rem
  margin: 0 0 8px

.status-filter-row--estados
  margin-bottom: 60px

// Foto da conferência no card de VENDA — espelho do comprovante aberto
// (ComprovantesPix, modo sem dropdown + centralizado): título centrado com
// 35px de ar em cima, linhas rótulo/valor à esquerda, imagem centrada com teto
// de 320px e toque para ampliar (data-lightbox → FotoLightbox).
.conferencia-foto
  margin: 0 0 20px

// Título no padrão dos blocos do card (`.pedido-sub-titulo`, como "Endereço
// de entrega" e os títulos do Histórico de entregas): centrado, 30px de ar.
.conferencia-foto-titulo
  text-align: center
  margin: 30px 0 8px

.conferencia-foto-dados
  margin: 0 0 6px 8px
  padding: 0
  display: flex
  flex-direction: column
  gap: 3px

.conferencia-foto-dado
  display: flex
  align-items: baseline
  gap: 6px
  font-size: 0.9rem
  line-height: 1.35

  dt
    font-weight: 700
    margin: 0

  dd
    margin: 0
    font-weight: 400

.conferencia-foto-midia
  max-width: 320px
  margin: 0 auto

  img
    max-width: 100%
    border-radius: 6px
    display: block
    margin: 0 auto
    cursor: zoom-in

// Matches MinhasPlantas's `.bottom-action-btn` shape: vertical icon-on-top /
// label-below stack, smaller label font, subtle hover. Mercado adds an
// `.active` modifier (Comprar/Vender is a toggle, unlike MinhasPlantas's
// pure-action buttons) — the active state is signaled by Naive UI's dark-
// theme primary (`#7fe7c4`, the same color TopMenu's n-tabs underline and
// active-tab text fade to) AND a 2px line at the top edge, mirroring
// TopMenu's underline but flipped to the top because this is the bottom
// bar.
//
// The line is a `::before` pseudo-element so the button's content doesn't
// shift between states (an alternative border-top would change the box
// model on toggle). Always rendered as transparent + transitioned to the
// primary when active for a smooth color-fade indicator.
.bottom-action-btn
  position: relative
  flex: 1
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: 3px
  background: none
  border: none
  cursor: pointer
  color: rgba(255, 255, 255, 0.75)
  font-size: 0.72rem
  font-family: inherit
  padding: 0
  transition: background-color 0.15s, color 0.15s

  &::before
    content: ''
    position: absolute
    top: 0
    left: 0
    right: 0
    height: 2px
    background-color: transparent
    transition: background-color 0.15s

  &:hover
    background-color: rgba(255, 255, 255, 0.06)
    color: #fff

  &:active
    background-color: rgba(255, 255, 255, 0.1)

  &.active
    color: #7fe7c4

    &::before
      background-color: #7fe7c4

// Lens (grupo context): the active Comprar/Vender accent matches the top
// menu's amber (App.vue's lens theme override tints the whole app) instead
// of the brand green — the sub-tab strip above already flips via the theme
// override; this closes the gap for the custom bottom bar.
.bottom-action-bar.lens-grupo
  .bottom-action-btn.active
    color: #e8a24a

    &::before
      background-color: #e8a24a

// Toggle "todas × pendentes" de Vendas feitas (2026-10-27): os mesmos
// botões do filtro de período, só que cada um carrega um contador — "4
// vendas" no tamanho do algarismo do contador do histórico, e o resto
// (pendentes · R$ … no recorte) no corpo do botão. Altura livre para
// quebrar em duas linhas no celular.
.vendas-toggle
  margin: 2px 0 12px
  // Duas fileiras: pendentes | entregues, e embaixo o botão largo.
  flex-wrap: wrap
  .vendas-toggle-btn--largo
    flex: 1 0 100% !important
  .vendas-toggle-btn
    flex: 1
    height: auto
    min-height: 34px
    padding: 6px 8px
    white-space: normal
    :deep(.n-button__content)
      display: flex
      flex-direction: column
      align-items: center
      gap: 1px
      line-height: 1.2
  .vendas-toggle-num
    font-size: clamp(1rem, 4.8vw, 1.35rem)
    font-weight: 600
  .vendas-toggle-resto
    font-size: 0.8rem
    opacity: 0.9

// Picker do comprovante no modal de reembolso (mesmo visual do FreteComprovanteBotao).
.fc-bloco
  display: flex
  align-items: center
  gap: 8px
  flex-wrap: wrap
  margin: 8px 0

.reembolso-bloco
  margin: 6px 0 8px
  display: flex
  flex-direction: column
  gap: 6px

.reembolso-ok
  color: #8fd19e

.reembolso-e2e code
  font-size: 11px
  word-break: break-all

.reembolso-contestado-badge
  font-size: 12px
  padding: 6px 8px
  border-radius: 6px
  border: 1px solid rgba(240, 180, 41, 0.5)
  background: rgba(240, 180, 41, 0.08)
  display: flex
  flex-direction: column
  gap: 2px

.reembolso-contestado-nota
  font-style: italic
  opacity: 0.85

// Cards de Vendas feitas e de Compras feitas no desenho do Histórico de
// entregas (2026-11-19):
// cabeçalho como o da gaveta (etiqueta, nome, data · total à direita) e, no
// corpo, os títulos de bloco centrados com 30px de ar, como lá. Só os blocos
// simples (endereço, rastreio, itens) entram; etapas, pagamento, nota e
// botões ficam como estavam.
.venda-header-linha
  display: flex
  justify-content: space-between
  align-items: flex-start
  gap: 10px

.venda-header-direita
  display: inline-flex
  align-items: center
  gap: 4px
  white-space: nowrap

.venda-header-tags
  margin-top: 6px
  justify-content: flex-start

.venda-detalhe
  > .pedido-sub-titulo
    text-align: center
    margin-top: 30px
  > .pedido-sub-titulo + .pedido-sub
    text-align: center
  > .rastreio-linha
    justify-content: center

// Minhas compras: títulos de bloco ("Endereço de entrega", "Itens do pedido",
// "Foto do pedido na conferência"…) do mesmo tamanho dos do modal Pagamento
// PIX (`.checkout-bloco-titulo`), a pedido (2026-11-23). O card de Vendas
// feitas usa a mesma classe desde o mesmo dia: os dois cards têm um desenho só.
.compra-detalhe .pedido-sub-titulo
  font-size: 1.36rem

// O título dos comprovantes ("Pagamento", "Correios", "Reembolso") vive
// dentro do ComprovantesPix (estilo scoped de lá), por isso o :deep. Mesmo
// desenho dos outros títulos de bloco: tamanho, cor e 30px de ar acima.
.compra-detalhe :deep(.cp-titulo)
  font-size: 1.36rem
  color: rgba(255, 255, 255, 0.82)
  margin-top: 30px

// "Código Pix e QR Code usados neste pagamento": 50px de ar acima e 30px
// abaixo (a pedido, 2026-11-23) — os 30px de baixo coincidem com o ar do
// título "Pagamento" que vem em seguida.
.compra-detalhe :deep(.pix-usado)
  margin: 50px 0 30px

.proc-header
  display: flex
  flex-direction: column
  align-items: flex-start
  gap: 3px
  text-align: left

.proc-badge
  align-self: flex-start
  font-size: 0.72em
  padding: 1px 7px
  border-radius: 10px
  background: rgba(255, 255, 255, 0.1)
  white-space: nowrap
  &.metodo-local
    background: rgba(91, 141, 239, 0.3)
  &.metodo-correios
    background: rgba(232, 162, 74, 0.3)
  &.metodo-retirada
    background: rgba(99, 226, 183, 0.3)

.proc-rotulo
  font-weight: 600

.proc-data
  opacity: 0.55
  font-size: 0.82em

.proc-total
  font-variant-numeric: tabular-nums
  white-space: nowrap

// O corpo da gaveta: os mesmos blocos centrados do card antigo do histórico.
.entrega-detalhe
  text-align: center
  .entrega-titulo
    margin-top: 30px
  // Listas (itens, valores) e linhas rótulo/valor no desenho do card da
  // compra (2026-11-23): alinhadas à esquerda, valor à direita.
  .batch-itens,
  .conferencia-foto-dados
    text-align: left
  .pedido-topo
    justify-content: center
  .entrega-centro
    text-align: center

// Filtro de período do histórico — mesma receita do .gastos-filtro de
// Minhas finanças (presets + dois pickers de data lado a lado).
.hist-filtro
  display: flex
  flex-direction: column
  gap: 8px
  margin: 8px 0 18px

.filtro-presets
  display: flex
  gap: 8px
  justify-content: space-around

.vendas-csv
  display: flex
  flex-direction: column
  align-items: center
  gap: 10px
  padding: 14px 12px
  margin: 12px -12px -12px
  background: var(--janela-rodape)
  border-top: 1px solid #ffffff15
  border-radius: 0 0 11px 11px

.hist-filtro--vendas
  margin-bottom: 40px

.vendas-csv-label
  font-size: 0.8rem
  opacity: 0.7
  text-align: center

.filtro-datas
  display: flex
  align-items: center
  gap: 8px

.filtro-sep
  opacity: 0.5
  flex-shrink: 0
</style>
