<template>
  <n-dialog-provider>
    <div class="mercado">
      <!--
        The top-level "Mercado" h1 was removed: each tab content area now
        carries its own `.view-titulo` heading (Produtos, Minhas compras,
        Meus anúncios, Minhas vendas), so a single shared title would just
        duplicate the per-view title beneath it. The page identity is
        already telegraphed by the active app-nav icon in TopMenu.
      -->

      <!-- ══════════════ COMPRAR ══════════════ -->
      <!-- A vitrine segue a LENTE: sem lente, a pessoa compra em seu nome;
           sob a lente do grupo, a pessoa compra EM NOME do grupo (CNPJ,
           endereço do grupo, nota fiscal obrigatória) — sem perguntar "como
           quem". As abas são as mesmas nos dois casos (Feirinha / Compras);
           o que muda é de quem é o pedido e de quem é a lista. -->
      <template v-if="modo === 'comprar'">
        <!--
          The 🛒 button used to live here; it moved into TopMenu's icons row
          (alongside notifications) where the CartIcon component now
          renders the count badge and opens this view's cart modal.
        -->
        <!--
          Teleported into TopMenu's `#topmenu-actions-slot` so the
          Produtos/Minhas-compras sub-tabs live in the *remaining space to
          the left of the cart/notif icons* — instead of taking their
          own strip beneath the menu. The teleport target sits inside the
          already-fixed `.containerDoContainer` from TopMenu.vue, so this
          strip pins to the top of the viewport for free; no separate
          sticky/scroll-hide logic needed here anymore.
        -->
        <!--
          Icon-only sub-tabs, same shape as TopMenu's app-nav: `n-icon` size
          20 + inline SVG with `fill="currentColor"`, so the icon tracks the
          active/inactive tab colour the same way. `title` gives a hover
          tooltip and screen-reader label since the text is gone.
            • Produtos       → favicon brand mark (browse the marketplace)
            • Minhas compras → stacked cash (money spent on orders)
        -->
        <Teleport to="#topmenu-actions-slot">
          <n-tabs
            :value="comprarView"
            type="line"
            justify-content="space-evenly"
            class="mercado-subtabs"
            @update:value="onComprarViewChange"
            @click.capture="onSubTabClick"
          >
            <n-tab-pane name="produtos">
              <template #tab>
                <n-icon :size="20" title="Produtos" style="vertical-align: middle;">
                  <!-- Icon version of /favicon.png — same brand mark as the
                       Mercado top-tab and the bottom "Comprar" button. -->
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" fill-rule="evenodd" d="M12,1A11,11 0 1,0 12,23A11,11 0 1,0 12,1ZM18.6,11.4C18.6,10.73 18.06,10.2 17.4,10.2H13.61L14.18,7.46C14.2,7.4 14.2,7.33 14.2,7.27C14.2,7.02 14.1,6.79 13.94,6.63L13.3,6L9.35,9.95C9.13,10.17 9,10.47 9,10.8V16.8A1.2,1.2 0 0,0 10.2,18H15.6C16.1,18 16.52,17.7 16.7,17.27L18.52,13.04C18.57,12.9 18.6,12.76 18.6,12.6V11.4M5.4,18H7.8V10.8H5.4V18Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane name="compras">
              <template #tab>
                <!--
                  Same stacked-cash glyph the Vender side uses for "Minhas
                  vendas" — both tabs surface money that changed hands
                  (spent here, received there), so the shared icon reads as
                  "financial movement" on either side of the marketplace.
                -->
                <n-icon :size="20" title="Compras" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M5,6H23V18H5V6M14,9A3,3 0 0,1 17,12A3,3 0 0,1 14,15A3,3 0 0,1 11,12A3,3 0 0,1 14,9M9,8A2,2 0 0,1 7,10V14A2,2 0 0,1 9,16H19A2,2 0 0,1 21,14V10A2,2 0 0,1 19,8H9M1,10H3V20H19V22H1V10Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
          </n-tabs>
        </Teleport>

        <template v-if="comprarView === 'produtos'">
          <!-- View title — same shape AtualizarPlanta uses (centered .container -->
          <!-- wrapper, `view-titulo` matches that view's h1 styling). -->
          <div class="container">
            <TituloSticky :texto="NOME_DA_FEIRINHA" icone="mercado" />
          </div>
          <div class="container search-container">
            <n-input v-model:value="busca" placeholder="Buscar produtos…" clearable @update:value="onBuscaInput" />
          </div>
          <!-- Pin de localização: OBRIGATÓRIO antes de oferecer os produtos —
               entrega local e retirada no local só valem na região que o
               vendedor atende, então sem a cidade do comprador a vitrine não
               tem o que prometer. Filtros e grade só aparecem com pin. -->
          <div class="container">
            <LocalizacaoComprador @mudou="onLocalizacaoMudou" />
          </div>
          <div v-if="localizacao.temPin" class="container">
            <!-- Filtros sempre à vista (2026-11-19), sem o "Filtros ▾": preço
                 mínimo e máximo numa linha, a ordem em três etiquetas na
                 linha de baixo. O filtro por unidade de medida saiu. -->
            <div class="filtros-preco" data-test="filtros-preco">
              <n-input-number v-model:value="precoMin" placeholder="R$ mín" :min="0" size="small" class="filtro-preco" @update:value="aplicarFiltros" />
              <n-input-number v-model:value="precoMax" placeholder="R$ máx" :min="0" size="small" class="filtro-preco" @update:value="aplicarFiltros" />
            </div>
            <div class="filtros-ordem" data-test="filtros-ordem" role="group" aria-label="Ordenar">
              <n-button
                v-for="o in ordenarOptions" :key="o.label"
                size="small" round type="info" :ghost="ordenar !== o.value"
                :aria-pressed="ordenar === o.value"
                @click="ordenar = o.value; aplicarFiltros()"
              >{{ o.label }}</n-button>
            </div>
          </div>
          <div v-if="localizacao.temPin && !pixConfigurado" class="container">
            <n-alert type="warning" :show-icon="true" size="small">
              Pagamento PIX não está configurado neste servidor — você pode navegar, mas a compra ficará indisponível.
            </n-alert>
          </div>

          <div v-if="localizacao.temPin" class="container">
            <FiltroEtiquetas :etiquetas="etiquetasFeed" :model-value="etiquetaFiltro" @update:model-value="filtrarPorEtiqueta" />
            <n-spin v-if="loadingProdutos" />
            <n-empty
              v-else-if="produtos.length === 0"
              :description="produtosOcultos > 0
                ? `Nenhum vendedor atende ${localizacao.rotulo} ainda`
                : 'Nenhum produto à venda'"
            />
            <div v-else class="grid" :class="{ 'grade-economica': economizarCards }">
              <!-- Federação (D116): os anúncios de outras feirinhas vêm na
                   MESMA lista e ordem; só o cartão é outro (sem carrinho, o
                   toque leva à feirinha de origem). -->
              <template v-for="p in produtos" :key="p.id">
              <CartaoFederado
                v-if="p.federado"
                :data-produto-id="p.id"
                :item="(p as unknown as ItemFederado)"
                etiquetas-filtram
                :pode-moderar="podeModerarEtiquetas"
                @filtrar-etiqueta="filtrarPelaEtiquetaDoCard"
                @ocultado="loadProdutos"
              />
              <ProdutoCard
                v-else
                :data-produto-id="p.id"
                :produto="p"
                :comprou="comprouProduto(p.id)"
                :is-own="isOwnProduto(p)"
                :minha-nota="p.minha_nota ?? 0"
                show-compartilhar
                :tags-editaveis="podeModerarEtiquetas"
                etiquetas-filtram
                @editar-tags="abrirTagsModeracao"
                @filtrar-etiqueta="filtrarPelaEtiquetaDoCard"
                @ver-produto="verProduto"
                @ver-provenancia="(payload) => verProvenancia(payload.kind, payload.id, p.id)"
                @go-vendedor="goToVendedor"
                @go-grupo="goToGrupo"
              />
              </template>
            </div>
            <p v-if="produtos.length > 0 && produtosOcultos > 0" class="fora-da-area">
              {{ produtosOcultos }} {{ produtosOcultos === 1 ? 'anúncio oculto' : 'anúncios ocultos' }} —
              não chegam em {{ localizacao.rotulo }}.
            </p>
            <div v-if="!loadingProdutos && temMaisProdutos" class="ver-mais" data-test="mercado-ver-mais">
              <n-button type="info" ghost block :loading="carregandoMais" data-test="mercado-ver-mais-botao" @click="verMaisProdutos">Ver mais</n-button>
              <span class="ver-mais-info">{{ produtos.length }} de {{ produtosTotal }} anúncios</span>
            </div>
          </div>
        </template>

        <div v-else class="container">
          <TituloSticky :texto="grupoContexto ? 'Compras do grupo' : 'Minhas Compras'" icone="compras" />
          <!-- Sob a lente a lista é a do GRUPO (compras em nome dele): porta
               sempre visível, trancada e explicada sem compras/visualizar. -->
          <!-- Compra em nome do grupo desligada para o lançamento (2026-11-28,
               utils/recursos.ts): sob a lente, no lugar da lista do grupo, o
               aviso e a saída para as compras pessoais. -->
          <n-alert v-if="compraPeloGrupoDesligada" type="info" :show-icon="false" style="margin-bottom: 12px;" data-test="compras-grupo-desligadas">
            <strong>Só a pessoa física pode comprar.</strong>
            <div style="font-size: 13px; margin: 4px 0 8px;">
              Atuando como grupo não há compras. Para ver as suas compras
              ou comprar, saia de {{ grupoContexto?.nome ?? 'este grupo' }}.
            </div>
            <n-button size="small" type="info" ghost data-test="compras-grupo-sair" @click="sairDoGrupoParaComprar">Sair do grupo e ver minhas compras</n-button>
          </n-alert>
          <AcessoTag v-if="grupoContexto && !compraPeloGrupoDesligada" :nivel="acessoDe('compras')" :sem-acesso="semAcessoCompras" />
          <GrupoAcessoPainel v-if="semAcessoCompras && !compraPeloGrupoDesligada" funcionalidade="compras" titulo="Compras do grupo" />
          <!-- Período das compras — mesmo filtro de Minhas finanças e Minhas
               vendas: presets + dois pickers, recorte no cliente sobre a lista
               já carregada. Fora do v-if de loading para o picker não
               desmontar no meio de uma seleção. -->
          <div v-if="!semAcessoCompras && !compraPeloGrupoDesligada" class="hist-filtro">
            <div class="filtro-presets">
              <n-button size="small" :type="comprasPreset === '7' ? 'primary' : 'default'" @click="aplicarComprasPreset(7)">7 dias</n-button>
              <n-button size="small" :type="comprasPreset === '30' ? 'primary' : 'default'" @click="aplicarComprasPreset(30)">30 dias</n-button>
              <n-button size="small" :type="comprasPreset === 'all' ? 'primary' : 'default'" @click="aplicarComprasPreset('all')">Tudo</n-button>
            </div>
            <div class="filtro-datas">
              <n-date-picker
                v-model:value="comprasFromDate"
                type="date"
                size="small"
                clearable
                input-readonly
                format="dd/MM/yyyy"
                placeholder="Início"
                style="flex: 1;"
                @update:value="onComprasDateChange"
              />
              <span class="filtro-sep">→</span>
              <n-date-picker
                v-model:value="comprasToDate"
                type="date"
                size="small"
                clearable
                input-readonly
                format="dd/MM/yyyy"
                placeholder="Fim"
                style="flex: 1;"
                @update:value="onComprasDateChange"
              />
            </div>
          </div>
          <!-- Convite de push para quem COMPRA (2026-11-21): mesmo convite de
               Vendas feitas, com o texto do comprador. Só com permissão ainda
               não decidida e ao menos uma compra; "Agora não" dispensa por
               sessão de navegador (a mesma dispensa vale para os dois). -->
          <n-alert
            v-if="mostrarConvitePushCompras"
            type="info"
            style="margin-bottom: 12px;"
            :show-icon="false"
            data-test="convite-push-compras"
          >
            <strong>🔔 Quer saber na hora o que acontece com a sua compra?</strong>
            <div style="font-size: 13px; margin: 4px 0 8px;">
              Ative os avisos no celular e fique sabendo a cada passo — pagamento
              confirmado, pedido separado, conferido e entregue — mesmo com o
              app fechado. Sem som entre 21h e 7h.
            </div>
            <n-space size="small">
              <n-button size="small" type="primary" :loading="ativandoPush" @click="onAtivarPush('compras')">
                Ativar avisos
              </n-button>
              <n-button size="small" quaternary @click="dispensarConvitePush">
                Agora não
              </n-button>
            </n-space>
          </n-alert>
          <n-spin v-if="loadingPedidos" />
          <n-empty
            v-else-if="comprasVisiveis.length === 0"
            :description="compras.length > 0
              ? 'Nenhuma compra neste período'
              : (grupoContexto ? 'O grupo ainda não fez nenhuma compra em seu nome' : 'Você ainda não comprou nada')"
          />
          <div v-else class="lista">
            <!--
              Each Compra is a "batch": one purchase from one vendor that can
              hold many units (groceries are bought in mixed quantities/units).
              The header is the tap-target and always shows the seller, amount
              paid, date and the batch's state; expanding it reveals the whole
              item listing plus the per-order actions (incl. WhatsApp).
            -->
            <div
              v-for="c in comprasVisiveis"
              :key="c.id"
              class="batch-card"
              :class="{ aberto: comprasExpandidas[c.id] }"
              :data-compra-id="c.id"
            >
              <div
                class="batch-header"
                role="button"
                tabindex="0"
                :aria-expanded="!!comprasExpandidas[c.id]"
                @click="toggleCompra(c.id)"
                @keydown.enter.prevent="toggleCompra(c.id)"
                @keydown.space.prevent="toggleCompra(c.id)"
              >
                <!-- Cabeçalho no desenho das gavetas do Histórico de entregas
                     (2026-11-19, igual ao card de Vendas feitas): etiqueta
                     colorida do tipo de entrega, quem vendeu em negrito,
                     data e itens em letra miúda; o total à direita. A
                     etiqueta de estado segue embaixo. -->
                <div class="venda-header-linha">
                  <div class="proc-header">
                    <span v-if="c.frete" class="proc-badge" :class="'metodo-' + (c.frete.metodo ?? 'outro')">{{ metodoIcone(c.frete.metodo ?? null) }} {{ entregaTipo(c) }}</span>
                    <span class="proc-rotulo pedido-titulo">{{ nomeVendedorCompra(c) }}</span>
                    <span class="proc-data">
                      {{ formatData(c.criado_em) }} ·
                      {{ c.itens?.length ?? 0 }} {{ (c.itens?.length ?? 0) === 1 ? 'item' : 'itens' }}
                    </span>
                    <!-- Compra do grupo: quem fez a compra em nome dele. -->
                    <span v-if="c.comprador_grupo?.por" class="proc-data">por {{ c.comprador_grupo.por }}</span>
                  </div>
                  <span class="venda-header-direita">
                    <strong class="proc-total">{{ formatBRL(c.total) }}</strong>
                    <span class="batch-chevron">{{ comprasExpandidas[c.id] ? '▴' : '▾' }}</span>
                  </span>
                </div>
                <span class="status-tags venda-header-tags">
                  <!-- Minhas Compras: nenhuma tag azul — azul aqui é ação
                       (botões/links); "comprovante enviado" vai em verde. -->
                  <n-tag size="small" :type="compraStatusTypeComprador(c)" round>{{ compraStatusLabel(c) }}</n-tag>
                </span>
                <!-- Quem responde pela venda: documento do vendedor. Saiu da
                     vitrine (2026-10-31) e aparece só para quem comprou. -->
                <div v-if="c.vendedor_documento_exibicao" class="pedido-sub" data-test="pedido-vendedor-doc">
                  Vendido por {{ nomeVendedorCompra(c) }} · {{ c.vendedor_documento_exibicao }}
                </div>
              </div>

              <div v-if="comprasExpandidas[c.id]" class="batch-body venda-detalhe compra-detalhe">
                <!-- Sem "Vendedor: …" aqui: o nome já é o título do card. -->
                <!-- CPF que ficou gravado neste pedido (2026-11-22): quem
                     comprou vê o que quem vendeu recebeu para a nota. -->
                <template v-if="c.comprador_cpf">
                  <div class="pedido-sub pedido-sub-titulo">CPF no pedido</div>
                  <div class="pedido-sub" data-test="compra-comprador-cpf">{{ c.comprador_cpf }}</div>
                </template>
                <!-- Endereço de ENTREGA (o do comprador, escolhido no checkout):
                     título em negrito em cima, endereço embaixo, sem emoji. -->
                <template v-if="c.endereco">
                  <div class="pedido-sub pedido-sub-titulo">Endereço de entrega</div>
                  <div class="pedido-sub">{{ c.endereco.resumo }}</div>
                </template>
                <!-- Delivery levado por motoboy: quem comprou vê o nome de quem aceitou. -->
                <template v-if="c.frete?.motoboy && c.status !== 'entregue'">
                  <div class="pedido-sub pedido-sub-titulo">Entrega por motoboy</div>
                  <div class="pedido-sub" data-test="compra-motoboy">{{ c.frete.motoboy.nome }}</div>
                </template>
                <!-- Código de rastreio informado por quem postou — a resposta
                     de "cadê meu pedido?" sem precisar perguntar ao vendedor. -->
                <template v-if="c.frete?.rastreio">
                  <div class="pedido-sub pedido-sub-titulo">Código de rastreio</div>
                  <!-- O código é o botão: azul (cor de ação), toque copia. -->
                  <div class="rastreio-linha">
                    <button type="button" class="rastreio-codigo" title="Copiar o código de rastreio" @click="copiarRastreio(c.frete.rastreio)">
                      <span>{{ c.frete.rastreio }}</span>
                      <n-icon :size="15" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z" /></svg></n-icon>
                    </button>
                    <a v-if="ehCodigoDosCorreios(c.frete.rastreio)" class="rastreio-site" :href="linkRastreioCorreios(c.frete.rastreio)" target="_blank" rel="noopener" title="Acompanhar no site dos Correios">
                      <span>Site dos</span><span>Correios</span>
                    </a>
                    <!-- Outras transportadoras (2026-12-13): o Melhor Rastreio, do
                         Melhor Envio, acompanha os códigos das etiquetas compradas por lá. -->
                    <a v-else class="rastreio-site" :href="linkMelhorRastreio(c.frete.rastreio)" target="_blank" rel="noopener" title="Acompanhar no Melhor Rastreio" data-test="rastreio-melhor-rastreio">
                      <span>Acompanhar</span><span>a entrega</span>
                    </a>
                  </div>
                </template>

                <!-- The whole listing: every unit bought in this batch. Each
                     title links to the product page (which shows the status if
                     the listing is no longer live); numa compra de grupo cada
                     item também credita seu produtor. -->
                <div class="pedido-sub pedido-sub-titulo">Itens do pedido</div>
                <ul class="batch-itens">
                  <!-- Como o pedido chega, antes dos itens e no mesmo estilo:
                       "Entrega", o tipo e o valor (retirada = R$ 0,00). -->
                  <li v-if="c.frete" class="batch-item">
                    <span class="batch-item-nome">Entrega</span>
                    <span class="batch-item-qtd">{{ entregaTipo(c) }}</span>
                    <span class="batch-item-sub">{{ formatBRL(c.frete.valor ?? 0) }}</span>
                  </li>
                  <!-- Itens na cor da lente, como nas vendas (2026-11-19): o
                       que foi comprado salta no meio do resto do card. -->
                  <li v-for="it in c.itens" :key="it.id" class="batch-item batch-item-separar">
                    <a
                      class="batch-item-nome batch-item-link"
                      :style="estiloItemSeparar"
                      role="link"
                      tabindex="0"
                      title="Ver o anúncio deste produto"
                      @click.stop="verProdutoDoItem(it)"
                      @keydown.enter.prevent="verProdutoDoItem(it)"
                    >{{ it.titulo || 'Item' }}</a>
                    <span v-if="c.grupo_vendedor && it.vendedor" class="batch-item-produtor">
                      de {{ nomeUser(it.vendedor) }}
                    </span>
                    <!-- Só a quantidade (sem unidade): a unidade já está no
                         título do anúncio. -->
                    <span class="batch-item-qtd" :style="estiloItemSeparar">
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
                  <span>Total pago</span>
                  <strong>{{ formatBRL(c.total) }}</strong>
                </div>

                <!-- Divisão do pagamento (plataforma × grupo × frete × produtor). -->
                <!-- Mesmo desenho de "Itens do pedido" (2026-11-23): título de
                     bloco, lista nome / detalhe / valor e a linha de total —
                     igual ao cartão do Pagamento PIX (`divisaoLinhas`). -->
                <template v-if="divisaoLinhas(c).length">
                  <div class="pedido-sub pedido-sub-titulo" data-test="compra-divisao-titulo">Para onde vai o seu dinheiro</div>
                  <ul class="batch-itens" data-test="compra-divisao">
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
                  Comprovantes do Pix (modo manual) — espelho do card de
                  Vendas feitas: histórico append-only, o conferido na baixa
                  marcado, anexos posteriores datados. Anexar fica no botão em
                  .pedido-acoes abaixo, sem precisar reabrir o modal do PIX.
                -->
                <!-- Aberto e com título centralizado dizendo qual é: no mesmo
                     card pode haver o comprovante da compra E o(s) do
                     reembolso logo abaixo. -->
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
                <!-- Reembolso por fora: o vendedor anexou a prova da
                     devolução? O comprador confere e confirma que o dinheiro
                     caiu — o vendedor é avisado e o ciclo fecha. -->
                <!-- Também em pedido CANCELADO que pode dever dinheiro (o
                     servidor manda `reembolso` quando o comprovante de
                     pagamento ficou sem recusa, ou quando o vendedor já
                     anexou a prova da devolução). -->
                <div v-if="c.reembolso" class="reembolso-bloco">
                  <div v-if="c.devolucao?.devolvido_valor && c.status !== 'reembolsado'" class="pedido-sub" data-test="devolucao-parcial-compra">
                    Devolução de parte do pedido: <strong>{{ formatBRL(c.devolucao.devolvido_valor) }}</strong> a receber de volta.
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
                    Identificador Pix: <code>{{ c.reembolso.e2e_id }}</code> — procure este código no extrato do seu banco.
                  </div>
                  <div v-if="c.reembolso?.confirmado_em" class="pedido-sub reembolso-ok">
                    {{ c.reembolso.encerrado_auto
                      ? `✅ Reembolso considerado recebido (sem contestação no prazo) · ${formatDataHora(c.reembolso.confirmado_em)}`
                      : `✅ Você confirmou o reembolso · ${formatDataHora(c.reembolso.confirmado_em)}` }}
                  </div>
                  <template v-else-if="c.reembolso?.comprovante">
                    <div v-if="c.reembolso.contestado_em" class="pedido-sub reembolso-contestado">
                      ⚠️ Você contestou este reembolso · {{ formatDataHora(c.reembolso.contestado_em) }}.
                      O vendedor foi avisado; se ele reenviar o comprovante você recebe um aviso.
                      Se o valor cair depois, confirme abaixo.
                    </div>
                    <div v-else class="pedido-sub">O vendedor anexou o comprovante acima. O valor já caiu na sua conta?</div>
                    <!-- Mesmo esquema do "Pagar com PIX" (fundo preto, borda e
                         letras na cor, largura do texto, centrado): azul para
                         confirmar, vermelho para contestar. -->
                    <template v-if="podeGerenciar('compras')">
                    <n-button
                      type="info"
                      ghost
                      size="small"
                      class="cta-pix"
                      style="margin-top: 20px;"
                      :loading="reembolsoConfirmando === c.id"
                      :disabled="reembolsoConfirmando !== null"
                      @click="abrirConfirmarReembolso(c)"
                    >
                      Recebi o reembolso
                    </n-button>
                    <n-button
                      v-if="!c.reembolso.contestado_em"
                      type="error"
                      ghost
                      size="small"
                      class="cta-pix"
                      style="margin-top: 20px;"
                      :disabled="reembolsoConfirmando !== null"
                      @click="abrirContestarReembolso(c)"
                    >
                      Não recebi o reembolso
                    </n-button>
                    </template>
                  </template>
                  <div v-else class="pedido-sub">
                    {{ c.status === 'cancelado'
                      ? 'Pedido cancelado depois do seu comprovante: aguardando o vendedor devolver o valor e anexar o comprovante — você recebe um aviso.'
                      : 'Aguardando o vendedor devolver o valor e anexar o comprovante — você recebe um aviso.' }}
                  </div>
                </div>
                <!-- Anexar/trocar comprovante vive SÓ no modal "Pagar com
                     PIX", junto do QR, e só enquanto o pedido aguarda
                     pagamento — depois da baixa o histórico acima é leitura:
                     o que o vendedor conferiu é imutável e nada mais entra
                     (o servidor recusa igualmente). -->

                <!-- Foto da conferência: como o pedido saiu para entrega,
                     registrada pelo vendedor na etapa "Conferido". Visível
                     para o comprador — é o retrato do estado real da
                     mercadoria caso haja disputa sobre como ela chegou. -->
                <!-- Mesmo desenho do comprovante aberto e do card de venda
                     (2026-11-19; antes era uma miniatura com link): título
                     de bloco do card, linhas rótulo/valor, imagem centrada,
                     toque para ampliar. -->
                <div v-if="c.workflow?.conferido?.imagem_url" class="conferencia-foto" data-test="conferencia-foto-compra">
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
                <div v-if="devolucaoRecebidaDe(c)" class="conferencia-foto" data-test="devolucao-recebida-compra">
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

                <!-- Ações em duas linhas: primeiro o CAMINHO FELIZ do pedido
                     (pagar + comprovante), depois o resto (cancelar, disputa,
                     conversa) — o destrutivo não disputa espaço com o fluxo. -->
                <!-- Ação principal sozinha na linha, CENTRADA — o caminho
                     feliz do pedido não disputa canto com nada. -->
                <!-- Comprovante recusado pelo vendedor (D37): sem acusação,
                     só o que não bateu — e o caminho: conferir e reenviar. -->
                <div v-if="c.status === 'pending' && c.pix?.comprovante?.rejeitado_em" class="reembolso-contestado-badge">
                  <strong>⚠️ Comprovante não confere</strong> · {{ formatDataHora(c.pix.comprovante.rejeitado_em) }}
                  <div>O vendedor não encontrou esse pagamento no extrato{{ motivoRecusaTexto(c.pix.comprovante) ? ` (${motivoRecusaTexto(c.pix.comprovante)})` : '' }}.</div>
                  <div>Confira os dados do Pix e envie um comprovante novo em “Pagar com PIX” — sem reenvio em {{ horasRecusa }}h o pedido é cancelado e os itens liberados.</div>
                </div>
                <!-- Ações do lado comprador (pagar, cancelar, não recebi,
                     desistir, nota): sob a lente só com compras/gerenciar —
                     quem só visualiza lê a compra e conversa/vê a linha do
                     tempo. Sem lente, sempre. -->
                <!-- Mesmo esquema do "Pagar com PIX" do carrinho: fundo
                     preto, letras e borda azuis, largura do texto, centrado. -->
                <!-- Some enquanto o comprovante enviado espera a conferência do
                     vendedor: pagar de novo ali seria pagar em dobro. Volta
                     se o vendedor recusar (reenvio) — ver podePagarPix. -->
                <div v-if="podePagarPix(c)" class="pedido-acao-centro">
                  <n-button type="info" ghost size="small" class="cta-pix" @click="reabrirPix(c)">Pagar com PIX</n-button>
                </div>
                <!-- Cancelar não fica aqui: vai sozinho no fim do card, abaixo
                     da linha do tempo (ver .pedido-acao-centro no rodapé). -->
                <div v-if="podeGerenciar('compras') && c.status !== 'pending'" class="pedido-acoes">
                  <!--
                    "Não recebi" only while the order is entregue *and* the
                    buyer hasn't already reported. Routes through a confirm
                    modal — see `naoRecebi` / `confirmarNaoRecebi`.
                  -->
                  <n-button v-if="c.status === 'entregue' && !temNaoEntregue(c)" size="tiny" tertiary type="error" @click="naoRecebi(c)">Não recebi</n-button>
                  <n-tag v-else-if="c.status === 'entregue' && temNaoEntregue(c)" size="small" type="warning" round>Aguardando vendedor</n-tag>
                  <!--
                    Arrependimento (CDC art. 49): aparece só na janela — pedido
                    entregue com item não perecível, até 7 dias do recebimento
                    (o servidor manda `devolucao.elegivel`; perecíveis nunca
                    têm janela).
                  -->
                  <ArrependimentoAcao
                    :status="c.status"
                    :arrependimento="(c as any).arrependimento ?? null"
                    :solicitada="(c as any).devolucao?.solicitada === true"
                    @desistir="abrirDevolucao(c)"
                  />
                </div>
                <!-- Nota fiscal (comprador): estado + "Quero nota fiscal" (MEI). -->
                <NotaFiscalBloco
                  v-if="c.nota_fiscal && ['pago', 'separado', 'conferido', 'entregue'].includes(c.status) && (c.nota_fiscal.exigida || c.nota_fiscal.anexada || c.nota_fiscal.pode_solicitar || !!c.nota_fiscal.solicitada_em)"
                  :compra-id="c.id"
                  :dto="c.nota_fiscal"
                  papel="comprador"
                  @atualizado="(nova: any) => aplicarCompraAtualizada(nova)"
                />
                <div v-if="!podeGerenciar('compras')" class="pedido-sub" style="opacity: .75;">
                  Você pode visualizar esta compra; agir nela (pagar, cancelar, comprovante, contestar) pede <em>compras / gerenciar</em>.
                </div>
                <!-- Os dois toques que o comprador mais procura no pedido:
                     falar com quem vende (WhatsApp) e ver a linha do tempo
                     (mesma do modal dos avisos). Grandes, centralizados. -->
                <div class="pedido-cta">
                  <!-- Conversa do pedido pelo WhatsApp de quem vende (número
                       público do grupo, ou o de quem vende). Sem número, sem
                       botão — o chat interno saiu em 2026-10-11. -->
                  <n-button
                    v-if="c.contato_whatsapp_vendedor"
                    size="medium"
                    type="info"
                    secondary
                    title="Abre o WhatsApp de quem vendeu"
                    @click="conversarPedido(c, 'vendedor')"
                  >
                    <template #icon>
                      <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2m.01 1.67c4.55 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24-1.48 0-2.93-.39-4.19-1.15l-.3-.17-3.12.82.83-3.04-.2-.32a8.19 8.19 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24M8.53 7.33c-.16 0-.43.06-.66.31-.22.25-.87.86-.87 2.07 0 1.22.89 2.39 1 2.56.14.17 1.76 2.67 4.25 3.73.59.27 1.05.42 1.41.53.59.19 1.13.16 1.56.1.48-.07 1.46-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.07-.1-.23-.16-.48-.27-.25-.14-1.47-.74-1.69-.82-.23-.08-.37-.12-.56.12-.16.25-.64.81-.78.97-.15.17-.29.19-.53.07-.26-.13-1.06-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.12-.24-.01-.39.11-.5.11-.11.27-.29.37-.44.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.11-.56-1.35-.77-1.84-.2-.48-.4-.42-.56-.43-.14 0-.3-.01-.47-.01"/></svg></n-icon>
                    </template>
                    Conversar com o vendedor
                  </n-button>
                  <n-button size="medium" type="info" secondary @click="abrirHistoricoCompra(c)">
                    <template #icon>
                      <!-- Mesmo relógio do "Histórico de entregas" (Material history). -->
                      <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3"/></svg></n-icon>
                    </template>
                    Linha do tempo do pedido
                  </n-button>
                </div>
                <!-- Destrutivo por último, sozinho e centrado: não disputa
                     espaço com o caminho feliz nem com a linha do tempo. -->
                <div v-if="c.status === 'pending' && podeGerenciar('compras')" class="pedido-acao-centro">
                  <n-button size="tiny" tertiary type="error" @click="cancelar(c)">Cancelar</n-button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- ══════════════ VENDER ══════════════ -->
      <template v-else>
        <!--
          Same teleport pattern as the Comprar tabs above — Anúncios /
          Vendas slot into the TopMenu icons row. The "+ Anúncio" action
          button lives further down, inside the Anúncios tab content, so
          it only shows when the user is on that tab (the Vendas tab is
          a read-only list and doesn't host a "create listing" action).
        -->
        <!--
          Vender-side icon-only sub-tabs, same TopMenu shape as Comprar.
            • Meus anúncios → list-in-square (my listings on the marketplace)
            • Minhas vendas → stacked cash (money received from sales)
          The "Vender" bottom-bar button already uses a price-tag icon, so a
          tag here would visually collide — list + cash keep each tab
          uniquely shaped at a glance.
        -->
        <Teleport to="#topmenu-actions-slot">
          <n-tabs
            :value="venderView"
            type="line"
            justify-content="space-evenly"
            class="mercado-subtabs"
            @update:value="onVenderViewChange"
            @click.capture="onSubTabClick"
          >
            <!-- Lens: approval queue for group-branded listings — leftmost,
                 grupo context only. Members' anúncios wait here until someone
                 with the `produtos / aprovar` grant checks them. -->
            <n-tab-pane v-if="grupoContexto && podeVer('produtos')" name="aprovar">
              <template #tab>
                <n-icon :size="20" title="Aprovar Anúncios" style="vertical-align: middle;">
                  <!-- Bare checkmark rather than the filled square with the
                       check knocked out of it: the other tabs in this strip
                       draw their glyph in currentColor on nothing, so a solid
                       box read as inverted next to them. -->
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane name="anuncios">
              <template #tab>
                <n-icon :size="20" title="Meus anúncios" style="vertical-align: middle;">
                  <!-- Same favicon thumbs-up-in-a-circle mark the Comprar
                       side's "Feirinha" tab uses. The two live in different
                       strips (Comprar vs Vender) and never render at the same
                       time, so sharing the mark reads as "the shelf" on both
                       sides rather than as a collision. -->
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" fill-rule="evenodd" d="M12,1A11,11 0 1,0 12,23A11,11 0 1,0 12,1ZM18.6,11.4C18.6,10.73 18.06,10.2 17.4,10.2H13.61L14.18,7.46C14.2,7.4 14.2,7.33 14.2,7.27C14.2,7.02 14.1,6.79 13.94,6.63L13.3,6L9.35,9.95C9.13,10.17 9,10.47 9,10.8V16.8A1.2,1.2 0 0,0 10.2,18H15.6C16.1,18 16.52,17.7 16.7,17.27L18.52,13.04C18.57,12.9 18.6,12.76 18.6,12.6V11.4M5.4,18H7.8V10.8H5.4V18Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane name="vendas">
              <template #tab>
                <n-icon :size="20" title="Minhas vendas" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M5,6H23V18H5V6M14,9A3,3 0 0,1 17,12A3,3 0 0,1 14,15A3,3 0 0,1 11,12A3,3 0 0,1 14,9M9,8A2,2 0 0,1 7,10V14A2,2 0 0,1 9,16H19A2,2 0 0,1 21,14V10A2,2 0 0,1 19,8H9M1,10H3V20H19V22H1V10Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <!-- The hand-off queue (retirada / correios / entrega na cidade).
                 Always present — under the lens the door stays visible to
                 every member (same rule as Anúncios / Vendas / Finanças): a
                 member with no delivery grant opens it onto the locked-door
                 panel with "Pedir acesso", not onto a hidden tab. The server
                 gate on /auth/compras/entregas is mirrored by
                 `podeVerEntregas`, which decides the CONTENT, not the tab. -->
            <n-tab-pane name="entregas">
              <template #tab>
                <n-icon :size="20" title="Entregas" style="vertical-align: middle;">
                  <!-- Material truck-delivery — the bar's only vehicle glyph,
                       so "who takes it to the buyer" reads at a glance. -->
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M3,4A2,2 0 0,0 1,6V17H3A3,3 0 0,0 6,20A3,3 0 0,0 9,17H15A3,3 0 0,0 18,20A3,3 0 0,0 21,17H23V12L20,8H17V4M10,6L14,10L10,14V11H4V9H10M17,9.5H19.5L21.47,12H17M6,15.5A1.5,1.5 0 0,1 7.5,17A1.5,1.5 0 0,1 6,18.5A1.5,1.5 0 0,1 4.5,17A1.5,1.5 0 0,1 6,15.5M18,15.5A1.5,1.5 0 0,1 19.5,17A1.5,1.5 0 0,1 18,18.5A1.5,1.5 0 0,1 16.5,17A1.5,1.5 0 0,1 18,15.5Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <!-- Rightmost: delivery history (who delivered what + payouts).
                 Always present, like Entregas — the lens rule (every door
                 visible) applies here too: without `gerenciar` on some
                 delivery method the tab opens onto the locked-door panel with
                 "Pedir acesso". The server gate on
                 /auth/compras/entregas/historico is mirrored by
                 `podeGerenciarEntregas`, which decides the CONTENT. -->
            <n-tab-pane name="entregas-historico">
              <template #tab>
                <n-icon :size="20" title="Histórico de entregas" style="vertical-align: middle;">
                  <!-- Material history (clock with a back arrow). -->
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
          </n-tabs>
        </Teleport>

        <div v-if="venderView === 'anuncios'" class="container">
          <AcessoTag :nivel="acessoDe('produtos')" :sem-acesso="semAcessoProdutos" />
          <TituloSticky :texto="grupoContexto ? 'Anúncios do grupo' : 'Meus anúncios'" icone="mercado" />
          <!--
            "+ Anúncio" action button — now lives inside the Anúncios tab
            content directly under its title (was previously in its own
            `.subtabs-strip-anunciar` that rendered on the Vendas tab too,
            where adding a listing doesn't belong). Same `abrirNovoProduto`
            handler opens the same Anunciar produto modal — only the label
            and placement changed.
          -->
          <!--
            Mutation controls (anunciar / editar / remover / pausar / vincular)
            follow `podeGerenciar('produtos')`: always in the personal context,
            `produtos / gerenciar` under a grupo lens. A visualizar-only member
            still sees the shelf and the histórico — never a button that 403s.
          -->
          <div v-if="podeGerenciar('produtos')" class="anunciar-row">
            <n-button size="small" type="primary" style="font-weight: 700; margin-bottom: 20px;" @click="abrirNovoProduto()">+ Anunciar produto</n-button>
          </div>
          <n-spin v-if="loadingAnuncios" />
          <!-- Locked door, explained (same as Nossa Produção / Nossas
               finanças): what this screen is, that you have no grant, and the
               GrupoAcessoPainel in place, with "Pedir acesso". -->
          <GrupoAcessoPainel v-else-if="semAcessoProdutos" funcionalidade="produtos" titulo="Vender pelo grupo" />
          <n-empty
            v-else-if="meusAnuncios.length === 0"
            description="Você ainda não anunciou nada"
          />
          <!--
            Same ProdutoCard as the storefront (single source of truth), but for
            the seller's own listings: the buy stepper, "avaliar", denúncia and
            "Falar com vendedor" are hidden (you don't buy/rate/report/message
            your own anúncio). Title, price, the seller header and the
            atividade (produção) provenance link stay; the listing-
            management actions live in the card's footer slot. The provenance
            slides navigate to the detail pages exactly like the storefront.

            The seller header matters in the grupo lens ("Nossos Anúncios"),
            where the grid mixes listings from every member — without it there
            is nothing on the card saying who posted which. It navigates to the
            profile / grupo storefront exactly as on Feirinha.
          -->
          <div v-else class="grid anuncios-grid">
            <ProdutoCard
              v-for="p in meusAnuncios"
              :data-produto-id="p.id"
              :key="p.id"
              :produto="p"
              :show-denounce="false"
              :show-avaliar="false"
              :show-reviews="false"
              :show-stepper="false"
              :show-estoque="false"
              :show-falar="false"
              @ver-produto="verProduto"
              @ver-provenancia="(payload) => verProvenancia(payload.kind, payload.id, p.id)"
              @go-vendedor="goToVendedor"
              @go-grupo="goToGrupo"
              tags-editaveis
              @editar-tags="abrirTagsAnuncio"
            >
              <!-- D42: de quem é o anúncio (pessoa do grupo), à direita do título. -->
              <template v-if="grupoContexto && (p.responsavel || p.do_grupo)" #title-action>
                <span class="anuncio-responsavel" data-test="anuncio-responsavel">De: {{ p.do_grupo ? 'Do grupo' : p.responsavel?.nome }}</span>
              </template>
              <!-- Canto superior direito do card: a tag de status (clicável
                   para pausar/reativar) + histórico, editar e excluir. -->
              <template #corner>
                <div class="anuncio-canto-col">
                <!-- Linha de cima: histórico e excluir. -->
                <div class="anuncio-canto">
                  <n-button text title="Histórico do anúncio" @click="abrirHistorico(p)">
                    <template #icon>
                      <n-icon :size="22">
                        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z"/></svg>
                      </n-icon>
                    </template>
                  </n-button>
                  <n-button v-if="podeGerenciar('produtos')" text type="error" title="Remover anúncio" @click="confirmarRemover(p)">
                    <template #icon>
                      <n-icon :size="24">
                        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                      </n-icon>
                    </template>
                  </n-button>
                </div>
                <!-- Linha de baixo, alinhada à direita: editar e vincular produção;
                     a linha de baixo é o status (pausar/reativar). -->
                <div v-if="podeGerenciar('produtos')" class="anuncio-canto anuncio-canto-vincular">
                  <n-button text title="Editar anúncio" @click="abrirEditar(p)">
                    <template #icon>
                      <n-icon :size="24">
                        <svg viewBox="0 0 24 24"><path fill="#FFC107" d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25z M20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34c-.39-.39-1.02-.39-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/></svg>
                      </n-icon>
                    </template>
                  </n-button>
                  <n-button text title="Vincular produção" data-test="anuncio-vincular" @click="abrirVincular(p)">
                    <template #icon>
                      <n-icon :size="24">
                        <svg viewBox="0 0 24 24"><path fill="#FFC107" d="M10.59,13.41C11,13.8 11,14.44 10.59,14.83C10.2,15.22 9.56,15.22 9.17,14.83C7.22,12.88 7.22,9.71 9.17,7.76V7.76L12.71,4.22C14.66,2.27 17.83,2.27 19.78,4.22C21.73,6.17 21.73,9.34 19.78,11.29L18.29,12.78C18.3,11.96 18.17,11.14 17.89,10.36L18.36,9.88C19.54,8.71 19.54,6.81 18.36,5.64C17.19,4.46 15.29,4.46 14.12,5.64L10.59,9.17C9.41,10.34 9.41,12.24 10.59,13.41M13.41,9.17C13.8,8.78 14.44,8.78 14.83,9.17C16.78,11.12 16.78,14.29 14.83,16.24V16.24L11.29,19.78C9.34,21.73 6.17,21.73 4.22,19.78C2.27,17.83 2.27,14.66 4.22,12.71L5.71,11.22C5.7,12.04 5.83,12.86 6.11,13.65L5.64,14.12C4.46,15.29 4.46,17.19 5.64,18.36C6.81,19.54 8.71,19.54 9.88,18.36L13.41,14.83C14.59,13.66 14.59,11.76 13.41,10.59C13,10.2 13,9.56 13.41,9.17Z"/></svg>
                      </n-icon>
                    </template>
                  </n-button>
                </div>
                <div class="anuncio-canto anuncio-canto-status">
                  <n-tag
                    size="small"
                    :type="p.ativo ? 'success' : 'error'"
                    round
                    :class="{ 'anuncio-status-tag': true, clicavel: podeGerenciar('produtos') }"
                    :title="podeGerenciar('produtos') ? (p.ativo ? 'Pausar venda' : 'Reativar venda') : undefined"
                    data-test="anuncio-status-tag"
                    @click="podeGerenciar('produtos') && (p.ativo ? confirmarPausar(p) : confirmarReativar(p))"
                  >
                    <template #icon>
                      <n-icon :size="14">
                        <!-- Ativo mostra "pausar" (o que o clique faz); pausado mostra "play". -->
                        <svg viewBox="0 0 24 24"><path fill="currentColor" :d="p.ativo ? 'M14,19H18V5H14M6,19H10V5H6V19Z' : 'M8,5.14V19.14L19,12.14L8,5.14Z'"/></svg>
                      </n-icon>
                    </template>
                    {{ p.ativo ? 'ativo' : 'pausado' }}
                  </n-tag>
                </div>
                </div>
              </template>
              <template #footer>
                <div class="anuncio-status">
                  <span class="anuncio-estoque">{{ p.quantidade_disponivel }} em estoque</span>
                </div>
              </template>
            </ProdutoCard>
          </div>

          <!-- Lixeira (mesmo gesto de "Espécie cultivada ou produto excluído"
               em Minhas plantas). Três saídas da prateleira caem aqui
               (2026-10-20): excluído, reprovado pelo grupo e estoque esgotado.
               Cada um pode ser editado antes de voltar; "Recuperar" manda o
               anúncio de grupo para a fila de aprovação (pessoal volta
               pausado); esgotado volta sozinho quando o estoque é reposto. -->
          <div v-if="!loadingAnuncios && !semAcessoProdutos" style="display: flex; justify-content: center; margin-top: 40px;">
            <n-button text size="small" data-test="anuncios-excluidos-abrir" @click="abrirAnunciosExcluidos">
              🗑 Anúncios excluídos
            </n-button>
          </div>
          <n-modal :mask-closable="false" v-model:show="anunciosExcluidosVisivel" preset="card" style="width: 92vw; max-width: 460px;">
            <template #header>
              <span style="display: inline-flex; align-items: center; gap: 6px;">
                <n-icon :size="20" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                </n-icon>
                <span>Anúncios excluídos</span>
              </span>
            </template>
            <n-spin v-if="anunciosExcluidosLoading" />
            <n-empty v-else-if="anunciosExcluidos.length === 0" description="Nenhum anúncio excluído" />
            <n-space v-else vertical size="small" data-test="anuncios-excluidos-lista">
              <div
                v-for="a in anunciosExcluidos"
                :key="a.id"
                data-test="anuncio-excluido"
                style="display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 10px; background-color: rgba(255,255,255,0.04); border-radius: 6px;"
              >
                <div style="display: flex; flex-direction: column; min-width: 0;">
                  <span style="font-weight: 600; font-size: 0.9rem;">{{ a.titulo ?? 'Anúncio sem título' }}</span>
                  <span v-if="grupoContexto && (a.responsavel || a.do_grupo)" style="font-size: 0.78rem; opacity: 0.6;">De: {{ a.do_grupo ? 'Do grupo' : a.responsavel?.nome }}</span>
                  <span style="font-size: 0.75rem; opacity: 0.55;" data-test="anuncio-excluido-motivo">
                    <template v-if="a.motivo_lixeira === 'reprovado'">
                      Reprovado pelo grupo<template v-if="a.reprovado_por?.nome"> por {{ a.reprovado_por.nome }}</template> · {{ fmtDataExclusao(a.reprovado_em ?? a.lixeira_em) }}
                      <template v-if="a.reprovado_motivo"> · “{{ a.reprovado_motivo }}”</template>
                    </template>
                    <template v-else-if="a.motivo_lixeira === 'esgotado'">
                      Estoque esgotado · edite e reponha o estoque para voltar à prateleira
                    </template>
                    <template v-else>
                      Excluído por {{ a.excluido_por?.nome ?? 'conta apagada' }} · {{ fmtDataExclusao(a.excluido_em ?? a.lixeira_em) }}
                      <template v-if="a.excluido_motivo === 'pessoa_removida'"> · pessoa removida do grupo</template>
                    </template>
                  </span>
                </div>
                <!-- Um botão só (2026-10-20): "Recuperar" abre a edição — a
                     pessoa confere estoque, preço e fotos e, ao salvar, o
                     anúncio volta: pausado (pessoal) ou pela fila de
                     aprovação (grupo). -->
                <n-button
                  v-if="podeGerenciar('produtos')"
                  size="small"
                  type="primary"
                  tertiary
                  :loading="anuncioRestaurandoId === a.id"
                  data-test="anuncio-recuperar"
                  @click="recuperarAnuncio(a)"
                >
                  Recuperar
                </n-button>
              </div>
            </n-space>
          </n-modal>

        </div>

        <!-- Lens: fila de aprovação — anúncios dos membros aguardando o
             carimbo de quem tem `produtos / aprovar` no grupo. -->
        <div v-else-if="venderView === 'aprovar'" class="container">
          <!--
            `aprovar` is a separate responsibility from `gerenciar` (separation
            of duties — see GrupoAuthService.hasGrupoGrant), so this tag asks
            podeAprovar rather than reusing the produtos level: someone who can
            manage listings still cannot rubber-stamp them without the explicit
            grant. Without it they fall back to whatever produtos access they
            do have, i.e. read-only on the queue.
          -->
          <AcessoTag
            :nivel="nivelAprovacao"
            rotulo-gerenciar="Você pode aprovar"
          />
          <TituloSticky texto="Aprovar Anúncios" icone="aprovar" />
          <n-spin v-if="loadingAprovacao" />
          <n-alert v-else-if="aprovacaoErro" type="warning" :show-icon="false">{{ aprovacaoErro }}</n-alert>
          <n-empty v-else-if="pendentesAprovacao.length === 0" description="Nenhum anúncio aguardando aprovação" />
          <div v-else class="grid anuncios-grid">
            <ProdutoCard
              v-for="p in pendentesAprovacao"
              :data-produto-id="p.id"
              :key="p.id"
              :produto="p"
              :show-seller="true"
              :show-denounce="false"
              :show-avaliar="false"
              :show-reviews="false"
              :show-stepper="false"
              :show-estoque="false"
              @ver-produto="verProduto"
              @ver-provenancia="(payload) => verProvenancia(payload.kind, payload.id, p.id)"
              @go-vendedor="goToVendedor"
              @go-grupo="goToGrupo"
              tags-editaveis
              @editar-tags="abrirTagsAnuncio"
            >
              <template #title-action>
                <div class="anuncio-title-acoes">
                  <!-- D42: de quem é o anúncio (pessoa do grupo). -->
                  <span v-if="grupoContexto && (p.responsavel || p.do_grupo)" class="anuncio-responsavel" data-test="anuncio-responsavel">De: {{ p.do_grupo ? 'Do grupo' : p.responsavel?.nome }}</span>
                  <n-button text title="Histórico do anúncio" @click="abrirHistorico(p)">
                    <template #icon>
                      <n-icon :size="22">
                        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M11,9H13V7H11M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M11,17H13V11H11V17Z"/></svg>
                      </n-icon>
                    </template>
                  </n-button>
                </div>
              </template>
              <template #footer>
                <!--
                  O que quem aprova precisa ver sem abrir o anúncio: estoque
                  (por variante quando há mais de uma), perecível (decide o
                  arrependimento do CDC) e o envio pelos Correios com o peso e
                  a embalagem que cotam o frete. A API já manda tudo isso.
                -->
                <dl class="aprovacao-dados" data-test="aprovacao-dados">
                  <dt>Estoque</dt>
                  <dd>
                    <template v-if="(p.variantes?.length ?? 0) > 1">
                      <span v-for="v in p.variantes" :key="v.id" class="aprovacao-variante">
                        {{ v.rotulo || v.unidade || 'variante' }}: <strong>{{ v.disponivel }}</strong>
                      </span>
                    </template>
                    <strong v-else>{{ p.quantidade_disponivel }}</strong>
                    <span v-if="p.quantidade_disponivel === 0" class="aprovacao-alerta"> (sem estoque: não aparece na feirinha)</span>
                  </dd>
                  <dt>Perecível</dt>
                  <dd>{{ p.perecivel == null ? 'não informado' : (p.perecivel ? 'Sim — sem os 7 dias de arrependimento' : 'Não') }}</dd>
                  <dt>Despacho por transportadora</dt>
                  <dd>{{ p.enviavel_correios ? 'Sim' : 'Não' }}</dd>
                  <template v-if="p.enviavel_correios">
                    <dt>Peso</dt>
                    <dd>
                      <template v-if="p.peso_gramas">{{ p.peso_gramas }} g</template>
                      <span v-else class="aprovacao-alerta">não informado — o frete não cota sem peso</span>
                    </dd>
                    <dt>Embalagem</dt>
                    <dd>
                      <template v-if="p.altura_cm && p.largura_cm && p.comprimento_cm">
                        {{ p.altura_cm }} × {{ p.largura_cm }} × {{ p.comprimento_cm }} cm (alt. × larg. × compr.)
                      </template>
                      <span v-else>não informada</span>
                    </dd>
                  </template>
                </dl>
                <!--
                  Reading the queue only needs `produtos / visualizar`, but
                  stamping it needs `aprovar` — so members who can merely see
                  what is pending get the list without an action the API would
                  refuse. They still see WHAT is waiting, which is the point of
                  making the queue visible to the whole grupo.
                -->
                <!-- Reprovar à esquerda, Aprovar à direita: a ação afirmativa
                     fica no canto onde o polegar espera o "confirmar". -->
                <div v-if="podeAprovar('produtos')" class="anuncio-acoes anuncio-acoes-aprovacao">
                  <n-button size="small" type="error" secondary :loading="reprovandoId === p.id" :disabled="aprovandoId === p.id" @click="confirmarReprovar(p)">
                    <template #icon>
                      <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,6.41L17.59,5L12,10.59L6.41,5L5,6.41L10.59,12L5,17.59L6.41,19L12,13.41L17.59,19L19,17.59L13.41,12L19,6.41Z"/></svg></n-icon>
                    </template>
                    Reprovar Anúncio
                  </n-button>
                  <n-button size="small" type="primary" :loading="aprovandoId === p.id" :disabled="reprovandoId === p.id" @click="confirmarAprovar(p)">
                    <template #icon>
                      <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z"/></svg></n-icon>
                    </template>
                    Aprovar Anúncio
                  </n-button>
                </div>
                <div v-else class="anuncio-aguardando">
                  Aguardando aprovação de quem tem essa permissão no grupo.
                </div>
              </template>
            </ProdutoCard>
          </div>
        </div>

        <!-- ══════════════ ENTREGAS — fila de hand-off ══════════════ -->
        <div v-else-if="venderView === 'entregas'" class="container">
          <!-- Level = best of the three entrega_* grants (produtos/gerenciar
               short-circuits, same as the server). No grant at all → the red
               "Você não tem acesso" badge, like the other locked surfaces. -->
          <AcessoTag :nivel="nivelEntregas" :sem-acesso="semAcessoEntregas" />
          <TituloSticky :texto="grupoContexto ? 'Entregas pendentes do grupo' : 'Entregas pendentes'" icone="entregas" />

          <!-- Locked door, explained (same as Nossos Anúncios / Nossa Produção /
               Nossas finanças): what this screen is, that you hold no delivery
               grant, and "Pedir acesso" — in place of the queue. -->
          <GrupoAcessoPainel v-if="semAcessoEntregas" funcionalidade="entregas" />
          <template v-else>
          <!-- Quantas ainda faltam sair — o número que a pessoa da entrega
               abre esta aba para ver. Sempre o total pendente, não o filtro
               ativo (os chips abaixo já mostram a conta por método). -->
          <div class="entregas-contador">
            <strong>{{ entregas.length }}</strong>
            {{ entregas.length === 1 ? 'entrega pendente' : 'entregas pendentes' }}
          </div>
          <!-- Aviso sem trava (2026-09-26): pedidos com nota exigida e ainda
               não anexada ficam NA fila e podem ser baixados; a linha só
               lembra que a lei exige a nota — anexa-se aqui na baixa ou em
               Vendas feitas. -->
          <div v-if="entregasAguardandoNota > 0" class="pedido-sub" style="text-align: center; margin-bottom: 10px;">
            🧾 {{ entregasAguardandoNota }} pedido{{ entregasAguardandoNota === 1 ? '' : 's' }} com nota fiscal exigida e ainda não anexada — anexe em <strong>Vendas feitas</strong>.
          </div>

          <!-- Mesmo idioma dos chips de status de Vendas feitas: um chip por
               método de entrega, com a contagem, "Todas" limpa o filtro. -->
          <div class="status-filter-row">
            <n-tag
              v-for="opt in entregasFilterOptions"
              :key="opt.value ?? 'all'"
              :checked="entregasFiltro === opt.value"
              checkable
              round
              size="small"
              @update:checked="(v: boolean) => entregasFiltro = v ? opt.value : null"
            >
              {{ opt.label }} <span class="status-filter-count">({{ opt.count }})</span>
            </n-tag>
          </div>

          <n-spin v-if="loadingEntregas" />
          <n-empty
            v-else-if="entregasFiltradas.length === 0"
            :description="entregasFiltro ? 'Nenhuma entrega pendente desse tipo' : 'Nenhuma entrega pendente'"
          />
          <div v-else class="lista">
            <!-- Mesmo desenho do Histórico de entregas (2026-11-19): uma
                 gaveta por entrega dentro de um card só. Fechada, a linha
                 diz o tipo (etiqueta colorida), quem comprou, a data do
                 pedido e o frete; aberta, os mesmos blocos centrados com
                 título (tipo, endereço, pedido, tentativas) e, no fim, os
                 botões de quem entrega. Itens, pagamento e workflow seguem
                 em Vendas feitas. -->
            <div class="batch-card entregador-card entregas-fila" data-test="entregas-fila">
              <n-collapse
                class="entregas-gavetas entregas-gavetas--fila"
                :expanded-names="entregasPendentesAbertas"
                @update:expanded-names="(nomes: Array<string | number>) => entregasPendentesAbertas = nomes.map(String)"
              >
                <n-collapse-item v-for="e in entregasFiltradas" :key="e.id" :name="e.id" data-test="entrega-pendente-gaveta">
                  <template #header>
                    <div class="proc-header">
                      <span class="proc-badge" :class="'metodo-' + (e.frete_metodo ?? 'outro')">{{ metodoIcone(e.frete_metodo) }} {{ metodoLabel(e.frete_metodo) }}</span>
                      <span class="proc-rotulo">{{ nomeUser(e.comprador) }}</span>
                      <span class="proc-data">pedido de {{ formatData(e.criado_em) }}</span>
                      <!-- Fechada, a gaveta já avisa que alguém tentou e não deu. -->
                      <span v-if="e.tentativas?.length" class="proc-data entrega-tentativas" data-test="entrega-tentativas-resumo">
                        ⚠️ {{ e.tentativas.length === 1 ? '1 tentativa sem sucesso' : `${e.tentativas.length} tentativas sem sucesso` }}
                      </span>
                    </div>
                  </template>
                  <template #header-extra>
                    <!-- O frete que o comprador pagou por esta entrega;
                         retirada não tem frete. -->
                    <strong v-if="e.frete_metodo !== 'retirada' && e.frete_valor != null" class="proc-total">{{ formatBRL(e.frete_valor) }}</strong>
                    <span v-else class="proc-total proc-sem-valor">sem frete</span>
                  </template>

                  <!-- Corpo no desenho do card de Minhas compras (2026-11-23):
                       `compra-detalhe` dá os títulos de bloco grandes; itens em
                       lista (nome em cima, quantidade embaixo); foto da
                       conferência com as linhas rótulo/valor. -->
                  <div class="entrega-info entrega-detalhe compra-detalhe" data-test="entrega-pendente-detalhe">
                    <div class="pedido-sub pedido-sub-titulo entrega-titulo">Tipo de entrega</div>
                    <div class="pedido-sub">{{ metodoIcone(e.frete_metodo) }} {{ metodoLabel(e.frete_metodo) }}</div>

                    <!-- Retirada: o comprador vem buscar, então o endereço dele
                         não diz nada a quem entrega — some do card. -->
                    <template v-if="e.endereco && e.frete_metodo !== 'retirada'">
                      <div class="pedido-sub pedido-sub-titulo entrega-titulo">Endereço de entrega</div>
                      <div class="pedido-sub">
                        {{ e.endereco.resumo }}<template v-if="e.endereco.cep"> · CEP {{ e.endereco.cep }}</template>
                      </div>
                    </template>

                    <div class="pedido-sub pedido-sub-titulo entrega-titulo">Pedido</div>
                    <div class="pedido-sub">
                      {{ e.itens_count }} {{ e.itens_count === 1 ? 'item' : 'itens' }}<template v-if="e.total != null"> · {{ formatBRL(e.total) }}</template> · {{ formatDataHora(e.criado_em) }}
                    </div>

                    <!-- O que vai na sacola (2026-11-19): nome e quantidade,
                         sem preço, na cor da lente — é o que quem entrega
                         confere antes de sair. -->
                    <template v-if="e.itens?.length">
                      <div class="pedido-sub pedido-sub-titulo entrega-titulo">Itens da entrega</div>
                      <!-- 2026-12-13: itens no meio do card; o título em azul
                           (azul = dá para tocar) abre o anúncio do produto,
                           como no card da venda. Sem anúncio ligado ao item
                           (pedido antigo), fica o texto simples. -->
                      <ul class="batch-itens entrega-itens-centro" data-test="entrega-pendente-itens">
                        <li v-for="it in e.itens" :key="it.id" class="batch-item batch-item-separar">
                          <a
                            v-if="it.post_id"
                            class="batch-item-nome batch-item-link"
                            :style="estiloItemClicavel"
                            role="link"
                            tabindex="0"
                            title="Ver o anúncio deste produto"
                            data-test="entrega-pendente-item-link"
                            @click.stop="router.push({ name: 'produto', params: { id: it.post_id } })"
                            @keydown.enter.prevent="router.push({ name: 'produto', params: { id: it.post_id } })"
                          >{{ it.titulo || 'Item' }}</a>
                          <span v-else class="batch-item-nome" :style="estiloItemSeparar">{{ it.titulo || 'Item' }}</span>
                          <span class="batch-item-qtd" :style="estiloItemSeparar">{{ formatQuantidadeItem(it) }}</span>
                        </li>
                      </ul>
                    </template>

                    <!-- Foto do pedido tirada na conferência: como a sacola
                         saiu. Mesmo desenho do comprovante (imagem centrada,
                         toque para ampliar). -->
                    <template v-if="e.conferencia_foto?.imagem_url">
                      <div class="pedido-sub pedido-sub-titulo entrega-titulo">Foto do pedido na conferência</div>
                      <dl class="conferencia-foto-dados">
                        <div v-if="e.conferencia_foto.em" class="conferencia-foto-dado">
                          <dt>Data da conferência:</dt>
                          <dd>{{ formatData(e.conferencia_foto.em) }}</dd>
                        </div>
                        <div v-if="e.conferencia_foto.por" class="conferencia-foto-dado">
                          <dt>Conferido por:</dt>
                          <dd>{{ nomeUser(e.conferencia_foto.por) }}</dd>
                        </div>
                      </dl>
                      <div class="conferencia-foto-midia" data-test="entrega-pendente-foto">
                        <img
                          :src="e.conferencia_foto.imagem_url"
                          alt="Foto do pedido na conferência"
                          title="Toque para ampliar"
                          data-lightbox
                        />
                      </div>
                    </template>

                    <!-- Tentativas de entrega que não deram certo: quem vai de
                         novo vê quantas foram e o que aconteceu em CADA uma,
                         da mais recente para a mais antiga. Numa venda de
                         grupo, quem tentou. -->
                    <template v-if="e.tentativas?.length">
                      <div class="pedido-sub pedido-sub-titulo entrega-titulo">Tentativas sem sucesso</div>
                      <div class="pedido-sub entrega-tentativas" data-test="entrega-tentativas">
                        <div>⚠️ {{ e.tentativas.length === 1 ? '1 tentativa sem sucesso' : `${e.tentativas.length} tentativas sem sucesso` }}</div>
                        <ul class="entrega-tentativas-lista">
                          <li v-for="(t, i) in e.tentativas" :key="i" data-test="entrega-tentativa">
                            <template v-if="t.em">{{ formatDataHora(t.em) }} · </template>{{ t.motivo ?? 'sem motivo' }}<template v-if="grupoContexto && t.por"> · por {{ nomeUser(t.por) }}</template>
                          </li>
                        </ul>
                      </div>
                    </template>

                    <!-- Conversar com o cliente (WhatsApp): quem entrega combina
                         horário e ponto de encontro por lá — mesmo botão do card
                         de Vendas feitas. Some quando o pedido não tem o número. -->
                    <div v-if="e.contato_whatsapp_comprador" class="entrega-fila-botoes entrega-titulo">
                      <n-button
                        size="small"
                        type="info"
                        secondary
                        title="Abre o WhatsApp de quem comprou"
                        @click="conversarEntrega(e)"
                      >
                        <template #icon>
                          <n-icon><svg viewBox="0 0 24 24"><path fill="currentColor" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2m.01 1.67c4.55 0 8.24 3.7 8.24 8.24 0 4.55-3.7 8.24-8.24 8.24-1.48 0-2.93-.39-4.19-1.15l-.3-.17-3.12.82.83-3.04-.2-.32a8.19 8.19 0 0 1-1.26-4.38c0-4.54 3.7-8.24 8.24-8.24M8.53 7.33c-.16 0-.43.06-.66.31-.22.25-.87.86-.87 2.07 0 1.22.89 2.39 1 2.56.14.17 1.76 2.67 4.25 3.73.59.27 1.05.42 1.41.53.59.19 1.13.16 1.56.1.48-.07 1.46-.6 1.67-1.18.21-.58.21-1.07.15-1.18-.07-.1-.23-.16-.48-.27-.25-.14-1.47-.74-1.69-.82-.23-.08-.37-.12-.56.12-.16.25-.64.81-.78.97-.15.17-.29.19-.53.07-.26-.13-1.06-.39-2-1.23-.74-.66-1.23-1.47-1.38-1.72-.12-.24-.01-.39.11-.5.11-.11.27-.29.37-.44.13-.14.17-.25.25-.41.08-.17.04-.31-.02-.43-.06-.11-.56-1.35-.77-1.84-.2-.48-.4-.42-.56-.43-.14 0-.3-.01-.47-.01"/></svg></n-icon>
                        </template>
                        Conversar com o cliente
                      </n-button>
                    </div>

                    <!-- Etiqueta do Melhor Envio (despacho, conta conectada):
                         gerar, imprimir e cancelar aqui; a baixa depois não
                         pede rastreio, valor nem recibo. -->
                    <AvisoSeguroEtiqueta
                      v-if="e.seguro_fora_da_cotacao && !e.etiqueta && podeEntregarMetodo('correios')"
                      :grupo-id="grupoContexto?.id ?? null"
                      :anterior="e.frete_seguro == null"
                    />
                    <EtiquetaFrete
                      v-if="e.frete_metodo === 'correios' && (e.melhor_envio || e.etiqueta) && podeEntregarMetodo('correios')"
                      :compra-id="e.id"
                      :tem-etiqueta="!!e.etiqueta"
                      :servico="e.frete_servico"
                      :coleta="e.frete_coleta"
                      :rastreio-inicial="e.frete_rastreio ?? null"
                      @mudou="(v: boolean) => { e.etiqueta = v }"
                    />
                    <!-- D117: despacho sem etiqueta e sem conta conectada (ela
                         foi desconectada depois da venda): não há como dar a
                         baixa até reconectar. -->
                    <p
                      v-else-if="precisaEtiqueta(e) && !e.melhor_envio && podeEntregarMetodo('correios')"
                      class="confirm-hint" data-test="entrega-sem-conta-me"
                    >
                      A conta do Melhor Envio foi desconectada. Reconecte em
                      Configurações → Formas de entrega para gerar a etiqueta
                      deste pedido.
                    </p>

                    <!-- Motoboy pelo WhatsApp (Delivery): chamar, ver quem
                         aceitou e cancelar aqui. A baixa continua no
                         "Registrar entrega". -->
                    <ChamarMotoboy
                      v-if="motoboyLigado && e.frete_metodo === 'local' && podeEntregarMetodo('local')"
                      :compra-id="e.id"
                      :motoboy="e.motoboy ?? null"
                      :frete-valor="e.frete_valor"
                      :distancia-km="e.frete_distancia_km ?? null"
                      @mudou="(v: MotoboyChamada | null) => { e.motoboy = v }"
                    />

                    <!-- Verbo de AÇÃO, não estado: "Entregue ✓" lia como se o
                         pedido já estivesse entregue; "Registrar entrega" diz
                         o que o toque faz. -->
                    <!-- Falha à esquerda (vermelho), registrar à direita
                         (2026-11-21). Sem permissão só existe o "Registrar"
                         (desabilitado), que continua à direita. -->
                    <div class="entrega-fila-botoes entrega-fila-acoes entrega-titulo">
                      <!-- Fui entregar e não deu: registra a tentativa com o motivo.
                           O pedido continua na fila e quem comprou é avisado. -->
                      <n-button
                        v-if="podeEntregarMetodo(e.frete_metodo)"
                        size="small"
                        type="error"
                        secondary
                        data-test="entrega-nao-realizada"
                        title="Registrar que a entrega não foi feita, e por quê"
                        @click="pedirNaoEntregue(e)"
                      >
                        Não consegui entregar
                      </n-button>
                      <n-button
                        size="small"
                        type="primary"
                        class="entrega-fila-registrar"
                        :disabled="!podeEntregarMetodo(e.frete_metodo)"
                        :loading="checkoutPendente === e.id"
                        :title="podeEntregarMetodo(e.frete_metodo) ? (e.frete_metodo === 'correios' ? 'Registrar que o pacote foi postado na transportadora' : 'Registrar a entrega deste pedido') : 'Você não tem permissão para entregas desse tipo'"
                        data-test="entrega-registrar"
                        @click="pedirCheckout(e)"
                      >
                        <!-- Despacho: o pacote vai para a transportadora, não
                             para quem comprou — "postagem", não "entrega" (2026-12-13). -->
                        {{ e.frete_metodo === 'correios' ? 'Registrar postagem ✓' : 'Registrar entrega ✓' }}
                      </n-button>
                    </div>
                  </div>
                </n-collapse-item>
              </n-collapse>
            </div>
          </div>
          </template>
        </div>

        <!-- ══════ ENTREGAS — histórico (quem entregou o quê + a receber) ══════ -->
        <div v-else-if="venderView === 'entregas-historico'" class="container">
          <!-- Badge: this surface is gerenciar-or-nothing (an entregador with
               only `entregar` cannot see it), so the level is either
               'gerenciar' or the red "Você não tem acesso" — never "pode
               visualizar", which would promise something the pane refuses. -->
          <AcessoTag :nivel="podeGerenciarEntregas && grupoContexto ? 'gerenciar' : null" :sem-acesso="semAcessoHistoricoEntregas" />
          <TituloSticky texto="Histórico de entregas" icone="historico" />

          <!-- Locked door, explained (same as Nossas entregas / Nossas finanças):
               what this screen is, that you hold no `gerenciar` on any delivery
               method, and "Pedir acesso" — in place of the filters and list. -->
          <GrupoAcessoPainel v-if="semAcessoHistoricoEntregas" funcionalidade="entregas-historico" />
          <template v-else>

          <!-- Filtro de período — mesmo idioma de Minhas finanças: presets
               rápidos + intervalo personalizado com dois pickers simples.
               Fica fora do v-if de loading para o date-picker não desmontar
               no meio de uma seleção. O recorte é todo no cliente: o GET já
               devolve o histórico inteiro. -->
          <div class="hist-filtro">
            <div class="filtro-presets">
              <n-button size="small" :type="histPreset === '7' ? 'primary' : 'default'" @click="aplicarHistPreset(7)">7 dias</n-button>
              <n-button size="small" :type="histPreset === '30' ? 'primary' : 'default'" @click="aplicarHistPreset(30)">30 dias</n-button>
              <n-button size="small" :type="histPreset === 'all' ? 'primary' : 'default'" @click="aplicarHistPreset('all')">Tudo</n-button>
            </div>
            <div class="filtro-datas">
              <n-date-picker
                v-model:value="histFromDate"
                type="date"
                size="small"
                clearable
                input-readonly
                format="dd/MM/yyyy"
                placeholder="Início"
                style="flex: 1;"
                @update:value="onHistDateChange"
              />
              <span class="filtro-sep">→</span>
              <n-date-picker
                v-model:value="histToDate"
                type="date"
                size="small"
                clearable
                input-readonly
                format="dd/MM/yyyy"
                placeholder="Fim"
                style="flex: 1;"
                @update:value="onHistDateChange"
              />
            </div>
          </div>

          <n-spin v-if="loadingHistoricoEntregas" />
          <n-empty v-else-if="entregasHistorico.length === 0" description="Nenhuma entrega concluída ainda" />
          <template v-else>
            <!-- Mesmo idioma do contador da fila, mas aqui ele responde aos
                 filtros: quantas entregas estão no recorte atual (período +
                 método + entregador) e quanto de frete vira repasse a quem
                 entregou nesse mesmo recorte. -->
            <div class="entregas-contador">
              <strong>{{ historicoFiltrado.length }}</strong>
              {{ historicoFiltrado.length === 1 ? 'entrega concluída' : 'entregas concluídas' }}
              <!-- "A repassar" só existe no grupo: na lente pessoal quem
                   vende é a única pessoa que entrega, não há a quem repassar
                   (2026-11-19). -->
              <template v-if="grupoContexto">
                <span class="contador-sep">·</span>
                <strong class="entregador-valor-total">{{ formatBRL(histTotalAReceber) }}</strong> a repassar
              </template>
              <!-- O que saiu do caixa para os Correios no recorte (soma do
                   que foi pago no balcão em cada postagem, frete_custo_real).
                   O que saiu do bolso de um membro entra em "a repassar". -->
              <template v-if="histTotalCorreios > 0">
                <span class="contador-sep">·</span>
                <strong class="correios-valor-total">{{ formatBRL(histTotalCorreios) }}</strong> pagos nos Correios
              </template>
            </div>

            <!-- Chips por método de entrega — mesma linguagem da fila de
                 Nossas entregas; a contagem respeita o período escolhido. -->
            <div class="status-filter-row status-filter-row--coluna">
              <n-tag
                v-for="opt in histFilterOptions"
                :key="opt.value ?? 'all'"
                :checked="histMetodoFiltro === opt.value"
                :class="{ 'chip-todos': opt.value === null }"
                checkable
                round
                size="small"
                @update:checked="(v: boolean) => histMetodoFiltro = v ? opt.value : null"
              >
                {{ opt.label }} <span class="status-filter-count">({{ opt.count }})</span>
              </n-tag>
            </div>

            <!-- Chips por quem pagou a postagem (venda de grupo pelos
                 Correios): separa o que o grupo deve reembolsar ("do bolso")
                 do que saiu do caixa do grupo. Só aparecem quando há
                 postagem com resposta no recorte. -->
            <div v-if="pagoPorFilterOptions.length > 1" class="status-filter-row status-filter-row--coluna">
              <n-tag
                v-for="opt in pagoPorFilterOptions"
                :key="opt.value ?? 'todos'"
                :checked="histPagoPorFiltro === opt.value"
                :class="{ 'chip-todos': opt.value === null }"
                checkable
                round
                size="small"
                @update:checked="(v: boolean) => histPagoPorFiltro = v ? opt.value : null"
              >
                {{ opt.label }} <span class="status-filter-count">({{ opt.count }})</span>
              </n-tag>
            </div>

            <!-- Um card por entregador (2026-10-27): o cabeçalho diz quem
                 entregou quantas de cada tipo e quanto tem a receber (só o
                 frete das entregas na cidade e a postagem paga do bolso
                 viram repasse; retirada não tem frete, o frete de Correios
                 paga a postagem). Tocar no nome abre, como um dropdown, as
                 entregas daquela pessoa — gavetas no mesmo estilo dos gastos
                 e ganhos dos cards de Finanças (etiqueta do tipo, quem
                 comprou, data, valor à direita); cada gaveta abre os
                 detalhes da entrega. -->
            <n-empty v-if="historicoFiltrado.length === 0" description="Nenhuma entrega nesse recorte" />
            <div v-else class="lista entregadores-resumo">
              <div
                v-for="r in entregadoresResumo"
                :key="r.chave"
                class="batch-card entregador-card"
                :class="{ 'entregador-ativo': !!entregadoresAbertos[r.chave] }"
                data-test="entregador-card"
              >
                <div
                  class="entregador-topo"
                  role="button"
                  tabindex="0"
                  :aria-expanded="!!entregadoresAbertos[r.chave]"
                  :title="entregadoresAbertos[r.chave] ? 'Fechar as entregas dessa pessoa' : 'Ver as entregas dessa pessoa'"
                  @click="toggleEntregador(r.chave)"
                  @keydown.enter.prevent="toggleEntregador(r.chave)"
                  @keydown.space.prevent="toggleEntregador(r.chave)"
                >
                  <div class="pedido-topo">
                    <span class="pedido-titulo">{{ r.entregador ? nomeUser(r.entregador) : 'Sistema' }}</span>
                    <strong v-if="grupoContexto" class="entregador-valor">{{ formatBRL(r.a_receber) }}</strong>
                    <span class="batch-chevron">{{ entregadoresAbertos[r.chave] ? '▴' : '▾' }}</span>
                  </div>
                  <div class="pedido-sub">
                    {{ r.total }} {{ r.total === 1 ? 'entrega' : 'entregas' }}
                    — 🛵 {{ r.por_metodo.local ?? 0 }} · 📦 {{ r.por_metodo.correios ?? 0 }} · 🏠 {{ r.por_metodo.retirada ?? 0 }}
                  </div>
                </div>

                <!-- As entregas da pessoa, uma gaveta por entrega. O estado
                     aberto/fechado fica no mesmo mapa `entregasExpandidas`
                     de antes, para o Back do celular continuar fechando. -->
                <n-collapse
                  v-if="entregadoresAbertos[r.chave]"
                  class="entregas-gavetas"
                  :expanded-names="entregasAbertasDe(r.chave)"
                  @update:expanded-names="(nomes: Array<string | number>) => setEntregasAbertas(r.chave, nomes)"
                >
                  <n-collapse-item v-for="e in entregasDe(r.chave)" :key="e.id" :name="e.id" data-test="entrega-gaveta">
                    <template #header>
                      <div class="proc-header">
                        <span class="proc-badge" :class="'metodo-' + (e.frete_metodo ?? 'outro')">{{ metodoIcone(e.frete_metodo) }} {{ metodoLabel(e.frete_metodo) }}</span>
                        <span class="proc-rotulo">{{ nomeUser(e.comprador) }}</span>
                        <span v-if="e.entregue_em" class="proc-data">{{ formatData(e.entregue_em) }}</span>
                      </div>
                    </template>
                    <template #header-extra>
                      <!-- O dinheiro que essa entrega movimenta, no vermelho
                           de "sai do caixa" (mesma regra do total do card):
                           frete do Delivery a repassar, postagem paga do
                           bolso a reembolsar, ou o pago nos Correios. -->
                      <strong v-if="valorDaEntrega(e) != null" class="proc-total valor-saida">{{ formatBRL(valorDaEntrega(e)!) }}</strong>
                      <span v-else class="proc-total proc-sem-valor">sem frete</span>
                    </template>

                    <!-- Corpo no desenho do card de Minhas compras
                         (2026-11-23), como a gaveta de Entregas pendentes:
                         títulos de bloco grandes, valores e itens em lista,
                         comprovante dos Correios em lista. -->
                    <div class="entrega-info entrega-detalhe compra-detalhe" data-test="entrega-detalhe">
                  <!-- Blocos com título centrado (2026-10-12): tipo, valor,
                       endereço, rastreio, itens, histórico e comprovante. -->
                  <div class="pedido-sub pedido-sub-titulo entrega-titulo">Tipo de entrega</div>
                  <div class="pedido-sub">
                    {{ metodoIcone(e.frete_metodo) }} {{ metodoLabel(e.frete_metodo) }}
                  </div>

                  <!-- Valor: no Correios, o frete cobrado do comprador e o que
                       foi pago no balcão ao postar (frete_custo_real — a conta
                       real da postagem); no Delivery, o frete que vira repasse
                       a quem entregou. Retirada não tem frete. -->
                  <template v-if="e.frete_metodo === 'correios' || e.frete_metodo === 'local'">
                    <div class="pedido-sub pedido-sub-titulo entrega-titulo">Valor pago pela entrega</div>
                    <!-- Lista nome / detalhe / valor, como "Para onde vai o
                         dinheiro" dos cards de compra e venda. -->
                    <ul class="batch-itens" data-test="entrega-valores">
                      <template v-if="e.frete_metodo === 'correios'">
                        <li v-if="e.frete_valor != null" class="batch-item">
                          <span class="batch-item-nome">Frete cobrado do comprador</span>
                          <span class="batch-item-qtd">pago junto com o pedido</span>
                          <span class="batch-item-sub">{{ formatBRL(e.frete_valor) }}</span>
                        </li>
                        <li class="batch-item">
                          <span class="batch-item-nome">Pago nos Correios</span>
                          <!-- Venda de grupo: o que quem postou respondeu na baixa.
                               "Do bolso" é o que o grupo deve reembolsar a essa
                               pessoa (pendência em Repasses). -->
                          <span class="batch-item-qtd">
                            <template v-if="e.frete_custo_real == null">valor não informado</template>
                            <template v-else-if="e.frete_custo_pago_por === 'membro'">do bolso de {{ e.entregador ? nomeUser(e.entregador) : 'quem postou' }}</template>
                            <template v-else-if="e.frete_custo_pago_por === 'grupo'">dinheiro do grupo</template>
                            <template v-else>na postagem</template>
                          </span>
                          <strong v-if="e.frete_custo_real != null" class="batch-item-sub valor-saida">{{ formatBRL(e.frete_custo_real) }}</strong>
                        </li>
                      </template>
                      <!-- Frete da entrega na cidade = repasse a quem entregou: dinheiro que sai, no mesmo vermelho do cabeçalho. -->
                      <li v-else-if="e.frete_valor != null && grupoContexto" class="batch-item">
                        <span class="batch-item-nome">Frete da entrega</span>
                        <span class="batch-item-qtd">a repassar a quem entregou</span>
                        <strong class="batch-item-sub valor-saida">{{ formatBRL(e.frete_valor) }}</strong>
                      </li>
                      <li v-else-if="e.frete_valor != null" class="batch-item">
                        <span class="batch-item-nome">Frete cobrado do comprador</span>
                        <span class="batch-item-qtd">pago junto com o pedido</span>
                        <span class="batch-item-sub">{{ formatBRL(e.frete_valor) }}</span>
                      </li>
                      <li v-else class="batch-item">
                        <span class="batch-item-nome">Sem frete informado</span>
                      </li>
                    </ul>
                  </template>

                  <!-- Mesma regra da fila: em retirada o endereço não é
                       parte da entrega, então não aparece no histórico. -->
                  <template v-if="e.endereco && e.frete_metodo !== 'retirada'">
                    <div class="pedido-sub pedido-sub-titulo entrega-titulo">Endereço de entrega</div>
                    <div class="pedido-sub">
                      {{ e.endereco.resumo }}<template v-if="e.endereco.cep"> · CEP {{ e.endereco.cep }}</template>
                    </div>
                  </template>

                  <!-- Código de rastreio informado na postagem (correios). -->
                  <template v-if="e.frete_rastreio">
                    <div class="pedido-sub pedido-sub-titulo entrega-titulo">Código de rastreio</div>
                    <div class="rastreio-linha">
                      <button type="button" class="rastreio-codigo" title="Copiar o código de rastreio" @click="copiarRastreio(e.frete_rastreio)">
                        <span>{{ e.frete_rastreio }}</span>
                        <n-icon :size="15" aria-hidden="true"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,21H8V7H19M19,5H8A2,2 0 0,0 6,7V21A2,2 0 0,0 8,23H19A2,2 0 0,0 21,21V7A2,2 0 0,0 19,5M16,1H4A2,2 0 0,0 2,3V17H4V3H16V1Z" /></svg></n-icon>
                      </button>
                      <a v-if="ehCodigoDosCorreios(e.frete_rastreio)" class="rastreio-site" :href="linkRastreioCorreios(e.frete_rastreio)" target="_blank" rel="noopener" title="Acompanhar no site dos Correios">
                        <span>Site dos</span><span>Correios</span>
                      </a>
                      <!-- Outras transportadoras (2026-12-13): o Melhor Rastreio, do
                           Melhor Envio, acompanha os códigos das etiquetas compradas por lá. -->
                      <a v-else class="rastreio-site" :href="linkMelhorRastreio(e.frete_rastreio)" target="_blank" rel="noopener" title="Acompanhar no Melhor Rastreio" data-test="rastreio-melhor-rastreio">
                        <span>Acompanhar</span><span>a entrega</span>
                      </a>
                    </div>
                  </template>

                  <template v-if="e.itens?.length">
                    <div class="pedido-sub pedido-sub-titulo entrega-titulo">Itens da entrega</div>
                  </template>
                  <ul v-if="e.itens?.length" class="batch-itens" data-test="entrega-itens">
                    <li v-for="it in e.itens" :key="it.id" class="batch-item batch-item-separar">
                      <span class="batch-item-nome" :style="estiloItemSeparar">{{ it.titulo || 'Item' }}</span>
                      <span class="batch-item-qtd" :style="estiloItemSeparar">{{ formatQuantidadeItem(it) }}</span>
                    </li>
                  </ul>

                  <!-- A trilha do workflow — quem separou, conferiu e entregou,
                       cada passo com sua data. -->
                  <div class="pedido-sub pedido-sub-titulo entrega-titulo">Histórico da entrega</div>
                  <div v-if="e.workflow?.separado" class="pedido-sub">
                    🧺 Separado por {{ e.workflow.separado.por ? nomeUser(e.workflow.separado.por) : 'sistema' }}<template v-if="e.workflow.separado.em"> · {{ formatDataHora(e.workflow.separado.em) }}</template>
                  </div>
                  <div v-if="e.workflow?.conferido" class="pedido-sub">
                    ☑ Conferido por {{ e.workflow.conferido.por ? nomeUser(e.workflow.conferido.por) : 'sistema' }}<template v-if="e.workflow.conferido.em"> · {{ formatDataHora(e.workflow.conferido.em) }}</template>
                  </div>
                  <div class="pedido-sub">
                    ✔ {{ e.frete_metodo === 'correios' ? 'Postado' : 'Entregue' }} por {{ e.entregador ? nomeUser(e.entregador) : 'sistema' }}<template v-if="e.motoboy"> · levado pelo motoboy {{ e.motoboy }}</template><template v-if="e.entregue_em"> · {{ formatDataHora(e.entregue_em) }}</template>
                  </div>

                  <!-- Recibo da postagem (correios): o mesmo visor dos
                       comprovantes de Pix — proxy autenticado, imagem inline
                       ou PDF para baixar. Sem recibo, quem pode dar baixa
                       nesse tipo de entrega ainda anexa por aqui. -->
                  <template v-if="e.frete_metodo === 'correios'">
                    <!-- Com recibo: o mesmo bloco "Correios" do card da compra
                         (aberto, em lista, o título é do próprio componente). -->
                    <ComprovantesPix
                      v-if="e.frete_comprovante"
                      :comprovantes="[e.frete_comprovante]"
                      :pago="false"
                      sem-dropdown
                      centralizado
                      em-lista
                      sem-estado
                      titulo="Correios"
                      rotulo="Comprovante dos Correios"
                    />
                    <template v-else>
                      <div class="pedido-sub pedido-sub-titulo entrega-titulo">Correios</div>
                      <div v-if="podeEntregarMetodo('correios')" class="pedido-sub entrega-centro" style="margin-top: 6px;">
                        <FreteComprovanteBotao
                          :compra-id="e.id"
                          rotulo="Anexar comprovante dos Correios"
                          @anexado="(c: FreteComprovante) => e.frete_comprovante = c"
                        />
                      </div>
                      <div v-else class="pedido-sub entrega-centro">Sem comprovante anexado</div>
                    </template>
                  </template>
                    </div>
                  </n-collapse-item>
                </n-collapse>
              </div>
            </div>
          </template>
          </template>
        </div>

        <div v-else class="container">
          <!-- Same permission surface as Nossos Anúncios (produtos). -->
          <AcessoTag :nivel="acessoDe('produtos')" :sem-acesso="semAcessoProdutos" />
          <TituloSticky :texto="grupoContexto ? 'Nossas Vendas' : 'Minhas Vendas'" icone="compras" />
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
                    <a v-if="ehCodigoDosCorreios(c.frete.rastreio)" class="rastreio-site" :href="linkRastreioCorreios(c.frete.rastreio)" target="_blank" rel="noopener" title="Acompanhar no site dos Correios">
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
                      @anexado="(cp: FreteComprovante) => onReembolsoComprovanteAnexado(c, cp)"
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

      <!--
        Bottom menu — matches the MinhasPlantas bottom-action-bar layout:
        vertical icon-on-top / label-below buttons. Mercado is a toggle
        rather than a set of actions, so the active button gets the theme
        green while inactive stays in the same muted-white MinhasPlantas
        uses. SVGs use `fill="currentColor"` so they track that color
        without per-state fills. Shopping-cart icon matches TopMenu's
        Mercado tab + the cart icon in the icons row; tag icon mirrors the
        same Material stroke weight.
      -->
      <Teleport to="#app-bottom-slot">
      <div class="bottom-action-bar" :class="{ 'lens-grupo': !!grupoContexto }">
        <button
          class="bottom-action-btn"
          :class="{ active: modo === 'comprar' }"
          @click="setModo('comprar')"
        >
          <!--
            Flying dollar notes — traced from public/icons/flying-money.png
            (that PNG is the source artwork; this is its outline vectorised so
            the glyph can take `currentColor` and track the active/inactive
            state like every other icon in this bar, which a raster <img>
            could not). fill-rule evenodd keeps the outline hollow.
          -->
          <n-icon :size="20">
            <svg viewBox="0 0 24 24">
              <path fill="currentColor" fill-rule="evenodd" d="M2.84,1.50 3.05,1.48 3.30,1.69 3.40,2.34 3.77,2.91 6.38,5.04 7.34,6.14 7.52,6.61 7.52,7.27 7.24,8.16 7.27,9.02 8.74,7.12 10.36,5.74 11.86,4.90 12.75,4.57 12.98,4.52 13.36,4.76 19.17,9.87 19.34,10.12 19.22,10.48 18.54,10.78 19.48,11.62 19.52,12.00 19.31,12.21 18.84,12.35 17.58,13.05 16.01,14.39 16.83,13.99 17.67,14.04 18.75,14.51 21.47,16.24 22.12,16.48 23.02,16.38 23.32,16.64 23.32,16.88 22.85,17.67 22.22,18.30 21.47,18.73 20.91,18.87 20.25,18.87 20.55,19.22 20.55,19.45 20.16,19.95 19.69,20.27 19.08,20.51 18.33,20.55 17.25,20.18 17.32,20.72 16.97,20.98 16.17,20.93 15.28,20.51 14.37,19.45 13.69,18.02 13.20,19.08 12.59,19.97 11.72,20.88 10.97,21.45 9.98,21.96 8.77,22.34 7.73,22.48 6.52,22.38 0.82,16.22 1.08,15.82 1.76,15.89 0.68,14.72 0.63,14.44 0.84,14.18 2.62,14.27 3.52,14.04 4.69,13.34 5.32,12.70 5.93,11.81 5.88,11.58 5.25,11.13 4.41,10.95 3.42,10.90 2.20,10.52 1.29,9.75 0.96,9.14 0.91,8.58 1.17,8.37 1.62,8.39 1.05,7.78 0.77,7.22 0.68,6.89 0.73,5.86 1.17,4.99 1.41,4.90 1.80,5.06 1.62,4.41 1.71,3.09 2.23,2.11 2.84,1.50ZM2.77,2.70 2.37,3.56 2.37,4.36 2.70,5.16 3.45,6.05 3.49,6.33 3.38,6.54 3.05,6.63 1.55,5.84 1.43,6.14 1.43,6.80 1.71,7.41 2.25,7.95 3.52,8.60 3.68,9.00 3.38,9.30 1.80,9.19 2.16,9.59 2.81,9.96 3.52,10.15 5.25,10.34 6.38,10.95 6.87,9.89 6.49,9.05 6.49,8.06 6.77,7.17 6.73,6.61 6.14,5.84 3.89,4.05 3.12,3.28 2.77,2.70ZM12.75,5.37 11.79,5.81 12.47,6.02 13.45,6.02 13.57,5.95 13.50,5.88 12.89,5.37 12.75,5.37ZM10.97,6.26 9.52,7.43 8.27,8.91 7.48,10.27 6.40,12.52 5.79,13.31 4.95,14.06 4.85,14.81 4.52,15.61 4.03,16.20 3.45,16.55 5.58,18.87 6.98,18.82 7.50,18.91 8.58,19.29 9.28,19.76 9.94,19.43 10.85,18.56 11.41,17.77 12.49,15.47 13.48,13.92 15.14,12.12 16.48,11.11 16.34,10.41 16.38,9.84 16.85,8.86 16.59,8.60 14.30,6.59 13.50,6.77 12.42,6.77 11.53,6.54 10.97,6.26ZM11.88,9.23 12.70,9.30 13.24,9.94 13.29,10.45 13.10,10.92 12.47,11.37 12.19,11.41 11.58,11.23 11.27,10.92 11.09,10.50 11.18,9.80 11.53,9.40 11.88,9.23ZM17.44,9.35 17.13,9.94 17.16,10.66 18.26,10.08 17.44,9.35ZM12.05,9.96 11.84,10.17 11.84,10.41 12.19,10.66 12.49,10.45 12.54,10.22 12.33,9.96 12.05,9.96ZM9.16,11.16 9.70,11.13 9.89,11.23 10.01,11.62 9.75,11.88 9.09,11.98 8.70,12.33 8.60,12.52 8.65,13.03 8.81,13.20 9.19,13.15 10.03,12.59 10.69,12.30 11.44,12.40 11.84,12.80 11.98,13.12 11.98,13.55 11.70,14.16 12.21,14.67 12.21,14.91 12.05,15.12 11.72,15.16 11.20,14.74 10.78,15.02 10.17,15.12 9.84,15.02 9.54,14.77 9.54,14.44 9.75,14.23 10.41,14.37 10.99,13.92 11.23,13.45 11.23,13.22 11.06,13.05 10.78,13.05 9.19,13.95 8.53,13.90 8.09,13.55 7.85,13.08 7.85,12.38 7.99,12.00 7.76,11.77 7.71,11.53 7.97,11.23 8.20,11.23 8.53,11.46 9.16,11.16ZM17.77,11.18 15.66,12.68 14.65,13.69 14.04,14.48 14.72,14.74 15.40,13.92 16.50,12.91 17.34,12.30 18.42,11.74 17.77,11.18ZM4.03,14.60 3.09,14.93 1.99,15.05 2.86,15.96 3.33,15.77 3.77,15.38 4.05,14.86 4.03,14.60ZM7.38,14.72 7.88,14.74 8.16,14.88 8.46,15.19 8.65,15.66 8.51,16.36 8.25,16.66 7.78,16.90 7.31,16.90 6.89,16.71 6.45,16.03 6.59,15.23 6.94,14.88 7.38,14.72ZM16.92,14.74 15.94,15.35 15.09,15.54 14.34,15.45 13.59,15.12 12.91,16.31 12.94,16.43 13.45,16.62 13.99,17.11 15.16,19.31 15.70,19.90 16.22,20.18 16.38,20.16 15.77,18.84 15.77,18.61 15.98,18.35 16.36,18.40 17.53,19.48 18.00,19.71 18.75,19.80 19.41,19.57 19.62,19.36 18.40,18.23 18.35,17.95 18.47,17.74 18.80,17.65 19.83,18.07 20.86,18.12 21.52,17.88 22.20,17.30 20.77,16.71 17.95,14.93 17.39,14.74 16.92,14.74ZM7.45,15.45 7.24,15.61 7.20,15.94 7.41,16.15 7.64,16.15 7.85,15.98 7.90,15.75 7.69,15.49 7.45,15.45ZM2.25,16.66 6.94,21.73 8.81,21.59 9.98,21.16 10.83,20.65 12.12,19.36 13.15,17.44 13.08,17.27 12.61,17.13 11.51,18.94 10.83,19.66 10.08,20.23 8.91,20.74 7.31,20.93 6.33,20.74 3.02,17.20 2.48,16.66 2.25,16.66ZM6.28,19.57 6.70,20.09 6.89,20.13 8.02,20.18 8.41,20.06 7.22,19.62 6.28,19.57Z" />
            </svg>
          </n-icon>
          <span>Comprar</span>
        </button>
        <!-- Doors visible, locked doors explain themselves: under a grupo
             lens the Venda button is there for every member; without produtos
             or some entrega grant, the Venda screens show the locked-door
             panel in place (GrupoAcessoPainel: the group's status, your
             situation, who to ask, "Pedir acesso"). Personal context: always. -->
        <button
          class="bottom-action-btn"
          :class="{ active: modo === 'vender' }"
          @click="setModo('vender')"
        >
          <!--
            Dollar-sign glyph — Material's `currency-usd` shape. Replaces
            the previous price-tag icon (which collided visually with the
            "tag" metaphor more than it helped, since the bottom menu is a
            buyer/seller *mode* switcher, not a "list of tagged items"
            switcher). Same 24×24 viewBox + `fill="currentColor"` so the
            active-state color tracking is unchanged.
          -->
          <n-icon :size="20">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M7,15H9C9,16.08 10.37,17 12,17C13.63,17 15,16.08 15,15C15,13.9 13.96,13.5 11.76,12.97C9.64,12.44 7,11.78 7,9C7,7.21 8.47,5.69 10.5,5.18V3H13.5V5.18C15.53,5.69 17,7.21 17,9H15C15,7.92 13.63,7 12,7C10.37,7 9,7.92 9,9C9,10.1 10.04,10.5 12.24,11.03C14.36,11.56 17,12.22 17,15C17,16.79 15.53,18.31 13.5,18.82V21H10.5V18.82C8.47,18.31 7,16.79 7,15Z"/></svg>
          </n-icon>
          <span>Vender</span>
        </button>
      </div>
      </Teleport>


      <!-- ══════════════ PIX MODAL ══════════════ -->
      <!-- "O que aconteceu com meu pedido": aberto ao tocar numa notificação
           de mudança de status. Explica a etapa e mostra o pedido por trás,
           já expandido na lista de Minhas Compras. -->
      <!-- Título sem emoji e centrado. Aberto do card ("Histórico do pedido")
           vai direto à linha do tempo: sem texto explicativo e sem a linha do
           item; aberto de um aviso mantém a explicação da etapa e o item. -->
      <n-modal :mask-closable="false"
        v-model:show="showEventoPedidoModal"
        preset="card"
        :title="eventoPedidoInfo ? eventoPedidoInfo.titulo : 'Seu pedido'"
        header-style="text-align: center;"
        style="width: 92vw; max-width: 420px;"
      >
        <template v-if="eventoPedidoInfo">
          <p v-if="eventoPedidoModal?.tipo !== 'historico'" class="evento-explicacao">{{ eventoPedidoInfo.explicacao }}</p>
          <div v-if="eventoPedidoCompra" class="evento-pedido">
            <div v-if="eventoPedidoModal?.tipo !== 'historico'" class="pedido-sub">
              {{ tituloPedido(eventoPedidoCompra) }}
              <template v-if="eventoPedidoCompra.total != null"> · {{ formatBRL(eventoPedidoCompra.total) }}</template>
            </div>
            <!-- Linha do tempo do pedido: a mesma história append-only que o
                 vendedor vê no Histórico — cada etapa, quem fez e quando,
                 incluindo desfeitos e o reembolso. A etapa que motivou o
                 aviso fica destacada. -->
            <div class="evento-timeline">
              <div
                v-for="row in auditoriaRows(eventoPedidoCompra, true)"
                :key="row.key"
                class="audit-row"
                :class="{ 'audit-row-atual': row.key === eventoPedidoRowAtual }"
              >
                <div class="audit-row-head">
                  <span class="audit-row-icon" :class="`audit-row-icon-${row.tone}`">✓</span>
                  <span class="audit-row-label">{{ row.label }}</span>
                </div>
                <div class="audit-row-meta">
                  <template v-if="row.por">por <strong>{{ nomeUser(row.por) }}</strong> · </template>{{ formatDataHora(row.at) }}
                </div>
                <a v-if="row.imagem_url" :href="row.imagem_url" target="_blank" rel="noopener" class="audit-row-foto">
                  <img :src="row.imagem_url" alt="Foto da etapa" />
                </a>
              </div>
            </div>
          </div>
          <!-- Onde o pedido está AGORA, depois da história toda: centrado e
               isolado por 35px de cada lado. -->
          <div v-if="eventoPedidoCompra" class="evento-status-atual">
            <strong>Status atual:</strong> {{ statusLabel(eventoPedidoCompra.status, ehDespacho(eventoPedidoCompra)) }}
          </div>
          <!-- Mesmo esquema do "Pagar com PIX" (fundo preto, borda e letras
               azuis, largura do texto, centrado). Aberto do card diz "Fechar";
               aberto de um aviso diz "Ver pedido", porque fechar revela o
               pedido já expandido na lista. -->
          <n-button type="info" ghost size="small" class="cta-pix" style="margin-top: 0;" @click="showEventoPedidoModal = false">
            {{ eventoPedidoModal?.tipo === 'historico' ? 'Fechar' : 'Ver pedido' }}
          </n-button>
        </template>
      </n-modal>

      <!-- Etiquetas do anúncio (2026-10-26): adicionar/tirar direto do card
           de "Nossos anúncios", sem passar pelo editar. -->
      <n-modal :mask-closable="false" v-model:show="showTagsModal" preset="card" :title="`Etiquetas — ${tagsAnuncio.titulo ?? 'Anúncio'}`" style="width: 92vw; max-width: 440px;">
        <n-dynamic-tags v-model:value="tagsAnuncio.nomes" :max="4" :input-props="{ maxlength: 40 }" class="etiquetas-campo" data-tags-modal><template #input="{ submit }"><EtiquetaInput :submit="submit" :escolhidas="tagsAnuncio.nomes" :so-da-feira="tagsAnuncio.moderacao" /></template></n-dynamic-tags>
        <div v-if="tagsAnuncio.nomes.length < 4 && tagsSugeridas(tagsAnuncio.nomes, tagsAnuncio.moderacao).length" class="tags-sugeridas">
          <n-tag v-for="t in tagsSugeridas(tagsAnuncio.nomes, tagsAnuncio.moderacao)" :key="t.id" size="small" round :bordered="false" class="etiqueta tag-sugerida" @click="tagsAnuncio.nomes = [...tagsAnuncio.nomes, t.nome]">+ {{ t.nome }}</n-tag>
        </div>
        <p v-if="tagsAnuncio.moderacao" class="campo-explicacao" style="margin: 8px 0 0;" data-test="tags-moderacao-aviso">Você está corrigindo este anúncio pela moderação. Toque numa etiqueta que já existe na feira ou digite uma nova. A troca fica registrada na linha do tempo do anúncio.</p>
        <p v-else class="campo-explicacao" style="margin: 8px 0 0;">{{ EXPLICACAO_ETIQUETAS }}</p>
        <template #footer>
          <n-space justify="center" size="small" class="etiquetas-acoes">
            <n-button :disabled="tagsAnuncio.salvando" @click="showTagsModal = false">Cancelar</n-button>
            <n-button strong type="primary" :loading="tagsAnuncio.salvando" data-test="tags-anuncio-salvar" @click="salvarTagsAnuncio">Salvar</n-button>
          </n-space>
        </template>
      </n-modal>

      <!-- ══════════════ NOVO PRODUTO MODAL ══════════════ -->
      <n-modal :mask-closable="false" v-model:show="showNovoModal" preset="card" title="Anunciar produto" style="width: 92vw; max-width: 460px;">
        <!-- Pré-preenchido a partir do card da produção (2026-10-22). -->
        <n-alert v-if="novoOrigem" type="info" :show-icon="false" style="margin-bottom: 12px;" data-test="novo-origem">
          A partir da produção <strong>{{ novoOrigem.origem.nome ?? '(sem nome)' }}</strong>: nome, descrição e fotos
          vieram de lá — confira e complete preço e estoque.
          <template v-if="novoOrigem.atividade_ids.length">
            O anúncio nasce vinculado a {{ novoOrigem.atividade_ids.length }}
            {{ novoOrigem.atividade_ids.length === 1 ? 'produção' : 'produções' }}.
          </template>
          <template v-else>A produção ainda não tem plantio, colheita ou fabricação registrados; o vínculo se faz depois, pelo card.</template>
          <template v-if="novoOrigem.fotosDeOutros > 0">
            {{ novoOrigem.fotosDeOutros }} {{ novoOrigem.fotosDeOutros === 1 ? 'foto enviada por outra pessoa ficou' : 'fotos enviadas por outras pessoas ficaram' }} de fora — só quem enviou pode usá-las no anúncio.
          </template>
        </n-alert>
        <!-- Photos first, with previews, so the seller sees what they're posting. -->
        <div class="campo">
          <label class="campo-label">Fotos</label>
          <!-- Preview the added photos in a carousel, same shape as the produto card. -->
          <!-- `:key` no COUNT — mesmo bug do carrossel do editar: os clones do
               modo loop não acompanham slides adicionados/removidos. -->
          <n-carousel
            v-if="novoImagemPreviews.length > 0"
            :key="novoImagemPreviews.length"
            :show-dots="novoImagemPreviews.length > 1"
            :show-arrow="novoImagemPreviews.length > 1"
            :autoplay="false"
            class="novo-foto-carousel carousel-fit"
          >
            <div v-for="(src, i) in novoImagemPreviews" :key="i" class="novo-foto-slide carousel-fit-slide">
              <img :src="src" alt="Pré-visualização" />
              <button class="novo-foto-remove" type="button" title="Remover foto" @click="removerNovaImagem(i)">×</button>
            </div>
          </n-carousel>
          <BotaoAdicionarFoto class="novo-foto-add-row" :loading="uploadingImg" @change="onPickImagem" />
        </div>

        <div class="campo">
          <label class="campo-label">Título *</label>
          <n-input v-model:value="novoForm.titulo" placeholder="Ex.: Tomate orgânico" />
        </div>
        <div class="campo">
          <label class="campo-label">Descrição</label>
          <n-input v-model:value="novoForm.descricao" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" />
        </div>
        <!--
          Phase A multi-variant editor. Each row defines one variant
          (produto_unidade_tipo) — sold in multiple sizes with their own price
          and starting stock. Each field sits on its own line; quantity/price/
          stock open the numeric keypad on mobile.
        -->
        <div class="campo">
          <label class="campo-label">Variantes *</label>
          <div class="variante-edit-list">
            <div
              v-for="(v, i) in novoForm.unidades_tipo"
              :key="i"
              class="variante-edit-row"
            >
              <div class="variante-edit-head">
                <span class="variante-edit-num">#{{ i + 1 }}</span>
                <n-button
                  size="tiny"
                  circle
                  type="error"
                  :disabled="novoForm.unidades_tipo.length <= 1"
                  title="Remover esta variante"
                  @click="removeVariante(i)"
                >
                  <template #icon>
                    <n-icon>
                      <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                    </n-icon>
                  </template>
                </n-button>
              </div>
              <div class="campo">
                <label class="campo-label">Qtd por pacote</label>
                <InputDecimalMascara
                  v-model:value="v.quantidade_por_unidade"
                  :min="0.01"
                  style="width: 100%;"
                  @focus="selectOnFocus"
                />
              </div>
              <div class="campo">
                <label class="campo-label">Unidade de medida</label>
                <n-select v-model:value="v.unidade" :options="unidadeOptions" />
              </div>
              <div class="campo">
                <label class="campo-label">Preço do pacote (R$) *</label>
                <InputDecimalMascara
                  v-model:value="v.preco"
                  :min="0"
                  :disabled="novoForm.is_doacao"
                  style="width: 100%;"
                />
              </div>
              <div class="campo">
                <label class="campo-label">Estoque</label>
                <n-input-number
                  v-model:value="v.quantidade_inicial"
                  :min="0"
                  :precision="0"
                  :parse="parseNumberLoose"
                  :input-props="numericKeypadInput"
                  style="width: 100%;"
                  @focus="selectOnFocus"
                />
              </div>
              <div class="campo">
                <label class="campo-label">Rótulo (opcional)</label>
                <n-input
                  v-model:value="v.rotulo"
                  placeholder='Ex.: "Pack pequeno", "Cesto duplo"'
                  maxlength="120"
                />
              </div>
            </div>
            <n-button size="small" tertiary block @click="addVariante">
              + adicionar variante
            </n-button>
          </div>
        </div>

        <!--
          Listing type. "Semente crioula" is now an opt-in: when ticked it routes
          through the family-farmer authorization + Lei 10.711/2003 compliance
          gate below; ordinary listings skip it. `is_doacao` removes the preço > 0
          requirement (free exchange / troca).
        -->
        <div class="campo">
          <n-space vertical size="small">
            <n-checkbox v-model:checked="novoForm.semente_crioula">
              Semente crioula (Lei 11.326/2006 — agricultor familiar)
            </n-checkbox>
            <n-checkbox v-model:checked="novoForm.is_doacao">
              É uma doação (sem preço)
            </n-checkbox>
            <!-- D80 (2026-11-01): origem animal exige o registro da inspeção
                 sanitária, declarado por quem vende e visível no anúncio. -->
            <n-checkbox v-model:checked="novoForm.origem_animal" data-test="novo-origem-animal">
              Produto de origem animal (queijo, leite, carne, ovos, mel, embutidos…)
            </n-checkbox>
            <!--
              Frete: perecíveis (default) só saem por entrega local; marcar
              aqui habilita o despacho pelos Correios para este anúncio (o
              vendedor também precisa do opt-in de Correios no perfil).
            -->
            <n-checkbox v-model:checked="novoForm.enviavel_correios">
              Pode ser enviado pelos Correios (produto não perecível)
            </n-checkbox>
          </n-space>
        </div>

        <!--
          Perecível é pergunta própria (obrigatória): decide a janela de
          arrependimento do CDC art. 49 — perecível não tem os 7 dias e o
          repasse libera na entrega. Antes era inferido do Correios (errado:
          artesanato vendido só localmente perdia o direito).
        -->
        <div class="campo">
          <label class="campo-label">Este produto é perecível? <span style="color:#d03050">*</span></label>
          <n-radio-group v-model:value="novoForm.perecivel">
            <n-space>
              <n-radio :value="true">Sim, é perecível</n-radio>
              <n-radio :value="false">Não</n-radio>
            </n-space>
          </n-radio-group>
          <p class="campo-explicacao" style="margin: 4px 0 0;">
            Perecível: não tem os 7 dias de arrependimento do CDC; o repasse libera na entrega.
          </p>
        </div>

        <!-- Etiquetas (2026-10-26): categorias livres do anúncio. Finanças
             mostra um card por etiqueta somando o que cada categoria vendeu
             e gastou. As que já existem aparecem para tocar e colocar. -->
        <div class="campo" data-test="novo-tags">
          <label class="campo-label">Etiquetas (categorias)</label>
          <n-dynamic-tags v-model:value="novoForm.tags" :max="4" :input-props="{ maxlength: 40 }" class="etiquetas-campo"><template #input="{ submit }"><EtiquetaInput :submit="submit" :escolhidas="novoForm.tags" /></template></n-dynamic-tags>
          <div v-if="novoForm.tags.length < 4 && tagsSugeridas(novoForm.tags).length" class="tags-sugeridas">
            <n-tag v-for="t in tagsSugeridas(novoForm.tags)" :key="t.id" size="small" round :bordered="false" class="etiqueta tag-sugerida" @click="novoForm.tags = [...novoForm.tags, t.nome]">+ {{ t.nome }}</n-tag>
          </div>
          <p class="campo-explicacao" style="margin: 4px 0 0;">Ex.: hortaliças, doces, artesanato. {{ EXPLICACAO_ETIQUETAS }}</p>
        </div>

        <!--
          Peso e medidas da embalagem (por unidade) — é o que a cotação dos
          Correios usa. Um campo por linha, com rótulo e teclado numérico:
          na tela do celular os quatro lado a lado viravam caixinhas sem nome.
        -->
        <template v-if="novoForm.enviavel_correios">
          <div class="campo">
            <label class="campo-label">Peso de uma unidade, em gramas <span style="color:#d03050">*</span></label>
            <n-input-number
              v-model:value="novoForm.peso_gramas"
              :min="1"
              :max="30000"
              :precision="0"
              :parse="parseNumberLoose"
              :input-props="numericKeypadInput"
              :status="novoForm.peso_gramas ? undefined : 'error'"
              placeholder="ex.: 500"
              style="width: 100%;"
              @focus="selectOnFocus"
            >
              <template #suffix>g</template>
            </n-input-number>
            <p class="campo-explicacao" style="margin: 4px 0 0;">
              Usado na cotação do frete dos Correios. Sem peso o anúncio não sai pelos Correios.
            </p>
          </div>
          <div class="campo">
            <label class="campo-label">Altura da embalagem, em centímetros</label>
            <n-input-number
              v-model:value="novoForm.altura_cm"
              :min="1"
              :max="150"
              :precision="0"
              :parse="parseNumberLoose"
              :input-props="numericKeypadInput"
              placeholder="ex.: 10"
              style="width: 100%;"
              @focus="selectOnFocus"
            >
              <template #suffix>cm</template>
            </n-input-number>
          </div>
          <div class="campo">
            <label class="campo-label">Largura da embalagem, em centímetros</label>
            <n-input-number
              v-model:value="novoForm.largura_cm"
              :min="1"
              :max="150"
              :precision="0"
              :parse="parseNumberLoose"
              :input-props="numericKeypadInput"
              placeholder="ex.: 15"
              style="width: 100%;"
              @focus="selectOnFocus"
            >
              <template #suffix>cm</template>
            </n-input-number>
          </div>
          <div class="campo">
            <label class="campo-label">Comprimento da embalagem, em centímetros</label>
            <n-input-number
              v-model:value="novoForm.comprimento_cm"
              :min="1"
              :max="150"
              :precision="0"
              :parse="parseNumberLoose"
              :input-props="numericKeypadInput"
              placeholder="ex.: 20"
              style="width: 100%;"
              @focus="selectOnFocus"
            >
              <template #suffix>cm</template>
            </n-input-number>
          </div>
        </template>

        <div v-if="novoForm.origem_animal" class="campo compliance-callout" data-test="novo-registro-sanitario">
          <label class="campo-label">Registro da inspeção sanitária</label>
          <n-input v-model:value="novoForm.registro_sanitario" placeholder="Ex.: SIM 123/2026 – Ibaiti/PR, SIE, SIF ou selo ARTE" maxlength="80" />
          <p class="compliance-hint">
            Produto de origem animal só pode ser vendido com inspeção (SIM municipal,
            SIE estadual, SIF federal ou o selo ARTE do queijo artesanal). O número
            aparece no anúncio para quem compra conferir. A Feirinha não inspeciona:
            quem declara responde pela veracidade.
          </p>
        </div>

        <div v-if="novoForm.semente_crioula && sementesAuthChecked && sementesAuthorized" class="campo compliance-callout">
          <n-checkbox v-model:checked="novoForm.compliance_attested">
            <span class="compliance-text">
              Declaro que esta semente/muda está em conformidade com a
              <strong>Lei nº 10.711/2003</strong> e suas regulamentações
              — sou produtor registrado no RENASEM, agricultor familiar com
              DAP/CAF comercializando sementes crioulas, ou estou realizando
              troca/doação não-comercial entre produtores.
            </span>
          </n-checkbox>
          <p class="compliance-hint">
            Sua declaração fica registrada com data e hora. Anúncios não-conformes
            podem ser removidos após denúncia e revisão pela moderação.
          </p>
        </div>

        <div v-else-if="novoForm.semente_crioula && sementesAuthChecked && !sementesAuthorized" class="campo compliance-callout">
          <p class="compliance-text">
            Para publicar sementes crioulas você precisa <strong>solicitar autorização</strong>
            antes. A moderação confere documentos comprovando que você é
            <strong>Assentado</strong>, <strong>Indígena</strong> ou
            <strong>Quilombola</strong> (Lei nº 11.326/2006). A publicação só
            é liberada após a aprovação.
          </p>
          <n-button block type="primary" size="small" style="margin-top: 8px;" @click="abrirSolicitacao">
            Solicitar autorização
          </n-button>
        </div>

        <ResponsavelSelect v-model="novoForm.responsavel_pessoa_id" vazio-label="Automático (produção vinculada ou quem anuncia; sem produtora marcada, fica do grupo)" placeholder="Automático" grupo-opcao so-produtoras style="margin-bottom: 20px;" />

        <!-- "Vincular produção" voltou ao cadastro (2026-10-26; tinha saído em
             20/10 em favor do caminho pelo card da produção). Uma produção pode
             estar em vários anúncios — o mesmo seletor do modal "Vincular
             produção" do card; vindo do card, já chega preenchido. -->
        <div class="vincular-secao-titulo">Vincular produção</div>
        <div class="campo">
          <label class="campo-label">Atividade</label>
          <n-select v-model:value="novoForm.atividade_ids" v-model:show="novoProvSelectAberto" :options="atividadeOptions" :loading="!provenanciaCarregada" multiple placeholder="Selecione plantios, colheitas ou fabricações seus" clearable filterable :virtual-scroll="false" :menu-props="{ class: 'prov-select-menu' }" :render-label="renderProvOption" :render-tag="renderProvTag" style="width: 100%;" data-test="novo-atividades" />
          <div v-if="novoForm.atividade_ids.length" class="prov-escolhidas" data-test="novo-prov-escolhidas">
            <div v-for="id in novoForm.atividade_ids" :key="id" class="vincular-row prov-escolhida">
              <span class="prov-escolhida-rotulo">{{ rotuloProvenanciaPorId(id) }}</span>
              <n-button quaternary size="small" title="Ver esta atividade antes de vincular" @click="previewProvenancia(id)">👁 Ver</n-button>
            </div>
          </div>
        </div>
        <!-- Produção da etiqueta (2026-11-27): em vez de escolher uma produção
             que já existe, a etiqueta (categoria) do anúncio vira o card de
             Produção — criado com o nome dela, ou reaproveitado se já existir. -->
        <div v-if="etiquetasParaProducao.length && podeCriarProducao" class="campo" data-test="novo-producao-etiqueta">
          <label class="campo-label">Ou criar a produção de uma etiqueta</label>
          <n-select v-model:value="novoProducaoDaEtiqueta" :options="etiquetasParaProducao.map((t) => ({ label: t, value: t }))" clearable placeholder="Nenhuma — só as produções escolhidas acima" :disabled="criando" />
          <p class="campo-explicacao" style="margin: 4px 0 0;">
            <template v-if="novoProducaoDaEtiqueta">
              Ao publicar, a produção <strong>{{ novoProducaoDaEtiqueta }}</strong> passa a existir na aba Produção, com esta etiqueta. Se você já tem uma produção com esse nome e essa etiqueta, é ela que será usada. O anúncio só nasce vinculado se ela já tiver um registro <strong>com foto</strong>; sem foto, a produção não aparece na vitrine.
            </template>
            <template v-else>Escolha uma das etiquetas deste anúncio para ela virar a categoria de produção dele.</template>
          </p>
        </div>
        <p class="provenancia-hint" style="margin: 0 0 20px;">
          Vincular um registro o torna <strong>público</strong> para que compradores possam vê-lo.
          A mesma produção pode estar em vários anúncios. Só produção <strong>com foto</strong> pode ser vinculada.
          <template v-if="grupoContexto"> Só produções <strong>deste grupo</strong> entram num anúncio do grupo.</template>
        </p>

        <!-- Erro do servidor que pede ação fora deste modal (cadastro
             fiscal): inline, com a porta certa — não um toast que some. -->
        <n-alert v-if="erroPublicar" type="warning" :show-icon="false" style="margin-bottom: 8px;" data-testid="erro-publicar">
          {{ erroPublicar }}
          <n-button size="tiny" tertiary style="margin-left: 6px;" @click="irResolverPublicar">
            {{ grupoContexto ? 'Ir ao grupo' : 'Ir ao perfil' }}
          </n-button>
        </n-alert>
        <n-button type="primary" block :loading="criando" :disabled="!podeAnunciar" data-test="btn-publicar" @click="pedirConfirmacaoPublicar">Publicar anúncio</n-button>
      </n-modal>

      <!-- Confirmação do "Publicar anúncio" (2026-10-20): um toque a mais
           contra o clique sem querer — publicar põe o anúncio na prateleira
           (ou na fila de aprovação do grupo) na hora. Mesmo desenho dos
           outros "Confirmar …?" do view. -->
      <n-modal :mask-closable="false"
        v-model:show="showConfirmarPublicar"
        preset="card"
        title="Publicar anúncio?"
        style="width: min(92vw, 420px);"
        size="small"
        :bordered="false"
      >
        <div class="confirm-form">
          <span class="confirm-hint">
            <strong>{{ novoForm.titulo.trim() || 'Sem título' }}</strong>
            <template v-if="grupoContexto"> será anunciado em nome de <strong>{{ grupoContexto.nome }}</strong></template>
            <template v-else> será publicado na sua vitrine</template>.
            Dá para pausar ou editar depois, em Meus anúncios.
          </span>
          <div class="confirm-acoes">
            <n-button size="small" secondary :disabled="criando" @click="showConfirmarPublicar = false">Voltar</n-button>
            <n-button size="small" type="primary" :loading="criando" data-test="btn-publicar-confirmar" @click="confirmarPublicar">Publicar</n-button>
          </div>
        </div>
      </n-modal>

      <!-- ══════════════ EDITAR PRODUTO MODAL ══════════════ -->
      <!-- Same layout as the Anunciar produto modal, but prefilled and saving via
           PUT /auth/produtos/:id. Photos are added/removed live against the
           existing listing; variants edit in place (existing rows carry an id). -->
      <n-modal :mask-closable="false" v-model:show="showEditarModal" preset="card" :title="recuperandoAnuncio ? 'Recuperar anúncio' : 'Editar produto'" style="width: 92vw; max-width: 460px;">
        <!-- Recuperação pela lixeira (2026-10-20): confere-se tudo aqui e o
             "Salvar" é o que traz o anúncio de volta. -->
        <n-alert v-if="recuperandoAnuncio" type="info" :show-icon="false" style="margin-bottom: 12px;" data-test="recuperar-aviso">
          <template v-if="recuperandoAnuncio.motivo_lixeira === 'esgotado'">
            Este anúncio está sem estoque. Reponha as unidades abaixo e salve: ele volta à prateleira{{ grupoContexto ? ' pela fila de aprovação do grupo' : '' }}.
          </template>
          <template v-else>
            Confira estoque, preço e fotos. Ao salvar, o anúncio volta {{ grupoContexto ? 'pela fila de aprovação do grupo' : 'pausado — reative quando quiser' }}.
          </template>
        </n-alert>
        <div class="campo">
          <label class="campo-label">Fotos</label>
          <!-- `:key` no COUNT: o n-carousel em modo loop clona slides (último
               antes, primeiro depois) e não reconstrói os clones quando um
               slide entra/sai dinamicamente — adicionar a 3ª foto mostrava
               repetidas e escondia a nova. O remount refaz o trilho. -->
          <n-carousel
            v-if="editImagens.length > 0"
            :key="editImagens.length"
            :show-dots="editImagens.length > 1"
            :show-arrow="editImagens.length > 1"
            :autoplay="false"
            class="novo-foto-carousel carousel-fit"
          >
            <div v-for="img in editImagens" :key="img.id" class="novo-foto-slide carousel-fit-slide">
              <img :src="img.imagem_url ?? ''" alt="Foto do anúncio" />
              <button class="novo-foto-remove" type="button" title="Remover foto" @click="editImagemToRemove = img">×</button>
            </div>
          </n-carousel>
          <BotaoAdicionarFoto class="novo-foto-add-row" :loading="editUploadingImg" @change="onPickEditImagem" />
        </div>

        <div class="campo">
          <label class="campo-label">Título *</label>
          <n-input v-model:value="editForm.titulo" placeholder="Ex.: Tomate orgânico" />
        </div>
        <div class="campo">
          <label class="campo-label">Descrição</label>
          <n-input v-model:value="editForm.descricao" type="textarea" :autosize="{ minRows: 2, maxRows: 4 }" />
        </div>
        <!-- D80 (2026-11-01): origem animal + registro da inspeção sanitária. -->
        <div class="campo">
          <n-checkbox v-model:checked="editForm.origem_animal" data-test="edit-origem-animal">
            Produto de origem animal (queijo, leite, carne, ovos, mel, embutidos…)
          </n-checkbox>
          <template v-if="editForm.origem_animal">
            <n-input v-model:value="editForm.registro_sanitario" placeholder="Registro da inspeção: SIM, SIE, SIF ou selo ARTE + número" maxlength="80" style="margin-top: 8px;" data-test="edit-registro-sanitario" />
            <p class="compliance-hint">O número aparece no anúncio. A Feirinha não inspeciona: quem declara responde pela veracidade.</p>
          </template>
        </div>

        <div class="campo">
          <label class="campo-label">Variantes *</label>
          <div class="variante-edit-list">
            <div
              v-for="(v, i) in editForm.unidades_tipo"
              :key="v.id ?? `new-${i}`"
              class="variante-edit-row"
            >
              <div class="variante-edit-head">
                <span class="variante-edit-num">#{{ i + 1 }}</span>
                <n-button
                  size="tiny"
                  circle
                  type="error"
                  :disabled="editForm.unidades_tipo.length <= 1"
                  title="Remover esta variante"
                  @click="removeEditVariante(i)"
                >
                  <template #icon>
                    <n-icon>
                      <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                    </n-icon>
                  </template>
                </n-button>
              </div>
              <div class="campo">
                <label class="campo-label">Qtd por pacote</label>
                <InputDecimalMascara
                  v-model:value="v.quantidade_por_unidade"
                  :min="0.01"
                  style="width: 100%;"
                  @focus="selectOnFocus"
                />
              </div>
              <div class="campo">
                <label class="campo-label">Unidade de medida</label>
                <n-select v-model:value="v.unidade" :options="unidadeOptions" />
              </div>
              <div class="campo">
                <label class="campo-label">Preço do pacote (R$) *</label>
                <InputDecimalMascara
                  v-model:value="v.preco"
                  :min="0"
                  style="width: 100%;"
                />
              </div>
              <div class="campo">
                <label class="campo-label">Estoque</label>
                <n-input-number
                  v-model:value="v.estoque"
                  :min="0"
                  :precision="0"
                  :parse="parseNumberLoose"
                  :input-props="numericKeypadInput"
                  style="width: 100%;"
                  @focus="selectOnFocus"
                />
              </div>
              <div class="campo">
                <label class="campo-label">Rótulo (opcional)</label>
                <n-input
                  v-model:value="v.rotulo"
                  placeholder='Ex.: "Pack pequeno", "Cesto duplo"'
                  maxlength="120"
                />
              </div>
            </div>
            <n-button size="small" tertiary block @click="addEditVariante">
              + adicionar variante
            </n-button>
          </div>
        </div>

        <div class="campo" data-test="editar-tags">
          <label class="campo-label">Etiquetas (categorias)</label>
          <n-dynamic-tags v-model:value="editForm.tags" :max="4" :input-props="{ maxlength: 40 }" class="etiquetas-campo"><template #input="{ submit }"><EtiquetaInput :submit="submit" :escolhidas="editForm.tags" /></template></n-dynamic-tags>
          <div v-if="editForm.tags.length < 4 && tagsSugeridas(editForm.tags).length" class="tags-sugeridas">
            <n-tag v-for="t in tagsSugeridas(editForm.tags)" :key="t.id" size="small" round :bordered="false" class="etiqueta tag-sugerida" @click="editForm.tags = [...editForm.tags, t.nome]">+ {{ t.nome }}</n-tag>
          </div>
          <p class="campo-explicacao" style="margin: 4px 0 0;">{{ EXPLICACAO_ETIQUETAS }}</p>
        </div>
        <ResponsavelSelect v-model="editForm.responsavel_pessoa_id" vazio-label="Automático (quem publicou, se for produtora; senão do grupo)" placeholder="Automático" grupo-opcao so-produtoras />
        <!-- D42: trilha do "de quem é" deste anúncio — cada definição/troca,
             quem registrou e quando. Só sob a lente (é onde o campo existe). -->
        <div v-if="grupoContexto && (responsavelHistorico.length > 0 || loadingResponsavelHistorico)" class="responsavel-historico" data-test="responsavel-historico">
          <div class="responsavel-historico-titulo">Histórico de quem é</div>
          <n-spin v-if="loadingResponsavelHistorico" size="small" />
          <div v-for="h in responsavelHistorico" :key="h.id" class="responsavel-historico-linha">
            <span class="responsavel-historico-nome">{{ h.responsavel?.nome ?? h.pessoa_nome ?? 'Do grupo' }}</span>
            <span class="responsavel-historico-meta">
              {{ RESPONSAVEL_ORIGEM[h.origem] ?? h.origem }}
              · por <strong>{{ h.registrado_por?.nome || h.registrado_por?.username_slug || 'sistema' }}</strong>
              · {{ formatDataHora(h.registrado_em) }}
            </span>
          </div>
        </div>
        <!-- Vincular produção saiu daqui (2026-09-07): uma porta só, o ícone
             de vínculo no canto do card — editar é título, preço, variantes,
             fotos e responsável. -->
        <p class="provenancia-hint" style="margin: 20px 0;">
          Vincular um registro o torna <strong>público</strong> para que compradores
          possam vê-lo. Limpar o campo desfaz o vínculo (a visibilidade do registro
          permanece pública). Só produção <strong>com foto</strong> pode ser vinculada.
        </p>

        <n-button type="primary" block :loading="salvandoEdicao" :disabled="!editForm.titulo.trim() || editForm.titulo.trim().length < 2" data-test="btn-salvar-edicao" @click="recuperandoAnuncio ? (showConfirmarRecuperar = true) : salvarEdicao()">{{ recuperandoAnuncio ? 'Salvar e recuperar' : 'Salvar alterações' }}</n-button>
      </n-modal>

      <!-- Confirmação do "Salvar e recuperar" (2026-10-20): recuperar põe o
           anúncio de volta (na fila do grupo ou pausado na vitrine) — um
           toque a mais contra o clique sem querer, no desenho dos outros
           "Confirmar …?" do view. -->
      <n-modal :mask-closable="false"
        v-model:show="showConfirmarRecuperar"
        preset="card"
        title="Recuperar anúncio?"
        style="width: min(92vw, 420px);"
        size="small"
        :bordered="false"
      >
        <div class="confirm-form">
          <span class="confirm-hint">
            <strong>{{ editForm.titulo.trim() || recuperandoAnuncio?.titulo || 'O anúncio' }}</strong> sai de "Anúncios excluídos"
            <template v-if="recuperandoAnuncio?.motivo_lixeira === 'esgotado'">assim que tiver estoque</template>
            e volta {{ grupoContexto ? 'pela fila de aprovação do grupo' : 'pausado — reative quando quiser' }}.
            As alterações feitas aqui serão salvas.
          </span>
          <div class="confirm-acoes">
            <n-button size="small" secondary :disabled="salvandoEdicao" @click="showConfirmarRecuperar = false">Voltar</n-button>
            <n-button size="small" type="primary" :loading="salvandoEdicao" data-test="btn-recuperar-confirmar" @click="confirmarRecuperar">Salvar e recuperar</n-button>
          </div>
        </div>
      </n-modal>

      <!-- ══════════════ VINCULAR PLANTIO / COLHEITA (edit existing) ══════════════ -->
      <n-modal :mask-closable="false" v-model:show="showVincularModal" preset="card" title="Vincular produção" style="width: 92vw; max-width: 460px;">
        <ResponsavelSelect v-model="vincularForm.responsavel_pessoa_id" vazio-label="Automático (quem publicou, se for produtora; senão do grupo)" placeholder="Automático" grupo-opcao so-produtoras />
        <div class="campo">
          <label class="campo-label">Atividade</label>
          <!-- N:N (2026-09-06): mais de uma atividade por anúncio — plantio +
               colheita + fabricação juntos. Cada escolhida ganha o 👁 Ver. -->
          <n-select v-model:value="vincularForm.atividade_ids" v-model:show="vincularSelectAberto" :options="atividadeOptions" multiple placeholder="Selecione plantios, colheitas ou fabricações seus" clearable filterable :virtual-scroll="false" :menu-props="{ class: 'prov-select-menu' }" :render-label="renderProvOption" :render-tag="renderProvTag" style="width: 100%;" />
          <div v-if="vincularForm.atividade_ids.length" class="prov-escolhidas" data-test="prov-escolhidas">
            <div v-for="id in vincularForm.atividade_ids" :key="id" class="vincular-row prov-escolhida">
              <span class="prov-escolhida-rotulo">{{ rotuloProvenanciaPorId(id) }}</span>
              <n-button quaternary size="small" title="Ver esta atividade antes de vincular" @click="previewProvenancia(id)">👁 Ver</n-button>
            </div>
          </div>
        </div>
        <p class="provenancia-hint" style="margin: 20px 0;">
          Vincular um registro o torna <strong>público</strong> para que compradores
          possam vê-lo. Limpar o campo desfaz o vínculo (a visibilidade do registro
          permanece pública). Só produção <strong>com foto</strong> pode ser vinculada.
        </p>
        <n-button type="primary" block :loading="salvandoVinculo" style="font-weight: 700;" @click="salvarVinculo">Vincular produção</n-button>
      </n-modal>

      <!-- Pré-visualização da atividade escolhida nos modais de anúncio
           (criar / editar / vincular). Empilha por cima do modal do anúncio —
           que fica aberto, com a seleção intacta. Só leitura: o vínculo é
           decidido no modal de baixo. -->
      <n-modal :mask-closable="false" v-model:show="showProvPreview" @after-leave="provPreviewId = null">
        <AtividadeDetailView
          v-if="provPreviewId"
          :atividade-id="provPreviewId"
          :editable="false"
          closable
          @close="showProvPreview = false"
        />
      </n-modal>

      <!-- ══════════════ FRETE: ITENS SEM ENTREGA (aviso) ══════════════ -->
      <n-modal :mask-closable="false" v-model:show="showFreteAviso" preset="card" title="Alguns itens não chegam até você" style="width: 92vw; max-width: 480px;">
        <p class="modal-sub" style="margin-bottom: 10px;">
          Estes itens não têm opção de entrega para o endereço escolhido —
          produtos perecíveis só saem por entrega local do vendedor:
        </p>
        <div v-for="i in itensSemEntrega" :key="i.produto_unidade_tipo_id" class="frete-orfao">
          <strong>{{ i.titulo ?? 'Produto' }}</strong>
          <div class="frete-orfao-motivo">{{ i.motivo }}</div>
        </div>
        <n-space justify="end" style="margin-top: 16px;">
          <n-button @click="showFreteAviso = false">Cancelar</n-button>
          <n-button type="warning" @click="removerItensSemEntrega">
            Remover do carrinho e continuar
          </n-button>
        </n-space>
      </n-modal>

      <!-- ══════════════ TETO DE PEDIDOS EM ABERTO ══════════════ -->
      <!-- O servidor recusou o checkout porque a conta já tem pedidos demais
           sem baixa. Modal, não toast: a pessoa precisa parar e ler — o texto
           distingue o que falta pagar do que falta o vendedor confirmar. -->
      <n-modal :mask-closable="false" v-model:show="showLimitePedidos" preset="card" title="Você tem pedidos em aberto" style="width: 92vw; max-width: 480px;">
        <p class="modal-sub" style="margin-bottom: 10px; white-space: pre-line;">{{ limitePedidosMsg }}</p>
        <n-space justify="end" style="margin-top: 16px;">
          <n-button @click="showLimitePedidos = false">Fechar</n-button>
          <n-button type="info" ghost @click="irMinhasComprasDoAviso">Ver minhas compras</n-button>
        </n-space>
      </n-modal>

      <!-- ══════════════ FRETE: ESCOLHA DO MÉTODO ══════════════ -->
      <n-modal :mask-closable="false" v-model:show="showFreteEscolha" preset="card" title="Como você quer receber?" :header-style="{ textAlign: 'center' }" style="width: 92vw; max-width: 480px;">
        <div v-for="g in gruposComOpcoes" :key="grupoFreteKey(g)" class="frete-grupo">
          <n-radio-group v-model:value="freteEscolhas[grupoFreteKey(g)]" class="radios-azuis">
            <n-space vertical>
              <n-radio v-for="op in g.opcoes" :key="op.metodo" :value="op.metodo">
                <template v-if="op.metodo === 'local'">
                  <strong>Delivery</strong>
                  — {{ op.valor === 0 ? 'grátis' : `R$ ${op.valor.toFixed(2)}` }}
                  <!-- Delivery por km: a distância que entrou na conta. -->
                  <span v-if="op.distancia_km != null" data-test="frete-local-km"> · {{ kmTexto(op.distancia_km) }} de caminho</span>
                </template>
                <!-- Retirada: sem frete; o comprador busca no endereço abaixo. -->
                <template v-else-if="op.metodo === 'retirada'">
                  <strong>Retirada no local</strong> — sem frete
                  <div v-if="op.endereco" class="frete-retirada-endereco">📍 {{ op.endereco }}</div>
                </template>
                <template v-else>
                  <strong>{{ rotuloDespacho(op.servico) }}</strong>
                  — R$ {{ op.valor.toFixed(2) }}
                  <span v-if="op.prazo_dias"> · {{ op.prazo_dias }} dia(s) útil(eis)</span>
                  <n-tag v-if="op.estimado" size="tiny" type="warning" style="margin-left: 6px;">estimado</n-tag>
                  <!-- Coleta ou não, na cotação (2026-12-13). Dito do ponto de
                       vista de quem vende, para não confundir com "Retirada". -->
                  <div v-if="op.coleta === true" class="frete-coleta" data-test="frete-coleta">Com coleta: a transportadora busca o pacote com quem vende.</div>
                  <div v-else-if="op.coleta === false" class="frete-coleta" data-test="frete-coleta">Sem coleta: quem vende leva o pacote a um ponto de postagem.</div>
                </template>
              </n-radio>
            </n-space>
          </n-radio-group>
        </div>
        <p v-if="freteTotalEscolhido > 0" class="modal-sub frete-total">
          <strong>Frete total:</strong> R$ {{ freteTotalEscolhido.toFixed(2) }} (somado ao Pix)
        </p>
        <!-- CDC art. 49, fixo abaixo do total: os perecíveis do pedido são nomeados. -->
        <p v-if="grupoContexto" class="modal-sub cdc-linha" style="margin-top: 10px;">
          Compra em nome de empresa (CNPJ) não tem direito de arrependimento (CDC art. 49). Devolução por defeito continua valendo.
        </p>
        <p v-else class="modal-sub cdc-linha" style="margin-top: 10px;">
          Você pode desistir em até 7 dias após receber (CDC art. 49). Itens perecíveis não têm essa janela<span v-if="itensPereciveisCheckout.length">: <strong>{{ itensPereciveisCheckout.join(', ') }}</strong></span>.
        </p>
        <div class="confirm-acoes" style="margin-top: 35px;">
          <n-button @click="showFreteEscolha = false">Cancelar</n-button>
          <n-button type="info" ghost class="cta-pix frete-cta" @click="confirmarFreteEFinalizar">Confirmar e gerar Pix</n-button>
        </div>
      </n-modal>

      <!-- ══════════════ DEVOLUÇÃO (CDC art. 49) — comprador ══════════════ -->
      <n-modal :mask-closable="false" v-model:show="showDevolucaoModal" preset="card" title="Quero devolver esta compra" style="width: 92vw; max-width: 460px;">
        <p class="modal-sub" style="margin-bottom: 8px;">
          Pelo <strong>art. 49 do Código de Defesa do Consumidor</strong> você
          pode desistir da compra em até <strong>7 dias após o recebimento</strong>
          (produtos perecíveis não têm essa janela). Devolvendo o pedido
          inteiro, o reembolso inclui o frete; devolvendo parte, o frete fica
          com quem vendeu, porque a entrega dos outros itens aconteceu.
          Combine a entrega de volta com o vendedor pelo WhatsApp; o custo do
          retorno é do vendedor.
        </p>
        <!-- Devolução por item (2026-11-24): depois de receber, a pessoa
             marca o que volta e quantas unidades. Perecível e item não
             recebido aparecem desligados, com o motivo. Antes de receber, a
             desistência é do pedido inteiro. -->
        <template v-if="devolucaoTarget && devolucaoPorItem">
          <div class="devolucao-itens-topo">
            <strong>O que você quer devolver?</strong>
            <n-button text type="info" size="tiny" data-test="devolucao-marcar-todos" @click="devolucaoMarcarTodos">Marcar todos</n-button>
          </div>
          <ul class="devolucao-itens" data-test="devolucao-itens">
            <li v-for="it in devolucaoTarget.itens" :key="it.id" class="devolucao-item" :class="{ 'devolucao-item-off': !(it.pode_devolver ?? 0) }">
              <n-checkbox
                :checked="(devolucaoSel[it.id] ?? 0) > 0"
                :disabled="!(it.pode_devolver ?? 0)"
                :data-test="`devolucao-item-${it.id}`"
                @update:checked="(v: boolean) => { devolucaoSel[it.id] = v ? (it.pode_devolver ?? 0) : 0 }"
              >
                {{ it.titulo || 'Item' }}
                <span class="devolucao-item-preco">· {{ formatBRL(it.preco_unitario) }}</span>
              </n-checkbox>
              <span v-if="!(it.pode_devolver ?? 0)" class="devolucao-item-motivo">
                {{ it.perecivel ? 'perecível, sem os 7 dias de arrependimento'
                  : it.nao_entregue ? 'marcado como não recebido'
                  : (it.devolucao_pendente ?? 0) > 0 ? 'devolução já pedida'
                  : 'já devolvido' }}
              </span>
              <div v-else-if="(it.pode_devolver ?? 0) > 1 && (devolucaoSel[it.id] ?? 0) > 0" class="devolucao-item-qtd">
                <span>Quantas unidades (de {{ it.pode_devolver }}):</span>
                <n-input-number
                  :value="devolucaoSel[it.id]"
                  :min="1"
                  :max="it.pode_devolver"
                  :precision="0"
                  size="small"
                  button-placement="both"
                  style="width: 120px;"
                  :data-test="`devolucao-qtd-${it.id}`"
                  @update:value="(v: number | null) => { devolucaoSel[it.id] = Math.min(it.pode_devolver ?? 1, Math.max(1, Math.round(v ?? 1))) }"
                />
              </div>
            </li>
          </ul>
          <p class="modal-sub devolucao-valor" data-test="devolucao-valor">
            <template v-if="devolucaoQtdEscolhida === 0">Marque ao menos um item.</template>
            <template v-else>
              Valor a receber de volta: <strong>{{ formatBRL(devolucaoValorEscolhido) }}</strong>
              <template v-if="devolucaoPedidoInteiro"> (pedido inteiro, frete incluído)</template>
              <template v-else-if="(devolucaoTarget.frete?.valor ?? 0) > 0"> (o frete de {{ formatBRL(devolucaoTarget.frete?.valor ?? 0) }} fica com quem vendeu)</template>
            </template>
          </p>
        </template>
        <p v-else-if="devolucaoTarget" class="modal-sub" style="margin-bottom: 8px;" data-test="devolucao-pedido-inteiro">
          Como o pedido ainda não foi entregue, a desistência é do <strong>pedido inteiro</strong>.
        </p>
        <p v-if="devolucaoTarget && (devolucaoTarget as any).devolucao?.ate" class="modal-sub" style="margin-bottom: 8px;">
          Prazo: até <strong>{{ formatData(String((devolucaoTarget as any).devolucao.ate)) }}</strong>
        </p>
        <p v-if="devolucaoAutoAceiteDias" class="modal-sub" style="margin-bottom: 8px;">
          Se o vendedor não responder em <strong>{{ devolucaoAutoAceiteDias }} dia(s)</strong>,
          a devolução é aceita automaticamente e o reembolso sai sozinho.
        </p>
        <n-input
          v-model:value="devolucaoMotivo"
          type="textarea"
          :rows="3"
          :maxlength="2000"
          placeholder="Motivo (opcional — a lei não exige justificativa)"
        />
        <n-space justify="end" style="margin-top: 12px;">
          <n-button @click="showDevolucaoModal = false">Voltar</n-button>
          <n-button type="warning" :loading="devolucaoBusy !== null" :disabled="devolucaoPorItem && devolucaoQtdEscolhida === 0" data-test="devolucao-confirmar" @click="confirmarDevolucao">
            Solicitar devolução
          </n-button>
        </n-space>
      </n-modal>

      <!--
        "Ative as notificações" (2026-11-23) — abre quando a pessoa termina a
        compra (comprovante enviado) e cai em Minhas compras, no card do
        pedido. Só aparece com a permissão do navegador ainda não decidida:
        quem já ativou não precisa, e quem bloqueou (ou usa um navegador sem
        push) não teria o que fazer aqui. O pedido de permissão sai do toque
        no botão, nunca sozinho. Back do celular fecha pelo useBackButtonClose.
      -->
      <n-modal :mask-closable="false" v-model:show="showAtivarNotificacoes" preset="card" title="Ative as notificações" header-style="text-align: center;" style="width: 92vw; max-width: 460px;" data-test="modal-ativar-notificacoes">
        <p class="modal-sub" style="margin: 35px 0; text-align: center;" data-test="ativar-notificacoes-texto">
          Fique sabendo quando sua compra foi reconhecida, separada, conferida e entregue
        </p>
        <n-space justify="space-around">
          <n-button type="error" ghost :disabled="ativandoPush" data-test="ativar-notificacoes-agora-nao" @click="recusarNotificacoesDoModal">Agora não</n-button>
          <n-button type="info" ghost :loading="ativandoPush" data-test="ativar-notificacoes-ativar" @click="ativarNotificacoesDoModal">Ativar notificações</n-button>
        </n-space>
      </n-modal>

      <!-- ══════════════ DEVOLUÇÃO — denunciar comprador abusivo ══════════════ -->
      <!--
        "Recebi o reembolso" — confirmação antes de fechar o ciclo: depois de
        confirmar não há volta (o vendedor é avisado e a contestação deixa de
        existir). Back do celular fecha pelo useBackButtonClose.
      -->
      <n-modal :mask-closable="false" v-model:show="showConfirmarReembolso" preset="card" title="Recebi o reembolso" header-style="text-align: center;" style="width: 92vw; max-width: 460px;">
        <p class="modal-sub" style="margin: 35px 0;">
          Confirme só depois de ver o valor
          <strong v-if="confirmarReembolsoCompra?.total != null"> de {{ formatBRL(confirmarReembolsoCompra.total) }}</strong>
          no extrato do seu banco. Ao confirmar, o vendedor é avisado e o
          reembolso deste pedido é dado como concluído — não dá para contestar depois.
        </p>
        <n-space justify="space-around">
          <n-button type="error" ghost :disabled="reembolsoConfirmando !== null" @click="showConfirmarReembolso = false">Voltar</n-button>
          <n-button type="info" ghost :loading="reembolsoConfirmando !== null" @click="confirmarReembolsoDoModal">Confirmar recebimento</n-button>
        </n-space>
      </n-modal>

      <!--
        "Não recebi o reembolso" — porta do comprador, espelho do "não
        entregue". Não muda o status nem arbitra: registra, avisa a parte
        vendedora e segura o encerramento automático até o vendedor reenviar
        o comprovante ou o comprador confirmar. Ver docs/REEMBOLSO_CONTESTACAO.md.
      -->
      <!-- Modal ANCORADO NO TOPO (não centrado) e com o campo de texto como
           primeiro elemento: assim o campo fica na parte de cima da tela,
           acima de qualquer teclado virtual, sem depender de o navegador
           avisar que o teclado abriu (o navegador interno do Instagram não
           avisa). Os textos explicativos vêm depois do campo. -->
      <n-modal :mask-closable="false"
        v-model:show="showContestarReembolso"
        preset="card"
        title="Não recebi o reembolso"
        header-style="text-align: center;"
        style="width: 92vw; max-width: 460px; align-self: flex-start; margin: 12px auto auto;"
      >
        <n-input
          v-model:value="contestarReembolsoNota"
          type="textarea"
          :rows="3"
          :maxlength="500"
          placeholder="Conte o que você viu no extrato (opcional)"
          @focus="rolarCampoParaVista"
        />
        <p class="modal-sub" style="margin: 12px 0 8px;">
          Antes de contestar, confira o extrato do seu banco — o Pix pode levar
          alguns minutos e o nome do remetente pode ser diferente do esperado.
          <template v-if="contestarReembolsoCompra?.reembolso?.e2e_id">
            Procure pelo identificador <code>{{ contestarReembolsoCompra.reembolso.e2e_id }}</code>.
          </template>
        </p>
        <p class="modal-sub" style="margin-bottom: 8px;">
          O vendedor será avisado para conferir a transferência e reenviar o
          comprovante. A plataforma não movimenta o dinheiro: se o impasse
          continuar, o caminho é o seu banco (devolução de Pix) e o
          consumidor.gov.br.
        </p>
        <n-space justify="end" style="margin-top: 12px;">
          <n-button type="error" ghost :disabled="contestarReembolsoBusy" @click="showContestarReembolso = false">Voltar</n-button>
          <n-button type="error" :loading="contestarReembolsoBusy" @click="confirmarContestarReembolso">Contestar reembolso</n-button>
        </n-space>
      </n-modal>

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

      <!-- ══════════════ SOLICITAR AUTORIZAÇÃO MODAL ══════════════ -->
      <n-modal :mask-closable="false"
        v-model:show="showAutorizacaoModal"
        preset="card"
        title="Solicitar autorização para vender sementes crioulas"
        style="width: 92vw; max-width: 520px;"
      >
        <p class="modal-sub" style="margin-bottom: 12px;">
          A comercialização de sementes crioulas no Brasil é amparada pela
          <strong>Lei nº 11.326/2006</strong> e pelo <strong>Decreto nº 10.586/2020</strong>.
          Anexe documentos que comprovem sua categoria de produtor familiar.
          Sua solicitação será revisada pela moderação.
        </p>

        <div class="campo">
          <label class="campo-label">Categoria *</label>
          <n-radio-group v-model:value="autForm.categoria">
            <n-space vertical>
              <n-radio value="assentado">
                <strong>Assentado</strong> — beneficiário de assentamento da reforma agrária (INCRA)
              </n-radio>
              <n-radio value="indigena">
                <strong>Indígena</strong> — em território tradicional reconhecido
              </n-radio>
              <n-radio value="quilombola">
                <strong>Quilombola</strong> — membro de comunidade quilombola reconhecida
              </n-radio>
              <n-radio value="outro">
                <strong>Outro</strong> — agricultor familiar com DAP/CAF
              </n-radio>
            </n-space>
          </n-radio-group>
        </div>

        <div class="campo">
          <label class="campo-label">Documentos comprobatórios *</label>
          <p style="font-size: 0.78rem; color: rgba(255,255,255,0.55); margin: 0 0 6px;">
            Exemplos: CPF + comprovante INCRA, declaração da FUNAI, certidão
            quilombola da Fundação Cultural Palmares, DAP/CAF, foto da lavoura.
          </p>
          <div class="fotos-upload">
            <div
              v-for="(d, i) in autDocs"
              :key="i"
              class="foto-thumb"
              :style="{ backgroundImage: `url(${d.preview})` }"
            >
              <button class="foto-remove" type="button" @click="removerDocumento(i)">×</button>
            </div>
            <label class="foto-add">
              <input type="file" accept="image/*" hidden :disabled="uploadingDoc" @change="onPickDocumento" />
              <span v-if="uploadingDoc">…</span>
              <span v-else>+ doc</span>
            </label>
          </div>
        </div>

        <div class="campo">
          <label class="campo-label">Observação (opcional)</label>
          <n-input
            v-model:value="autForm.observacao"
            type="textarea"
            :rows="3"
            :maxlength="2000"
            show-count
            placeholder="Conte um pouco sobre o que pretende vender, origem das sementes, etc."
          />
        </div>

        <n-space justify="end" style="margin-top: 16px;">
          <n-button @click="showAutorizacaoModal = false">Cancelar</n-button>
          <n-button
            type="primary"
            :loading="enviandoAutorizacao"
            :disabled="!autForm.categoria || autDocs.length === 0"
            @click="enviarSolicitacao"
          >
            Enviar solicitação
          </n-button>
        </n-space>
      </n-modal>

      <!-- ══════════════ CARRINHO MODAL ══════════════ -->
      <!-- NÃO trocar `trap-focus` (nem outra prop) deste modal em função da
           porta do endereço: mudar a prop no instante em que os dois fecham
           remonta a Transition interna do naive, o afterLeave nunca dispara,
           e sobra um invólucro vazio de tela inteira (com o html travado em
           overflow:hidden) engolindo todos os toques — o app "congelava"
           depois do Voltar (reproduzido no Chromium em 2026-10-10). A trava
           de foco da porta vence a deste modal só pela ORDEM: ela vem depois
           no template e ativa por último. -->
      <n-modal :mask-closable="false" v-model:show="showCartModal" preset="card" style="width: 92vw; max-width: 460px;">
        <!--
          Custom header — same shopping-cart SVG used in TopMenu's Mercado tab
          and the CartIcon component. Replaces the previous 🛒 emoji so the
          icon reads identically throughout the app.
        -->
        <template #header>
          <span class="cart-header">
            <n-icon :size="22" style="vertical-align: middle;">
              <svg viewBox="0 0 24 24"><path fill="currentColor" d="M17,18A2,2 0 0,1 19,20A2,2 0 0,1 17,22A2,2 0 0,1 15,20A2,2 0 0,1 17,18M1,2H4.27L5.21,4H20A1,1 0 0,1 21,5C21,5.17 20.95,5.34 20.88,5.5L17.3,11.97C16.96,12.58 16.3,13 15.55,13H8.1L7.2,14.63L7.17,14.75A0.25,0.25 0 0,0 7.42,15H19V17H7C5.9,17 5,16.1 5,15C5,14.65 5.09,14.32 5.24,14.04L6.6,11.59L3,4H1V2M7,18A2,2 0 0,1 9,20A2,2 0 0,1 7,22A2,2 0 0,1 5,20A2,2 0 0,1 7,18Z"/></svg>
            </n-icon>
            <span class="cart-header-text">Carrinho</span>
          </span>
        </template>

        <n-empty v-if="cartStore.items.length === 0" description="Carrinho vazio" />
        <template v-else>
          <!--
            Address selector lifted above the seller groups: it's a single
            shared choice that applies to every per-seller "Pagar com PIX"
            click below.
          -->
          <!-- Em nome de quem: a LENTE decide. Sob a lente do grupo a compra
               é do grupo (CNPJ, endereço do grupo, nota obrigatória) — sem
               seletor. Sem lente, da pessoa. -->
          <!-- Lente SEM compras/gerenciar: porta trancada que se explica, no
               lugar do botão de fechar pedido. Carrinho intacto. -->
          <!-- Compra em nome do grupo desligada (2026-11-28): sob a lente o
               pedido não fecha; o carrinho fica intacto e a pessoa sai do
               grupo para comprar no próprio nome. -->
          <n-alert v-if="compraPeloGrupoDesligada" type="info" :show-icon="false" data-test="carrinho-grupo-desligado">
            <strong>Só a pessoa física pode comprar.</strong>
            <div style="font-size: 13px; margin: 4px 0 8px;">
              Atuando como grupo não dá para comprar nem pôr no carrinho. O que
              já estava no seu carrinho continua aqui: saia de {{ grupoContexto?.nome ?? 'este grupo' }} para fechar o pedido no seu nome.
            </div>
            <n-button size="small" type="info" ghost data-test="carrinho-grupo-sair" @click="sairDoGrupoParaComprar">Sair do grupo e comprar como pessoa</n-button>
          </n-alert>
          <template v-else-if="lenteSemGerenciarCompras">
            <n-tag type="error" size="small" round>Você não tem acesso a compras em {{ grupoContexto?.nome ?? 'este grupo' }}</n-tag>
            <GrupoAcessoPainel funcionalidade="compras" titulo="Comprar pelo grupo" />
          </template>

          <template v-else>
          <!-- Sob a lente: CNPJ + endereço do grupo + sem itens informais,
               inline. `grupoCompradorLente` só existe com compras/gerenciar. -->
          <CompraPeloGrupoBloco
            v-if="grupoCompradorLente"
            :grupo="grupoCompradorLente"
            :itens-informais="itensInformaisCarrinho"
            :erro="erroCompraGrupo"
            :removendo="removendoInformais"
            @update:endereco-id="(v: string | null) => (enderecoGrupoSel = v)"
            @update:pronto="(v: boolean) => (compraGrupoPronta = v)"
            @remover-informais="removerItensInformais"
          />
          <n-spin v-else-if="grupoContexto && !gruposCompraProntos" size="small" />
          <div v-else-if="!grupoContexto && enderecos.length" class="campo endereco-escolha" style="margin-top: 0;">
            <h3 class="endereco-titulo">Endereço de entrega</h3>
            <!-- Um radio por endereço, cada um por extenso (com CEP): a pessoa
                 vê todas as opções de uma vez e marca a que vale, sem dropdown
                 nem repetição do endereço escolhido embaixo. -->
            <n-radio-group v-model:value="enderecoSel" class="endereco-radios radios-azuis" data-test="endereco-radios">
              <n-space vertical size="small">
                <n-radio v-for="e in enderecos" :key="e.id" :value="e.id">
                  <span class="endereco-completo">{{ enderecoCompleto(e) }}</span>
                </n-radio>
              </n-space>
            </n-radio-group>
          </div>
          <!-- Endereço é obrigatório mesmo na retirada: retirada no local só
               vale onde o vendedor faz entrega local, e é o endereço que diz
               se o comprador está nessa área. -->
          <n-alert v-else-if="!grupoContexto" type="warning" :show-icon="false" style="margin-top: 0;">
            Cadastre um endereço no seu perfil para finalizar — é por ele que
            conferimos se cada vendedor entrega ou aceita retirada na sua região.
          </n-alert>
          <!-- WhatsApp obrigatório (2026-10-11): sem chat interno, é por ele
               que o vendedor combina a entrega. A porta por cima pede o
               número; se a pessoa a fechou, fica este aviso. -->
          <n-alert v-if="carrinhoSemWhatsapp" type="warning" :show-icon="false" style="margin-top: 10px;">
            Cadastre seu WhatsApp no perfil para finalizar — é por ele que o
            vendedor combina a entrega com você.
          </n-alert>
          <!-- CPF obrigatório (2026-11-22): fica no pedido para a nota e a
               declaração de quem vende. Mesmo esquema do aviso do WhatsApp. -->
          <n-alert v-if="carrinhoSemNome" type="warning" :show-icon="false" style="margin-top: 10px;" data-test="carrinho-sem-nome">
            Informe seu nome no perfil para finalizar — é ele que aparece no
            pedido para quem vende.
          </n-alert>
          <n-alert v-if="carrinhoSemCpf" type="warning" :show-icon="false" style="margin-top: 10px;" data-test="carrinho-sem-cpf">
            Informe seu CPF no perfil para finalizar — ele fica no pedido para
            quem vende emitir a nota fiscal e declarar a venda.
          </n-alert>
          <div v-if="!pixConfigurado" class="modal-sub" style="margin-top: 10px;">
            Pagamento PIX não configurado neste servidor.
          </div>

          <!--
            One block per seller — header + their items + per-seller subtotal +
            per-seller "Pagar com PIX" button. The backend `createFromCart`
            already groups by seller; here we slice the cart locally so each
            click only sends that seller's items.
          -->
          <!-- 2+ vendedores: avisa, antes dos blocos, que cada um é uma
               compra e uma entrega (título no tamanho dos cards de venda e
               de compra — .pedido-titulo). -->
          <div v-if="carrinhoPorVendedor.length > 1" class="cart-varios-vendedores" data-test="cart-varios-vendedores">
            <div class="pedido-titulo">{{ carrinhoPorVendedor.length }} Vendedores</div>
            <div class="modal-sub">
              Você comprou de {{ carrinhoPorVendedor.length }} vendedores, cada vendedor é uma compra e uma entrega diferente
            </div>
          </div>
          <div
            v-for="grupo in carrinhoPorVendedor"
            :key="grupo.vendedorKey"
            class="cart-vendedor-grupo"
          >
            <!-- Foto + nome do vendedor (ou do grupo) são um link para a
                 vitrine pública dele — "comprar mais do mesmo produtor". O
                 modal fecha antes de navegar; senão `showModal` ficaria
                 armado e o carrinho reabriria sozinho na volta ao Mercado. -->
            <div class="cart-vendedor-header">
              <template v-if="grupo.grupoVendedor">
                <!-- Bloco do GRUPO: um pagamento e uma entrega para itens de
                     todos os produtores do grupo. -->
                <button
                  type="button"
                  class="cart-vendedor-link"
                  :disabled="!grupo.grupoVendedor.username_slug"
                  title="Ver mais produtos deste grupo"
                  data-test="cart-vendedor-link"
                  @click="irParaVitrineDoCarrinho(() => goToGrupo(grupo.grupoVendedor))"
                >
                  <n-avatar
                    v-if="grupo.grupoVendedor.logo_url"
                    round
                    :size="28"
                    :src="grupo.grupoVendedor.logo_url"
                    object-fit="cover"
                  />
                  <n-avatar v-else round :size="28">{{ (grupo.grupoVendedor.nome ?? 'G').slice(0, 1).toUpperCase() }}</n-avatar>
                  <span class="cart-vendedor-nome" :style="grupo.grupoVendedor.username_slug ? estiloItemClicavel : undefined">{{ grupo.grupoVendedor.nome ?? grupo.grupoVendedor.username_slug ?? 'Grupo' }}</span>
                </button>
              </template>
              <template v-else>
                <button
                  type="button"
                  class="cart-vendedor-link"
                  :disabled="!grupo.vendedor?.username_slug"
                  title="Ver mais produtos deste produtor"
                  data-test="cart-vendedor-link"
                  @click="irParaVitrineDoCarrinho(() => goToVendedor(grupo.vendedor))"
                >
                  <n-avatar
                    v-if="grupo.vendedor?.avatar_url"
                    round
                    :size="28"
                    :src="grupo.vendedor.avatar_url"
                    object-fit="cover"
                  />
                  <n-avatar
                    v-else
                    round
                    :size="28"
                  >{{ initialsFromUser(grupo.vendedor) }}</n-avatar>
                  <span class="cart-vendedor-nome" :style="grupo.vendedor?.username_slug ? estiloItemClicavel : undefined">{{ nomeUser(grupo.vendedor) }}</span>
                </button>
              </template>
            </div>

            <div
              v-for="item in grupo.items"
              :key="item.variante.id"
              class="pedido-row"
              style="margin-bottom: 8px;"
            >
              <div class="pedido-topo">
                <!-- Título e descrição do item são links para a página do
                     anúncio (/produto/:id). O modal fecha antes de navegar,
                     como no link do vendedor — senão reabriria sozinho na
                     volta ao Mercado. -->
                <button
                  type="button"
                  class="cart-item-link"
                  title="Ver anúncio"
                  data-test="cart-item-link"
                  @click="irParaVitrineDoCarrinho(() => verProduto(item.produto.id))"
                >
                  <span class="pedido-titulo" :style="estiloItemClicavel">{{ item.produto.titulo
                    }}<template v-if="item.variante.rotulo"> — {{ item.variante.rotulo }}</template></span>
                </button>
                <!-- Trash-can icon — confirm dialog before actually removing. -->
                <n-button
                  size="tiny"
                  circle
                  type="error"
                  title="Remover item"
                  @click="askRemoveById(item.variante.id)"
                >
                  <template #icon>
                    <n-icon>
                      <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                    </n-icon>
                  </template>
                </n-button>
              </div>
              <button
                type="button"
                class="cart-item-link"
                title="Ver anúncio"
                @click="irParaVitrineDoCarrinho(() => verProduto(item.produto.id))"
              >
                <!-- Produtor do item dentro do bloco do grupo — vários produtores
                     podem dividir o mesmo pagamento. -->
                <span v-if="grupo.grupoVendedor && item.produto.vendedor" class="pedido-sub">
                  de {{ nomeUser(item.produto.vendedor as any) }}
                </span>
                <span class="pedido-sub">
                  {{ formatBRL(item.variante.preco) }} / {{ item.variante.unidade
                  }}<template v-if="item.variante.quantidade_por_unidade && item.variante.quantidade_por_unidade !== 1">
                    ({{ item.variante.quantidade_por_unidade }} {{ item.variante.unidade }})</template>
                </span>
              </button>
              <div class="cart-stepper">
                <StepperCarrinho
                  :value="item.quantidade"
                  :max="Math.max(0, item.variante.disponivel)"
                  @update:value="(v: number | null) => mudarQuantidadeNoCarrinho(item, v)"
                />
              </div>
            </div>

            <!-- Per-seller subtotal + checkout button — mesmo esquema do
                 "Entrar para comprar": fundo preto, letras e borda azuis,
                 largura do texto, centralizado. -->
            <n-button
              type="info"
              ghost
              size="small"
              class="cta-pix"
              :loading="finalizandoVendedorKey === grupo.vendedorKey"
              :disabled="!pixConfigurado || !enderecoAtivoId || carrinhoSemWhatsapp || carrinhoSemCpf || carrinhoSemNome || (!!grupoContexto && !compraGrupoPronta) || (finalizandoVendedorKey !== null && finalizandoVendedorKey !== grupo.vendedorKey)"
              @click="finalizarVendedor(grupo)"
            >
              Pagar com PIX · {{ formatBRL(grupo.total) }} + entrega
            </n-button>
          </div>
          <!-- Sem "Total geral" nem aviso do CDC aqui (2026-10-11): cada
               vendedor tem o seu Pix, e o aviso de arrependimento/perecíveis
               fica na confirmação de frete, logo antes de gerar o Pix. -->
          </template>
        </template>
      </n-modal>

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

      <EnderecoObrigatorioModal :show="showEnderecoGate" :precisa-endereco="carrinhoSemEndereco" :precisa-whatsapp="carrinhoSemWhatsapp" :precisa-cpf="carrinhoSemCpf" :precisa-nome="carrinhoPedeNome" :nome-atual="nomePerfil" @cpf-adicionado="onCpfAdicionado" @nome-adicionado="onNomeAdicionado" @update:show="(v: boolean) => { if (!v) fecharPortaDoEndereco() }" @adicionado="onEnderecoAdicionado" @whatsapp-adicionado="onWhatsappAdicionado" />

      <!--
        Confirmation dialog for removing a cart line. `indexToRemove` tracks
        which row triggered it; the dialog is shown whenever it is non-null,
        and either path (cancel / X / mask / confirm) clears it.
      -->
      <n-modal :mask-closable="false"
        :show="idToRemove !== null"
        preset="dialog"
        type="warning"
        title="Remover do carrinho?"
        :content="confirmRemoveText"
        positive-text="Remover"
        negative-text="Cancelar"
        :positive-button-props="{ type: 'error' }"
        @positive-click="doRemoveConfirmed"
        @negative-click="cancelRemove"
        @close="cancelRemove"
        @mask-click="cancelRemove"
      />

      <!--
        Confirmar cancelamento de um pedido (Minhas Compras → "Cancelar").
        Card em vez do preset `dialog` porque os botões ficam numa linha
        space-around (mesma forma do confirm de reprovar anúncio); o Back do
        celular fecha pelo bridge `compraCancelOpen`.
      -->
      <n-modal :mask-closable="false"
        v-model:show="compraCancelOpen"
        preset="card"
        title="Cancelar pedido?"
        header-style="text-align: center;"
        style="width: min(92vw, 420px);"
        size="small"
        :bordered="false"
      >
        <!-- Respiro de 35px em volta do texto explicativo (acima e abaixo) e
             acima dos botões — ver .confirm-form-cancelar. -->
        <div class="confirm-form confirm-form-cancelar">
          <span class="confirm-hint">
            O pedido de <strong>{{ compraToCancel ? nomeVendedorCompra(compraToCancel) : '' }}</strong>
            no valor de <strong>{{ formatBRL(compraToCancel?.total ?? null) }}</strong>
            será cancelado e os itens voltam para o estoque do vendedor.
            Esta ação não pode ser desfeita.
          </span>
          <!-- Motivo (D37): o vendedor recebe o porquê, não um "cancelado" seco.
               20px entre as duas opções. -->
          <n-radio-group v-model:value="cancelMotivo">
            <n-space vertical :size="20">
              <n-radio value="desistencia">Desisti da compra</n-radio>
              <n-radio value="outro">Outro motivo</n-radio>
            </n-space>
          </n-radio-group>
          <n-input
            v-if="cancelMotivo === 'outro'"
            v-model:value="cancelNota"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 4 }"
            maxlength="500"
            placeholder="Conte ao vendedor o motivo"
          />
          <div class="confirm-acoes">
            <n-button size="small" secondary :disabled="cancelandoCompra" @click="compraToCancel = null">
              Voltar
            </n-button>
            <n-button size="small" type="error" :loading="cancelandoCompra" :disabled="cancelMotivo === 'outro' && !cancelNota.trim()" @click="confirmarCancelamento">
              Cancelar pedido
            </n-button>
          </div>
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
        title="Cancelar pedido?"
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
        Confirmar o hand-off de uma entrega (aba Entregas → "Registrar entrega").
        Marcar entregue dispara o relógio do repasse e notifica o comprador,
        então passa pela mesma confirmação dos outros atos do view.
      -->
      <n-modal :mask-closable="false"
        v-model:show="entregaCheckoutOpen"
        preset="card"
        :title="entregaToCheckout?.frete_metodo === 'correios' ? 'Confirmar postagem?' : 'Confirmar entrega?'"
        style="width: min(92vw, 420px);"
        size="small"
        :bordered="false"
      >
        <div class="confirm-form">
          <span class="confirm-hint">
            O pedido de <strong>{{ nomeUser(entregaToCheckout?.comprador ?? null) }}</strong>
            ({{ metodoLabel(entregaToCheckout?.frete_metodo ?? null) }})
            será marcado como <strong data-test="checkout-estado">{{ entregaToCheckout?.frete_metodo === 'correios' ? 'postado' : 'entregue' }}</strong>
            e o comprador será avisado<template v-if="entregaToCheckout?.frete_metodo === 'correios'"> de que o pacote foi postado</template>.
          </span>
          <!-- Correios: a baixa é a POSTAGEM — quem postou cola aqui o código
               de rastreio do comprovante. Obrigatório (como o valor e o
               recibo): é a resposta do comprador para "cadê meu pedido?". -->
          <span v-if="entregaToCheckout?.frete_metodo === 'correios' && entregaToCheckout?.etiqueta" class="confirm-hint" data-test="checkout-com-etiqueta">
            Este pedido tem etiqueta do Melhor Envio: o rastreio e o valor pago
            vêm dela, sem recibo para anexar. Confirme quando o pacote tiver
            saído (coletado ou postado).
          </span>
          <template v-if="precisaDadosDoBalcao(entregaToCheckout)">
            <n-input
              v-model:value="rastreioCheckout"
              size="small"
              placeholder="Código de rastreio (ex.: AA123456789BR) — obrigatório"
              :maxlength="30"
              :disabled="checkoutPendente !== null"
            />
            <!-- O que foi pago no balcão ao postar — card de Frete do Gastos. -->
            <InputDecimalMascara
              v-model:value="custoCorreiosCheckout"
              size="small"
              :min="0"
              placeholder="Quanto você pagou nos Correios?"
              :disabled="checkoutPendente !== null"
            >
              <template #prefix>R$</template>
            </InputDecimalMascara>
            <!-- O recibo do balcão junto com o valor: sobe na hora da escolha
                 e já fica no pedido (bucket privado); aparece no Histórico
                 de entregas. OBRIGATÓRIO no Correios — o servidor recusa a
                 baixa sem ele; "Confirmar" só abre com valor + recibo. -->
            <FreteComprovanteBotao
              v-if="entregaToCheckout"
              :compra-id="entregaToCheckout.id"
              :disabled="checkoutPendente !== null"
              :ja-anexado="!!entregaToCheckout.comprovante_postagem"
              rotulo="Anexar comprovante dos Correios (obrigatório)"
              @anexado="() => { if (entregaToCheckout) entregaToCheckout.comprovante_postagem = true }"
              @update:uploading="(v: boolean) => freteComprovanteUploading = v"
            />
            <!-- Venda de GRUPO: quem pagou a postagem. "Do meu bolso" vira
                 pendência de reembolso em Repasses do grupo (o valor acima,
                 para quem deu a baixa); "dinheiro do grupo" não gera nada. -->
            <div v-if="grupoContexto" class="postagem-pago-por">
              <span class="confirm-hint">Quem pagou a postagem?</span>
              <n-radio-group v-model:value="custoPagoPorCheckout" size="small" :disabled="checkoutPendente !== null">
                <n-radio value="membro">Do meu bolso</n-radio>
                <n-radio value="grupo">Dinheiro do grupo</n-radio>
              </n-radio-group>
            </div>
            <span v-if="!rastreioCheckoutOk || custoCorreiosCheckout == null || !entregaToCheckout?.comprovante_postagem || (grupoContexto && !custoPagoPorCheckout)" class="confirm-hint">
              A postagem só é registrada com o código de rastreio, o valor pago{{ grupoContexto ? ', quem pagou' : '' }} e o comprovante dos Correios.
            </span>
          </template>
          <!-- Nota fiscal NÃO entra aqui (2026-10-12): a baixa da entrega é só
               a entrega. A nota continua em Vendas feitas (bloco 🧾 da venda)
               e o aviso de pendência fica no topo de Entregas pendentes. -->
          <div class="confirm-acoes">
            <n-button size="small" secondary :disabled="checkoutPendente !== null || freteComprovanteUploading" @click="entregaToCheckout = null">
              Voltar
            </n-button>
            <n-button
              size="small"
              type="primary"
              :loading="checkoutPendente !== null"
              :disabled="(precisaDadosDoBalcao(entregaToCheckout) && (!rastreioCheckoutOk || custoCorreiosCheckout == null || !entregaToCheckout?.comprovante_postagem || (!!grupoContexto && !custoPagoPorCheckout))) || freteComprovanteUploading"
              @click="confirmarCheckout"
            >
              {{ entregaToCheckout?.frete_metodo === 'correios' ? 'Confirmar postagem' : 'Confirmar entrega' }}
            </n-button>
          </div>
        </div>
      </n-modal>

      <!--
        Entrega NÃO realizada (2026-11-13): quem foi entregar diz por quê. O
        pedido continua aguardando entrega; quem comprou recebe o aviso com o
        motivo. As opções mudam com o tipo de entrega.
      -->
      <n-modal
        v-model:show="naoEntregueOpen"
        preset="card"
        title="Não conseguiu entregar?"
        header-style="text-align: center;"
        style="width: min(92vw, 420px);"
        size="small"
        :bordered="false"
      >
        <div class="confirm-form" data-test="nao-entregue-form">
          <span class="confirm-hint">
            O pedido de <strong>{{ nomeUser(entregaNaoFeita?.comprador ?? null) }}</strong>
            ({{ metodoLabel(entregaNaoFeita?.frete_metodo ?? null) }}) <strong>continua na fila de entregas</strong>.
            Quem comprou será avisado do motivo, para combinar uma nova entrega.
          </span>
          <n-radio-group v-model:value="naoEntregueMotivo" class="radios-azuis">
            <n-space vertical :size="14">
              <n-radio v-for="m in motivosNaoEntregue" :key="m.value" :value="m.value">{{ m.label }}</n-radio>
            </n-space>
          </n-radio-group>
          <n-input
            v-model:value="naoEntregueNota"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 4 }"
            maxlength="500"
            :placeholder="naoEntregueMotivo === 'outro' ? 'Conte o que aconteceu' : 'Quer acrescentar algum detalhe? (opcional)'"
          />
          <div class="confirm-acoes">
            <n-button size="small" secondary :disabled="naoEntregueEnviando" @click="entregaNaoFeita = null">
              Voltar
            </n-button>
            <n-button
              size="small"
              type="primary"
              :loading="naoEntregueEnviando"
              :disabled="!naoEntregueMotivo || (naoEntregueMotivo === 'outro' && !naoEntregueNota.trim())"
              data-test="nao-entregue-confirmar"
              @click="confirmarNaoEntregue"
            >
              Registrar
            </n-button>
          </div>
        </div>
      </n-modal>

      <!-- Confirm approving a pending listing (Aprovar Anúncios → "Aprovar"). -->
      <n-modal :mask-closable="false"
        :show="anuncioToAprovar !== null"
        preset="dialog"
        type="success"
        title="Aprovar anúncio?"
        :content="`Aprovar “${anuncioToAprovar?.titulo ?? 'este anúncio'}”? Ele passa a aparecer no mercado em nome do grupo.`"
        positive-text="Aprovar"
        negative-text="Cancelar"
        :positive-button-props="{ type: 'primary' }"
        @positive-click="doAprovarConfirmed"
        @negative-click="anuncioToAprovar = null"
        @close="anuncioToAprovar = null"
        @mask-click="anuncioToAprovar = null"
      />

      <!--
        Confirm rejecting a pending listing. A card rather than the `dialog`
        preset the sibling confirms use, because it carries an input: the
        optional motivo, which becomes the body of the submitter's notificação.
      -->
      <n-modal :mask-closable="false"
        v-model:show="anuncioReprovarOpen"
        preset="card"
        title="Reprovar anúncio?"
        style="width: min(92vw, 460px);"
        size="small"
        :bordered="false"
      >
        <div class="reprovar-form">
          <span class="reprovar-hint">
            “{{ anuncioToReprovar?.titulo ?? 'Este anúncio' }}” sai da fila e NÃO passa a aparecer no mercado.
            Quem enviou recebe uma notificação e pode editar o anúncio para enviá-lo de novo.
          </span>
          <n-input
            v-model:value="reprovarMotivo"
            type="textarea"
            :autosize="{ minRows: 2, maxRows: 6 }"
            maxlength="500"
            show-count
            placeholder="Motivo (opcional) — é o que a pessoa vai ler na notificação"
            :disabled="reprovandoId !== null"
          />
          <div class="reprovar-acoes">
            <n-button size="small" secondary :disabled="reprovandoId !== null" @click="anuncioToReprovar = null">Cancelar</n-button>
            <n-button size="small" type="error" :loading="reprovandoId !== null" @click="doReprovarConfirmed">Reprovar Anúncio</n-button>
          </div>
        </div>
      </n-modal>

      <!-- Confirm pausing a listing (Anúncios → "Pausar venda"). -->
      <n-modal :mask-closable="false"
        :show="anuncioToPause !== null"
        preset="dialog"
        type="warning"
        title="Pausar venda?"
        :content="`Pausar “${anuncioToPause?.titulo ?? 'este anúncio'}”? Ele deixa de aparecer para compradores até você reativar.`"
        positive-text="Pausar venda"
        negative-text="Cancelar"
        :positive-button-props="{ type: 'warning' }"
        @positive-click="doPausarConfirmed"
        @negative-click="anuncioToPause = null"
        @close="anuncioToPause = null"
        @mask-click="anuncioToPause = null"
      />

      <!-- Confirm reactivating a paused listing (tag "pausado" → play). -->
      <n-modal :mask-closable="false"
        :show="anuncioToReactivate !== null"
        preset="dialog"
        type="success"
        title="Reativar venda?"
        :content="`Reativar “${anuncioToReactivate?.titulo ?? 'este anúncio'}”? Ele volta a aparecer para compradores no mercado.`"
        positive-text="Reativar"
        negative-text="Cancelar"
        :positive-button-props="{ type: 'primary' }"
        @positive-click="doReativarConfirmed"
        @negative-click="anuncioToReactivate = null"
        @close="anuncioToReactivate = null"
        @mask-click="anuncioToReactivate = null"
      />

      <!-- Confirm removing a listing (Anúncios → trash). -->
      <n-modal :mask-closable="false"
        :show="anuncioToRemove !== null"
        preset="dialog"
        type="warning"
        title="Excluir anúncio?"
        :content="`Excluir “${anuncioToRemove?.titulo ?? 'este anúncio'}”? Ele sai do mercado e vai para “Anúncios excluídos”, de onde pode ser recuperado (${grupoContexto ? 'volta pela fila de aprovação do grupo' : 'volta pausado'}).`"
        positive-text="Excluir"
        negative-text="Cancelar"
        :positive-button-props="{ type: 'error' }"
        @positive-click="doRemoverConfirmed"
        @negative-click="anuncioToRemove = null"
        @close="anuncioToRemove = null"
        @mask-click="anuncioToRemove = null"
      />

      <!--
        Confirm removing a photo inside the Editar-produto modal. Photos detach
        from the listing immediately (outside the modal's save), so this is the
        only chance to back out.
      -->
      <n-modal :mask-closable="false"
        :show="editImagemToRemove !== null"
        preset="dialog"
        type="warning"
        title="Remover foto?"
        content="Remover esta foto do anúncio? Esta ação não pode ser desfeita."
        positive-text="Remover"
        negative-text="Cancelar"
        :positive-button-props="{ type: 'error' }"
        @positive-click="doRemoverEditImagemConfirmed"
        @negative-click="editImagemToRemove = null"
        @close="editImagemToRemove = null"
        @mask-click="editImagemToRemove = null"
      />

      <!--
        Phase 8 — "Não recebi" confirmation. Same dialog preset as the cart-
        remove confirm above (visual consistency), but the body spells out
        the consequence: the seller gets notified and a dispute tag appears
        on their venda. Loading guard on `enviandoNaoRecebi` prevents a
        double-tap from double-posting.
      -->
      <n-modal :mask-closable="false"
        :show="compraNaoRecebi !== null"
        preset="dialog"
        type="warning"
        title="Reportar não recebimento?"
        positive-text="Sim, não recebi"
        negative-text="Cancelar"
        :positive-button-props="{ type: 'error', loading: enviandoNaoRecebi, disabled: enviandoNaoRecebi }"
        @positive-click="confirmarNaoRecebi"
        @negative-click="cancelarNaoRecebi"
        @close="cancelarNaoRecebi"
        @mask-click="cancelarNaoRecebi"
      >
        <p>
          O vendedor receberá uma notificação e o pedido aparecerá como
          <strong>"Comprador não recebeu"</strong> em
          <em>Minhas vendas</em>.
          Use isso só se realmente o produto não chegou.
        </p>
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
        :title="workflowPrompt?.kind === 'undo' ? 'Desfazer etapa?' : 'Confirmar etapa?'"
        :positive-text="workflowPrompt?.kind === 'undo' ? 'Sim, desfazer' : 'Sim, confirmar'"
        negative-text="Cancelar"
        :positive-button-props="{
          type: workflowPrompt?.kind === 'undo' ? 'warning' : 'primary',
          disabled: (workflowPrecisaCustoCorreios && (!rastreioWorkflowOk || custoCorreiosWorkflow == null || !workflowPrompt?.compra.frete?.comprovante_postagem || (!!workflowPrompt?.compra.grupo_vendedor && !custoPagoPorWorkflow))) || conferirFotoUploading || freteComprovanteUploading,
        }"
        @positive-click="confirmarWorkflow"
        @negative-click="cancelarWorkflow"
        @close="cancelarWorkflow"
        @mask-click="cancelarWorkflow"
      >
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
        title="Recebeu o produto de volta?"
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
        :title="reembolsoAceite ? 'Aceitar devolução e reembolsar?' : 'Reembolsar este pedido?'"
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
            <n-button size="small" tertiary :disabled="reembolsoBusy" @click="showReembolso = false">Cancelar</n-button>
            <n-button
              size="small"
              type="error"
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
        title="Confirmar pagamento recebido?"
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
        title="Comprovante não confere"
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

      <!-- ══════════════ CHECKOUT (multi-PIX) MODAL ══════════════ -->
      <!-- Largura total e sem padding do card: a divisão do pagamento tem
           rótulos longos e valores de até R$ 999,99 que não podem quebrar
           de linha no celular (ver .checkout-pix-modal). -->
      <n-modal :mask-closable="false"
        v-model:show="showCheckoutModal"
        preset="card"
        title="Pagamento PIX"
        class="checkout-pix-modal"
        style="width: 100vw; max-width: 440px;"
        :header-style="{ padding: '10px 12px' }"
        :content-style="{ padding: '0 4px 8px' }"
      >
        <p v-if="checkoutCompras.length > 1" class="modal-sub" style="padding: 0 6px;">{{ checkoutCompras.length }} pagamentos — um por vendedor/grupo.</p>
        <!-- D55: reserva aberta ainda é carrinho — a pessoa precisa saber onde
             reencontrar este Pix se fechar o modal sem anexar o comprovante. -->
        <p v-if="checkoutCompras.some((x) => ehReservaAberta(x) && !x.pix?.confirmacao_automatica)" class="modal-sub" style="padding: 0 6px;">
          Os itens continuam no carrinho até você anexar o comprovante. Para ver este Pix de novo, abra o carrinho e toque em Pagar com PIX.
        </p>
        <p v-if="checkoutCompras.some((x) => ehReservaAberta(x) && x.pix?.confirmacao_automatica)" class="modal-sub" style="padding: 0 6px;">
          Os itens continuam no carrinho até o pagamento ser confirmado. Para ver este Pix de novo, abra o carrinho e toque em Pagar com PIX.
        </p>
        <!-- Cada pagamento no MESMO cartão de Minhas Compras (2026-10-11):
             cabeçalho (vendedor + status), resumo, lista com a entrega e
             os itens, total, endereço de entrega e divisão — e só então o
             Pix (QR, copia e cola, comprovante). Assim o que a pessoa vê ao
             pagar é o que vai reencontrar na aba de compras. -->
        <div v-for="c in checkoutCompras" :key="c.id" class="batch-card aberto checkout-pix-card">
          <div class="batch-header checkout-pix-header">
            <div class="pedido-topo">
              <span class="pedido-titulo">{{ nomeVendedorCompra(c) }}</span>
              <n-tag size="small" :type="compraStatusTypeComprador(c)" round>{{ compraStatusLabel(c) }}</n-tag>
            </div>
            <div class="pedido-sub">
              {{ formatBRL(c.total) }} · {{ formatData(c.criado_em) }} ·
              {{ c.itens?.length ?? 0 }} {{ (c.itens?.length ?? 0) === 1 ? 'item' : 'itens' }}
              <span v-if="c.comprador_grupo?.por"> · por {{ c.comprador_grupo.por }}</span>
            </div>
            <div v-if="c.vendedor_documento_exibicao" class="pedido-sub" data-test="pedido-vendedor-doc">
              Vendido por {{ nomeVendedorCompra(c) }} · {{ c.vendedor_documento_exibicao }}
            </div>
          </div>
          <div class="batch-body">
            <!-- Dois blocos com o mesmo desenho (2026-11-21): título centrado
                 como os do Histórico de entregas, lista nome / detalhe / valor
                 e a linha de total. Primeiro o que se paga, depois para onde
                 o dinheiro vai. -->
            <div class="pedido-sub pedido-sub-titulo checkout-bloco-titulo">Produtos e frete</div>
            <ul class="batch-itens">
              <li v-if="c.frete" class="batch-item">
                <span class="batch-item-nome">Entrega</span>
                <span class="batch-item-qtd">{{ entregaTipo(c) }}</span>
                <span class="batch-item-sub">{{ formatBRL(c.frete.valor ?? 0) }}</span>
              </li>
              <li v-for="it in c.itens" :key="it.id" class="batch-item">
                <span class="batch-item-nome">{{ it.titulo || 'Item' }}</span>
                <span v-if="c.grupo_vendedor && it.vendedor" class="batch-item-produtor">
                  de {{ nomeUser(it.vendedor) }}
                </span>
                <span class="batch-item-qtd">{{ it.quantidade }} × {{ formatBRL(it.preco_unitario) }}</span>
                <span class="batch-item-sub">{{ formatBRL((it.preco_unitario ?? 0) * it.quantidade) }}</span>
              </li>
            </ul>
            <div class="batch-total-linha">
              <span>Total a pagar</span>
              <strong>{{ formatBRL(c.total) }}</strong>
            </div>
            <!-- 2026-11-29: o endereço vem depois de "Produtos e frete" (antes
                 abria o card). -->
            <template v-if="c.endereco">
              <div class="pedido-sub pedido-sub-titulo checkout-bloco-titulo">Endereço de entrega</div>
              <div class="pedido-sub checkout-bloco-texto">{{ c.endereco.resumo }}</div>
            </template>
            <!-- Transparência: para onde vai cada parte do pagamento. -->
            <template v-if="divisaoLinhas(c).length">
              <div class="pedido-sub pedido-sub-titulo checkout-bloco-titulo" data-test="checkout-divisao-titulo">Para onde vai o seu dinheiro</div>
              <ul class="batch-itens" data-test="checkout-divisao">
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
          <template v-if="c.pix">
          <!-- D123: cobrança no banco do grupo — o pagamento é conferido
               sozinho. O comprovante continua aceito como reserva. -->
          <p v-if="c.pix.confirmacao_automatica && c.pix.status !== 'paid'" class="modal-sub pix-auto-aviso" data-test="pix-auto-aviso">
            Este Pix é conferido direto no banco de quem vende. Pague pelo QR ou pelo código abaixo (não digite a chave à mão): o pedido é confirmado sozinho em até um minuto, sem precisar enviar comprovante.
          </p>
          <img v-if="c.pix?.qr_code_base64" :src="c.pix.qr_code_base64" class="pix-qr" alt="QR Code PIX" />
          <div class="pix-copiar">
            <n-button size="small" tertiary @click="copiar(c.pix?.copia_cola ?? null)">Copiar código</n-button>
          </div>
          <n-input :value="c.pix?.copia_cola ?? ''" type="textarea" readonly :autosize="{ minRows: 2, maxRows: 3 }" />
          <div v-if="c.pix.confirmacao_automatica && c.pix.status !== 'paid'" class="pix-copiar" style="margin: 10px 0 8px;">
            <n-button
              size="small" type="info" ghost data-test="pix-ja-paguei"
              :loading="conferindoPix === c.id" :disabled="conferindoPix !== null"
              @click="jaPagueiPix(c)"
            >
              Já paguei — conferir agora
            </n-button>
          </div>
          <!-- O que o comprador já anexou, visível inline (histórico
               append-only) — mesma visão do card de Minhas Compras. -->
          <ComprovantesPix
            v-if="pagamentoManual"
            :comprovantes="c.pix?.comprovantes ?? []"
            :pago="c.pix?.status === 'paid'"
          />
          <input
            :id="'comprovante-' + c.id"
            type="file"
            accept="image/*,application/pdf"
            style="display: none"
            @change="anexarComprovante(c, $event)"
          />
          <n-space class="pix-anexar" justify="center">
            <n-button
              v-if="pagamentoManual && c.pix?.status !== 'paid'"
              size="small"
              :type="c.pix?.comprovante ? 'default' : 'primary'"
              tag="label"
              :for="'comprovante-' + c.id"
              :loading="enviandoComprovante === c.id"
              :disabled="enviandoComprovante !== null"
            >
              📎 {{ c.pix?.comprovante ? 'Trocar comprovante' : 'Anexar comprovante' }}
            </n-button>
            <n-button
              v-if="pagamentoManual && c.pix?.status !== 'paid' && waComprovanteLink(c)"
              size="small"
              tertiary
              tag="a"
              :href="waComprovanteLink(c)!"
              target="_blank"
              rel="noopener"
            >
              📱 WhatsApp
            </n-button>
            <n-tag v-if="c.pix?.status === 'paid'" type="success" size="small">{{ c.pix.confirmado_pelo_banco ? 'Pagamento confirmado pelo banco' : 'Pagamento confirmado' }}</n-tag>
          </n-space>
          </template>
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

      <!--
        Histórico do anúncio — the info-icon modal on Meus/Nossos Anúncios and
        on the approval queue: who created, edited and approved the listing.
        Same audit-row visual language as the compra history modal above.
      -->
      <n-modal :mask-closable="false"
        v-model:show="showHistorico"
        preset="card"
        :title="`Histórico — ${historicoTitulo}`"
        style="width: 92vw; max-width: 440px;"
      >
        <n-spin v-if="loadingHistorico" style="display: block; margin: 20px auto;" />
        <template v-else>
          <n-empty v-if="historicoEventos.length === 0" description="Sem eventos registrados" />
          <div v-for="(e, i) in historicoEventos" :key="i" class="audit-row">
            <div class="audit-row-head">
              <span class="audit-row-icon" :class="e.tipo === 'aprovado' ? 'audit-row-icon-ok' : 'audit-row-icon-muted'">✓</span>
              <span class="audit-row-label">{{ historicoLabel(e) }}</span>
            </div>
            <div class="audit-row-meta">
              por <strong>{{ e.usuario?.nome || e.usuario?.username_slug || 'sistema' }}</strong>
              · {{ formatDataHora(e.em) }}
            </div>
          </div>
        </template>
      </n-modal>

    </div>
  </n-dialog-provider>
</template>

<script setup lang="ts">
import EtiquetaInput from '../components/EtiquetaInput.vue'
import { abrirCampoDeEtiqueta } from '../utils/etiquetaEnter'
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick, h } from 'vue'
import { TAMANHO_DO_LOTE, juntarSemRepetir, lotesLembrados } from '../utils/feedPorLotes'
import { useEconomiaDeCartoes } from '../utils/economiaDeCartoes'
import { useMessage, NTag, useThemeVars } from 'naive-ui'
import { somenteDigitos } from '../utils/documentosFiscais'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import { api, getDeviceInfo } from '../utils/api'
import { comprimirParaUpload, prepararArquivoParaEnvio } from '../utils/imageCompression'
import { ativarPush, pushPermissao } from '../utils/push'
import { useAuthStore } from '../stores/AuthStore'
import { linkWhatsapp } from '../utils/contatoFormat'
import { usePeriodoFiltro } from '../utils/usePeriodoFiltro'
import ProdutoCard from '../components/ProdutoCard.vue'
import CartaoFederado, { type ItemFederado } from '../components/CartaoFederado.vue'
import FiltroEtiquetas, { type EtiquetaDaFeira } from '../components/FiltroEtiquetas.vue'
import { useVoltarAoTopoDoFeed } from '../utils/voltarAoTopoDoFeed'
import { abrirNaLente } from '../utils/lente'
import { compraPorGrupo, motoboy as motoboyLigado, carregarRecursos } from '../utils/recursos'
import StepperCarrinho from '../components/StepperCarrinho.vue'
import ResponsavelSelect from '../components/ResponsavelSelect.vue'
import { DONO_GRUPO_ANUNCIO } from '../stores/GrupoPessoas'
import AtividadeDetailView from '../components/AtividadeDetailView.vue'
import { grupoContexto, setGrupoContexto } from '../stores/GrupoContexto'
import { acessoDe, podeAprovar, podeEntregar, podeGerenciar, podeVer, permissoesProntas, ENTREGA_FUNCIONALIDADES, type NivelAcesso } from '../stores/GrupoPermissoes'
import AcessoTag from '../components/AcessoTag.vue'
import EnderecoObrigatorioModal from '../components/EnderecoObrigatorioModal.vue'
import VendedorOnboarding from '../components/VendedorOnboarding.vue'
import GrupoVendedorOnboarding from '../components/GrupoVendedorOnboarding.vue'
import ArrependimentoAcao from '../components/ArrependimentoAcao.vue'
import NotaFiscalBloco, { type NotaFiscalDto } from '../components/NotaFiscalBloco.vue'
import GrupoAcessoPainel from '../components/GrupoAcessoPainel.vue'
import { copyText } from '../utils/clipboard'
import CompraPeloGrupoBloco, { type GrupoComprador, type ItemInformal } from '../components/CompraPeloGrupoBloco.vue'
import type { Divisao } from '../components/DivisaoPagamento.vue'
import ComprovantesPix from '../components/ComprovantesPix.vue'
import PixUsado from '../components/PixUsado.vue'
import FreteComprovanteBotao, { type FreteComprovante } from '../components/FreteComprovanteBotao.vue'
import EtiquetaFrete from '../components/EtiquetaFrete.vue'
import AvisoSeguroEtiqueta from '../components/AvisoSeguroEtiqueta.vue'
import ChamarMotoboy from '../components/ChamarMotoboy.vue'
import { km as kmTexto, type MotoboyChamada } from '../utils/motoboy'
import { enviarComprovanteArquivo, reembolsarComArquivo, ehTimeout } from '../utils/comprovante'
import { confirmarArquivo } from '../utils/confirmarArquivo'
import { formatQuantidadeItem } from '../utils/quantidadeItem'
import TituloSticky from '../components/TituloSticky.vue'
import ListaColheita from '../components/ListaColheita.vue'
import MensalidadeAvisoVendas from '../components/MensalidadeAvisoVendas.vue'
import { historicoAnuncioLabel } from '../utils/historicoAnuncio'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useSubTabSwipe } from '../utils/useSubTabSwipe'
import { consumirPrefill, type AnunciarPrefill } from '../utils/anunciarPrefill'
import { selectOnFocus } from '../utils/selectOnFocus'
import InputDecimalMascara from '../components/InputDecimalMascara.vue'
import { persistRef } from '../utils/persistState'
import { useCartStore } from '../stores/CartStore'
import { useLocalizacaoComprador } from '../stores/LocalizacaoCompradorStore'
import LocalizacaoComprador from '../components/LocalizacaoComprador.vue'
import BotaoAdicionarFoto from '../components/BotaoAdicionarFoto.vue'
import { storeToRefs } from 'pinia'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
// Phase A multi-variant marketplace: each listing can offer multiple variants
// (kg pack, 200 g pack, cesto, etc.) — each is one ProdutoVariante row. The
// listing carries `preco_min` / `quantidade_disponivel_total` aggregates so
// the existing single-price UI keeps working as a "from R$ X" display; the
// `variantes` array drives the per-variant picker.
interface ProdutoVariante {
  id: string;                    // produto_unidade_tipo id
  unidade: string | null;
  quantidade_por_unidade: number | null;
  rotulo: string | null;
  preco: number | null;          // per pack
  disponivel: number;
  ativo: boolean;
}
interface Produto {
  id: string; titulo: string | null; descricao: string | null;
  /** Federação (D116): presente só nos anúncios de outra feirinha (CartaoFederado). */
  federado?: ItemFederado['federado'];
  /** D80: origem animal + registro da inspeção sanitária. */
  origem_animal?: boolean | null; registro_sanitario?: string | null;
  /** D42: de quem é o anúncio (pessoa do grupo). */
  responsavel?: { id: string; nome: string; sem_conta: boolean } | null;
  responsavel_pessoa_id?: string | null;
  /** Etiquetas (2026-10-26). */
  tags?: { id: string; nome: string }[];
  /** 2026-10-20: anúncio do grupo — sem produtor, a venda não gera repasse. */
  do_grupo?: boolean;
  variantes: ProdutoVariante[];
  preco_min: number | null;      // cheapest variant price (drives card display)
  preco_max: number | null;
  quantidade_disponivel_total: number;
  // Compat fallbacks: snapshot of the first variant. Mostly so existing
  // template code referencing produto.preco / .unidade / .quantidade_disponivel
  // keeps working without a sweep — the API also populates them.
  preco: number | null;
  unidade: string | null;
  quantidade_disponivel: number;
  ativo: boolean;
  // O que a fila de aprovação precisa conferir além de título/preço: os
  // dados que decidem CDC (perecível) e frete (Correios + peso/embalagem).
  perecivel?: boolean | null;
  enviavel_correios?: boolean | null;
  peso_gramas?: number | null;
  altura_cm?: number | null;
  largura_cm?: number | null;
  comprimento_cm?: number | null;
  vendedor: UserRef | null; imagens: ProdutoImg[]; avaliacao_media: number | null; avaliacao_count: number;
  vendedor_avaliacao_media: number | null; vendedor_avaliacao_count: number;
  // Viewer's own rating, if any. Backend attaches this per request (server
  // side: `ProdutoVendaService.attachMinhaNota`). Null = not rated yet.
  minha_nota: number | null;
  // Provenance (N:N, 2026-09-06): the seller's atividades (plantio, colheita,
  // fabricação) this product came from — more than one at once.
  atividade_ids: string[];
  atividades: AtividadeRef[];
}
// Lightweight provenance record surfaced on a listing.
interface AtividadeRef {
  id: string; tipo: AtividadeTipo; subtipo?: string | null; data?: string | null;
  imagem_url?: string | null;
  taxa_germinacao?: number | string | null; lote?: string | null
}
type AtividadeTipo = 'producao'
// One provenance "slide" appended to a product card's gallery (kind = tipo da atividade).
interface ProvSlide { kind: AtividadeTipo; id: string; imagem_url: string | null; label: string }
// One selectable record in the link picker (from GET /auth/atividades).
interface ProvenanciaOpcao {
  id: string; tipo: AtividadeTipo; subtipo: string | null
  /** Nome do produto (o que a pessoa reconhece). */
  nome: string | null
  data: string | null; visibility: string
  /** Grupo dono da produção (null = pessoal) — o seletor só oferece as da lente atual. */
  grupo_id?: string | null
  /** 2026-11-29: produção sem foto não pode ser vinculada (não aparece na vitrine). */
  tem_foto?: boolean
}
interface PixInfo {
  status: string; copia_cola: string | null; qr_code_base64: string | null; txid: string | null; valor: number | null
  // Modo manual (PAGAMENTO_MANUAL no servidor): o comprador paga direto na
  // chave do vendedor/grupo e anexa o comprovante (ou manda no WhatsApp).
  chave?: string | null
  // D123: a cobrança está no banco do grupo e o sistema confere o pagamento
  // sozinho (só o grupo ligado por quem fez o deploy). `confirmado_pelo_banco`
  // = a baixa veio do banco, não de quem vende.
  confirmacao_automatica?: boolean
  confirmado_pelo_banco?: boolean
  contato_whatsapp?: string | null
  comprovante?: ComprovantePix | null
  // Histórico append-only (mais recente primeiro); `conferido` marca o que já
  // existia na hora da baixa — ver ComprovantesPix.vue.
  comprovantes?: ComprovantePix[]
}
// Recusa pelo vendedor (D37) = `rejeitado_em` + motivo; E2E opcional do comprador.
interface ComprovantePix {
  id?: string | null; imagem_url: string | null; enviado_em: string; is_pdf?: boolean; conferido?: boolean
  rejeitado_em?: string | null; motivo?: string | null; nota?: string | null; e2e_id?: string | null
}
interface CompraItem {
  id: string; titulo: string | null; unidade: string | null; quantidade: number; preco_unitario: number | null
  // Anúncio de origem — cada item da lista vira um link para a página do
  // produto (que mostra o status se o anúncio saiu do ar).
  post_id: string | null
  // Produtor do item (via o anúncio) — discrimina quem vende o quê numa
  // compra de grupo com vários produtores.
  vendedor: UserRef | null
  // De quem é o item numa venda de GRUPO, congelado no split da compra —
  // inclui pessoa sem conta e "do grupo". Só no lado vendedor; alimenta a
  // lista "Para colher e separar" (ListaColheita). Null em venda pessoal.
  produtora?: { chave: string; usuario_id: string | null; nome: string | null; do_grupo: boolean } | null
  // Variante vendida: rótulo e tamanho do pacote na unidade (ex.: 0,2 kg).
  rotulo?: string | null
  quantidade_por_unidade?: number | null
  // Phase 8 — buyer reported non-delivery. Hides the buyer's "Não recebi"
  // button after the report (already done — visible on the seller side as a
  // red tag next to the status).
  nao_entregue: boolean; nao_entregue_at: string | null; nao_entregue_note: string | null
  // Devolução por item (2026-11-24): perecível não volta; `pode_devolver` é
  // quantas unidades ainda podem entrar num pedido de devolução.
  perecivel?: boolean; devolvido?: number; devolucao_pendente?: number; pode_devolver?: number
}
interface EnderecoResumo { id: string; resumo: string; cep: string; nome: string | null }
// `imagem_url`: foto tirada na etapa (hoje só a conferência) — ver
// migracao_conferido_foto.sql.
interface WorkflowStep { at: string | null; por: UserRef | null; imagem_url?: string | null }
interface CompraWorkflow {
  criado: WorkflowStep; pago: WorkflowStep; separado: WorkflowStep;
  conferido: WorkflowStep; entregue: WorkflowStep; cancelado: WorkflowStep;
}
// One row of the append-only status history (compra_status_evento). `acao`
// includes 'reverter' for undos; `por` is null for system/webhook events (pago).
interface CompraEvento {
  acao: string; de_status: string | null; para_status: string;
  por: UserRef | null; at: string; nota: string | null;
  imagem_url?: string | null;
}
interface Compra {
  id: string; status: string; total: number | null; criado_em: string;
  comprador: UserRef | null; vendedor: UserRef | null; itens: CompraItem[]; pix: PixInfo | null;
  // Compra EM NOME de grupo (CNPJ): destinatário da nota — razão social,
  // CNPJ formatado, endereço completo e quem clicou. Null em compra pessoal.
  // CPF de quem comprou, por extenso, como ficou gravado no pedido. Null em
  // compra de grupo e em pedido anterior a 2026-11-22.
  comprador_cpf?: string | null;
  comprador_grupo?: { tipo: 'grupo'; grupo_id: string; nome: string | null; razao_social: string | null; cnpj: string | null; endereco_completo: string | null; por: string | null } | null;
  // Grupo dono da venda (anúncio grupo-branded). Numa compra de grupo com
  // vários produtores `vendedor` é null e este é o nome exibido.
  grupo_vendedor: { id: string; nome: string | null; username_slug: string | null } | null;
  // WhatsApp de cada lado do pedido (o chat interno saiu em 2026-10-11):
  // o do vendedor (número público do grupo, ou o número de quem vende) e o
  // do comprador (exigido no checkout). Null em pedido antigo / sem número.
  contato_whatsapp_vendedor?: string | null;
  contato_whatsapp_comprador?: string | null;
  // Documento de quem vendeu (CNPJ inteiro ou CPF mascarado). Fica no pedido,
  // não na vitrine (2026-10-31).
  vendedor_documento_exibicao?: string | null;
  endereco: EnderecoResumo | null;
  // Combinado de entrega da compra: local (taxa fixa), correios ou retirada
  // (o comprador busca — valor 0). Null em compras antigas / sem endereço.
  frete: { metodo: string; valor: number | null; servico: string | null; prazo_dias: number | null; rastreio: string | null; custo_real?: number | null; comprovante_postagem?: boolean; comprovante?: FreteComprovante | null; coleta?: boolean | null; seguro?: boolean | null; seguro_fora_da_cotacao?: boolean; etiqueta?: { status: string | null; em: string | null } | null; balcao?: boolean; distancia_km?: number | null; motoboy?: { nome: string } | null } | null;
  // Per-step summary (latest event per status); the full ordered timeline,
  // including reverts, is `eventos`. Both feed the seller's audit modal.
  workflow: CompraWorkflow;
  eventos: CompraEvento[];
  // Reembolso por fora (modo manual): comprovante anexado pelo vendedor e a
  // confirmação do comprador. Vem em 'reembolsado' e em 'cancelado' que pode
  // dever dinheiro (comprovante de pagamento sem recusa, ou devolução anexada).
  reembolso?: ReembolsoInfo | null;
  // Arrependimento: `parcial` = o pedido em análise é de parte do pedido;
  // `valor_pendente` = quanto quem vende reembolsa agora; `devolvido_valor` =
  // o que já voltou em devoluções de parte do pedido.
  devolucao?: { elegivel: boolean; ate: string | null; solicitada: boolean; parcial?: boolean; valor_pendente?: number | null; devolvido_valor?: number | null } | null;
  // Nota fiscal do pedido (exigida? motivo? anexada?) — ver NotaFiscalBloco.
  nota_fiscal?: NotaFiscalDto | null;
}
// Reembolso por fora: contestação ("não recebi") é flag sobre 'reembolsado';
// `e2e_id` é o identificador Pix para o comprador conferir no extrato;
// `encerrado_auto` = confirmado pela varredura (sem contestação no prazo).
interface ReembolsoInfo {
  /** O vigente (mais recente). */
  comprovante: FreteComprovante | null;
  /** Histórico append-only, mais recente primeiro — reenvio por erro não apaga o anterior. */
  comprovantes?: FreteComprovante[];
  confirmado_em: string | null;
  contestado_em?: string | null;
  contestado_nota?: string | null;
  e2e_id?: string | null;
  encerrado_auto?: boolean;
}

const message = useMessage()
const authStore = useAuthStore()
const route = useRoute()
const router = useRouter()

/** Conversa do pedido pelo WhatsApp (o chat interno saiu em 2026-10-11):
 *  o comprador abre o número de quem vende; o vendedor, o de quem comprou.
 *  O texto já diz de que pedido se trata. */
/** Fila de entregas: abre o WhatsApp de quem comprou, com o pedido já no texto. */
function conversarEntrega(e: EntregaPendente) {
  const numero = e.contato_whatsapp_comprador
  if (!numero?.trim()) { message.info('Este pedido não tem o WhatsApp do comprador.'); return }
  const valor = e.total != null ? ` de ${formatBRL(e.total)}` : ''
  const data = e.criado_em ? ` (${formatData(e.criado_em)})` : ''
  const texto = `Olá! Sobre a entrega do seu pedido${valor}${data} na ${NOME_DA_FEIRINHA}: `
  window.open(`${linkWhatsapp(numero)}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener')
}
function conversarPedido(c: Compra, lado: 'vendedor' | 'comprador') {
  const numero = lado === 'vendedor' ? c.contato_whatsapp_vendedor : c.contato_whatsapp_comprador
  if (!numero?.trim()) {
    message.info(lado === 'vendedor'
      ? 'Quem vendeu não tem WhatsApp cadastrado — não há como abrir a conversa por aqui.'
      : 'Este pedido é antigo e não tem o WhatsApp do comprador.')
    return
  }
  const texto = lado === 'vendedor'
    ? `Olá! Sobre o meu pedido de ${formatBRL(c.total)} (${formatData(c.criado_em)}) na ${NOME_DA_FEIRINHA}: `
    : `Olá! Sobre o seu pedido de ${formatBRL(c.total)} (${formatData(c.criado_em)}) na ${NOME_DA_FEIRINHA}: `
  window.open(`${linkWhatsapp(numero)}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener')
}

// Same two modes with or without the lens: under a grupo lens Compra is the
// group's storefront (buying in the group's name) and Venda the group's shelf.
const modo = ref<'comprar' | 'vender'>('comprar')
const comprarView = ref<'produtos' | 'compras'>('produtos')

// Scroll-aware sub-tabs strip. `hideTabs` collapses the Produtos / Minhas
// compras tab strip when the user scrolls down past a small threshold, and
// re-opens it on any upward scroll. Threshold (80px) keeps the strip visible
// at the very top of the page so a flick at rest never flickers it. Listener
// is attached on mount and torn down on unmount.
const hideTabs = ref(false)
let lastScrollY = 0
// The app scrolls inside #app-scroll (App.vue), not the window — read from there.
function appScrollEl(): HTMLElement | null {
  return document.getElementById('app-scroll')
}
function onScroll() {
  const y = appScrollEl()?.scrollTop ?? window.scrollY
  if (y < 80) {
    hideTabs.value = false
  } else if (y > lastScrollY) {
    hideTabs.value = true
  } else if (y < lastScrollY) {
    hideTabs.value = false
  }
  lastScrollY = y
}
const venderView = ref<'anuncios' | 'vendas' | 'aprovar' | 'entregas' | 'entregas-historico'>('vendas')

/**
 * Access level to report on the Aprovar Anúncios queue.
 *
 * `aprovar` is a separate responsibility from `gerenciar` (separation of duties
 * — see GrupoAuthService.hasGrupoGrant), so this must NOT fall through to the
 * produtos level: doing that made a `produtos / gerenciar` holder without the
 * `aprovar` grant read as 'gerenciar', and the tag then rendered its
 * rotulo-gerenciar — telling them "Você pode aprovar" when the API would
 * refuse. Anyone who can reach the queue but not stamp it is read-only on it,
 * whatever their produtos level. `null` (no produtos access at all) still hides
 * the tag entirely.
 */
const nivelAprovacao = computed<NivelAcesso>(() => {
  if (podeAprovar('produtos')) return 'gerenciar'
  return acessoDe('produtos') ? 'visualizar' : null
})
const pixConfigurado = ref(true)

const busca = ref('')
const produtos = ref<Produto[]>([])
const loadingProdutos = ref(false)
const produtosTotal = ref(0)
// Anúncios que a vitrine escondeu por não alcançarem a cidade pinada — nem
// entrega local, nem retirada (as duas valem só na área atendida), nem
// Correios. Contado no backend antes da paginação; aqui só explica o vazio,
// para a lista curta não parecer falta de produto.
const produtosOcultos = ref(0)
// Filtro por etiqueta no topo do feed (2026-11-19): os botões vêm do próprio feed.
const etiquetasFeed = ref<EtiquetaDaFeira[]>([])
const etiquetaFiltro = ref<string | null>(null)
function filtrarPorEtiqueta(chave: string | null) {
  etiquetaFiltro.value = chave
  aplicarFiltros()
}
// Toque na etiqueta do card (2026-11-28): o card já perguntou; aqui só filtra
// e sobe ao topo, onde o botão da etiqueta aparece marcado.
function filtrarPelaEtiquetaDoCard(nome: string) {
  filtrarPorEtiqueta(chaveEtiqueta(nome))
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
// "Ver mais" (2026-12-07): a API entrega 24 anúncios por lote e a lista cresce
// para baixo, em vez de trocar de página e voltar ao topo. `lotes` é quantos
// lotes estão na tela. Fica lembrado no sessionStorage junto com a rolagem
// (SCROLL_FEIRINHA_KEY): sair para um anúncio ou outra aba e voltar remonta o
// Mercado, e sem os mesmos lotes a rolagem lembrada não teria onde cair.
const LOTES_FEIRINHA_KEY = 'mercado:lotesFeirinha'
const pageSize = TAMANHO_DO_LOTE
const lotes = ref((() => { try { return lotesLembrados(sessionStorage.getItem(LOTES_FEIRINHA_KEY)) } catch { return 1 } })())
watch(lotes, (n) => { try { sessionStorage.setItem(LOTES_FEIRINHA_KEY, String(n)) } catch { /* sem storage: só não lembra */ } })
const carregandoMais = ref(false)
// D120: com a lista carregada e a rolagem lembrada já restaurada, o navegador
// pode pular o desenho dos cartões fora da tela.
const economizarCards = useEconomiaDeCartoes(loadingProdutos)
const temMaisProdutos = computed(() => produtos.value.length < produtosTotal.value)
// Cada recarga do começo ganha um número: resposta de recarga antiga é descartada.
let pedidoProdutos = 0
const precoMin = ref<number | null>(null)
const precoMax = ref<number | null>(null)
const ordenar = ref<string | null>(null)

const compras = ref<Compra[]>([])
/**
 * D55 — reserva aberta = pedido de Pix manual aguardando pagamento e SEM
 * comprovante. Para quem compra ela ainda é carrinho (as linhas continuam
 * lá, e "Pagar com PIX" reabre o mesmo Pix), então não aparece como
 * pedido em Minhas Compras. `pix.chave` só vem preenchida no modo manual e
 * enquanto o pedido não foi pago.
 */
function ehReservaAberta(c: Compra): boolean {
  return c.status === 'pending' && !!c.pix?.chave && !c.pix?.comprovante
}
// ── Período das compras — mesmo idioma de Minhas finanças e Minhas vendas:
// presets + dois pickers, recorte no cliente. Default: últimos 7 dias; "Tudo"
// a um toque para quem procura um pedido antigo. A data é a do pedido.
// Período de Compras feitas (atalhos + dois seletores): ver usePeriodoFiltro.
const comprasFiltro = usePeriodoFiltro()
const { preset: comprasPreset, from: comprasFromDate, to: comprasToDate, aplicar: aplicarComprasPreset, aoMudarData: onComprasDateChange } = comprasFiltro
const comprasPeriodo = computed(() => {
  const from = comprasFromDate.value
  const to = comprasToDate.value
  if (from == null && to == null) return compras.value
  const DIA = 24 * 60 * 60 * 1000
  return compras.value.filter((c) => {
    const t = new Date(c.criado_em).getTime()
    return (from == null || t >= from) && (to == null || t < to + DIA)
  })
})
const comprasVisiveis = computed(() => comprasPeriodo.value.filter((c) => !ehReservaAberta(c)))
const vendas = ref<Compra[]>([])
const meusAnuncios = ref<Produto[]>([])
const loadingPedidos = ref(false)
const loadingAnuncios = ref(false)

// "Minhas Compras" shows each order as a collapsible *batch* (one purchase from
// a vendor, holding many units). Tapping a batch header expands its full item
// listing + the per-order actions. Keyed by compra id; several can be open.
const comprasExpandidas = ref<Record<string, boolean>>({})
function toggleCompra(id: string) {
  comprasExpandidas.value[id] = !comprasExpandidas.value[id]
}
// Mobile/system back collapses the expanded batch card(s) instead of leaving
// the view — same stack the modals use, bridged via a writable computed
// (aberto = any batch expanded; Back fecha todos os abertos).
const compraBatchAberto = computed<boolean>({
  get: () => Object.values(comprasExpandidas.value).some(Boolean),
  set: (v) => { if (!v) comprasExpandidas.value = {} },
})
useBackButtonClose(compraBatchAberto)

// "Vendas feitas" mirrors the batch layout: each sale is a collapsible batch
// (one order from a buyer, holding many units). Separate map from the buyer
// side so the two lists expand independently.
// Histórico de entregas: cards fechados por padrão; o Back do celular
// fecha os abertos antes de sair da aba (mesmo esquema das vendas).
const entregasExpandidas = ref<Record<string, boolean>>({})
// 2026-10-27: as entregas moram dentro do card de quem entregou (dropdown
// por entregador). Este mapa diz quais cards estão abertos; o de cima, quais
// gavetas de entrega estão abertas dentro deles.
const entregadoresAbertos = ref<Record<string, boolean>>({})
// Fila de Entregas pendentes (2026-11-19): mesmas gavetas do histórico, sem
// o agrupamento por entregador — aqui só a lista de ids abertos.
const entregasPendentesAbertas = ref<string[]>([])
function toggleEntregador(chave: string) {
  entregadoresAbertos.value[chave] = !entregadoresAbertos.value[chave]
}
/** Nomes (ids) das gavetas abertas de um entregador — o que o n-collapse recebe. */
function entregasAbertasDe(chave: string): string[] {
  return entregasDe(chave).map((e) => e.id).filter((id) => !!entregasExpandidas.value[id])
}
/** O n-collapse devolveu a lista de abertas desse entregador: grava no mapa. */
function setEntregasAbertas(chave: string, nomes: Array<string | number>) {
  const abertas = new Set(nomes.map(String))
  for (const e of entregasDe(chave)) entregasExpandidas.value[e.id] = abertas.has(e.id)
}
// O Back do celular fecha primeiro as gavetas e os cards abertos, depois sai.
const entregaBatchAberto = computed<boolean>({
  get: () => Object.values(entregasExpandidas.value).some(Boolean) || Object.values(entregadoresAbertos.value).some(Boolean) || entregasPendentesAbertas.value.length > 0,
  set: (v) => { if (!v) { entregasExpandidas.value = {}; entregadoresAbertos.value = {}; entregasPendentesAbertas.value = [] } },
})
useBackButtonClose(entregaBatchAberto)
const vendasExpandidas = ref<Record<string, boolean>>({})
function toggleVenda(id: string) {
  vendasExpandidas.value[id] = !vendasExpandidas.value[id]
}
// Same back-button behaviour on the seller side.
const vendaBatchAberto = computed<boolean>({
  get: () => Object.values(vendasExpandidas.value).some(Boolean),
  set: (v) => { if (!v) vendasExpandidas.value = {} },
})
useBackButtonClose(vendaBatchAberto)

// Sair da rota com um lote AINDA expandido dispararia a limpeza do
// useBackButtonClose (history.back() no unmount, para não vazar a entrada do
// Back) — o que desfazia a navegação que acabou de acontecer: era exatamente
// isso que impedia o link do produto em "Minhas Compras" de abrir a página do
// anúncio. Colapsar antes de sair zera o `open` que essa limpeza consulta.
// Os ids ficam guardados para reabrir o mesmo lote na volta.
const LOTES_ABERTOS_KEY = 'mercado:lotesAbertos'
onBeforeRouteLeave(() => {
  const abertos = {
    compras: Object.keys(comprasExpandidas.value).filter((id) => comprasExpandidas.value[id]),
    vendas: Object.keys(vendasExpandidas.value).filter((id) => vendasExpandidas.value[id]),
  }
  try {
    if (abertos.compras.length || abertos.vendas.length) {
      sessionStorage.setItem(LOTES_ABERTOS_KEY, JSON.stringify(abertos))
    }
  } catch { /* storage indisponível — só não reabre na volta */ }
  comprasExpandidas.value = {}
  vendasExpandidas.value = {}
})

/** Reabre os lotes que estavam expandidos antes do desvio (ver acima). */
function restaurarLotesAbertos() {
  try {
    const raw = sessionStorage.getItem(LOTES_ABERTOS_KEY)
    if (!raw) return
    sessionStorage.removeItem(LOTES_ABERTOS_KEY)
    const abertos = JSON.parse(raw) as { compras?: string[]; vendas?: string[] }
    for (const id of abertos.compras ?? []) comprasExpandidas.value[id] = true
    for (const id of abertos.vendas ?? []) vendasExpandidas.value[id] = true
  } catch { /* nada a restaurar */ }
}


// PIX modal ("Ver PIX" de um pedido pendente em Minhas Compras). Back fecha o
// modal em vez de sair do Mercado.
// "Pagar com PIX" de Minhas compras reabre o MESMO modal do checkout
// (showCheckoutModal) com um pedido só — a tela de pagamento é uma.

// Delivery address (Phase 7)
interface Endereco { id: string; cep: string; logradouro: string | null; complemento?: string | null; bairro: string | null; localidade: string | null; uf: string | null }
const enderecos = ref<Endereco[]>([])
// WhatsApp do comprador (2026-10-11): obrigatório para comprar — sem chat
// interno, é por ele que o vendedor combina a entrega. Só a contagem importa
// aqui; o número vai para o vendedor dentro do pedido.
interface WhatsappItem { id: string; whatsapp_number: string; publico: boolean }
const whatsapps = ref<WhatsappItem[]>([])
const whatsappsOk = ref(false) // GET /auth/profile/whatsapp respondeu 2xx
async function loadWhatsapps() {
  try {
    const r = await api.get('/auth/profile/whatsapp')
    if (r.ok) { whatsapps.value = await r.json(); whatsappsOk.value = true }
  } catch { /* ignore */ }
}
// CPF do comprador (2026-11-22): obrigatório na compra pessoal — fica gravado
// no pedido. Só importa aqui se a conta já tem um; o número em si vem de
// volta dentro de cada pedido (`comprador_cpf`).
const temCpf = ref(false)
const temNome = ref(false) // nome também é obrigatório para comprar
const nomePerfil = ref('') // nome que a conta já tem (ex.: veio do Google)
const cpfOk = ref(false) // GET /auth/profile/full respondeu 2xx
async function loadCpf() {
  try {
    const r = await api.get('/auth/profile/full')
    if (r.ok) {
      const perfil = await r.json()
      temCpf.value = somenteDigitos(perfil?.cpf).length === 11
      nomePerfil.value = String(perfil?.nome ?? '').trim()
      temNome.value = nomePerfil.value.length >= 2
      cpfOk.value = true
    }
  } catch { /* ignore */ }
}
const enderecoSel = ref<string | null>(null)
/** Endereço inteiro, com complemento e CEP — é o que cada radio do carrinho mostra. */
function enderecoCompleto(e: Endereco): string {
  const cidade = e.localidade && e.uf ? `${e.localidade}/${e.uf}` : e.localidade ?? ''
  return [e.logradouro, e.complemento, e.bairro, cidade, e.cep ? `CEP ${e.cep}` : null].filter(Boolean).join(', ') || e.cep
}
// Sem a opção "sem endereço": a retirada no local é regional como a entrega
// local, e aferir isso exige um destino — o backend recusa a compra sem
// endereco_id (ver CompraService.createFromCart).
async function loadEnderecos() {
  try {
    const r = await api.get('/auth/profile/enderecos')
    if (r.ok) { enderecos.value = await r.json(); enderecosOk.value = true }
    // Endereço padrão = o primeiro do comprador: sem isso o checkout nascia
    // em "sem endereço" e pulava o frete SILENCIOSAMENTE — um vendedor/grupo
    // com taxa de entrega configurada nunca a recebia. Retirada continua
    // disponível, mas como escolha explícita.
    const primeiro = enderecos.value[0]
    if (enderecoSel.value == null && primeiro) {
      enderecoSel.value = primeiro.id
    }
  } catch { /* ignore */ }
}

// ── Compra pelo grupo (CNPJ) — a LENTE decide ───────────────────────────────
// O carrinho é da pessoa; EM NOME DE QUEM o pedido fecha é a lente: sob a
// lente do grupo a compra é do grupo (CNPJ + endereço do grupo + nota fiscal
// obrigatória + sem itens informais); sem lente, da pessoa. Não há seletor
// nem confirmação — só os pré-requisitos, inline (CompraPeloGrupoBloco), e o
// painel trancado para quem não tem compras/gerenciar. O id do grupo vai no
// BODY do checkout (o servidor confere o grant), além do header da lente.
const meusGruposCompra = ref<GrupoComprador[]>([])
const gruposCompraProntos = ref(false)
const erroCompraGrupo = ref<string | null>(null)
const removendoInformais = ref(false)
/** Endereço do grupo escolhido no bloco (só sob a lente). */
const enderecoGrupoSel = ref<string | null>(null)
/** CNPJ + endereço do grupo + sem informais (CompraPeloGrupoBloco). */
const compraGrupoPronta = ref(false)
/** O grupo da lente como comprador — só com compras/gerenciar. */
const grupoCompradorLente = computed<GrupoComprador | null>(() => {
  const id = grupoContexto.value?.id
  if (!id) return null
  const g = meusGruposCompra.value.find((x) => x.id === id) ?? null
  return g && g.compras_acesso === 'gerenciar' ? g : null
})
/** Sob a lente, grupos carregados, e sem compras/gerenciar: porta trancada. */
const lenteSemGerenciarCompras = computed(() => !!grupoContexto.value && gruposCompraProntos.value && !grupoCompradorLente.value)
// Compra em nome do grupo desligada para o lançamento (2026-11-28,
// utils/recursos.ts): sob a lente não se fecha pedido nem se lista "Compras do
// grupo" — a tela avisa e oferece sair do grupo. O servidor recusa igual.
void carregarRecursos()
const compraPeloGrupoDesligada = computed(() => !!grupoContexto.value && !compraPorGrupo.value)
// Stepper do carrinho: erro do servidor vira aviso; o aumento recusado por
// estar atuando como grupo já abre o modal próprio (`avisado`).
async function mudarQuantidadeNoCarrinho(item: { produto: Parameters<typeof cartStore.setQuantity>[0]; variante: Parameters<typeof cartStore.setQuantity>[1] }, v: number | null) {
  const res = await cartStore.setQuantity(item.produto, item.variante, v)
  if (!res.ok && res.error && !res.avisado) message.error(res.error)
}
function sairDoGrupoParaComprar() {
  // Trocar a lente recarrega o que depende dela (os watches de grupoContexto).
  setGrupoContexto(null)
}
/** Endereço que vai no checkout: do grupo (sob a lente) ou o pessoal. */
const enderecoAtivoId = computed(() => (grupoContexto.value ? enderecoGrupoSel.value : enderecoSel.value))
/** Itens de vendedor informal — recusados em compra em nome de empresa. */
const itensInformaisCarrinho = computed<ItemInformal[]>(() =>
  cartStore.items
    .filter((i) => (i.produto.vendedor_perfil_fiscal ?? 'nao_contribuinte') === 'nao_contribuinte')
    .map((i) => ({ varianteId: i.variante.id, titulo: i.produto.titulo ?? 'item' })),
)
async function loadMeusGruposCompra() {
  try {
    const r = await api.get('/auth/grupos')
    if (!r.ok) return
    const lista = await r.json()
    meusGruposCompra.value = Array.isArray(lista)
      ? lista.map((g: any) => ({
          id: g.id, nome: g.nome ?? null, username_slug: g.username_slug ?? null, cnpj: g.cnpj ?? null,
          compras_acesso: g.compras_acesso ?? null, perfil_gerenciar: g.perfil_gerenciar === true,
        }))
      : []
  } catch { /* sem grupos: compra sempre pessoal */ }
  finally { gruposCompraProntos.value = true }
}
// Trocar a lente zera o que era do grupo anterior (endereço, erro, pronto).
watch(() => grupoContexto.value?.id ?? null, () => {
  erroCompraGrupo.value = null
  enderecoGrupoSel.value = null
  compraGrupoPronta.value = false
})
async function removerItensInformais() {
  removendoInformais.value = true
  try {
    await Promise.all(itensInformaisCarrinho.value.map((i) => cartStore.removeByVariantId(i.varianteId)))
  } finally { removendoInformais.value = false }
}
/** Bloco copiável "destinatário da nota" no card da venda. */
/** Página de rastreamento dos Correios com o objeto já preenchido. */
/** O link de acompanhamento é do site dos Correios: só vale para código no
 *  formato deles. Código de outra transportadora (etiqueta do Melhor Envio)
 *  aparece só para copiar. */
function ehCodigoDosCorreios(codigo?: string | null): boolean {
  return /^[A-Z]{2}\d{9}[A-Z]{2}$/.test((codigo ?? '').trim().toUpperCase())
}
/** Rastreio das outras transportadoras: o site de rastreio do Melhor Envio (aceita o código sem login). */
function linkMelhorRastreio(codigo: string): string {
  return `https://www.melhorrastreio.com.br/rastreio/${encodeURIComponent(codigo.trim())}`
}
function linkRastreioCorreios(codigo: string): string {
  return `https://rastreamento.correios.com.br/app/index.php?objetos=${encodeURIComponent(codigo)}`
}
/** Código de rastreio dos Correios (cards de compra, venda e histórico de entregas). */
async function copiarRastreio(codigo: string) {
  const ok = await copyText(codigo)
  if (ok) message.success('Código de rastreio copiado')
  else message.error('Não foi possível copiar')
}
async function copiarDestinatarioNota(c: Compra) {
  const g = c.comprador_grupo
  if (!g) return
  const texto = [g.razao_social ?? g.nome, g.cnpj ? `CNPJ ${g.cnpj}` : null, g.endereco_completo].filter(Boolean).join('\n')
  const ok = await copyText(texto)
  if (ok) message.success('Destinatário copiado')
  else message.error('Não foi possível copiar')
}

// Cart (Phase 6) — state lives in CartStore so the TopMenu CartIcon and this
// view share the same source of truth. `showCartModal` is destructured as a
// ref so v-model:show + useBackButtonClose can both bind to it.
const cartStore = useCartStore()

// Localização "pinada" do comprador — decide quais anúncios podem prometer
// entrega local / retirada no local (os dois só valem na área que o vendedor
// declarou atender). Trocar a cidade recarrega a vitrine com os selos novos.
const localizacao = useLocalizacaoComprador()
function onLocalizacaoMudou() {
    lotes.value = 1
    loadProdutos()
}

// Cart steppers accept both the +/- buttons and direct typing. `inputmode:
// 'numeric'` makes mobile pop the number pad when the field is tapped, so a
// quantity can be entered straight from the keypad instead of tapping + many
// times. (Not readonly — that's what used to block typing.)
const numericKeypadInput = { inputmode: 'numeric' } as const

// Sinais + e − do stepper do carrinho no mesmo azul `info` dos cards
// (ProdutoCard.estiloSinal): a cor do tema, lida em vez de fixada em hex.
const themeVars = useThemeVars()
// Cor da lente (verde na pessoa, âmbar no grupo) nos itens de uma venda
// e de uma compra.
const estiloItemSeparar = computed(() => ({ color: themeVars.value.primaryColor }))
// Item clicável do card da VENDA: o azul do botão "Compartilhar" do card de
// produto (azul = dá para tocar). A quantidade × preço fica no branco de
// sempre (2026-12-07).
const estiloItemClicavel = computed(() => ({ color: themeVars.value.infoColor }))
const estiloSinal = computed(() => ({ color: themeVars.value.infoColor }))

// Parser for n-input-number that accepts comma OR dot as the decimal separator
// (pt-BR keyboards often only offer the comma). Strips spaces/currency symbols
// and normalises the comma to a dot before parsing. Returns null for empty /
// partial input so n-input-number keeps its usual behaviour.
function parseNumberLoose(input: string): number | null {
  const cleaned = (input ?? '').replace(/[^\d,.-]/g, '').replace(',', '.')
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null
  const n = Number(cleaned)
  return Number.isNaN(n) ? null : n
}
const { showModal: showCartModal } = storeToRefs(cartStore)
// Mobile back button / browser back closes the cart instead of navigating away,
// using the same composable that handles the bell popover.
useBackButtonClose(showCartModal)

// ── Porta do carrinho: endereço e WhatsApp obrigatórios ─────────────────────
// Sem endereço cadastrado (2026-10-10) ou sem WhatsApp (2026-10-11), abrir o
// carrinho abre também, POR CIMA dele, o EnderecoObrigatorioModal (aviso +
// campos para cadastrar o que falta); o carrinho fica visível atrás e só
// fica usável depois que a pessoa cadastra ou fecha a porta (aí vale o aviso
// interno e o botão de pagar desativado). Sob a lente do grupo a compra usa
// o endereço do grupo (CompraPeloGrupoBloco), então a parte do endereço não
// se aplica — a do WhatsApp sim: quem clica é quem o vendedor vai chamar. Se
// a consulta falhar, não travamos: nada abre por cima.
const enderecosOk = ref(false) // GET /auth/profile/enderecos respondeu 2xx
const carrinhoSemEndereco = computed(() =>
  enderecosOk.value && !grupoContexto.value && enderecos.value.length === 0,
)
const carrinhoSemWhatsapp = computed(() => whatsappsOk.value && whatsapps.value.length === 0)
// Sob a lente do grupo a compra sai no CNPJ do grupo: o CPF não se aplica.
const carrinhoSemCpf = computed(() => cpfOk.value && !grupoContexto.value && !temCpf.value)
// Nome vale também sob a lente do grupo: quem clica é a pessoa do pedido.
const carrinhoSemNome = computed(() => cpfOk.value && !temNome.value)
// Na primeira compra (ainda sem CPF) o campo do nome aparece mesmo quando a
// conta já tem um — quem entrou com Google confere o nome que veio de lá.
// Só o nome FALTANDO abre a porta; aqui é só o que ela mostra.
const carrinhoPedeNome = computed(() => carrinhoSemNome.value || carrinhoSemCpf.value)
// A porta é DERIVADA: aberta enquanto o carrinho está aberto e não há
// endereço. Cobre os dois caminhos — abrir o carrinho já sem endereço, ou a
// consulta terminar com o carrinho já aberto (CartIcon liga `showModal`
// antes de o Mercado montar) — e cadastrar fecha a porta sozinho (a lista
// deixa de estar vazia) com o carrinho ainda aberto.
const showEnderecoGate = computed(() => showCartModal.value && (carrinhoSemEndereco.value || carrinhoSemWhatsapp.value || carrinhoSemCpf.value || carrinhoSemNome.value))
// Sem useBackButtonClose próprio: carrinho + porta são UMA camada para o
// Voltar do celular. A porta não empilha marcador de histórico, então o
// Voltar cai no marcador do carrinho e fecha os dois de uma vez. Pelo X ou
// toque fora, fechar a porta fecha o carrinho pelo mesmo motivo: ele não
// serve para nada sem endereço, e deixá-lo aberto atrás só fazia a pessoa
// apertar Voltar duas vezes. O "Confirmar endereço?" dentro do modal tem o
// próprio marcador, por isso o Voltar nele fecha só o diálogo.
function fecharPortaDoEndereco() {
  showCartModal.value = false
}
function onEnderecoAdicionado(e: Endereco) {
  enderecos.value = [e, ...enderecos.value]
  enderecoSel.value = e.id
}
function onCpfAdicionado() {
  temCpf.value = true
}
function onNomeAdicionado(nome: string) {
  nomePerfil.value = nome
  temNome.value = true
}
function onWhatsappAdicionado(w: WhatsappItem) {
  whatsapps.value = [w, ...whatsapps.value]
}

// Modal de pagamento aberto pelo "Confirmar e gerar Pix" (um Pix por
// vendedor/grupo). Back fecha em vez de navegar para fora do Mercado.
const showCheckoutModal = ref(false)
useBackButtonClose(showCheckoutModal)
const checkoutCompras = ref<Compra[]>([])

// ── Pix manual (o único modo, sem PSP) ──────────────────────────────────────
// O Pix vai direto para a chave do vendedor/grupo, o comprador anexa o
// comprovante (ou manda pelo WhatsApp) e o VENDEDOR dá a baixa em "Vendas
// feitas". O servidor ainda devolve `manual` em /auth/pagamento/modo (sempre
// true) — a ref fica só para o template não depender da ordem do fetch.
const pagamentoManual = ref(true)

// Upload do comprovante do Pix (foto OU PDF) numa chamada só: o multipart de
// /auth/compras/:id/comprovante/arquivo sobe o arquivo e faz o vínculo.
// Reenvio permitido enquanto o pedido aguarda (o servidor troca o vínculo).
const enviandoComprovante = ref<string | null>(null)
// Prazo do cancelamento automático após recusa (só texto; a regra é do servidor).
const horasRecusa = 48
const MOTIVO_RECUSA_ROTULO: Record<string, string> = {
  valor_diferente: 'valor diferente', favorecido_errado: 'favorecido errado',
  nao_esta_no_extrato: 'não está no extrato', ilegivel: 'ilegível', outro: 'outro',
}
function motivoRecusaTexto(cp: ComprovantePix | null | undefined): string {
  if (!cp) return ''
  const m = cp.motivo ? MOTIVO_RECUSA_ROTULO[cp.motivo] ?? cp.motivo : ''
  return [m, cp.nota].filter(Boolean).join(' — ')
}

/**
 * "Para onde vai o seu dinheiro" do cartão de pagamento Pix, em linhas no
 * mesmo desenho da lista de produtos (nome / detalhe / valor). Mesma conta do
 * DivisaoPagamento: a linha de quem recebe mostra só a mercadoria e o frete
 * vira linha própria, dizendo para quem vai. Compra antiga sem `divisao` → [].
 */
function divisaoLinhas(c: Compra): Array<{ nome: string; detalhe: string; valor: number }> {
  const d = ((c as any).divisao ?? null) as Divisao | null
  if (!d) return []
  const linhas: Array<{ nome: string; detalhe: string; valor: number }> = []
  const freteGrupo = d.frete?.para === 'grupo' ? d.frete.valor : 0
  const freteProdutor = d.frete?.para === 'produtor' ? d.frete.valor : 0
  if (d.grupo) {
    linhas.push({
      nome: `Grupo${d.grupo.nome ? ` — ${d.grupo.nome}` : ''}`,
      detalhe: d.grupo.pct != null && d.grupo.pct > 0 ? `${d.grupo.pct}% dos produtos` : 'pelos produtos',
      valor: d.grupo.valor - freteGrupo,
    })
    if (freteGrupo > 0) linhas.push({ nome: 'Frete', detalhe: 'vai para o grupo', valor: freteGrupo })
  }
  const produtores = d.produtores ?? []
  if (produtores.length > 1) {
    for (const p of produtores) linhas.push({ nome: `Produtor${p.nome ? ` — ${p.nome}` : ''}`, detalhe: 'pelos produtos', valor: p.valor })
  } else {
    linhas.push({ nome: `Produtor${produtores[0]?.nome ? ` — ${produtores[0].nome}` : ''}`, detalhe: 'pelos produtos', valor: d.produtor.valor - freteProdutor })
    if (freteProdutor > 0) linhas.push({ nome: 'Frete', detalhe: 'vai para o produtor', valor: freteProdutor })
  }
  return linhas
}

// ── D123: Pix conferido pelo banco ──────────────────────────────────────────
// Só acontece com o grupo cuja conta quem fez o deploy ligou. Enquanto o
// modal do Pix está aberto, a tela pergunta ao servidor a cada 8 s (e na
// volta do app do banco) se o pagamento já caiu; o botão "Já paguei" faz a
// mesma pergunta na hora. O servidor segura as consultas ao banco.
const conferindoPix = ref<string | null>(null)
let pixAutoTimer: ReturnType<typeof setInterval> | null = null

function temPixAutomaticoAberto(): boolean {
  return showCheckoutModal.value && checkoutCompras.value.some((x) => x.pix?.confirmacao_automatica && x.pix.status !== 'paid')
}

/** Uma pergunta ao servidor por pedido. Devolve true se este pedido acabou de ser pago. */
async function conferirPixAutomatico(c: Compra): Promise<boolean> {
  const r = await api.post(`/auth/compras/${c.id}/conferir-pix`, {})
  if (!r.ok) return false
  const atualizado = await r.json().catch(() => null) as Compra | null
  if (!atualizado?.id) return false
  const i = checkoutCompras.value.findIndex((x) => x.id === c.id)
  if (i >= 0) checkoutCompras.value[i] = atualizado
  return atualizado.pix?.status === 'paid'
}

/** O banco confirmou: mesmo desfecho do comprovante enviado — carrinho ressincroniza e a pessoa cai em Compras feitas. */
async function aposPixConfirmadoPeloBanco(c: Compra) {
  message.success('Pagamento confirmado pelo banco — pedido em andamento')
  void cartStore.hydrate(true)
  const faltaPagar = checkoutCompras.value.some((x) => x.pix?.status !== 'paid' && !x.pix?.comprovante)
  if (faltaPagar) { await loadMinhasCompras(); return }
  showCheckoutModal.value = false
  fecharFluxoDoCarrinho()
  modo.value = 'comprar'
  comprasExpandidas.value[c.id] = true
  await irMinhasCompras()
  void rolarAteCompra(c.id)
  oferecerNotificacoesDaCompra()
}

let rodadaPixAuto = false
async function rodadaPixAutomatico() {
  if (!temPixAutomaticoAberto()) { pararPixAutomatico(); return }
  if (rodadaPixAuto || document.visibilityState !== 'visible') return
  rodadaPixAuto = true
  try {
    for (const c of [...checkoutCompras.value]) {
      if (!c.pix?.confirmacao_automatica || c.pix.status === 'paid') continue
      if (await conferirPixAutomatico(c)) { await aposPixConfirmadoPeloBanco(c); break }
    }
  } catch { /* sem rede: a próxima rodada tenta de novo */ }
  finally { rodadaPixAuto = false }
}

async function jaPagueiPix(c: Compra) {
  if (conferindoPix.value) return
  conferindoPix.value = c.id
  try {
    if (await conferirPixAutomatico(c)) await aposPixConfirmadoPeloBanco(c)
    else message.info('O banco ainda não registrou este Pix. Se você acabou de pagar, espere alguns segundos — a tela confere sozinha.')
  } catch { message.error('Erro de conexão') }
  finally { conferindoPix.value = null }
}

function pararPixAutomatico() {
  if (pixAutoTimer) { clearInterval(pixAutoTimer); pixAutoTimer = null }
  document.removeEventListener('visibilitychange', rodadaPixAutomatico)
}

watch([showCheckoutModal, checkoutCompras], () => {
  if (!temPixAutomaticoAberto()) { pararPixAutomatico(); return }
  if (pixAutoTimer) return
  pixAutoTimer = setInterval(() => { void rodadaPixAutomatico() }, 8000)
  // Voltou do app do banco: confere já, sem esperar o intervalo.
  document.addEventListener('visibilitychange', rodadaPixAutomatico)
})

async function anexarComprovante(c: Compra, e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  // Preview antes de subir: toque errado no seletor não vira comprovante.
  if (!(await confirmarArquivo(file, { titulo: 'Enviar este comprovante?' }))) { input.value = ''; return }
  enviandoComprovante.value = c.id
  try {
    // Upload compartilhado com o fluxo de share target — ver utils/comprovante.
    // Sem campo de E2E na tela (removido a pedido): o servidor segue aceitando null.
    const res = await enviarComprovanteArquivo(c.id, file, null)
    const atualizado = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(atualizado?.error ?? 'Falha ao enviar o comprovante')
      // Recusa típica: o pedido foi cancelado/reembolsado enquanto esta tela
      // estava aberta. Recarrega a lista para o botão desatualizado sumir em
      // vez de continuar convidando o clique.
      if (res.status === 400) await loadMinhasCompras()
      return
    }
    message.success('Comprovante enviado — aguardando a confirmação do vendedor')
    // Reflete o comprovante onde o pedido estiver aberto (checkout ou "Ver PIX").
    const i = checkoutCompras.value.findIndex((x) => x.id === c.id)
    if (i >= 0) checkoutCompras.value[i] = atualizado
    // D55: com o comprovante o pedido deixou de ser carrinho (o servidor
    // tirou as linhas) e passa a aparecer em Minhas Compras.
    void cartStore.hydrate(true)
    // Comprovante enviado → Minhas Compras, no card deste pedido (2026-10-11):
    // o que resta à pessoa é acompanhar a confirmação, e é lá que ela está.
    // Com mais de um Pix na tela (um por vendedor), só sai quando TODOS já
    // têm comprovante — senão a pessoa perderia o QR do outro pagamento.
    const faltaPagar = checkoutCompras.value.some((x) => x.pix?.status !== 'paid' && !x.pix?.comprovante)
    if (faltaPagar) { await loadMinhasCompras(); return }
    showCheckoutModal.value = false
    fecharFluxoDoCarrinho()
    modo.value = 'comprar'
    comprasExpandidas.value[c.id] = true
    await irMinhasCompras()
    void rolarAteCompra(c.id)
    oferecerNotificacoesDaCompra()
  } catch (err) {
    message.error(ehTimeout(err)
      ? 'O envio demorou demais e foi cancelado — verifique a conexão e tente de novo.'
      : 'Erro ao enviar o comprovante')
  }
  finally { enviandoComprovante.value = null; input.value = '' }
}

/** Link wa.me para o comprador mandar o comprovante, com texto pré-preenchido. */
function waComprovanteLink(c: Compra): string | null {
  const numero = (c.pix?.contato_whatsapp ?? '').replace(/\D/g, '')
  if (!numero) return null
  const texto = `Olá! Segue o comprovante do Pix do meu pedido na Feirinha (${formatBRL(c.pix?.valor ?? c.total)}).`
  return `https://wa.me/${numero.length <= 11 ? '55' + numero : numero}?text=${encodeURIComponent(texto)}`
}

const devolucaoAutoAceiteDias = ref<number | null>(null)

async function carregarModoPagamento() {
  try {
    const r = await api.get('/auth/pagamento/modo')
    if (r.ok) {
      const d = await r.json()
      pagamentoManual.value = d?.manual !== false
      devolucaoAutoAceiteDias.value = typeof d?.devolucao_auto_aceite_dias === 'number' ? d.devolucao_auto_aceite_dias : null
    }
  } catch { /* sem prazo, as telas não citam o aceite automático */ }
}

// Per-line removal confirmation, keyed by product id (not array index) so the
// grouped-by-seller render order doesn't matter — when the id is non-null the
// dialog is open, on confirm we drop the matching cart line.
const idToRemove = ref<string | null>(null)
// Ponte nullable → boolean para o Back do celular fechar o confirm (mesmo
// esquema de `compraCancelOpen`). O confirm abre por cima do carrinho, que
// também está na pilha; o Back fecha só o de cima.
const removeConfirmOpen = computed<boolean>({
  get: () => idToRemove.value !== null,
  set: (v) => { if (!v) idToRemove.value = null },
})
useBackButtonClose(removeConfirmOpen)
const confirmRemoveText = computed(() => {
  const id = idToRemove.value
  if (!id) return ''
  // idToRemove holds the variant id now.
  const it = cartStore.items.find((i) => i.variante.id === id)
  const t = it?.produto.titulo ?? 'este item'
  const label = it?.variante.rotulo ? ` (${it.variante.rotulo})` : ''
  return `Tem certeza que deseja remover "${t}${label}" do carrinho?`
})
function askRemoveById(id: string) {
  idToRemove.value = id
}
function cancelRemove() {
  idToRemove.value = null
}
function doRemoveConfirmed() {
  if (idToRemove.value) {
    // `idToRemove` was set from the cart-line UI, which now holds the
    // variant id (produto_unidade_tipo_id) — that's what the backend
    // DELETE /auth/carrinho/itens/:tipoId expects.
    cartStore.removeByVariantId(idToRemove.value)
    idToRemove.value = null
  }
}

/**
 * Cart sliced by seller for per-vendor checkout. Each entry carries the
 * vendor (for the header), the items belonging to them, and a subtotal so
 * the button label can show `Pagar com PIX · R$ X` without an extra
 * pass. Grupo-sellers (no individual vendedor.id) collapse into one bucket
 * keyed by '__grupo__'.
 */
// CartLine type — what a single cart row looks like after grouping. The
// "produto" half is just the listing snapshot the cart stores; the variant
// half drives everything price/stock/checkout-related.
interface CartLine {
  produto: { id: string; titulo: string | null; vendedor: UserRef | null }
  variante: {
    id: string
    unidade: string | null
    quantidade_por_unidade: number | null
    rotulo: string | null
    preco: number | null
    disponivel: number
  }
  quantidade: number
}
interface CartGrupo {
  vendedorKey: string
  vendedor: UserRef | null
  // Grupo dono (anúncios grupo-branded) — o bloco é do GRUPO: itens de
  // produtores diferentes do mesmo grupo fecham num Pix só (uma entrega).
  grupoVendedor: { id: string; nome: string | null; username_slug: string | null; logo_url?: string | null } | null
  items: CartLine[]
  total: number
}
const carrinhoPorVendedor = computed<CartGrupo[]>(() => {
  const map = new Map<string, CartGrupo>()
  for (const item of cartStore.items) {
    const g = (item.produto as any).grupo_vendedor ?? null
    const key = g?.id ? `g:${g.id}` : `u:${item.produto.vendedor?.id ?? ''}`
    let grupo = map.get(key)
    if (!grupo) {
      grupo = {
        vendedorKey: key,
        vendedor: g ? null : (item.produto.vendedor as UserRef | null),
        grupoVendedor: g,
        items: [],
        total: 0,
      }
      map.set(key, grupo)
    }
    grupo.items.push({ produto: item.produto, variante: item.variante, quantidade: item.quantidade } as CartLine)
    grupo.total += (item.variante.preco ?? 0) * item.quantidade
  }
  return Array.from(map.values())
})

// Per-seller "Pagar com PIX" state. While one seller is checking out the
// other groups' buttons disable so the user can't race two requests.
const finalizandoVendedorKey = ref<string | null>(null)

// ── Frete no checkout ───────────────────────────────────────────────────────
// Antes de fechar o pedido, o carrinho é avaliado em POST /auth/compras/frete:
//   1. itens SEM opção de entrega (perecível + vendedor sem entrega local na
//      região do comprador) → modal de AVISO que os remove do carrinho;
//   2. métodos disponíveis por grupo de venda (local × correios com cotação)
//      → modal de ESCOLHA; a escolha vai no POST do checkout e o backend
//      recalcula o valor (nunca confia no cliente).
// Sem endereço selecionado o fluxo antigo segue direto (retirada combinada).
type FreteMetodo = 'local' | 'correios' | 'retirada'
interface FreteOpcao {
  metodo: FreteMetodo; valor: number; prazo_dias?: number | null; servico?: string; estimado?: boolean
  /** Só no despacho: o serviço cotado busca o pacote no endereço de quem vende? */
  coleta?: boolean | null
  /** Só em 'local' com valor por km: os km de rota e o R$ por km. */
  distancia_km?: number | null; por_km?: number | null
  /** Só em 'retirada': onde o comprador busca. */
  endereco?: string | null
}
interface GrupoFrete {
  usuario_vendedor_id: string | null
  grupo_vendedor_id: string | null
  opcoes: FreteOpcao[]
  itens_sem_entrega: { produto_unidade_tipo_id: string; titulo: string | null; motivo: string }[]
  itens_so_correios: string[]
}
type CheckoutItens = { produto_unidade_tipo_id: string; quantidade: number }[]
const freteCtx = ref<{ itens: CheckoutItens; grupos: GrupoFrete[] } | null>(null)
const showFreteAviso = ref(false)
const showFreteEscolha = ref(false)
const freteEscolhas = ref<Record<string, FreteMetodo>>({})
/** Títulos dos itens perecíveis do checkout em curso (linha do CDC art. 49). */
const itensPereciveisCheckout = computed(() => {
  const ids = new Set((freteCtx.value?.itens ?? []).map((i) => i.produto_unidade_tipo_id))
  return cartStore.items
    .filter((i) => ids.has(i.variante.id) && i.produto.perecivel === true)
    .map((i) => i.produto.titulo ?? 'item')
})
useBackButtonClose(showFreteAviso)
useBackButtonClose(showFreteEscolha)

function grupoFreteKey(g: GrupoFrete): string {
  return `${g.usuario_vendedor_id ?? ''}::${g.grupo_vendedor_id ?? ''}`
}
const itensSemEntrega = computed(() => freteCtx.value?.grupos.flatMap((g) => g.itens_sem_entrega) ?? [])
const gruposComOpcoes = computed(() => freteCtx.value?.grupos.filter((g) => g.opcoes.length > 0) ?? [])
const freteTotalEscolhido = computed(() => {
  let total = 0
  for (const g of gruposComOpcoes.value) {
    const op = g.opcoes.find((o) => o.metodo === freteEscolhas.value[grupoFreteKey(g)])
    if (op) total += op.valor
  }
  return total
})

async function finalizarVendedor(grupo: CartGrupo) {
  if (grupo.items.length === 0) return
  // Um checkout por vez: dois toques rápidos não podem virar dois Pix.
  if (finalizandoVendedorKey.value !== null) return
  // Linha que já virou pedido nesta sessão (ficou no carrinho por corrida ou
  // API antiga): não gera um segundo Pix — tira do carrinho e aponta o pedido.
  const jaComprados = grupo.items.filter((i) => cartStore.foiCompradaNestaSessao(i.variante.id))
  if (jaComprados.length > 0) {
    message.warning('Esse pedido já foi gerado — veja o Pix em Minhas compras. Para comprar de novo, adicione o item ao carrinho outra vez.')
    void cartStore.concluirCheckout(jaComprados.map((i) => i.variante.id))
    return
  }
  // Phase A: cart lines transact on variants (produto_unidade_tipo_id), not
  // listings. Each cart item now carries `variante.id` (the tipo id) which
  // the backend SKIP LOCKED claim runs against.
  const itens = grupo.items.map((i) => ({
    produto_unidade_tipo_id: i.variante.id,
    quantidade: i.quantidade,
  }))
  finalizandoVendedorKey.value = grupo.vendedorKey
  try {
    await iniciarCheckoutComFrete(itens)
  } finally {
    finalizandoVendedorKey.value = null
  }
}

async function iniciarCheckoutComFrete(itens: CheckoutItens) {
  if (itens.length === 0) return
  // Endereço é obrigatório: é ele que diz se o vendedor atende a região, e
  // isso vale também para a retirada no local. O backend recusa sem ele.
  if (!enderecoAtivoId.value) {
    message.error('Escolha um endereço — é por ele que conferimos se o vendedor atende sua região')
    return
  }
  let aval: { grupos: GrupoFrete[] } | null = null
  try {
    const r = await api.post('/auth/compras/frete', {
      itens, endereco_id: enderecoAtivoId.value,
      ...(grupoCompradorLente.value ? { grupo_comprador_id: grupoCompradorLente.value.id } : {}),
    })
    if (r.ok) aval = await r.json()
  } catch { /* avaliação de frete nunca bloqueia o checkout */ }
  if (!aval) { await executarCheckout(itens, []); return }

  freteCtx.value = { itens, grupos: aval.grupos }
  if (aval.grupos.some((g) => g.itens_sem_entrega.length > 0)) {
    showFreteAviso.value = true
    return
  }
  const esc: Record<string, FreteMetodo> = {}
  for (const g of aval.grupos) {
    const primeira = g.opcoes[0]
    if (primeira) esc[grupoFreteKey(g)] = primeira.metodo
  }
  freteEscolhas.value = esc
  if (aval.grupos.some((g) => g.opcoes.length > 0)) {
    showFreteEscolha.value = true
  } else {
    await executarCheckout(itens, [])
  }
}

/** Modal de aviso → remove do carrinho os itens sem entrega e recomeça. */
async function removerItensSemEntrega() {
  const ctx = freteCtx.value
  if (!ctx) return
  const remover = new Set(itensSemEntrega.value.map((i) => i.produto_unidade_tipo_id))
  await Promise.all([...remover].map((id) => cartStore.removeByVariantId(id)))
  const restantes = ctx.itens.filter((i) => !remover.has(i.produto_unidade_tipo_id))
  showFreteAviso.value = false
  if (restantes.length === 0) {
    message.info('Nenhum item restante deste vendedor pode ser entregue no seu endereço.')
    return
  }
  await iniciarCheckoutComFrete(restantes)
}

/** Modal de escolha → confirma métodos e fecha o pedido. */
async function confirmarFreteEFinalizar() {
  const ctx = freteCtx.value
  if (!ctx) return
  const fretes = gruposComOpcoes.value.flatMap((g) => {
    const metodo = freteEscolhas.value[grupoFreteKey(g)]
    if (!metodo) return []
    return [{
      usuario_vendedor_id: g.usuario_vendedor_id,
      grupo_vendedor_id: g.grupo_vendedor_id,
      metodo,
    }]
  })
  showFreteEscolha.value = false
  await executarCheckout(ctx.itens, fretes)
}

async function executarCheckout(
  itens: CheckoutItens,
  fretes: { usuario_vendedor_id: string | null; grupo_vendedor_id: string | null; metodo: FreteMetodo }[],
) {
  try {
    const res = await api.post('/auth/compras/carrinho', {
      itens, endereco_id: enderecoAtivoId.value, fretes,
      ...(grupoCompradorLente.value ? { grupo_comprador_id: grupoCompradorLente.value.id } : {}),
    })
    if (res.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      // Teto de pedidos em aberto: modal, para a pessoa ler com calma qual é
      // a pendência (pagar, ou esperar o vendedor confirmar) antes de seguir.
      if (body?.code === 'LIMITE_PEDIDOS_PENDENTES') {
        limitePedidosMsg.value = body.error ?? 'Você tem pedidos em aberto. Pague ou cancele antes de fazer um novo.'
        fecharFluxoDoCarrinho()
        showLimitePedidos.value = true
        return
      }
      // Compra em nome do grupo: o 422/403 do servidor (sem CNPJ, auto-compra,
      // item informal, grant revogado…) aparece inline no bloco do carrinho,
      // não em toast.
      if (grupoCompradorLente.value && (res.status === 422 || res.status === 403 || res.status === 400)) {
        erroCompraGrupo.value = body?.error ?? 'Não foi possível comprar em nome do grupo'
        cartStore.showModal = true
        return
      }
      message.error(body?.error ?? 'Não foi possível finalizar a compra')
      return
    }
    checkoutCompras.value = await res.json()
    // Pedido gerado: daqui só se volta a Minhas compras, nunca à etapa de
    // dados/geração do Pix. Fecha carrinho e modais de frete antes de abrir
    // o pagamento.
    fecharFluxoDoCarrinho()
    // D55 — Pix MANUAL: o pedido continua no carrinho até o comprovante entrar
    // (o servidor não apagou as linhas; "Pagar com PIX" de novo devolve o
    // mesmo Pix). Só se ressincroniza o carrinho. No PSP o que virou pedido
    // sai do carrinho na hora, como antes.
    const manual = checkoutCompras.value.some((c) => !!c.pix?.chave)
    if (manual) void cartStore.hydrate(true)
    else void cartStore.concluirCheckout(itens.map((i) => i.produto_unidade_tipo_id))
    showCheckoutModal.value = true
  } catch { message.error('Erro de conexão') }
}

// ── Teto de pedidos em aberto (MED-6) ───────────────────────────────────────
const showLimitePedidos = ref(false)
const limitePedidosMsg = ref('')
/** "Ver minhas compras" do aviso: fecha o modal e cai na lista de pedidos. */
async function irMinhasComprasDoAviso() {
  showLimitePedidos.value = false
  modo.value = 'comprar'
  await irMinhasCompras()
}

/** Fecha tudo que antecede o pagamento: carrinho, aviso e escolha de frete. */
function fecharFluxoDoCarrinho() {
  showFreteEscolha.value = false
  showFreteAviso.value = false
  freteCtx.value = null
  cartStore.showModal = false
}
// Fechar o pagamento (Back do celular, X, clique fora) fecha o fluxo INTEIRO:
// depois de pagar/anexar o comprovante a pessoa cai no Mercado, não de volta
// no carrinho com um "Pagar com PIX" armado para o mesmo pedido.
watch(showCheckoutModal, (aberto) => {
  if (!aberto) fecharFluxoDoCarrinho()
})

// ── Inline product rating (Phase 2/3, surfaced on the card) ─────────────────
// Set of product ids the user has bought at least once. Anchors the "Sua
// nota" widget — only buyers see it. Cancelled orders are excluded so a
// throwaway pending+cancel cycle doesn't grant rating rights.
const produtosComprados = computed<Set<string>>(() => {
  const set = new Set<string>(produtosCompradosServidor.value)
  for (const c of compras.value) {
    if (c.status === 'cancelado') continue
    for (const i of c.itens) {
      // Compra items reuse the produto_id column; fall back to the legacy
      // post_id field if the API ever drops it.
      const pid = (i as any).produto_id ?? (i as any).post_id
      if (pid) set.add(pid)
    }
  }
  return set
})
function comprouProduto(produtoId: string): boolean {
  return produtosComprados.value.has(produtoId)
}
// Sellers can't rate their own product (CompraService.create refuses
// self-buys, so no qualifying compra ever exists for the owner). The card
// uses this to hide the rating row entirely instead of showing the disabled
// hint — which would be confusing on your own listing.
function isOwnProduto(p: Produto): boolean {
  return !!authStore.user?.id && p.vendedor?.id === String(authStore.user.id)
}

// Novo produto modal
const showNovoModal = ref(false)
/** Erro de publicação que pede ação fora do modal (cadastro fiscal). */
const erroPublicar = ref<string | null>(null)
watch(showNovoModal, (v) => { if (!v) erroPublicar.value = null })
function irResolverPublicar() {
  showNovoModal.value = false
  if (grupoContexto.value) void router.push({ name: 'atualizar-grupo', params: { grupoId: grupoContexto.value.id } })
  else void router.push({ name: 'perfil' })
}
// Browser/system back closes the Anunciar produto modal instead of leaving Mercado.
useBackButtonClose(showNovoModal)
const criando = ref(false)
/** "Publicar anúncio?" — confirmação contra o clique sem querer (2026-10-20). */
const showConfirmarPublicar = ref(false)
useBackButtonClose(showConfirmarPublicar)
// Phase A multi-variant create form. A listing has 1..N variants — the form
// state mirrors that as an array. The "+ adicionar variante" button pushes a
// fresh row; the trash button on a row pops it (disabled when only one row
// remains so we never end up with a zero-variant submission).
interface NovaVariante {
  unidade: string
  quantidade_por_unidade: number | null
  rotulo: string
  preco: number | null
  quantidade_inicial: number | null
}
function blankVariante(): NovaVariante {
  return { unidade: 'kg', quantidade_por_unidade: 1, rotulo: '', preco: null, quantidade_inicial: 1 }
}
const novoForm = ref<{
  titulo: string; descricao: string;
  unidades_tipo: NovaVariante[];
  semente_crioula: boolean; is_doacao: boolean; compliance_attested: boolean;
  /** D80: origem animal + registro da inspeção sanitária. */
  origem_animal: boolean; registro_sanitario: string;
  enviavel_correios: boolean;
  perecivel: boolean | null;
  /** Etiquetas (2026-10-26). */
  tags: string[];
  peso_gramas: number | null; altura_cm: number | null; largura_cm: number | null; comprimento_cm: number | null;
  atividade_ids: string[];
  /** D42: null = automático (herda da produção vinculada / do grupo). */
  responsavel_pessoa_id: string | null;
}>({
  titulo: '', descricao: '',
  unidades_tipo: [blankVariante()],
  // Ordinary listing by default; the seller opts in to "semente crioula".
  semente_crioula: false, is_doacao: false, compliance_attested: false,
  origem_animal: false, registro_sanitario: '',
  // Frete: perecível por default (não vai pelos Correios).
  enviavel_correios: false,
  // Perecível: pergunta obrigatória (sem default — o vendedor responde).
  perecivel: null,
  peso_gramas: null, altura_cm: null, largura_cm: null, comprimento_cm: null,
  // Optional provenance links (the atividades this product came from).
  atividade_ids: [],
  responsavel_pessoa_id: null,
})

function addVariante() {
  novoForm.value.unidades_tipo.push(blankVariante())
}
function removeVariante(i: number) {
  if (novoForm.value.unidades_tipo.length <= 1) return
  novoForm.value.unidades_tipo.splice(i, 1)
}
const novoImagemIds = ref<string[]>([])
const novoImagemPreviews = ref<string[]>([])
const uploadingImg = ref(false)
const unidadeOptions = ['kg', 'g', 'unidade', 'dúzia', 'maço', 'l', 'ml', 'caixa', 'pacote', 'envelope', 'vaso'].map((u) => ({ label: u, value: u }))

// ── Provenance link (atividade) ─────────────────────────────────────────────
// The seller can tie a listing to one OR MORE atividades (2026-09-06) — the
// plantio, colheita and/or fabricação the product came from (the chain
// colheita ← plantio also shows on each atividade page via `origem`). The list is the seller's own records
// (GET /auth/atividades), loaded when the create/edit modal opens — under the
// grupo lens that lists ONLY the grupo's records, so a group listing can't
// point at personal production. Linking promotes the chosen record to
// `public` server-side so buyers can open it — the modal copy makes that
// explicit.
const meusAtividades = ref<ProvenanciaOpcao[]>([])
const provenanciaCarregada = ref(false)
const ROTULO_TIPO: Record<AtividadeTipo, string> = { plantio: 'Plantio', colheita: 'Colheita', fabricacao: 'Fabricação' }
/** "Colheita" / "Fabricação (secagem)". */
function rotuloTipoAtividade(tipo: AtividadeTipo, subtipo: string | null | undefined): string {
  const base = ROTULO_TIPO[tipo] ?? tipo
  return subtipo ? `${base} (${subtipo})` : base
}
/** Primeiro o que a pessoa reconhece — o nome do produto — e depois o tipo da produção. */
function nomeProvenancia(a: ProvenanciaOpcao): string {
  return a.nome?.trim() || 'Sem nome'
}
function rotuloProvenancia(a: ProvenanciaOpcao): string {
  const nome = nomeProvenancia(a)
  const tipo = rotuloTipoAtividade(a.tipo, a.subtipo)
  return a.data ? `${nome} — ${tipo} · ${formatData(a.data)}` : `${nome} — ${tipo}`
}
async function carregarProvenancia() {
  if (provenanciaCarregada.value) return
  try {
    const r = await api.get('/auth/atividades')
    if (r.ok) {
      const rows = await r.json()
      // Só produção que tem card em Produção (pendurada num produto, 2026-10-26).
      meusAtividades.value = (Array.isArray(rows) ? rows : []).filter((a: any) => !!a.produto_artesanal).map((a: any) => ({
        id: a.id, tipo: a.tipo, subtipo: a.subtipo ?? null,
        // De que lente é (2026-10-26): a lista guardada entre recargas pode
        // ser de outra lente; o seletor só oferece as da lente atual.
        grupo_id: a.grupo_id ?? null,
        // O nome próprio: o do produto.
        nome: a.produto_artesanal?.nome ?? null,
        data: a.data ?? null, visibility: a.visibility,
        tem_foto: !!a.imagem_url,
      }))
    }
  } catch { /* non-fatal — the select just stays empty */ }
  finally { provenanciaCarregada.value = true }
}
// Each option carries `nome` + `data` separately so `renderProvOption` can show
// "Nome — tipo" (bold) on the first line and the date beneath it. `label` is
// the combined string kept for the value/accessibility/filter fallback.
function provOption(a: ProvenanciaOpcao) {
  return {
    label: rotuloProvenancia(a),
    value: a.id,
    nome: `${nomeProvenancia(a)} — ${rotuloTipoAtividade(a.tipo, a.subtipo)}`,
    data: a.data ? formatData(a.data) : null,
    // 2026-11-29: sem foto não se vincula — a opção aparece, apagada, dizendo
    // o porquê (o servidor recusa de qualquer jeito). `undefined` = lista
    // guardada de antes desta regra: deixa escolher e o servidor decide.
    semFoto: a.tem_foto === false,
    disabled: a.tem_foto === false,
  }
}
// Só produções do dono da venda (2026-10-26): sob a lente, as do grupo; sem
// lente, as pessoais. O servidor recusa o resto; aqui é para a lista não
// mostrar uma produção guardada de outra lente (persistRef abaixo) ou vinda
// antes de a lente trocar.
const atividadeOptions = computed(() => meusAtividades.value
  .filter((a) => (a.grupo_id ?? null) === (grupoContexto.value?.id ?? null))
  .map(provOption))
/** Rótulo de uma atividade escolhida (lista sob o seletor múltiplo). */
function rotuloProvenanciaPorId(id: string): string {
  const a = meusAtividades.value.find((x) => x.id === id)
  return a ? rotuloProvenancia(a) : 'Atividade'
}
// Tag compacta no seletor múltiplo: só "Nome — tipo" (a data fica na lista de baixo).
function renderProvTag({ option, handleClose }: { option: { nome?: string; label?: string }; handleClose: () => void }) {
  return h(NTag, { closable: true, size: 'small', round: true, onClose: (e: MouseEvent) => { e.stopPropagation(); handleClose() } }, { default: () => option.nome ?? option.label ?? '' })
}

// Two-line option: bold "nome — tipo", date underneath. Used as :render-label
// on the Vincular selects (applies to both the menu options and the trigger).
function renderProvOption(option: { nome?: string; data?: string | null; label?: string; semFoto?: boolean }) {
  if (option.nome == null) return option.label ?? ''
  return h('div', { class: 'prov-opt' }, [
    h('div', { class: 'prov-opt-nome' }, option.nome),
    option.data ? h('div', { class: 'prov-opt-data' }, option.data) : null,
    option.semFoto ? h('div', { class: 'prov-opt-data', 'data-test': 'prov-sem-foto' }, 'Sem foto — adicione uma foto na aba Produção para vincular') : null,
  ])
}

// Edit provenance links on an existing listing (from "Meus anúncios"). Opens a
// small modal pre-filled with the listing's current links; saving PUTs the new
// (or cleared) links and refreshes the list.
const showVincularModal = ref(false)
const vincularProduto = ref<Produto | null>(null)
// D42: o responsável viaja junto com o vínculo (sob a lente). Campo PRÓPRIO
// do modal — antes lia editForm, que podia estar vazio ou de outro anúncio e
// limpava o "de quem é" sem ninguém pedir.
const vincularForm = ref<{ atividade_ids: string[]; responsavel_pessoa_id: string | null }>({ atividade_ids: [], responsavel_pessoa_id: null })
const salvandoVinculo = ref(false)
// Browser/system back closes the Vincular modal instead of leaving Mercado.
useBackButtonClose(showVincularModal)
// O dropdown de produção dentro do modal também entra na pilha do Back: no
// celular, voltar fecha primeiro a lista aberta, e só o segundo Back fecha
// o modal — em vez de fechar o modal com a lista ainda na tela.
const vincularSelectAberto = ref(false)
useBackButtonClose(vincularSelectAberto)
watch(showVincularModal, (aberto) => { if (!aberto) vincularSelectAberto.value = false })
// O mesmo para o seletor de produção dentro do "+ Anunciar produto" (2026-10-26).
const novoProvSelectAberto = ref(false)
useBackButtonClose(novoProvSelectAberto)
watch(showNovoModal, (aberto) => { if (!aberto) novoProvSelectAberto.value = false })

// ── Survive a page reload (sessionStorage) ──────────────────────────────────
// Keep the "+ Anunciar produto" and "Vincular produção" modals (and everything
// typed into them) open across an F5. The provenance option lists are persisted
// too so the Vincular selects render instantly; onMounted still refreshes them.
persistRef('mercado:novoModal:show', showNovoModal)
persistRef('mercado:novoModal:form', novoForm)
persistRef('mercado:novoModal:imgIds', novoImagemIds)
persistRef('mercado:novoModal:imgPreviews', novoImagemPreviews)
persistRef('mercado:vincularModal:show', showVincularModal)
persistRef('mercado:vincularModal:produto', vincularProduto)
persistRef('mercado:vincularModal:form', vincularForm)
persistRef('mercado:prov:atividades', meusAtividades)

/** Valor do seletor "De quem é" a partir do anúncio: a pessoa, 'grupo' ou vazio. */
function donoDoForm(p: Produto): string | null {
  if (p.do_grupo) return DONO_GRUPO_ANUNCIO
  return p.responsavel?.id ?? p.responsavel_pessoa_id ?? null
}
/** Corpo do "De quem é" para a API. 'grupo' → do_grupo; pessoa → responsavel;
 *  vazio → na criação nada (automático), na edição null (volta para quem publicou). */
function corpoDono(v: string | null, edicao = false): Record<string, unknown> {
  if (v === DONO_GRUPO_ANUNCIO) return { responsavel_pessoa_id: null, do_grupo: true }
  if (v) return { responsavel_pessoa_id: v, do_grupo: false }
  return edicao ? { responsavel_pessoa_id: null, do_grupo: false } : {}
}
function abrirVincular(p: Produto) {
  vincularProduto.value = p
  vincularForm.value = { atividade_ids: [...(p.atividade_ids ?? [])], responsavel_pessoa_id: donoDoForm(p) }
  provenanciaCarregada.value = false
  void carregarProvenancia()
  showVincularModal.value = true
}
async function salvarVinculo() {
  if (!vincularProduto.value) return
  salvandoVinculo.value = true
  try {
    const res = await api.put(`/auth/produtos/${vincularProduto.value.id}`, {
      atividade_ids: vincularForm.value.atividade_ids,
      // D42: null limpa (volta para quem publicou); 'grupo' = do grupo; só sob a lente.
      ...(grupoContexto.value ? corpoDono(vincularForm.value.responsavel_pessoa_id, true) : {}),
    })
    if (res.ok) {
      message.success('Vínculos atualizados!')
      showVincularModal.value = false
      irMeusAnuncios()
    } else {
      const body = await res.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível atualizar')
    }
  } catch { message.error('Erro de conexão') } finally { salvandoVinculo.value = false }
}

// ── Provenance preview (visualize before linking) ───────────────────────────
// Lets the seller actually SEE the atividade — photos, notes, dates — before
// committing the link. Opens AtividadeDetailView in a modal stacked over the
// anúncio modal (which stays open, mid-edit, with the selection intact).
const showProvPreview = ref(false)
const provPreviewId = ref<string | null>(null)
// Abre por cima do modal de vincular: no celular, Back fecha o preview e
// devolve o modal de baixo com a seleção intacta (a pilha cuida da ordem).
useBackButtonClose(showProvPreview)
function previewProvenancia(id: string | null) {
  if (!id) return
  provPreviewId.value = id
  showProvPreview.value = true
}

// ── Sementes crioulas authorization gate ────────────────────────────────────
// Cached "is this user authorized to sell sementes crioulas?" check. Lazily
// fetched the first time the seller ticks the semente checkbox; the result is
// cached for the modal's lifetime (`abrirNovoProduto` resets it).
//
// Two reasons we don't show the compliance-attestation callout unconditionally:
//   1. If the user isn't authorized, ticking the legal-attestation box does
//      nothing — the server-side gate in `produtoVendaService.create` would
//      reject anyway.
//   2. We want to route unauthorized users into the request flow *before*
//      they fill out the rest of the form (matches "Open authorization modal
//      directly" UX answer).
const sementesAuthorized = ref(false)
const sementesAuthChecked = ref(false)
async function ensureSementesAuthChecked() {
  if (sementesAuthChecked.value) return
  try {
    const r = await api.get('/auth/sementes/autorizacao/status')
    if (r.ok) {
      const data = await r.json()
      sementesAuthorized.value = data?.authorized === true
    }
  } catch { /* fall through — treat as unauthorized */ }
  finally { sementesAuthChecked.value = true }
}
watch(() => novoForm.value?.semente_crioula, async (v) => {
  if (v) await ensureSementesAuthChecked()
})

// Publish gate. Title is always required. Preço must be > 0 unless the listing
// is a donation (sementes podem ser doadas; preço 0 é válido). When
// `semente_crioula` is ticked, the seller must be authorized (server-side
// gate) AND have ticked the Lei 10.711/2003 attestation. Both checks
// duplicated here for the disabled-button UX.
const podeAnunciar = computed(() => {
  const f = novoForm.value
  if (f.titulo.trim().length < 2) return false
  if (!f.unidades_tipo || f.unidades_tipo.length === 0) return false
  // Each variant must declare a unidade + a positive granularity + a valid
  // initial-stock count. Price is allowed to be zero only on doação listings;
  // otherwise at least one variant needs a positive price (and any variant
  // that has a price must have it be >= 0).
  for (const v of f.unidades_tipo) {
    if (!v.unidade || !v.unidade.trim()) return false
    if (v.quantidade_por_unidade == null || v.quantidade_por_unidade <= 0) return false
    if (v.preco == null || v.preco < 0) return false
    if (v.quantidade_inicial == null || v.quantidade_inicial < 0 || !Number.isInteger(v.quantidade_inicial)) return false
  }
  if (!f.is_doacao && !f.unidades_tipo.some((v) => (v.preco ?? 0) > 0)) return false
  if (f.semente_crioula) {
    if (!sementesAuthChecked.value || !sementesAuthorized.value) return false
    if (!f.compliance_attested) return false
  }
  return true
})

// ── Helpers ────────────────────────────────────────────────────────────────
function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function formatData(s: string): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
}
/** Date + hh:mm used by the audit modal so each workflow row is fully scoped. */
function formatDataHora(s: string | null | undefined): string {
  if (!s) return '—'
  return new Date(s).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}
function nomeUser(u: UserRef | null): string {
  return u?.nome ?? u?.username_slug ?? 'usuário'
}
// Nome do "vendedor" de uma compra: o produtor de registro, ou o GRUPO numa
// compra grupo-branded multi-produtor (vendedor null).
/** Quem vendeu, do ponto de vista do comprador: numa venda de GRUPO é o
 *  grupo (a compra é do grupo, o reembolso é do grupo) — o produtor é um
 *  detalhe do item, não o vendedor. Só sem grupo o vendedor é a pessoa. */
function nomeVendedorCompra(c: Compra): string {
  if (c.grupo_vendedor) return c.grupo_vendedor.nome ?? c.grupo_vendedor.username_slug ?? 'grupo'
  if (c.vendedor) return nomeUser(c.vendedor)
  return 'vendedor'
}
/** Como o pedido foi combinado: entrega local, Correios ou retirada. */
/** Tipo de entrega sem emoji, para a linha "Entrega" dos cards de Compras e Vendas. */
/** Despacho: "Correios", "Correios (PAC)" ou, na cotação pelo Melhor Envio, a
 *  transportadora e o serviço como vieram de lá (ex.: "Jadlog .Package"). */
function rotuloDespacho(servico?: string | null): string {
  if (!servico || servico === 'estimado') return 'Correios'
  return servico === 'PAC' ? 'Correios (PAC)' : servico
}
function entregaTipo(c: Compra): string {
  const f = c.frete
  if (!f) return ''
  if (f.metodo === 'retirada') return 'Retirada no local'
  if (f.metodo === 'correios') return rotuloDespacho(f.servico)
  return 'Delivery'
}
// Cada item de "Compras/Vendas feitas" linka para a página do produto — que
// mostra o status quando o anúncio saiu do ar (pausado/aprovação/horário).
function verProdutoDoItem(it: CompraItem) {
  if (it.post_id) router.push({ name: 'produto', params: { id: it.post_id } })
}
// Initials avatar fallback — until the marketplace endpoint embeds the seller's
// avatar URL, render the first letter of their first + last word so each seller
// is still visually distinguishable.
function initialsFromUser(u: UserRef | null): string {
  const name = u?.nome ?? u?.username_slug ?? ''
  if (!name) return '?'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first  = parts[0]?.[0]  ?? ''
  const second = parts[1]?.[0]  ?? ''
  return ((first + second) || first || '?').toUpperCase()
}
// Navigate to the seller's public profile (`/u/:slug`). No slug → no-op so
// grupo-sellers and legacy rows without a slug don't break the click handler.
function goToVendedor(u: UserRef | null) {
  if (!u?.username_slug) return
  router.push({ name: 'user-profile', params: { slug: u.username_slug } })
}
function goToGrupo(g: { username_slug?: string | null } | null) {
  // Public grupo storefront (/g/:slug). Nothing to navigate to when the grupo
  // has no slug — older grupos may predate the slug field.
  if (!g?.username_slug) return
  router.push({ name: 'grupo-publico', params: { slug: g.username_slug } })
}
// Saída do carrinho para uma vitrine (vendedor/grupo): fecha o modal primeiro,
// para `cartStore.showModal` não ficar armado e reabrir o carrinho sozinho na
// próxima vez que o Mercado montar.
function irParaVitrineDoCarrinho(navegar: () => void) {
  showCartModal.value = false
  navegar()
}
function tituloPedido(c: Compra): string {
  return c.itens?.[0]?.titulo ?? 'Pedido'
}
/** Pedido de despacho por transportadora? Nele, a última etapa é "postado":
 *  o pacote foi entregue à transportadora, não a quem comprou (2026-12-13).
 *  O status gravado continua `entregue`; muda só o nome na tela. */
function ehDespacho(c: { frete?: { metodo?: string | null } | null; frete_metodo?: string | null } | null | undefined): boolean {
  return (c?.frete?.metodo ?? c?.frete_metodo) === 'correios'
}
function statusLabel(s: string, despacho = false): string {
  const m: Record<string, string> = {
    pending: 'aguardando pagamento', pago: 'pago', separado: 'separado',
    conferido: 'conferido', entregue: despacho ? 'postado' : 'entregue', cancelado: 'cancelado',
    reembolsado: 'reembolsado', devolucao_solicitada: 'devolução solicitada',
  }
  return m[s] ?? s
}
function statusType(s: string): 'default' | 'warning' | 'success' | 'info' | 'error' {
  // 'sem_nota' é o chip de Vendas feitas para nota exigida e não anexada:
  // trabalho pendente, mesma cor de "aguardando".
  if (s === 'pending' || s === 'devolucao_solicitada' || s === 'sem_nota') return 'warning'
  // Terminais negativos em vermelho: o pedido não vai acontecer (cancelado)
  // ou foi desfeito com dinheiro de volta (reembolsado).
  if (s === 'cancelado' || s === 'reembolsado') return 'error'
  // Pedido andando bem (pago e cada etapa até a entrega) em verde.
  if (s === 'pago' || s === 'separado' || s === 'conferido' || s === 'entregue') return 'success'
  return 'info'
}

// ── Comprar ──────────────────────────────────────────────────────────────────
let buscaTimer: ReturnType<typeof setTimeout> | null = null
function onBuscaInput() {
  if (buscaTimer) clearTimeout(buscaTimer)
  buscaTimer = setTimeout(aplicarFiltros, 300)
}
function aplicarFiltros() {
  lotes.value = 1
  loadProdutos()
}
const ordenarOptions = [
  { label: 'Mais recentes', value: null },
  { label: 'Menor preço', value: 'preco_asc' },
  { label: 'Maior preço', value: 'preco_desc' },
]
function paramsDoLote(n: number): URLSearchParams {
  const params = new URLSearchParams()
  const q = busca.value.trim()
  if (q) params.set('q', q)
  if (precoMin.value != null) params.set('preco_min', String(precoMin.value))
  if (precoMax.value != null) params.set('preco_max', String(precoMax.value))
  if (ordenar.value) params.set('ordenar', ordenar.value)
  params.set('page', String(n))
  params.set('page_size', String(pageSize))
  // Localização pinada do comprador: o backend a usa para decidir se cada
  // anúncio mostra entrega local / retirada no local (só dentro da área
  // atendida pelo vendedor ou grupo). Sempre presente — loadProdutos não
  // busca sem pin.
  localizacao.aplicarParams(params)
  if (etiquetaFiltro.value) params.set('etiqueta', etiquetaFiltro.value)
  return params
}
/** Carrega do começo: todos os lotes que estavam abertos (um só, na primeira vez). */
async function loadProdutos() {
  const meu = ++pedidoProdutos
  // Pin obrigatório: sem a cidade do comprador a vitrine não busca nada —
  // entrega e retirada dependem da região atendida pelo vendedor, então não
  // há como afirmar que um anúncio chega até ele. O template mostra só o
  // convite de localização nesse estado.
  if (!localizacao.temPin) {
    produtos.value = []
    produtosTotal.value = 0
    produtosOcultos.value = 0
    etiquetasFeed.value = []
    loadingProdutos.value = false
    return
  }
  loadingProdutos.value = true
  try {
    let lista: Produto[] = []
    let data: any = { items: [], total: 0 }
    let ok = true
    for (let n = 1; n <= lotes.value; n++) {
      const res = await api.get(`/auth/produtos?${paramsDoLote(n).toString()}`)
      if (meu !== pedidoProdutos) return
      ok = res.ok
      data = res.ok ? await res.json() : { items: [], total: 0 }
      if (meu !== pedidoProdutos) return
      const itens: Produto[] = data.items ?? []
      lista = juntarSemRepetir(lista, itens)
      // Há menos lotes do que da última vez (anúncios saíram, filtro mudou): para aqui.
      if (!res.ok || itens.length === 0 || lista.length >= (data.total ?? 0)) { lotes.value = n; break }
    }
    produtos.value = lista
    produtosTotal.value = Math.max(data.total ?? 0, lista.length)
    produtosOcultos.value = data.ocultos_fora_da_area ?? 0
    etiquetasFeed.value = Array.isArray(data.etiquetas) ? data.etiquetas : []
    // A chave do filtro é a do servidor (junta acento e plural): o toque no
    // card manda o nome como foi escrito, e o botão marcado é o da chave.
    if (ok && etiquetaFiltro.value && typeof data.etiqueta_chave === 'string') etiquetaFiltro.value = data.etiqueta_chave
    // A etiqueta escolhida deixou de existir no que se vê (trocou a cidade, a
    // busca, o anúncio esgotou): volta para "Todas" em vez de um feed vazio.
    if (ok && etiquetaFiltro.value && !etiquetasFeed.value.some((e) => e.chave === etiquetaFiltro.value)) {
      etiquetaFiltro.value = null
      lotes.value = 1
      void loadProdutos()
      return
    }
  } catch {
    if (meu === pedidoProdutos) { produtos.value = []; produtosTotal.value = 0; produtosOcultos.value = 0 }
  } finally { if (meu === pedidoProdutos) loadingProdutos.value = false }
}
/** "Ver mais": busca só o lote seguinte e junta ao fim da lista; a tela não sai do lugar. */
async function verMaisProdutos() {
  if (carregandoMais.value || loadingProdutos.value || !temMaisProdutos.value) return
  const meu = pedidoProdutos
  carregandoMais.value = true
  try {
    const res = await api.get(`/auth/produtos?${paramsDoLote(lotes.value + 1).toString()}`)
    if (meu !== pedidoProdutos) return
    if (!res.ok) { message.error('Não foi possível carregar mais anúncios. Toque de novo.'); return }
    const data = await res.json()
    if (meu !== pedidoProdutos) return
    const itens: Produto[] = data.items ?? []
    produtos.value = juntarSemRepetir(produtos.value, itens)
    lotes.value++
    // Lote vazio: acabou (anúncios saíram desde a primeira busca). O botão some.
    produtosTotal.value = itens.length === 0 ? produtos.value.length : Math.max(data.total ?? 0, produtos.value.length)
  } catch {
    if (meu === pedidoProdutos) message.error('Não foi possível carregar mais anúncios. Toque de novo.')
  } finally { carregandoMais.value = false }
}
// Clicking a produto now navigates to its dedicated, shareable page
// (/produto/:id) instead of opening a modal — see ProdutoDetalhe.vue.
function verProduto(id: string) {
  router.push({ name: 'produto', params: { id } })
}
// One page for every tipo of atividade (produção).
function verAtividade(id: string) {
  router.push(`/atividades/${id}`)
}
// ── Return-to-card after a provenance detour ────────────────────────────────
// Opening an atividade is a full route change, so coming
// back remounts Mercado and the list starts at the top — losing whichever card
// the user was reading, which on a long shelf can be a lot of scrolling to find
// again. Remember the card and scroll it back into view on return.
//
// Keyed by produto id rather than a scroll offset on purpose: the list reflows
// as images decode and the sub-view/page may differ on return, so a raw
// scrollTop would land somewhere arbitrary. sessionStorage (not a ref) because
// the value has to outlive the component being torn down.
const VOLTAR_PRODUTO_KEY = 'mercado:voltarParaProduto'

function lembrarProdutoVisivel(produtoId: string | null) {
  try {
    if (produtoId) sessionStorage.setItem(VOLTAR_PRODUTO_KEY, produtoId)
  } catch { /* storage unavailable — the detour just won't restore */ }
}

/**
 * Scroll the remembered card back into view. The lists load asynchronously and
 * their images shift layout as they decode, so this polls for the element
 * instead of assuming it exists by first paint, and gives up quietly rather
 * than fighting a card that never arrives (deleted listing, different filter,
 * another page of results).
 */
/**
 * Com "Ver mais", a volta recarrega todos os lotes que estavam abertos (um
 * pedido por lote). Quem vai rolar até um card ou até a altura lembrada
 * espera essa carga terminar, em vez de procurar numa lista pela metade.
 */
async function aguardarProdutos(): Promise<void> {
  await nextTick()
  for (let i = 0; i < 80 && loadingProdutos.value; i++) await new Promise((r) => setTimeout(r, 100))
}
async function restaurarProdutoVisivel(): Promise<boolean> {
  let alvo: string | null = null
  try {
    alvo = sessionStorage.getItem(VOLTAR_PRODUTO_KEY)
    if (alvo) sessionStorage.removeItem(VOLTAR_PRODUTO_KEY)
  } catch { return false }
  if (!alvo) return false
  await aguardarProdutos()

  for (let tentativa = 0; tentativa < 20; tentativa++) {
    await nextTick()
    const el = document.querySelector(`[data-produto-id="${CSS.escape(alvo)}"]`)
    if (el) {
      // `auto`, not `smooth`: this is a restore, not a gesture — the card
      // should already be there when the user looks, not glide in after.
      el.scrollIntoView({ block: 'center', behavior: 'auto' })
      return true
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  return false
}

function verProvenancia(_kind: ProvSlide['kind'], id: string, produtoId: string | null = null) {
  lembrarProdutoVisivel(produtoId)
  verAtividade(id)
}
/** Minhas compras → "Pagar com PIX": mesmo modal e layout do checkout, com um pedido só. */
/** "Pagar com PIX" no card: pedido aguardando pagamento, com permissão, e SEM
 *  comprovante em conferência. Comprovante enviado e ainda não recusado pelo
 *  vendedor trava o botão — a pendência é a confirmação, não o pagamento; se
 *  o vendedor recusar, o botão volta para o reenvio. */
// ── Pix pelo Open Finance (2026-10-13) ───────────────────────────────────────
function podePagarPix(c: Compra): boolean {
  if (!c.pix || c.status !== 'pending' || !podeGerenciar('compras')) return false
  const comprovante = c.pix.comprovante
  if (comprovante && !comprovante.rejeitado_em) return false
  return true
}
function reabrirPix(c: Compra) {
  if (!podePagarPix(c)) return
  checkoutCompras.value = [c]
  showCheckoutModal.value = true
}

// ── Carrinho (Phase 6) — all backed by the shared CartStore ────────────────

// The single "finalizar everything" function was replaced by the per-seller
// `finalizarVendedor` (see above) when the cart was grouped by seller.
async function copiar(text: string | null) {
  if (!text) return
  try { await navigator.clipboard.writeText(text); message.success('Código copiado') } catch { /* ignore */ }
}


// ── Pedidos / vendas ─────────────────────────────────────────────────────────
/** Silent loader for the buyer's orders — used both by the "Minhas compras" */
/** view switch and on mount (so `comprouProduto` works on the listing grid */
/** immediately, without waiting for the user to open the orders tab). */
// Sequência da última chamada: montagem + deep-link (+ troca de lente) podem
// disparar duas cargas — só a mais recente escreve em `compras`, senão a
// resposta atrasada (de outra lente) sobrescreve a certa.
let comprasSeq = 0
// Carga por período (2026-11-13): a tela pede ao servidor só os pedidos a
// partir do início do período escolhido (mais os ainda em andamento, de
// qualquer data, e o que um aviso mandou abrir). Antes vinha o histórico
// inteiro a cada abertura. `comprasDesdeCarregado`: undefined = nada carregado
// ainda; null = histórico inteiro; número = início do que foi carregado.
let comprasDesdeCarregado: number | null | undefined = undefined
// Quantos pedidos encerrados, mais antigos que o período, ficaram no servidor.
const comprasMaisAntigos = ref(0)
// Anúncios já comprados em QUALQUER data (vem do servidor na carga por
// período): libera a nota no card mesmo com a compra fora do que foi carregado.
const produtosCompradosServidor = ref<string[]>([])
/** Monta `?desde=&incluir=` das listas de pedidos; '' = histórico inteiro. */
function recortePedidosQuery(desde: number | null, expandidas: Record<string, boolean>, carregadas: Compra[]): string {
  if (desde == null) return ''
  // O pedido que um aviso mandou abrir vem sempre, mesmo fora do período.
  const incluir = Object.keys(expandidas).find((id) => expandidas[id] && !carregadas.some((c) => c.id === id))
  return `?desde=${encodeURIComponent(new Date(desde).toISOString())}${incluir ? `&incluir=${incluir}` : ''}`
}
async function loadMinhasCompras() {
  const seq = ++comprasSeq
  // Sob a lente com a compra pelo grupo desligada não há lista do grupo a mostrar.
  await carregarRecursos()
  if (seq !== comprasSeq) return
  if (compraPeloGrupoDesligada.value) { compras.value = []; comprasMaisAntigos.value = 0; loadingPedidos.value = false; return }
  loadingPedidos.value = true
  const desde = comprasFromDate.value
  try {
    const r = await api.get(`/auth/compras/minhas${recortePedidosQuery(desde, comprasExpandidas.value, compras.value)}`)
    if (seq !== comprasSeq) return
    const body = r.ok ? await r.json() : []
    // Com `desde` o servidor responde { itens, mais_antigos, produtos_comprados };
    // sem ele, a lista inteira (forma antiga).
    if (Array.isArray(body)) {
      compras.value = body
      comprasMaisAntigos.value = 0
      produtosCompradosServidor.value = []
    } else {
      compras.value = Array.isArray(body?.itens) ? body.itens : []
      comprasMaisAntigos.value = Number(body?.mais_antigos) || 0
      produtosCompradosServidor.value = Array.isArray(body?.produtos_comprados) ? body.produtos_comprados : []
    }
    if (r.ok) comprasDesdeCarregado = desde
  } finally { if (seq === comprasSeq) loadingPedidos.value = false }
  // O recorte default (7 dias) nunca pode esconder a lista inteira: quem tem
  // compras, mas nenhuma na última semana, abriria a aba num vazio que parece
  // bug, não filtro. Enquanto o usuário não mexeu no período, se a janela
  // default não contém nada — ou não contém o pedido que um deep-link mandou
  // abrir expandido — o recorte cai para "Tudo".
  // Vale também quando o que existe ficou no servidor (`comprasMaisAntigos`):
  // o período passa a "Tudo" e o watch abaixo busca o histórico inteiro.
  if (!comprasFiltro.tocado() && (compras.value.length > 0 || comprasMaisAntigos.value > 0)) {
    const visiveis = comprasVisiveis.value
    const deepLinkEscondido = Object.keys(comprasExpandidas.value).some((id) =>
      comprasExpandidas.value[id] && compras.value.some((c) => c.id === id) && !visiveis.some((c) => c.id === id))
    if (visiveis.length === 0 || deepLinkEscondido) {
      comprasPreset.value = 'all'
      comprasFromDate.value = null
      comprasToDate.value = null
    }
  }
}
// O período foi alargado para antes do que está carregado (ou para "Tudo"):
// busca de novo. Encurtar o período não busca nada, o filtro local resolve.
watch(comprasFromDate, (novo) => {
  if (comprasDesdeCarregado === undefined || comprasDesdeCarregado === null) return
  if (novo == null || novo < comprasDesdeCarregado) void loadMinhasCompras()
})
async function irMinhasCompras() {
  comprarView.value = 'compras'
  await loadMinhasCompras()
}
/** Rola até o card de um pedido em Minhas Compras (espera a lista renderizar). */
async function rolarAteCompra(compraId: string): Promise<boolean> {
  for (let tentativa = 0; tentativa < 20; tentativa++) {
    await nextTick()
    const el = document.querySelector(`[data-compra-id="${CSS.escape(compraId)}"]`)
    if (el) {
      el.scrollIntoView({ block: 'start', behavior: 'smooth' })
      return true
    }
    await new Promise((r) => setTimeout(r, 100))
  }
  return false
}
// A lista de compras muda de dona com a lente (pessoal ↔ "Compras do grupo",
// nunca união): trocar a lente dentro do Mercado recarrega.
watch(() => grupoContexto.value?.id ?? null, () => { void loadMinhasCompras() })
/**
 * Dispatcher for the Comprar sub-tab — fetches the orders list whenever the
 * user switches to "Minhas compras" so the data is fresh, otherwise just
 * flips the view. Keeps the click/load contract the old buttons had.
 */
// ── Scroll memory for the Feirinha shelf ────────────────────────────────────
// The tabs swap the rendered branch inside the shared #app-scroll container, so
// coming back to Feirinha inherits whatever offset the other tab left behind —
// in practice the top. Remember where the shelf was and put it back, so a
// detour into Compras or the Vender side doesn't cost the user their place.
//
// Mirrored into sessionStorage, not just held in memory: swiping sideways to
// Nossas Finanças is a ROUTE change (TopMenu's gesture), which unmounts Mercado
// entirely — an in-memory offset dies with the component, so the shelf came
// back at the top. The stored copy survives that round trip.
const SCROLL_FEIRINHA_KEY = 'mercado:scrollFeirinha'

function lerScrollFeirinha(): number {
  try {
    const raw = sessionStorage.getItem(SCROLL_FEIRINHA_KEY)
    const n = raw ? Number(raw) : 0
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch { return 0 }
}

let scrollFeirinha = lerScrollFeirinha()

function guardarScrollFeirinha() {
  // Guarded on the *current* view, so calling this before a switch only records
  // an offset that actually belongs to the shelf.
  if (modo.value === 'comprar' && comprarView.value === 'produtos') {
    scrollFeirinha = appScrollEl()?.scrollTop ?? 0
    try { sessionStorage.setItem(SCROLL_FEIRINHA_KEY, String(scrollFeirinha)) } catch { /* non-fatal */ }
  }
}

async function restaurarScrollFeirinha() {
  // Only meaningful on the shelf itself. The tab handlers call this straight
  // after selecting it; on mount it keeps us from scrolling some other sub-view
  // to the shelf's offset.
  if (modo.value !== 'comprar' || comprarView.value !== 'produtos') return
  const alvo = scrollFeirinha
  if (alvo <= 0) return
  await aguardarProdutos()
  if (modo.value !== 'comprar' || comprarView.value !== 'produtos') return
  // Poll until the container can actually hold the offset: the branch has to
  // render and its cards have to lay out (images decoding change heights)
  // before the scroll height is big enough to accept it. Assigning too early
  // silently clamps to the bottom of a half-built list.
  for (let tentativa = 0; tentativa < 20; tentativa++) {
    await nextTick()
    const el = appScrollEl()
    if (el && el.scrollHeight - el.clientHeight >= alvo) {
      el.scrollTop = alvo
      return
    }
    await new Promise((r) => setTimeout(r, 50))
  }
}

function onComprarViewChange(name: string | number) {
  const v = String(name) as 'produtos' | 'compras'
  guardarScrollFeirinha()
  if (v === 'compras') irMinhasCompras()
  else { comprarView.value = v; void loadProdutos(); void restaurarScrollFeirinha() }
  pushTabHistory()
}
/**
 * Toda aba, ao ser selecionada, mostra dados buscados agora — nunca o que
 * ficou de uma visita anterior (uma venda paga enquanto a pessoa estava em
 * Produtos, uma entrega dada baixa por outro membro…). Os handlers acima já
 * buscam na troca; este recarrega a aba ATUAL, para (a) o botão Comprar /
 * Vender de baixo, que pode cair numa sub-aba lembrada que não é a padrão,
 * e (b) o toque na aba que já está aberta — o n-tabs não emite update:value
 * nesse caso, então ouvimos o clique nativo na faixa.
 */
function recarregarAbaAtual() {
  if (modo.value === 'comprar') {
    if (comprarView.value === 'compras') void loadMinhasCompras()
    else void loadProdutos()
    return
  }
  const v = venderView.value
  if (v === 'vendas') void irMinhasVendas()
  else if (v === 'aprovar') void irAprovarAnuncios()
  else if (v === 'entregas') irEntregas()
  else if (v === 'entregas-historico') irHistoricoEntregas()
  else void irMeusAnuncios()
}
function onSubTabClick(ev: MouseEvent) {
  const tab = (ev.target as HTMLElement | null)?.closest<HTMLElement>('.n-tabs-tab')
  if (!tab) return
  const nome = tab.dataset.name
  // Fase de captura: lemos a aba ANTES de o n-tabs trocar — senão, na troca,
  // a "atual" já seria a nova e a lista seria buscada duas vezes.
  const atual = modo.value === 'comprar' ? comprarView.value : venderView.value
  // Aba diferente: o update:value do n-tabs cuida (e busca).
  if (nome !== atual) return
  recarregarAbaAtual()
}
/**
 * Same shape for the Vender sub-tab. Both `irMeusAnuncios` and `irMinhasVendas`
 * already set the view and fetch their respective list, so we just dispatch.
 */
function onVenderViewChange(name: string | number) {
  const v = String(name) as 'anuncios' | 'vendas' | 'aprovar' | 'entregas' | 'entregas-historico'
  if (v === 'vendas') irMinhasVendas()
  else if (v === 'aprovar') irAprovarAnuncios()
  else if (v === 'entregas') irEntregas()
  else if (v === 'entregas-historico') irHistoricoEntregas()
  else irMeusAnuncios()
  pushTabHistory()
}
// Mesmo desenho de Compras feitas: o que foi carregado, quantas vendas
// encerradas mais antigas ficaram no servidor, e a data da primeira venda de
// todas (o CSV "desde o começo" precisa dela).
// Minhas Vendas, lente pessoal (2026-11-19): as vendas de grupo não vêm na
// lista pessoal (o servidor separa), então o que a pessoa tem para colher num
// grupo chega por um endpoint à parte e vira um aviso por grupo, com o nome,
// que troca a lente e abre as Nossas Vendas dele.
const pendenciasColheitaDeGrupo = ref<{ grupo_id: string; nome: string; colher: number; aguardando: number }[]>([])
async function carregarPendenciasColheitaDeGrupo() {
  if (grupoContexto.value) { pendenciasColheitaDeGrupo.value = []; return }
  try {
    const r = await api.get('/auth/compras/vendas/pendencias-grupos')
    const body = r.ok ? await r.json() : []
    pendenciasColheitaDeGrupo.value = Array.isArray(body) ? body : []
  } catch { pendenciasColheitaDeGrupo.value = [] }
}
function verColheitaDoGrupo(grupoId: string) {
  abrirNaLente(router, '/mercado?aba=vendas', grupoId)
}
let vendasDesdeCarregado: number | null | undefined = undefined
const vendasMaisAntigas = ref(0)
const vendasPrimeiraEm = ref<number | null>(null)
async function irMinhasVendas() {
  venderView.value = 'vendas'
  loadingPedidos.value = true
  void carregarPendenciasColheitaDeGrupo()
  // Carga por período, como em Compras feitas (ver loadMinhasCompras).
  const desde = vendasFromDate.value
  try {
    const r = await api.get(`/auth/compras/vendas${recortePedidosQuery(desde, vendasExpandidas.value, vendas.value)}`)
    const body = r.ok ? await r.json() : []
    if (Array.isArray(body)) {
      vendas.value = body
      vendasMaisAntigas.value = 0
      vendasPrimeiraEm.value = null
    } else {
      vendas.value = Array.isArray(body?.itens) ? body.itens : []
      vendasMaisAntigas.value = Number(body?.mais_antigos) || 0
      const t = body?.primeira_em ? new Date(body.primeira_em).getTime() : NaN
      vendasPrimeiraEm.value = Number.isFinite(t) ? t : null
    }
    if (r.ok) vendasDesdeCarregado = desde
  }
  finally { loadingPedidos.value = false }
  // O recorte default (7 dias) nunca pode esconder a lista inteira: quem tem
  // vendas, mas nenhuma na última semana, abriria a aba num vazio que parece
  // bug, não filtro. Enquanto o usuário não mexeu no período, se a janela
  // default não contém nada — ou não contém o pedido que um deep-link de
  // notificação mandou abrir expandido — o recorte cai para "Tudo".
  if (!vendasFiltro.tocado() && (vendas.value.length > 0 || vendasMaisAntigas.value > 0)) {
    const visiveis = vendasPeriodo.value
    const deepLinkEscondido = Object.keys(vendasExpandidas.value).some((id) =>
      vendasExpandidas.value[id] && vendas.value.some((c) => c.id === id) && !visiveis.some((c) => c.id === id))
    if (visiveis.length === 0 || deepLinkEscondido) {
      vendasPreset.value = 'all'
      vendasFromDate.value = null
      vendasToDate.value = null
    }
  }
}

// ── Convite de web push (avisos de comprovante) ─────────────────────────────
// A permissão é pedida AQUI, num gesto, e não no boot do app: pedido fora de
// gesto vira bloqueio permanente do navegador. O convite mora em Vendas
// feitas porque é onde o valor é autoevidente — quem olha vendas quer saber
// de comprovantes.
const CONVITE_PUSH_DISPENSADO = 'mercado:convitePushDispensado'
const pushPermissaoAtual = ref(pushPermissao())
const convitePushDispensado = ref((() => {
  try { return sessionStorage.getItem(CONVITE_PUSH_DISPENSADO) === '1' } catch { return false }
})())
const ativandoPush = ref(false)
const mostrarConvitePush = computed(() =>
  pushPermissaoAtual.value === 'default' && !convitePushDispensado.value && vendas.value.length > 0)

const mostrarConvitePushCompras = computed(() =>
  pushPermissaoAtual.value === 'default' && !convitePushDispensado.value && compras.value.length > 0)

async function onAtivarPush(de: 'vendas' | 'compras') {
  ativandoPush.value = true
  try {
    const r = await ativarPush()
    pushPermissaoAtual.value = pushPermissao()
    if (r === 'ok') message.success(de === 'compras'
      ? 'Avisos ativados — você fica sabendo na hora quando a sua compra andar.'
      : 'Avisos ativados — você fica sabendo na hora que um comprovante chegar.')
    else if (r === 'negado') message.warning('Permissão negada pelo navegador — para reativar, use as configurações do site.')
    else message.error('Não foi possível ativar os avisos agora.')
  } finally { ativandoPush.value = false }
}

function dispensarConvitePush() {
  convitePushDispensado.value = true
  try { sessionStorage.setItem(CONVITE_PUSH_DISPENSADO, '1') } catch { /* sem storage, volta a oferecer */ }
}

// ── Modal "Ative as notificações" ao terminar a compra (2026-11-23) ─────────
// O momento em que o aviso mais vale: a pessoa acabou de pagar e daqui em
// diante só espera. Abre a cada compra terminada enquanto a permissão estiver
// por decidir — inclusive depois de um "Agora não" no convite da lista, que é
// outro momento. "Agora não" aqui cala também o convite da lista, que está
// logo atrás do modal, até o fim da sessão.
const showAtivarNotificacoes = ref(false)
useBackButtonClose(showAtivarNotificacoes)
function oferecerNotificacoesDaCompra() {
  pushPermissaoAtual.value = pushPermissao()
  if (pushPermissaoAtual.value === 'default') showAtivarNotificacoes.value = true
}
async function ativarNotificacoesDoModal() {
  await onAtivarPush('compras')
  showAtivarNotificacoes.value = false
}
function recusarNotificacoesDoModal() {
  showAtivarNotificacoes.value = false
  dispensarConvitePush()
}
// ── Cancelar pedido (Minhas Compras) ────────────────────────────────────────
// Cancelar libera o estoque reservado e encerra o pedido, então passa por uma
// confirmação — mesmo padrão dos outros confirms do view. Ref nullable
// bridgeada para um boolean writable para o Back do celular fechar o modal.
const compraToCancel = ref<Compra | null>(null)
const cancelandoCompra = ref(false)
const cancelMotivo = ref<'desistencia' | 'outro'>('desistencia')
const cancelNota = ref('')
const compraCancelOpen = computed<boolean>({
  get: () => compraToCancel.value !== null,
  set: (v) => { if (!v) compraToCancel.value = null },
})
useBackButtonClose(compraCancelOpen)

function cancelar(c: Compra) {
  compraToCancel.value = c
}

async function confirmarCancelamento() {
  const c = compraToCancel.value
  if (!c || cancelandoCompra.value) return
  cancelandoCompra.value = true
  try {
    const r = await api.post(`/auth/compras/${c.id}/cancelar`, {
      motivo: cancelMotivo.value,
      nota: cancelMotivo.value === 'outro' ? cancelNota.value.trim() : null,
    })
    if (r.ok) {
      message.success('Pedido cancelado')
      compraToCancel.value = null
      cancelMotivo.value = 'desistencia'
      cancelNota.value = ''
      irMinhasCompras()
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível cancelar')
    }
  } catch { message.error('Erro de conexão') }
  finally { cancelandoCompra.value = false }
}
// ── Cancelar venda não paga (Vendas feitas) ─────────────────────────────────
// Mesmo POST do comprador; o servidor reconhece o lado vendedor e avisa o
// comprador com o motivo. Só aparece em 'pending' — pago já é Reembolsar.
const vendaToCancel = ref<Compra | null>(null)
const cancelandoVenda = ref(false)
const vendaCancelMotivo = ref<'sem_estoque' | 'outro'>('sem_estoque')
const vendaCancelNota = ref('')
const vendaCancelOpen = computed<boolean>({
  get: () => vendaToCancel.value !== null,
  set: (v) => { if (!v) vendaToCancel.value = null },
})
useBackButtonClose(vendaCancelOpen)

function cancelarVenda(c: Compra) {
  if (acaoVendaPendente.value) return
  vendaToCancel.value = c
}

async function confirmarCancelamentoVenda() {
  const c = vendaToCancel.value
  if (!c || cancelandoVenda.value) return
  cancelandoVenda.value = true
  try {
    const r = await api.post(`/auth/compras/${c.id}/cancelar`, {
      motivo: vendaCancelMotivo.value,
      nota: vendaCancelMotivo.value === 'outro' ? vendaCancelNota.value.trim() : null,
    })
    if (r.ok) {
      message.success('Pedido cancelado — estoque liberado')
      vendaToCancel.value = null
      vendaCancelMotivo.value = 'sem_estoque'
      vendaCancelNota.value = ''
      await irMinhasVendas()
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível cancelar')
    }
  } catch { message.error('Erro de conexão') }
  finally { cancelandoVenda.value = false }
}
// ── "Não recebi" confirm modal ─────────────────────────────────────────────
// The buyer's "Não recebi" button is destructive in tone (the seller gets a
// notification + the order shows a dispute tag), so we route it through a
// confirm dialog instead of POSTing on first tap. `compraNaoRecebi` is null
// when the modal is closed; `enviandoNaoRecebi` disables the confirm button
// during the in-flight POST so a fast double-tap can't double-report.
const compraNaoRecebi = ref<Compra | null>(null)
const enviandoNaoRecebi = ref(false)
// Mobile/system back closes the "Não recebi" confirmation dialog.
const compraNaoRecebiOpen = computed<boolean>({
  get: () => compraNaoRecebi.value !== null,
  set: (v) => { if (!v) compraNaoRecebi.value = null },
})
useBackButtonClose(compraNaoRecebiOpen)

/** Returns true if any item in the order has been flagged by the buyer. */
/** Form da nota (anexar/trocar) aberto por venda — o checkbox "Nota fiscal"
 *  da fileira do workflow é quem liga/desliga. */
const notaVendaAberta = ref<Record<string, boolean>>({})
/** O bloco 🧾 (e o checkbox) aparecem nesta venda? Mesma regra de antes. */
function mostraNotaFiscalVendedor(c: Compra): boolean {
  return !!c.nota_fiscal && ['pago', 'separado', 'conferido', 'entregue'].includes(c.status)
    && (c.nota_fiscal.exigida || c.nota_fiscal.anexada || c.nota_fiscal.vendedor_perfil_fiscal !== 'nao_contribuinte')
}
/** A nota vem ANTES de "Separado" na fileira. Quando é EXIGIDA (critério
 *  legal do servidor: Correios, comprador CNPJ, perfil obrigado, pedido do
 *  comprador) e ainda não anexada, o passo mostra o aviso — mas NÃO trava
 *  (2026-09-26: aviso sem trava; a plataforma informa, o vendedor responde). */
function notaPendente(c: Compra): boolean {
  return mostraNotaFiscalVendedor(c) && !!c.nota_fiscal?.exigida && !c.nota_fiscal?.anexada
}

function temNaoEntregue(c: Compra): boolean {
  return (c.itens ?? []).some((i) => i.nao_entregue)
}

function naoRecebi(c: Compra) {
  compraNaoRecebi.value = c
}
function cancelarNaoRecebi() {
  compraNaoRecebi.value = null
}
async function confirmarNaoRecebi() {
  const c = compraNaoRecebi.value
  if (!c) return
  // "Não recebi" reports the whole *batch*, so flag every item still unflagged.
  // Reporting only the first item (as before) made the seller see a single line
  // marked instead of the batch as "Comprador não recebeu".
  const itens = (c.itens ?? []).filter((i) => !i.nao_entregue)
  if (itens.length === 0) { compraNaoRecebi.value = null; return }
  enviandoNaoRecebi.value = true
  try {
    const results = await Promise.all(
      itens.map((item) =>
        api.post(`/auth/compras/${c.id}/itens/${item.id}/nao-entregue`, { note: 'Não recebido' }),
      ),
    )
    if (results.every((r) => r.ok)) {
      message.success('Reportado ao vendedor')
    } else {
      message.warning('Alguns itens não puderam ser reportados')
    }
    compraNaoRecebi.value = null
    irMinhasCompras()
  } finally { enviandoNaoRecebi.value = false }
}
// ── Minhas vendas — tick row + audit modal + status filter ─────────────────
// `acaoVendaPendente` tracks the in-flight compra id so the tick row can
// disable all its checkboxes during the POST (prevents a fast double-tap
// from ticking *the next step* before the list has refetched). Used by the
// `:disabled` binding on each `n-checkbox` in the workflow row.
const acaoVendaPendente = ref<string | null>(null)

/**
 * Ordered workflow steps the seller can tick through. Order is the same as
 * the backend transitions (`pago → separado → conferido → entregue`),
 * which `isStepDone` / `isStepActionable` use to decide what's checked vs
 * what's the next clickable box. `key` is the *status the step represents*;
 * `action` is the verb the backend route expects.
 */
const workflowSteps = [
  { key: 'pago' as const,       label: 'Pago',      action: null },
  { key: 'separado' as const,   label: 'Separado',  action: 'separar' as const },
  { key: 'conferido' as const,  label: 'Conferido', action: 'conferir' as const },
  { key: 'entregue' as const,   label: 'Entregue',  action: 'entregar' as const },
]
type WorkflowKey = typeof workflowSteps[number]['key']
type WorkflowAction = Exclude<typeof workflowSteps[number]['action'], null>

const statusOrder: Record<string, number> = { pago: 1, separado: 2, conferido: 3, entregue: 4 }
/** True if `c` is already at this step or beyond — checks the box + disables it. */
function isStepDone(c: Compra, step: WorkflowKey): boolean {
  return (statusOrder[c.status] ?? 0) >= (statusOrder[step] ?? 0)
}
/** True if this step is *next* and the seller can click it now. `pago` is */
/** never actionable (the PIX webhook owns it). */
function isStepActionable(c: Compra, step: WorkflowKey): boolean {
  if (step === 'pago') return false
  // A nota fiscal (quando exigida) fica logo antes de "Separado" na fileira
  // como aviso; desde 2026-09-26 ela não trava o passo.
  const curr = statusOrder[c.status] ?? 0
  const want = statusOrder[step] ?? 0
  return want === curr + 1
}

// A pending workflow change awaiting confirmation in the modal — either a
// forward step (separar/conferir/entregar) or an undo of the current step.
type PendingWorkflow =
  | { kind: 'forward'; compra: Compra; action: WorkflowAction; label: string }
  | { kind: 'undo'; compra: Compra; fromLabel: string; toLabel: string }
const workflowPrompt = ref<PendingWorkflow | null>(null)
// Show flag separado do payload — mesmo padrão do confirmarPagShow: a saída
// do diálogo anima com título/conteúdo intactos em vez de um casco vazio.
const workflowShow = ref(false)
// Mobile/system back closes the Vendas-feitas workflow confirmation dialog
// (advance / undo a sale's status) instead of leaving Mercado.
const workflowPromptOpen = computed<boolean>({
  get: () => workflowShow.value,
  set: (v) => { if (!v) workflowShow.value = false },
})
useBackButtonClose(workflowPromptOpen)

// Statuses a seller can undo. `entregue` never: it stamps the payout clock
// and the CDC window — mistakes after delivery go through devolução / "não
// recebi". `pago` undoes only for manual baixas (server enforces: a webhook
// payment belongs to the PSP).
const STATUS_REVERTIVEL = ['pago', 'separado', 'conferido']
function podeDesfazer(c: Compra): boolean { return STATUS_REVERTIVEL.includes(c.status) }
function labelDoStatus(s: string, despacho = false): string { return s === 'pending' ? 'Aguardando pagamento' : s === 'entregue' && despacho ? 'Postado' : (workflowSteps.find((w) => w.key === s)?.label ?? s) }
function statusAnterior(s: string): string {
  const order = ['pending', 'pago', 'separado', 'conferido', 'entregue']
  const i = order.indexOf(s)
  return i > 0 ? (order[i - 1] ?? s) : s
}

/** Only the current (latest) step is uncheckable, to undo it; earlier steps
 *  stay locked. `pago` is undoable only when the seller confirmed it by hand
 *  (modo manual) — a webhook payment is the PSP's. Drives `:disabled`. */
function isStepUndoable(c: Compra, step: WorkflowKey): boolean {
  if (!podeDesfazer(c) || c.status !== step) return false
  if (step === 'pago') return compraManual(c)
  return true
}

// ── "Entregue" sai daqui: vai para Entregas pendentes ───────────────────────
// A entrega tem dados próprios (rastreio, recibo dos Correios, valor pago no
// balcão, quem entregou) e permissão própria (eixo de entregas). Marcar pelo
// checkbox de Vendas pulava tudo isso; agora o toque explica e leva para lá.
const showIrEntregasModal = ref(false)
const irEntregasCompra = ref<Compra | null>(null)
useBackButtonClose(showIrEntregasModal)
function abrirIrEntregasModal(c: Compra) {
  if (acaoVendaPendente.value) return
  irEntregasCompra.value = c
  showIrEntregasModal.value = true
}
function irParaEntregasPendentes() {
  showIrEntregasModal.value = false
  irEntregas()
}
/** Checkbox tick on the next step → ask before advancing. */
function pedirAvanco(c: Compra, step: typeof workflowSteps[number]) {
  if (acaoVendaPendente.value || !step.action || !isStepActionable(c, step.key)) return
  // D117: despacho só fecha com a etiqueta do Melhor Envio (gerada na fila de Entregas).
  if (step.action === 'entregar' && c.frete?.metodo === 'correios' && !c.frete.etiqueta && c.frete.balcao !== true) {
    message.warning('Gere a etiqueta pelo Melhor Envio, na fila de Entregas, antes de registrar o despacho.')
    return
  }
  workflowPrompt.value = { kind: 'forward', compra: c, action: step.action, label: step.label }
  custoCorreiosWorkflow.value = null
  custoPagoPorWorkflow.value = null
  rastreioWorkflow.value = ''

  conferirFotoId.value = null
  conferirFotoPreview.value = null
  workflowShow.value = true
}

// ── Foto da conferência ─────────────────────────────────────────────────────
// Na etapa "Conferido" o vendedor pode fotografar o pedido como ele sai para
// entrega. A foto fica presa ao evento append-only do workflow e aparece para
// os dois lados — registro do estado real da mercadoria contra disputas com
// fotos adulteradas por IA ("chegou impróprio para consumo"). Upload no ato da
// escolha (mesmo padrão das fotos de anúncio); confirmar só envia o id.
const conferirFotoId = ref<string | null>(null)
const conferirFotoPreview = ref<string | null>(null)
const conferirFotoUploading = ref(false)
/** Sobe uma foto para /imagens (reduzida no navegador) e devolve id + URL; avisa o erro e devolve null. */
async function enviarFotoDoPedido(original: File): Promise<{ id: string; url: string } | null> {
  try {
    // Reduz no navegador antes de enviar: economiza dados do celular. O
    // servidor aceita até 10 MB e guarda a foto normalizada (1600 px, JPEG 80).
    let file: File
    try { file = await comprimirParaUpload(original) }
    catch (e) { message.error(`Não deu para preparar a imagem: ${e instanceof Error ? e.message : 'erro desconhecido'}`); return null }
    const form = new FormData()
    form.append('file', file, file.name)
    const di = getDeviceInfo()
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authStore.sessionToken}`,
        'x-device-info': JSON.stringify({
          user_agent: di.user_agent, device_type: di.device_type, screen_resolution: di.screen_resolution,
          screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
        }),
      },
      body: form,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.imagem?.id) { message.error(data?.error ?? 'Falha ao enviar a foto'); return null }
    return { id: data.imagem.id, url: data.imagem.imagem_url ?? '' }
  } catch { message.error('Erro ao enviar a foto'); return null }
}
async function onPickConferirFoto(e: Event) {
  const input = e.target as HTMLInputElement
  const original = input.files?.[0]
  if (!original) return
  // Preview grande antes de subir, igual aos comprovantes (2026-11-21): a
  // pessoa vê a foto, pode abrir em tela cheia e só então confirma.
  if (!(await confirmarArquivo(original, { titulo: 'Usar esta foto do pedido?', confirmar: 'É esta, usar' }))) { input.value = ''; return }
  conferirFotoUploading.value = true
  try {
    const foto = await enviarFotoDoPedido(original)
    if (!foto) return
    conferirFotoId.value = foto.id
    conferirFotoPreview.value = foto.url
  } finally { conferirFotoUploading.value = false; input.value = '' }
}

// ── Devolução recebida (2026-11-19) ─────────────────────────────────────────
// Arrependimento com o produto já entregue: quem vende registra que ele
// voltou (foi buscar, ou quem comprou trouxe/postou). Anotação na história do
// pedido, com foto obrigatória; não mexe no status nem no reembolso.
type DevolucaoRecebida = { at: string | null; por: UserRef | null; nota: string | null; imagem_url: string | null }
function devolucaoRecebidaDe(c: Compra): DevolucaoRecebida | null {
  const e = (c.eventos ?? []).find((ev) => ev.acao === 'devolucao_recebida')
  return e ? { at: e.at ?? null, por: e.por ?? null, nota: e.nota ?? null, imagem_url: e.imagem_url ?? null } : null
}
/** Só pedido que chegou a ser entregue e está em devolução (ou já reembolsado por ela). */
function podeRegistrarDevolucaoRecebida(c: Compra): boolean {
  if (!['devolucao_solicitada', 'reembolsado'].includes(c.status) && !((c.devolucao?.devolvido_valor ?? 0) > 0)) return false
  const evs = c.eventos ?? []
  return evs.some((e) => e.acao === 'entregar') && evs.some((e) => e.acao === 'solicitar_devolucao')
}
const showDevolucaoRecebida = ref(false)
const devolucaoRecebidaCompra = ref<Compra | null>(null)
const devolucaoFotoId = ref<string | null>(null)
const devolucaoFotoPreview = ref<string | null>(null)
const devolucaoFotoUploading = ref(false)
const devolucaoVoltaAVenda = ref<boolean | null>(null)
const devolucaoObservacao = ref('')
const devolucaoRecebidaBusy = ref(false)
useBackButtonClose(showDevolucaoRecebida)
function abrirDevolucaoRecebida(c: Compra) {
  devolucaoRecebidaCompra.value = c
  devolucaoFotoId.value = null
  devolucaoFotoPreview.value = null
  devolucaoVoltaAVenda.value = null
  devolucaoObservacao.value = ''
  showDevolucaoRecebida.value = true
}
async function onPickDevolucaoFoto(e: Event) {
  const input = e.target as HTMLInputElement
  const original = input.files?.[0]
  if (!original) return
  if (!(await confirmarArquivo(original, { titulo: 'Usar esta foto do produto devolvido?', confirmar: 'É esta, usar' }))) { input.value = ''; return }
  devolucaoFotoUploading.value = true
  try {
    const foto = await enviarFotoDoPedido(original)
    if (!foto) return
    devolucaoFotoId.value = foto.id
    devolucaoFotoPreview.value = foto.url
  } finally { devolucaoFotoUploading.value = false; input.value = '' }
}
async function confirmarDevolucaoRecebida() {
  const c = devolucaoRecebidaCompra.value
  if (!c || devolucaoRecebidaBusy.value || !devolucaoFotoId.value || devolucaoVoltaAVenda.value === null) return
  devolucaoRecebidaBusy.value = true
  try {
    const r = await api.post(`/auth/compras/${c.id}/devolucao-recebida`, {
      imagem_id: devolucaoFotoId.value,
      volta_a_venda: devolucaoVoltaAVenda.value,
      observacao: devolucaoObservacao.value.trim() || null,
    })
    if (r.ok) {
      message.success('Registrado. Quem comprou foi avisado.')
      showDevolucaoRecebida.value = false
      irMinhasVendas()
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.details?.[0] ?? body?.error ?? 'Não foi possível registrar')
    }
  } catch { message.error('Erro de conexão') }
  finally { devolucaoRecebidaBusy.value = false }
}
function removerConferirFoto() {
  conferirFotoId.value = null
  conferirFotoPreview.value = null
}
// Baixa de entrega correios = postagem: o modal pede o valor pago no balcão
// antes de confirmar — vira o card de Frete do Gastos.
const custoCorreiosWorkflow = ref<number | null>(null)
// Venda de grupo pelos Correios: quem pagou a postagem (obrigatório).
const custoPagoPorWorkflow = ref<'membro' | 'grupo' | null>(null)
// Código de rastreio (obrigatório no correios) — só letras e números, até 30,
// a mesma regra do servidor; a validação inline evita o 400 depois do toque.
const RASTREIO_RE = /^[A-Za-z0-9]{1,30}$/
const rastreioWorkflow = ref('')
const rastreioWorkflowOk = computed(() => RASTREIO_RE.test(rastreioWorkflow.value.trim()))
// Recibo da postagem em upload (FreteComprovanteBotao, nos dois confirms):
// segura o "Confirmar" até o arquivo estar preso ao pedido.
const freteComprovanteUploading = ref(false)
const workflowPrecisaCustoCorreios = computed(() =>
  workflowPrompt.value?.kind === 'forward' &&
  workflowPrompt.value.action === 'entregar' &&
  workflowPrompt.value.compra.frete?.metodo === 'correios' &&
  // Com etiqueta do Melhor Envio, rastreio e valor vêm dela (sem recibo).
  !workflowPrompt.value.compra.frete?.etiqueta &&
  // D117: a postagem digitada só vale para pedido antigo ou compra de grupo.
  workflowPrompt.value.compra.frete?.balcao === true,
)
/** Unchecking the current step → ask before stepping the status back one. */
function pedirDesfazer(c: Compra) {
  if (acaoVendaPendente.value || !podeDesfazer(c)) return
  workflowPrompt.value = { kind: 'undo', compra: c, fromLabel: labelDoStatus(c.status, ehDespacho(c)), toLabel: labelDoStatus(statusAnterior(c.status), ehDespacho(c)) }
  workflowShow.value = true
}
function cancelarWorkflow() { workflowShow.value = false }

// ── Status de pedidos do modo manual (Compras E Vendas feitas) ──────────────
// A jornada real do Pix manual é a mesma para os dois lados: aguardando
// comprovante → comprovante enviado/recebido → pagamento confirmado. O passo
// do meio muda de verbo conforme o lado (2026-10-11): o comprador vê
// "comprovante enviado", o vendedor vê "comprovante recebido".
function compraManual(c: Compra): boolean {
  return (c.pix as any)?.split?.modo === 'manual' || pagamentoManual.value
}
function compraStatusLabel(c: Compra, lado: 'comprador' | 'vendedor' = 'comprador'): string {
  if (compraManual(c)) {
    if (c.status === 'pending') {
      if (!c.pix?.comprovante) return 'aguardando comprovante'
      return lado === 'vendedor' ? 'comprovante recebido' : 'comprovante enviado'
    }
    if (c.status === 'pago') return 'pagamento confirmado'
  }
  return statusLabel(c.status, ehDespacho(c))
}
function compraStatusType(c: Compra): 'success' | 'warning' | 'error' | 'info' | 'default' {
  if (compraManual(c) && c.status === 'pending' && c.pix?.comprovante) return 'info'
  return statusType(c.status)
}
/** Card de Minhas Compras: sem tag azul (azul é cor de ação na tela) — o que
 *  seria azul ("comprovante enviado") sai verde. Vendas feitas mantém o azul. */
function compraStatusTypeComprador(c: Compra): 'success' | 'warning' | 'error' | 'default' {
  const t = compraStatusType(c)
  return t === 'info' ? 'success' : t
}

// ── Baixa manual do pagamento (modo PAGAMENTO_MANUAL) ───────────────────────
// O comprador pagou direto na chave do vendedor e mandou o comprovante por
// fora; aqui o vendedor confirma o que conferiu no extrato. Confirmação em
// modal, como nos passos do workflow — uma baixa errada vende estoque.
const confirmarPagCompra = ref<Compra | null>(null)
// ALT-5: na lente de um grupo, a baixa do Pix exige `financeiro / gerenciar`.
// Fora da lente é a venda pessoal: quem vende dá a baixa.
const podeMexerNaBaixa = computed(() => podeGerenciar('financeiro'))
// Show flag separado do payload: fechar derruba só o flag e o payload fica
// até a próxima abertura, então a animação de saída ainda tem o conteúdo.
// Derrubar o payload junto (:show="payload !== null") deixava um "casco"
// vazio do diálogo (título + botões, sem texto) atravessando a saída —
// parecia um segundo modal a ser dispensado.
const confirmarPagShow = ref(false)
const confirmarPagOpen = computed<boolean>({
  get: () => confirmarPagShow.value,
  set: (v) => { if (!v) confirmarPagShow.value = false },
})
useBackButtonClose(confirmarPagOpen)

// ── Recusar comprovante (D37) ────────────────────────────────────────────
const RECUSA_MOTIVOS = [
  { value: 'nao_esta_no_extrato', label: 'Não está no extrato' },
  { value: 'valor_diferente', label: 'Valor diferente' },
  { value: 'favorecido_errado', label: 'Favorecido errado' },
  { value: 'ilegivel', label: 'Ilegível' },
  { value: 'outro', label: 'Outro' },
] as const
const recusaCompra = ref<Compra | null>(null)
const recusaMotivo = ref<string>('nao_esta_no_extrato')
const recusaNota = ref('')
// D56: denunciar à moderação e/ou bloquear o comprador na mesma recusa.
const recusaDenunciar = ref(false)
const recusaBloquear = ref(false)
const recusando = ref(false)
const recusaOpen = computed({
  get: () => recusaCompra.value !== null,
  set: (v) => { if (!v) recusaCompra.value = null },
})
useBackButtonClose(recusaOpen)

function pedirRecusarComprovante(c: Compra) {
  if (acaoVendaPendente.value) return
  recusaMotivo.value = 'nao_esta_no_extrato'
  recusaNota.value = ''
  recusaDenunciar.value = false
  recusaBloquear.value = false
  recusaCompra.value = c
}

async function confirmarRecusaComprovante() {
  const c = recusaCompra.value
  const cp = c?.pix?.comprovante
  if (!c || !cp?.id || recusando.value) return
  recusando.value = true
  try {
    const r = await api.post(`/auth/compras/${c.id}/comprovante/${cp.id}/recusar`, {
      motivo: recusaMotivo.value,
      nota: recusaNota.value.trim() || null,
      denunciar: recusaDenunciar.value || recusaBloquear.value,
      bloquear: recusaBloquear.value,
    })
    const data = await r.json().catch(() => ({}))
    if (r.ok) {
      message.success(recusaBloquear.value
        ? 'Comprador bloqueado — pedidos pendentes dele cancelados, estoque devolvido e denúncia enviada à moderação'
        : recusaDenunciar.value
          ? 'Comprovante recusado e denúncia enviada à moderação'
          : 'Comprovante recusado — o comprador foi avisado')
      recusaCompra.value = null
      await irMinhasVendas()
    } else message.error(data?.error ?? 'Não foi possível recusar o comprovante')
  } catch { message.error('Erro de conexão') }
  finally { recusando.value = false }
}

function pedirConfirmarPagamento(c: Compra) {
  if (acaoVendaPendente.value) return
  confirmarPagCompra.value = c
  confirmarPagShow.value = true
}

async function confirmarPagamentoRecebido() {
  const c = confirmarPagCompra.value
  if (!c || acaoVendaPendente.value) return
  // Fecha na hora: o botão do card assume o loading (acaoVendaPendente) e o
  // modal não fica aberto sobre a lista durante o POST + refetch.
  confirmarPagShow.value = false
  acaoVendaPendente.value = c.id
  try {
    const r = await api.post(`/auth/compras/${c.id}/confirmar-pagamento`, {})
    const data = await r.json().catch(() => ({}))
    if (r.ok) { message.success('Pagamento confirmado — pedido pago'); await irMinhasVendas() }
    else message.error(data?.error ?? 'Falha ao confirmar o pagamento')
  } catch { message.error('Erro de conexão') }
  finally { acaoVendaPendente.value = null }
}

/** Runs the confirmed change — forward (separar/conferir/entregar) or undo. */
async function confirmarWorkflow() {
  const p = workflowPrompt.value
  if (!p || acaoVendaPendente.value || conferirFotoUploading.value) return
  if (workflowPrecisaCustoCorreios.value && (!rastreioWorkflowOk.value || custoCorreiosWorkflow.value == null || !p.compra.frete?.comprovante_postagem || (p.compra.grupo_vendedor && !custoPagoPorWorkflow.value))) return
  const custo = workflowPrecisaCustoCorreios.value ? custoCorreiosWorkflow.value : null
  const pagoPor = workflowPrecisaCustoCorreios.value && p.compra.grupo_vendedor ? custoPagoPorWorkflow.value : null
  const rastreio = workflowPrecisaCustoCorreios.value ? rastreioWorkflow.value.trim().toUpperCase() : null
  const fotoConferencia = p.kind === 'forward' && p.action === 'conferir' ? conferirFotoId.value : null
  workflowShow.value = false
  acaoVendaPendente.value = p.compra.id
  try {
    const url = p.kind === 'forward'
      ? `/auth/compras/${p.compra.id}/${p.action}`
      : `/auth/compras/${p.compra.id}/reverter`
    const body: Record<string, unknown> = {}
    if (custo != null) body.frete_custo_real = custo
    if (pagoPor) body.frete_custo_pago_por = pagoPor
    if (rastreio) body.rastreio = rastreio
    if (fotoConferencia) body.imagem_id = fotoConferencia
    const r = await api.post(url, body)
    if (r.ok) { message.success(p.kind === 'forward' ? 'Pedido atualizado' : 'Etapa desfeita'); await irMinhasVendas() }
    else {
      const err = await r.json().catch(() => ({}))
      message.error(err?.error ?? 'Falha ao atualizar')
    }
  } finally { acaoVendaPendente.value = null }
}

// ── Status filter chips above the vendas list ──────────────────────────────
// `null` ⇒ "Todos" (no filter). Counts are computed from the *unfiltered*
// vendas array so each chip can show e.g. "Pago (3)" — the seller sees
// where the workload is without having to click through.
const vendasStatusFiltro = ref<string | null>(null)
// 'pending' e 'comprovante' são dois baldes DISJUNTOS do mesmo status
// `pending`: sem × com comprovante anexado — o segundo é a fila de trabalho
// do vendedor no modo manual ("tem Pix esperando minha conferência").
const VENDAS_STATUS_OPTIONS: ReadonlyArray<{ label: string; value: string | null }> = [
  { label: 'Todos',                 value: null },
  // 1–5: a ordem em que uma venda caminha; o número diz "em que passo
  // estou" sem a pessoa ter que decorar a sequência.
  { label: '1. Comprovante recebido', value: 'comprovante' },
  { label: '2. Pagamento confirmado', value: 'pago' },
  { label: '3. Separado',             value: 'separado' },
  { label: '4. Conferido',            value: 'conferido' },
  { label: '5. Entregue ou postado',  value: 'entregue' },
  { label: 'Com nota fiscal',       value: 'com_nota' },
  { label: 'Sem nota fiscal',       value: 'sem_nota' },
  { label: 'Reembolsado',           value: 'reembolsado' },
  { label: 'Cancelado',             value: 'cancelado' },
  { label: 'Aguardando comprovante', value: 'pending' },
]
/** O chip de status em que esta venda cai hoje (inverso de `vendaNoFiltro`
 *  para os baldes por status; a nota é transversal e não entra). */
function chipDaVenda(c: Compra): string | null {
  const valor = c.status === 'pending' ? (c.pix?.comprovante ? 'comprovante' : 'pending') : c.status
  return VENDAS_STATUS_OPTIONS.some((o) => o.value === valor) ? valor : null
}
function vendaNoFiltro(c: Compra, valor: string): boolean {
  // Vendas que JÁ têm a nota anexada (chave e/ou arquivo), em qualquer etapa.
  if (valor === 'com_nota') return !!c.nota_fiscal?.anexada
  // Vendas em que a nota é EXIGIDA e ainda não foi anexada — a fila fiscal
  // do vendedor. Mesma regra do aviso 🧾 da fileira (`notaPendente`): só
  // pedidos vivos (pago em diante); cancelado/reembolsado não devem nota.
  if (valor === 'sem_nota') return notaPendente(c)
  if (valor === 'comprovante') return c.status === 'pending' && !!c.pix?.comprovante
  if (valor === 'pending') return c.status === 'pending' && !c.pix?.comprovante
  return c.status === valor
}
// ── Período das vendas — mesmo idioma de Minhas finanças e do histórico de
// entregas: presets + dois pickers, recorte todo no cliente sobre a lista já
// carregada. Default: últimos 7 dias (padrão do app inteiro); "Tudo" fica a
// um toque para quem procura um pedido antigo.
// Período de Vendas feitas: ver usePeriodoFiltro.
const vendasFiltro = usePeriodoFiltro()
const { preset: vendasPreset, from: vendasFromDate, to: vendasToDate, aplicar: aplicarVendasPreset, aoMudarData: onVendasDateChange } = vendasFiltro
// O período foi alargado para antes do que está carregado (ou para "Tudo"):
// busca de novo (ver irMinhasVendas). Fica aqui, depois de `vendasFromDate`
// existir.
watch(vendasFromDate, (novo) => {
  if (vendasDesdeCarregado === undefined || vendasDesdeCarregado === null) return
  if (venderView.value !== 'vendas') return
  if (novo == null || novo < vendasDesdeCarregado) void irMinhasVendas()
})
// ── CSV das vendas pagas no período do filtro ───────────────────────────────
// O servidor recorta por data de pagamento (é o que vale fiscalmente), então
// "Tudo" vira [primeira venda, hoje]. Mesmas colunas do CSV do operador, só
// que das vendas de quem exporta (ou do grupo, sob a lente).
const vendasCsvBaixando = ref(false)

// ── Resumo do ano para a declaração (2026-11-22) ────────────────────────────
// Somas por mês e do ano, pela data do PAGAMENTO (regime de caixa): a
// atividade rural e o carnê-leão pedem mês a mês; o MEI, o total do ano. Sob
// a lente são as vendas do grupo. Os anos oferecidos cobrem o prazo fiscal.
interface ResumoMes { vendas: number; produtos: number; frete: number; recebido: number; devolvidas: number; devolvido: number; liquido: number }
interface ResumoAno { ano: number; de_grupo: boolean; meses: (ResumoMes & { mes: number })[]; total: ResumoMes }
const MESES_NOME = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
const showResumoAno = ref(false)
useBackButtonClose(showResumoAno)
const resumoAnoSel = ref(new Date().getFullYear())
const resumoAnoOpcoes = computed(() => {
  const atual = new Date().getFullYear()
  return Array.from({ length: 7 }, (_, i) => ({ label: String(atual - i), value: atual - i }))
})
const resumoAno = ref<ResumoAno | null>(null)
const resumoAnoCarregando = ref(false)
const resumoAnoBaixando = ref(false)
async function carregarResumoAno() {
  resumoAnoCarregando.value = true
  try {
    const r = await api.get(`/auth/compras/vendas/resumo-fiscal?ano=${resumoAnoSel.value}`)
    const b = await r.json().catch(() => ({}))
    if (!r.ok) { resumoAno.value = null; message.error(b?.error ?? 'Falha ao carregar o resumo'); return }
    resumoAno.value = b as ResumoAno
  } catch { resumoAno.value = null; message.error('Erro de conexão') }
  finally { resumoAnoCarregando.value = false }
}
function abrirResumoAno() {
  showResumoAno.value = true
  void carregarResumoAno()
}
async function baixarResumoAno() {
  resumoAnoBaixando.value = true
  try {
    const r = await api.get(`/auth/compras/vendas/resumo-fiscal?ano=${resumoAnoSel.value}&formato=csv`)
    if (!r.ok) { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Falha ao exportar'); return }
    const url = URL.createObjectURL(await r.blob())
    const a = document.createElement('a')
    a.href = url; a.download = `resumo-vendas-${resumoAnoSel.value}.csv`; a.click()
    URL.revokeObjectURL(url)
  } catch { message.error('Erro de conexão') }
  finally { resumoAnoBaixando.value = false }
}
function isoDiaLocal(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
async function baixarVendasCsv() {
  const hoje = new Date(); hoje.setHours(0, 0, 0, 0)
  // Parte da primeira venda de todas (dita pelo servidor quando a tela só
  // carregou um período), não só das que estão na tela.
  const primeira = vendas.value.reduce((min, c) => {
    const t = new Date(c.workflow?.pago?.at ?? c.criado_em).getTime()
    return Number.isFinite(t) && t < min ? t : min
  }, Math.min(hoje.getTime(), vendasPrimeiraEm.value ?? hoje.getTime()))
  const de = isoDiaLocal(vendasFromDate.value ?? primeira)
  const ate = isoDiaLocal(vendasToDate.value ?? hoje.getTime())
  vendasCsvBaixando.value = true
  try {
    const r = await api.get(`/auth/compras/vendas.csv?de=${de}&ate=${ate}`)
    if (!r.ok) { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Falha ao exportar'); return }
    const blob = await r.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url; a.download = `vendas-${de}-a-${ate}.csv`; a.click()
    URL.revokeObjectURL(url)
  } catch { message.error('Erro de conexão') }
  finally { vendasCsvBaixando.value = false }
}
// Período primeiro: os chips de status contam sobre este recorte. A data é a
// DO PEDIDO (`criado_em`) — a mesma que o card mostra e a mesma de Minhas
// compras. Antes era a da última alteração (baixa, entrega, reembolso…): a
// operadora filtrava 27/10 e via vendas escritas "26/10" (2026-10-27).
const vendasPeriodo = computed(() => {
  const from = vendasFromDate.value
  const to = vendasToDate.value
  if (from == null && to == null) return vendas.value
  const DIA = 24 * 60 * 60 * 1000
  return vendas.value.filter((c) => {
    const t = new Date(c.criado_em).getTime()
    return (from == null || t >= from) && (to == null || t < to + DIA)
  })
})
const vendasFilterOptions = computed(() => VENDAS_STATUS_OPTIONS.map((o) => ({
  ...o,
  count: o.value == null ? vendasPeriodo.value.length : vendasPeriodo.value.filter((c) => vendaNoFiltro(c, o.value!)).length,
})))
// O recorte = período + chip de status. É sobre ele que os dois botões do
// toggle contam (pendentes × entregues) e que a lista é montada.
const vendasRecorte = computed(() => {
  if (!vendasStatusFiltro.value) return vendasPeriodo.value
  return vendasPeriodo.value.filter((c) => vendaNoFiltro(c, vendasStatusFiltro.value!))
})
// Venda PENDENTE (toggle, 2026-10-27): comprovante já enviado e a venda ainda
// não chegou ao fim — nem entregue, nem cancelada, nem reembolsada. Devolução
// solicitada conta (está esperando o reembolso).
const VENDA_ENCERRADA = new Set(['entregue', 'cancelado', 'reembolsado'])
function vendaPendente(c: Compra): boolean {
  if (VENDA_ENCERRADA.has(c.status)) return false
  if (c.status === 'pending') return !!c.pix?.comprovante
  return true
}
const vendasPendentesRecorte = computed(() => vendasRecorte.value.filter(vendaPendente))
// Qual dos dois botões está aceso — e, portanto, o que a lista mostra.
const vendasEntreguesRecorte = computed(() => vendasRecorte.value.filter((c) => c.status === 'entregue'))
// Canceladas ou reembolsadas: o terceiro botão (2026-12-07).
const vendasCanceladasRecorte = computed(() => vendasRecorte.value.filter((c) => c.status === 'cancelado' || c.status === 'reembolsado'))
// 'todas' = nenhum botão aceso (lista o recorte inteiro). Chega-se nele
// tocando de novo no botão que está aceso.
const vendasModo = ref<'todas' | 'pendentes' | 'entregues' | 'canceladas'>('pendentes')
function alternarVendasModo(modo: 'pendentes' | 'entregues' | 'canceladas') {
  vendasModo.value = vendasModo.value === modo ? 'todas' : modo
}
const vendasFiltradas = computed(() =>
  vendasModo.value === 'pendentes' ? vendasPendentesRecorte.value
    : vendasModo.value === 'entregues' ? vendasEntreguesRecorte.value
      : vendasModo.value === 'canceladas' ? vendasCanceladasRecorte.value
        : vendasRecorte.value)
// Os dois totais em dinheiro do toggle (mesmo papel do contador do
// histórico de entregas).
const somaTotais = (lista: Compra[]) => lista.reduce((s, c) => s + (c.total ?? 0), 0)
const totalVendasEntreguesRecorte = computed(() => somaTotais(vendasEntreguesRecorte.value))
const totalVendasPendentesRecorte = computed(() => somaTotais(vendasPendentesRecorte.value))
const totalVendasCanceladasRecorte = computed(() => somaTotais(vendasCanceladasRecorte.value))

// ── Audit modal — opens on row click, shows every workflow step that fired ─
const showAuditoria = ref(false)
const auditoriaCompra = ref<Compra | null>(null)
useBackButtonClose(showAuditoria)

function abrirAuditoria(c: Compra) {
  auditoriaCompra.value = c
  showAuditoria.value = true
}

/** Rows for the audit modal in chronological order. Cancelado is only */
/** included if its timestamp is set, so a healthy order doesn't show a */
/** ghost "—" row. Reembolsado isn't in workflow_at form on the backend, */
/** so we synthesise it from `c.status` + the venda's vendedor. */
const ACAO_LABEL: Record<string, string> = {
  criar: 'Pedido criado', pagar: 'Pagamento confirmado', separar: 'Separado',
  conferir: 'Conferido', entregar: 'Entregue', cancelar: 'Cancelado', reembolsar: 'Reembolsado',
  tentativa_entrega: 'Entrega não realizada',
  // Registro de diligência gravado JUNTO com o "Entregue" quando a venda pedia
  // nota fiscal e nenhuma foi anexada (compraService.entregar). Sem rótulo
  // caía no para_status e aparecia como um segundo "entregue".
  entregue_sem_nota: 'Aviso registrado: entregue sem nota fiscal anexada',
  solicitar_devolucao: 'Devolução solicitada (CDC art. 49)',
  aceitar_devolucao: 'Devolução aceita pelo vendedor',
  reembolsar_parcial: 'Devolução de parte do pedido reembolsada',
  devolucao_recebida: 'Produto devolvido recebido por quem vendeu',
  contestar_reembolso: 'Comprador contestou o reembolso (não recebeu)',
  encerrar_reembolso: 'Reembolso encerrado sem contestação no prazo',
}
const ACAO_TONE: Record<string, 'ok' | 'error' | 'muted'> = {
  criar: 'ok', pagar: 'ok', separar: 'ok', conferir: 'ok', entregar: 'ok',
  reverter: 'muted', cancelar: 'error', reembolsar: 'muted', tentativa_entrega: 'error',
  solicitar_devolucao: 'muted', aceitar_devolucao: 'ok', devolucao_recebida: 'ok', reembolsar_parcial: 'muted',
  contestar_reembolso: 'error', encerrar_reembolso: 'muted', entregue_sem_nota: 'muted',
}
const STATUS_LABEL_PT: Record<string, string> = {
  pending: 'Pendente', pago: 'Pago', separado: 'Separado', conferido: 'Conferido',
  entregue: 'Entregue', cancelado: 'Cancelado', reembolsado: 'Reembolsado',
  devolucao_solicitada: 'Devolução solicitada',
}
// The audit timeline now renders the full append-only event history (oldest →
// newest), so undos appear as their own "Desfeito" rows rather than silently
// rewinding the earlier steps.
// `paraComprador`: tira o aviso de nota fiscal ausente, que é assunto de quem
// vende — na tela de quem compra ele só parecia um "entregue" repetido.
function auditoriaRows(c: Compra, paraComprador = false): Array<{ key: string; label: string; at: string | null; por: UserRef | null; tone: 'ok' | 'error' | 'muted'; imagem_url: string | null }> {
  const evs = c.eventos ?? []
  if (evs.length === 0) {
    return [{ key: 'criado', label: 'Pedido criado', at: c.criado_em, por: c.comprador, tone: 'ok', imagem_url: null }]
  }
  const rows = evs.map((e, i) => ({
    key: `${e.acao}-${i}`,
    label: e.acao === 'reverter'
      ? `Desfeito — voltou para ${e.para_status === 'entregue' && ehDespacho(c) ? 'Postado' : (STATUS_LABEL_PT[e.para_status] ?? e.para_status)}`
      // Entrega não realizada: o motivo vai junto, é o que interessa na linha.
      : e.acao === 'tentativa_entrega'
        ? `Entrega não realizada${e.nota ? ` — ${e.nota}` : ''}`
        : e.acao === 'entregar' && ehDespacho(c)
          ? 'Postado'
          : (ACAO_LABEL[e.acao] ?? e.para_status),
    at: e.at as string | null,
    por: e.por,
    tone: (ACAO_TONE[e.acao] ?? 'ok') as 'ok' | 'error' | 'muted',
    imagem_url: e.imagem_url ?? null,
  }))
  // Reembolso por fora: comprovante e confirmação não são eventos de status,
  // mas fecham a história do pedido — entram como linhas sintéticas no fim.
  // Uma linha por comprovante do reembolso (histórico, do mais antigo ao
  // mais novo — a lista do servidor vem invertida).
  const reembolsoCps = c.reembolso?.comprovantes?.length
    ? [...c.reembolso.comprovantes].reverse()
    : (c.reembolso?.comprovante ? [c.reembolso.comprovante] : [])
  reembolsoCps.forEach((cp, i) => {
    rows.push({ key: `reembolso_comprovante-${i}`, label: i === 0 ? 'Comprovante do reembolso anexado' : 'Comprovante do reembolso reenviado', at: cp.enviado_em, por: cp.por ?? (c.grupo_vendedor ? null : c.vendedor), tone: 'muted', imagem_url: null })
  })
  if (c.reembolso?.confirmado_em && !c.reembolso.encerrado_auto) {
    rows.push({ key: 'reembolso_confirmado-0', label: 'Comprador confirmou o reembolso', at: c.reembolso.confirmado_em, por: c.comprador, tone: 'ok', imagem_url: null })
  }
  // Comprovante(s) do Pix (modo manual): o comprador envia, o vendedor confere
  // e dá a baixa. Não é evento de status, mas é o "quando" que explica a
  // espera entre "Pedido criado" e "Pagamento confirmado" — sem ele a timeline
  // sugere que o vendedor demorou. Um por envio (reenvios aparecem todos).
  const cps = [...(c.pix?.comprovantes ?? [])].reverse() // a API manda do mais recente ao mais antigo
  cps.forEach((cp, i) => {
    rows.push({ key: `comprovante_pix-${i}`, label: i === 0 ? 'Comprovante do Pix enviado' : 'Comprovante do Pix reenviado', at: cp.enviado_em, por: c.comprador, tone: 'muted', imagem_url: null })
  })
  // Ordem cronológica: as linhas sintéticas entram no lugar certo da história
  // (sort estável — empates e datas nulas mantêm a ordem de inserção).
  return (paraComprador ? rows.filter((r) => !r.key.startsWith('entregue_sem_nota-')) : rows)
    .map((r, i) => ({ r, i, t: r.at ? new Date(r.at).getTime() : NaN }))
    .sort((a, b) => (Number.isNaN(a.t) || Number.isNaN(b.t)) ? a.i - b.i : (a.t - b.t || a.i - b.i))
    .map((x) => x.r)
}
// ── Arrependimento (CDC art. 49) ────────────────────────────────────────────
// Comprador: modal "Quero devolver" (motivo opcional) → POST /devolucao.
// Vendedor: Aceitar (reembolso integral — o direito é potestativo, não há
// recusa) e, em caso de abuso claro, denunciar o comprador à moderação.
// Enquanto a devolução está em análise o repasse fica travado no servidor.
const showDevolucaoModal = ref(false)
const showDenunciaCompradorModal = ref(false)
const devolucaoTarget = ref<Compra | null>(null)
const devolucaoMotivo = ref('')
const denunciaCompradorMotivo = ref<string | null>(null)
const denunciaCompradorDetalhe = ref('')
const devolucaoBusy = ref<string | null>(null)
useBackButtonClose(showDevolucaoModal)
useBackButtonClose(showDenunciaCompradorModal)

// Devolução por item (2026-11-24): id do item → quantas unidades voltam
// (0 = não marcado). Só depois da entrega; antes dela é o pedido inteiro.
const devolucaoSel = ref<Record<string, number>>({})
const devolucaoPorItem = computed(() => devolucaoTarget.value?.status === 'entregue')
const devolucaoQtdEscolhida = computed(() => Object.values(devolucaoSel.value).reduce((s, n) => s + (n || 0), 0))
/** Com o que está marcado, o pedido inteiro volta? (aí o frete volta junto) */
const devolucaoPedidoInteiro = computed(() => {
  const c = devolucaoTarget.value
  if (!c || !c.itens.length) return false
  return c.itens.every((i) => (i.devolvido ?? 0) + (i.devolucao_pendente ?? 0) + (devolucaoSel.value[i.id] ?? 0) >= i.quantidade)
})
const devolucaoValorEscolhido = computed(() => {
  const c = devolucaoTarget.value
  if (!c) return 0
  if (devolucaoPedidoInteiro.value) return Math.round(((c.pix?.valor ?? c.total ?? 0) - (c.devolucao?.devolvido_valor ?? 0)) * 100) / 100
  return Math.round(c.itens.reduce((s, i) => s + (i.preco_unitario ?? 0) * (devolucaoSel.value[i.id] ?? 0), 0) * 100) / 100
})
function devolucaoMarcarTodos() {
  const c = devolucaoTarget.value
  if (!c) return
  devolucaoSel.value = Object.fromEntries(c.itens.map((i) => [i.id, i.pode_devolver ?? 0]))
}
function abrirDevolucao(c: Compra) {
  devolucaoTarget.value = c
  devolucaoMotivo.value = ''
  // Um item só, uma unidade só: não há o que escolher, já vem marcado.
  const devolviveis = c.itens.filter((i) => (i.pode_devolver ?? 0) > 0)
  devolucaoSel.value = devolviveis.length === 1 && (devolviveis[0].pode_devolver ?? 0) === 1 ? { [devolviveis[0].id]: 1 } : {}
  showDevolucaoModal.value = true
}
async function confirmarDevolucao() {
  const c = devolucaoTarget.value
  if (!c) return
  devolucaoBusy.value = c.id
  try {
    const itens = devolucaoPorItem.value
      ? Object.entries(devolucaoSel.value).filter(([, n]) => n > 0).map(([compra_produto_id, quantidade]) => ({ compra_produto_id, quantidade }))
      : null
    if (devolucaoPorItem.value && !itens?.length) { message.warning('Marque ao menos um item para devolver'); return }
    const r = await api.post(`/auth/compras/${c.id}/devolucao`, { motivo: devolucaoMotivo.value.trim() || null, ...(itens ? { itens } : {}) })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Falha ao solicitar devolução'); return }
    message.success('Devolução solicitada — combine a entrega de volta pelo chat.')
    showDevolucaoModal.value = false
    await loadMinhasCompras()
  } catch { message.error('Erro de conexão') }
  finally { devolucaoBusy.value = null }
}


function abrirDenunciaComprador(c: Compra) {
  devolucaoTarget.value = c
  denunciaCompradorMotivo.value = null
  denunciaCompradorDetalhe.value = ''
  showDenunciaCompradorModal.value = true
}
async function confirmarDenunciaComprador() {
  const c = devolucaoTarget.value
  const compradorId = c?.comprador?.id
  if (!c || !compradorId || !denunciaCompradorMotivo.value) return
  devolucaoBusy.value = c.id
  try {
    const r = await api.post(`/auth/usuarios/${compradorId}/denuncias`, {
      motivo: denunciaCompradorMotivo.value,
      detalhe: `[${c.status === 'devolucao_solicitada' ? 'Devolução do pedido' : 'Pedido'} ${c.id.slice(0, 8)}] ${denunciaCompradorDetalhe.value.trim()}`.trim(),
      // D56: a moderação abre o pedido e os comprovantes direto da fila.
      compra_id: c.id,
    })
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(data?.error ?? 'Falha ao enviar denúncia'); return }
    message.success('Denúncia enviada — a moderação vai analisar a conta do comprador.')
    showDenunciaCompradorModal.value = false
  } catch { message.error('Erro de conexão') }
  finally { devolucaoBusy.value = null }
}

/** Vendedor anexou o comprovante do reembolso — reflete no card sem recarregar
 *  (reenviar zera a confirmação do comprador, igual ao servidor). */
/** Substitui o pedido nas listas (compras e vendas) pelo DTO devolvido pelo servidor. */
function aplicarCompraAtualizada(nova: Compra | null | undefined) {
  if (!nova?.id) return
  for (const lista of [compras, vendas]) {
    const i = lista.value.findIndex((x) => x.id === nova.id)
    if (i >= 0) lista.value.splice(i, 1, nova)
  }
}

function onReembolsoComprovanteAnexado(c: Compra, cp: FreteComprovante) {
  // Nova rodada: zera confirmação E contestação (igual ao servidor). O
  // histórico cresce — o comprovante anterior continua visível.
  const anteriores = c.reembolso?.comprovantes?.length
    ? c.reembolso.comprovantes
    : (c.reembolso?.comprovante ? [c.reembolso.comprovante] : [])
  c.reembolso = { comprovante: cp, comprovantes: [cp, ...anteriores], confirmado_em: null, contestado_em: null, contestado_nota: null, e2e_id: cp.e2e_id ?? null, encerrado_auto: false }
}
// Comprador: "Recebi o reembolso" → confirm (modal, Back do celular fecha) →
// POST /reembolso-confirmar; o servidor avisa a parte vendedora.
const reembolsoConfirmando = ref<string | null>(null)
const showConfirmarReembolso = ref(false)
const confirmarReembolsoCompra = ref<Compra | null>(null)
useBackButtonClose(showConfirmarReembolso)
function abrirConfirmarReembolso(c: Compra) {
  confirmarReembolsoCompra.value = c
  showConfirmarReembolso.value = true
}
async function confirmarReembolsoDoModal() {
  const c = confirmarReembolsoCompra.value
  if (!c) return
  await confirmarReembolso(c)
  showConfirmarReembolso.value = false
}
async function confirmarReembolso(c: Compra) {
  if (reembolsoConfirmando.value) return
  reembolsoConfirmando.value = c.id
  try {
    const r = await api.post(`/auth/compras/${c.id}/reembolso-confirmar`, {})
    const data = await r.json().catch(() => ({}))
    if (r.ok) {
      message.success('Reembolso confirmado — o vendedor foi avisado')
      c.reembolso = data?.reembolso ?? { ...(c.reembolso ?? { comprovante: null }), confirmado_em: new Date().toISOString(), contestado_em: null, contestado_nota: null }
    } else message.error(data?.error ?? 'Não foi possível confirmar o reembolso')
  } catch { message.error('Erro de conexão') }
  finally { reembolsoConfirmando.value = null }
}
// Comprador: "Não recebi o reembolso" → POST /reembolso-contestar (nota
// opcional); o servidor avisa a parte vendedora. Flag, não status.
const showContestarReembolso = ref(false)
const contestarReembolsoCompra = ref<Compra | null>(null)
const contestarReembolsoNota = ref('')
const contestarReembolsoBusy = ref(false)
useBackButtonClose(showContestarReembolso)
function abrirContestarReembolso(c: Compra) {
  contestarReembolsoCompra.value = c
  contestarReembolsoNota.value = ''
  showContestarReembolso.value = true
}
/** Campo de texto dentro de modal, no celular: espera o teclado abrir (~300ms)
 *  e rola o campo para o centro da área que sobrou visível. */
function rolarCampoParaVista(e: FocusEvent) {
  const el = e.target as HTMLElement | null
  if (!el) return
  setTimeout(() => { try { el.scrollIntoView({ block: 'center', behavior: 'smooth' }) } catch { /* sem DOM */ } }, 300)
}
async function confirmarContestarReembolso() {
  const c = contestarReembolsoCompra.value
  if (!c || contestarReembolsoBusy.value) return
  contestarReembolsoBusy.value = true
  try {
    const r = await api.post(`/auth/compras/${c.id}/reembolso-contestar`, { nota: contestarReembolsoNota.value.trim() || null })
    const data = await r.json().catch(() => ({}))
    if (r.ok) {
      message.success('Contestação registrada — o vendedor foi avisado')
      c.reembolso = data?.reembolso ?? { ...(c.reembolso ?? { comprovante: null, confirmado_em: null }), contestado_em: new Date().toISOString(), contestado_nota: contestarReembolsoNota.value.trim() || null }
      showContestarReembolso.value = false
    } else message.error(data?.error ?? 'Não foi possível contestar o reembolso')
  } catch { message.error('Erro de conexão') }
  finally { contestarReembolsoBusy.value = false }
}

// ── Reembolsar / Aceitar devolução (modal de confirmação) ───────────────────
// Os dois desembocam no mesmo reembolso do servidor. No modo manual o
// comprovante da transferência é obrigatório e vai JUNTO (multipart): o
// pedido só fecha com a prova. `devolucaoBusy` continua alimentando o
// loading do botão "Aceitar devolução" no card.
const showReembolso = ref(false)
const reembolsoCompra = ref<Compra | null>(null)
const reembolsoAceite = ref(false)
const reembolsoArquivo = ref<File | null>(null)
const reembolsoBusy = ref(false)
useBackButtonClose(showReembolso)
function abrirReembolso(c: Compra, aceiteDevolucao: boolean) {
  reembolsoCompra.value = c
  reembolsoAceite.value = aceiteDevolucao
  reembolsoArquivo.value = null
  showReembolso.value = true
}
async function onPickReembolsoArquivo(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0] ?? null
  input.value = ''
  if (!file) return
  if (!(await confirmarArquivo(file, { titulo: 'Usar este comprovante do reembolso?', confirmar: 'É este, anexar' }))) return
  reembolsoArquivo.value = file
}
async function confirmarReembolsoVendedor() {
  const c = reembolsoCompra.value
  if (!c || reembolsoBusy.value) return
  if (compraManual(c) && !reembolsoArquivo.value) { message.warning('Anexe o comprovante da transferência do reembolso'); return }
  reembolsoBusy.value = true
  if (reembolsoAceite.value) devolucaoBusy.value = c.id
  try {
    // Sem campo de E2E no modal (removido a pedido, 2026-10-12): o servidor segue aceitando null.
    const r = await reembolsarComArquivo(c.id, reembolsoArquivo.value, reembolsoAceite.value)
    const data = await r.json().catch(() => ({}))
    if (r.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
    if (!r.ok) { message.error(data?.error ?? (reembolsoAceite.value ? 'Falha ao aceitar devolução' : 'Falha ao reembolsar')); return }
    message.success(reembolsoAceite.value ? (c.devolucao?.parcial ? 'Devolução aceita — os itens devolvidos foram reembolsados.' : 'Devolução aceita — pedido reembolsado integralmente.') : 'Pedido reembolsado — o comprador foi avisado')
    showReembolso.value = false
    irMinhasVendas()
  } catch (err) { message.error(ehTimeout(err) ? 'O envio demorou demais — tente de novo' : 'Erro de conexão') }
  finally { reembolsoBusy.value = false; devolucaoBusy.value = null }
}

// ── Vender / anúncios ────────────────────────────────────────────────────────
async function irMeusAnuncios() {
  venderView.value = 'anuncios'
  loadingAnuncios.value = true
  try {
    const r = await api.get('/auth/produtos/meus')
    if (r.ok) meusAnuncios.value = await r.json()
    else {
      meusAnuncios.value = []
      // A 403 under the lens is "no grant on produtos": the access tag and
      // the empty state already say it — a red toast on top reads as a bug.
      // Any other failure still surfaces its real reason.
      if (r.status !== 403) {
        const body = await r.json().catch(() => ({}))
        message.error(body?.error ?? 'Não foi possível carregar os anúncios')
      }
    }
  } finally { loadingAnuncios.value = false }
}

// ── Lens: fila de aprovação de anúncios do grupo ────────────────────────────
const pendentesAprovacao = ref<Produto[]>([])
const loadingAprovacao = ref(false)
const aprovacaoErro = ref<string | null>(null)
const aprovandoId = ref<string | null>(null)

async function irAprovarAnuncios() {
  venderView.value = 'aprovar'
  loadingAprovacao.value = true
  aprovacaoErro.value = null
  try {
    const r = await api.get('/auth/produtos/aprovacao')
    if (r.ok) pendentesAprovacao.value = await r.json()
    else {
      const body = await r.json().catch(() => ({}))
      pendentesAprovacao.value = []
      aprovacaoErro.value = body?.error ?? 'Você não tem permissão para aprovar anúncios deste grupo.'
    }
  } catch {
    aprovacaoErro.value = 'Erro de conexão'
  } finally {
    loadingAprovacao.value = false
  }
}

// ── Aba Entregas — fila de hand-off + histórico ─────────────────────────────
// A fila lista as compras pagas ainda não entregues (retirada / correios /
// entrega na cidade); dar baixa chama o mesmo POST /entregar do workflow de
// Vendas feitas, só que autorizado também pelo grant `entrega_* / entregar`
// do método daquele pedido. O histórico (quem entregou o quê + total a
// receber por entregador) fica atrás do sub-menu inferior, restrito a quem
// tem `gerenciar` em algum método.
interface EntregaPendente {
  id: string; status: string; criado_em: string
  comprador: UserRef | null
  endereco: EnderecoResumo | null
  frete_metodo: string | null; frete_valor: number | null; itens_count: number
  /** Total do pedido e WhatsApp de quem comprou — "Conversar com o cliente". */
  total?: number | null
  contato_whatsapp_comprador?: string | null
  /** Correios: o recibo da postagem já está no pedido (a baixa exige). */
  comprovante_postagem?: boolean
  /** Melhor Envio: conta de quem vende conectada; etiqueta já comprada;
   *  transportadora cotada e se ela busca no endereço de quem vende. */
  melhor_envio?: boolean
  etiqueta?: boolean
  /** D117: a postagem digitada ainda vale para este pedido (antigo, ou compra de grupo). */
  balcao?: boolean
  frete_servico?: string | null
  frete_coleta?: boolean | null
  frete_rastreio?: string | null
  /** Nota anexada num pedido cotado sem seguro: a etiqueta vai custar mais que o frete. */
  seguro_fora_da_cotacao?: boolean
  frete_seguro?: boolean | null
  /** Delivery: km de rota medidos e a chamada do motoboy (null = ninguém chamado). */
  frete_distancia_km?: number | null
  motoboy?: MotoboyChamada | null
  /** Nota fiscal: quando exigida e ausente, a baixa é recusada pelo servidor. */
  nota_fiscal?: NotaFiscalDto | null
  /** Tentativas de entrega que não deram certo (mais recente primeiro). */
  tentativas?: Array<{ em: string | null; motivo: string | null; por: UserRef | null }>
  /** O que vai na sacola: nome e quantidade, sem preço. */
  itens?: Array<{ id: string; post_id?: string | null; titulo: string | null; quantidade: number; unidade: string | null; quantidade_por_unidade?: number | null; rotulo?: string | null }>
  /** Foto do pedido na conferência (só com o pedido conferido). */
  conferencia_foto?: { imagem_url: string; em: string | null; por: UserRef | null } | null
}
interface EntregaPasso { em: string | null; por: UserRef | null }
interface EntregaFeita {
  id: string; comprador: UserRef | null; endereco: EnderecoResumo | null
  frete_metodo: string | null; frete_valor: number | null
  frete_rastreio: string | null
  /** Correios: o que foi pago no balcão ao postar, e o recibo anexado. */
  frete_custo_real: number | null
  /** Venda de grupo: quem pagou a postagem ('membro' = do bolso, 'grupo' = caixa do grupo). */
  frete_custo_pago_por?: 'membro' | 'grupo' | null
  /** Nome do motoboy que aceitou a corrida (chamado pelo WhatsApp). */
  motoboy?: string | null
  frete_comprovante: FreteComprovante | null
  itens: { id: string; titulo: string | null; quantidade: number; unidade: string | null; quantidade_por_unidade?: number | null; rotulo?: string | null }[]
  entregue_em: string | null; entregador: UserRef | null
  workflow: { separado: EntregaPasso | null; conferido: EntregaPasso | null; entregue: EntregaPasso | null } | null
}
interface EntregadorResumo {
  chave: string; entregador: UserRef | null; total: number
  por_metodo: Record<string, number>; a_receber: number
}

const entregas = ref<EntregaPendente[]>([])
/** Pedidos na fila com nota fiscal exigida e ainda não anexada — só a
 *  contagem, para o aviso no topo da fila (a baixa não é travada). */
const entregasAguardandoNota = ref(0)
const loadingEntregas = ref(false)
const entregasFiltro = ref<'local' | 'correios' | 'retirada' | null>(null)
const entregasHistorico = ref<EntregaFeita[]>([])
const loadingHistoricoEntregas = ref(false)

const ENTREGA_METODO_LABEL: Record<string, string> = {
  local: 'Delivery', correios: 'Despacho', retirada: 'Retirada',
}
const ENTREGA_METODO_ICONE: Record<string, string> = { local: '🛵', correios: '📦', retirada: '🏠' }
function metodoLabel(m: string | null): string { return m ? (ENTREGA_METODO_LABEL[m] ?? m) : '—' }
function metodoIcone(m: string | null): string { return m ? (ENTREGA_METODO_ICONE[m] ?? '') : '' }

const ENTREGA_FUNCS = ['entrega_local', 'entrega_correios', 'entrega_retirada'] as const

// Content gate for the Entregas tab — mirrors the server gate on
// GET /auth/compras/entregas: personal context = own sales, always in; grupo
// lens needs `entregar` on at least one method or `produtos / gerenciar` (who
// can already mark delivered). The TAB itself is always rendered (lens rule:
// every door visible); this decides queue vs. locked-door panel.
/** Under the lens with no grant on produtos (e.g. an entregador): label it. */
const semAcessoProdutos = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('produtos'))
// Compras do grupo (modo Comprar sob a lente): só com compras/visualizar.
const semAcessoCompras = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVer('compras'))
const podeVerEntregas = computed(() => {
  if (!grupoContexto.value) return true
  if (acessoDe('produtos') === 'gerenciar') return true
  return ENTREGA_FUNCS.some((f) => podeEntregar(f))
})
/** Under the lens, grants known, and no way to see the queue: the locked door. */
const semAcessoEntregas = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeVerEntregas.value)
/**
 * Level for the Entregas access badge: the best of the three method grants
 * (`produtos / gerenciar` counts as gerenciar, as on the server). Personal
 * context → null → no badge.
 */
const nivelEntregas = computed<NivelAcesso>(() => {
  if (!grupoContexto.value) return null
  if (acessoDe('produtos') === 'gerenciar') return 'gerenciar'
  const niveis = ENTREGA_FUNCS.map((f) => acessoDe(f))
  return niveis.includes('gerenciar') ? 'gerenciar' : niveis.includes('visualizar') ? 'visualizar' : null
})
// The histórico tab ("who delivered what + payouts") needs `gerenciar` on some
// delivery method — same rule as GET /auth/compras/entregas/historico.
const podeGerenciarEntregas = computed(() => {
  if (!grupoContexto.value) return true
  if (acessoDe('produtos') === 'gerenciar') return true
  return ENTREGA_FUNCS.some((f) => acessoDe(f) === 'gerenciar')
})
/** Under the lens, grants known, and no `gerenciar` on any method: the locked door. */
const semAcessoHistoricoEntregas = computed(() => !!grupoContexto.value && permissoesProntas.value && !podeGerenciarEntregas.value)
/** Per-order gate for the "Registrar entrega" button: the grant of THAT method. */
function podeEntregarMetodo(metodo: string | null): boolean {
  if (!grupoContexto.value) return true
  if (acessoDe('produtos') === 'gerenciar') return true
  const f = metodo === 'local' || metodo === 'correios' || metodo === 'retirada'
    ? ENTREGA_FUNCIONALIDADES[metodo]
    : null
  return f ? podeEntregar(f) : false
}

const entregasFilterOptions = computed(() => ([
  { label: 'Todas', value: null as 'local' | 'correios' | 'retirada' | null, count: entregas.value.length },
  { label: 'Retirada', value: 'retirada' as const, count: entregas.value.filter((e) => e.frete_metodo === 'retirada').length },
  { label: 'Despacho', value: 'correios' as const, count: entregas.value.filter((e) => e.frete_metodo === 'correios').length },
  { label: 'Delivery', value: 'local' as const, count: entregas.value.filter((e) => e.frete_metodo === 'local').length },
]))
const entregasFiltradas = computed(() =>
  entregasFiltro.value ? entregas.value.filter((e) => e.frete_metodo === entregasFiltro.value) : entregas.value,
)

// ── Histórico: recortes por período / método / entregador ───────────────────
// Tudo no cliente: o GET devolve o histórico inteiro, então período (mesmo
// idioma de Minhas finanças: presets + dois pickers simples — dois pickers
// para fugir da máquina de estados frágil do daterange), método (chips) e
// entregador (tocar no card do resumo) só fatiam a lista já carregada.
// Período do histórico de entregas: ver usePeriodoFiltro.
const histFiltro = usePeriodoFiltro()
const { preset: histPreset, from: histFromDate, to: histToDate, aplicar: aplicarHistPreset, aoMudarData: onHistDateChange } = histFiltro
const histMetodoFiltro = ref<'local' | 'correios' | 'retirada' | null>(null)
// Quem pagou a postagem (venda de grupo pelos Correios): 'membro' = do bolso
// (o grupo reembolsa), 'grupo' = caixa do grupo.
const histPagoPorFiltro = ref<'membro' | 'grupo' | null>(null)

const DIA_MS = 24 * 60 * 60 * 1000
// Período primeiro: contador e chips contam sobre este recorte. Entregas sem
// carimbo de entrega (evento antigo sem `entregar`) só aparecem no "Tudo" —
// não há como situá-las num intervalo.
const historicoPeriodo = computed(() => {
  const from = histFromDate.value
  const to = histToDate.value
  if (from == null && to == null) return entregasHistorico.value
  return entregasHistorico.value.filter((e) => {
    if (!e.entregue_em) return false
    const t = new Date(e.entregue_em).getTime()
    return (from == null || t >= from) && (to == null || t < to + DIA_MS)
  })
})
const histFilterOptions = computed(() => ([
  { label: 'Todos os tipos de entrega', value: null as 'local' | 'correios' | 'retirada' | null, count: historicoPeriodo.value.length },
  { label: 'Retirada', value: 'retirada' as const, count: historicoPeriodo.value.filter((e) => e.frete_metodo === 'retirada').length },
  { label: 'Despacho', value: 'correios' as const, count: historicoPeriodo.value.filter((e) => e.frete_metodo === 'correios').length },
  { label: 'Delivery', value: 'local' as const, count: historicoPeriodo.value.filter((e) => e.frete_metodo === 'local').length },
]))
const historicoPorMetodo = computed(() => {
  const porMetodo = histMetodoFiltro.value ? historicoPeriodo.value.filter((e) => e.frete_metodo === histMetodoFiltro.value) : historicoPeriodo.value
  return histPagoPorFiltro.value ? porMetodo.filter((e) => e.frete_custo_pago_por === histPagoPorFiltro.value) : porMetodo
})
// Só conta postagens com resposta (venda de grupo pelos Correios); sem
// nenhuma no recorte a fileira de chips nem aparece.
const pagoPorFilterOptions = computed(() => {
  const base = histMetodoFiltro.value ? historicoPeriodo.value.filter((e) => e.frete_metodo === histMetodoFiltro.value) : historicoPeriodo.value
  const bolso = base.filter((e) => e.frete_custo_pago_por === 'membro').length
  const grupo = base.filter((e) => e.frete_custo_pago_por === 'grupo').length
  if (bolso + grupo === 0) return [] as Array<{ label: string; value: 'membro' | 'grupo' | null; count: number }>
  return [
    { label: 'Todos os tipos de pagamento', value: null, count: base.length },
    { label: 'Postagem do bolso', value: 'membro' as const, count: bolso },
    { label: 'Postagem com dinheiro do grupo', value: 'grupo' as const, count: grupo },
  ]
})
// Recalculado do recorte período+método (mesma regra do servidor: só o frete
// das entregas na cidade vira repasse), para os números do resumo baterem com
// a lista que está na tela. Chave 'sistema' agrupa baixas sem ator.
const entregadoresResumo = computed<EntregadorResumo[]>(() => {
  const por = new Map<string, EntregadorResumo>()
  for (const e of historicoPorMetodo.value) {
    const chave = e.entregador?.id ?? 'sistema'
    const r = por.get(chave) ?? {
      chave, entregador: e.entregador, total: 0,
      por_metodo: { local: 0, correios: 0, retirada: 0 }, a_receber: 0,
    }
    r.total += 1
    if (e.frete_metodo) r.por_metodo[e.frete_metodo] = (r.por_metodo[e.frete_metodo] ?? 0) + 1
    if (e.frete_metodo === 'local') r.a_receber = Math.round((r.a_receber + (e.frete_valor ?? 0)) * 100) / 100
    // Postagem paga do bolso: o grupo deve a quem postou o que foi pago no balcão.
    if (e.frete_metodo === 'correios' && e.frete_custo_pago_por === 'membro') r.a_receber = Math.round((r.a_receber + (e.frete_custo_real ?? 0)) * 100) / 100
    por.set(chave, r)
  }
  return [...por.values()].sort((a, b) => b.total - a.total)
})
// O recorte completo é período + método (+ quem pagou a postagem); o
// entregador não filtra mais — cada um tem o próprio card com as entregas
// dentro (2026-10-27).
const historicoFiltrado = computed(() => historicoPorMetodo.value)
/** As entregas de um entregador no recorte, mais recentes primeiro. */
function entregasDe(chave: string): EntregaFeita[] {
  return historicoPorMetodo.value.filter((e) => (e.entregador?.id ?? 'sistema') === chave)
}
/** O dinheiro que a entrega movimenta (cabeçalho da gaveta): frete do
 *  Delivery a repassar; nos Correios, o que foi pago no balcão (do bolso ou
 *  do caixa); retirada e postagem sem valor informado: nada. */
function valorDaEntrega(e: EntregaFeita): number | null {
  if (e.frete_metodo === 'local') return e.frete_valor
  if (e.frete_metodo === 'correios') return e.frete_custo_real
  return null
}
// O frete que vira repasse dentro do recorte completo (período + método):
// o frete do Delivery e o reembolso da postagem paga do bolso
// (mesma regra do servidor em Repasses do grupo).
const histTotalAReceber = computed(() =>
  Math.round(historicoFiltrado.value.reduce(
    (s, e) => s + (e.frete_metodo === 'local' ? (e.frete_valor ?? 0) : 0)
      + (e.frete_metodo === 'correios' && e.frete_custo_pago_por === 'membro' ? (e.frete_custo_real ?? 0) : 0), 0,
  ) * 100) / 100,
)
// O outro lado do frete: o que foi PAGO nos Correios ao postar dentro do
// mesmo recorte (frete_custo_real, informado na baixa — não o frete cobrado
// do comprador). Não é repasse a ninguém — é dinheiro que saiu para os
// Correios —, por isso soma separado do `histTotalAReceber`.
const histTotalCorreios = computed(() =>
  Math.round(historicoFiltrado.value.reduce(
    (s, e) => s + (e.frete_metodo === 'correios' ? (e.frete_custo_real ?? 0) : 0), 0,
  ) * 100) / 100,
)

async function loadEntregas() {
  loadingEntregas.value = true
  try {
    const r = await api.get('/auth/compras/entregas')
    if (r.ok) {
      // Toda entrega pendente entra na fila; nota exigida sem anexo só
      // conta para o aviso no topo (a baixa não é travada — aviso sem trava).
      const lista: EntregaPendente[] = await r.json()
      entregas.value = lista
      entregasAguardandoNota.value = lista.filter((e) => !!e.nota_fiscal?.exigida && !e.nota_fiscal?.anexada).length
    }
    else {
      entregas.value = []
      // A 403 under the lens is the locked door, which the pane already
      // explains (GrupoAcessoPainel) — no toast on top of it. Can happen when
      // the fetch races the grants load right after a lens switch.
      if (r.status === 403 && grupoContexto.value) return
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível carregar as entregas')
    }
  } catch { message.error('Erro de conexão') }
  finally { loadingEntregas.value = false }
}
// undefined = nada carregado; null = histórico inteiro; número = início do carregado.
let histDesdeCarregado: number | null | undefined = undefined
watch(histFromDate, (novo) => {
  if (histDesdeCarregado === undefined || histDesdeCarregado === null) return
  if (novo == null || novo < histDesdeCarregado) void loadHistoricoEntregas()
})
async function loadHistoricoEntregas() {
  loadingHistoricoEntregas.value = true
  try {
    // Carga por período, como em Compras e Vendas feitas: só as entregas
    // feitas a partir do início do período escolhido.
    const desde = histFromDate.value
    const r = await api.get(`/auth/compras/entregas/historico${desde != null ? `?desde=${encodeURIComponent(new Date(desde).toISOString())}` : ''}`)
    if (r.ok) {
      const data = await r.json()
      entregasHistorico.value = Array.isArray(data?.entregas) ? data.entregas : []
      const maisAntigas = Number(data?.mais_antigas) || 0
      histDesdeCarregado = desde
      // Mesma regra de Vendas feitas: o recorte default de 7 dias não pode
      // abrir a aba num vazio quando o histórico existe mas é mais antigo
      // (inclusive quando o mais antigo ficou no servidor: o período passa a
      // "Tudo" e o watch abaixo busca o resto).
      if (!histFiltro.tocado() && (entregasHistorico.value.length > 0 || maisAntigas > 0) && historicoPeriodo.value.length === 0) {
        histPreset.value = 'all'
        histFromDate.value = null
        histToDate.value = null
      }
    } else {
      entregasHistorico.value = []
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível carregar o histórico de entregas')
    }
  } catch { message.error('Erro de conexão') }
  finally { loadingHistoricoEntregas.value = false }
}
function irEntregas() {
  venderView.value = 'entregas'
  // No delivery grant under the lens: the pane shows the locked-door panel,
  // and the fetch would only 403 into an error toast.
  if (semAcessoEntregas.value) { entregas.value = []; return }
  void loadEntregas()
}
function irHistoricoEntregas() {
  venderView.value = 'entregas-historico'
  // No `gerenciar` under the lens: the pane shows the locked-door panel, and
  // the fetch would only 403 into an error toast.
  if (semAcessoHistoricoEntregas.value) { entregasHistorico.value = []; return }
  void loadHistoricoEntregas()
}

// Checkout de uma entrega — mesma forma dos outros confirms do view: ref
// nullable + bridge booleana para o Back do celular fechar o modal.
const entregaToCheckout = ref<EntregaPendente | null>(null)
const checkoutPendente = ref<string | null>(null)
const entregaCheckoutOpen = computed<boolean>({
  get: () => entregaToCheckout.value !== null,
  set: (v) => { if (!v) entregaToCheckout.value = null },
})
useBackButtonClose(entregaCheckoutOpen)
// Código de rastreio, valor pago no balcão e (via FreteComprovanteBotao) o
// recibo — os três obrigatórios na baixa correios; o servidor recusa sem.
const rastreioCheckout = ref('')
const rastreioCheckoutOk = computed(() => RASTREIO_RE.test(rastreioCheckout.value.trim()))
const custoCorreiosCheckout = ref<number | null>(null)
// Venda de grupo pelos Correios: quem pagou a postagem (obrigatório sob a lente).
const custoPagoPorCheckout = ref<'membro' | 'grupo' | null>(null)
/**
 * Postagem digitada (rastreio, valor e recibo do balcão): desde a D117
 * (2026-12-05) só para pedido ANTIGO, cotado antes da etiqueta obrigatória, ou
 * compra em nome de grupo — o servidor diz qual em `balcao`.
 */
function precisaDadosDoBalcao(e: EntregaPendente | null | undefined): boolean {
  return e?.frete_metodo === 'correios' && !e.etiqueta && e.balcao === true
}
/** Despacho que só fecha com a etiqueta do Melhor Envio, e ela ainda não foi gerada. */
function precisaEtiqueta(e: EntregaPendente | null | undefined): boolean {
  return e?.frete_metodo === 'correios' && !e.etiqueta && e.balcao !== true
}
function pedirCheckout(e: EntregaPendente) {
  if (!podeEntregarMetodo(e.frete_metodo) || checkoutPendente.value) return
  if (precisaEtiqueta(e)) {
    message.warning('Gere a etiqueta pelo Melhor Envio antes de registrar o despacho deste pedido.')
    return
  }
  rastreioCheckout.value = ''
  custoCorreiosCheckout.value = null
  custoPagoPorCheckout.value = null
  entregaToCheckout.value = e
}
// ── Entrega não realizada ───────────────────────────────────────────────────
// Quem foi entregar não conseguiu: escolhe o motivo (e, se quiser, escreve um
// detalhe). O servidor grava a tentativa na história do pedido e avisa quem
// comprou; o pedido continua na fila.
type MotivoNaoEntregue = 'ausente' | 'endereco_nao_encontrado' | 'recusou' | 'remarcar' | 'nao_retirou' | 'nao_postado' | 'outro'
const entregaNaoFeita = ref<EntregaPendente | null>(null)
const naoEntregueMotivo = ref<MotivoNaoEntregue | null>(null)
const naoEntregueNota = ref('')
const naoEntregueEnviando = ref(false)
const naoEntregueOpen = computed<boolean>({
  get: () => entregaNaoFeita.value !== null,
  set: (v) => { if (!v) entregaNaoFeita.value = null },
})
useBackButtonClose(naoEntregueOpen)
// As opções fazem sentido para o tipo de entrega do pedido.
const motivosNaoEntregue = computed<Array<{ value: MotivoNaoEntregue; label: string }>>(() => {
  const metodo = entregaNaoFeita.value?.frete_metodo
  if (metodo === 'retirada') return [
    { value: 'nao_retirou', label: 'Quem comprou não veio buscar' },
    { value: 'remarcar', label: 'Quem comprou pediu para remarcar' },
    { value: 'outro', label: 'Outro motivo' },
  ]
  if (metodo === 'correios') return [
    { value: 'nao_postado', label: 'Não consegui postar nos Correios' },
    { value: 'outro', label: 'Outro motivo' },
  ]
  return [
    { value: 'ausente', label: 'Não tinha ninguém para receber' },
    { value: 'endereco_nao_encontrado', label: 'Não encontrei o endereço' },
    { value: 'recusou', label: 'A pessoa recusou o pedido' },
    { value: 'remarcar', label: 'Quem comprou pediu para remarcar' },
    { value: 'outro', label: 'Outro motivo' },
  ]
})
function pedirNaoEntregue(e: EntregaPendente) {
  if (!podeEntregarMetodo(e.frete_metodo) || naoEntregueEnviando.value) return
  naoEntregueMotivo.value = null
  naoEntregueNota.value = ''
  entregaNaoFeita.value = e
}
async function confirmarNaoEntregue() {
  const e = entregaNaoFeita.value
  const motivo = naoEntregueMotivo.value
  if (!e || !motivo || naoEntregueEnviando.value) return
  if (motivo === 'outro' && !naoEntregueNota.value.trim()) return
  naoEntregueEnviando.value = true
  try {
    const r = await api.post(`/auth/compras/${e.id}/entrega-nao-realizada`, { motivo, nota: naoEntregueNota.value.trim() || null })
    if (r.ok) {
      // O servidor descarta o mesmo toque repetido em poucos segundos
      // (`registrado: false`): a tela diz a verdade em vez de "Registrado".
      const body = await r.json().catch(() => ({}))
      if (body?.registrado === false) message.info('Essa tentativa acabou de ser registrada. Para registrar outra, espere alguns segundos.')
      else message.success('Registrado. Quem comprou foi avisado.')
      entregaNaoFeita.value = null
      // Recarrega a fila: o card passa a mostrar a tentativa.
      await loadEntregas()
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível registrar')
    }
  } catch { message.error('Erro de conexão') }
  finally { naoEntregueEnviando.value = false }
}
async function confirmarCheckout() {
  const e = entregaToCheckout.value
  if (!e || checkoutPendente.value) return
  if (precisaDadosDoBalcao(e) && (!rastreioCheckoutOk.value || custoCorreiosCheckout.value == null || !e.comprovante_postagem || (grupoContexto.value && !custoPagoPorCheckout.value))) return
  checkoutPendente.value = e.id
  try {
    const rastreio = rastreioCheckout.value.trim().toUpperCase()
    const r = await api.post(`/auth/compras/${e.id}/entregar`, {
      ...(rastreio ? { rastreio } : {}),
      ...(e.frete_metodo === 'correios' && custoCorreiosCheckout.value != null
        ? { frete_custo_real: custoCorreiosCheckout.value }
        : {}),
      ...(e.frete_metodo === 'correios' && grupoContexto.value && custoPagoPorCheckout.value
        ? { frete_custo_pago_por: custoPagoPorCheckout.value }
        : {}),
    })
    if (r.ok) {
      message.success('Entrega confirmada')
      // Remove localmente — o contador do topo acompanha sem refetch.
      entregas.value = entregas.value.filter((x) => x.id !== e.id)
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível confirmar a entrega')
    }
  } catch { message.error('Erro de conexão') }
  finally { checkoutPendente.value = null; entregaToCheckout.value = null }
}

// Approval is a one-way, group-visible act (it publishes the listing to the
// marketplace under the grupo's name), so it goes through a confirmation the
// same way pausing and removing do. Nullable ref bridged to a boolean so the
// mobile/system back button closes the dialog instead of leaving Mercado.
const anuncioToAprovar = ref<Produto | null>(null)
const anuncioAprovarOpen = computed<boolean>({
  get: () => anuncioToAprovar.value !== null,
  set: (v) => { if (!v) anuncioToAprovar.value = null },
})
useBackButtonClose(anuncioAprovarOpen)
function confirmarAprovar(p: Produto) { anuncioToAprovar.value = p }
async function doAprovarConfirmed() {
  const p = anuncioToAprovar.value
  anuncioToAprovar.value = null
  if (p) await aprovarAnuncio(p)
}

async function aprovarAnuncio(p: Produto) {
  aprovandoId.value = p.id
  try {
    const r = await api.post(`/auth/produtos/${p.id}/aprovar`, {})
    if (r.ok) {
      pendentesAprovacao.value = pendentesAprovacao.value.filter((x) => x.id !== p.id)
      message.success('Anúncio aprovado — já aparece em Anúncios do grupo e no mercado')
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível aprovar o anúncio')
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    aprovandoId.value = null
  }
}

// ── Reprovar (a fila de aprovação, o outro desfecho) ────────────────────────
const reprovandoId = ref<string | null>(null)
const anuncioToReprovar = ref<Produto | null>(null)
const reprovarMotivo = ref('')
const anuncioReprovarOpen = computed<boolean>({
  get: () => anuncioToReprovar.value !== null,
  set: (v) => { if (!v) anuncioToReprovar.value = null },
})
useBackButtonClose(anuncioReprovarOpen)

function confirmarReprovar(p: Produto) {
  reprovarMotivo.value = ''
  anuncioToReprovar.value = p
}

async function doReprovarConfirmed() {
  const p = anuncioToReprovar.value
  if (!p) return
  reprovandoId.value = p.id
  try {
    const r = await api.post(`/auth/produtos/${p.id}/reprovar`, { motivo: reprovarMotivo.value.trim() || undefined })
    if (r.ok) {
      pendentesAprovacao.value = pendentesAprovacao.value.filter((x) => x.id !== p.id)
      anuncioToReprovar.value = null
      message.success('Anúncio reprovado — quem enviou foi notificado')
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível reprovar o anúncio')
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    reprovandoId.value = null
  }
}

// ── Histórico do anúncio (info icon em Meus/Nossos Anúncios) ────────────────
interface HistoricoEvento { tipo: string; detalhe: string | null; em: string; usuario: { nome?: string | null; username_slug?: string | null } | null }
const showHistorico = ref(false)
useBackButtonClose(showHistorico)
const historicoEventos = ref<HistoricoEvento[]>([])
const historicoTitulo = ref('')
const loadingHistorico = ref(false)


async function abrirHistorico(p: Produto) {
  historicoTitulo.value = p.titulo ?? 'Anúncio'
  historicoEventos.value = []
  showHistorico.value = true
  loadingHistorico.value = true
  try {
    const r = await api.get(`/auth/produtos/${p.id}/historico`)
    if (r.ok) historicoEventos.value = await r.json()
    else message.error('Não foi possível carregar o histórico')
  } catch {
    message.error('Erro de conexão')
  } finally {
    loadingHistorico.value = false
  }
}

// Rótulos compartilhados com o "i" dos cards de Produção/Finanças (2026-10-23).
function historicoLabel(e: HistoricoEvento): string {
  return historicoAnuncioLabel(e.tipo, e.detalhe)
}
/** Origem do pré-preenchimento (botão "anunciar" do card da produção); null = modal em branco. */
const novoOrigem = ref<AnunciarPrefill | null>(null)
watch(showNovoModal, (aberto) => { if (!aberto) novoOrigem.value = null })
// Produção da etiqueta (2026-11-27): qual etiqueta do anúncio vira o card de
// Produção. Só vale enquanto a etiqueta continuar no anúncio; nome de produção
// pede ao menos 2 letras. No grupo, criar produção pede producao/gerenciar.
const novoProducaoDaEtiqueta = ref<string | null>(null)
watch(showNovoModal, () => { novoProducaoDaEtiqueta.value = null })
const etiquetasParaProducao = computed(() => (novoForm.value.tags ?? []).map((t) => t.trim()).filter((t) => t.length >= 2))
const podeCriarProducao = computed(() => !grupoContexto.value || acessoDe('producao') === 'gerenciar')
const producaoDaEtiquetaEscolhida = computed(() =>
  novoProducaoDaEtiqueta.value && podeCriarProducao.value && etiquetasParaProducao.value.includes(novoProducaoDaEtiqueta.value)
    ? novoProducaoDaEtiqueta.value : null)
watch(etiquetasParaProducao, (lista) => { if (novoProducaoDaEtiqueta.value && !lista.includes(novoProducaoDaEtiqueta.value)) novoProducaoDaEtiqueta.value = null })

async function abrirNovoProduto(origem: AnunciarPrefill | null = null) {
  // Só aceita um pacote de verdade. O botão "+ Anunciar produto" chamava a
  // função sem parênteses e o Vue passava o evento do clique aqui: a função
  // achava que era o pacote, quebrava ao ler `atividade_ids` e a janela nunca
  // abria — "clico e nada acontece" (2026-10-26).
  const prefill: AnunciarPrefill | null = origem && typeof origem === 'object' && Array.isArray((origem as AnunciarPrefill).atividade_ids) ? origem : null
  // Tier 0 do onboarding: anunciar exige o cadastro de vendedor aprovado
  // (fila de moderação). Checado a cada abertura — o usuário pode ter sido
  // aprovado entre uma tentativa e outra. Se não liberado, abre o onboarding
  // ("Quero vender") no lugar do modal de anúncio.
  try {
    const r = await api.get('/auth/vendedor/tier')
    if (r.ok) {
      const t = await r.json()
      // Sob a lente de um grupo vale a aprovação da pessoa; endereço e forma
      // de entrega são os do grupo, e o servidor confere na publicação
      // (2026-12-13). Servidor antigo não manda o campo: cai no `liberado`.
      const liberado = grupoContexto.value ? (t?.anunciar?.liberado_pelo_grupo ?? t?.anunciar?.liberado) : t?.anunciar?.liberado
      if (!liberado) {
        showVendedorOnboarding.value = true
        return
      }
    }
  } catch { /* rede fora: deixa o backend barrar na criação */ }
  // Anúncio grupo-branded: além da aprovação pessoal, o GRUPO precisa da
  // autorização de venda da plataforma — solicitada pelo dono na página do
  // grupo, aprovada na aba Grupos do /moderacao. Explica em vez de deixar o
  // formulário inteiro ser preenchido para falhar no envio.
  if (grupoContexto.value?.id) {
    try {
      const rg = await api.get(`/auth/grupos/${grupoContexto.value.id}/vendedor-autorizacao/status`)
      if (rg.ok) {
        const st = await rg.json()
        // 2026-12-13: em vez de só avisar, abre o formulário "Vender pelo
        // grupo", que mostra o que falta e manda o pedido. Também abre para
        // grupo autorizado que ainda não completou endereço, entrega, Pix,
        // cadastro fiscal ou dia do repasse (o servidor recusaria o anúncio).
        const falta = st?.requisitos_grupo ? Object.entries(st.requisitos_grupo).some(([k, v]) => k !== 'despacho_sem_conta' && v === false) : false
        if (!st?.autorizado || falta) {
          showGrupoVendedorOnboarding.value = true
          return
        }
      }
    } catch { /* rede fora: o servidor barra na criação */ }
  }
  novoForm.value = {
    titulo: '', descricao: '',
    unidades_tipo: [blankVariante()],
    // Ordinary listing by default; the seller opts in to "semente crioula".
    semente_crioula: false, is_doacao: false, compliance_attested: false,
    origem_animal: false, registro_sanitario: '',
    enviavel_correios: false,
    perecivel: null,
    tags: [],
    peso_gramas: null, altura_cm: null, largura_cm: null, comprimento_cm: null,
    atividade_ids: [],
    responsavel_pessoa_id: null,
  }
  provenanciaCarregada.value = false
  void carregarProvenancia()
  // Force a fresh authorization check on every open (the user may have been
  // approved between opens). Because `semente_crioula` now starts true, the
  // toggle-watch won't fire — so kick the check off here directly.
  sementesAuthChecked.value = false
  sementesAuthorized.value = false
  void ensureSementesAuthChecked()
  novoImagemIds.value = []
  novoImagemPreviews.value = []
  // Vindo do card da produção: nome, descrição, fotos (as enviadas por quem
  // anuncia), as produções para o vínculo e, sob a lente, a responsável. O
  // anúncio nasce vinculado — é o único caminho de cadastro que vincula
  // (2026-10-20 tirou o seletor do modal; aqui a origem é a própria produção).
  novoOrigem.value = prefill
  if (prefill) {
    novoForm.value.titulo = prefill.titulo
    novoForm.value.descricao = prefill.descricao
    novoForm.value.atividade_ids = [...prefill.atividade_ids]
    novoForm.value.responsavel_pessoa_id = grupoContexto.value ? prefill.responsavel_pessoa_id : null
    novoImagemIds.value = prefill.imagens.map((i) => i.imagem_id)
    novoImagemPreviews.value = prefill.imagens.map((i) => i.url)
  }
  void carregarTagsExistentes()
  showNovoModal.value = true
}
async function onPickImagem(e: Event) {
  const input = e.target as HTMLInputElement
  const original = input.files?.[0]
  if (!original) return
  uploadingImg.value = true
  try {
    // Reduz no navegador antes de enviar (economia de dados; HEIC vira JPEG). O servidor normaliza ao guardar.
    let file: File
    try { file = await comprimirParaUpload(original) }
    catch (e) { message.error(`Não deu para preparar a imagem: ${e instanceof Error ? e.message : 'erro desconhecido'}`); return }
    const form = new FormData()
    form.append('file', file, file.name)
    const di = getDeviceInfo()
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${authStore.sessionToken}`,
        'x-device-info': JSON.stringify({
          user_agent: di.user_agent, device_type: di.device_type, screen_resolution: di.screen_resolution,
          screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
        }),
      },
      body: form,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.imagem?.id) { message.error(data?.error ?? data?.message ?? 'Falha ao enviar imagem'); return }
    novoImagemIds.value.push(data.imagem.id)
    novoImagemPreviews.value.push(data.imagem.imagem_url ?? '')
  } catch { message.error('Erro ao enviar imagem') } finally { uploadingImg.value = false; input.value = '' }
}
function removerNovaImagem(i: number) {
  novoImagemIds.value.splice(i, 1)
  novoImagemPreviews.value.splice(i, 1)
}

// ── Sementes authorization request modal ────────────────────────────────────
// Opened from the "Solicitar autorização" button inside the Anunciar-produto
// modal when the seller doesn't have an `aprovada` row yet. Collects:
//   - categoria (Lei 11.326/2006: assentado | indigena | quilombola | outro)
//   - documentos (image uploads via the same /imagens endpoint produto images
//     and avatars use; the API attaches them as documento_imagem rows)
//   - observação (free-text context)
// POSTs to /auth/sementes/autorizacao; on success closes the modal and
// shows a toast pointing the user at the moderation queue. The Anunciar
// modal stays open so the user can keep working on the listing while the
// review is in flight (next attempt re-checks status).
// Onboarding de vendedor (Tier 0) — aberto quando o usuário tenta anunciar
// sem cadastro aprovado; ver components/VendedorOnboarding.vue.
const showVendedorOnboarding = ref(false)
const showGrupoVendedorOnboarding = ref(false)
useBackButtonClose(showVendedorOnboarding)
// F5 / pull-to-refresh não fecha o onboarding: quem está no meio do cadastro
// (anexando documentos, conferindo requisitos) volta para onde estava.
persistRef('mercado:vendedorOnboarding:show', showVendedorOnboarding)

const showAutorizacaoModal = ref(false)
const enviandoAutorizacao = ref(false)
const uploadingDoc = ref(false)
const autForm = ref<{
  categoria: 'assentado' | 'indigena' | 'quilombola' | 'outro' | null
  observacao: string
}>({ categoria: null, observacao: '' })
const autDocs = ref<{ imagem_id: string; descricao: string; preview: string }[]>([])
useBackButtonClose(showAutorizacaoModal)

function abrirSolicitacao() {
  autForm.value = { categoria: null, observacao: '' }
  autDocs.value = []
  showAutorizacaoModal.value = true
}

async function onPickDocumento(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  if (file.size > 5 * 1024 * 1024) {
    message.error('Documento muito grande (máximo 5MB)')
    input.value = ''
    return
  }
  uploadingDoc.value = true
  try {
    const form = new FormData()
    const arquivo = await prepararArquivoParaEnvio(file)
    form.append('file', arquivo, arquivo.name)
    // Documento de identificação → bucket PRIVADO (só moderação vê);
    // preview local, o servidor não devolve URL de propósito.
    const res = await api.postForm('/auth/vendedor/autorizacao/documento', form)
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.imagem?.id) {
      message.error(data?.error ?? 'Falha ao enviar documento')
      return
    }
    autDocs.value.push({
      imagem_id: data.imagem.id,
      descricao: file.name,
      preview: URL.createObjectURL(file),
    })
  } catch {
    message.error('Erro ao enviar documento')
  } finally {
    uploadingDoc.value = false
    input.value = ''
  }
}
function removerDocumento(i: number) {
  autDocs.value.splice(i, 1)
}

async function enviarSolicitacao() {
  if (!autForm.value.categoria || autDocs.value.length === 0) return
  enviandoAutorizacao.value = true
  try {
    const res = await api.post('/auth/sementes/autorizacao', {
      categoria: autForm.value.categoria,
      documentos: autDocs.value.map((d) => ({ imagem_id: d.imagem_id, descricao: d.descricao })),
      observacao: autForm.value.observacao.trim() || null,
    })
    if (res.ok) {
      message.success('Solicitação enviada — aguarde a revisão da moderação.')
      showAutorizacaoModal.value = false
    } else {
      const body = await res.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha ao enviar solicitação')
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    enviandoAutorizacao.value = false
  }
}

/** O que falta no formulário antes de publicar — null quando está pronto. */
function pendenciaPublicar(): string | null {
  const f0 = novoForm.value
  // Mesma regra do backend: Correios cota pelo peso — sem peso declarado o
  // cálculo cairia no default de 500 g e a diferença sai do bolso de quem
  // posta. Barra aqui para o vendedor corrigir sem perder o formulário.
  if (f0.enviavel_correios && !f0.peso_gramas) return 'Para envio pelos Correios, informe o peso do produto — o frete é calculado por ele'
  if (f0.perecivel == null) return 'Informe se o produto é perecível — isso decide a janela de arrependimento do comprador'
  return null
}
/** "Publicar anúncio": valida primeiro (o erro aparece sem abrir nada) e só então pede a confirmação. */
function pedirConfirmacaoPublicar() {
  const pendencia = pendenciaPublicar()
  if (pendencia) { message.error(pendencia); return }
  showConfirmarPublicar.value = true
}
async function confirmarPublicar() {
  if (criando.value) return
  await criarProduto()
  showConfirmarPublicar.value = false
}
async function criarProduto() {
  const pendencia = pendenciaPublicar()
  if (pendencia) { message.error(pendencia); return }
  criando.value = true
  try {
    const f = novoForm.value
    const res = await api.post('/auth/produtos', {
      titulo: f.titulo.trim(),
      descricao: f.descricao.trim() || null,
      tags: f.tags,
      // Phase A: N variants in one request. Each variant carries unidade,
      // quantidade_por_unidade (granularity in the base unit), optional
      // rotulo, preco (per pack), and quantidade_inicial (units minted on
      // creation in 'disponivel' status). Doação coerces every variant's
      // price to 0; otherwise we send what the seller typed.
      unidades_tipo: f.unidades_tipo.map((v) => ({
        unidade: v.unidade,
        quantidade_por_unidade: v.quantidade_por_unidade,
        rotulo: v.rotulo.trim() || null,
        preco: f.is_doacao ? 0 : (v.preco ?? 0),
        quantidade_inicial: v.quantidade_inicial ?? 0,
      })),
      semente_crioula: f.semente_crioula,
      is_doacao: f.is_doacao,
      // Only forwarded as `true` when the user explicitly ticked the
      // Lei 10.711/2003 attestation on a semente-crioula listing. Server
      // stamps the timestamp from this boolean (it ignores
      // `compliance_attested = true` on non-semente listings).
      compliance_attested: f.semente_crioula && f.compliance_attested,
      // D80: origem animal leva o registro da inspeção; sem a marca, nada vai.
      origem_animal: f.origem_animal,
      registro_sanitario: f.origem_animal ? f.registro_sanitario.trim() : null,
      // Frete: só produtos não perecíveis viajam pelos Correios; peso e
      // dimensões (por unidade) alimentam a cotação.
      enviavel_correios: f.enviavel_correios,
      perecivel: f.perecivel,
      peso_gramas: f.enviavel_correios ? f.peso_gramas : null,
      altura_cm: f.enviavel_correios ? f.altura_cm : null,
      largura_cm: f.enviavel_correios ? f.largura_cm : null,
      comprimento_cm: f.enviavel_correios ? f.comprimento_cm : null,
      imagem_ids: novoImagemIds.value,
      // Produções escolhidas no "Vincular produção" do cadastro. Até
      // 2026-11-27 só iam quando o modal vinha do card da produção: o seletor
      // tinha voltado ao cadastro em 26/10, mas a escolha feita num anúncio
      // em branco era descartada em silêncio.
      ...(f.atividade_ids.length ? { atividade_ids: f.atividade_ids } : {}),
      // Produção da etiqueta: a API cria (ou reaproveita) e vincula.
      ...(producaoDaEtiquetaEscolhida.value ? { producao_da_etiqueta: producaoDaEtiquetaEscolhida.value } : {}),
      // D42: só quando escolhido; ausente = herda da produção vinculada ou,
      // sem ela, é de quem anuncia (2026-10-20). "Do grupo" (sem produtor,
      // sem repasse) vai como do_grupo.
      ...(grupoContexto.value ? corpoDono(f.responsavel_pessoa_id) : {}),
    })
    if (res.ok) {
      message.success('Anúncio publicado!')
      // O anúncio saiu, mas a produção da etiqueta pode ter falhado: avisa.
      const feito = await res.json().catch(() => ({}))
      if (feito?.producao_da_etiqueta_erro) message.warning(`O anúncio foi publicado, mas a produção da etiqueta não foi criada: ${feito.producao_da_etiqueta_erro}`, { duration: 9000 })
      else if (feito?.producao_da_etiqueta && feito.producao_da_etiqueta.vinculada === false) message.warning(`Produção “${feito.producao_da_etiqueta.nome}” ${feito.producao_da_etiqueta.produto_artesanal_criado ? 'criada na aba Produção' : 'já existia na aba Produção'}, mas ainda não foi vinculada ao anúncio: ela não tem registro com foto. Cadastre lá uma produção com foto para ela aparecer na vitrine.`, { duration: 12000 })
      else if (feito?.producao_da_etiqueta?.produto_artesanal_criado) message.info(`Produção “${feito.producao_da_etiqueta.nome}” criada na aba Produção.`, { duration: 6000 })
      showNovoModal.value = false; irMeusAnuncios()
    }
    else {
      const body = await res.json().catch(() => ({}))
      const msg: string = body?.error ?? 'Não foi possível publicar'
      // Cadastro fiscal: a solução está em outra tela — fica inline com a porta.
      if (/cadastro fiscal/i.test(msg)) erroPublicar.value = msg
      else message.error(msg)
    }
  } catch { message.error('Erro de conexão') } finally { criando.value = false }
}
async function alternarAtivo(p: Produto) {
  const r = await api.put(`/auth/produtos/${p.id}`, { ativo: !p.ativo })
  if (r.ok) irMeusAnuncios()
}
async function removerAnuncio(p: Produto) {
  const r = await api.delete(`/auth/produtos/${p.id}`)
  if (r.ok) { message.success('Anúncio excluído (pode ser recuperado em “Anúncios excluídos”)'); irMeusAnuncios() }
}

// ── Anúncios excluídos (lixeira de Meus/Nossos anúncios) ────────────────────
// GET /auth/produtos/excluidos segue a mesma lente de /meus; POST
// …/:id/restaurar exige `produtos / gerenciar` (o mesmo de excluir).
interface AnuncioExcluido extends Produto {
  /** Por que está na lixeira (2026-10-20): carimbo de exclusão, reprovação do grupo ou estoque zerado. */
  motivo_lixeira: 'excluido' | 'reprovado' | 'esgotado'
  lixeira_em: string
  excluido_em: string | null
  excluido_motivo: string | null
  excluido_por: { id: string; nome: string | null; username_slug: string | null } | null
  reprovado_em: string | null
  reprovado_motivo: string | null
  reprovado_por: { id: string; nome: string | null; username_slug: string | null } | null
}
const anunciosExcluidos = ref<AnuncioExcluido[]>([])
const anunciosExcluidosVisivel = ref(false)
const anunciosExcluidosLoading = ref(false)
const anuncioRestaurandoId = ref<string | null>(null)
useBackButtonClose(anunciosExcluidosVisivel)
function fmtDataExclusao(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('pt-BR')
}
async function carregarAnunciosExcluidos() {
  anunciosExcluidosLoading.value = true
  try {
    const r = await api.get('/auth/produtos/excluidos')
    if (r.ok) anunciosExcluidos.value = await r.json()
    else { anunciosExcluidos.value = []; message.error('Erro ao carregar anúncios excluídos') }
  } catch { message.error('Erro de conexão') }
  finally { anunciosExcluidosLoading.value = false }
}
function abrirAnunciosExcluidos() {
  anunciosExcluidosVisivel.value = true
  void carregarAnunciosExcluidos()
}
/** Anúncio da lixeira em recuperação: "Recuperar" abre a edição e o "Salvar" conclui (2026-10-20). */
const recuperandoAnuncio = ref<AnuncioExcluido | null>(null)
function recuperarAnuncio(a: AnuncioExcluido) {
  recuperandoAnuncio.value = a
  abrirEditar(a)
}
/**
 * Conclui a recuperação depois do PUT da edição.
 *
 * Só o EXCLUÍDO precisa do `restaurar` (limpa o carimbo de exclusão). O
 * reprovado não: a própria edição já zera a reprovação e devolve o anúncio à
 * fila do grupo — chamar `restaurar` depois dava "não está excluído nem
 * reprovado" como se fosse erro. O esgotado também não: na lente do grupo a
 * edição o manda à fila; na pessoal ele volta sozinho quando o estoque salvo
 * é > 0 (sem estoque, segue na lixeira).
 */
async function concluirRecuperacao(a: AnuncioExcluido): Promise<void> {
  const comEstoque = editForm.value.unidades_tipo.some((v) => (v.estoque ?? 0) > 0)
  if (a.motivo_lixeira === 'excluido') {
    anuncioRestaurandoId.value = a.id
    try {
      const r = await api.post(`/auth/produtos/${a.id}/restaurar`, {})
      if (!r.ok) {
        const body = await r.json().catch(() => null)
        message.error(body?.error ?? 'Alterações salvas, mas não foi possível recuperar o anúncio')
        return
      }
    } catch { message.error('Erro de conexão ao recuperar o anúncio'); return }
    finally { anuncioRestaurandoId.value = null }
  }
  if (grupoContexto.value) {
    message.success(comEstoque
      ? 'Anúncio recuperado — foi para a fila de aprovação do grupo'
      : 'Anúncio recuperado — foi para a fila de aprovação do grupo; ainda sem estoque, não aparece na feirinha até repor')
    return
  }
  if (a.motivo_lixeira === 'esgotado' && !comEstoque) {
    message.warning('Salvo, mas ainda sem estoque: o anúncio continua em “Anúncios excluídos” até ter unidades')
    return
  }
  message.success(a.motivo_lixeira === 'esgotado'
    ? 'Anúncio recuperado — está de volta à prateleira'
    : 'Anúncio recuperado — está pausado; reative quando quiser')
}

// ── Confirm pausing / removing a listing ────────────────────────────────────
// Both route through a warning dialog (same preset as the cart-remove confirm)
// so a tap on "Pausar venda" or the trash icon never mutates on first click.
// Reactivating a paused listing is non-destructive, so it stays immediate.
const anuncioToPause = ref<Produto | null>(null)
const anuncioToRemove = ref<Produto | null>(null)
// Bridge the nullable confirm refs to boolean open/close refs so the mobile/
// system back button closes the confirmation dialog (instead of leaving Mercado).
const anuncioPauseOpen = computed<boolean>({
  get: () => anuncioToPause.value !== null,
  set: (v) => { if (!v) anuncioToPause.value = null },
})
const anuncioRemoveOpen = computed<boolean>({
  get: () => anuncioToRemove.value !== null,
  set: (v) => { if (!v) anuncioToRemove.value = null },
})
useBackButtonClose(anuncioPauseOpen)
useBackButtonClose(anuncioRemoveOpen)
function confirmarPausar(p: Produto) { anuncioToPause.value = p }
// Reativar também confirma: a tag no canto do card é pequena e um toque
// errado colocaria o anúncio de volta no mercado sem ninguém querer.
const anuncioToReactivate = ref<Produto | null>(null)
const anuncioReactivateOpen = computed<boolean>({
  get: () => anuncioToReactivate.value !== null,
  set: (v) => { if (!v) anuncioToReactivate.value = null },
})
useBackButtonClose(anuncioReactivateOpen)
function confirmarReativar(p: Produto) { anuncioToReactivate.value = p }
async function doReativarConfirmed() {
  const p = anuncioToReactivate.value
  anuncioToReactivate.value = null
  if (p) await alternarAtivo(p)
}
function confirmarRemover(p: Produto) { anuncioToRemove.value = p }
async function doPausarConfirmed() {
  const p = anuncioToPause.value
  anuncioToPause.value = null
  if (p) await alternarAtivo(p)
}
async function doRemoverConfirmed() {
  const p = anuncioToRemove.value
  anuncioToRemove.value = null
  if (p) await removerAnuncio(p)
}

// ── Editar produto ──────────────────────────────────────────────────────────
// Mirrors the Anunciar-produto modal, but prefilled and saving via
// PUT /auth/produtos/:id. Existing variants carry their `id` (edited in place,
// price changes write a new price-history row, "adicionar estoque" mints units);
// new rows have a null id and are created. Removed existing variants are sent as
// `{ id, ativo: false }`. Photos are managed live against the existing listing.
interface EditVariante {
  id: string | null
  unidade: string
  quantidade_por_unidade: number | null
  rotulo: string
  preco: number | null
  // Current available stock, editable to an absolute value (existing variants
  // reconcile to it server-side; new variants mint it).
  estoque: number | null
}
const showEditarModal = ref(false)
// Modal de etiquetas do card (2026-10-26).
const showTagsModal = ref(false)
useBackButtonClose(showTagsModal)
// O texto do cadastro, da edição e do modal do card: diz os DOIS lugares onde
// a etiqueta aparece (antes só falava de Finanças, onde ela fica atrás de um botão).
const EXPLICACAO_ETIQUETAS = `Até 4 etiquetas por anúncio. A etiqueta aparece no anúncio e vira filtro no topo da ${NOME_DA_FEIRINHA} para quem compra. Em Finanças, o botão "Por etiqueta" soma ganhos e gastos de cada uma.`
const tagsAnuncio = ref<{ id: string | null; titulo: string | null; nomes: string[]; salvando: boolean; moderacao: boolean }>({ id: null, titulo: null, nomes: [], salvando: false, moderacao: false })
function abrirTagsAnuncio(p: { id: string; titulo: string | null; tags?: { id: string; nome: string }[] }) {
  tagsAnuncio.value = { id: p.id, titulo: p.titulo, nomes: (p.tags ?? []).map((t) => t.nome), salvando: false, moderacao: false }
  void carregarTagsExistentes()
  showTagsModal.value = true
  // 2026-11-29: o modal já abre com o cursor no campo de escrever.
  void nextTick(() => abrirCampoDeEtiqueta('[data-tags-modal]'))
}
// Moderação da plataforma (2026-11-19): quem tem o acesso de moderação vê o
// lápis das etiquetas em QUALQUER card do feed e corrige ali mesmo. Fora da
// lente de grupo, como toda tela de administração (o servidor confere o grant).
const podeModerarEtiquetas = computed(() => authStore.hasModerationAccess && !grupoContexto.value)
function abrirTagsModeracao(p: { id: string; titulo: string | null; tags?: { id: string; nome: string }[] }) {
  tagsAnuncio.value = { id: p.id, titulo: p.titulo, nomes: (p.tags ?? []).map((t) => t.nome), salvando: false, moderacao: true }
  void carregarTagsExistentes()
  showTagsModal.value = true
  // 2026-11-29: o modal já abre com o cursor no campo de escrever.
  void nextTick(() => abrirCampoDeEtiqueta('[data-tags-modal]'))
}
async function salvarTagsAnuncio() {
  const t = tagsAnuncio.value
  if (!t.id || t.salvando) return
  t.salvando = true
  try {
    const res = await api.put(t.moderacao ? `/auth/moderacao/produtos/${t.id}/tags` : `/auth/produtos/${t.id}/tags`, { tags: t.nomes })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(body?.error ?? 'Não foi possível salvar as etiquetas'); return }
    const alvo = meusAnuncios.value.find((p) => p.id === t.id)
    if (alvo) alvo.tags = body.tags ?? []
    // No feed: recarrega, porque os botões de filtro do topo mudam junto.
    if (t.moderacao) void loadProdutos()
    showTagsModal.value = false
    message.success('Etiquetas salvas')
  } catch { message.error('Erro de conexão') }
  finally { t.salvando = false }
}
// Etiquetas do dono da lente (2026-10-26) — sugestões para tocar e colocar.
const tagsExistentes = ref<{ id: string; nome: string; anuncios: number }[]>([])
// E as mais usadas na feira inteira (2026-11-19): quem ia escrever "horta" vê
// "hortaliças" já existindo e toca nela — é o que mantém curto o filtro do feed.
const tagsDaFeira = ref<EtiquetaDaFeira[]>([])
async function carregarTagsExistentes() {
  const [minhas, feira] = await Promise.all([
    api.get('/auth/tags').then((r) => (r.ok ? r.json() : [])).catch(() => []),
    api.get('/auth/tags/sugestoes').then((r) => (r.ok ? r.json() : [])).catch(() => []),
  ])
  tagsExistentes.value = Array.isArray(minhas) ? minhas : []
  tagsDaFeira.value = Array.isArray(feira) ? feira : []
}
const chaveEtiqueta = (nome: string) => nome.trim().replace(/\s+/g, ' ').toLowerCase()
/** Sugestões para tocar: primeiro as do dono da lente, depois as da feira. Na moderação, só as da feira (as "minhas" são de quem modera, não do anúncio). */
function tagsSugeridas(escolhidas: string[], soDaFeira = false) {
  const tem = new Set(escolhidas.map(chaveEtiqueta))
  const out: { id: string; nome: string }[] = []
  const por = (id: string, nome: string) => {
    const k = chaveEtiqueta(nome)
    if (tem.has(k)) return
    tem.add(k)
    out.push({ id, nome })
  }
  if (!soDaFeira) for (const t of tagsExistentes.value) por(t.id, t.nome)
  for (const t of tagsDaFeira.value) por(`feira:${t.chave}`, t.nome)
  return out
}
watch(showEditarModal, (v) => { if (v) void carregarTagsExistentes() })
useBackButtonClose(showEditarModal)
const salvandoEdicao = ref(false)
/** "Recuperar anúncio?" — confirmação do "Salvar e recuperar" (2026-10-20). */
const showConfirmarRecuperar = ref(false)
useBackButtonClose(showConfirmarRecuperar)
async function confirmarRecuperar() {
  if (salvandoEdicao.value) return
  await salvarEdicao()
  showConfirmarRecuperar.value = false
}
// Fechou a edição sem salvar: não é mais uma recuperação pela lixeira
// (recuperandoAnuncio é declarado antes, junto da lixeira; o watch fica aqui
// porque precisa destes refs já criados — const não é içado).
watch(showEditarModal, (aberto) => { if (!aberto && !salvandoEdicao.value) recuperandoAnuncio.value = null })
const editandoProdutoId = ref<string | null>(null)
const editForm = ref<{
  /** Etiquetas (2026-10-26). */
  tags: string[];
  titulo: string; descricao: string;
  unidades_tipo: EditVariante[];
  responsavel_pessoa_id: string | null;
  /** D80: origem animal + registro da inspeção sanitária. */
  origem_animal: boolean; registro_sanitario: string;
}>({ titulo: '', descricao: '', unidades_tipo: [], responsavel_pessoa_id: null, tags: [], origem_animal: false, registro_sanitario: '' })
const editVariantesRemovidas = ref<string[]>([])
const editImagens = ref<ProdutoImg[]>([])
const editUploadingImg = ref(false)

// D42: trilha do "de quem é" (GET /auth/produtos/:id/responsavel-historico),
// mostrada no modal de edição sob a lente. Falha em silêncio: é leitura extra.
interface ResponsavelHistoricoLinha {
  id: string
  origem: 'criacao' | 'herdado' | 'edicao'
  registrado_em: string
  pessoa_nome: string | null
  responsavel: { id: string; nome: string } | null
  registrado_por: { nome?: string | null; username_slug?: string | null } | null
}
const RESPONSAVEL_ORIGEM: Record<string, string> = {
  criacao: 'no anúncio',
  herdado: 'herdada da produção',
  edicao: 'alterada',
}
const responsavelHistorico = ref<ResponsavelHistoricoLinha[]>([])
const loadingResponsavelHistorico = ref(false)
async function carregarResponsavelHistorico(produtoId: string) {
  responsavelHistorico.value = []
  if (!grupoContexto.value) return
  loadingResponsavelHistorico.value = true
  try {
    const r = await api.get(`/auth/produtos/${produtoId}/responsavel-historico`)
    if (r.ok) responsavelHistorico.value = await r.json()
  } catch { /* trilha é leitura extra; o formulário segue */ } finally { loadingResponsavelHistorico.value = false }
}

function abrirEditar(p: Produto) {
  editandoProdutoId.value = p.id
  void carregarResponsavelHistorico(p.id)
  editForm.value = {
    titulo: p.titulo ?? '',
    descricao: p.descricao ?? '',
    unidades_tipo: (p.variantes ?? []).map((v) => ({
      id: v.id,
      unidade: v.unidade ?? 'kg',
      quantidade_por_unidade: v.quantidade_por_unidade,
      rotulo: v.rotulo ?? '',
      preco: v.preco,
      estoque: v.disponivel,
    })),
    responsavel_pessoa_id: donoDoForm(p),
    tags: (p.tags ?? []).map((t) => t.nome),
    origem_animal: p.origem_animal === true,
    registro_sanitario: p.registro_sanitario ?? '',
  }
  editVariantesRemovidas.value = []
  editImagens.value = [...(p.imagens ?? [])]
  provenanciaCarregada.value = false
  void carregarProvenancia()
  showEditarModal.value = true
}

function addEditVariante() {
  editForm.value.unidades_tipo.push({ id: null, unidade: 'kg', quantidade_por_unidade: 1, rotulo: '', preco: null, estoque: 1 })
}
function removeEditVariante(i: number) {
  const v = editForm.value.unidades_tipo[i]
  if (v?.id) editVariantesRemovidas.value.push(v.id)
  editForm.value.unidades_tipo.splice(i, 1)
}

async function onPickEditImagem(e: Event) {
  const input = e.target as HTMLInputElement
  const original = input.files?.[0]
  if (!original || !editandoProdutoId.value) return
  editUploadingImg.value = true
  try {
    // Reduz no navegador antes de enviar (economia de dados; HEIC vira JPEG). O servidor normaliza ao guardar.
    let file: File
    try { file = await comprimirParaUpload(original) }
    catch (e) { message.error(`Não deu para preparar a imagem: ${e instanceof Error ? e.message : 'erro desconhecido'}`); return }
    const form = new FormData()
    form.append('file', file, file.name)
    const di = getDeviceInfo()
    const res = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authStore.sessionToken}`,
        'x-device-info': JSON.stringify({
          user_agent: di.user_agent, device_type: di.device_type,
          screen_resolution: di.screen_resolution,
          screen_color_depth: di.screen_color_depth, pixel_ratio: di.pixel_ratio,
        }),
      },
      body: form,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data?.imagem?.id) { message.error(data?.error ?? data?.message ?? 'Falha ao enviar imagem'); return }
    // Attach to the listing right away so a cancelled edit still keeps the photo.
    const r2 = await api.post(`/auth/produtos/${editandoProdutoId.value}/imagens`, { imagem_id: data.imagem.id })
    if (!r2.ok) { message.error('Falha ao adicionar foto ao anúncio'); return }
    const added = await r2.json().catch(() => ({}))
    editImagens.value.push({
      id: added?.id ?? data.imagem.id,
      imagem_url: data.imagem.imagem_url ?? '',
      principal: editImagens.value.length === 0,
    })
    await recarregarAnuncios()
  } catch { message.error('Erro ao enviar imagem') } finally { editUploadingImg.value = false; input.value = '' }
}

/**
 * Refresh the Anúncios list after an edit that lands on the server OUTSIDE the
 * modal's save. Photos attach and detach immediately (so a cancelled edit still
 * keeps them), and since any edit to a grupo listing returns it to the approval
 * queue, the list would otherwise keep showing a listing that is no longer
 * approved — or miss a cover change — until the user navigated away and back.
 *
 * Refetches in place instead of calling `irMeusAnuncios()`: that also flips
 * `venderView`, which is needless churn while the edit modal is open on top.
 */
async function recarregarAnuncios() {
  try {
    const r = await api.get('/auth/produtos/meus')
    if (r.ok) meusAnuncios.value = await r.json()
  } catch { /* the list just stays as it was */ }
}

// Photo removal detaches from the listing immediately (not on the modal's
// save), so the × routes through the same warning-dialog pattern as the other
// destructive acts instead of deleting on first tap.
const editImagemToRemove = ref<ProdutoImg | null>(null)
const editImagemRemoveOpen = computed<boolean>({
  get: () => editImagemToRemove.value !== null,
  set: (v) => { if (!v) editImagemToRemove.value = null },
})
useBackButtonClose(editImagemRemoveOpen)
async function doRemoverEditImagemConfirmed() {
  const img = editImagemToRemove.value
  editImagemToRemove.value = null
  if (img) await removerEditImagem(img)
}

async function removerEditImagem(img: ProdutoImg) {
  if (!editandoProdutoId.value) return
  const r = await api.delete(`/auth/produtos/${editandoProdutoId.value}/imagens/${img.id}`)
  if (r.ok) {
    editImagens.value = editImagens.value.filter((x) => x.id !== img.id)
    await recarregarAnuncios()
  } else message.error('Falha ao remover foto')
}

async function salvarEdicao() {
  if (!editandoProdutoId.value) return
  salvandoEdicao.value = true
  try {
    const f = editForm.value
    const patch: Record<string, unknown>[] = f.unidades_tipo.map((v) => {
      const row: Record<string, unknown> = v.id ? { id: v.id } : {}
      row.unidade = v.unidade
      row.quantidade_por_unidade = v.quantidade_por_unidade
      row.rotulo = v.rotulo.trim() || null
      if (v.preco != null) row.preco = v.preco
      // Existing variant → set absolute stock; new variant → mint initial stock.
      if (v.estoque != null && v.estoque >= 0) {
        if (v.id) row.quantidade_disponivel = v.estoque
        else row.quantidade_inicial = v.estoque
      }
      return row
    })
    for (const id of editVariantesRemovidas.value) patch.push({ id, ativo: false })
    const res = await api.put(`/auth/produtos/${editandoProdutoId.value}`, {
      titulo: f.titulo.trim(),
      descricao: f.descricao.trim(),
      tags: f.tags,
      unidades_tipo_patch: patch,
      // D80: origem animal + registro da inspeção sanitária.
      origem_animal: f.origem_animal,
      registro_sanitario: f.origem_animal ? f.registro_sanitario.trim() : null,
      // "De quem é" (D42): null = quem publicou; 'grupo' = do grupo (2026-10-20).
      ...(grupoContexto.value ? corpoDono(f.responsavel_pessoa_id, true) : {}),
      // Vínculos de produção não passam por aqui (modal próprio, pelo ícone do card).
    })
    if (res.ok) {
      const recuperando = recuperandoAnuncio.value && recuperandoAnuncio.value.id === editandoProdutoId.value ? recuperandoAnuncio.value : null
      recuperandoAnuncio.value = null
      if (recuperando) await concluirRecuperacao(recuperando)
      else message.success(grupoContexto.value ? 'Anúncio atualizado — foi para a fila de aprovação do grupo' : 'Anúncio atualizado!')
      showEditarModal.value = false
      irMeusAnuncios()
      // Editado a partir da lixeira: a lista de lá muda (recuperado / estoque reposto sai dela).
      if (anunciosExcluidosVisivel.value) void carregarAnunciosExcluidos()
    }
    else {
      const body = await res.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível salvar')
    }
  } catch { message.error('Erro de conexão') } finally { salvandoEdicao.value = false }
}

// ── Modo / init ──────────────────────────────────────────────────────────────
// ── Gate do modo Venda ──────────────────────────────────────────────────────
// O primeiro toque em "Vender" de quem ainda não vende abre a SOLICITAÇÃO de
// autorização (VendedorOnboarding → fila de moderação, aba Vendedores do
// /moderacao) em vez da área de venda. Libera:
//   • vendedor com cadastro APROVADO (tier anunciar); ou
//   • quem participa de algum GRUPO — há papéis de venda que não anunciam
//     (entregador, conferente, aprovador de anúncios), e a autorização de
//     vender pelo grupo é da PESSOA que anuncia (gate mantido no
//     abrirNovoProduto), não um pré-requisito para operar as abas.
// Cache positivo por sessão: aprovado uma vez, não re-checa a cada toque; o
// negativo re-checa sempre (a aprovação pode ter saído entre um toque e outro).
const vendaLiberada = ref(false)
async function podeEntrarVenda(): Promise<boolean> {
  if (vendaLiberada.value) return true
  try {
    const r = await api.get('/auth/vendedor/tier')
    if (r.ok) {
      const t = await r.json()
      if (t?.anunciar?.liberado) { vendaLiberada.value = true; return true }
    }
    const g = await api.get('/auth/grupos')
    if (g.ok) {
      const grupos = await g.json()
      if (Array.isArray(grupos) && grupos.length > 0) { vendaLiberada.value = true; return true }
    }
    return false
  } catch {
    // Rede fora: deixa entrar — anunciar continua gateado no servidor.
    return true
  }
}

/** O aplicativo abre em Minhas/Nossas vendas? (GET /auth/vendedor/inicio) */
async function abreEmVendas(): Promise<boolean> {
  try {
    const r = await api.get('/auth/vendedor/inicio')
    if (!r.ok) return false
    return (await r.json())?.vender === true
  } catch { return false }
}

/**
 * O grupo da lente pode entrar na área de vender? (2026-12-13, pedido da
 * operadora.) Grupo sem a venda aprovada se comporta como a pessoa sem
 * aprovação: não entra, e abre o formulário "Vender pelo grupo". Só barra
 * quando o servidor diz com todas as letras que NÃO está autorizado; sem
 * resposta (rede, servidor antigo) deixa entrar, e o servidor barra as ações.
 * O "sim" fica guardado por grupo; o "não" é perguntado de novo a cada vez,
 * porque a aprovação pode ter saído entre um toque e outro.
 */
const grupoVendaLiberada = ref<Record<string, boolean>>({})
async function grupoPodeEntrarVenda(grupoId: string): Promise<boolean> {
  if (grupoVendaLiberada.value[grupoId]) return true
  try {
    const r = await api.get(`/auth/grupos/${grupoId}/vendedor-autorizacao/status`)
    if (!r.ok) return true
    const st = await r.json()
    if (st?.autorizado === false) return false
    grupoVendaLiberada.value[grupoId] = true
    return true
  } catch { return true }
}
// Rede de segurança para os outros caminhos que levam a Vender (link de
// aviso, abertura do app, Voltar do celular): chegou em Vender com um grupo
// sem a venda aprovada, volta para Comprar e abre o formulário.
watch([() => modo.value, () => grupoContexto.value?.id], async ([m, gid]) => {
  if (m !== 'vender' || !gid || grupoContexto.value?.consulta) return
  if (await grupoPodeEntrarVenda(gid)) return
  if (modo.value !== 'vender' || grupoContexto.value?.id !== gid) return
  modo.value = 'comprar'
  comprarView.value = 'produtos'
  showGrupoVendedorOnboarding.value = true
}, { immediate: true })

function setModo(m: 'comprar' | 'vender') {
  // Sob a lente: o grupo com a venda aprovada entra; o que ainda não tem vê
  // o formulário "Vender pelo grupo" no lugar (como a pessoa sem aprovação
  // vê o "Quero vender"). Dentro de Vender, cada superfície continua
  // explicando a própria trava de permissão (GrupoAcessoPainel).
  if (m === 'vender' && grupoContexto.value) {
    const gid = grupoContexto.value.id
    void (async () => {
      if (await grupoPodeEntrarVenda(gid)) aplicarModo('vender')
      else showGrupoVendedorOnboarding.value = true
    })()
    return
  }
  if (m === 'vender') {
    void (async () => {
      if (await podeEntrarVenda()) aplicarModo('vender')
      else showVendedorOnboarding.value = true
    })()
    return
  }
  aplicarModo(m)
}
function aplicarModo(m: 'comprar' | 'vender') {
  guardarScrollFeirinha()
  modo.value = m
  // O botão "Vender" abre sempre em Minhas/Nossas vendas (2026-12-07, pedido
  // da operadora): é o que quem vende vem olhar, pedido novo e o que separar.
  // Antes abria na última sub-aba visitada, com Meus anúncios de padrão. A
  // volta de outra página e o Voltar do celular continuam devolvendo a
  // sub-aba em que a pessoa estava (tabMemoria / applyTab).
  if (m === 'vender') venderView.value = 'vendas'
  // Recarrega a sub-aba em que o lado abre: o que a pessoa vê ao chegar é o
  // estado de agora (em Comprar, a lembrada da última visita).
  recarregarAbaAtual()
  if (m === 'comprar' && comprarView.value === 'produtos') void restaurarScrollFeirinha()
  pushTabHistory()
}

// ── Browser-back traverses the nested tabs + bottom-menu mode ────────────────
// Each user-initiated tab/mode switch (the teleported sub-tabs, the bottom
// Compra/Venda buttons, and the swipe gesture that routes through them) pushes a
// no-URL history entry tagged with the resulting snapshot — the same technique
// the modals use via useBackButtonClose. The popstate handler restores the
// snapshot the user backed into, so Back walks the tab trail before leaving
// Mercado instead of jumping straight off the page.
interface MercadoTab { modo: 'comprar' | 'vender'; comprarView: 'produtos' | 'compras'; venderView: 'anuncios' | 'vendas' | 'aprovar' | 'entregas' | 'entregas-historico' }
const DEFAULT_TAB: MercadoTab = { modo: 'comprar', comprarView: 'produtos', venderView: 'vendas' }
let restoringTab = false
function tabSnapshot(): MercadoTab {
  return { modo: modo.value, comprarView: comprarView.value, venderView: venderView.value }
}

// The history.state snapshot below survives a reload (same history entry), but
// NOT navigating away and back — swiping left off `aprovar` hands the gesture
// to TopMenu, which routes to /gastos, and coming back lands on a fresh entry
// with no snapshot, dumping the user on the default tab. Mirroring the snapshot
// into sessionStorage gives Mercado a memory that outlives the route change, so
// returning from Nossas Finanças puts you back on the sub-view you left from.
const tabMemoria = ref<MercadoTab>({ ...DEFAULT_TAB })
persistRef('mercado:tab', tabMemoria)
// Not `immediate` — the persisted value must survive setup untouched so
// onMounted can read what the *previous* visit left behind.
watch([modo, comprarView, venderView], () => { tabMemoria.value = tabSnapshot() })
function sameTab(a: MercadoTab | undefined | null, b: MercadoTab): boolean {
  return !!a && a.modo === b.modo && a.comprarView === b.comprarView && a.venderView === b.venderView
}
// Push the current (already-applied) tab state. Skips duplicates (re-selecting
// the active tab) and never runs while restoring from a back navigation.
function pushTabHistory() {
  if (restoringTab) return
  const snap = tabSnapshot()
  if (sameTab(history.state?.mercadoTab, snap)) return
  // `feedRolado` é o marcador do "Voltar sobe o feed" (voltarAoTopoDoFeed) e
  // vale só para a entrada dele — não acompanha a entrada da aba.
  const { feedRolado: _feedRolado, ...estado } = history.state ?? {}
  history.pushState({ ...estado, mercadoTab: snap }, '')
}
// Feed rolado: o Voltar do celular sobe ao topo (busca, filtros e etiquetas)
// antes de sair ou de trocar de aba.
useVoltarAoTopoDoFeed(() => modo.value === 'comprar' && comprarView.value === 'produtos')
// Apply a snapshot without pushing (used by popstate). Reuses the same loaders
// the click handlers do so the active list refreshes. No-op when already there
// — which also makes "back to close a modal" leave the tabs untouched.
function applyTab(snap: MercadoTab) {
  if (sameTab(snap, tabSnapshot())) return
  restoringTab = true
  try {
    // Back between tabs should feel like tapping them — same scroll memory.
    guardarScrollFeirinha()
    modo.value = snap.modo
    if (snap.modo === 'comprar') {
      if (snap.comprarView === 'compras') irMinhasCompras()
      else { comprarView.value = 'produtos'; loadProdutos(); void restaurarScrollFeirinha() }
    } else {
      if (snap.venderView === 'vendas') irMinhasVendas()
      // The aprovar queue only exists in grupo context — a stale snapshot
      // (context switched off meanwhile) falls back to anúncios. Entregas
      // and its histórico always render (locked door without grants), so they
      // restore as-is.
      else if (snap.venderView === 'aprovar' && grupoContexto.value && podeVer('produtos')) irAprovarAnuncios()
      else if (snap.venderView === 'entregas') irEntregas()
      else if (snap.venderView === 'entregas-historico') irHistoricoEntregas()
      else irMeusAnuncios()
    }
  } finally {
    restoringTab = false
  }
}
function onTabPopState(e: PopStateEvent) {
  // Back consumido por um modal/lote (useBackButtonClose tagueia o evento):
  // as abas não se movem — um Back fecha UMA coisa só. Sem isto, fechar o
  // "Pagar com PIX" com o Back também "voltava de tela".
  if ((e as PopStateEvent & { __backCloseHandled?: boolean }).__backCloseHandled) return
  const snap = (e.state && (e.state as { mercadoTab?: MercadoTab }).mercadoTab) || null
  // Entrada SEM snapshot = marker de popover consumido invisível ou a
  // entrada-base da rota (chegada por deep-link não empurra snapshot).
  // Aplicar DEFAULT_TAB aqui jogava o usuário de volta à prateleira; sem
  // snapshot, as abas ficam onde estão e o próximo Back segue o rumo normal.
  if (snap) applyTab(snap)
}

// ── Arrastar entre as sub-vistas do Mercado ────────────────────────────────
// Mesmo motor das outras faixas (`utils/swipePager.ts`, via useSubTabSwipe);
// a cópia local do gesto saiu em 2026-10-22. A lista depende do modo ativo e
// espelha a ordem dos n-tab-pane da faixa teleportada — inclusive `aprovar`,
// que é a ponta esquerda e só existe na lente de grupo. Entregas e o
// histórico sempre existem (porta trancada sem grant), então são sempre
// alvos; o histórico fecha a faixa.
const subVistasDoMercado = computed<readonly string[]>(() =>
  modo.value === 'comprar'
    ? ['produtos', 'compras']
    : [
        ...(grupoContexto.value ? ['aprovar', 'anuncios', 'vendas'] : ['anuncios', 'vendas']),
        'entregas',
        'entregas-historico',
      ],
)
useSubTabSwipe({
  subViews: () => subVistasDoMercado.value,
  current: () => (modo.value === 'comprar' ? comprarView.value : venderView.value) as string,
  onChange: (next) => {
    if (modo.value === 'comprar') onComprarViewChange(next)
    else onVenderViewChange(next)
  },
})

onMounted(async () => {
  try {
    const r = await api.get('/auth/pagamento/status')
    if (r.ok) {
      const d = await r.json()
      pixConfigurado.value = d.pix_configurado ?? false
    }
  } catch { /* ignore */ }
  // Prazo do aceite automático de devoluções, escrito nas telas.
  void carregarModoPagamento()
  loadProdutos()
  loadEnderecos()
  loadWhatsapps()
  loadCpf()
  loadMeusGruposCompra()
  // Silent — feeds `produtosComprados` so the "Sua nota" widget shows up on
  // the card grid without waiting for the user to open the Compras tab.
  loadMinhasCompras()
  // Idempotent — TopMenu also hydrates the cart on login. Calling here too
  // covers landing directly on /mercado after a refresh (TopMenu's onMounted
  // runs in parallel; either path populates the store before the user can
  // click "+" on a card).
  cartStore.hydrate()
  // Scroll happens inside #app-scroll (App.vue); fall back to window if absent.
  ;(appScrollEl() ?? window).addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('popstate', onTabPopState)
  // Restore the nested tab + bottom-menu position the user was on before a
  // reload. The latest tab snapshot lives in history.state (which the browser
  // preserves for the current entry across reloads); apply it before deep-link
  // handling so an explicit ?conversa=/?produto= link still wins. Open modals
  // are restored separately by the persistRef block above.
  // history.state wins (it is the more specific "this exact entry" record);
  // the sessionStorage memory is the fallback for arriving on a fresh entry
  // after navigating away. applyTab already downgrades a stale `aprovar` to
  // `anuncios` when the grupo lens is no longer active.
  // `?aba=` states the sub-view outright (the post-login landing, the profile
  // page's sub-tab strip), so restoring the remembered tab first would fetch
  // and paint the *other* view for a frame before the deep-link corrects it.
  const savedTab = (history.state as { mercadoTab?: MercadoTab } | null)?.mercadoTab ?? tabMemoria.value
  if (savedTab && !route.query.aba) applyTab(savedTab)
  await handleDeepLink()
  // Volta de um desvio (ex.: abrir o anúncio de um item): reabre o lote que
  // estava expandido em Compras/Vendas feitas.
  restaurarLotesAbertos()
  // After the tab snapshot and any deep-link have settled, so we scroll within
  // the sub-view the user actually lands on. Returning from a provenance detour
  // is the more specific intent and wins; otherwise put the shelf back where it
  // was before the user swiped off to another route. Only one of the two ever
  // runs — both write scrollTop on the same container.
  if (!await restaurarProdutoVisivel()) void restaurarScrollFeirinha()
  // If a reload restored an open create/vincular modal, refresh its provenance
  // option lists (they were persisted for instant render; this re-fetches them).
  if (showNovoModal.value || showVincularModal.value) carregarProvenancia()
})

onBeforeUnmount(() => {
  pararPixAutomatico()
  // Leaving Mercado entirely (TopMenu's sideways route swipe to Nossas
  // Finanças, a bottom-menu jump, a deep link out). None of those go through
  // the tab handlers, so this is the only chance to record where the shelf was.
  guardarScrollFeirinha()
  ;(appScrollEl() ?? window).removeEventListener('scroll', onScroll)
  window.removeEventListener('popstate', onTabPopState)
  // Leave with a clean cart-modal flag. It lives in the store (shared with the
  // global CartIcon), so if we left it true on unmount the modal would silently
  // re-open the next time Mercado mounts.
  cartStore.showModal = false
})

/**
 * Bell → mercado deep-links land here. `?conversa=<compraId>` opens the chat
 * for that order; `?compra=<id>` is a placeholder for a future "open this
 * order" landing — for now we just switch into the "compras" view;
 * `?produto=<id>` lands from a seller's profile (UserProfile.vue) and opens
 * the product modal so the buy flow is one tap away.
 */
// ── Modal "o que aconteceu com meu pedido" ─────────────────────────────
// Aberto pelo deep-link das notificações de status (`?compra=&evento=`).
// Texto por tipo de evento; o pedido em si (itens, total, status atual) é
// lido da lista de compras já carregada.
interface EventoPedidoInfo { icone: string; titulo: string; explicacao: string }
const EVENTO_PEDIDO_INFO: Record<string, EventoPedidoInfo> = {
  // Aberto pelo link "Ver histórico do pedido" do card (sem etapa a destacar):
  // mesma linha do tempo, só a explicação é genérica.
  historico: {
    icone: '🕓', titulo: 'Histórico do pedido',
    explicacao: 'Cada etapa do seu pedido, quem fez e quando — do pedido criado ao comprovante, pagamento, separação, conferência e entrega.',
  },
  pedido_pago: {
    icone: '✅', titulo: 'Pagamento confirmado',
    explicacao: 'O vendedor confirmou que recebeu o seu Pix. Agora ele vai separar e conferir os itens antes da entrega — você recebe um aviso a cada etapa.',
  },
  pedido_separado: {
    icone: '🧺', titulo: 'Pedido separado',
    explicacao: 'O vendedor já separou os itens do seu pedido. O próximo passo é a conferência, antes de sair para entrega.',
  },
  pedido_conferido: {
    icone: '☑️', titulo: 'Pedido conferido',
    explicacao: 'Os itens foram conferidos e o pedido está pronto. A próxima etapa é a entrega (ou a retirada, se você escolheu buscar).',
  },
  pedido_entregue: {
    icone: '📦', titulo: 'Pedido entregue',
    explicacao: 'O vendedor marcou o pedido como entregue. Se algo não chegou, use "Não recebi" no item.',
  },
  pedido_entrega_falhou: {
    icone: '⚠️', titulo: 'Entrega não realizada',
    explicacao: 'Quem foi entregar o seu pedido não conseguiu. O motivo está na linha destacada abaixo. O pedido continua aguardando entrega: fale com quem vende para combinar um novo dia, horário ou ponto de encontro.',
  },
  pedido_revertido: {
    icone: '↩️', titulo: 'Etapa desfeita',
    explicacao: 'O vendedor desfez a última etapa do seu pedido — geralmente para corrigir um toque errado. O status atual aparece abaixo; nada mais muda para você.',
  },
  pedido_cancelado: {
    icone: '🚫', titulo: 'Pedido cancelado',
    explicacao: 'Este pedido foi cancelado antes do pagamento. Os itens voltaram para a prateleira; nenhum valor foi cobrado.',
  },
  pedido_reembolsado: {
    icone: '💸', titulo: 'Pedido reembolsado',
    explicacao: 'O vendedor marcou este pedido como reembolsado. No Pix manual, ele devolve o valor pelo banco e anexa o comprovante aqui — você recebe outro aviso para confirmar quando o dinheiro cair.',
  },
  devolucao_recebida: {
    icone: '📦', titulo: 'Produto devolvido recebido',
    explicacao: 'Quem vendeu registrou que recebeu de volta o produto da sua devolução, com foto e data. O reembolso segue o próprio caminho: o comprovante aparece no pedido quando for anexado.',
  },
  reembolso_comprovante: {
    icone: '🧾', titulo: 'Comprovante do reembolso',
    explicacao: 'O vendedor anexou o comprovante da devolução do seu dinheiro. Confira o comprovante no pedido e, quando o valor aparecer na sua conta, toque em "Recebi o reembolso".',
  },
}
const showEventoPedidoModal = ref(false)
// Back do celular fecha a linha do tempo em vez de sair do Mercado.
useBackButtonClose(showEventoPedidoModal)
const eventoPedidoModal = ref<{ tipo: string; compraId: string } | null>(null)
function abrirHistoricoCompra(c: Compra) {
  eventoPedidoModal.value = { tipo: 'historico', compraId: c.id }
  showEventoPedidoModal.value = true
}
const eventoPedidoCompra = computed(() => eventoPedidoModal.value ? compras.value.find((c) => c.id === eventoPedidoModal.value!.compraId) ?? null : null)
/** Aviso "pedido entregue" de um despacho: o pacote foi POSTADO (2026-12-13). */
const EVENTO_PEDIDO_POSTADO: EventoPedidoInfo = {
  icone: '📦', titulo: 'Pedido postado',
  explicacao: 'O vendedor entregou o seu pacote à transportadora: ele está a caminho, ainda não chegou. O código de rastreio fica no pedido. Se passar do prazo e nada chegar, use "Não recebi" no item.',
}
const eventoPedidoInfo = computed(() => {
  const tipo = eventoPedidoModal.value?.tipo
  if (!tipo) return null
  if (tipo === 'pedido_entregue' && ehDespacho(eventoPedidoCompra.value)) return EVENTO_PEDIDO_POSTADO
  return EVENTO_PEDIDO_INFO[tipo] ?? null
})
// Qual linha da timeline o aviso se refere: a última com a ação correspondente
// ao tipo da notificação (o aviso chega depois do evento ser gravado).
const EVENTO_ACAO: Record<string, string> = {
  pedido_pago: 'pagar', pedido_separado: 'separar', pedido_conferido: 'conferir', pedido_entregue: 'entregar',
  pedido_revertido: 'reverter', pedido_cancelado: 'cancelar', pedido_reembolsado: 'reembolsar',
  pedido_entrega_falhou: 'tentativa_entrega',
  devolucao_recebida: 'devolucao_recebida',
  reembolso_comprovante: 'reembolso_comprovante',
}
const eventoPedidoRowAtual = computed(() => {
  const c = eventoPedidoCompra.value
  const tipo = eventoPedidoModal.value?.tipo
  if (!c || !tipo) return null
  const rows = auditoriaRows(c, true)
  const acao = EVENTO_ACAO[tipo]
  for (let i = rows.length - 1; i >= 0; i--) {
    const key = rows[i]?.key
    if (key?.startsWith(`${acao}-`)) return key
  }
  return null
})

async function handleDeepLink() {
  const compraId = typeof route.query.compra === 'string' ? route.query.compra : null
  // `?evento=pedido_*`: vem junto do `?compra` nas notificações de mudança
  // de status (sino e push). Além de abrir o pedido, mostra um modal
  // explicando a etapa — quem toca no aviso quer saber "o que aconteceu?".
  const evento = typeof route.query.evento === 'string' ? route.query.evento : null
  // `?notificacoes=1`: junto do `?compra`, quando a compra acabou de ser
  // terminada FORA desta tela (comprovante compartilhado do app do banco,
  // ComprovanteCompartilhado.vue) — oferece o modal "Ative as notificações".
  const oferecerNotificacoes = route.query.notificacoes === '1'
  // `?venda=<compraId>`: deep-link do push "comprovante recebido" — abre
  // Vendas feitas com o lote do pedido já expandido, o comprovante e o botão
  // de baixa na cara. Cada toque a menos aqui é latência de baixa a menos.
  const vendaId = typeof route.query.venda === 'string' ? route.query.venda : null
  const produtoId = typeof route.query.produto === 'string' ? route.query.produto : null
  const anuncioId = typeof route.query.anuncio === 'string' ? route.query.anuncio : null
  // `?anunciar=<produto artesanal>`: o botão "anunciar" do card da produção
  // (2026-10-22) — abre Meus anúncios com o modal já preenchido com o pacote
  // que a tela de Produção deixou no sessionStorage (ver anunciarPrefill.ts).
  const anunciarDe = typeof route.query.anunciar === 'string' ? route.query.anunciar : null
  // `?aba=produtos|compras` opens a specific comprar sub-tab (used by the
  // sub-tab strip the user-profile page teleports into the TopMenu).
  const aba = typeof route.query.aba === 'string' ? route.query.aba : null
  if (compraId) {
    modo.value = 'comprar'
    comprasExpandidas.value[compraId] = true
    await irMinhasCompras()
    void rolarAteCompra(compraId)
    // Limpa a URL ANTES de abrir a linha do tempo, e espera (2026-11-21). Na
    // ordem inversa o replace caía em cima da entrada de histórico que o
    // Voltar consome para fechar o modal: o Voltar então navegava de volta
    // para ?compra=&evento=, este handler rodava de novo e REABRIA o modal —
    // no celular a linha do tempo "não fechava".
    await router.replace({ query: { ...route.query, compra: undefined, evento: undefined, notificacoes: undefined } })
    if (evento && EVENTO_PEDIDO_INFO[evento]) {
      eventoPedidoModal.value = { tipo: evento, compraId }
      showEventoPedidoModal.value = true
    } else if (oferecerNotificacoes) {
      oferecerNotificacoesDaCompra()
    }
  } else if (vendaId) {
    modo.value = 'vender'
    vendasExpandidas.value[vendaId] = true
    await irMinhasVendas()
    // O chip de status correspondente já selecionado: a notificação é sobre
    // "este pedido nesta etapa", então a lista abre filtrada nela — e o chip
    // vem do estado ATUAL do pedido (não do tipo do aviso), para o card
    // nunca sumir atrás de um filtro de etapa que ele já deixou.
    const venda = vendas.value.find((c) => c.id === vendaId)
    vendasStatusFiltro.value = venda ? chipDaVenda(venda) : null
    if (venda) {
      // O link aponta para ESTA venda: nenhum filtro pode escondê-la. Venda
      // já encerrada (entregue, cancelada, reembolsada — é o caso de quem
      // vem de um repasse) não está entre as pendentes, então o botão aceso
      // passa a ser o de todas as vendas; pendente segue no padrão.
      vendasModo.value = vendaPendente(venda) ? 'pendentes' : 'todas'
      // Período escolhido antes pelo usuário que deixa a venda de fora → Tudo.
      if (!vendasPeriodo.value.some((c) => c.id === vendaId)) {
        vendasPreset.value = 'all'
        vendasFromDate.value = null
        vendasToDate.value = null
      }
      // E a tela rola até o card (já expandido).
      await nextTick()
      setTimeout(() => {
        try { document.getElementById(`venda-card-${vendaId}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }) } catch { /* sem DOM */ }
      }, 300)
    }
    router.replace({ query: { ...route.query, venda: undefined } })
  } else if (produtoId) {
    // Deep-link to a single product → its dedicated, shareable page.
    router.replace({ name: 'produto', params: { id: produtoId } })
  } else if (anunciarDe) {
    modo.value = 'vender'
    await irMeusAnuncios()
    await router.replace({ query: { ...route.query, anunciar: undefined } })
    await abrirNovoProduto(consumirPrefill(anunciarDe))
  } else if (anuncioId) {
    // `?anuncio=<id>`: notificações do fluxo de aprovação (aguardando /
    // aprovado / reprovado). Quem pode aprovar cai na fila; os demais na
    // própria prateleira — o anúncio está num dos dois lugares.
    modo.value = 'vender'
    if (grupoContexto.value && podeAprovar('produtos')) await irAprovarAnuncios()
    else await irMeusAnuncios()
    router.replace({ query: { ...route.query, anuncio: undefined } })
  } else if (aba === 'inicio') {
    // Abertura do aplicativo (2026-12-07): quem tem anúncio na prateleira ou
    // venda esperando ação abre em Minhas/Nossas vendas; os demais, na
    // vitrine. A pergunta vai ao servidor (vale para a pessoa ou para o grupo
    // da lente); sem resposta, abre na vitrine.
    await router.replace({ query: { ...route.query, aba: undefined } })
    if (await abreEmVendas()) {
      modo.value = 'vender'
      await irMinhasVendas()
    } else {
      modo.value = 'comprar'
      comprarView.value = 'produtos'
    }
  } else if (aba === 'compras' || aba === 'produtos') {
    modo.value = 'comprar'
    if (aba === 'compras') await irMinhasCompras()
    else comprarView.value = 'produtos'
    router.replace({ query: { ...route.query, aba: undefined } })
  } else if (route.query.vender) {
    // `?vender=1` (D95): o aviso "a moderação pediu um documento" abre o
    // formulário "Quero vender", onde estão a mensagem e o campo da foto.
    modo.value = 'vender'
    // Mesma ordem do ?compra: URL limpa primeiro, modal depois.
    await router.replace({ query: { ...route.query, vender: undefined } })
    showVendedorOnboarding.value = true
  } else if (aba === 'vendas') {
    // Deep-link do lembrete matinal de baixas pendentes.
    modo.value = 'vender'
    await irMinhasVendas()
    router.replace({ query: { ...route.query, aba: undefined } })
  }
}
watch(() => route.query, () => { handleDeepLink() })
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

.tags-sugeridas
    display: flex
    flex-wrap: wrap
    gap: 6px
    margin-top: 6px
.tag-sugerida
    cursor: pointer

$tablet: 640px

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

.container
  width: 50%
  margin: 0 auto
  padding: 0 var(--n-padding-left, 16px)
  @media (max-width: $tablet)
    width: 100vw
  @media (min-width: $tablet)
    width: 45rem

// Per-view title at the top of each tab's content (Produtos, Minhas
// compras, Meus anúncios, Minhas vendas). Same values AtualizarPlanta.vue
// uses on its `<h1 class="titulo">Perfil da espécie</h1>` — class-scoped
// here so the rule doesn't accidentally re-style other h1s elsewhere on
// the page (e.g. inside modal cards).
.view-titulo
  color: white
  text-align: center
  font-weight: bold
  font-size: 1.3rem
  margin-top: 0.5rem
  margin-bottom: 0.22rem

.sub-toggle
  display: flex
  gap: 8px
  justify-content: center
  flex-wrap: wrap
  margin-bottom: 10px

// Sub-tab strip shared by Comprar (Produtos / Minhas compras) and Vender
// (Meus anúncios / Minhas vendas + "+ Anunciar"). Sticky-pinned just below
// the fixed TopMenu (~80px tall) so it's always at the top of the viewport
// whenever it's visible; collapses with a smooth `max-height` transition
// when `hideTabs` is true so the page content slides up into the freed
// space; on any upward scroll the strip re-expands right where the user is
// looking (the top of the screen) instead of wherever document flow would
// place it. Background matches TopMenu's dark band so the strip reads as
// an extension of the top chrome while stuck. The 160px max-height is sized
// to fit the Vender layout (tabs row + "+ Anunciar" row); max-height is an
// upper bound for the transition so the Comprar side (tabs only) is fine.
.subtabs-strip
  position: sticky
  top: 80px
  z-index: 50
  background-color: rgb(24, 24, 28)
  overflow: hidden
  max-height: 160px
  opacity: 1
  transition: max-height 0.25s ease, opacity 0.25s ease

  &.subtabs-hidden
    max-height: 0
    opacity: 0

// "+ Anúncio" button row inside the Anúncios tab content — sits centered
// right below the "Anúncios" h1 title. Was previously in its own sticky
// `.subtabs-strip-anunciar` below the icons row; that strip is gone
// because the button is now scoped to one tab (anúncios) and shouldn't
// follow the user onto Vendas.
.anunciar-row
  display: flex
  justify-content: center
  padding: 6px 0 8px

// Teleported Mercado sub-tab strip. Lives inside TopMenu's
// `.topmenu-actions-slot` (a `flex: 1` zone to the left of the
// cart/chat/notif icons), so we strip the card-style margin / bottom-
// border the default n-tabs ships with — every pixel of that 40-something-
// pixel-tall bar needs to count. The underline indicator stays (that's
// what `type="line"` is for), but flush with the icons-row baseline.
.mercado-subtabs
  flex: 1
  min-width: 0
  // Naive UI adds bottom-padding on `.n-tabs-nav` that pushes the underline
  // away from the row baseline. Zero it so the underline sits right at the
  // bottom edge of the iconsRow.
  :deep(.n-tabs-nav)
    padding-bottom: 0
  // Default tab-pane labels are roomy for a card header; here we're sharing
  // a 40px-ish bar with three icons, so trim the per-tab horizontal padding
  // a bit. Mobile-first: small phones get the most squeeze.
  :deep(.n-tabs-tab)
    padding-left: 6px
    padding-right: 6px
    font-size: 0.82rem
  // Hide the empty tab-pane content area the component injects below the
  // nav — we only want the nav strip here; the actual pane content is
  // rendered by Mercado further down via its own v-if blocks.
  :deep(.n-tab-pane)
    display: none

.search-container
  margin-bottom: 10px

.filtros-preco
  display: flex
  justify-content: space-between
  gap: 8px
  margin: 8px 0
.filtro-preco
  flex: 0 1 48%
  min-width: 0
.filtros-ordem
  display: flex
  justify-content: space-around
  gap: 6px
  margin: 8px 0

.ver-mais
  display: flex
  flex-direction: column
  align-items: center
  gap: 6px
  margin-top: 16px

.ver-mais-info
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)

// Nota do que ficou de fora da vitrine por causa da cidade pinada — discreta,
// abaixo da grade: explica a lista curta sem competir com os produtos.
.fora-da-area
  margin: 14px 0 0
  text-align: center
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.55)

.grid
  display: grid
  // Non-mobile: exactly two products per line. Was an `auto-fill, minmax(150px, 1fr)`
  // grid that filled 3+ columns on a wide desktop and made each card too narrow to
  // read the title/price/seller-row comfortably — two columns gives every card
  // the breathing room the carousel and details need.
  grid-template-columns: repeat(2, 1fr)
  // 20px: com os 20px de baixo do card e a linha fina, é o que separa um
  // anúncio do outro agora que o card não tem cor (ver ProdutoCard.vue).
  gap: 20px
  // On mobile, stack one product per line so the carousel and details get
  // the full viewport width instead of squeezing into a 2-column layout.
  @media (max-width: $tablet)
    grid-template-columns: 1fr

.produto-card
  position: relative
  overflow: hidden

// Seller header row on top of the card. `is-link` is only present when the
// seller has a username_slug (and so a profile to navigate to); grupo-sellers
// without a slug get the same visual but no pointer cursor / hover.
.produto-seller
  display: flex
  align-items: center
  gap: 10px
  padding: 8px 10px
  background-color: rgba(255, 255, 255, 0.03)

  &.is-link
    cursor: pointer
    &:hover
      background-color: rgba(255, 255, 255, 0.06)

.produto-seller-nome
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.82)
  font-weight: 500
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

// Photo carousel — same shape as MinhasPlantas's `.planta-carousel`. The
// `:deep` selector reaches into n-carousel's portaled internals so its slide
// container honours the fixed height and the images cover it.
// These `:deep` rules reach into the ProdutoCard children on the shelf, so they
// have to track that component's carousel styling — a stale fixed height here
// would put the cropped 200px landscape frame back on this page only. Sizing
// now comes from `` + the global `.carousel-fit*` classes.
:deep(.produto-carousel)
  width: 100%
  min-height: 200px
  // Shelf cards live in a scrollable list, so the photo has to leave room for
  // the title, price and buy controls beneath it — an uncapped portrait shot
  // pushed them off the bottom of the card. Bounded by both the viewport and an
  // absolute ceiling so it behaves on a tall desktop window too.
  --carousel-fit-max-h: min(48vh, 360px)
  // Fill the frame rather than letterboxing: a portrait photo tall enough to
  // hit the ceiling above gets its top and bottom cropped instead of showing
  // bars, so the shelf reads as a solid grid. Photos shorter than the ceiling
  // are untouched either way.
  --carousel-fit-fit: cover
  background-color: rgba(255, 255, 255, 0.05)

.produto-carousel-slide
  cursor: pointer

.produto-carousel-empty
  display: flex
  align-items: center
  justify-content: center
  height: 200px
  background-color: rgba(255, 255, 255, 0.05)

  .produto-emoji
    font-size: 3rem

// Provenance slide — the linked atividade's first photo
// under a dark shade, with a big centered white icon + "Ver …" label.
.produto-prov-noimg
  width: 100%
  height: 200px
  background-color: rgba(255, 255, 255, 0.06)

.produto-prov-overlay
  position: absolute
  inset: 0
  display: flex
  flex-direction: column
  align-items: center
  justify-content: center
  gap: 10px
  text-align: center
  background: rgba(0, 0, 0, 0.5)

.produto-prov-icon
  color: #fff
  filter: drop-shadow(0 1px 4px rgba(0, 0, 0, 0.6))

.produto-prov-label
  color: #fff
  font-weight: 800
  font-size: 1.7rem
  line-height: 1.1
  letter-spacing: 0.3px
  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.7)

.produto-info
  padding: 8px 10px

.produto-titulo
  font-weight: 600
  font-size: 0.9rem
  // Match the top-menu inactive-tab text color used in TopMenu.vue's
  // `.iconsRow`, so titles sit in the same visual register as the menu icons.
  color: rgba(255, 255, 255, 0.82)

.produto-titulo.clickable
  cursor: pointer
  &:hover
    color: rgba(255, 255, 255, 1)

.produto-preco
  color: #36ad6a
  font-weight: 700
  margin-top: 2px

.produto-unidade
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  font-size: 0.8rem

// Multi-variant "desde R$ X" prefix — smaller and dimmer so the price still
// reads as the headline number, with "desde" as context.
.produto-preco-desde
  font-size: 0.7rem
  color: rgba(255, 255, 255, 0.5)
  font-weight: 400
  margin-right: 4px
  text-transform: uppercase
  letter-spacing: 0.5px

// Phase A variant picker (rendered inside the produto modal when N > 1).
// Each radio is one row laid out as: rotulo (flex-1) · preço (bold) · stock.
.variante-picker
  margin-top: 12px

  :deep(.n-radio)
    width: 100%
    padding: 4px 6px

  :deep(.n-radio__label)
    width: 100%

.variante-row
  display: flex
  align-items: baseline
  gap: 10px
  width: 100%

.variante-label
  flex: 1
  min-width: 0
  font-size: 0.9rem

.variante-preco
  color: #36ad6a
  font-weight: 700
  font-size: 0.95rem
  white-space: nowrap

.variante-stock
  font-size: 0.72rem
  color: rgba(255, 255, 255, 0.5)
  white-space: nowrap

// New: inline description shown below price on every card. Pre-wrap honours
// real line breaks; the listing is dense, so we cap visible height to 4 lines
// with an ellipsis and let users open the modal for the full text.
.produto-descricao
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.65)
  margin: 6px 0 4px
  white-space: pre-wrap
  display: -webkit-box
  -webkit-line-clamp: 4
  -webkit-box-orient: vertical
  overflow: hidden

.falar-vendedor
  margin: 2px 0 6px

.produto-nota
  font-size: 0.78rem
  color: #f0a020

.produto-nota.muted
  color: rgba(255, 255, 255, 0.4)

.produto-rating-row
  display: flex
  align-items: center
  gap: 10px
  flex-wrap: wrap
  margin-top: 6px

.ver-avaliacoes
  font-size: 0.78rem

// Inline "Sua nota" rate widget — sits just under the rating summary on the
// card, but only renders for products the current user has actually bought
// (see `comprouProduto` in the script). Compact label + small n-rate stars.
.produto-avaliar-row
  display: flex
  align-items: center
  gap: 8px
  margin-top: 4px

  // Logged-in non-buyer state — dim everything so it doesn't compete with
  // the live widgets on neighbouring cards but is still readable as the
  // explanation it is.
  &.is-disabled .produto-avaliar-label
    color: rgba(255, 255, 255, 0.4)
    font-style: italic

.produto-avaliar-label
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)

// "Avaliar produto" modal layout — two stacked field-rows + a right-aligned
// action footer. Stars row stays inline (label + rate side-by-side); the
// comment row stacks the label on top so the textarea gets full width.
.avaliar-modal-row
  display: flex
  align-items: center
  gap: 10px
  margin-bottom: 14px

  &.stacked
    flex-direction: column
    align-items: stretch
    gap: 6px

.avaliar-modal-label
  font-size: 0.86rem
  color: rgba(255, 255, 255, 0.85)

.avaliar-modal-opt
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.5)
  font-weight: normal

.avaliar-modal-actions
  display: flex
  justify-content: flex-end
  gap: 8px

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

// Cart-line stepper row at the bottom of every card. Centered horizontally
// (label removed) so the `[ − ] N [ + ]` widget sits in the middle of the
// card. The `:deep` selector centers the digit *inside* n-input-number — by
// default naive-ui left-aligns it, which looks off-balance between the two
// buttons.
.produto-acoes-inline
  display: flex
  justify-content: center
  align-items: center
  margin-top: 10px

  :deep(.n-input__input-el)
    text-align: center

// Denounce affordance — same Naive UI shape as MinhasPlantas's trash-can
// buttons (`<n-button text size="small" type="error">` with a 16px SVG in
// the `#icon` slot). All we add over that pattern is the absolute corner
// pinning so the icon sits at the top-right of `.produto-card` (which is
// `position: relative`). `z-index: 2` keeps it above the seller header
// background; the carousel sits below it in the card body so no
// overlap there. No custom background / border — the icon-only look is
// intentional, matching the trash-can visual rhythm exactly.
.denunciar-icon-btn
  position: absolute
  top: 10px
  right: 10px
  z-index: 2

// Same shape inside the cart modal's per-line stepper, so the widget reads
// identically across the listing card and the cart row. Flex-centered so the
// `[ − ] N [ + ]` widget sits in the middle of the row.
.cart-stepper
  display: flex
  justify-content: center
  align-items: center
  margin-top: 6px

  :deep(.n-input__input-el)
    text-align: center

  // No limite (0 ou estoque) o Naive apaga só aquele botão por opacidade; os
  // dois sinais ficam no mesmo tom, como nos cards. O esmaecimento vale só
  // quando o stepper inteiro está desabilitado.
  :deep(.n-input-number .n-input:not(.n-input--disabled) .n-button--disabled)
    opacity: 1

// Cart modal header — icon + label sit on one line, vertically aligned.
// O slot #header do n-card é flex com o título à esquerda e o X à direita;
// o span ocupa a largura toda e centraliza ícone + "Carrinho" dentro dela.
.cart-header
  display: flex
  width: 100%
  justify-content: center
  align-items: center
  gap: 8px

.cart-header-text
  font-weight: 600

// Bloco "Endereço de entrega" do carrinho: título centralizado e um radio por
// endereço. O radio nasce laranja (cor primária); aqui o bullet marcado vai em
// azul, a cor de ação/seleção do app (--cor-link).
.endereco-escolha
  gap: 8px
  margin-bottom: 35px

.endereco-titulo
  margin: 0
  text-align: center
  // Mesmo tamanho dos títulos dos cards de compras e vendas (.pedido-titulo
  // herda o tamanho do texto do card) — vale para todos os títulos do carrinho.
  font-size: inherit
  font-weight: 600
  color: #fff

.endereco-radios
  :deep(.n-radio)
    align-items: flex-start
  :deep(.n-radio__label)
    white-space: normal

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

// Cada endereço por extenso (com CEP), quebrando em quantas linhas precisar.
.endereco-completo
  display: block
  font-size: 0.82rem
  line-height: 1.35
  color: rgba(255, 255, 255, 0.75)
  white-space: normal
  overflow-wrap: anywhere

// "Pagar com PIX" no esquema do "Entrar para comprar".
.cta-pix
  display: flex
  margin: 8px auto 0
  width: max-content
  background-color: rgb(24, 24, 28)

.cart-varios-vendedores
  margin: 12px 0 50px
  text-align: center

// Per-seller block inside the cart modal — light surface to visually separate
// each seller's items from the next, with a header row showing the seller's
// avatar + name and the "Pagar com PIX" button at the bottom.
.cart-vendedor-grupo
  background-color: rgba(255, 255, 255, 0.02)
  border: 1px solid rgba(255, 255, 255, 0.06)
  border-radius: 8px
  padding: 10px
  margin-bottom: 50px
  &:last-child
    margin-bottom: 0

.cart-vendedor-header
  display: flex
  align-items: center
  gap: 10px
  margin-bottom: 8px
  padding-bottom: 6px
  border-bottom: 1px solid rgba(255, 255, 255, 0.08)

.cart-vendedor-nome
  font-size: inherit
  font-weight: 600
  color: #fff

// Foto + nome como um só alvo de toque, sem cara de botão: herda o layout do
// header e só sublinha o nome no hover. Sem slug (vendedor antigo) fica inerte.
.cart-vendedor-link
  display: inline-flex
  align-items: center
  gap: 10px
  background: none
  border: none
  padding: 0
  cursor: pointer
  color: inherit
  font: inherit
  text-align: left
  // O nome fica no azul `info` do Compartilhar quando abre a vitrine (inline,
  // estiloItemClicavel); o hover sublinha.
  &:hover:not(:disabled) .cart-vendedor-nome
    text-decoration: underline
  &:disabled
    cursor: default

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

.pedido-row
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  padding: 10px 12px

.pedido-topo
  display: flex
  justify-content: space-between
  align-items: center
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

// Footer of a "Meus anúncios" ProdutoCard: status tag + stock, above the actions.
.anuncio-status
  display: flex
  align-items: center
  gap: 8px
  margin-top: 8px

.anuncio-estoque
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.55)

// Fila de aprovação: ficha de dados do anúncio (estoque, perecível, Correios,
// peso, embalagem) em pares rótulo/valor, uma linha por dado.
.aprovacao-dados
  display: grid
  grid-template-columns: max-content 1fr
  column-gap: 12px
  row-gap: 4px
  margin: 8px 0 0
  font-size: 0.8rem
  dt
    color: rgba(255, 255, 255, 0.55)
    margin: 0
  dd
    margin: 0
    color: rgba(255, 255, 255, 0.85)

.aprovacao-variante
  display: inline-block
  margin-right: 10px

.aprovacao-alerta
  color: #f0a020

// The three listing-management buttons, spread across the card width.
.anuncio-acoes
  display: flex
  justify-content: space-between
  align-items: center
  gap: 8px
  margin-top: 8px

// The approval queue's pair (Reprovar à esquerda / Aprovar à direita) instead
// spreads across the footer — two peer decisions, neither hugging an edge.
// Scoped to a modifier because .anuncio-acoes is also the Pausar/Reativar row
// on Nossos Anúncios, which keeps its space-between.
.anuncio-acoes-aprovacao
  justify-content: space-around
  flex-wrap: wrap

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

// Endereço da retirada dentro do radio de escolha de entrega.
.frete-coleta
  font-size: 0.8rem
  opacity: 0.75
  margin-top: 2px

.frete-retirada-endereco
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.6)
  margin-top: 2px

.reprovar-form
  display: flex
  flex-direction: column
  gap: 12px

.reprovar-hint
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.6)
  line-height: 1.4

.reprovar-acoes
  display: flex
  justify-content: space-around
  gap: 8px

// Shown in place of the Aprovar button to members who can see the queue but
// lack the `produtos / aprovar` grant.
.anuncio-aguardando
  margin-top: 8px
  font-size: 0.8rem
  opacity: 0.7
  color: rgba(255, 255, 255, 0.85)

// Edit + delete icons next to the anúncio title — never squeezed by a long title.
// D42: "De: <pessoa>" no cabeçalho do card em Nossos Anúncios.
.anuncio-responsavel
  font-size: 0.78rem
  opacity: 0.85
  align-self: center
  margin-right: 4px
  white-space: nowrap
.anuncio-title-acoes
  display: flex
  align-items: center
  gap: 20px
  flex-shrink: 0

// Canto superior direito do card em Meus/Nossos anúncios: uma coluna
// alinhada à direita — status + ícones em cima, o vínculo de produção
// logo abaixo, debaixo da lixeira.
.anuncio-canto-col
  display: flex
  flex-direction: column
  align-items: flex-end
  gap: 2px

.anuncio-canto
  display: flex
  align-items: center
  gap: 10px
  padding: 2px 4px
  // Cada ícone e a tag ganham 5px de respiro em volta (área de toque maior).
  > *
    padding: 5px

.anuncio-canto-vincular
  padding: 2px 6px

// A tag de status é o botão de pausar/reativar (antes ficava no rodapé).
.anuncio-status-tag.clicavel
  cursor: pointer
  &:hover
    filter: brightness(1.15)

// O cabeçalho do vendedor não pode correr por baixo do canto.
// O cabeçalho do vendedor cresce para caber as três linhas do canto
// (histórico/lixeira, editar/vincular, ativo/pausado) — nada do canto
// avança sobre a foto do produto.
.anuncios-grid :deep(.produto-seller)
  min-height: 116px
  box-sizing: border-box
  padding-right: 122px

// Mobile: breathing room below the last anúncio card so the bottom action bar
// doesn't crowd it. Entre os cards, o espaço já vem da grade e do próprio card.
.anuncios-grid
  @media (max-width: $tablet)
    :deep(.produto-card:last-child)
      margin-bottom: 35px

// Select + "Ver" preview button on one line in the Vincular modal.
.vincular-row
  display: flex
  align-items: center
  gap: 8px

  // Make the Vincular produção selects 50% taller (default 34px → 51px). Naive
  // sets --n-height inline on .n-base-selection, so override it with !important.
  :deep(.n-base-selection)
    --n-height: 51px !important

// "Vincular produção" section heading inside the Anunciar produto modal — styled
// to read like the standalone Vincular produção modal's card title.
.vincular-secao-titulo
  font-size: 1.125rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.9)
  margin-top: 20px
  margin-bottom: 12px

// Atividades escolhidas no seletor múltiplo de proveniência (N:N).
.prov-escolhidas
  margin-top: 6px
  display: flex
  flex-direction: column
  gap: 2px

.prov-escolhida
  justify-content: space-between
  font-size: 0.8rem

.prov-escolhida-rotulo
  color: rgba(255, 255, 255, 0.8)
  flex: 1
  min-width: 0
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap

// D42: trilha do "de quem é" no modal de edição.
.responsavel-historico
  margin-top: 8px
  padding: 8px 10px
  border-radius: 8px
  background: rgba(255, 255, 255, 0.04)

.responsavel-historico-titulo
  font-size: 0.78rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.7)
  margin-bottom: 4px

.responsavel-historico-linha
  display: flex
  flex-wrap: wrap
  gap: 2px 8px
  padding: 3px 0
  font-size: 0.78rem

.responsavel-historico-nome
  font-weight: 500
  color: rgba(255, 255, 255, 0.9)

.responsavel-historico-meta
  color: rgba(255, 255, 255, 0.55)

// "Minhas Compras" batch card — same surface as .pedido-row, but the header is
// a tap-target that toggles the item listing below it.
.batch-card
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
  overflow: hidden
  &.aberto
    background-color: rgba(255, 255, 255, 0.06)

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

// Title row turned into a tap-target for the audit modal — cursor + a
// hover wash so it reads as clickable without changing the layout. Only
// applied on Minhas vendas (the cursor on Minhas compras would be a lie).
.pedido-topo-clickable
  cursor: pointer
  border-radius: 6px
  margin: -2px -4px 0
  padding: 2px 4px
  transition: background-color 0.15s

  &:hover
    background-color: rgba(255, 255, 255, 0.04)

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
  font-weight: 700
  color: rgba(255, 255, 255, 0.95)
  margin: 0 0 8px

.status-filter-row--estados
  margin-bottom: 60px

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

.conferencia-foto-numero
  margin-bottom: 2px

  dt
    font-size: 0.95rem

.conferencia-foto-midia
  max-width: 320px
  margin: 0 auto

  img
    max-width: 100%
    border-radius: 6px
    display: block
    margin: 0 auto
    cursor: zoom-in

.campo
  display: flex
  flex-direction: column
  gap: 6px
  flex: 1
  min-width: 0
  margin-top: 10px

.campo-label
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.7)

.campo-linha
  display: flex
  gap: 10px
  flex-wrap: wrap

// Phase A multi-variant create-form. The list grows vertically; each row is
// a slightly-boxed group so it reads as a distinct variant.
.variante-edit-list
  display: flex
  flex-direction: column
  gap: 10px

.variante-edit-row
  background: rgba(255, 255, 255, 0.03)
  border: 1px solid rgba(255, 255, 255, 0.08)
  border-radius: 6px
  padding: 8px 10px
  display: flex
  flex-direction: column
  gap: 6px

.variante-edit-head
  display: flex
  align-items: center
  justify-content: space-between

.variante-edit-num
  font-size: 0.75rem
  color: rgba(255, 255, 255, 0.5)
  letter-spacing: 0.5px

.fotos-upload
  display: flex
  gap: 8px
  flex-wrap: wrap

.foto-thumb
  position: relative
  width: 64px
  height: 64px
  border-radius: 6px
  background-color: rgba(255, 255, 255, 0.06)
  background-size: cover
  background-position: center

.foto-remove
  position: absolute
  top: -6px
  right: -6px
  width: 18px
  height: 18px
  border-radius: 50%
  border: none
  background: #d03050
  color: #fff
  cursor: pointer
  line-height: 1
  font-size: 0.85rem

// Photo-preview carousel in the Anunciar produto modal — same shape as the
// produto card's `.produto-carousel`. Both take the uploaded photo's own
// aspect ratio (see the `.carousel-fit*` rules in style.css), so the seller
// previews the portrait shot
// uncropped rather than seeing a landscape crop of it.
:deep(.novo-foto-carousel)
  width: 100%
  min-height: 200px
  // Preview inside a modal, which scrolls — keep the photo well short of
  // filling it so the form fields below stay reachable.
  --carousel-fit-max-h: min(42vh, 300px)
  border-radius: 8px
  overflow: hidden
  background-color: rgba(255, 255, 255, 0.05)

.novo-foto-remove
  position: absolute
  top: 8px
  right: 8px
  width: 26px
  height: 26px
  border-radius: 50%
  border: none
  background: rgba(208, 48, 80, 0.9)
  color: #fff
  cursor: pointer
  line-height: 1
  font-size: 1.1rem
  z-index: 1

// "+ foto" do anúncio (BotaoAdicionarFoto, já centrado).
.novo-foto-add-row
  margin-top: 8px

// Lei 10.711/2003 attestation block — boxed off so it reads as a deliberate
// legal-warning section rather than another tick in the form. Border + tinted
// background mirror the .n-alert pattern Naive UI uses for `type="warning"`,
// without actually using an n-alert (which would carry an icon and squeezed
// padding that doesn't fit a checkbox-in-text layout).
.compliance-callout
  border: 1px solid rgba(240, 160, 32, 0.4)
  background-color: rgba(240, 160, 32, 0.06)
  border-radius: 6px
  padding: 10px 12px
  margin-top: 4px

.compliance-text
  font-size: 0.85rem
  line-height: 1.45
  color: rgba(255, 255, 255, 0.85)

.compliance-hint
  font-size: 0.75rem
  line-height: 1.4
  color: rgba(255, 255, 255, 0.55)
  margin: 8px 0 0 26px

// Provenance ("Ver produção") link row on a product card.
.produto-provenancia
  display: flex
  flex-wrap: wrap
  gap: 12px
  margin: 4px 0 6px

.provenancia-link
  font-size: 0.8rem
  color: #63e2b7

.provenancia-hint
  font-size: 0.75rem
  line-height: 1.4
  color: rgba(255, 255, 255, 0.55)
  margin: 6px 0 0

// "atividade vinculada" tags under a listing in Meus anúncios.
.provenancia-tags
  display: flex
  gap: 12px
  color: #63e2b7

.modal-foto
  height: 140px
  border-radius: 8px
  background-color: rgba(255, 255, 255, 0.06)
  display: flex
  align-items: center
  justify-content: center
  font-size: 2.5rem
  margin-bottom: 10px

.modal-desc
  font-size: 0.88rem
  color: rgba(255, 255, 255, 0.75)
  margin: 0 0 6px

.modal-preco
  font-size: 1.1rem
  font-weight: 700
  color: #36ad6a

.modal-sub
  font-size: 0.8rem
  color: rgba(255, 255, 255, 0.55)
  margin-bottom: 6px

// Frete no checkout — modais de aviso (itens sem entrega) e de escolha.
.frete-orfao
  padding: 6px 0
  border-bottom: 1px solid rgba(255, 255, 255, 0.08)

.frete-orfao-motivo
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)

.frete-grupo
  padding: 6px 0
  margin-top: 20px

// Linha do frete total no modal "Como você quer receber?": centralizada e
// respirando 35px dos radios acima e do aviso do CDC abaixo.
.frete-total
  margin: 35px 0
  text-align: center

// O .cta-pix nasce centralizado por margin auto (bloco sozinho); dentro da
// linha space-around dos botões ele volta a ser um item comum.
.frete-cta
  margin: 0

.avaliar-linha
  display: flex
  align-items: center
  gap: 10px
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)

.avaliacoes-resumo
  margin-top: 6px
  font-size: 0.82rem
  color: #f0a020

.avaliacoes-lista
  margin-top: 10px
  display: flex
  flex-direction: column
  gap: 10px

.avaliacao-item
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 6px
  padding: 8px 10px

.avaliacao-topo
  display: flex
  justify-content: space-between
  align-items: center

.avaliacao-estrelas
  color: #f0a020
  letter-spacing: 1px

.avaliacao-autor
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)

.avaliacao-comentario
  font-size: 0.82rem
  color: rgba(255, 255, 255, 0.8)
  margin-top: 4px

.avaliacao-responder
  display: flex
  gap: 6px
  margin-top: 6px

.pix-qr
  display: block
  width: 200px
  max-width: 60vw
  margin: 0 auto 10px
  border-radius: 8px
  background: #fff

.pix-auto-aviso
  padding: 0 6px
  margin: 8px 0

.pix-copiar
  display: flex
  justify-content: center
  margin: -4px 0 8px

// Checkout: ocupa a largura toda do celular e tira o padding do card/linha
// para a divisão do pagamento caber sem quebrar os valores.
.checkout-pix-modal
  @media (max-width: 480px)
    margin: 0
    border-radius: 0
// Cartão de pagamento = cartão de Minhas Compras, sem o toque de abrir/fechar
// (já nasce aberto) e com o QR logo abaixo da divisão.
.checkout-pix-card
  margin: 0 4px 12px
  // Título de bloco como os do Histórico de entregas: centrado, 30px de ar.
  .checkout-bloco-titulo
    text-align: center
    margin-top: 30px
    // 70% maior que o .pedido-sub (0.8rem), a pedido (2026-11-21).
    font-size: 1.36rem
  // O endereço acompanha o título centrado.
  .checkout-bloco-texto
    text-align: center
  .checkout-pix-header
    cursor: default
    &:hover
      background-color: transparent
  // 50px de ar acima do QR, acima e abaixo do "Copiar código" e acima do
  // "Anexar comprovante" (a pedido, 2026-11-21).
  .pix-qr
    margin-top: 50px
    margin-bottom: 0
  .pix-copiar
    margin: 50px 0
  .pix-anexar
    margin-top: 50px

.pix-pago
  text-align: center
  font-size: 1.1rem
  color: #36ad6a
  padding: 16px 0

.mercado-filler
  height: 84px

.bottom-action-bar
  width: 100%
  background-color: rgb(24, 24, 28)
  border-top: 1px solid rgba(255, 255, 255, 0.1)
  display: flex
  justify-content: space-evenly
  align-items: stretch
  height: 64px
  @media (min-width: $tablet)
    max-width: 45rem
    margin: 0 auto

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

// ── Aba Entregas ────────────────────────────────────────────────────────────
// The "N entregas pendentes" headline — the number the delivery person opens
// the tab to see, so it gets the only big digit on the page.
// "Registrar / entrega ✓" empilhado no botão da fila — duas linhas curtas em
// vez de uma comprida, para o botão não disputar largura com o card.
.entrega-acoes
  display: flex
  flex-direction: column
  gap: 6px
  align-items: stretch

.entrega-tentativas
  color: #f0a020

.entrega-tentativas-lista
  list-style: none
  margin: 4px 0 0
  padding: 0
  display: flex
  flex-direction: column
  gap: 2px
  font-size: 0.8rem

.btn-registrar-entrega
  display: flex
  flex-direction: column
  align-items: center
  line-height: 1.2

.entregas-contador
  text-align: center
  font-size: 0.9rem
  color: rgba(255, 255, 255, 0.75)
  margin: 2px 0 10px
  strong
    font-size: 1.35rem
    margin-right: 5px
    color: rgba(255, 255, 255, 0.95)
  // Os dois totais de saída — repasse aos entregadores e postagem dos
  // Correios — usam o mesmo vermelho do valor por entregador
  // (`.entregador-valor`), para que o dinheiro que sai leia junto.
  strong.entregador-valor-total,
  strong.correios-valor-total
    color: #e88c8c

// Valor que SAI em cada card do histórico (pago nos Correios, repasse ao
// entregador) — mesmo vermelho dos totais do cabeçalho.
.entrega-card strong.valor-saida,
.entrega-detalhe strong.valor-saida,
.entregas-gavetas strong.valor-saida
  color: #e88c8c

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
    font-size: 1.35rem
    font-weight: 700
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
.fc-ok
  font-size: 12px
  opacity: 0.8
  overflow: hidden
  text-overflow: ellipsis
  max-width: 100%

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
.reembolso-contestado
  color: #f0b429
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

.evento-explicacao
  margin: 0 0 10px
  line-height: 1.45
.evento-pedido
  padding: 8px 10px
  border-radius: 8px
  background: rgba(255, 255, 255, 0.05)
.evento-timeline
  margin-top: 8px
  max-height: 45vh
  overflow-y: auto
  // Neste modal todo tique é verde: a linha do tempo do comprador conta a
  // história, não julga as etapas (o modal de auditoria do vendedor mantém
  // os tons vermelho/cinza).
  .audit-row-icon
    background-color: #7fe7c4
// "Status atual: …" no fim da história, centrado, 35px de respiro acima
// (depois da linha do tempo) e abaixo (antes do botão Fechar).
.evento-status-atual
  text-align: center
  margin: 35px 0
.audit-row-atual
  background: rgba(143, 209, 158, 0.12)
  border-radius: 6px
  padding: 4px 6px
  margin-left: -6px
  margin-right: -6px
  .contador-sep
    margin: 0 6px
    opacity: 0.5

// One pending hand-off: buyer + address on the left, the check-out button
// pinned right. Reuses .batch-card's surface; flex here replaces the
// header/body split the vendas cards use (nothing to expand).
.entrega-card
  display: flex
  align-items: center
  justify-content: space-between
  gap: 10px
  padding: 10px 12px

.entrega-info
  flex: 1
  min-width: 0

// Cabeçalho do card colapsável do histórico: nome à esquerda, resumo
// (tipo · data) e chevron à direita — fica legível fechado.
.entrega-card .entrega-topo
  flex-wrap: wrap
  text-align: left

.entrega-card .entrega-resumo
  margin-left: auto
  font-size: 0.85rem
  opacity: 0.8

// Botão de conversar no card da fila: alinhado à esquerda, junto do
// endereço — o card é estreito (info + "Registrar entrega" ao lado).
.entrega-card .entrega-cta
  justify-content: flex-start
  margin-top: 10px

// Card do histórico: títulos E conteúdo dos blocos centrados (tipo, valor,
// endereço, rastreio, histórico, comprovante). A lista de itens mantém o
// alinhamento próprio (nome à esquerda, quantidade à direita).
.entrega-card .entrega-info
  text-align: center

// 30px de ar acima de cada título de bloco (pedido da operadora, 2026-10-12).
.entrega-card .entrega-titulo
  margin-top: 30px

.entrega-card .pedido-topo
  justify-content: center

.entrega-card .entrega-centro
  text-align: center

.entregadores-resumo
  margin-bottom: 14px

// Card por entregador (2026-10-27): o cabeçalho é o botão que abre o
// dropdown com as entregas da pessoa; a borda do aberto usa o laranja de
// acento do tema, como o antigo filtro.
.entregador-card
  padding: 0
  border: 1px solid transparent
  transition: border-color 0.15s
  &.entregador-ativo
    border-color: #e8a24a

.entregador-topo
  padding: 10px 12px
  cursor: pointer
  border-radius: 8px
  transition: background-color 0.15s
  &:hover
    background-color: rgba(255, 255, 255, 0.06)
  &:focus-visible
    outline: 2px solid rgba(255, 255, 255, 0.35)
    outline-offset: -2px
  .pedido-topo
    gap: 8px
  .entregador-valor
    margin-left: auto

// As gavetas de entrega dentro do card — mesma receita dos gastos e ganhos
// de Finanças (GastosResumo: .proc-header / .proc-badge / .proc-total).
.entregas-gavetas
  padding: 0 12px 12px
  border-top: 1px solid rgba(255, 255, 255, 0.08)
  :deep(.n-collapse-item)
    margin-left: 0
  :deep(.n-collapse-item .n-collapse-item__header)
    padding-top: 10px
  :deep(.n-collapse-item__content-inner)
    padding-top: 0
  // 2026-11-29: a divisória fica no TOPO de cada gaveta (a do Naive, do
  // segundo item em diante; a do primeiro é o border-top deste bloco). A
  // linha que fechava a lista embaixo da última gaveta saiu — mesmo ajuste
  // dos detalhes de Finanças (GastosResumo).

// Na fila de Entregas pendentes as gavetas são o card inteiro (não há o
// cabeçalho do entregador em cima): sem a linha divisória do topo.
.entregas-gavetas--fila
  border-top: none
  padding-top: 2px

// Botões do fim da gaveta da fila: centrados, lado a lado, quebram no celular.
.entrega-fila-botoes
  display: flex
  flex-wrap: wrap
  justify-content: center
  gap: 8px

// Linha de ações da entrega: falha à esquerda, registrar à direita.
// 2026-12-13: os dois ficam SEMPRE na mesma linha, com a mesma largura; no
// celular o texto quebra dentro do botão em vez de o segundo botão cair
// para a linha de baixo. Com um botão só (sem permissão), ele fica à direita.
.entrega-fila-acoes
  flex-wrap: nowrap
  justify-content: space-between
  align-items: stretch
  gap: 10px

  :deep(.n-button)
    flex: 1 1 0
    min-width: 0
    height: auto
    min-height: 28px
    padding-top: 6px
    padding-bottom: 6px
    white-space: normal
    line-height: 1.25

  :deep(.n-button__content)
    white-space: normal
    text-align: center

  .entrega-fila-registrar
    margin-left: auto

  // Sozinho, não estica a linha inteira.
  :deep(.n-button:only-child)
    flex: 0 1 auto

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
.proc-sem-valor
  font-size: 0.8em
  opacity: 0.5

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

.entregador-valor
  white-space: nowrap
  // Mesmo vermelho dessaturado do `.pedido-sub-warn` — legível no escuro
  // sem gritar vermelho puro.
  color: #e88c8c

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

// Planilha (CSV) das vendas: dizeres centrados, botão embaixo (pedido da
// operadora, 2026-10-27). Medidas: 30px acima dos dizeres (22 + os 8px do
// gap do .hist-filtro), 10px entre dizeres e botão, 20px abaixo do botão
// Abaixo do botão vem o título "Estados da compra", a 10px (pedido
// seguinte da operadora, no mesmo dia, depois +30 = 40px): é a margem do .hist-filtro--vendas.
.vendas-csv
  display: flex
  flex-direction: column
  align-items: center
  gap: 10px
  margin-top: 22px

.hist-filtro--vendas
  margin-bottom: 40px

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

<!--
  Unscoped: n-select's dropdown teleports to <body>, so scoped rules can't reach
  it. Lets the "Vincular produção" (atividade) options wrap to multiple
  lines so long espécie names + dates are fully visible.
-->
<style lang="sass">
// Naive's own rule `.n-base-select-option .n-base-select-option__content` sets
// white-space:nowrap + ellipsis at the same specificity as a 2-class selector,
// and it's injected after ours — so we need higher specificity AND !important
// to win and let long options wrap onto two lines.
.prov-select-menu .n-base-select-option
  height: auto !important
  min-height: 34px
  padding-top: 6px
  padding-bottom: 6px
  align-items: flex-start !important

.prov-select-menu .n-base-select-option .n-base-select-option__content
  white-space: normal !important
  overflow: visible !important
  text-overflow: clip !important
  line-height: 1.3

// Two-line option (bold plant name + date below) — used in the menu and the
// closed-select trigger via the renderProvOption render-label.
.prov-opt
  display: flex
  flex-direction: column
  gap: 1px
  min-width: 0

.prov-opt-nome
  font-weight: 600
  line-height: 1.25
  white-space: normal

.prov-opt-data
  font-size: 0.78em
  opacity: 0.6
  line-height: 1.2
.cdc-linha
  font-size: 0.8rem
  color: #666
  line-height: 1.35

// Modal "Confirmar etapa?" (workflow do pedido): 20px entre o conteúdo e os
// botões, e Cancelar / Sim, confirmar espalhados (space-around) em vez de
// encostados à direita. O modal é teleportado para o body — por isso aqui,
// fora do scope.
.workflow-dialog .n-dialog__action
  margin-top: 20px
  display: flex
  justify-content: space-around

// Deep link ?venda=: o card rola até o topo sem ficar atrás do título fixo.
.batch-card
  scroll-margin-top: 96px

// Devolução por item (2026-11-24).
.devolucao-itens-topo
  display: flex
  justify-content: space-between
  align-items: baseline
  gap: 8px
  margin: 4px 0 6px

.devolucao-itens
  list-style: none
  margin: 0 0 8px
  padding: 0
  display: flex
  flex-direction: column
  gap: 8px

.devolucao-item
  display: flex
  flex-direction: column
  gap: 4px
  padding: 8px
  border: 1px solid rgba(128, 128, 128, 0.25)
  border-radius: 8px

.devolucao-item-off
  opacity: 0.6

.devolucao-item-preco
  opacity: 0.75

.devolucao-item-motivo
  font-size: 0.8rem
  opacity: 0.85
  padding-left: 24px

.devolucao-item-qtd
  display: flex
  align-items: center
  gap: 8px
  flex-wrap: wrap
  font-size: 0.85rem
  padding-left: 24px

.devolucao-valor
  margin: 0 0 8px
</style>
