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
      <template v-if="modo === 'comprar'">
        <!--
          The 🛒 button used to live here; it moved into TopMenu's icons row
          (alongside chat + notifications) where the CartIcon component now
          renders the count badge and opens this view's cart modal.
        -->
        <!--
          Teleported into TopMenu's `#topmenu-actions-slot` so the
          Produtos/Minhas-compras sub-tabs live in the *remaining space to
          the left of the cart/chat/notif icons* — instead of taking their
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
            • Produtos       → storefront (browse the marketplace)
            • Minhas compras → package (orders I've received)
        -->
        <Teleport to="#topmenu-actions-slot">
          <n-tabs
            :value="comprarView"
            type="line"
            justify-content="space-evenly"
            class="mercado-subtabs"
            @update:value="onComprarViewChange"
          >
            <n-tab-pane name="produtos">
              <template #tab>
                <n-icon :size="20" title="Produtos" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M21.9,8.89L20.85,4.52C20.63,3.62 19.85,3 18.94,3H5.05C4.15,3 3.36,3.63 3.15,4.52L2.1,8.89C1.86,9.91 2.08,10.95 2.71,11.76C2.79,11.87 2.9,11.95 3,12.05V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12.05C21.1,11.96 21.21,11.87 21.29,11.77C21.92,10.96 22.15,9.91 21.9,8.89M13,5H14.96L15.5,9.52C15.55,9.91 15.42,10.31 15.16,10.6C14.94,10.85 14.63,11 14.22,11C13.55,11 13,10.41 13,9.69V5M8.49,9.52L9.04,5H11V9.69C11,10.41 10.45,11 9.71,11C9.37,11 9.06,10.85 8.83,10.6C8.58,10.31 8.45,9.91 8.49,9.52M4.04,9.36L5.05,5H7.02L6.44,9.86C6.36,10.51 5.84,11 5.23,11C4.74,11 4.43,10.69 4.3,10.52C4.03,10.2 3.94,9.78 4.04,9.36M5,19V12.97C5.08,12.98 5.15,13 5.23,13C6.1,13 6.89,12.64 7.47,12.05C8.07,12.65 8.86,13 9.76,13C10.62,13 11.39,12.64 11.97,12.07C12.56,12.64 13.35,13 14.24,13C15.07,13 15.87,12.65 16.47,12.05C17.05,12.64 17.84,13 18.71,13C18.79,13 18.86,12.98 18.94,12.97V19H5M18.91,4.99L19.96,9.36C20.06,9.78 19.97,10.19 19.71,10.52C19.57,10.69 19.27,11 18.77,11C18.16,11 17.63,10.51 17.56,9.86L16.98,5L18.91,4.99Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
            <n-tab-pane name="compras">
              <template #tab>
                <!--
                  Same list-in-square glyph the Vender side uses for "Meus
                  anúncios". Both sub-tabs surface a *list of orders* (compras
                  from the buyer's side, vendas from the seller's), so the
                  shared icon reads as "list of marketplace records" instead
                  of two different metaphors for the same shape of data.
                -->
                <n-icon :size="20" title="Compras" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M5,3A2,2 0 0,0 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5A2,2 0 0,0 19,3H5M7,7H9V9H7V7M11,7H17V9H11V7M7,11H9V13H7V11M11,11H17V13H11V11M7,15H9V17H7V15M11,15H17V17H11V15Z" />
                  </svg>
                </n-icon>
              </template>
            </n-tab-pane>
          </n-tabs>
        </Teleport>

        <template v-if="comprarView === 'produtos'">
          <!-- View title — same shape EspecieProfile uses (centered .container -->
          <!-- wrapper, `view-titulo` matches that view's h1 styling). -->
          <div class="container">
            <h1 class="view-titulo">Sementes</h1>
          </div>
          <div class="container search-container">
            <n-input v-model:value="busca" placeholder="Buscar produtos…" clearable @update:value="onBuscaInput" />
          </div>
          <div class="container">
            <n-button text size="small" @click="showFiltros = !showFiltros">{{ showFiltros ? 'Ocultar filtros ▴' : 'Filtros ▾' }}</n-button>
            <div v-if="showFiltros" class="filtros">
              <n-input-number v-model:value="precoMin" placeholder="R$ mín" :min="0" size="small" style="width: 100px;" @update:value="aplicarFiltros" />
              <n-input-number v-model:value="precoMax" placeholder="R$ máx" :min="0" size="small" style="width: 100px;" @update:value="aplicarFiltros" />
              <n-select v-model:value="unidadeFiltro" :options="unidadeFiltroOptions" size="small" style="width: 120px;" @update:value="aplicarFiltros" />
              <n-select v-model:value="ordenar" :options="ordenarOptions" size="small" style="width: 150px;" @update:value="aplicarFiltros" />
            </div>
          </div>
          <div v-if="!pixConfigurado" class="container">
            <n-alert type="warning" :show-icon="true" size="small">
              Pagamento PIX não está configurado neste servidor — você pode navegar, mas a compra ficará indisponível.
            </n-alert>
          </div>

          <div class="container">
            <n-spin v-if="loadingProdutos" />
            <n-empty v-else-if="produtos.length === 0" description="Nenhum produto à venda" />
            <div v-else class="grid">
              <!--
                Each card hosts interactive controls (quantity + add-to-cart +
                expandable reviews) directly. The title and the photo carousel
                slides navigate to the product's dedicated page (`verProduto`);
                everything else is its own affordance.
              -->
              <div v-for="p in produtos" :key="p.id" class="produto-card">
                <!--
                  Denounce affordance — `n-button text type="error"` carrying a
                  Material `alert-circle` glyph. Same shape MinhasPlantas uses
                  for its trash-can affordances (text button, size="small",
                  red icon via `type="error"`, SVG in the `#icon` slot at 16px).
                  Pinned to the top-right corner of the card via the absolute-
                  positioning wrapper below. Available to every authenticated
                  user, including the seller themselves. `@click.stop` so a tap
                  doesn't bubble into the card's other click handlers (carousel
                  → produto modal; seller header → vendor profile).
                -->
                <n-button
                  text
                  size="small"
                  type="error"
                  class="denunciar-icon-btn"
                  title="Denunciar este produto"
                  @click.stop="abrirDenuncia(p)"
                >
                  <template #icon>
                    <n-icon :size="22">
                      <svg viewBox="0 0 24 24"><path fill="currentColor" d="M13,14H11V10H13M13,18H11V16H13M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2Z"/></svg>
                    </n-icon>
                  </template>
                </n-button>
                <!--
                  Seller header — circular avatar (initials fallback) + name,
                  clickable to the seller's public profile at `/u/<slug>` where
                  all of their listings are shown.
                -->
                <div
                  class="produto-seller"
                  :class="{ 'is-link': !!p.vendedor?.username_slug }"
                  @click="goToVendedor(p.vendedor)"
                >
                  <!--
                    Conditional render: a default slot on `n-avatar` takes
                    precedence over the `src` prop in Naive UI 2.43 (the slot
                    becomes the avatar contents even when an image URL is set).
                    So when the vendedor has an avatar URL, render the image-
                    only variant; when they don't, render the initials slot.
                    Same pattern is used in the cart-modal vendor header below
                    and in UserProfile's seller-header.
                  -->
                  <n-avatar
                    v-if="p.vendedor?.avatar_url"
                    round
                    :size="28"
                    class="seller-avatar"
                    :src="p.vendedor.avatar_url"
                    object-fit="cover"
                  />
                  <n-avatar
                    v-else
                    round
                    :size="28"
                    class="seller-avatar"
                  >{{ initialsFromUser(p.vendedor) }}</n-avatar>
                  <span class="produto-seller-nome">{{ nomeUser(p.vendedor) }}</span>
                </div>

                <!--
                  Photo carousel mirrors the MinhasPlantas pattern: dots + arrows
                  only when there is more than one image, autoplay off. Tapping
                  the image (the slide) opens the product modal.
                -->
                <n-carousel
                  v-if="p.imagens.length > 0 || provSlides(p).length > 0"
                  :show-dots="(p.imagens.length + provSlides(p).length) > 1"
                  :show-arrow="(p.imagens.length + provSlides(p).length) > 1"
                  :autoplay="false"
                  class="produto-carousel"
                >
                  <div
                    v-for="img in p.imagens"
                    :key="img.id"
                    class="produto-carousel-slide"
                    @click="verProduto(p.id)"
                  >
                    <img :src="img.imagem_url ?? ''" :alt="p.titulo ?? 'Produto'" />
                  </div>
                  <!--
                    Provenance slides — appended after the product photos. Each
                    previews the linked record's first photo behind a shaded
                    overlay, with the matching MinhasPlantas icon + a big white
                    "Ver …" label centered. Tapping opens that record's page.
                  -->
                  <div
                    v-for="s in provSlides(p)"
                    :key="s.kind"
                    class="produto-carousel-slide produto-prov-slide"
                    @click="verProvenancia(s.kind, s.id)"
                  >
                    <img v-if="s.imagem_url" :src="s.imagem_url" :alt="s.label" />
                    <div v-else class="produto-prov-noimg" />
                    <div class="produto-prov-overlay">
                      <n-icon :size="52" class="produto-prov-icon">
                        <svg v-if="s.kind === 'plantio'" viewBox="0 0 24 24"><path fill="currentColor" d="M17,8C8,10 5.9,16.17 3.82,21.34L5.71,22L6.66,19.7C7.14,19.87 7.64,20 8,20C19,20 22,3 22,3C21,5 14,5.25 9,6.25C4,7.25 2,11.5 2,13.5C2,15.5 3.75,17.25 3.75,17.25C7,8 17,8 17,8Z"/></svg>
                        <svg v-else-if="s.kind === 'colheita'" viewBox="0 0 128 128"><path fill="currentColor" d="M0 0 C3.296875 0.53515625 3.296875 0.53515625 5.296875 2.53515625 C6.26689678 7.83420087 4.20562207 10.75519272 1.33789062 14.95898438 C0.54415039 16.07950195 0.54415039 16.07950195 -0.265625 17.22265625 C-1.31780329 18.72013369 -2.36125556 20.22379261 -3.39453125 21.734375 C-3.86060791 22.39268311 -4.32668457 23.05099121 -4.80688477 23.72924805 C-6.04367848 25.68849159 -6.04367848 25.68849159 -4.703125 28.53515625 C-0.47145016 28.66011485 3.75920673 28.75012102 7.9921875 28.80981445 C9.42759948 28.8347348 10.86288757 28.868685 12.29785156 28.91235352 C25.53128917 29.30455791 33.86228461 26.3863335 43.671875 17.34765625 C52.37477225 9.47315294 52.37477225 9.47315294 58.171875 9.66015625 C62.29874084 10.32478258 65.1506234 11.70352981 68.296875 14.53515625 C68.93335292 17.25013239 68.63727469 18.91913196 67.29101562 21.35546875 C65.85224102 23.50627926 64.34371888 25.58571743 62.796875 27.66015625 C62.24950684 28.41135742 61.70213867 29.16255859 61.13818359 29.93652344 C60.03897308 31.44369836 58.93535465 32.9476693 57.82714844 34.44824219 C56.50208242 36.25530414 55.20684312 38.07693263 53.9296875 39.91796875 C47.5956538 48.96306746 42.13234268 53.61030565 31.296875 56.53515625 C28.47085627 56.99695269 25.63923737 57.29300967 22.7890625 57.5625 C22.02224152 57.63509033 21.25542053 57.70768066 20.46536255 57.7824707 C18.86073154 57.93251733 17.25607604 58.08230234 15.65139771 58.23184204 C-0.74420368 59.82420245 -12.76137474 63.15726692 -26.88671875 71.8671875 C-29.86338268 73.61717112 -32.05640008 74.63217729 -35.4296875 75.55859375 C-40.95663784 73.83059734 -42.86770046 69.18356025 -45.640625 64.34765625 C-46.22908203 63.38794922 -46.81753906 62.42824219 -47.42382812 61.43945312 C-52.42343259 53.04871159 -52.42343259 53.04871159 -51.703125 48.53515625 C-50.26293945 46.92553711 -50.26293945 46.92553711 -48.25390625 45.5625 C-47.52123535 45.05702637 -46.78856445 44.55155273 -46.03369141 44.03076172 C-43.09937538 42.14770914 -40.13651605 40.31750478 -37.15844727 38.50463867 C-27.06440065 32.2421787 -21.0608848 25.4174582 -14.703125 15.53515625 C-12.82457551 12.69486755 -10.89912176 9.89200214 -8.953125 7.09765625 C-8.529104 6.44047607 -8.10508301 5.7832959 -7.66821289 5.10620117 C-5.2822736 1.67061477 -4.2163401 0.60932341 0 0 Z" transform="translate(55.703125,53.46484375)"/><path fill="currentColor" d="M0 0 C5.43175149 0.94065488 7.86614484 5.27657509 11 9.51953125 C14.49885549 14.63854642 17.7951369 20.12283291 17 26.51953125 C15.22818943 31.72169653 12.7935934 36.02945213 8.75 39.76953125 C5.71438937 42.80514188 5.20049389 44.30915953 5 48.51953125 C6.27875 48.60203125 7.5575 48.68453125 8.875 48.76953125 C17.24658476 49.71725783 24.59656966 53.09053596 31 58.51953125 C31 59.50953125 31 60.49953125 31 61.51953125 C23.21231787 69.16164922 13.58622993 77.6899558 2.234375 77.6171875 C1.34492187 77.61396484 0.45546875 77.61074219 -0.4609375 77.60742188 C-1.84152344 77.59485352 -1.84152344 77.59485352 -3.25 77.58203125 C-4.18585938 77.57751953 -5.12171875 77.57300781 -6.0859375 77.56835938 C-8.39069041 77.55660043 -10.69531227 77.54016551 -13 77.51953125 C-11.77425668 74.23567939 -10.39720122 71.42105903 -8.4375 68.51953125 C-5.76279896 64.34121571 -5.76279896 64.34121571 -5 59.51953125 C-5.66129705 57.41502617 -6.43063704 55.4103499 -7.30859375 53.38671875 C-8 51.51953125 -8 51.51953125 -8 48.51953125 C-6.68 48.51953125 -5.36 48.51953125 -4 48.51953125 C-4.86819364 43.7926992 -5.89178446 41.31839318 -9.4375 38.01953125 C-13.89745051 33.85691078 -15.57509207 30.33454629 -16.5 24.20703125 C-15.40026686 16.09649934 -8.72731844 1.51137155 0 0 Z" transform="translate(72,-0.51953125)"/></svg>
                        <svg v-else viewBox="0 0 24 24"><path fill="currentColor" d="M5,19A1,1 0 0,0 6,20H18A1,1 0 0,0 19,19C19,18.79 18.93,18.59 18.82,18.43L13,8.35V4H11V8.35L5.18,18.43C5.07,18.59 5,18.79 5,19M6,22A3,3 0 0,1 3,19C3,18.4 3.18,17.84 3.5,17.37L9,7.81V6A1,1 0 0,1 8,5V4A2,2 0 0,1 10,2H14A2,2 0 0,1 16,4V5A1,1 0 0,1 15,6V7.81L20.5,17.37C20.82,17.84 21,18.4 21,19A3,3 0 0,1 18,22H6Z"/></svg>
                      </n-icon>
                      <span class="produto-prov-label">{{ s.label }}</span>
                    </div>
                  </div>
                </n-carousel>
                <div v-else class="produto-carousel produto-carousel-empty" @click="verProduto(p.id)">
                  <span class="produto-emoji">🧺</span>
                </div>

                <div class="produto-info">
                  <div class="produto-titulo clickable" @click="verProduto(p.id)">
                    {{ p.titulo ?? 'Produto' }}
                  </div>
                  <div class="produto-preco">
                    <template v-if="(p.variantes?.length ?? 0) > 1">
                      <span class="produto-preco-desde">desde</span>
                      {{ formatBRL(p.preco_min) }}<span class="produto-unidade"> · {{ p.variantes.length }} opções</span>
                    </template>
                    <template v-else>
                      {{ formatBRL(p.preco) }}<span class="produto-unidade"> / {{ p.unidade ?? 'un' }}</span>
                    </template>
                  </div>
                  <p v-if="p.descricao" class="produto-descricao">{{ p.descricao }}</p>

                  <!-- Message the seller — opens a direct chat thread. -->
                  <n-button
                    v-if="podeFalarComVendedor(p)"
                    size="tiny"
                    tertiary
                    class="falar-vendedor"
                    @click.stop="conversarVendedor(p)"
                  >
                    💬 Falar com vendedor
                  </n-button>

                  <!-- Rating summary + expand toggle (lazy loads the full list). -->
                  <div class="produto-rating-row">
                    <span v-if="p.avaliacao_count" class="produto-nota">
                      ★ {{ p.avaliacao_media?.toFixed(1) }} ({{ p.avaliacao_count }})
                    </span>
                    <span v-else class="produto-nota muted">Sem avaliações</span>
                    <n-button
                      v-if="p.avaliacao_count > 0"
                      text size="tiny"
                      class="ver-avaliacoes"
                      @click="toggleAvaliacoes(p.id)"
                    >
                      {{ avaliacoesExpandidas[p.id] ? 'Ocultar avaliações ▴' : 'Ver avaliações ▾' }}
                    </n-button>
                  </div>

                  <!--
                    Inline rating widget. The gate ("must have bought") is the
                    same on both ends:
                      • bought  → live n-rate (AvaliacaoService.rate is an
                        upsert per (produto, usuário), so re-rating updates)
                      • logged-in non-buyer → a small disabled hint so the
                        gate is *discoverable* — silently hiding the widget
                        made unbought cards look like the feature was missing
                      • seller viewing own listing → render nothing (rating
                        your own produto is blocked server-side too)
                      • logged-out → render nothing (no useful action to show)
                  -->
                  <div
                    v-if="!isOwnProduto(p) && (authStore.user || comprouProduto(p.id))"
                    class="produto-avaliar-row"
                    :class="{ 'is-disabled': !comprouProduto(p.id) }"
                  >
                    <template v-if="comprouProduto(p.id)">
                      <span class="produto-avaliar-label">Sua nota:</span>
                      <!--
                        Clicking a star no longer fires the POST directly —
                        it opens `abrirAvaliarModal` with the star count
                        pre-seeded, so the user can write an optional
                        comment alongside the rating. The modal handles
                        the actual submit + (optional) comment-post.
                      -->
                      <n-rate
                        size="small"
                        :value="minhaNotaCard[p.id] ?? 0"
                        @update:value="(v) => abrirAvaliarModal(p, v)"
                      />
                    </template>
                    <template v-else>
                      <span class="produto-avaliar-label">Só quem comprou pode avaliar</span>
                    </template>
                  </div>

                  <!-- Inline reviews — fetched on first expand, cached per id. -->
                  <div v-if="avaliacoesExpandidas[p.id]" class="avaliacoes-inline">
                    <n-spin v-if="loadingAvaliacoes[p.id]" size="small" />
                    <template v-else-if="avaliacoesPorProduto[p.id]?.avaliacoes?.length">
                      <div
                        v-for="a in avaliacoesPorProduto[p.id]!.avaliacoes"
                        :key="a.id"
                        class="avaliacao-item"
                      >
                        <div class="avaliacao-topo">
                          <span class="avaliacao-estrelas">{{ '★'.repeat(a.nota) }}{{ '☆'.repeat(5 - a.nota) }}</span>
                          <span class="avaliacao-autor">{{ nomeUser(a.autor) }}</span>
                        </div>
                        <div
                          v-for="c in a.comentarios" :key="c.id"
                          class="avaliacao-comentario"
                        >
                          <strong>{{ nomeUser(c.autor) }}:</strong> {{ c.comentario }}
                        </div>
                      </div>
                    </template>
                    <div v-else class="muted">Sem avaliações.</div>
                  </div>

                  <!--
                    Single-variant listings keep the inline stepper: its
                    value is the current cart quantity (0 = not added),
                    `[-]` / `[+]` decrement / increment and a 0 deletes
                    the line. Multi-variant listings can't be added
                    inline (the user has to pick a variant first), so we
                    render a "Ver opções" affordance that opens the modal.
                  -->
                  <div class="produto-acoes-inline">
                    <template v-if="(p.variantes?.length ?? 0) > 1">
                      <n-button
                        size="small"
                        type="primary"
                        :disabled="p.quantidade_disponivel < 1"
                        @click="verProduto(p.id)"
                      >
                        Ver opções ({{ p.variantes.length }})
                      </n-button>
                    </template>
                    <n-input-number
                      v-else
                      :value="cartStore.quantityOf(p.variantes?.[0]?.id ?? p.id)"
                      :min="0"
                      :max="Math.max(0, p.quantidade_disponivel)"
                      :disabled="p.quantidade_disponivel < 1"
                      :show-button="true"
                      button-placement="both"
                      :input-props="noKeyboardInput"
                      size="small"
                      style="width: 130px;"
                      @update:value="(v) => onCardStepperChange(p, v)"
                    />
                  </div>
                </div>
              </div>
            </div>
            <div v-if="produtosTotal > pageSize" class="pager">
              <n-button size="small" :disabled="page <= 1" @click="mudarPagina(-1)">Anterior</n-button>
              <span class="pager-info">{{ page }} / {{ totalPaginas }}</span>
              <n-button size="small" :disabled="page >= totalPaginas" @click="mudarPagina(1)">Próxima</n-button>
            </div>
          </div>
        </template>

        <div v-else class="container">
          <h1 class="view-titulo">Compras feitas</h1>
          <n-spin v-if="loadingPedidos" />
          <n-empty v-else-if="compras.length === 0" description="Você ainda não comprou nada" />
          <div v-else class="lista">
            <!--
              Each Compra is a "batch": one purchase from one vendor that can
              hold many units (groceries are bought in mixed quantities/units).
              The header is the tap-target and always shows the seller, amount
              paid, date and the batch's state; expanding it reveals the whole
              item listing plus the per-order actions (incl. Conversar).
            -->
            <div
              v-for="c in compras"
              :key="c.id"
              class="batch-card"
              :class="{ aberto: comprasExpandidas[c.id] }"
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
                <div class="pedido-topo">
                  <span class="pedido-titulo">{{ nomeUser(c.vendedor) }}</span>
                  <n-tag size="small" :type="statusType(c.status)" round>{{ statusLabel(c.status) }}</n-tag>
                </div>
                <div class="pedido-sub">
                  {{ formatBRL(c.total) }} · {{ formatData(c.criado_em) }} ·
                  {{ c.itens?.length ?? 0 }} {{ (c.itens?.length ?? 0) === 1 ? 'item' : 'itens' }}
                  <span class="batch-chevron">{{ comprasExpandidas[c.id] ? '▴' : '▾' }}</span>
                </div>
              </div>

              <div v-if="comprasExpandidas[c.id]" class="batch-body">
                <div class="pedido-sub">Vendedor: {{ nomeUser(c.vendedor) }}</div>
                <div v-if="c.endereco" class="pedido-sub">📦 {{ c.endereco.resumo }}</div>

                <!-- The whole listing: every unit bought in this batch. -->
                <ul class="batch-itens">
                  <li v-for="it in c.itens" :key="it.id" class="batch-item">
                    <span class="batch-item-nome">{{ it.titulo || 'Item' }}</span>
                    <span class="batch-item-qtd">
                      {{ it.quantidade }}{{ it.unidade ? ' ' + it.unidade : '' }} × {{ formatBRL(it.preco_unitario) }}
                    </span>
                    <span class="batch-item-sub">{{ formatBRL((it.preco_unitario ?? 0) * it.quantidade) }}</span>
                    <n-tag v-if="it.nao_entregue" size="tiny" type="error" round>não recebido</n-tag>
                  </li>
                </ul>

                <div class="batch-total-linha">
                  <span>Total pago</span>
                  <strong>{{ formatBRL(c.total) }}</strong>
                </div>

                <div class="pedido-acoes">
                  <n-button v-if="c.pix && c.status === 'pending'" size="tiny" type="primary" @click="reabrirPix(c)">Ver PIX</n-button>
                  <n-button v-if="['pending'].includes(c.status)" size="tiny" tertiary @click="cancelar(c)">Cancelar</n-button>
                  <!--
                    "Não recebi" only while the order is entregue *and* the
                    buyer hasn't already reported. Routes through a confirm
                    modal — see `naoRecebi` / `confirmarNaoRecebi`.
                  -->
                  <n-button v-if="c.status === 'entregue' && !temNaoEntregue(c)" size="tiny" tertiary type="error" @click="naoRecebi(c)">Não recebi</n-button>
                  <n-tag v-else-if="c.status === 'entregue' && temNaoEntregue(c)" size="small" type="warning" round>Aguardando vendedor</n-tag>
                  <n-button size="tiny" tertiary @click="conversarPedido(c)">💬 Conversar</n-button>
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
          >
            <n-tab-pane name="anuncios">
              <template #tab>
                <n-icon :size="20" title="Meus anúncios" style="vertical-align: middle;">
                  <svg viewBox="0 0 24 24">
                    <path fill="currentColor" d="M5,3A2,2 0 0,0 3,5V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V5A2,2 0 0,0 19,3H5M7,7H9V9H7V7M11,7H17V9H11V7M7,11H9V13H7V11M11,11H17V13H11V11M7,15H9V17H7V15M11,15H17V17H11V15Z" />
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
          </n-tabs>
        </Teleport>

        <div v-if="venderView === 'anuncios'" class="container">
          <h1 class="view-titulo">Anúncios</h1>
          <!--
            "+ Anúncio" action button — now lives inside the Anúncios tab
            content directly under its title (was previously in its own
            `.subtabs-strip-anunciar` that rendered on the Vendas tab too,
            where adding a listing doesn't belong). Same `abrirNovoProduto`
            handler opens the same Anunciar produto modal — only the label
            and placement changed.
          -->
          <div class="anunciar-row">
            <n-button size="small" type="primary" @click="abrirNovoProduto">+ Anúncio</n-button>
          </div>
          <n-spin v-if="loadingAnuncios" />
          <n-empty v-else-if="meusAnuncios.length === 0" description="Você ainda não anunciou nada" />
          <div v-else class="lista">
            <div v-for="p in meusAnuncios" :key="p.id" class="pedido-row">
              <div class="pedido-topo">
                <span class="pedido-titulo">{{ p.titulo }}</span>
                <n-tag size="small" :type="p.ativo ? 'success' : 'default'" round>{{ p.ativo ? 'ativo' : 'inativo' }}</n-tag>
              </div>
              <div class="pedido-sub">{{ formatBRL(p.preco) }} / {{ p.unidade }} · {{ p.quantidade_disponivel }} em estoque</div>
              <div v-if="p.plantio || p.colheita || p.processamento" class="pedido-sub provenancia-tags">
                <span v-if="p.plantio">🌱 plantio vinculado</span>
                <span v-if="p.colheita">🧺 colheita vinculada</span>
                <span v-if="p.processamento">🧪 processamento vinculado</span>
              </div>
              <div class="pedido-acoes">
                <n-button size="tiny" tertiary @click="alternarAtivo(p)">{{ p.ativo ? 'Pausar' : 'Reativar' }}</n-button>
                <n-button size="tiny" tertiary @click="abrirVincular(p)">Vincular plantio/colheita</n-button>
                <n-button size="tiny" type="error" tertiary @click="removerAnuncio(p)">Remover</n-button>
              </div>
            </div>
          </div>
        </div>

        <div v-else class="container">
          <h1 class="view-titulo">Vendas feitas</h1>
          <!--
            Status filter — a row of `n-tag` chips, one per reachable status
            plus "Todos". Clicking one narrows `vendasFiltradas` (computed)
            to that status. Count badge after each label so the seller can
            see at a glance how many are stuck in `pago` waiting to be
            separated, etc. Chips are `checkable` so the active one inverts
            in the theme accent — same visual idiom as the n-tabs underline.
          -->
          <div class="status-filter-row">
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

          <n-spin v-if="loadingPedidos" />
          <n-empty v-else-if="vendasFiltradas.length === 0" :description="vendasStatusFiltro ? 'Nenhuma venda nesse status' : 'Nenhuma venda ainda'" />
          <div v-else class="lista">
            <!--
              Same batch layout as "Compras feitas": each sale is one Compra
              (a batch of units bought together by one buyer). The header is the
              tap-target showing buyer, total, date, state — and a batch-level
              "Comprador não recebeu" tag whenever any unit is flagged, so a
              non-delivery report reads as the *batch* being disputed rather than
              a single line. Expanding reveals the whole listing (with per-unit
              flags) plus the seller's workflow ticks and actions.
            -->
            <div
              v-for="c in vendasFiltradas"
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
                <div class="pedido-topo">
                  <span class="pedido-titulo">{{ nomeUser(c.comprador) }}</span>
                  <span class="status-tags">
                    <n-tag size="small" :type="statusType(c.status)" round>{{ statusLabel(c.status) }}</n-tag>
                    <n-tag v-if="temNaoEntregue(c)" size="small" type="error" round>Comprador não recebeu</n-tag>
                  </span>
                </div>
                <div class="pedido-sub">
                  {{ formatBRL(c.total) }} · {{ formatData(c.criado_em) }} ·
                  {{ c.itens?.length ?? 0 }} {{ (c.itens?.length ?? 0) === 1 ? 'item' : 'itens' }}
                  <span class="batch-chevron">{{ vendasExpandidas[c.id] ? '▴' : '▾' }}</span>
                </div>
              </div>

              <div v-if="vendasExpandidas[c.id]" class="batch-body">
                <div class="pedido-sub">Comprador: {{ nomeUser(c.comprador) }}</div>
                <div v-if="c.endereco" class="pedido-sub">📦 {{ c.endereco.resumo }}</div>

                <!-- One warn line per flagged unit, so the seller sees exactly
                     which items in the batch the buyer reported. -->
                <div
                  v-for="it in c.itens.filter((i) => i.nao_entregue)"
                  :key="'nr-' + it.id"
                  class="pedido-sub pedido-sub-warn"
                >
                  ⚠ {{ it.titulo || 'Item' }}: {{ it.nao_entregue_note || 'Comprador reportou não recebimento' }}
                </div>

                <!-- The whole listing; each unit shows its own não-recebido flag. -->
                <ul class="batch-itens">
                  <li v-for="it in c.itens" :key="it.id" class="batch-item">
                    <span class="batch-item-nome">{{ it.titulo || 'Item' }}</span>
                    <span class="batch-item-qtd">
                      {{ it.quantidade }}{{ it.unidade ? ' ' + it.unidade : '' }} × {{ formatBRL(it.preco_unitario) }}
                    </span>
                    <span class="batch-item-sub">{{ formatBRL((it.preco_unitario ?? 0) * it.quantidade) }}</span>
                    <n-tag v-if="it.nao_entregue" size="tiny" type="error" round>não recebido</n-tag>
                  </li>
                </ul>

                <div class="batch-total-linha">
                  <span>Total</span>
                  <strong>{{ formatBRL(c.total) }}</strong>
                </div>

                <!--
                  Workflow tick row. Reached steps are checked; the next
                  reachable step is enabled and, when ticked, opens a
                  confirmation modal (`pedirAvanco`) before advancing. To undo,
                  the seller unchecks the *current* (latest) step — that opens
                  the same confirmation (`pedirDesfazer`) and steps the order
                  back one. Earlier steps stay locked (you can only undo the most
                  recent one); `pago` is never uncheckable (the PIX webhook owns
                  it). Terminal states (cancelado / reembolsado) hide the row.
                -->
                <div v-if="!['cancelado', 'reembolsado'].includes(c.status)" class="workflow-row" @click.stop>
                  <n-checkbox
                    v-for="step in workflowSteps"
                    :key="step.key"
                    :checked="isStepDone(c, step.key)"
                    :disabled="!(isStepActionable(c, step.key) || isStepUndoable(c, step.key)) || acaoVendaPendente === c.id"
                    @update:checked="(v: boolean) => v ? pedirAvanco(c, step) : pedirDesfazer(c)"
                  >
                    {{ step.label }}
                  </n-checkbox>
                </div>

                <div class="pedido-acoes">
                  <n-button size="tiny" tertiary @click="abrirAuditoria(c)">🕘 Histórico</n-button>
                  <n-button v-if="['pago', 'separado', 'conferido'].includes(c.status)" size="tiny" type="error" tertiary @click="reembolsar(c)">Reembolsar</n-button>
                  <n-button size="tiny" tertiary @click="conversarPedido(c)">💬 Conversar</n-button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </template>

      <div class="mercado-filler" />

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
      <div class="bottom-action-bar">
        <button
          class="bottom-action-btn"
          :class="{ active: modo === 'comprar' }"
          @click="setModo('comprar')"
        >
          <!--
            Storefront glyph — same one TopMenu's "Mercado" top-tab uses,
            so the marketplace identity reads consistently across the
            top app-nav and this bottom mode-switcher. The previous cart
            glyph duplicated the dedicated `CartIcon` in TopMenu's icons
            row, which made it look like a redundant cart button.
          -->
          <n-icon :size="20">
            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M21.9,8.89L20.85,4.52C20.63,3.62 19.85,3 18.94,3H5.05C4.15,3 3.36,3.63 3.15,4.52L2.1,8.89C1.86,9.91 2.08,10.95 2.71,11.76C2.79,11.87 2.9,11.95 3,12.05V19A2,2 0 0,0 5,21H19A2,2 0 0,0 21,19V12.05C21.1,11.96 21.21,11.87 21.29,11.77C21.92,10.96 22.15,9.91 21.9,8.89M13,5H14.96L15.5,9.52C15.55,9.91 15.42,10.31 15.16,10.6C14.94,10.85 14.63,11 14.22,11C13.55,11 13,10.41 13,9.69V5M8.49,9.52L9.04,5H11V9.69C11,10.41 10.45,11 9.71,11C9.37,11 9.06,10.85 8.83,10.6C8.58,10.31 8.45,9.91 8.49,9.52M4.04,9.36L5.05,5H7.02L6.44,9.86C6.36,10.51 5.84,11 5.23,11C4.74,11 4.43,10.69 4.3,10.52C4.03,10.2 3.94,9.78 4.04,9.36M5,19V12.97C5.08,12.98 5.15,13 5.23,13C6.1,13 6.89,12.64 7.47,12.05C8.07,12.65 8.86,13 9.76,13C10.62,13 11.39,12.64 11.97,12.07C12.56,12.64 13.35,13 14.24,13C15.07,13 15.87,12.65 16.47,12.05C17.05,12.64 17.84,13 18.71,13C18.79,13 18.86,12.98 18.94,12.97V19H5M18.91,4.99L19.96,9.36C20.06,9.78 19.97,10.19 19.71,10.52C19.57,10.69 19.27,11 18.77,11C18.16,11 17.63,10.51 17.56,9.86L16.98,5L18.91,4.99Z"/></svg>
          </n-icon>
          <span>Compra</span>
        </button>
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
          <span>Venda</span>
        </button>
      </div>


      <!-- ══════════════ PIX MODAL ══════════════ -->
      <n-modal v-model:show="showPixModal" preset="card" title="Pagamento PIX" style="width: 92vw; max-width: 420px;">
        <template v-if="pixCompra?.pix">
          <div v-if="pixCompra.status === 'pago'" class="pix-pago">✅ Pagamento confirmado!</div>
          <template v-else>
            <img v-if="pixCompra.pix.qr_code_base64" :src="pixCompra.pix.qr_code_base64" class="pix-qr" alt="QR Code PIX" />
            <div class="campo">
              <label class="campo-label">PIX copia e cola</label>
              <n-input :value="pixCompra.pix.copia_cola ?? ''" type="textarea" readonly :autosize="{ minRows: 2, maxRows: 4 }" />
              <n-button size="small" tertiary style="margin-top: 6px;" @click="copiar(pixCompra.pix.copia_cola)">Copiar código</n-button>
            </div>
            <div class="pix-total">Total: {{ formatBRL(pixCompra.total) }}</div>
            <n-button block :loading="atualizandoPix" @click="atualizarPix">Já paguei — atualizar status</n-button>
          </template>
        </template>
      </n-modal>

      <!-- ══════════════ NOVO PRODUTO MODAL ══════════════ -->
      <n-modal v-model:show="showNovoModal" preset="card" title="Anunciar produto" style="width: 92vw; max-width: 460px;">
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
          (produto_unidade_tipo). The seller can sell the same listing in
          multiple sizes ("1 kg pack", "200 g pack", "cesto duplo") with
          their own price and starting stock. "+ adicionar variante" pushes
          a fresh row; the trash icon removes one (disabled on the only row
          so the form can't reach zero variants). The label is optional —
          when empty, the card / picker falls back to "<qtd> <unidade>".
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
              <div class="campo-linha">
                <div class="campo">
                  <label class="campo-label">Unidade</label>
                  <n-select v-model:value="v.unidade" :options="unidadeOptions" />
                </div>
                <div class="campo">
                  <label class="campo-label">Quantidade por pack</label>
                  <n-input-number
                    v-model:value="v.quantidade_por_unidade"
                    :min="0.001"
                    :step="0.1"
                    :precision="4"
                    style="width: 100%;"
                  />
                </div>
              </div>
              <div class="campo-linha">
                <div class="campo">
                  <label class="campo-label">Preço por pack (R$) *</label>
                  <n-input-number
                    v-model:value="v.preco"
                    :min="0"
                    :precision="2"
                    :disabled="novoForm.is_doacao"
                    style="width: 100%;"
                  />
                </div>
                <div class="campo">
                  <label class="campo-label">Estoque inicial</label>
                  <n-input-number v-model:value="v.quantidade_inicial" :min="0" :precision="0" style="width: 100%;" />
                </div>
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
        <div class="campo">
          <label class="campo-label">Fotos</label>
          <div class="fotos-upload">
            <div
              v-for="(src, i) in novoImagemPreviews"
              :key="i"
              class="foto-thumb"
              :style="{ backgroundImage: `url(${src})` }"
            >
              <button class="foto-remove" type="button" @click="removerNovaImagem(i)">×</button>
            </div>
            <label class="foto-add">
              <input type="file" accept="image/*" hidden :disabled="uploadingImg" @change="onPickImagem" />
              <span v-if="uploadingImg">…</span>
              <span v-else>+ foto</span>
            </label>
          </div>
        </div>

        <!--
          MVP scope: the marketplace is crioula-seeds-only, so `semente_crioula`
          is locked on (the backend forces it regardless). It is shown as a
          checked+disabled line so the seller understands every listing is a
          semente crioula on the family-farmer exempt track (Lei 11.326/2006 +
          Decreto 10.586/2020). `is_doacao` stays a free choice: it removes the
          preço > 0 gate and turns the listing into a free exchange (the
          canonical troca/doação use case). The compliance-attestation tick
          below always applies, since every listing is a semente crioula.
        -->
        <div class="campo">
          <n-space vertical size="small">
            <n-checkbox :checked="true" disabled>
              Semente crioula (Lei 11.326/2006 — agricultor familiar)
            </n-checkbox>
            <n-checkbox v-model:checked="novoForm.is_doacao">
              É uma doação (sem preço — comum para troca de sementes crioulas)
            </n-checkbox>
          </n-space>
        </div>

        <!--
          When `semente_crioula` is ticked, two paths fork:
            (a) seller already has an `aprovada` row in usuario_sementes_autorizacao
                → show the compliance-attestation callout (the legal tick).
            (b) seller is *not* authorized yet → show a banner that explains
                the gate and routes the seller into the authorization-request
                modal (Assentado / Indígena / Quilombola declaration + docs).
          The status is fetched lazily on the first tick (sementesStatus.checked)
          and cached for the modal's lifetime; nothing happens on every keystroke.
        -->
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

        <!--
          Provenance links — optionally tie this listing to the plantio and/or
          colheita the seeds came from. Both optional. Linking a record makes it
          publicly viewable (super_public) so buyers can open it from the card,
          which the hint spells out. Options come from the seller's own records.
        -->
        <div class="campo">
          <label class="campo-label">Vincular plantio (opcional)</label>
          <n-select
            v-model:value="novoForm.plantio_id"
            :options="plantioOptions"
            placeholder="Selecione um plantio seu"
            clearable
          />
        </div>
        <div class="campo">
          <label class="campo-label">Vincular colheita (opcional)</label>
          <n-select
            v-model:value="novoForm.colheita_id"
            :options="colheitaOptions"
            placeholder="Selecione uma colheita sua"
            clearable
          />
        </div>
        <div class="campo">
          <label class="campo-label">Vincular processamento (opcional)</label>
          <n-select
            v-model:value="novoForm.processamento_id"
            :options="processamentoOptions"
            placeholder="Selecione um processamento seu"
            clearable
          />
          <p v-if="novoForm.plantio_id || novoForm.colheita_id || novoForm.processamento_id" class="provenancia-hint">
            Ao vincular, o registro fica <strong>público</strong> para que compradores
            possam ver o plantio/colheita desta semente.
          </p>
        </div>

        <n-button type="primary" block :loading="criando" :disabled="!podeAnunciar" @click="criarProduto">Publicar anúncio</n-button>
      </n-modal>

      <!-- ══════════════ VINCULAR PLANTIO / COLHEITA (edit existing) ══════════════ -->
      <n-modal v-model:show="showVincularModal" preset="card" title="Vincular plantio / colheita" style="width: 92vw; max-width: 460px;">
        <div class="campo">
          <label class="campo-label">Plantio</label>
          <n-select v-model:value="vincularForm.plantio_id" :options="plantioOptions" placeholder="Selecione um plantio seu" clearable />
        </div>
        <div class="campo">
          <label class="campo-label">Colheita</label>
          <n-select v-model:value="vincularForm.colheita_id" :options="colheitaOptions" placeholder="Selecione uma colheita sua" clearable />
        </div>
        <div class="campo">
          <label class="campo-label">Processamento</label>
          <n-select v-model:value="vincularForm.processamento_id" :options="processamentoOptions" placeholder="Selecione um processamento seu" clearable />
        </div>
        <p class="provenancia-hint">
          Vincular um registro o torna <strong>público</strong> para que compradores
          possam vê-lo. Limpar o campo desfaz o vínculo (a visibilidade do registro
          permanece pública).
        </p>
        <n-button type="primary" block :loading="salvandoVinculo" @click="salvarVinculo">Salvar vínculos</n-button>
      </n-modal>

      <!-- ══════════════ SOLICITAR AUTORIZAÇÃO MODAL ══════════════ -->
      <n-modal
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
      <n-modal v-model:show="showCartModal" preset="card" style="width: 92vw; max-width: 460px;">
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
            Multi-seller warning. Now redundant with the visual seller-grouping
            below, but kept as a header summary because users skim the alert
            before scrolling through groups.
          -->
          <n-alert
            :type="vendedoresNoCarrinho > 1 ? 'warning' : 'info'"
            :show-icon="true"
            size="small"
            style="margin-bottom: 12px;"
          >
            <template v-if="vendedoresNoCarrinho > 1">
              Você está comprando de <strong>{{ vendedoresNoCarrinho }} vendedores</strong>
              diferentes — cada um tem seu próprio botão de finalizar abaixo,
              gerando <strong>{{ vendedoresNoCarrinho }} pagamentos PIX</strong>
              independentes.
            </template>
            <template v-else>
              Compra de <strong>1 vendedor</strong> — uma única taxa de entrega será cobrada.
            </template>
          </n-alert>

          <!--
            Address selector lifted above the seller groups: it's a single
            shared choice that applies to every per-seller "Finalizar com PIX"
            click below.
          -->
          <div v-if="enderecos.length" class="campo" style="margin-top: 0;">
            <label class="campo-label">Endereço de entrega (opcional)</label>
            <n-select v-model:value="enderecoSel" :options="enderecoOptions" />
          </div>
          <div v-if="!pixConfigurado" class="modal-sub" style="margin-top: 10px;">
            Pagamento PIX não configurado neste servidor.
          </div>

          <!--
            One block per seller — header + their items + per-seller subtotal +
            per-seller "Finalizar com PIX" button. The backend `createFromCart`
            already groups by seller; here we slice the cart locally so each
            click only sends that seller's items.
          -->
          <div
            v-for="grupo in carrinhoPorVendedor"
            :key="grupo.vendedorKey"
            class="cart-vendedor-grupo"
          >
            <div class="cart-vendedor-header">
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
              <span class="cart-vendedor-nome">{{ nomeUser(grupo.vendedor) }}</span>
            </div>

            <div
              v-for="item in grupo.items"
              :key="item.variante.id"
              class="pedido-row"
              style="margin-bottom: 8px;"
            >
              <div class="pedido-topo">
                <span class="pedido-titulo">{{ item.produto.titulo
                  }}<template v-if="item.variante.rotulo"> — {{ item.variante.rotulo }}</template></span>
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
              <div class="pedido-sub">
                {{ formatBRL(item.variante.preco) }} / {{ item.variante.unidade
                }}<template v-if="item.variante.quantidade_por_unidade && item.variante.quantidade_por_unidade !== 1">
                  ({{ item.variante.quantidade_por_unidade }} {{ item.variante.unidade }})</template>
              </div>
              <div class="cart-stepper">
                <n-input-number
                  :value="item.quantidade"
                  :min="0"
                  :max="Math.max(0, item.variante.disponivel)"
                  :show-button="true"
                  button-placement="both"
                  :input-props="noKeyboardInput"
                  size="small"
                  style="width: 130px;"
                  @update:value="(v) => cartStore.setQuantity(item.produto, item.variante, v)"
                />
              </div>
            </div>

            <!-- Per-seller subtotal + checkout button. -->
            <n-button
              type="primary"
              block
              :loading="finalizandoVendedorKey === grupo.vendedorKey"
              :disabled="!pixConfigurado || (finalizandoVendedorKey !== null && finalizandoVendedorKey !== grupo.vendedorKey)"
              style="margin-top: 8px;"
              @click="finalizarVendedor(grupo)"
            >
              Finalizar com PIX · {{ formatBRL(grupo.total) }}
            </n-button>
          </div>

          <div class="pix-total" style="margin-top: 16px;">
            Total geral: {{ formatBRL(cartStore.cartTotal) }}
          </div>
        </template>
      </n-modal>

      <!--
        Confirmation dialog for removing a cart line. `indexToRemove` tracks
        which row triggered it; the dialog is shown whenever it is non-null,
        and either path (cancel / X / mask / confirm) clears it.
      -->
      <n-modal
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
        Phase 8 — "Não recebi" confirmation. Same dialog preset as the cart-
        remove confirm above (visual consistency), but the body spells out
        the consequence: the seller gets notified and a dispute tag appears
        on their venda. Loading guard on `enviandoNaoRecebi` prevents a
        double-tap from double-posting.
      -->
      <n-modal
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
      <n-modal
        :show="workflowPrompt !== null"
        preset="dialog"
        :type="workflowPrompt?.kind === 'undo' ? 'warning' : 'info'"
        :title="workflowPrompt?.kind === 'undo' ? 'Desfazer etapa?' : 'Confirmar etapa?'"
        :content="workflowPrompt
          ? (workflowPrompt.kind === 'undo'
              ? `Voltar este pedido de “${workflowPrompt.fromLabel}” para “${workflowPrompt.toLabel}”?`
              : `Marcar este pedido como “${workflowPrompt.label}”? O comprador será notificado.`)
          : ''"
        :positive-text="workflowPrompt?.kind === 'undo' ? 'Sim, desfazer' : 'Sim, confirmar'"
        negative-text="Cancelar"
        :positive-button-props="{
          type: workflowPrompt?.kind === 'undo' ? 'warning' : 'primary',
          loading: acaoVendaPendente !== null,
          disabled: acaoVendaPendente !== null,
        }"
        @positive-click="confirmarWorkflow"
        @negative-click="cancelarWorkflow"
        @close="cancelarWorkflow"
        @mask-click="cancelarWorkflow"
      />

      <!-- ══════════════ CHECKOUT (multi-PIX) MODAL ══════════════ -->
      <n-modal v-model:show="showCheckoutModal" preset="card" title="Pagamento PIX" style="width: 92vw; max-width: 440px;">
        <p class="modal-sub">{{ checkoutCompras.length }} pagamento(s) — um por vendedor.</p>
        <div v-for="c in checkoutCompras" :key="c.id" class="pedido-row" style="margin-bottom: 12px;">
          <div class="pedido-topo">
            <span class="pedido-titulo">{{ tituloPedido(c) }}</span>
            <span>{{ formatBRL(c.total) }}</span>
          </div>
          <div class="pedido-sub">Vendedor: {{ nomeUser(c.vendedor) }}</div>
          <img v-if="c.pix?.qr_code_base64" :src="c.pix.qr_code_base64" class="pix-qr" alt="QR Code PIX" />
          <n-input :value="c.pix?.copia_cola ?? ''" type="textarea" readonly :autosize="{ minRows: 2, maxRows: 3 }" />
          <n-button size="small" tertiary style="margin-top: 6px;" @click="copiar(c.pix?.copia_cola ?? null)">Copiar código</n-button>
        </div>
      </n-modal>

      <!-- Phase 11b — chat for the selected order. -->
      <ChatModal v-model:show="showChat" />

      <!--
        Phase 8 — workflow audit. Opens when the seller taps a venda row.
        Shows each step in chronological order with the actor's name + the
        timestamp. Cancelled/refunded steps are only rendered if the
        timestamp is set, so a healthy `entregue` order doesn't display a
        ghost "cancelado: —" line. The dispute (non-delivery) row appears
        below the workflow when applicable, with the buyer's note.
      -->
      <n-modal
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

      <!-- ══════════════ AVALIAR PRODUTO MODAL ══════════════ -->
      <!--
        Two-field form: live n-rate (so the user can fine-tune the star
        count they clicked on the card) + optional textarea for a comment.
        Submitting with an empty textarea posts only the rating; non-empty
        posts the rating *and* appends a comment to the resulting avaliacao
        row. Auto-sizes to 3–6 rows so it fits on a phone but expands when
        the user actually wants to write something.
      -->
      <n-modal
        v-model:show="showAvaliarModal"
        preset="card"
        :title="`Avaliar — ${avaliarTarget?.titulo ?? ''}`"
        style="width: 92vw; max-width: 440px;"
      >
        <div class="avaliar-modal-row">
          <span class="avaliar-modal-label">Sua nota</span>
          <!--
            Explicit `:value` + `@update:value` instead of `v-model:value`.
            Same shape Vue's v-model desugars to, but easier to reason about
            here because the modal teleports out of the card tree — wiring
            the write-back by hand makes the click-to-state path obvious if
            the rating ever stops reflecting in submit.
          -->
          <n-rate
            :value="avaliarNota"
            size="large"
            :allow-half="false"
            @update:value="(v) => (avaliarNota = v ?? 0)"
          />
        </div>
        <div class="avaliar-modal-row stacked">
          <span class="avaliar-modal-label">
            Comentário <span class="avaliar-modal-opt">(opcional)</span>
          </span>
          <n-input
            v-model:value="avaliarComentario"
            type="textarea"
            placeholder="Conte o que achou do produto…"
            :autosize="{ minRows: 3, maxRows: 6 }"
            :maxlength="600"
            show-count
          />
        </div>
        <template #footer>
          <div class="avaliar-modal-actions">
            <n-button @click="showAvaliarModal = false">Cancelar</n-button>
            <n-button
              type="primary"
              :disabled="!avaliarNota"
              :loading="enviandoAvaliacao"
              @click="confirmarAvaliacao"
            >
              Enviar avaliação
            </n-button>
          </div>
        </template>
      </n-modal>

      <!--
        Denúncia modal — fires against `/auth/produtos/:id/denuncias`. Motives
        align with the backend `denuncia_produto.motivo` CHECK enum:
        'ofensivo' / 'sementes_ilegais' / 'outro'. Detalhe is optional but
        becomes mandatory for 'outro' so a moderator has something to read.
      -->
      <n-modal
        v-model:show="showDenunciaModal"
        preset="card"
        :title="`Denunciar ${denunciaProduto?.titulo ?? 'produto'}`"
        style="width: 92vw; max-width: 460px;"
      >
        <template v-if="denunciaProduto">
          <p class="modal-sub" style="margin-bottom: 12px;">
            Denúncias são revisadas pela moderação. Use esta opção quando o anúncio
            for ofensivo ou estiver desrespeitando a legislação brasileira de
            sementes (Lei nº 10.711/2003).
          </p>
          <n-form-item label="Motivo" :show-feedback="false" style="margin-bottom: 12px;">
            <n-radio-group v-model:value="denunciaMotivo">
              <n-space vertical>
                <n-radio value="ofensivo">Conteúdo ofensivo</n-radio>
                <n-radio value="sementes_ilegais">Venda ilegal de sementes (Lei 10.711/2003)</n-radio>
                <n-radio value="outro">Outro</n-radio>
              </n-space>
            </n-radio-group>
          </n-form-item>
          <n-form-item
            :label="denunciaMotivo === 'outro' ? 'Detalhamento (obrigatório)' : 'Detalhamento (opcional)'"
            :show-feedback="false"
          >
            <n-input
              v-model:value="denunciaDetalhe"
              type="textarea"
              :rows="3"
              maxlength="2000"
              show-count
              placeholder="O que você quer relatar?"
            />
          </n-form-item>
          <n-space justify="end" style="margin-top: 16px;">
            <n-button @click="showDenunciaModal = false">Cancelar</n-button>
            <n-button
              type="error"
              :loading="denunciando"
              :disabled="!denunciaMotivo || (denunciaMotivo === 'outro' && !denunciaDetalhe.trim())"
              @click="confirmarDenuncia"
            >
              Enviar denúncia
            </n-button>
          </n-space>
        </template>
      </n-modal>
    </div>
  </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useMessage } from 'naive-ui'
import { useRoute, useRouter } from 'vue-router'
import { api, getDeviceInfo } from '../utils/api'
import { useAuthStore } from '../stores/AuthStore'
import { useChatStore } from '../stores/ChatStore'
import ChatModal from '../components/ChatModal.vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useCartStore } from '../stores/CartStore'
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
  vendedor: UserRef | null; imagens: ProdutoImg[]; avaliacao_media: number | null; avaliacao_count: number;
  vendedor_avaliacao_media: number | null; vendedor_avaliacao_count: number;
  // Viewer's own rating, if any. Backend attaches this per request (server
  // side: `ProdutoVendaService.attachMinhaNota`). Null = not rated yet.
  minha_nota: number | null;
  // Provenance links to the seller's plantio/colheita/processamento for this seed.
  plantio_id: string | null; colheita_id: string | null; processamento_id: string | null;
  plantio: ProvenanciaRef | null; colheita: ProvenanciaRef | null; processamento: ProvenanciaRef | null;
}
// Lightweight provenance record surfaced on a listing (plantio/colheita/processamento).
interface ProvenanciaRef {
  id: string; especie_nome: string | null; imagem_url?: string | null;
  data_plantio?: string | null; data_colheita?: string | null; data_processamento?: string | null;
  tipo?: string | null; taxa_germinacao?: number | string | null; lote?: string | null
}
// One provenance "slide" appended to a product card's gallery.
interface ProvSlide { kind: 'plantio' | 'colheita' | 'processamento'; id: string; imagem_url: string | null; label: string }
// One selectable record in the link picker (from /auth/plantios|colheitas|processamentos).
interface ProvenanciaOpcao { id: string; especie_nome: string | null; data: string | null; visibility: string }
interface PixInfo { status: string; copia_cola: string | null; qr_code_base64: string | null; txid: string | null; valor: number | null }
interface CompraItem {
  id: string; titulo: string | null; unidade: string | null; quantidade: number; preco_unitario: number | null
  // Phase 8 — buyer reported non-delivery. Hides the buyer's "Não recebi"
  // button after the report (already done — visible on the seller side as a
  // red tag next to the status).
  nao_entregue: boolean; nao_entregue_at: string | null; nao_entregue_note: string | null
}
interface EnderecoResumo { id: string; resumo: string; cep: string; nome: string | null }
interface WorkflowStep { at: string | null; por: UserRef | null }
interface CompraWorkflow {
  criado: WorkflowStep; pago: WorkflowStep; separado: WorkflowStep;
  conferido: WorkflowStep; entregue: WorkflowStep; cancelado: WorkflowStep;
}
// One row of the append-only status history (compra_status_evento). `acao`
// includes 'reverter' for undos; `por` is null for system/webhook events (pago).
interface CompraEvento {
  acao: string; de_status: string | null; para_status: string;
  por: UserRef | null; at: string; nota: string | null;
}
interface Compra {
  id: string; status: string; total: number | null; criado_em: string;
  comprador: UserRef | null; vendedor: UserRef | null; itens: CompraItem[]; pix: PixInfo | null;
  endereco: EnderecoResumo | null;
  // Per-step summary (latest event per status); the full ordered timeline,
  // including reverts, is `eventos`. Both feed the seller's audit modal.
  workflow: CompraWorkflow;
  eventos: CompraEvento[];
}
interface AvalComentario { id: string; comentario: string; autor: UserRef | null; created_at: string }
interface AvalItem { id: string; nota: number; autor: UserRef | null; comentarios: AvalComentario[] }
interface Avaliacoes { media: number | null; total: number; avaliacoes: AvalItem[] }

const message = useMessage()
const authStore = useAuthStore()
const chatStore = useChatStore()
const route = useRoute()
const router = useRouter()

// Phase 11b — chat modal state. `conversarPedido` opens the thread for an
// order; the deep-link from the bell uses `?conversa=<compraId>` to do the
// same thing from outside this view.
const showChat = ref(false)
async function conversarPedido(c: Compra) {
  const conv = await chatStore.openCompra(c.id)
  if (!conv) {
    message.error('Não foi possível abrir a conversa')
    return
  }
  showChat.value = true
}
// "Falar com o vendedor" from a product card — opens a direct (orderless)
// thread with the seller. Hidden for the seller's own listings.
function podeFalarComVendedor(p: Produto): boolean {
  return !!p.vendedor?.id && p.vendedor.id !== authStore.user?.id
}
async function conversarVendedor(p: Produto) {
  if (!p.vendedor?.id) return
  const conv = await chatStore.openComVendedor(p.vendedor.id)
  if (!conv) {
    message.error('Não foi possível abrir a conversa')
    return
  }
  showChat.value = true
}

const modo = ref<'comprar' | 'vender'>('comprar')
const comprarView = ref<'produtos' | 'compras'>('produtos')

// Scroll-aware sub-tabs strip. `hideTabs` collapses the Produtos / Minhas
// compras tab strip when the user scrolls down past a small threshold, and
// re-opens it on any upward scroll. Threshold (80px) keeps the strip visible
// at the very top of the page so a flick at rest never flickers it. Listener
// is attached on mount and torn down on unmount.
const hideTabs = ref(false)
let lastScrollY = 0
function onScroll() {
  const y = window.scrollY
  if (y < 80) {
    hideTabs.value = false
  } else if (y > lastScrollY) {
    hideTabs.value = true
  } else if (y < lastScrollY) {
    hideTabs.value = false
  }
  lastScrollY = y
}
const venderView = ref<'anuncios' | 'vendas'>('anuncios')
const pixConfigurado = ref(true)

const busca = ref('')
const produtos = ref<Produto[]>([])
const loadingProdutos = ref(false)
const produtosTotal = ref(0)
const page = ref(1)
const pageSize = 24
const precoMin = ref<number | null>(null)
const precoMax = ref<number | null>(null)
const unidadeFiltro = ref<string | null>(null)
const ordenar = ref<string | null>(null)
const showFiltros = ref(false)
const totalPaginas = computed(() => Math.max(1, Math.ceil(produtosTotal.value / pageSize)))

const compras = ref<Compra[]>([])
const vendas = ref<Compra[]>([])
const meusAnuncios = ref<Produto[]>([])
const loadingPedidos = ref(false)
const loadingAnuncios = ref(false)

// "Compras feitas" shows each order as a collapsible *batch* (one purchase from
// a vendor, holding many units). Tapping a batch header expands its full item
// listing + the per-order actions. Keyed by compra id; several can be open.
const comprasExpandidas = ref<Record<string, boolean>>({})
function toggleCompra(id: string) {
  comprasExpandidas.value[id] = !comprasExpandidas.value[id]
}

// "Vendas feitas" mirrors the batch layout: each sale is a collapsible batch
// (one order from a buyer, holding many units). Separate map from the buyer
// side so the two lists expand independently.
const vendasExpandidas = ref<Record<string, boolean>>({})
function toggleVenda(id: string) {
  vendasExpandidas.value[id] = !vendasExpandidas.value[id]
}


// PIX modal
const showPixModal = ref(false)
const pixCompra = ref<Compra | null>(null)
const atualizandoPix = ref(false)

// Delivery address (Phase 7)
interface Endereco { id: string; cep: string; logradouro: string | null; bairro: string | null; localidade: string | null; uf: string | null }
const enderecos = ref<Endereco[]>([])
const enderecoSel = ref<string | null>(null)
function enderecoLabel(e: Endereco): string {
  const cidade = e.localidade && e.uf ? `${e.localidade}/${e.uf}` : e.localidade ?? ''
  return [e.logradouro, e.bairro, cidade].filter(Boolean).join(', ') || e.cep
}
const enderecoOptions = computed(() => [
  { label: '— sem endereço —', value: null },
  ...enderecos.value.map((e) => ({ label: enderecoLabel(e), value: e.id })),
])
async function loadEnderecos() {
  try {
    const r = await api.get('/auth/profile/enderecos')
    if (r.ok) enderecos.value = await r.json()
  } catch { /* ignore */ }
}

// Cart (Phase 6) — state lives in CartStore so the TopMenu CartIcon and this
// view share the same source of truth. `showCartModal` is destructured as a
// ref so v-model:show + useBackButtonClose can both bind to it.
const cartStore = useCartStore()

// Cart steppers update only via the +/- buttons. `readonly` on the native input
// keeps the mobile soft-keyboard from popping up (and blocks free typing) while
// leaving the component's own `readonly` prop false, so the buttons stay live.
// `inputmode: none` is a belt-and-suspenders hint for browsers that ignore it.
const noKeyboardInput = { readonly: true, inputmode: 'none' } as const
const { showModal: showCartModal } = storeToRefs(cartStore)
// Mobile back button / browser back closes the cart instead of navigating away,
// using the same composable that handles the bell + chat popovers.
useBackButtonClose(showCartModal)

// ── Denúncia modal ───────────────────────────────────────────────────────────
// One-shot modal for filing a denúncia against a produto. State lives here
// (not on each card) so the modal markup is rendered once. Backend enforces
// UNIQUE(produto, denunciante) — re-opening on a previously-reported produto
// will return a friendly 409 from the API.
const showDenunciaModal = ref(false)
const denunciaProduto = ref<Produto | null>(null)
const denunciaMotivo = ref<'ofensivo' | 'sementes_ilegais' | 'outro' | null>(null)
const denunciaDetalhe = ref('')
const denunciando = ref(false)
useBackButtonClose(showDenunciaModal)
function abrirDenuncia(p: Produto) {
  denunciaProduto.value = p
  denunciaMotivo.value = null
  denunciaDetalhe.value = ''
  showDenunciaModal.value = true
}
async function confirmarDenuncia() {
  if (!denunciaProduto.value || !denunciaMotivo.value) return
  denunciando.value = true
  try {
    const res = await api.post(`/auth/produtos/${denunciaProduto.value.id}/denuncias`, {
      motivo: denunciaMotivo.value,
      detalhe: denunciaDetalhe.value.trim() || null,
    })
    if (res.ok) {
      message.success('Denúncia enviada. Obrigado pela contribuição.')
      showDenunciaModal.value = false
    } else {
      const body = await res.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível enviar a denúncia')
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    denunciando.value = false
  }
}

const showCheckoutModal = ref(false)
const checkoutCompras = ref<Compra[]>([])
// Distinct sellers represented in the cart — drives the multi-seller warning
// at the top of the cart modal. Cart items with no individual vendedor (e.g.,
// future grupo-sellers) collapse into a single bucket so the count stays
// meaningful.
const vendedoresNoCarrinho = computed(() => {
  const set = new Set<string>()
  for (const i of cartStore.items) {
    set.add(i.produto.vendedor?.id ?? '__grupo__')
  }
  return set.size
})

// Per-line removal confirmation, keyed by product id (not array index) so the
// grouped-by-seller render order doesn't matter — when the id is non-null the
// dialog is open, on confirm we drop the matching cart line.
const idToRemove = ref<string | null>(null)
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
 * the button label can show `Finalizar com PIX · R$ X` without an extra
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
  items: CartLine[]
  total: number
}
const carrinhoPorVendedor = computed<CartGrupo[]>(() => {
  const map = new Map<string, CartGrupo>()
  for (const item of cartStore.items) {
    const key = item.produto.vendedor?.id ?? '__grupo__'
    let grupo = map.get(key)
    if (!grupo) {
      grupo = { vendedorKey: key, vendedor: item.produto.vendedor as UserRef | null, items: [], total: 0 }
      map.set(key, grupo)
    }
    grupo.items.push({ produto: item.produto, variante: item.variante, quantidade: item.quantidade } as CartLine)
    grupo.total += (item.variante.preco ?? 0) * item.quantidade
  }
  return Array.from(map.values())
})

// Per-seller "Finalizar com PIX" state. While one seller is checking out the
// other groups' buttons disable so the user can't race two requests.
const finalizandoVendedorKey = ref<string | null>(null)
async function finalizarVendedor(grupo: CartGrupo) {
  if (grupo.items.length === 0) return
  finalizandoVendedorKey.value = grupo.vendedorKey
  try {
    // Phase A: cart lines transact on variants (produto_unidade_tipo_id), not
    // listings. Each cart item now carries `variante.id` (the tipo id) which
    // the backend SKIP LOCKED claim runs against.
    const itens = grupo.items.map((i) => ({
      produto_unidade_tipo_id: i.variante.id,
      quantidade: i.quantidade,
    }))
    const res = await api.post('/auth/compras/carrinho', { itens, endereco_id: enderecoSel.value })
    if (res.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
    if (!res.ok) { message.error('Não foi possível finalizar a compra'); return }
    checkoutCompras.value = await res.json()
    await Promise.all(grupo.items.map((i) => cartStore.removeByVariantId(i.variante.id)))
    if (cartStore.items.length === 0) cartStore.showModal = false
    showCheckoutModal.value = true
  } catch { message.error('Erro de conexão') }
  finally { finalizandoVendedorKey.value = null }
}

// Inline reviews (Phase 3 surfaced on the listing). Lazy-loaded — a card only
// hits `/auth/produtos/:id/avaliacoes` after the user opens its accordion, so
// a page of 24 listings doesn't fire 24 extra requests on load.
const avaliacoesExpandidas = ref<Record<string, boolean>>({})
const avaliacoesPorProduto = ref<Record<string, Avaliacoes>>({})
const loadingAvaliacoes = ref<Record<string, boolean>>({})

async function toggleAvaliacoes(produtoId: string) {
  const open = !avaliacoesExpandidas.value[produtoId]
  avaliacoesExpandidas.value[produtoId] = open
  if (open && !avaliacoesPorProduto.value[produtoId]) {
    loadingAvaliacoes.value[produtoId] = true
    try {
      const r = await api.get(`/auth/produtos/${produtoId}/avaliacoes`)
      if (r.ok) {
        const data = await r.json() as Avaliacoes
        avaliacoesPorProduto.value[produtoId] = data
        // Hydrate the card's "Sua nota" widget from whatever the user has
        // already rated, so the stars reflect their existing pick instead
        // of starting at 0 every visit.
        const mine = data.avaliacoes.find((a) => a.autor?.id === authStore.user?.id)
        if (mine) minhaNotaCard.value[produtoId] = mine.nota
      }
    } catch { /* swallow — the empty state will render */ }
    finally { loadingAvaliacoes.value[produtoId] = false }
  }
}

// ── Inline product rating (Phase 2/3, surfaced on the card) ─────────────────
// Set of product ids the user has bought at least once. Anchors the "Sua
// nota" widget — only buyers see it. Cancelled orders are excluded so a
// throwaway pending+cancel cycle doesn't grant rating rights.
const produtosComprados = computed<Set<string>>(() => {
  const set = new Set<string>()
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
  return !!authStore.user?.id && p.vendedor?.id === authStore.user.id
}

const minhaNotaCard = ref<Record<string, number>>({})

// ── "Avaliar produto" modal ────────────────────────────────────────────────
// Two-step flow: clicking a star on the card opens this modal pre-filled
// with the clicked nota, so the user can adjust the rating *and* add a
// short comment in the same gesture. Comment is optional — if the textarea
// is empty we only POST the rating. The previous one-click-submit was
// frictionless but didn't give the user a way to say *why* without diving
// into the inline reviews accordion, which is the actual ask here.
//
// `avaliarTarget` is the produto being rated (we hold the ref directly so
// avaliacao_media / avaliacao_count can be patched in-place on confirm).
// `useBackButtonClose` mirrors the cart modal so Android back simply
// closes instead of leaving the route.
const showAvaliarModal = ref(false)
const avaliarTarget = ref<Produto | null>(null)
const avaliarNota = ref(0)
const avaliarComentario = ref('')
const enviandoAvaliacao = ref(false)
useBackButtonClose(showAvaliarModal)

function abrirAvaliarModal(p: Produto, nota: number) {
  if (!nota) return
  avaliarTarget.value = p
  avaliarNota.value = nota
  avaliarComentario.value = ''
  showAvaliarModal.value = true
}

/**
 * Submit the rating (and the optional comment if non-empty). The backend
 * `AvaliacaoService.rate` upserts by (produto, usuário), so re-rating just
 * updates — no need to track first-time vs change-rating. We patch the
 * card's `★ X (Y)` summary in place from the returned aggregate, then
 * find the just-created/updated avaliacao by author === current user so we
 * can append the comment to *that* row's id (each comment is its own row
 * server-side, so re-rating with a new comment never overwrites the old
 * one). Cached reviews for this produto are dropped so the next
 * "Ver avaliações ▾" expand re-fetches with the new entry inline.
 */
async function confirmarAvaliacao() {
  const p = avaliarTarget.value
  const nota = avaliarNota.value
  if (!p || !nota) return
  enviandoAvaliacao.value = true
  try {
    const res = await api.post(`/auth/produtos/${p.id}/avaliacoes`, { nota })
    if (!res.ok) { message.error('Não foi possível avaliar'); return }
    const updated = await res.json() as Avaliacoes
    minhaNotaCard.value[p.id] = nota
    p.avaliacao_media = updated.media
    p.avaliacao_count = updated.total
    delete avaliacoesPorProduto.value[p.id]

    const texto = avaliarComentario.value.trim()
    if (texto) {
      const mine = updated.avaliacoes.find((a) => a.autor?.id === authStore.user?.id)
      if (mine) {
        const r = await api.post(`/auth/avaliacoes/${mine.id}/comentarios`, { comentario: texto })
        if (!r.ok) { message.warning('Avaliação salva, mas o comentário falhou'); return }
      }
    }
    // Show the *saved* nota in the toast — makes the upsert obvious. If the
    // user is re-rating a produto they already evaluated, the total count
    // won't change (server-side it's an upsert per (produto, usuário)), so
    // we surface the resulting média alongside so they can see *something*
    // moved. The stars emoji repeats `nota` times for a quick visual.
    const stars = '★'.repeat(nota)
    const mediaTxt = updated.media != null ? ` — média ${updated.media.toFixed(1)} (${updated.total})` : ''
    message.success(
      texto
        ? `${stars} salvo com comentário${mediaTxt}`
        : `${stars} salvo${mediaTxt}`,
    )
    showAvaliarModal.value = false
  } catch { message.error('Erro de conexão') }
  finally { enviandoAvaliacao.value = false }
}

// Novo produto modal
const showNovoModal = ref(false)
const criando = ref(false)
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
  plantio_id: string | null; colheita_id: string | null; processamento_id: string | null;
}>({
  titulo: '', descricao: '',
  unidades_tipo: [blankVariante()],
  // MVP: crioula-seeds-only — defaults to a semente crioula listing.
  semente_crioula: true, is_doacao: false, compliance_attested: false,
  // Optional provenance links (plantio/colheita/processamento this seed came from).
  plantio_id: null, colheita_id: null, processamento_id: null,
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

// ── Provenance links (plantio / colheita) ───────────────────────────────────
// The seller can tie a crioula-seed listing to the plantio (planting) and/or
// colheita (harvest) the seeds came from. These lists are the seller's own
// records (GET /auth/plantios|colheitas), loaded when the create/edit modal
// opens. Linking promotes the chosen record to super_public server-side so
// buyers can open it — the modal copy makes that explicit.
const meusPlantios = ref<ProvenanciaOpcao[]>([])
const meusColheitas = ref<ProvenanciaOpcao[]>([])
const meusProcessamentos = ref<ProvenanciaOpcao[]>([])
const provenanciaCarregada = ref(false)
function rotuloProvenancia(especie: string | null, data: string | null): string {
  const nome = especie?.trim() || 'Espécie não informada'
  return data ? `${nome} — ${formatData(data)}` : nome
}
async function carregarProvenancia() {
  if (provenanciaCarregada.value) return
  try {
    const [rp, rc, rpr] = await Promise.all([
      api.get('/auth/plantios'), api.get('/auth/colheitas'), api.get('/auth/processamentos'),
    ])
    if (rp.ok) {
      const rows = await rp.json()
      meusPlantios.value = (Array.isArray(rows) ? rows : []).map((p: any) => ({
        id: p.id, especie_nome: p.especie?.nome_cientifico ?? null, data: p.data_plantio ?? null, visibility: p.visibility,
      }))
    }
    if (rc.ok) {
      const rows = await rc.json()
      meusColheitas.value = (Array.isArray(rows) ? rows : []).map((c: any) => ({
        id: c.id, especie_nome: c.especie?.nome_cientifico ?? null, data: c.data_colheita ?? null, visibility: c.visibility,
      }))
    }
    if (rpr.ok) {
      const rows = await rpr.json()
      meusProcessamentos.value = (Array.isArray(rows) ? rows : []).map((p: any) => ({
        id: p.id, especie_nome: p.especie?.nome_cientifico ?? null, data: p.data_processamento ?? null, visibility: p.visibility,
      }))
    }
  } catch { /* non-fatal — the selects just stay empty */ }
  finally { provenanciaCarregada.value = true }
}
const plantioOptions = computed(() =>
  meusPlantios.value.map((p) => ({ label: rotuloProvenancia(p.especie_nome, p.data), value: p.id })),
)
const colheitaOptions = computed(() =>
  meusColheitas.value.map((c) => ({ label: rotuloProvenancia(c.especie_nome, c.data), value: c.id })),
)
const processamentoOptions = computed(() =>
  meusProcessamentos.value.map((p) => ({ label: rotuloProvenancia(p.especie_nome, p.data), value: p.id })),
)

// Edit provenance links on an existing listing (from "Meus anúncios"). Opens a
// small modal pre-filled with the listing's current links; saving PUTs the new
// (or cleared) links and refreshes the list.
const showVincularModal = ref(false)
const vincularProduto = ref<Produto | null>(null)
const vincularForm = ref<{ plantio_id: string | null; colheita_id: string | null; processamento_id: string | null }>({ plantio_id: null, colheita_id: null, processamento_id: null })
const salvandoVinculo = ref(false)
function abrirVincular(p: Produto) {
  vincularProduto.value = p
  vincularForm.value = { plantio_id: p.plantio_id ?? null, colheita_id: p.colheita_id ?? null, processamento_id: p.processamento_id ?? null }
  provenanciaCarregada.value = false
  void carregarProvenancia()
  showVincularModal.value = true
}
async function salvarVinculo() {
  if (!vincularProduto.value) return
  salvandoVinculo.value = true
  try {
    const res = await api.put(`/auth/produtos/${vincularProduto.value.id}`, {
      plantio_id: vincularForm.value.plantio_id,
      colheita_id: vincularForm.value.colheita_id,
      processamento_id: vincularForm.value.processamento_id,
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
function fotoUrl(p: Produto): string | null {
  return p.imagens?.find((i) => i.principal)?.imagem_url ?? p.imagens?.[0]?.imagem_url ?? null
}
function tituloPedido(c: Compra): string {
  return c.itens?.[0]?.titulo ?? 'Pedido'
}
function statusLabel(s: string): string {
  const m: Record<string, string> = {
    pending: 'aguardando pagamento', pago: 'pago', separado: 'separado',
    conferido: 'conferido', entregue: 'entregue', cancelado: 'cancelado',
  }
  return m[s] ?? s
}
function statusType(s: string): 'default' | 'warning' | 'success' | 'info' | 'error' {
  if (s === 'pending') return 'warning'
  if (s === 'cancelado') return 'error'
  if (s === 'entregue' || s === 'pago') return 'success'
  return 'info'
}

// ── Comprar ──────────────────────────────────────────────────────────────────
let buscaTimer: ReturnType<typeof setTimeout> | null = null
function onBuscaInput() {
  if (buscaTimer) clearTimeout(buscaTimer)
  buscaTimer = setTimeout(aplicarFiltros, 300)
}
function aplicarFiltros() {
  page.value = 1
  loadProdutos()
}
function mudarPagina(delta: number) {
  page.value = Math.min(Math.max(1, page.value + delta), totalPaginas.value)
  loadProdutos()
}
const ordenarOptions = [
  { label: 'Mais recentes', value: null },
  { label: 'Menor preço', value: 'preco_asc' },
  { label: 'Maior preço', value: 'preco_desc' },
]
const unidadeFiltroOptions = [{ label: 'Todas', value: null }, ...unidadeOptions]
async function loadProdutos() {
  loadingProdutos.value = true
  try {
    const params = new URLSearchParams()
    const q = busca.value.trim()
    if (q) params.set('q', q)
    if (precoMin.value != null) params.set('preco_min', String(precoMin.value))
    if (precoMax.value != null) params.set('preco_max', String(precoMax.value))
    if (unidadeFiltro.value) params.set('unidade', unidadeFiltro.value)
    if (ordenar.value) params.set('ordenar', ordenar.value)
    params.set('page', String(page.value))
    params.set('page_size', String(pageSize))
    const res = await api.get(`/auth/produtos?${params.toString()}`)
    const data = res.ok ? await res.json() : { items: [], total: 0 }
    produtos.value = data.items ?? []
    produtosTotal.value = data.total ?? 0
    // Seed the per-card "Sua nota" stars from each item's `minha_nota` so the
    // user sees their existing rating immediately. Without this, re-rating a
    // produto they already evaluated looks like a no-op — the card starts at
    // 0★, they click 4★, the modal opens, the POST upserts (count stays the
    // same since it was already 1), and they conclude their rating wasn't
    // saved. With it, the card shows e.g. 5★ from the seed and they can see
    // they're *changing* their nota.
    for (const p of produtos.value) {
      if (p.minha_nota != null) minhaNotaCard.value[p.id] = p.minha_nota
    }
  } catch { produtos.value = []; produtosTotal.value = 0 } finally { loadingProdutos.value = false }
}
// Clicking a produto now navigates to its dedicated, shareable page
// (/produto/:id) instead of opening a modal — see ProdutoDetalhe.vue.
function verProduto(id: string) {
  router.push({ name: 'produto', params: { id } })
}
function verPlantio(id: string) {
  router.push({ name: 'plantio-detail', params: { plantioId: id } })
}
function verColheita(id: string) {
  router.push({ name: 'colheita-detail', params: { colheitaId: id } })
}
function verProcessamento(id: string) {
  router.push({ name: 'processamento-detail', params: { processamentoId: id } })
}
// Provenance entries rendered as extra carousel slides at the end of a product
// card (each previews the linked record's first photo under a shaded overlay).
function provSlides(p: Produto): ProvSlide[] {
  const out: ProvSlide[] = []
  if (p.plantio) out.push({ kind: 'plantio', id: p.plantio.id, imagem_url: p.plantio.imagem_url ?? null, label: 'Ver plantio' })
  if (p.colheita) out.push({ kind: 'colheita', id: p.colheita.id, imagem_url: p.colheita.imagem_url ?? null, label: 'Ver colheita' })
  if (p.processamento) out.push({ kind: 'processamento', id: p.processamento.id, imagem_url: p.processamento.imagem_url ?? null, label: 'Ver processamento' })
  return out
}
function verProvenancia(kind: ProvSlide['kind'], id: string) {
  if (kind === 'plantio') verPlantio(id)
  else if (kind === 'colheita') verColheita(id)
  else verProcessamento(id)
}
async function atualizarPix() {
  if (!pixCompra.value) return
  atualizandoPix.value = true
  try {
    const res = await api.get(`/auth/compras/${pixCompra.value.id}`)
    if (res.ok) {
      pixCompra.value = await res.json()
      if (pixCompra.value?.status === 'pago') message.success('Pagamento confirmado!')
      else message.info('Pagamento ainda não identificado')
    }
  } catch { /* ignore */ } finally { atualizandoPix.value = false }
}
function reabrirPix(c: Compra) { pixCompra.value = c; showPixModal.value = true }

// ── Carrinho (Phase 6) — all backed by the shared CartStore ────────────────
/**
 * Card-level stepper change: card UI exposes only the listing, so we pick
 * its first (default) variant to set the absolute pack count on. For a
 * full per-variant UI a follow-up will route the click through a picker.
 */
async function onCardStepperChange(produto: Produto, v: number | null) {
  const variante = produto.variantes?.[0]
  if (!variante) return
  // Detect whether this change is an *addition* (quantity went up) so we only
  // alert when the user actually adds, not on decrements/removals.
  const anterior = cartStore.quantityOf(variante.id)
  const res = await cartStore.setQuantity(
    { id: produto.id, titulo: produto.titulo, vendedor: produto.vendedor },
    {
      id: variante.id, unidade: variante.unidade,
      quantidade_por_unidade: variante.quantidade_por_unidade,
      rotulo: variante.rotulo, preco: variante.preco, disponivel: variante.disponivel,
    },
    v,
  )
  if (!res.ok) {
    // Server rejected it (e.g. own product / out of stock). Tell the user
    // instead of silently leaving the stepper in a half-changed state.
    message.error(res.error ?? 'Não foi possível atualizar o carrinho')
    return
  }
  if (typeof v === 'number' && Number.isFinite(v) && v > anterior) {
    message.success(`"${produto.titulo ?? 'Item'}" adicionado ao carrinho`)
  }
}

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
async function loadMinhasCompras() {
  loadingPedidos.value = true
  try { const r = await api.get('/auth/compras/minhas'); compras.value = r.ok ? await r.json() : [] }
  finally { loadingPedidos.value = false }
}
async function irMinhasCompras() {
  comprarView.value = 'compras'
  await loadMinhasCompras()
}
/**
 * Dispatcher for the Comprar sub-tab — fetches the orders list whenever the
 * user switches to "Minhas compras" so the data is fresh, otherwise just
 * flips the view. Keeps the click/load contract the old buttons had.
 */
function onComprarViewChange(name: string | number) {
  const v = String(name) as 'produtos' | 'compras'
  if (v === 'compras') irMinhasCompras()
  else comprarView.value = v
}
/**
 * Same shape for the Vender sub-tab. Both `irMeusAnuncios` and `irMinhasVendas`
 * already set the view and fetch their respective list, so we just dispatch.
 */
function onVenderViewChange(name: string | number) {
  const v = String(name) as 'anuncios' | 'vendas'
  if (v === 'vendas') irMinhasVendas()
  else irMeusAnuncios()
}
async function irMinhasVendas() {
  venderView.value = 'vendas'
  loadingPedidos.value = true
  try { const r = await api.get('/auth/compras/vendas'); vendas.value = r.ok ? await r.json() : [] }
  finally { loadingPedidos.value = false }
}
async function cancelar(c: Compra) {
  const r = await api.post(`/auth/compras/${c.id}/cancelar`, {})
  if (r.ok) { message.success('Pedido cancelado'); irMinhasCompras() } else message.error('Não foi possível cancelar')
}
// ── "Não recebi" confirm modal ─────────────────────────────────────────────
// The buyer's "Não recebi" button is destructive in tone (the seller gets a
// notification + the order shows a dispute tag), so we route it through a
// confirm dialog instead of POSTing on first tap. `compraNaoRecebi` is null
// when the modal is closed; `enviandoNaoRecebi` disables the confirm button
// during the in-flight POST so a fast double-tap can't double-report.
const compraNaoRecebi = ref<Compra | null>(null)
const enviandoNaoRecebi = ref(false)

/** Returns true if any item in the order has been flagged by the buyer. */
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

// Statuses a seller can undo (pago is owned by the PIX webhook, never reverted).
const STATUS_REVERTIVEL = ['separado', 'conferido', 'entregue']
function podeDesfazer(c: Compra): boolean { return STATUS_REVERTIVEL.includes(c.status) }
function labelDoStatus(s: string): string { return workflowSteps.find((w) => w.key === s)?.label ?? s }
function statusAnterior(s: string): string {
  const order = ['pago', 'separado', 'conferido', 'entregue']
  const i = order.indexOf(s)
  return i > 0 ? order[i - 1] : s
}

/** Only the current (latest) step is uncheckable, to undo it; earlier steps
 *  stay locked and `pago` is never undoable. Drives the checkbox `:disabled`. */
function isStepUndoable(c: Compra, step: WorkflowKey): boolean {
  return podeDesfazer(c) && c.status === step
}
/** Checkbox tick on the next step → ask before advancing. */
function pedirAvanco(c: Compra, step: typeof workflowSteps[number]) {
  if (acaoVendaPendente.value || !step.action || !isStepActionable(c, step.key)) return
  workflowPrompt.value = { kind: 'forward', compra: c, action: step.action, label: step.label }
}
/** Unchecking the current step → ask before stepping the status back one. */
function pedirDesfazer(c: Compra) {
  if (acaoVendaPendente.value || !podeDesfazer(c)) return
  workflowPrompt.value = { kind: 'undo', compra: c, fromLabel: labelDoStatus(c.status), toLabel: labelDoStatus(statusAnterior(c.status)) }
}
function cancelarWorkflow() { workflowPrompt.value = null }

/** Runs the confirmed change — forward (separar/conferir/entregar) or undo. */
async function confirmarWorkflow() {
  const p = workflowPrompt.value
  if (!p || acaoVendaPendente.value) return
  acaoVendaPendente.value = p.compra.id
  try {
    const url = p.kind === 'forward'
      ? `/auth/compras/${p.compra.id}/${p.action}`
      : `/auth/compras/${p.compra.id}/reverter`
    const r = await api.post(url, {})
    if (r.ok) { message.success(p.kind === 'forward' ? 'Pedido atualizado' : 'Etapa desfeita'); await irMinhasVendas() }
    else message.error('Falha ao atualizar')
  } finally { acaoVendaPendente.value = null; workflowPrompt.value = null }
}

// ── Status filter chips above the vendas list ──────────────────────────────
// `null` ⇒ "Todos" (no filter). Counts are computed from the *unfiltered*
// vendas array so each chip can show e.g. "Pago (3)" — the seller sees
// where the workload is without having to click through.
const vendasStatusFiltro = ref<string | null>(null)
const VENDAS_STATUS_OPTIONS: ReadonlyArray<{ label: string; value: string | null }> = [
  { label: 'Todos',       value: null },
  { label: 'Pago',        value: 'pago' },
  { label: 'Separado',    value: 'separado' },
  { label: 'Conferido',   value: 'conferido' },
  { label: 'Entregue',    value: 'entregue' },
  { label: 'Reembolsado', value: 'reembolsado' },
  { label: 'Cancelado',   value: 'cancelado' },
  { label: 'Aguardando',  value: 'pending' },
]
const vendasFilterOptions = computed(() => VENDAS_STATUS_OPTIONS.map((o) => ({
  ...o,
  count: o.value == null ? vendas.value.length : vendas.value.filter((c) => c.status === o.value).length,
})))
const vendasFiltradas = computed(() => {
  if (!vendasStatusFiltro.value) return vendas.value
  return vendas.value.filter((c) => c.status === vendasStatusFiltro.value)
})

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
  criar: 'Pedido criado', pagar: 'Pago', separar: 'Separado',
  conferir: 'Conferido', entregar: 'Entregue', cancelar: 'Cancelado', reembolsar: 'Reembolsado',
}
const ACAO_TONE: Record<string, 'ok' | 'error' | 'muted'> = {
  criar: 'ok', pagar: 'ok', separar: 'ok', conferir: 'ok', entregar: 'ok',
  reverter: 'muted', cancelar: 'error', reembolsar: 'muted',
}
const STATUS_LABEL_PT: Record<string, string> = {
  pending: 'Pendente', pago: 'Pago', separado: 'Separado', conferido: 'Conferido',
  entregue: 'Entregue', cancelado: 'Cancelado', reembolsado: 'Reembolsado',
}
// The audit timeline now renders the full append-only event history (oldest →
// newest), so undos appear as their own "Desfeito" rows rather than silently
// rewinding the earlier steps.
function auditoriaRows(c: Compra): Array<{ key: string; label: string; at: string | null; por: UserRef | null; tone: 'ok' | 'error' | 'muted' }> {
  const evs = c.eventos ?? []
  if (evs.length === 0) {
    return [{ key: 'criado', label: 'Pedido criado', at: c.criado_em, por: c.comprador, tone: 'ok' }]
  }
  return evs.map((e, i) => ({
    key: `${e.acao}-${i}`,
    label: e.acao === 'reverter'
      ? `Desfeito — voltou para ${STATUS_LABEL_PT[e.para_status] ?? e.para_status}`
      : (ACAO_LABEL[e.acao] ?? e.para_status),
    at: e.at,
    por: e.por,
    tone: ACAO_TONE[e.acao] ?? 'ok',
  }))
}
async function reembolsar(c: Compra) {
  const r = await api.post(`/auth/compras/${c.id}/reembolsar`, {})
  if (r.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
  if (r.ok) { message.success('Pedido reembolsado'); irMinhasVendas() } else message.error('Falha ao reembolsar')
}

// ── Vender / anúncios ────────────────────────────────────────────────────────
async function irMeusAnuncios() {
  venderView.value = 'anuncios'
  loadingAnuncios.value = true
  try { const r = await api.get('/auth/produtos/meus'); meusAnuncios.value = r.ok ? await r.json() : [] }
  finally { loadingAnuncios.value = false }
}
function abrirNovoProduto() {
  novoForm.value = {
    titulo: '', descricao: '',
    unidades_tipo: [blankVariante()],
    // MVP: crioula-seeds-only marketplace — every listing is a semente crioula,
    // so the flag is on (and locked in the template). is_doacao stays optional.
    semente_crioula: true, is_doacao: false, compliance_attested: false,
    plantio_id: null, colheita_id: null, processamento_id: null,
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
  showNovoModal.value = true
}
async function onPickImagem(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  uploadingImg.value = true
  try {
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
    if (!res.ok || !data?.imagem?.id) { message.error(data?.error ?? 'Falha ao enviar imagem'); return }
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
    if (!res.ok || !data?.imagem?.id) {
      message.error(data?.error ?? 'Falha ao enviar documento')
      return
    }
    autDocs.value.push({
      imagem_id: data.imagem.id,
      descricao: file.name,
      preview: data.imagem.imagem_url ?? '',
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

async function criarProduto() {
  criando.value = true
  try {
    const f = novoForm.value
    const res = await api.post('/auth/produtos', {
      titulo: f.titulo.trim(),
      descricao: f.descricao.trim() || null,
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
      imagem_ids: novoImagemIds.value,
      // Optional provenance links. Linking promotes the record to super_public
      // server-side so buyers can open it from the produto card.
      plantio_id: f.plantio_id,
      colheita_id: f.colheita_id,
      processamento_id: f.processamento_id,
    })
    if (res.ok) { message.success('Anúncio publicado!'); showNovoModal.value = false; irMeusAnuncios() }
    else {
      const body = await res.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível publicar')
    }
  } catch { message.error('Erro de conexão') } finally { criando.value = false }
}
async function alternarAtivo(p: Produto) {
  const r = await api.put(`/auth/produtos/${p.id}`, { ativo: !p.ativo })
  if (r.ok) irMeusAnuncios()
}
async function removerAnuncio(p: Produto) {
  const r = await api.delete(`/auth/produtos/${p.id}`)
  if (r.ok) { message.success('Anúncio removido'); irMeusAnuncios() }
}

// ── Modo / init ──────────────────────────────────────────────────────────────
function setModo(m: 'comprar' | 'vender') {
  modo.value = m
  if (m === 'comprar' && comprarView.value === 'produtos') loadProdutos()
  if (m === 'vender' && venderView.value === 'anuncios') irMeusAnuncios()
}

// ── Swipe between Mercado sub-views ────────────────────────────────────────
// Same gesture TopMenu uses to swipe between top-level routes, but here it
// navigates the *active mode's* sub-tabs: produtos ↔ compras in Comprar,
// anúncios ↔ vendas in Vender. The shape (50px horizontal threshold,
// blockers for in-page carousels / scrollable elements / open modals) is
// copied verbatim from TopMenu.vue:218-258 to keep the two gestures feeling
// identical.
//
// Conflict avoidance: TopMenu also listens at the document level for the
// route-switch gesture. We register here in the *capture* phase, so this
// handler fires before TopMenu's bubble-phase one. When Mercado actually
// consumes a swipe (i.e. it changes a sub-view) we `stopPropagation` so the
// same gesture doesn't also flip the top-level route out from under the
// user. Swipes Mercado declines (too short, vertical-dominant, blocked) are
// left to propagate so TopMenu's route-swipe can still pick them up — same
// "do nothing" outcome it'd reach on its own anyway.
let mercadoSwipeStartX = 0
let mercadoSwipeStartY = 0
let mercadoSwipeBlocked = false

function mercadoHasHorizontalScroll(el: Element | null): boolean {
  while (el && el !== document.body) {
    const { overflowX } = getComputedStyle(el)
    if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return true
    el = el.parentElement
  }
  return false
}

function mercadoStartedInsideCarousel(el: Element | null): boolean {
  while (el && el !== document.body) {
    if (el.classList && el.classList.contains('n-carousel')) return true
    el = el.parentElement
  }
  return false
}

function onMercadoSwipeStart(e: TouchEvent) {
  mercadoSwipeStartX = e.touches[0].clientX
  mercadoSwipeStartY = e.touches[0].clientY
  const target = e.target as Element
  mercadoSwipeBlocked = mercadoHasHorizontalScroll(target)
    || mercadoStartedInsideCarousel(target)
    || !!document.querySelector('.n-modal-mask')
}

function onMercadoSwipeEnd(e: TouchEvent) {
  if (mercadoSwipeBlocked) return
  const dx = e.changedTouches[0].clientX - mercadoSwipeStartX
  const dy = e.changedTouches[0].clientY - mercadoSwipeStartY
  if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return

  // Sub-view order depends on the active mode. Match the n-tab-pane order
  // in the template so the gesture aligns with what the user sees in the
  // teleported tab strip.
  const subViews = modo.value === 'comprar' ? ['produtos', 'compras'] : ['anuncios', 'vendas']
  const current = modo.value === 'comprar' ? comprarView.value : venderView.value
  const idx = subViews.indexOf(current as string)
  if (idx === -1) return

  let nextView: string | null = null
  if (dx < 0 && idx < subViews.length - 1) nextView = subViews[idx + 1]
  else if (dx > 0 && idx > 0) nextView = subViews[idx - 1]
  if (!nextView) return

  // We're consuming this gesture — stop it from bubbling up to TopMenu's
  // route-swipe handler, which would otherwise also navigate.
  e.stopPropagation()
  if (modo.value === 'comprar') onComprarViewChange(nextView)
  else onVenderViewChange(nextView)
}

onMounted(async () => {
  try {
    const r = await api.get('/auth/pagamento/status')
    if (r.ok) pixConfigurado.value = (await r.json()).pix_efi_configurado ?? false
  } catch { /* ignore */ }
  loadProdutos()
  loadEnderecos()
  // Silent — feeds `produtosComprados` so the "Sua nota" widget shows up on
  // the card grid without waiting for the user to open the Compras tab.
  loadMinhasCompras()
  // Idempotent — TopMenu also hydrates the cart on login. Calling here too
  // covers landing directly on /mercado after a refresh (TopMenu's onMounted
  // runs in parallel; either path populates the store before the user can
  // click "+" on a card).
  cartStore.hydrate()
  window.addEventListener('scroll', onScroll, { passive: true })
  // Capture-phase listeners so the sub-view swipe pre-empts TopMenu's
  // bubble-phase route swipe — see comment above the handler definitions.
  document.addEventListener('touchstart', onMercadoSwipeStart, { passive: true, capture: true })
  document.addEventListener('touchend',   onMercadoSwipeEnd,   { passive: true, capture: true })
  await handleDeepLink()
})

onBeforeUnmount(() => {
  window.removeEventListener('scroll', onScroll)
  document.removeEventListener('touchstart', onMercadoSwipeStart, { capture: true })
  document.removeEventListener('touchend',   onMercadoSwipeEnd,   { capture: true })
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
async function handleDeepLink() {
  const conversaCompraId = typeof route.query.conversa === 'string' ? route.query.conversa : null
  // `?conversaId=<id>` opens any thread by its conversa id (chat list rows,
  // including orderless direct chats). `?conversa=<compraId>` is the older
  // order-keyed link used by bell/notification deep-links — both kept.
  const conversaId = typeof route.query.conversaId === 'string' ? route.query.conversaId : null
  const compraId = typeof route.query.compra === 'string' ? route.query.compra : null
  const produtoId = typeof route.query.produto === 'string' ? route.query.produto : null
  // `?aba=produtos|compras` opens a specific comprar sub-tab (used by the
  // sub-tab strip the user-profile page teleports into the TopMenu).
  const aba = typeof route.query.aba === 'string' ? route.query.aba : null
  if (conversaId) {
    const conv = await chatStore.openConversaById(conversaId)
    if (conv) showChat.value = true
    router.replace({ query: { ...route.query, conversaId: undefined } })
  } else if (conversaCompraId) {
    const conv = await chatStore.openCompra(conversaCompraId)
    if (conv) showChat.value = true
    router.replace({ query: { ...route.query, conversa: undefined } })
  } else if (compraId) {
    modo.value = 'comprar'
    comprarView.value = 'compras'
    router.replace({ query: { ...route.query, compra: undefined } })
  } else if (produtoId) {
    // Deep-link to a single product → its dedicated, shareable page.
    router.replace({ name: 'produto', params: { id: produtoId } })
  } else if (aba === 'compras' || aba === 'produtos') {
    modo.value = 'comprar'
    if (aba === 'compras') await irMinhasCompras()
    else comprarView.value = 'produtos'
    router.replace({ query: { ...route.query, aba: undefined } })
  }
}
watch(() => route.query, () => { handleDeepLink() })
</script>

<style scoped lang="sass">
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
// compras, Meus anúncios, Minhas vendas). Same values EspecieProfile.vue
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

.filtros
  display: flex
  gap: 8px
  flex-wrap: wrap
  margin: 8px 0

.pager
  display: flex
  align-items: center
  justify-content: center
  gap: 14px
  margin-top: 14px

.pager-info
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.6)

.grid
  display: grid
  // Non-mobile: exactly two products per line. Was an `auto-fill, minmax(150px, 1fr)`
  // grid that filled 3+ columns on a wide desktop and made each card too narrow to
  // read the title/price/seller-row comfortably — two columns gives every card
  // the breathing room the carousel and details need.
  grid-template-columns: repeat(2, 1fr)
  gap: 12px
  // On mobile, stack one product per line so the carousel and details get
  // the full viewport width instead of squeezing into a 2-column layout.
  @media (max-width: $tablet)
    grid-template-columns: 1fr

.produto-card
  position: relative
  background-color: rgba(255, 255, 255, 0.04)
  border-radius: 8px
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
:deep(.produto-carousel)
  width: 100%
  height: 200px
  background-color: rgba(255, 255, 255, 0.05)

  img
    width: 100%
    height: 200px
    object-fit: cover
    display: block

.produto-carousel-slide
  position: relative
  width: 100%
  height: 200px
  cursor: pointer

.produto-carousel-empty
  display: flex
  align-items: center
  justify-content: center
  height: 200px
  background-color: rgba(255, 255, 255, 0.05)

  .produto-emoji
    font-size: 3rem

// Provenance slide — the linked plantio/colheita/processamento's first photo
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

// Cart modal header — icon + label sit on one line, vertically aligned.
.cart-header
  display: inline-flex
  align-items: center
  gap: 8px

.cart-header-text
  font-weight: 600

// Per-seller block inside the cart modal — light surface to visually separate
// each seller's items from the next, with a header row showing the seller's
// avatar + name and a primary "Finalizar com PIX" button at the bottom.
.cart-vendedor-grupo
  background-color: rgba(255, 255, 255, 0.02)
  border: 1px solid rgba(255, 255, 255, 0.06)
  border-radius: 8px
  padding: 10px
  margin-bottom: 14px

.cart-vendedor-header
  display: flex
  align-items: center
  gap: 10px
  margin-bottom: 8px
  padding-bottom: 6px
  border-bottom: 1px solid rgba(255, 255, 255, 0.08)

.cart-vendedor-nome
  font-size: 0.92rem
  font-weight: 600
  color: rgba(255, 255, 255, 0.82)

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
  gap: 8px
  margin-top: 8px

// "Compras feitas" batch card — same surface as .pedido-row, but the header is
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
  display: grid
  grid-template-columns: 1fr auto auto
  align-items: center
  gap: 8px
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.82)

.batch-item-nome
  overflow: hidden
  text-overflow: ellipsis
  white-space: nowrap

.batch-item-qtd
  color: rgba(255, 255, 255, 0.6)
  font-size: 0.8rem

.batch-item-sub
  font-variant-numeric: tabular-nums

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

.status-filter-count
  opacity: 0.65
  margin-left: 2px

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

.foto-add
  width: 64px
  height: 64px
  border-radius: 6px
  border: 1px dashed rgba(255, 255, 255, 0.3)
  display: flex
  align-items: center
  justify-content: center
  cursor: pointer
  color: rgba(255, 255, 255, 0.6)
  font-size: 0.8rem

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

// Provenance ("Ver plantio/colheita") link row on a product card.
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

// "plantio/colheita vinculado" tags under a listing in Meus anúncios.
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

.pix-total
  text-align: center
  font-weight: 700
  margin: 8px 0

.pix-pago
  text-align: center
  font-size: 1.1rem
  color: #36ad6a
  padding: 16px 0

.mercado-filler
  height: 84px

.bottom-action-bar
  position: fixed
  bottom: 0
  left: 50%
  transform: translateX(-50%)
  width: 100vw
  z-index: 1000
  background-color: rgb(24, 24, 28)
  border-top: 1px solid rgba(255, 255, 255, 0.1)
  display: flex
  justify-content: space-evenly
  align-items: stretch
  height: 64px
  @media (min-width: $tablet)
    width: 45rem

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
</style>
