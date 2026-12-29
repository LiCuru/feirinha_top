<!--
  Minhas compras: a lista de pedidos de quem compra.
  Seção da tela do Mercado: a lógica vem do useMercadoCtx().
-->
<template>
  <div class="container">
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
          <div v-if="c.reembolso" class="reembolso-bloco" data-reembolso-bloco>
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
            <!-- "Não recebi": o servidor diz quando pode (entregue, ou pago e
                 atrasado; D179). Passa pelo modal de confirmação. -->
            <n-button v-if="c.nao_recebi?.pode" size="tiny" tertiary type="error" data-test="btn-nao-recebi" @click="naoRecebi(c)">Não recebi</n-button>
            <n-tag v-else-if="c.nao_recebi?.avisado" size="small" type="warning" round>A Feirinha Top foi avisada</n-tag>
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
          <!-- D180: quem comprou denuncia quem vendeu; em venda de grupo, o grupo. -->
          <div v-if="c.grupo_vendedor || c.vendedor" class="pedido-acao-centro">
            <DenunciarBotao
              :tipo="c.grupo_vendedor ? 'grupo' : 'usuario'"
              :alvo-id="(c.grupo_vendedor ?? c.vendedor)!.id"
              :nome="nomeVendedorCompra(c)"
              :compra-id="c.id"
              :rotulo="c.grupo_vendedor ? 'Denunciar o grupo' : 'Denunciar quem vendeu'"
            />
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { NTag } from 'naive-ui'
import { grupoContexto } from '../../stores/GrupoContexto'
import { acessoDe, podeGerenciar } from '../../stores/GrupoPermissoes'
import AcessoTag from '../../components/AcessoTag.vue'
import DenunciarBotao from '../../components/DenunciarBotao.vue'
import ArrependimentoAcao from '../../components/ArrependimentoAcao.vue'
import NotaFiscalBloco from '../../components/NotaFiscalBloco.vue'
import GrupoAcessoPainel from '../../components/GrupoAcessoPainel.vue'
import ComprovantesPix from '../../components/ComprovantesPix.vue'
import PixUsado from '../../components/PixUsado.vue'
import TituloSticky from '../../components/TituloSticky.vue'
import { useMercadoCtx } from './useMercado'
import { entregaTipo, formatBRL, formatData, formatDataHora, nomeUser, nomeVendedorCompra } from './useMercadoBase'
import { divisaoLinhas, ehCodigoDosCorreios, horasRecusa, linkMelhorRastreio, linkRastreioCorreios, motivoRecusaTexto, podePagarPix, sairDoGrupoParaComprar } from './useMercadoCarrinho'
import { devolucaoRecebidaDe } from './useMercadoVendas'
import { metodoIcone } from './useMercadoEntregas'

const {
  abrirConfirmarReembolso, abrirContestarReembolso, abrirDevolucao, abrirHistoricoCompra,
  aplicarCompraAtualizada, aplicarComprasPreset, ativandoPush, cancelar, compraPeloGrupoDesligada,
  compraStatusLabel, compraStatusTypeComprador, compras, comprasExpandidas, comprasFromDate,
  comprasPreset, comprasToDate, comprasVisiveis, conversarPedido, copiarRastreio, dispensarConvitePush,
  estiloItemSeparar, loadingPedidos, mostrarConvitePushCompras, naoRecebi, onAtivarPush,
  onComprasDateChange, reabrirPix, reembolsoConfirmando, semAcessoCompras, toggleCompra,
  verProdutoDoItem,
} = useMercadoCtx()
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

.filtro-datas
  display: flex
  align-items: center
  gap: 8px

.filtro-sep
  opacity: 0.5
  flex-shrink: 0
</style>
