<template>
  <n-dialog-provider>
    <div class="mercado">
      <div class="container">
        <h1 class="titulo">Mercado</h1>
      </div>

      <!-- ══════════════ COMPRAR ══════════════ -->
      <template v-if="modo === 'comprar'">
        <!--
          The 🛒 button used to live here; it moved into TopMenu's icons row
          (alongside chat + notifications) where the CartIcon component now
          renders the count badge and opens this view's cart modal.
        -->
        <div class="container sub-toggle">
          <n-button size="small" :type="comprarView === 'produtos' ? 'primary' : 'default'" @click="comprarView = 'produtos'">Produtos</n-button>
          <n-button size="small" :type="comprarView === 'compras' ? 'primary' : 'default'" @click="irMinhasCompras">Minhas compras</n-button>
        </div>

        <template v-if="comprarView === 'produtos'">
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
                Each card is no longer a single big "open modal" button — it now
                hosts interactive controls (quantity + add-to-cart + expandable
                reviews) directly. Only the title and the photo carousel slides
                trigger `abrirProduto`; everything else is its own affordance.
              -->
              <div v-for="p in produtos" :key="p.id" class="produto-card">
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
                  <n-avatar round :size="28" class="seller-avatar">{{ initialsFromUser(p.vendedor) }}</n-avatar>
                  <span class="produto-seller-nome">{{ nomeUser(p.vendedor) }}</span>
                </div>

                <!--
                  Photo carousel mirrors the MinhasPlantas pattern: dots + arrows
                  only when there is more than one image, autoplay off. Tapping
                  the image (the slide) opens the product modal.
                -->
                <n-carousel
                  v-if="p.imagens.length > 0"
                  :show-dots="p.imagens.length > 1"
                  :show-arrow="p.imagens.length > 1"
                  :autoplay="false"
                  class="produto-carousel"
                >
                  <div
                    v-for="img in p.imagens"
                    :key="img.id"
                    class="produto-carousel-slide"
                    @click="abrirProduto(p)"
                  >
                    <img :src="img.imagem_url ?? ''" :alt="p.titulo ?? 'Produto'" />
                  </div>
                </n-carousel>
                <div v-else class="produto-carousel produto-carousel-empty" @click="abrirProduto(p)">
                  <span class="produto-emoji">🧺</span>
                </div>

                <div class="produto-info">
                  <div class="produto-titulo clickable" @click="abrirProduto(p)">
                    {{ p.titulo ?? 'Produto' }}
                  </div>
                  <div class="produto-preco">
                    {{ formatBRL(p.preco) }}<span class="produto-unidade"> / {{ p.unidade ?? 'un' }}</span>
                  </div>
                  <p v-if="p.descricao" class="produto-descricao">{{ p.descricao }}</p>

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
                    The stepper *is* the cart line for this product: its value
                    is the current quantity already in the cart (0 if the user
                    hasn't added anything). `[-]` decrements/removes, `[+]`
                    increments/adds; no separate "Adicionar" button. Disabled
                    when the listing is sold-out.
                  -->
                  <div class="produto-acoes-inline">
                    <n-input-number
                      :value="cartStore.quantityOf(p.id)"
                      :min="0"
                      :max="Math.max(0, p.quantidade_disponivel)"
                      :disabled="p.quantidade_disponivel < 1"
                      :show-button="true"
                      button-placement="both"
                      size="small"
                      style="width: 130px;"
                      @update:value="(v) => cartStore.setQuantity(p, v)"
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
          <n-spin v-if="loadingPedidos" />
          <n-empty v-else-if="compras.length === 0" description="Você ainda não comprou nada" />
          <div v-else class="lista">
            <div v-for="c in compras" :key="c.id" class="pedido-row">
              <div class="pedido-topo">
                <span class="pedido-titulo">{{ tituloPedido(c) }}</span>
                <n-tag size="small" :type="statusType(c.status)" round>{{ statusLabel(c.status) }}</n-tag>
              </div>
              <div class="pedido-sub">{{ formatBRL(c.total) }} · {{ formatData(c.criado_em) }} · de {{ nomeUser(c.vendedor) }}</div>
              <div v-if="c.endereco" class="pedido-sub">📦 {{ c.endereco.resumo }}</div>
              <div class="pedido-acoes">
                <n-button v-if="c.pix && c.status === 'pending'" size="tiny" type="primary" @click="reabrirPix(c)">Ver PIX</n-button>
                <n-button v-if="['pending'].includes(c.status)" size="tiny" tertiary @click="cancelar(c)">Cancelar</n-button>
                <n-button v-if="c.status === 'entregue'" size="tiny" tertiary type="error" @click="naoRecebi(c)">Não recebi</n-button>
                <n-button size="tiny" tertiary @click="conversarPedido(c)">💬 Conversar</n-button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- ══════════════ VENDER ══════════════ -->
      <template v-else>
        <div class="container sub-toggle">
          <n-button size="small" type="primary" @click="abrirNovoProduto">+ Anunciar</n-button>
          <n-button size="small" :type="venderView === 'anuncios' ? 'primary' : 'default'" @click="irMeusAnuncios">Meus anúncios</n-button>
          <n-button size="small" :type="venderView === 'vendas' ? 'primary' : 'default'" @click="irMinhasVendas">Minhas vendas</n-button>
        </div>

        <div v-if="venderView === 'anuncios'" class="container">
          <n-spin v-if="loadingAnuncios" />
          <n-empty v-else-if="meusAnuncios.length === 0" description="Você ainda não anunciou nada" />
          <div v-else class="lista">
            <div v-for="p in meusAnuncios" :key="p.id" class="pedido-row">
              <div class="pedido-topo">
                <span class="pedido-titulo">{{ p.titulo }}</span>
                <n-tag size="small" :type="p.ativo ? 'success' : 'default'" round>{{ p.ativo ? 'ativo' : 'inativo' }}</n-tag>
              </div>
              <div class="pedido-sub">{{ formatBRL(p.preco) }} / {{ p.unidade }} · {{ p.quantidade_disponivel }} em estoque</div>
              <div class="pedido-acoes">
                <n-button size="tiny" tertiary @click="alternarAtivo(p)">{{ p.ativo ? 'Pausar' : 'Reativar' }}</n-button>
                <n-button size="tiny" type="error" tertiary @click="removerAnuncio(p)">Remover</n-button>
              </div>
            </div>
          </div>
        </div>

        <div v-else class="container">
          <n-spin v-if="loadingPedidos" />
          <n-empty v-else-if="vendas.length === 0" description="Nenhuma venda ainda" />
          <div v-else class="lista">
            <div v-for="c in vendas" :key="c.id" class="pedido-row">
              <div class="pedido-topo">
                <span class="pedido-titulo">{{ tituloPedido(c) }}</span>
                <n-tag size="small" :type="statusType(c.status)" round>{{ statusLabel(c.status) }}</n-tag>
              </div>
              <div class="pedido-sub">{{ formatBRL(c.total) }} · {{ formatData(c.criado_em) }} · para {{ nomeUser(c.comprador) }}</div>
              <div v-if="c.endereco" class="pedido-sub">📦 {{ c.endereco.resumo }}</div>
              <div class="pedido-acoes">
                <n-button v-if="c.status === 'pago'" size="tiny" @click="acaoVenda(c, 'separar')">Separar</n-button>
                <n-button v-if="c.status === 'separado'" size="tiny" @click="acaoVenda(c, 'conferir')">Conferir</n-button>
                <n-button v-if="c.status === 'conferido'" size="tiny" type="primary" @click="acaoVenda(c, 'entregar')">Entregar</n-button>
                <n-button v-if="['pago', 'separado', 'conferido'].includes(c.status)" size="tiny" type="error" tertiary @click="reembolsar(c)">Reembolsar</n-button>
                <n-button size="tiny" tertiary @click="conversarPedido(c)">💬 Conversar</n-button>
              </div>
            </div>
          </div>
        </div>
      </template>

      <div class="mercado-filler" />

      <!-- ══════════════ BOTTOM MENU ══════════════ -->
      <div class="bottom-action-bar">
        <button class="bottom-item" :class="{ active: modo === 'comprar' }" @click="setModo('comprar')">🛒 Comprar</button>
        <button class="bottom-item" :class="{ active: modo === 'vender' }" @click="setModo('vender')">🏷️ Vender</button>
      </div>

      <!-- ══════════════ PRODUTO / COMPRAR MODAL ══════════════ -->
      <n-modal v-model:show="showProdutoModal" preset="card" :title="produtoSel?.titulo ?? 'Produto'" style="width: 92vw; max-width: 460px;">
        <template v-if="produtoSel">
          <div class="modal-foto" :style="fotoStyle(produtoSel)"><span v-if="!fotoUrl(produtoSel)">🧺</span></div>
          <p v-if="produtoSel.descricao" class="modal-desc">{{ produtoSel.descricao }}</p>
          <div class="modal-preco">{{ formatBRL(produtoSel.preco) }} / {{ produtoSel.unidade }}</div>
          <div class="modal-sub">Vendido por {{ nomeUser(produtoSel.vendedor) }} · {{ produtoSel.quantidade_disponivel }} em estoque</div>
          <div v-if="produtoSel.vendedor_avaliacao_count" class="modal-sub">Vendedor: ★ {{ produtoSel.vendedor_avaliacao_media?.toFixed(1) }} ({{ produtoSel.vendedor_avaliacao_count }} avaliações)</div>

          <div class="campo">
            <label class="campo-label">Quantidade</label>
            <n-input-number v-model:value="quantidade" :min="1" :max="produtoSel.quantidade_disponivel" style="width: 100%;" />
          </div>
          <div v-if="enderecos.length" class="campo">
            <label class="campo-label">Endereço de entrega (opcional)</label>
            <n-select v-model:value="enderecoSel" :options="enderecoOptions" />
          </div>
          <n-button block tertiary :disabled="produtoSel.quantidade_disponivel < 1" style="margin-bottom: 8px;" @click="addToCart">
            + Adicionar ao carrinho
          </n-button>
          <n-button type="primary" block :loading="comprando" :disabled="!pixConfigurado || produtoSel.quantidade_disponivel < 1" @click="comprar">
            Comprar com PIX · {{ formatBRL((produtoSel.preco ?? 0) * (quantidade || 1)) }}
          </n-button>

          <!-- Avaliações -->
          <n-divider style="margin: 12px 0 8px;">Avaliações</n-divider>
          <div class="avaliar-linha">
            <span>Sua nota:</span>
            <n-rate v-model:value="minhaNota" @update:value="avaliar" />
          </div>
          <div v-if="avaliacoes && avaliacoes.total > 0" class="avaliacoes-resumo">
            ★ {{ avaliacoes.media?.toFixed(1) }} ({{ avaliacoes.total }} avaliações)
          </div>
          <div v-if="avaliacoes && avaliacoes.avaliacoes.length" class="avaliacoes-lista">
            <div v-for="a in avaliacoes.avaliacoes" :key="a.id" class="avaliacao-item">
              <div class="avaliacao-topo">
                <span class="avaliacao-estrelas">{{ '★'.repeat(a.nota) }}{{ '☆'.repeat(5 - a.nota) }}</span>
                <span class="avaliacao-autor">{{ nomeUser(a.autor) }}</span>
              </div>
              <div v-for="c in a.comentarios" :key="c.id" class="avaliacao-comentario">
                <strong>{{ nomeUser(c.autor) }}:</strong> {{ c.comentario }}
              </div>
              <div class="avaliacao-responder">
                <n-input v-model:value="comentarioInputs[a.id]" size="small" placeholder="Responder…" @keyup.enter="comentar(a.id)" />
                <n-button size="small" tertiary :disabled="!comentarioInputs[a.id]" @click="comentar(a.id)">Enviar</n-button>
              </div>
            </div>
          </div>
        </template>
      </n-modal>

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
        <div class="campo-linha">
          <div class="campo">
            <label class="campo-label">Preço (R$) *</label>
            <n-input-number v-model:value="novoForm.preco" :min="0.01" :precision="2" style="width: 100%;" />
          </div>
          <div class="campo">
            <label class="campo-label">Unidade</label>
            <n-select v-model:value="novoForm.unidade" :options="unidadeOptions" />
          </div>
          <div class="campo">
            <label class="campo-label">Estoque</label>
            <n-input-number v-model:value="novoForm.quantidade" :min="0" :precision="0" style="width: 100%;" />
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
        <n-button type="primary" block :loading="criando" :disabled="!podeAnunciar" @click="criarProduto">Publicar anúncio</n-button>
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
              <n-avatar round :size="28">{{ initialsFromUser(grupo.vendedor) }}</n-avatar>
              <span class="cart-vendedor-nome">{{ nomeUser(grupo.vendedor) }}</span>
            </div>

            <div
              v-for="item in grupo.items"
              :key="item.produto.id"
              class="pedido-row"
              style="margin-bottom: 8px;"
            >
              <div class="pedido-topo">
                <span class="pedido-titulo">{{ item.produto.titulo }}</span>
                <!-- Trash-can icon — confirm dialog before actually removing. -->
                <n-button
                  size="tiny"
                  circle
                  type="error"
                  title="Remover item"
                  @click="askRemoveById(item.produto.id)"
                >
                  <template #icon>
                    <n-icon>
                      <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                    </n-icon>
                  </template>
                </n-button>
              </div>
              <div class="pedido-sub">
                {{ formatBRL(item.produto.preco) }} / {{ item.produto.unidade }}
              </div>
              <div class="cart-stepper">
                <n-input-number
                  :value="item.quantidade"
                  :min="0"
                  :max="Math.max(0, item.produto.quantidade_disponivel)"
                  :show-button="true"
                  button-placement="both"
                  size="small"
                  style="width: 130px;"
                  @update:value="(v) => cartStore.setQuantity(item.produto, v)"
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
    </div>
  </n-dialog-provider>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, watch } from 'vue'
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

interface UserRef { id: string; username_slug: string | null; nome: string | null }
interface ProdutoImg { id: string; imagem_url: string | null; principal: boolean }
interface Produto {
  id: string; titulo: string | null; descricao: string | null; preco: number | null;
  unidade: string | null; quantidade_disponivel: number; ativo: boolean;
  vendedor: UserRef | null; imagens: ProdutoImg[]; avaliacao_media: number | null; avaliacao_count: number;
  vendedor_avaliacao_media: number | null; vendedor_avaliacao_count: number;
}
interface PixInfo { status: string; copia_cola: string | null; qr_code_base64: string | null; txid: string | null; valor: number | null }
interface CompraItem { id: string; titulo: string | null; unidade: string | null; quantidade: number; preco_unitario: number | null }
interface EnderecoResumo { id: string; resumo: string; cep: string; nome: string | null }
interface Compra {
  id: string; status: string; total: number | null; criado_em: string;
  comprador: UserRef | null; vendedor: UserRef | null; itens: CompraItem[]; pix: PixInfo | null;
  endereco: EnderecoResumo | null;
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

const modo = ref<'comprar' | 'vender'>('comprar')
const comprarView = ref<'produtos' | 'compras'>('produtos')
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

// Produto / comprar modal
const showProdutoModal = ref(false)
const produtoSel = ref<Produto | null>(null)
const quantidade = ref(1)
const comprando = ref(false)
const avaliacoes = ref<Avaliacoes | null>(null)
const minhaNota = ref(0)
const comentarioInputs = ref<Record<string, string>>({})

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
const { showModal: showCartModal } = storeToRefs(cartStore)
// Mobile back button / browser back closes the cart instead of navigating away,
// using the same composable that handles the bell + chat popovers.
useBackButtonClose(showCartModal)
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
  const t = cartStore.items.find((i) => i.produto.id === id)?.produto.titulo ?? 'este item'
  return `Tem certeza que deseja remover "${t}" do carrinho?`
})
function askRemoveById(id: string) {
  idToRemove.value = id
}
function cancelRemove() {
  idToRemove.value = null
}
function doRemoveConfirmed() {
  if (idToRemove.value) {
    cartStore.removeByProductId(idToRemove.value)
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
interface CartGrupo {
  vendedorKey: string
  vendedor: UserRef | null
  items: { produto: Produto; quantidade: number }[]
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
    grupo.items.push({ produto: item.produto as Produto, quantidade: item.quantidade })
    grupo.total += (item.produto.preco ?? 0) * item.quantidade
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
    const itens = grupo.items.map((i) => ({ produto_id: i.produto.id, quantidade: i.quantidade }))
    const res = await api.post('/auth/compras/carrinho', { itens, endereco_id: enderecoSel.value })
    if (res.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
    if (!res.ok) { message.error('Não foi possível finalizar a compra'); return }
    checkoutCompras.value = await res.json()
    // Drop the seller's items from the cart; remaining seller groups stay so
    // the user can keep checking out one at a time.
    for (const i of grupo.items) cartStore.removeByProductId(i.produto.id)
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
      if (r.ok) avaliacoesPorProduto.value[produtoId] = await r.json()
    } catch { /* swallow — the empty state will render */ }
    finally { loadingAvaliacoes.value[produtoId] = false }
  }
}

// Novo produto modal
const showNovoModal = ref(false)
const criando = ref(false)
const novoForm = ref<{ titulo: string; descricao: string; preco: number | null; unidade: string; quantidade: number }>({
  titulo: '', descricao: '', preco: null, unidade: 'kg', quantidade: 1,
})
const novoImagemIds = ref<string[]>([])
const novoImagemPreviews = ref<string[]>([])
const uploadingImg = ref(false)
const unidadeOptions = ['kg', 'g', 'unidade', 'dúzia', 'maço', 'l', 'ml', 'caixa', 'pacote'].map((u) => ({ label: u, value: u }))

const podeAnunciar = computed(() => novoForm.value.titulo.trim().length >= 2 && (novoForm.value.preco ?? 0) > 0)

// ── Helpers ────────────────────────────────────────────────────────────────
function formatBRL(v: number | null | undefined): string {
  return v == null ? '—' : v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}
function formatData(s: string): string {
  return s ? new Date(s).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : ''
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
function fotoStyle(p: Produto) {
  const u = fotoUrl(p)
  return u ? { backgroundImage: `url(${u})`, backgroundSize: 'cover', backgroundPosition: 'center' } : {}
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
  } catch { produtos.value = []; produtosTotal.value = 0 } finally { loadingProdutos.value = false }
}
async function abrirProduto(p: Produto) {
  produtoSel.value = p
  quantidade.value = 1
  minhaNota.value = 0
  avaliacoes.value = null
  showProdutoModal.value = true
  try {
    const res = await api.get(`/auth/produtos/${p.id}/avaliacoes`)
    if (res.ok) avaliacoes.value = await res.json()
  } catch { /* ignore */ }
}
async function comprar() {
  if (!produtoSel.value) return
  comprando.value = true
  try {
    const res = await api.post('/auth/compras', { produto_id: produtoSel.value.id, quantidade: quantidade.value, endereco_id: enderecoSel.value })
    if (res.status === 503) { message.error('Pagamento PIX não está configurado neste servidor'); return }
    if (!res.ok) { message.error('Não foi possível criar o pedido'); return }
    pixCompra.value = await res.json()
    showProdutoModal.value = false
    showPixModal.value = true
  } catch { message.error('Erro de conexão') } finally { comprando.value = false }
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
function addToCart() {
  if (!produtoSel.value) return
  // Modal's "+ Adicionar" adds *to* the current cart line (matches the
  // original semantic), so we add the modal quantity on top of whatever is
  // already in the cart for this product, capped to stock by setQuantity.
  const current = cartStore.quantityOf(produtoSel.value.id)
  cartStore.setQuantity(produtoSel.value, current + quantidade.value)
  showProdutoModal.value = false
  message.success('Adicionado ao carrinho')
}
// The single "finalizar everything" function was replaced by the per-seller
// `finalizarVendedor` (see above) when the cart was grouped by seller.
async function copiar(text: string | null) {
  if (!text) return
  try { await navigator.clipboard.writeText(text); message.success('Código copiado') } catch { /* ignore */ }
}

// ── Avaliar / comentar ───────────────────────────────────────────────────────
async function recarregarAvaliacoes() {
  if (!produtoSel.value) return
  try {
    const res = await api.get(`/auth/produtos/${produtoSel.value.id}/avaliacoes`)
    if (res.ok) avaliacoes.value = await res.json()
  } catch { /* ignore */ }
}
async function avaliar(nota: number) {
  if (!produtoSel.value || !nota) return
  try {
    const res = await api.post(`/auth/produtos/${produtoSel.value.id}/avaliacoes`, { nota })
    if (res.ok) { avaliacoes.value = await res.json(); message.success('Avaliação registrada') }
    else message.error('Não foi possível avaliar')
  } catch { message.error('Erro de conexão') }
}
async function comentar(avaliacaoId: string) {
  const texto = (comentarioInputs.value[avaliacaoId] ?? '').trim()
  if (!texto) return
  const r = await api.post(`/auth/avaliacoes/${avaliacaoId}/comentarios`, { comentario: texto })
  if (r.ok) { comentarioInputs.value[avaliacaoId] = ''; await recarregarAvaliacoes() }
  else message.error('Falha ao comentar')
}

// ── Pedidos / vendas ─────────────────────────────────────────────────────────
async function irMinhasCompras() {
  comprarView.value = 'compras'
  loadingPedidos.value = true
  try { const r = await api.get('/auth/compras/minhas'); compras.value = r.ok ? await r.json() : [] }
  finally { loadingPedidos.value = false }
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
async function naoRecebi(c: Compra) {
  const item = c.itens?.[0]
  if (!item) return
  const r = await api.post(`/auth/compras/${c.id}/itens/${item.id}/nao-entregue`, { note: 'Não recebido' })
  if (r.ok) { message.success('Reportado ao vendedor'); irMinhasCompras() } else message.error('Falha ao reportar')
}
async function acaoVenda(c: Compra, acao: 'separar' | 'conferir' | 'entregar') {
  const r = await api.post(`/auth/compras/${c.id}/${acao}`, {})
  if (r.ok) { message.success('Pedido atualizado'); irMinhasVendas() } else message.error('Falha ao atualizar')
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
  novoForm.value = { titulo: '', descricao: '', preco: null, unidade: 'kg', quantidade: 1 }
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
async function criarProduto() {
  criando.value = true
  try {
    const res = await api.post('/auth/produtos', {
      titulo: novoForm.value.titulo.trim(),
      descricao: novoForm.value.descricao.trim() || null,
      preco: novoForm.value.preco,
      unidade: novoForm.value.unidade,
      quantidade_disponivel: novoForm.value.quantidade,
      imagem_ids: novoImagemIds.value,
    })
    if (res.ok) { message.success('Anúncio publicado!'); showNovoModal.value = false; irMeusAnuncios() }
    else message.error('Não foi possível publicar')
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

onMounted(async () => {
  try {
    const r = await api.get('/auth/pagamento/status')
    if (r.ok) pixConfigurado.value = (await r.json()).pix_efi_configurado ?? false
  } catch { /* ignore */ }
  loadProdutos()
  loadEnderecos()
  await handleDeepLink()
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
  const compraId = typeof route.query.compra === 'string' ? route.query.compra : null
  const produtoId = typeof route.query.produto === 'string' ? route.query.produto : null
  if (conversaCompraId) {
    const conv = await chatStore.openCompra(conversaCompraId)
    if (conv) showChat.value = true
    router.replace({ query: { ...route.query, conversa: undefined } })
  } else if (compraId) {
    modo.value = 'comprar'
    comprarView.value = 'compras'
    router.replace({ query: { ...route.query, compra: undefined } })
  } else if (produtoId) {
    modo.value = 'comprar'
    comprarView.value = 'produtos'
    try {
      const r = await api.get(`/auth/produtos/${produtoId}`)
      if (r.ok) {
        const p = await r.json() as Produto
        await abrirProduto(p)
      }
    } catch { /* ignore — silently leave on the produtos view */ }
    router.replace({ query: { ...route.query, produto: undefined } })
  }
}
watch(() => route.query, () => { handleDeepLink() })
</script>

<style scoped lang="sass">
$tablet: 640px

.mercado
  padding-bottom: 20px

.container
  width: 50%
  margin: 0 auto
  padding: 0 var(--n-padding-left, 16px)
  @media (max-width: $tablet)
    width: 100vw
  @media (min-width: $tablet)
    width: 45rem

.titulo
  color: #fff
  text-align: center
  font-weight: bold
  font-size: 1.3rem
  margin-top: 0.5rem
  margin-bottom: 0.5rem

.sub-toggle
  display: flex
  gap: 8px
  justify-content: center
  flex-wrap: wrap
  margin-bottom: 10px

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
  grid-template-columns: repeat(auto-fill, minmax(150px, 1fr))
  gap: 12px
  // On mobile, stack one product per line so the carousel and details get
  // the full viewport width instead of squeezing into a 2-column layout.
  @media (max-width: $tablet)
    grid-template-columns: 1fr

.produto-card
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

.pedido-acoes
  display: flex
  gap: 8px
  margin-top: 8px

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

.bottom-item
  flex: 1
  background: transparent
  border: none
  color: rgba(255, 255, 255, 0.6)
  font-size: 0.95rem
  font-weight: 600
  cursor: pointer
  display: flex
  align-items: center
  justify-content: center
  gap: 6px
  &.active
    color: #36ad6a
    border-top: 2px solid #36ad6a
</style>
