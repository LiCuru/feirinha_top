<template>
  <div class="moderacao-page">
    <!--
      Title + help button teleported into TopMenu's #topmenu-actions-slot,
      same way Mercado.vue teleports its sub-tab strip. The slot is a flex:1
      zone in TopMenu's iconsRow, to the left of the cart/notifications
      icons — putting the Moderação title there reclaims the space the bell
      row was leaving empty on this page and brings the page chrome in line
      with Mercado's pattern.
    -->
    <Teleport to="#topmenu-actions-slot">
      <div class="moderacao-titulo-slot">
        <span class="moderacao-titulo-text">Moderação</span>
        <n-button text class="ajuda-btn" title="O que é Moderação?" @click="showAjudaModal = true">
          <n-icon :size="18">
            <svg viewBox="0 0 24 24">
              <path fill="currentColor" d="M11,18H13V16H11V18M12,2A10,10 0 0,0 2,12A10,10 0 0,0 12,22A10,10 0 0,0 22,12A10,10 0 0,0 12,2M12,20C7.59,20 4,16.41 4,12C4,7.59 7.59,4 12,4C16.41,4 20,7.59 20,12C20,16.41 16.41,20 12,20M12,6A4,4 0 0,0 8,10H10A2,2 0 0,1 12,8A2,2 0 0,1 14,10C14,12 11,11.75 11,15H13C13,12.75 16,12.5 16,10A4,4 0 0,0 12,6Z" />
            </svg>
          </n-icon>
        </n-button>
      </div>
    </Teleport>

    <div class="container nav-container">
      <!--
        As oito filas, com os números à vista. Até 2026-12-24 o computador
        tinha uma faixa sublinhada e só o celular tinha esta grade; a pedido
        dela a grade vale nos dois, e no computador os botões seguem o desenho
        da faixa de subabas do topo (AbasMenu.vue). No celular, três colunas.
      -->
      <div class="moderacao-subabas-grade" role="tablist" data-test="subabas-grade">
        <button
          v-for="s in subabasDaGrade"
          :key="s.nome"
          type="button"
          role="tab"
          class="subaba-botao"
          :class="{ ativa: aba === s.nome, pendente: s.pendentes > 0 }"
          :title="s.pendentes > 0 ? `${s.pendentes} esperando você` : undefined"
          :aria-selected="aba === s.nome"
          :data-test="'subaba-' + s.nome"
          @click="aba = s.nome"
        >{{ s.rotulo }}</button>
      </div>
    </div>

    <!-- ══════════════ VENDEDORES (aprovação manual — Tier 0) ══════════════ -->
    <template v-if="aba === 'vendedores'">
      <div class="container">
        <!-- D106: quem vende pede a correção do CPF e a moderação decide. -->
        <CpfCorrecoesModeracao :modo="modo" />
        <n-spin v-if="loadingVend" />
        <n-empty
          v-else-if="vendedoresFiltrados.length === 0"
          :description="modo === 'pendente' ? 'Nenhuma solicitação pendente' : 'Nenhum histórico ainda'"
        />
        <div v-else class="lista">
          <n-card
            v-for="a in vendedoresFiltrados"
            :key="a.id"
            :data-pedido="'vendedor:' + a.id"
            class="item-card"
            size="small"
            :bordered="true"
          >
            <div class="item-header">
              <div>
                <div class="item-titulo">
                  {{ a.usuario?.nome ?? a.usuario?.username_slug ?? 'Usuário' }}
                  <router-link class="item-handle" v-if="a.usuario?.username_slug" :to="{ name: 'user-profile', params: { slug: a.usuario.username_slug } }" :title="'Abrir o perfil público de @' + a.usuario.username_slug">@{{ a.usuario.username_slug }}</router-link>
                </div>
                <div class="item-sub">{{ formatDate(a.submitted_at) }}</div>
              </div>
              <n-tag :type="statusTagType(a.status)">{{ a.status === 'aguardando_documento' ? 'aguardando documento' : a.status }}</n-tag>
            </div>

            <!-- D140: a fila traz só nome e @. Os dados vêm do servidor quando o
                 cartão é aberto, e é essa abertura que fica registrada. -->
            <div v-if="!podeVer(a)" class="ver-dados" data-test="ver-dados">
              <span>A consulta fica registrada em Segurança.</span>
              <n-button type="success" ghost :loading="abrindoDados === 'vendedor:' + a.id" @click="abrirDados('vendedor', a.id)">Ver dados</n-button>
            </div>
            <template v-else>
            <div v-if="dadosAbertos['vendedor:' + a.id]" class="ver-dados">
              <n-button ghost type="success" data-test="ocultar-vendedor" @click="ocultarVendedor(a.id)">Ocultar dados</n-button>
            </div>
            <!-- Dados de quem pede (2026-12-13): com eles a moderação confere o
                 documento e decide; o botão abre a conversa no WhatsApp. -->
            <div v-if="a.cadastro" class="cadastro-pedido" data-test="vend-cadastro">
              <div class="cadastro-linha"><span class="cadastro-rotulo">Nome</span><span data-test="vend-cadastro-nome">{{ a.cadastro.nome || 'não informado' }}</span></div>
              <div class="cadastro-linha"><span class="cadastro-rotulo">CPF</span><span data-test="vend-cadastro-cpf">{{ a.cadastro.cpf ? formatarCpf(a.cadastro.cpf) : 'não informado' }}</span></div>
              <div class="cadastro-linha"><span class="cadastro-rotulo">WhatsApp</span><span data-test="vend-cadastro-whatsapp">{{ a.cadastro.whatsapp ? formatarTelefone(a.cadastro.whatsapp) : 'não informado' }}</span></div>
              <div class="cadastro-linha"><span class="cadastro-rotulo">Cidade</span><span data-test="vend-cadastro-cidade">{{ cidadeDoCadastro(a.cadastro) }}</span></div>
              <n-button
                type="info" ghost size="small"
                v-if="a.cadastro.whatsapp"
                tag="a"
                :href="linkWhatsapp(a.cadastro.whatsapp)"
                target="_blank"
                rel="noopener noreferrer"
                class="cadastro-conversar"
                data-test="vend-conversar-whatsapp">Conversar no WhatsApp</n-button>
            </div>

            <p v-if="a.observacao" class="item-observacao">
              <strong>Observação:</strong> {{ a.observacao }}
            </p>

            <!-- D95: o que a moderação pediu e está esperando a pessoa enviar. -->
            <div v-if="a.status === 'aguardando_documento'" class="rejection" data-test="vend-doc-pedido">
              <strong>Aguardando a pessoa enviar:</strong> {{ a.documento_pedido }}
              <template v-if="a.documento_pedido_em"> (pedido em {{ formatDate(a.documento_pedido_em) }})</template>
              <div v-if="a.documento_pedido_mensagem">Mensagem enviada: {{ a.documento_pedido_mensagem }}</div>
            </div>

            <!-- Documento enviado, do mesmo jeito que o comprovante aparece
                 no card da venda (2026-12-13): a foto aberta, no meio, com a
                 data do envio. O arquivo vem pelo caminho privado da moderação. -->
            <div v-if="a.documentos.length > 0" class="documentos" data-test="vend-documentos">
              <ComprovantesPix
                :comprovantes="documentosComoComprovantes(a.documentos)"
                :pago="false"
                rotulo="Documento"
                rotulo-item="Documento"
                titulo="Documentos enviados"
                sem-dropdown
                sem-estado
                centralizado
                com-hora
              />
            </div>

            <!-- D102: conversa / vídeo / visita com a pessoa, antes de aprovar. -->
            <ContatosVendedor v-if="a.usuario?.id" alvo-tipo="usuario" :alvo-id="a.usuario.id" :contatos="a.contatos ?? []" @mudou="loadVendedores(true)" />

            <template v-if="modo === 'pendente' && emAnaliseVendedor(a)">
              <!-- D95: pedidos de documento e respostas desta solicitação. -->
              <div v-if="a.historico?.length" class="historico" data-test="vend-historico-analise">
                <div class="historico-label">Histórico</div>
                <div v-for="h in a.historico" :key="h.id" class="historico-item">
                  <n-tag size="tiny" :type="statusTagType(h.acao)">{{ acaoRotulo(h.acao) }}</n-tag>
                  <span class="historico-meta">{{ formatDate(h.em) }} · {{ h.por?.nome ?? h.por?.username_slug ?? '—' }}</span>
                  <span v-if="h.motivo" class="historico-motivo">— {{ h.motivo }}</span>
                </div>
              </div>
              <!-- D132: sem conversa registrada não aprova (o servidor também recusa). -->
              <p v-if="!temConversa(a)" class="aviso-sem-conversa" data-test="vend-sem-conversa">
                Registre uma conversa, um vídeo ou uma visita acima para liberar o "Aprovar".
              </p>
              <div class="acoes-decisao">
                <n-button type="error" ghost size="small" :loading="busy === a.id" data-test="vend-rejeitar" @click="abrirRejeicaoVendedor(a)">
                  Rejeitar
                </n-button>
                <n-button type="info" ghost size="small" :loading="busy === a.id" :disabled="!temConversa(a)" data-test="vend-aprovar" @click="confirmarAprovacaoVendedor(a)">
                  Aprovar
                </n-button>
              </div>
              <div class="acoes-pedir-doc">
                <PedirDocumentoVendedor :autorizacao-id="a.id" :ja-pedido="a.status === 'aguardando_documento'" :disabled="busy === a.id" @pedido="loadVendedores(true)" />
              </div>
            </template>
            <template v-else>
              <div v-if="a.reviewer" class="item-revisor">
                Revisada por
                <strong>{{ a.reviewer.nome ?? a.reviewer.username_slug ?? '—' }}</strong>
                em {{ a.reviewed_at ? formatDate(a.reviewed_at) : '—' }}
              </div>
              <div v-if="a.rejection_reason" class="rejection">
                <strong>Motivo:</strong> {{ a.rejection_reason }}
              </div>
              <!-- Trilha de decisões (aprovada / revogada / reativada …): a
                   linha só guarda a última; aqui se vê o caminho inteiro. -->
              <div v-if="(a.historico?.length ?? 0) > 1" class="historico" data-test="vend-historico">
                <div class="historico-label">Histórico</div>
                <div v-for="h in a.historico" :key="h.id" class="historico-item">
                  <n-tag size="tiny" :type="statusTagType(h.acao === 'reativada' ? 'aprovada' : h.acao)">{{ acaoRotulo(h.acao) }}</n-tag>
                  <span class="historico-meta">{{ formatDate(h.em) }} · {{ h.por?.nome ?? h.por?.username_slug ?? '—' }}</span>
                  <span v-if="h.motivo" class="historico-motivo">— {{ h.motivo }}</span>
                </div>
              </div>
              <div class="acoes">
                <n-button type="error" ghost size="small" v-if="a.status === 'aprovada'" :loading="busy === a.id" @click="abrirRevogacaoVendedor(a)">
                  Revogar autorização
                </n-button>
                <n-button type="info" ghost size="small" v-if="a.status === 'revogada'" :loading="busy === a.id" data-test="vend-reativar" @click="abrirReativacaoVendedor(a)">
                  Reverter revogação
                </n-button>
              </div>
            </template>
            </template>
          </n-card>
        </div>
      </div>
    </template>

    <!-- D138 (2026-12-14): quem modera só consulta documento alheio depois de
         se identificar (a própria identidade aprovada). O servidor é quem
         trava; aqui a tela explica e recolhe o documento. -->
    <div v-if="moderadorIdentificado === false && ['vendedores', 'identidades', 'grupos'].includes(aba)" class="container" data-test="moderador-nao-identificado">
      <n-alert type="warning" :show-icon="false" style="margin-bottom: 10px;">
        <strong>Você ainda não se identificou.</strong>
        Para abrir os documentos de outras pessoas, envie primeiro o seu documento de identidade.
        Depois de aprovado, cada consulta que você fizer fica registrada no seu nome.
        <div style="margin-top: 12px;">
          <EnviarIdentidade @mudou="onMinhaIdentidade" />
        </div>
      </n-alert>
    </div>

    <!-- ══════════════ IDENTIDADES (documento p/ agir pela lente de grupo) ══ -->
    <template v-if="aba === 'identidades'">
      <div class="container">
        <!-- Busca pelo nome ou pelo @ (2026-12-13): vale para os pendentes e
             para o histórico, e olha todas as identidades, não só as mais
             recentes. Campo digitado com botão (regra da casa). -->
        <div class="ident-busca" data-test="ident-busca">
          <n-input
            v-model:value="identBusca"
            placeholder="Nome ou @"
            clearable
            :input-props="{ autocomplete: 'off', autocapitalize: 'none' }"
            data-test="ident-busca-campo"
            @keyup.enter="loadIdentidades()"
            @clear="() => { identBusca = ''; loadIdentidades() }"
          />
          <n-button type="info" ghost size="small" :loading="loadingIdent" data-test="ident-busca-botao" @click="loadIdentidades()">Buscar</n-button>
        </div>
        <n-spin v-if="loadingIdent" />
        <n-empty
          v-else-if="identidadesFiltradas.length === 0"
          :description="identBuscaAplicada ? `Ninguém encontrado com “${identBuscaAplicada}”` : modo === 'pendente' ? 'Nenhum documento aguardando revisão' : 'Nenhum histórico ainda'"
        />
        <div v-else class="lista">
          <n-card v-for="i in identidadesFiltradas" :key="i.id" :data-pedido="'identidade:' + i.id" class="item-card" size="small" :bordered="true">
            <div class="item-header">
              <div>
                <div class="item-titulo">
                  {{ i.usuario?.nome ?? i.usuario?.username_slug ?? 'Usuário' }}
                  <router-link class="item-handle" v-if="i.usuario?.username_slug" :to="{ name: 'user-profile', params: { slug: i.usuario.username_slug } }" :title="'Abrir o perfil público de @' + i.usuario.username_slug">@{{ i.usuario.username_slug }}</router-link>
                </div>
                <!-- Quem ainda não escolheu um @ não tem perfil público para abrir. -->
                <div v-if="!i.usuario?.username_slug" class="item-sub" data-test="ident-sem-arroba">ainda sem @ (sem perfil público para abrir)</div>
                <div class="item-sub">Enviado em {{ formatDate(i.enviado_em) }}</div>
                <!-- D125: o CPF que a pessoa cadastrou, para conferir com o do documento. -->
                <div v-if="podeVer(i)" class="item-sub" data-test="ident-cpf">{{ i.cpf ? `CPF cadastrado: ${formatarCpf(i.cpf)}` : 'Sem CPF cadastrado na conta' }}</div>
              </div>
              <n-tag :type="i.status === 'pendente' ? 'warning' : i.status === 'aprovada' ? 'success' : 'error'">{{ i.status }}</n-tag>
            </div>
            <!-- D140: a fila traz só nome e @. Os dados vêm do servidor quando o
                 cartão é aberto, e é essa abertura que fica registrada. -->
            <div v-if="!podeVer(i)" class="ver-dados" data-test="ver-dados">
              <n-button type="info" ghost size="small" :loading="abrindoDados === 'identidade:' + i.id" @click="abrirDados('identidade', i.id)">Ver dados</n-button>
            </div>
            <template v-else>
            <div v-if="i.rejection_reason" class="item-sub">Motivo: {{ i.rejection_reason }}</div>
            <!-- D57: conta apagada com o mesmo CPF/CNPJ. Nunca ligada sozinha: a
                 moderação confere o documento e só então "Vincular histórico". -->
            <n-alert v-if="i.conta_anterior_vinculada_em" type="success" :show-icon="false" class="conta-anterior" data-test="ident-conta-anterior-vinculada">
              Histórico da conta anterior vinculado em {{ formatDate(i.conta_anterior_vinculada_em) }}.
            </n-alert>
            <n-alert v-else-if="i.conta_anterior_candidata" type="info" :show-icon="false" class="conta-anterior" data-test="ident-conta-anterior">
              O {{ i.conta_anterior_candidata.documento.toUpperCase() }} desta conta bate com uma conta
              apagada{{ i.conta_anterior_candidata.apagada_em ? ` em ${formatDate(i.conta_anterior_candidata.apagada_em)}` : '' }}. Confira o documento:
              o histórico (cadastro fiscal e pedidos) só é recuperado se você vincular depois de aprovar.
            </n-alert>
            <!-- 2026-12-18: a foto aberta, no meio, como no cartão de grupo.
                 PDF e foto que não carregou ficam na miniatura. -->
            <div class="documentos" data-test="ident-doc">
              <ComprovantesPix
                v-if="srcDoc(i.arquivo_url)"
                :comprovantes="[{ imagem_url: srcDoc(i.arquivo_url), enviado_em: i.enviado_em ?? null }]"
                :pago="false"
                rotulo="Documento de identidade"
                rotulo-item="Documento"
                titulo="Documento de identidade"
                sem-dropdown
                sem-estado
                centralizado
                com-hora
                publico
              />
              <div v-else class="documentos-grid">
                <div class="documento-thumb" title="documento de identidade" @click="abrirImagem(i.arquivo_url && privadasPdf[i.arquivo_url] ? i.arquivo_url : null, `Identidade — ${nomeDe(i.usuario)}`)">
                  <span>📄</span>
                  <div class="documento-legenda">Documento de identidade</div>
                </div>
              </div>
            </div>
            <!-- Mesma disposição do cartão de grupo: Rejeitar à esquerda,
                 Aprovar à direita; os outros botões centralizados embaixo. -->
            <div v-if="i.status === 'pendente'" class="acoes-decisao">
              <n-button type="error" ghost size="small" :loading="busy === i.id" data-test="ident-rejeitar" @click="abrirRejeicaoIdentidade(i)">Rejeitar</n-button>
              <n-button type="info" ghost size="small" :loading="busy === i.id" data-test="ident-aprovar" @click="confirmarAprovacaoIdentidade(i)">Aprovar</n-button>
            </div>
            <div v-else-if="i.status === 'aprovada' && i.conta_anterior_candidata && !i.conta_anterior_vinculada_em" class="acoes-pedir-doc">
              <n-button type="info" ghost size="small" :loading="busy === i.id" data-test="ident-vincular" @click="confirmarVinculoContaAnterior(i)">
                Vincular histórico da conta anterior
              </n-button>
            </div>
            <!-- Trilha de exclusão/recuperação (D57): quem pediu, quem vinculou, o que ficou retido. -->
            <div v-if="(i.conta_anterior_candidata || i.conta_anterior_vinculada_em) && i.usuario?.id" class="acoes-pedir-doc">
              <n-button type="info" ghost size="small" :loading="busy === 'hist-' + i.usuario.id" data-test="ident-historico-exclusao" @click="abrirHistoricoExclusao(i.usuario.id, nomeDe(i.usuario))">
                Histórico de exclusão e recuperação
              </n-button>
            </div>
            <div v-if="i.usuario?.id" class="acoes-pedir-doc">
              <n-button type="info" ghost size="small" data-test="linha-do-tempo-identidade" @click="abrirLinhaDoTempo('usuario', i.usuario.id, nomeDe(i.usuario))">Linha do tempo da conta</n-button>
            </div>
            </template>
          </n-card>
        </div>
      </div>
    </template>

    <!-- ══════════════ GRUPOS (autorização de venda do grupo) ══════════════
         O DONO do grupo solicita; aprovar aqui libera anúncios grupo-branded
         (quem anuncia continua precisando da própria aprovação pessoal). -->
    <template v-if="aba === 'grupos'">
      <div class="container">
        <n-spin v-if="loadingGrupos" />
        <n-empty
          v-else-if="gruposFiltrados.length === 0"
          :description="modo === 'pendente' ? 'Nenhuma solicitação pendente' : 'Nenhum histórico ainda'"
        />
        <div v-else class="lista">
          <n-card
            v-for="a in gruposFiltrados"
            :key="a.id"
            :data-pedido="'grupo:' + a.id"
            class="item-card"
            size="small"
            :bordered="true"
          >
            <div class="item-header">
              <div>
                <div class="item-titulo">
                  {{ a.grupo?.nome ?? 'Grupo' }}
                  <router-link class="item-handle" v-if="a.grupo?.username_slug" :to="{ name: 'grupo-publico', params: { slug: a.grupo.username_slug } }" :title="'Abrir a página pública de @' + a.grupo.username_slug">@{{ a.grupo.username_slug }}</router-link>
                </div>
                <div class="item-sub">
                  Solicitado por {{ a.solicitante?.nome ?? a.solicitante?.username_slug ?? '—' }}
                  · {{ formatDate(a.submitted_at) }}
                </div>
              </div>
              <n-space :size="4" align="center">
                <n-tag :type="statusTagType(a.status)">{{ a.status }}</n-tag>
              </n-space>
            </div>

            <!-- D140: a fila traz só nome e @. Os dados vêm do servidor quando o
                 cartão é aberto, e é essa abertura que fica registrada. -->
            <div v-if="!podeVer(a)" class="ver-dados" data-test="ver-dados">
              <n-button type="info" ghost size="small" :loading="abrindoDados === 'grupo:' + a.id" @click="abrirDados('grupo', a.id)">Ver dados</n-button>
            </div>
            <template v-else>
            <p v-if="a.observacao" class="item-observacao">
              <strong>Observação:</strong> {{ a.observacao }}
            </p>

            <!-- 2026-10-26: o que a moderação confere antes de decidir — e
                 consulta depois, no histórico: os dados fiscais do grupo e
                 QUEM pediu (CPF mascarado, documento de identidade, se já é
                 vendedor aprovado). O servidor não aprova sem identidade
                 aprovada; aqui o botão já avisa. -->
            <div class="grupo-dados" data-test="grupo-fiscal">
              <div class="documentos-label">Dados fiscais do grupo</div>
              <template v-if="a.grupo_fiscal?.respondido">
                <div>{{ perfilFiscalLabel(a.grupo_fiscal.perfil_fiscal) }}</div>
                <div v-if="a.grupo_fiscal.cnpj">CNPJ {{ a.grupo_fiscal.cnpj }}{{ a.grupo_fiscal.mei ? ' (MEI)' : '' }}<span v-if="a.grupo_fiscal.razao_social"> — {{ a.grupo_fiscal.razao_social }}</span></div>
                <div v-if="a.grupo_fiscal.inscricao_estadual">Inscrição Estadual {{ a.grupo_fiscal.inscricao_estadual_uf }} {{ a.grupo_fiscal.inscricao_estadual }}</div>
              </template>
              <div v-else class="item-sub">Cadastro fiscal do grupo não respondido</div>
              <!-- 2026-10-26: consulta pública do CNPJ (BrasilAPI, base da
                   Receita) — o que a Receita tem ao lado do que o grupo digitou,
                   e as conferências com quem pediu. Informação, não trava. -->
              <template v-if="a.grupo_fiscal?.cnpj">
                <div>
                  <n-button type="info" ghost size="small" :loading="a.consultaCnpj?.carregando" data-test="grupo-cnpj-consultar" @click="consultarCnpj(a)">
                    {{ a.consultaCnpj?.dados ? 'Consultar de novo' : 'Consultar CNPJ na Receita' }}
                  </n-button>
                </div>
                <div v-if="a.consultaCnpj?.erro" class="rejection" data-test="grupo-cnpj-erro">{{ a.consultaCnpj.erro }}</div>
                <div v-if="a.consultaCnpj?.dados" class="cnpj-consulta" data-test="grupo-cnpj-consulta">
                  <div class="cnpj-linha">
                    <strong>{{ a.consultaCnpj.dados.consulta.razao_social ?? '—' }}</strong>
                    <span v-if="a.consultaCnpj.dados.consulta.nome_fantasia"> ({{ a.consultaCnpj.dados.consulta.nome_fantasia }})</span>
                    <n-tag size="tiny" :type="a.consultaCnpj.dados.conferencias.situacao_ativa ? 'success' : 'error'">{{ a.consultaCnpj.dados.consulta.situacao ?? 'situação ?' }}</n-tag>
                  </div>
                  <div class="item-sub">
                    {{ a.consultaCnpj.dados.consulta.natureza_juridica ?? '—' }}{{ a.consultaCnpj.dados.consulta.mei ? ' · MEI' : '' }}
                    · {{ a.consultaCnpj.dados.consulta.municipio ?? '—' }}/{{ a.consultaCnpj.dados.consulta.uf ?? '—' }}
                    <span v-if="a.consultaCnpj.dados.consulta.atividade_principal"> · {{ a.consultaCnpj.dados.consulta.atividade_principal }}</span>
                  </div>
                  <div v-if="a.consultaCnpj.dados.consulta.qsa.length" class="item-sub">
                    Quadro de sócios:
                    <span v-for="(socio, i) in a.consultaCnpj.dados.consulta.qsa" :key="i">{{ i ? '; ' : '' }}{{ socio.nome }}<template v-if="socio.qualificacao"> ({{ socio.qualificacao }})</template><template v-if="socio.cpf_mascarado"> CPF {{ socio.cpf_mascarado }}</template></span>
                  </div>
                  <div class="grupo-solicitante-tags">
                    <n-tag v-for="c in conferenciasLista(a.consultaCnpj.dados.conferencias)" :key="c.rotulo" size="small" :type="c.ok === null ? 'default' : c.ok ? 'success' : 'error'" :data-test="'grupo-cnpj-' + c.chave">
                      {{ c.ok === null ? '?' : c.ok ? '✓' : '✗' }} {{ c.rotulo }}
                    </n-tag>
                  </div>
                  <div class="item-sub">Consultado em {{ formatDate(a.consultaCnpj.dados.consulta.consultado_em) }} · {{ a.consultaCnpj.dados.consulta.fonte }}</div>
                </div>
              </template>
            </div>
            <!-- D144: o WhatsApp do grupo, para conversar antes de aprovar. -->
            <div class="grupo-dados" data-test="grupo-whatsapp">
              <div class="documentos-label">WhatsApp do grupo</div>
              <div>{{ a.grupo_whatsapp ? formatarTelefone(a.grupo_whatsapp) : 'não informado' }}</div>
              <n-button type="info" ghost size="small" v-if="a.grupo_whatsapp" tag="a" :href="linkWhatsapp(a.grupo_whatsapp)" target="_blank" rel="noopener noreferrer" class="cadastro-conversar" data-test="grupo-conversar-whatsapp">Conversar no WhatsApp</n-button>
            </div>
            <div class="grupo-dados" data-test="grupo-solicitante">
              <div class="documentos-label">Quem solicitou</div>
              <div>
                {{ nomeDe(a.solicitante) }}
                <router-link class="item-handle" v-if="a.solicitante?.username_slug" :to="{ name: 'user-profile', params: { slug: a.solicitante.username_slug } }">@{{ a.solicitante.username_slug }}</router-link>
                · CPF {{ a.solicitante_dados?.cpf_mascarado ?? 'não informado' }}
              </div>
              <div class="grupo-solicitante-tags">
                <n-tag size="small" :type="identidadeTagType(a.solicitante_dados?.identidade.status)" data-test="grupo-identidade">
                  identidade {{ identidadeLabel(a.solicitante_dados?.identidade.status) }}
                </n-tag>
                <n-tag size="small" :type="a.solicitante_dados?.vendedor_aprovado ? 'success' : 'default'">
                  {{ a.solicitante_dados?.vendedor_aprovado ? 'vendedor aprovado' : 'ainda não é vendedor aprovado' }}
                </n-tag>
              </div>
              <!-- 2026-12-16: a foto aberta, no meio, como o comprovante no card da
                   venda. Usa o arquivo que a tela já baixou (baixar de novo
                   deixaria duas linhas no registro de consultas). PDF e foto
                   que não carregou ficam na miniatura. -->
              <div v-if="a.solicitante_dados?.identidade.arquivo_url" class="documentos" data-test="grupo-identidade-doc">
                <ComprovantesPix
                  v-if="srcDoc(a.solicitante_dados.identidade.arquivo_url)"
                  :comprovantes="[{ imagem_url: srcDoc(a.solicitante_dados.identidade.arquivo_url), enviado_em: a.solicitante_dados.identidade.enviado_em ?? null }]"
                  :pago="false"
                  rotulo="Documento de identidade"
                  rotulo-item="Documento"
                  titulo="Documento de identidade"
                  sem-dropdown
                  sem-estado
                  centralizado
                  com-hora
                  publico
                />
                <div v-else class="documentos-grid">
                  <div class="documento-thumb" title="documento de identidade de quem solicitou" @click="abrirImagem(privadasPdf[a.solicitante_dados.identidade.arquivo_url] ? a.solicitante_dados.identidade.arquivo_url : null, `Identidade — ${nomeDe(a.solicitante)}`)">
                    <span>📄</span>
                    <div class="documento-legenda">Documento de identidade</div>
                  </div>
                </div>
              </div>
            </div>

            <!-- D136 (2026-12-13): o documento que a moderação pediu ao grupo
                 e está esperando, e os que o grupo já enviou. -->
            <div v-if="a.status === 'aguardando_documento'" class="rejection" data-test="grupo-doc-pedido">
              <strong>Aguardando o grupo enviar:</strong> {{ a.documento_pedido }}
              <template v-if="a.documento_pedido_em"> (pedido em {{ formatDate(a.documento_pedido_em) }})</template>
              <div v-if="a.documento_pedido_mensagem">Mensagem enviada: {{ a.documento_pedido_mensagem }}</div>
            </div>
            <div v-if="a.documentos?.length" class="documentos" data-test="grupo-documentos">
              <ComprovantesPix
                :comprovantes="documentosComoComprovantes(a.documentos)"
                :pago="false"
                rotulo="Documento"
                rotulo-item="Documento"
                titulo="Documentos enviados pelo grupo"
                sem-dropdown
                sem-estado
                centralizado
                com-hora
              />
            </div>

<!-- D102: conversa / vídeo / visita com o grupo, antes de aprovar. -->
            <ContatosVendedor v-if="a.grupo?.id" alvo-tipo="grupo" :alvo-id="a.grupo.id" :contatos="a.contatos ?? []" @mudou="loadGrupos(true)" />

            <template v-if="modo === 'pendente' && emAnaliseGrupo(a)">
              <p v-if="!podeAprovarGrupo(a)" class="aviso-sem-conversa" data-test="grupo-aprovar-trava">
                Só se aprova grupo pedido por pessoa com CPF e identidade aprovada. Resolva na aba Identidades.
              </p>
              <div class="acoes-decisao">
                <n-button type="error" ghost size="small" :loading="busy === a.id" data-test="grupo-rejeitar" @click="abrirRejeicaoGrupo(a)">
                  Rejeitar
                </n-button>
                <n-button type="info" ghost size="small" :loading="busy === a.id" :disabled="!podeAprovarGrupo(a)" data-test="grupo-aprovar" @click="confirmarAprovacaoGrupo(a)">
                  Aprovar
                </n-button>
              </div>
              <!-- D136: falta um documento do grupo? Pede em vez de rejeitar. -->
              <div class="acoes-pedir-doc">
                <PedirDocumentoVendedor alvo="grupo" :autorizacao-id="a.id" :ja-pedido="a.status === 'aguardando_documento'" :disabled="busy === a.id" @pedido="loadGrupos(true)" />
              </div>
            </template>
            <template v-else>
              <div v-if="a.reviewer" class="item-revisor">
                Revisada por
                <strong>{{ a.reviewer.nome ?? a.reviewer.username_slug ?? '—' }}</strong>
                em {{ a.reviewed_at ? formatDate(a.reviewed_at) : '—' }}
              </div>
              <div v-if="a.rejection_reason" class="rejection">
                <strong>Motivo:</strong> {{ a.rejection_reason }}
              </div>
              <div v-if="(a.historico?.length ?? 0) > 1" class="historico" data-test="grupo-historico">
                <div class="historico-label">Histórico</div>
                <div v-for="h in a.historico" :key="h.id" class="historico-item">
                  <n-tag size="tiny" :type="statusTagType(h.acao === 'reativada' ? 'aprovada' : h.acao)">{{ h.acao }}</n-tag>
                  <span class="historico-meta">{{ formatDate(h.em) }} · {{ h.por?.nome ?? h.por?.username_slug ?? '—' }}</span>
                  <span v-if="h.motivo" class="historico-motivo">— {{ h.motivo }}</span>
                </div>
              </div>
              <div class="acoes">
                <n-button type="error" ghost size="small" v-if="a.status === 'aprovada'" :loading="busy === a.id" @click="abrirRevogacaoGrupo(a)">
                  Revogar autorização
                </n-button>
                <n-button type="info" ghost size="small" v-if="a.status === 'revogada'" :loading="busy === a.id" data-test="grupo-reativar" @click="abrirReativacaoGrupo(a)">
                  Reverter revogação
                </n-button>
              </div>
            </template>
            </template>
          </n-card>
        </div>
      </div>
    </template>

    <!-- ══════════════ DENÚNCIAS ══════════════ -->
    <!-- Teste fechado (D100): quem pode pedir autorização para vender
         enquanto MODO_TESTE_FECHADO estiver ligado no servidor. -->
    <template v-if="aba === 'convites'">
      <div class="container">
        <ConvitesTeste />
      </div>
    </template>

    <!-- Federação (D116): a lista de confiança — outras feirinhas cujos
         anúncios aparecem no Mercado daqui. -->
    <template v-else-if="aba === 'feirinhas'">
      <div class="container">
        <FeirinhasConfiadas />
      </div>
    </template>

    <template v-else-if="aba === 'denuncias'">
      <div class="container">
        <!-- D178: os dois blocos da mesma fila; o número da aba soma os dois. -->
        <h3 class="bloco-titulo" data-test="den-bloco-anuncios">Contra anúncios ({{ denunciasFiltradas.length }})</h3>
        <n-spin v-if="loadingDen" />
        <n-empty
          v-else-if="denunciasFiltradas.length === 0"
          :description="modo === 'pendente' ? 'Nenhuma denúncia pendente contra anúncios' : 'Nenhum histórico ainda'"
        />
        <div v-else class="lista">
          <n-card
            v-for="d in denunciasFiltradas"
            :key="d.id"
            class="item-card"
            size="small"
            :bordered="true"
          >
            <div class="item-header">
              <div>
                <div class="item-titulo">
                  Denúncia contra produto
                  <n-button text size="tiny" @click="abrirProduto(d.produto_id)">
                    ({{ d.produto_id.slice(0, 8) }}…)
                  </n-button>
                  <n-tag v-if="d.produto && !d.produto.ativo" size="tiny" type="warning">anúncio inativo</n-tag>
                </div>
                <div class="item-sub">
                  {{ formatDate(d.created_at) }} · por
                  {{ d.denunciante?.nome ?? d.denunciante?.username_slug ?? '—' }}
                </div>
              </div>
              <div class="header-tags">
                <n-tag :type="motivoTagType(d.motivo)">{{ motivoLabel(d.motivo) }}</n-tag>
                <n-tag v-if="modo === 'historico'" :type="denunciaStatusTagType(d.status)">{{ d.status }}</n-tag>
              </div>
            </div>

            <p v-if="d.detalhe" class="item-observacao">
              <strong>Detalhamento:</strong> {{ d.detalhe }}
            </p>

            <!-- Toda decisão passa pelo modal de motivo — o service executa a
                 ação (remover/avisar) e a nota vira a notificação ao vendedor. -->
            <div v-if="modo === 'pendente' && d.status === 'pendente'" class="acoes">
              <n-button type="error" ghost size="small" :loading="busy === d.id" @click="abrirDecisaoDenuncia(d, 'procedente', 'remover_produto', 'produto')">
                Procedente — Remover produto
              </n-button>
              <n-button type="info" ghost size="small" :loading="busy === d.id" @click="abrirDecisaoDenuncia(d, 'procedente', 'avisar_vendedor', 'produto')">
                Procedente — Avisar vendedor
              </n-button>
              <n-button type="info" ghost size="small" :loading="busy === d.id" @click="abrirDecisaoDenuncia(d, 'improcedente', 'nenhuma', 'produto')">
                Improcedente
              </n-button>
            </div>
            <template v-else-if="modo === 'historico' && d.status !== 'pendente'">
              <div v-if="d.reviewer" class="item-revisor">
                Revisada por
                <strong>{{ d.reviewer.nome ?? d.reviewer.username_slug ?? '—' }}</strong>
                em {{ d.reviewed_at ? formatDate(d.reviewed_at) : '—' }}
                <span v-if="d.action_taken">· ação: <strong>{{ actionLabel(d.action_taken) }}</strong></span>
              </div>
              <div v-if="d.review_nota" class="rejection"><strong>Motivo:</strong> {{ d.review_nota }}</div>
            </template>
            <div v-if="d.produto_id" class="acoes acoes-linha">
              <n-button type="info" ghost size="small" data-test="linha-do-tempo-produto" @click="abrirLinhaDoTempo('produto', d.produto_id, d.produto?.titulo ?? 'anúncio')">Linha do tempo do anúncio</n-button>
              <n-button type="info" ghost size="small" v-if="d.produto?.vendedor?.id" data-test="linha-do-tempo-vendedora" @click="abrirLinhaDoTempo('usuario', d.produto.vendedor.id, nomeDe(d.produto.vendedor))">Linha do tempo da vendedora</n-button>
            </div>
          </n-card>
        </div>

        <h3 class="bloco-titulo" data-test="den-bloco-pessoas">Contra pessoas e grupos ({{ denunciasUsuariosFiltradas.length }})</h3>
        <p v-if="auth.isAdmin" class="item-sub" data-test="den-golpe">
          Foi golpe?
          <router-link class="item-handle" :to="{ name: 'seguranca', query: { aba: 'acessos' } }">Bloqueie a conta para sempre, na Segurança</router-link>
        </p>
        <n-spin v-if="loadingDenUsu" />
        <n-empty
          v-else-if="denunciasUsuariosFiltradas.length === 0"
          :description="modo === 'pendente' ? 'Nenhuma denúncia pendente contra pessoas ou grupos' : 'Nenhum histórico ainda'"
        />
        <div v-else class="lista">
          <n-card v-for="d in denunciasUsuariosFiltradas" :key="d.id" class="item-card" size="small" :bordered="true" data-test="den-usuario">
            <div class="item-header">
              <div>
                <div class="item-titulo">
                  Denúncia contra
                  <template v-if="d.grupo_id">o grupo </template>
                  <strong>{{ d.grupo_id ? nomeDoGrupoDenunciado(d) : (d.usuario?.nome ?? d.usuario?.username_slug ?? (d.usuario_id ?? '').slice(0, 8)) }}</strong>
                  <router-link v-if="d.grupo?.username_slug" class="item-handle" :to="{ name: 'grupo-publico', params: { slug: d.grupo.username_slug } }">@{{ d.grupo.username_slug }}</router-link>
                  <n-tag v-if="d.usuario_bloqueado" size="tiny" type="error">conta bloqueada</n-tag>
                </div>
                <div class="item-sub">
                  {{ formatDate(d.created_at) }} · por
                  {{ d.denunciante?.nome ?? d.denunciante?.username_slug ?? '—' }}
                </div>
              </div>
              <div class="header-tags">
                <n-tag :type="motivoTagType(d.motivo)">{{ motivoLabel(d.motivo) }}</n-tag>
                <n-tag v-if="modo === 'historico'" :type="denunciaStatusTagType(d.status)">{{ d.status }}</n-tag>
              </div>
            </div>
            <p v-if="d.detalhe" class="item-observacao"><strong>Detalhamento:</strong> {{ d.detalhe }}</p>
            <!-- D56: o pedido de onde a denúncia saiu, com os comprovantes.
                 O arquivo abre pelo proxy autenticado; cada abertura pela
                 moderação fica registrada no log de ações. -->
            <div v-if="d.compra" class="den-compra" data-test="den-compra">
              <div class="item-sub">
                Pedido {{ d.compra.id.slice(0, 8) }} · {{ STATUS_PEDIDO[d.compra.status] ?? d.compra.status }}
                <template v-if="d.compra.total != null"> · R$ {{ d.compra.total.toFixed(2).replace('.', ',') }}</template>
                · {{ formatDate(d.compra.criado_em) }}
              </div>
              <ComprovantesPix
                v-if="d.compra.comprovantes.length"
                :comprovantes="comprovantesDaDenuncia(d.compra)"
                :pago="d.compra.pix_status === 'paid'"
                rotulo="Comprovantes do pedido"
              />
              <div v-else class="item-sub">Sem comprovante anexado neste pedido.</div>
              <n-button type="info" ghost size="small" data-test="den-ver-compra" @click="compraVista = d.compra.id">Ver a compra</n-button>
            </div>

            <div v-if="modo === 'pendente' && d.status === 'pendente'" class="acoes">
              <n-button v-if="d.usuario_vende || d.grupo_vende" type="error" ghost size="small" :loading="busy === d.id" data-test="den-revogar" @click="abrirDecisaoDenuncia(d, 'procedente', 'revogar_venda', 'usuario')">
                Procedente — Revogar a venda
              </n-button>
              <n-button v-if="d.usuario_bloqueado" type="info" ghost size="small" :loading="busy === d.id" data-test="den-bloqueada" @click="abrirDecisaoDenuncia(d, 'procedente', 'conta_bloqueada', 'usuario')">
                Procedente — Conta já bloqueada
              </n-button>
              <n-button type="info" ghost size="small" :loading="busy === d.id" @click="abrirDecisaoDenuncia(d, 'procedente', 'avisar_usuario', 'usuario')">
                Procedente — Avisar
              </n-button>
              <n-button type="info" ghost size="small" :loading="busy === d.id" @click="abrirDecisaoDenuncia(d, 'improcedente', 'nenhuma', 'usuario')">
                Improcedente
              </n-button>
            </div>
            <template v-else-if="modo === 'historico' && d.status !== 'pendente'">
              <div v-if="d.reviewer" class="item-revisor">
                Revisada por
                <strong>{{ d.reviewer.nome ?? d.reviewer.username_slug ?? '—' }}</strong>
                em {{ d.reviewed_at ? formatDate(d.reviewed_at) : '—' }}
                <span v-if="d.action_taken">· ação: <strong>{{ actionLabel(d.action_taken) }}</strong></span>
              </div>
              <div v-if="d.review_nota" class="rejection"><strong>Motivo:</strong> {{ d.review_nota }}</div>
            </template>
            <div v-if="d.usuario_id" class="acoes acoes-linha">
              <n-button type="info" ghost size="small" data-test="linha-do-tempo-usuario" @click="abrirLinhaDoTempo('usuario', d.usuario_id, d.usuario ? nomeDe(d.usuario) : 'conta')">Linha do tempo da conta</n-button>
            </div>
          </n-card>
        </div>
      </div>
    </template>

    <!-- ══════════════ NOTAS FISCAIS (D178, 2026-12-27) ══════════════
         Pessoas e grupos com entrega há 7 dias ou mais sem a nota que a lei
         exige. É o que a plataforma consegue provar (o aviso foi dado e ficou
         registrado em cada pedido); não diz nada sobre imposto. Os 7 dias são
         a tolerância daqui antes de agir: não escrever que é prazo da lei. -->
    <template v-else-if="aba === 'notas'">
      <div class="container">
        <n-spin v-if="loadingNotas" />
        <n-empty v-else-if="vendasSemNota.length === 0" description="Nenhuma entrega esperando nota fiscal" />
        <div v-else class="lista" data-test="vendas-sem-nota">
          <p class="item-sub">Entregas de 7 dias ou mais em que a nota fiscal era exigida e ainda não foi cadastrada. A linha sai daqui quando a nota é cadastrada no pedido.</p>
          <n-card v-for="v in vendasSemNota" :key="v.tipo + (v.usuario?.id ?? v.grupo?.id)" class="item-card" size="small" :bordered="true" data-test="vendas-sem-nota-linha">
            <div class="item-header">
              <div>
                <div class="item-titulo">
                  {{ nomeDaVendaSemNota(v) }}
                  <router-link v-if="v.tipo === 'usuario' && v.usuario?.username_slug" class="item-handle" :to="{ name: 'user-profile', params: { slug: v.usuario.username_slug } }">@{{ v.usuario.username_slug }}</router-link>
                  <router-link v-else-if="v.tipo === 'grupo' && v.grupo?.username_slug" class="item-handle" :to="{ name: 'grupo-publico', params: { slug: v.grupo.username_slug } }">@{{ v.grupo.username_slug }}</router-link>
                </div>
                <div class="item-sub">{{ v.quantidade }} {{ v.quantidade === 1 ? 'entrega sem nota' : 'entregas sem nota' }}<template v-if="v.mais_antiga_em"> · a mais antiga em {{ formatDate(v.mais_antiga_em) }}</template></div>
              </div>
              <div class="header-tags">
                <n-tag size="small">{{ v.tipo === 'grupo' ? 'grupo' : 'pessoa' }}</n-tag>
                <n-tag v-if="!v.autorizacao_id" size="small" type="error" data-test="notas-sem-autorizacao">sem autorização de venda</n-tag>
              </div>
            </div>
            <div class="acoes acoes-linha">
              <n-button v-if="v.autorizacao_id" type="error" ghost size="small" :loading="busy === v.autorizacao_id" data-test="notas-revogar" @click="abrirRevogacaoPorNota(v)">Revogar autorização</n-button>
              <n-button v-if="v.tipo === 'usuario' && v.usuario?.id" type="info" ghost size="small" data-test="vendas-sem-nota-linha-do-tempo" @click="abrirLinhaDoTempo('usuario', v.usuario.id, nomeDe(v.usuario))">Linha do tempo</n-button>
            </div>
          </n-card>
        </div>
      </div>
    </template>

    <!-- ══════════════ VENDAS EM ABERTO (D179, 2026-12-27) ══════════════ -->
    <template v-else-if="aba === 'abertas'">
      <div class="container">
        <n-spin v-if="loadingAbertas && !vendasEmAberto" />
        <VendasEmAberto v-else-if="vendasEmAberto" :painel="vendasEmAberto" @ver-compra="compraVista = $event" @agir="confirmarAcaoDoTeto" />
      </div>
    </template>
    <CompraDaModeracaoModal v-model:compra-id="compraVista" />

    <!--
      Bottom menu — same shape and CSS class names as Mercado.vue's bottom
      action bar (vertical icon-on-top / label-below stack, primary-color
      active state, 2px top line via ::before). Acts as a mode switcher
      between the *pending* queue ("Aprovar") and the *history* view
      ("Ver histórico"). Stays the same regardless of which tab (Vendedores
      crioulas / Denúncias) is active — the `modo` toggle applies to both.
    -->
    <Teleport to="#app-bottom-slot">
    <div v-if="aba !== 'convites' && aba !== 'notas' && aba !== 'abertas'" class="bottom-action-bar">
      <button
        class="bottom-action-btn"
        :class="{ active: modo === 'pendente' }"
        @click="setModo('pendente')"
      >
        <n-icon :size="20">
          <svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M21,7L9,19L3.5,13.5L4.91,12.09L9,16.17L19.59,5.59L21,7Z" />
          </svg>
        </n-icon>
        <span>Aprovar</span>
      </button>
      <button
        class="bottom-action-btn"
        :class="{ active: modo === 'historico' }"
        @click="setModo('historico')"
      >
        <n-icon :size="20">
          <svg viewBox="0 0 24 24">
            <path fill="currentColor" d="M13.5,8H12V13L16.28,15.54L17,14.33L13.5,12.25V8M13,3A9,9 0 0,0 4,12H1L4.96,16.03L9,12H6A7,7 0 0,1 13,5A7,7 0 0,1 20,12A7,7 0 0,1 13,19C11.07,19 9.32,18.21 8.06,16.94L6.64,18.36C8.27,20 10.5,21 13,21A9,9 0 0,0 22,12A9,9 0 0,0 13,3" />
          </svg>
        </n-icon>
        <span>Ver histórico</span>
      </button>
    </div>
    </Teleport>

    <ConfirmacaoModeracao
      v-model:show="showReasonModal"
      v-model:motivo="reasonText"
      rotulo-motivo="Motivo da decisão (obrigatório)"
      :limite="2000"
      :titulo="reasonTitle"
      :acao="reasonAcao"
      :tipo="reasonCoresTrocadas ? 'info' : reasonPositivo ? 'success' : 'error'"
      :cancelar-vermelho="reasonCoresTrocadas"
      :ocupado="busy === reasonTarget?.id"
      :bloqueado="!reasonText.trim()"
      teste="reason"
      @confirmar="confirmReason"
    >
      <template #resumo><p data-test="reason-resumo">{{ reasonResumo }}</p></template>
    </ConfirmacaoModeracao>

    <ConfirmacaoModeracao
      v-model:show="showConfirmModal"
      :titulo="confirmAcao?.titulo ?? 'Confirmar'"
      :acao="confirmAcao?.rotulo ?? 'Confirmar'"
      tipo="success"
      teste="aprovacao"
      :ocupado="busy === confirmAcao?.id"
      @confirmar="executarConfirmacao"
    >
      <template #resumo>
        <p><strong>{{ confirmAcao?.pergunta }}</strong></p>
        <p>{{ confirmAcao?.efeito }}</p>
      </template>
    </ConfirmacaoModeracao>

    <!-- Image preview modal -->
    <n-modal :mask-closable="false" v-model:show="showHistExclusao" preset="card" :title="`Exclusão e recuperação — ${histExclusaoNome}`" style="width: 92vw; max-width: 640px;">
      <n-empty v-if="histExclusao.length === 0" description="Nenhum evento registrado para esta conta." />
      <div v-else class="historico" data-test="historico-exclusao">
        <div v-for="h in histExclusao" :key="h.id" class="historico-item">
          <span><strong>{{ h.rotulo }}</strong></span>
          <span class="historico-meta">
            {{ formatDate(h.em) }} · {{ h.ator ? (h.ator.nome ?? h.ator.username_slug ?? h.ator.id.slice(0, 8)) : 'sistema' }}<span v-if="h.ip"> · {{ h.ip }}</span>
          </span>
          <span v-if="h.conta_relacionada" class="historico-meta">
            {{ h.evento === 'historico_recuperado_por' ? 'conta nova' : 'conta apagada' }}:
            {{ h.conta_relacionada.nome ?? h.conta_relacionada.username_slug ?? h.conta_relacionada.id.slice(0, 8) }}
          </span>
          <span v-if="h.detalhe" class="historico-motivo">— {{ h.detalhe }}</span>
        </div>
      </div>
    </n-modal>

    <!-- D81: linha do tempo de moderação por anúncio / conta. -->
    <n-modal :mask-closable="false" v-model:show="showLinhaDoTempo" preset="card" :title="`Linha do tempo — ${linhaDoTempoNome}`" style="width: 92vw; max-width: 640px;">
      <LinhaDoTempoModeracao v-if="linhaDoTempoAlvo" :tipo="linhaDoTempoAlvo.tipo" :id="linhaDoTempoAlvo.id" />
    </n-modal>
    <n-modal :mask-closable="false" v-model:show="showImgModal" preset="card" :title="imgCaption || 'Documento'" style="width: 92vw; max-width: 720px;">
      <img v-if="imgUrl" :src="imgUrl" style="max-width: 100%; max-height: 70vh; display: block; margin: 0 auto;" />
    </n-modal>

    <!-- Ajuda modal (replaces the inline intro paragraph) -->
    <n-modal :mask-closable="false" v-model:show="showAjudaModal" preset="card" title="Sobre a Moderação" style="width: 92vw; max-width: 520px;">
      <p class="ajuda-paragrafo">
        Esta é a fila de revisão da plataforma. Aqui você encontra:
      </p>
      <ul class="ajuda-lista">
        <li><strong>Usuários vendedores</strong>: autorizar, rejeitar ou revogar a venda de uma pessoa.</li>
        <li><strong>Identidades</strong>: conferir documentos.</li>
        <li><strong>Grupos vendedores</strong>: autorizar, rejeitar ou revogar a venda de um grupo.</li>
        <li><strong>Denúncias</strong>: contra anúncios e contra pessoas.</li>
        <li><strong>Notas fiscais</strong>: entregas de 7 dias ou mais sem a nota exigida.</li>
        <li><strong>Convites</strong> e <strong>Feirinhas</strong>: quem pode entrar no teste e as feirinhas de confiança.</li>
      </ul>
      <p class="ajuda-paragrafo">
        Use o menu inferior para alternar entre os itens pendentes
        (<strong>Aprovar</strong>) e o histórico das decisões já tomadas
        (<strong>Ver histórico</strong>).
      </p>
    </n-modal>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { on as onRealtime } from '../utils/realtime'
import { useBackButtonClose } from '../utils/backButtonClose'
import { useAbaNoEndereco } from '../utils/abaNoEndereco'
import { useAdminNoCelular } from '../utils/adminNoCelular'
import { useMessage } from 'naive-ui'
import { useRouter, useRoute } from 'vue-router'
import { api } from '../utils/api'
import { abrirComGuardado, buscarEGuardar, LEITURAS_DE_ABERTURA, type Buscar } from '../utils/leituraGuardada'
import { PERFIL_FISCAL_LABEL, formatarCpf } from '../utils/documentosFiscais'
import { formatarTelefone, linkWhatsapp } from '../utils/contatoFormat'
import ComprovantesPix from '../components/ComprovantesPix.vue'
import CompraDaModeracaoModal from '../components/CompraDaModeracaoModal.vue'
import VendasEmAberto, { type AcaoDoTeto, type PainelVendasEmAberto } from '../components/VendasEmAberto.vue'
import EnviarIdentidade, { type StatusIdentidade } from '../components/EnviarIdentidade.vue'
import LinhaDoTempoModeracao from '../components/LinhaDoTempoModeracao.vue'
import PedirDocumentoVendedor from '../components/PedirDocumentoVendedor.vue'
import ConvitesTeste from '../components/ConvitesTeste.vue'
import FeirinhasConfiadas from '../components/FeirinhasConfiadas.vue'
import ContatosVendedor, { type ContatoVendedor } from '../components/ContatosVendedor.vue'
import CpfCorrecoesModeracao from '../components/CpfCorrecoesModeracao.vue'
import ConfirmacaoModeracao from '../components/ConfirmacaoModeracao.vue'
import { useAuthStore } from '../stores/AuthStore'

interface UserRef { id: string; username_slug: string | null; nome: string | null; avatar_url: string | null }
interface DocumentoRef { id: string; descricao: string | null; imagem_url: string | null; uploaded_at: string }
/** Uma decisão da moderação sobre uma autorização (append-only) — mesmo shape nas duas filas. */
interface HistoricoItem { id: string; acao: 'aprovada' | 'rejeitada' | 'revogada' | 'reativada' | 'documento_pedido' | 'documento_enviado'; motivo: string | null; por: UserRef | null; em: string }
// Vendedor (Tier 0).
/** Nome, CPF, WhatsApp e cidade de quem pede para vender (só a moderação recebe). */
interface CadastroPedido { nome: string | null; cpf: string | null; whatsapp: string | null; cidade: string | null; uf: string | null }
/** D132: há conversa, vídeo ou visita registrada com quem pede? */
function temConversa(a: { contatos?: ContatoVendedor[] }): boolean {
  return (a.contatos?.length ?? 0) > 0
}
/** Documentos do pedido no formato que o ComprovantesPix lê (mais novo primeiro). */
function documentosComoComprovantes(docs: DocumentoRef[]) {
  return [...docs]
    .sort((x, y) => String(y.uploaded_at ?? '').localeCompare(String(x.uploaded_at ?? '')))
    .map((d) => ({ imagem_url: d.imagem_url, enviado_em: d.uploaded_at ?? null, nota: d.descricao ?? null }))
}
function cidadeDoCadastro(c: CadastroPedido): string {
  if (c.cidade && c.uf) return `${c.cidade} / ${c.uf}`
  return c.cidade || c.uf || 'não informada'
}
interface VendedorAutorizacao {
  id: string
  cadastro?: CadastroPedido | null
  /** D102: conversas/visitas registradas pela moderação. */
  contatos?: ContatoVendedor[]
  usuario: UserRef | null
  // D95: aguardando_documento = a moderação pediu um documento e espera a pessoa.
  status: 'pendente' | 'aguardando_documento' | 'aprovada' | 'rejeitada' | 'revogada'
  documento_pedido?: string | null
  documento_pedido_mensagem?: string | null
  documento_pedido_em?: string | null
  observacao: string | null
  submitted_at: string
  reviewed_at: string | null
  reviewer: UserRef | null
  rejection_reason: string | null
  documentos: DocumentoRef[]
  historico?: HistoricoItem[]
}
interface GrupoFiscal {
  perfil_fiscal: string
  respondido: boolean
  cnpj: string | null
  razao_social: string | null
  mei: boolean | null
  inscricao_estadual: string | null
  inscricao_estadual_uf: string | null
}
interface SolicitanteDados {
  cpf_mascarado: string | null
  cpf_valido: boolean
  identidade: { id: string | null; status: 'nenhum' | 'pendente' | 'aprovada' | 'rejeitada'; enviado_em?: string | null; arquivo_url: string | null }
  vendedor_aprovado: boolean
}
interface GrupoAutorizacao {
  id: string
  contatos?: ContatoVendedor[]
  grupo: { id: string; nome: string | null; username_slug?: string | null } | null
  grupo_fiscal?: GrupoFiscal | null
  grupo_whatsapp?: string | null
  solicitante: UserRef | null
  solicitante_dados?: SolicitanteDados | null
  // D136: aguardando_documento = a moderação pediu um documento e espera o grupo.
  status: 'pendente' | 'aguardando_documento' | 'aprovada' | 'rejeitada' | 'revogada'
  documento_pedido?: string | null
  documento_pedido_mensagem?: string | null
  documento_pedido_em?: string | null
  /** Documentos que o grupo enviou a pedido da moderação (arquivo privado). */
  documentos?: DocumentoRef[]
  observacao: string | null
  submitted_at: string
  reviewed_at: string | null
  reviewer: UserRef | null
  rejection_reason: string | null
  historico?: HistoricoItem[]
}
interface Denuncia {
  id: string
  produto_id: string
  usuario_id: string | null
  /** D180: denúncia contra um grupo (e se ele tem venda para revogar). */
  grupo_id?: string | null
  grupo?: { id: string; nome: string | null; username_slug: string | null } | null
  grupo_vende?: boolean
  /** D81: título e vendedora, para abrir as linhas do tempo a partir da denúncia. */
  produto?: { id: string; ativo: boolean; titulo?: string | null; vendedor?: UserRef | null } | null
  usuario?: UserRef | null
  /** D178: tem venda autorizada (dá para revogar) / conta bloqueada para sempre. */
  usuario_vende?: boolean
  usuario_bloqueado?: boolean
  // D56: pedido de onde a denúncia saiu.
  compra?: DenunciaCompra | null
  denunciante: UserRef | null
  motivo: 'ofensivo' | 'sementes_ilegais' | 'assedio' | 'spam' | 'golpe' | 'outro'
  detalhe: string | null
  created_at: string
  status: 'pendente' | 'procedente' | 'improcedente'
  reviewer: UserRef | null
  reviewed_at: string | null
  action_taken: string | null
  review_nota?: string | null
}
/** D56: resumo do pedido ligado à denúncia (comprovantes pelo proxy autenticado). */
interface DenunciaCompra {
  id: string; status: string; total: number | null; criado_em: string; pix_status: string | null
  comprovantes: { id: string; enviado_em: string; rejeitado_em: string | null; motivo: string | null; nota: string | null; e2e_id: string | null; arquivo_url: string }[]
}
const message = useMessage()
const router = useRouter()
const auth = useAuthStore()

// Top-level tab — which moderation queue.
type Aba = 'vendedores' | 'identidades' | 'grupos' | 'denuncias' | 'notas' | 'abertas' | 'convites' | 'feirinhas'
const ABAS: Aba[] = ['vendedores', 'identidades', 'grupos', 'denuncias', 'notas', 'abertas', 'convites', 'feirinhas']
const route = useRoute()
// `?aba=` abre a fila certa a partir de uma notificação (ex.: denúncia nova).
const abaInicial = ABAS.find((a) => a === String(route.query.aba ?? '')) ?? 'vendedores'
const aba = ref<Aba>(abaInicial)
// A subaba aberta fica escrita no endereço (`?aba=`) e cada troca empilha uma
// entrada no histórico: o Voltar do celular reabre a subaba anterior
// (2026-12-19; ver utils/abaNoEndereco.ts). O mesmo vale para um aviso do sino
// tocado com a tela já aberta, e para voltar da página de um grupo aberta pelo
// @: a Moderação reabre na mesma fila. Trocar de subaba não busca nada no servidor.
useAbaNoEndereco(aba, { rota: 'moderacao', chave: 'aba', validas: ABAS, padrao: 'vendedores',
  // `usuarios` era a aba das denúncias contra pessoas até D178 (avisos antigos).
  apelidos: { usuarios: 'denuncias' } })
// Bottom-bar mode — Aprovar (pending queue) vs. Ver histórico (decided rows).
const modo = ref<'pendente' | 'historico'>('pendente')

const vendedores = ref<VendedorAutorizacao[]>([])
const gruposAut = ref<GrupoAutorizacao[]>([])
const denuncias = ref<Denuncia[]>([])
const denunciasUsuarios = ref<Denuncia[]>([])
const STATUS_PEDIDO: Record<string, string> = {
  pending: 'aguardando pagamento', pago: 'pago', separado: 'separado', conferido: 'conferido', entregue: 'entregue',
  cancelado: 'cancelado', reembolsado: 'reembolsado', devolucao_solicitada: 'devolução solicitada',
}
function comprovantesDaDenuncia(c: DenunciaCompra) {
  return c.comprovantes.map((cp) => ({ imagem_url: cp.arquivo_url, enviado_em: cp.enviado_em, rejeitado_em: cp.rejeitado_em, motivo: cp.motivo, nota: cp.nota, e2e_id: cp.e2e_id }))
}
const loadingDenUsu = ref(false)
const loadingVend = ref(false)
const loadingGrupos = ref(false)
const loadingDen = ref(false)
const busy = ref<string | null>(null)

// "Aprovar" mode shows pending; "Ver histórico" shows everything that's been
// reviewed (any non-pending status). Filtering is client-side after fetching
// the appropriate slice from the backend.
const denunciasFiltradas = computed(() =>
  modo.value === 'pendente'
    ? denuncias.value.filter((d) => d.status === 'pendente')
    : denuncias.value.filter((d) => d.status !== 'pendente'),
)
const denunciasUsuariosFiltradas = computed(() =>
  modo.value === 'pendente'
    ? denunciasUsuarios.value.filter((d) => d.status === 'pendente')
    : denunciasUsuarios.value.filter((d) => d.status !== 'pendente'),
)
// D95: "pendente" na tela = ainda sem decisão — na fila, ou esperando um
// documento que a moderação pediu. Na fila primeiro (são as que pedem ação).
const emAnaliseVendedor = (a: VendedorAutorizacao) => a.status === 'pendente' || a.status === 'aguardando_documento'
// ── D140: dados de cada pessoa só depois de abrir o cartão ──────────────────
// A fila chega com nome e @ (`resumo: true`). "Ver dados" busca o resto no
// servidor, que registra a consulta no nome de quem abriu. O que já foi
// aberto fica guardado enquanto a tela está aberta e é atualizado depois de
// cada ação (o servidor conta a mesma consulta uma vez a cada 5 minutos).
type TipoDeDados = 'vendedor' | 'identidade' | 'grupo'
const ROTA_DE_DADOS: Record<TipoDeDados, (id: string) => string> = {
  vendedor: (id) => `/auth/vendedor/autorizacao/${id}/dados`,
  identidade: (id) => `/auth/moderacao/identidades/${id}/dados`,
  grupo: (id) => `/auth/grupo-vendedor/autorizacao/${id}/dados`,
}
const dadosAbertos = ref<Record<string, any>>({})
const abrindoDados = ref<string | null>(null)
/** Servidor antigo (ou teste) manda a linha completa, sem `resumo`: já pode ver. */
function podeVer(item: { id: string; resumo?: boolean; _aberto?: boolean }): boolean {
  return !item.resumo || item._aberto === true
}
function comDados<T extends { id: string }>(tipo: TipoDeDados, itens: T[]): T[] {
  return itens.map((i) => {
    const d = dadosAbertos.value[`${tipo}:${i.id}`]
    return d ? { ...i, ...d, _aberto: true } : i
  })
}
function ocultarVendedor(id: string) {
  delete dadosAbertos.value[`vendedor:${id}`]
}
async function buscarDados(tipo: TipoDeDados, id: string, atualizando = false): Promise<boolean> {
  const r = await api.get(ROTA_DE_DADOS[tipo](id))
  if (!r.ok) {
    const b = await r.json().catch(() => ({}))
    message.error(b?.error ?? 'Não foi possível abrir os dados')
    return false
  }
  const d = await r.json()
  if (atualizando && !dadosAbertos.value[`${tipo}:${id}`]) return false
  dadosAbertos.value = { ...dadosAbertos.value, [`${tipo}:${id}`]: d }
  const arquivos: Array<string | null> = tipo === 'vendedor' ? (d.documentos ?? []).map((x: any) => x.imagem_url)
    : tipo === 'identidade' ? [d.arquivo_url ?? null]
    : [d.solicitante_dados?.identidade?.arquivo_url ?? null]
  void resolverPrivadas(arquivos)
  return true
}
async function abrirDados(tipo: TipoDeDados, id: string) {
  abrindoDados.value = `${tipo}:${id}`
  try { await buscarDados(tipo, id) } catch { message.error('Erro de conexão') }
  finally { abrindoDados.value = null }
}
/** Depois de recarregar uma fila: atualiza os cartões que já estavam abertos e esquece os que saíram dela. */
async function atualizarAbertos(tipo: TipoDeDados, idsNaFila: string[]) {
  const naFila = new Set(idsNaFila)
  for (const chave of Object.keys(dadosAbertos.value)) {
    const [t, id] = chave.split(':') as [TipoDeDados, string]
    if (t !== tipo) continue
    if (!naFila.has(id)) { const { [chave]: _, ...resto } = dadosAbertos.value; dadosAbertos.value = resto; continue }
    try { await buscarDados(tipo, id, true) } catch { /* fica o que já estava na tela */ }
  }
}

const vendedoresFiltrados = computed(() => comDados('vendedor', vendedoresDaFila.value))
const vendedoresDaFila = computed(() =>
  modo.value === 'pendente'
    ? vendedores.value.filter(emAnaliseVendedor).sort((a, b) => (a.status === 'pendente' ? 0 : 1) - (b.status === 'pendente' ? 0 : 1))
    : vendedores.value.filter((a) => !emAnaliseVendedor(a)),
)
/** Rótulo de cada passo do histórico de uma solicitação. */
function acaoRotulo(acao: string): string {
  return acao === 'documento_pedido' ? 'documento pedido' : acao === 'documento_enviado' ? 'documento enviado' : acao
}
const emAnaliseGrupo = (a: GrupoAutorizacao) => a.status === 'pendente' || a.status === 'aguardando_documento'
const gruposFiltrados = computed(() => comDados('grupo', gruposDaFila.value)
  .map(a => ({ ...a, consultaCnpj: cnpjConsultas.value[a.id] })))
const gruposDaFila = computed(() =>
  modo.value === 'pendente'
    // D136: aguardando documento continua em análise (fica depois dos pendentes).
    ? gruposAut.value.filter(emAnaliseGrupo).sort((a, b) => (a.status === 'pendente' ? 0 : 1) - (b.status === 'pendente' ? 0 : 1))
    : gruposAut.value.filter((a) => !emAnaliseGrupo(a)),
)

// Tab labels — pending counts in Aprovar mode; total history counts when
// the history view is active (so the moderator can see at a glance how
// much each queue has accumulated).
// Soma os dois blocos: contra anúncios e contra pessoas (D178).
const denunciasTabLabel = computed(() => `Denúncias (${denunciasFiltradas.value.length + denunciasUsuariosFiltradas.value.length})`)
// Quem já perdeu a autorização continua na lista, mas não espera mais decisão.
const notasPendentes = computed(() => vendasSemNota.value.filter((v) => v.autorizacao_id).length)
// D179: pedidos acima do teto e "não recebi" à espera.
const abertasPendentes = computed(() => (vendasEmAberto.value?.pedidos_grandes.length ?? 0) + (vendasEmAberto.value?.queixas.length ?? 0))
const vendedoresTabLabel = computed(() => {
  // O número da aba é o que espera AÇÃO da moderação: quem aguarda documento não conta.
  const n = modo.value === 'pendente'
    ? vendedores.value.filter((a) => a.status === 'pendente').length
    : vendedores.value.filter((a) => !emAnaliseVendedor(a)).length
  return `Usuários vendedores (${n})`
})
const gruposTabLabel = computed(() => {
  const n = modo.value === 'pendente'
    ? gruposAut.value.filter(emAnaliseGrupo).length
    : gruposAut.value.filter((a) => !emAnaliseGrupo(a)).length
  return `Grupos vendedores (${n})`
})

interface Identidade {
  id: string
  usuario: UserRef | null
  status: 'pendente' | 'aprovada' | 'rejeitada'
  enviado_em: string
  reviewed_at: string | null
  rejection_reason: string | null
  /** CPF cadastrado na conta (só dígitos), para conferir com o documento. */
  cpf?: string | null
  arquivo_url: string
  conta_anterior_candidata?: { usuario_id: string; apagada_em: string | null; documento: 'cpf' | 'cnpj' } | null
  conta_anterior_vinculada_em?: string | null
}
const identidades = ref<Identidade[]>([])
// A lista acima troca de conteúdo no "Ver histórico" e na busca; este número
// guarda quantas identidades esperam conferência, da última carga sem busca.
const identidadesPendentes = ref(0)
const loadingIdent = ref(false)
const identidadesFiltradas = computed(() => comDados('identidade', identidades.value))
/**
 * Quantos itens esperam AÇÃO da moderação em cada fila, seja qual for o modo
 * (Aprovar ou Ver histórico): é o que pinta o botão da grade de âmbar.
 * Convites e Feirinhas não são filas, então nunca acendem.
 */
const pendentesPorAba = computed<Record<Aba, number>>(() => ({
  vendedores: vendedores.value.filter((a) => a.status === 'pendente').length,
  identidades: identidadesPendentes.value,
  grupos: gruposAut.value.filter(emAnaliseGrupo).length,
  denuncias: [...denuncias.value, ...denunciasUsuarios.value].filter((d) => d.status === 'pendente').length,
  notas: notasPendentes.value,
  abertas: abertasPendentes.value,
  convites: 0,
  feirinhas: 0,
}))
/** As oito filas, na ordem da faixa, para a grade do celular. */
const subabasDaGrade = computed<Array<{ nome: Aba; rotulo: string; pendentes: number }>>(() => ([
  ['vendedores', vendedoresTabLabel.value],
  ['identidades', identidadesTabLabel.value],
  ['grupos', gruposTabLabel.value],
  ['denuncias', denunciasTabLabel.value],
  ['notas', `Notas fiscais (${notasPendentes.value})`],
  ['abertas', `Vendas em aberto (${abertasPendentes.value})`],
  ['convites', 'Convites'],
  ['feirinhas', 'Feirinhas'],
] as Array<[Aba, string]>).map(([nome, rotulo]) => ({ nome, rotulo, pendentes: pendentesPorAba.value[nome] })))
const identidadesTabLabel = computed(() => `Identidades (${modo.value === 'pendente' ? identidades.value.filter((i) => i.status === 'pendente').length : identidades.value.filter((i) => i.status !== 'pendente').length})`)

/** Busca da aba Identidades: o que está digitado e o que valeu na última carga. */
const identBusca = ref('')
const identBuscaAplicada = ref('')
async function loadIdentidades(silencioso = false, buscar: Buscar = buscarEGuardar) {
  if (!silencioso) loadingIdent.value = true
  // Recarga silenciosa (D143): repete a busca que está valendo, não o que está meio digitado.
  const termo = (silencioso ? identBuscaAplicada.value : identBusca.value).trim()
  const q = termo ? `&q=${encodeURIComponent(termo)}` : ''
  try {
    if (modo.value === 'pendente') {
      const r = await buscar(`/auth/moderacao/identidades?status=pendente${q}`)
      identidades.value = r.ok ? await r.json() : []
      if (r.ok && !termo) identidadesPendentes.value = identidades.value.length
    } else {
      const [a, j] = await Promise.all([
        buscar(`/auth/moderacao/identidades?status=aprovada${q}`),
        buscar(`/auth/moderacao/identidades?status=rejeitada${q}`),
      ])
      identidades.value = [...(a.ok ? await a.json() : []), ...(j.ok ? await j.json() : [])]
    }
    identBuscaAplicada.value = termo
    void resolverPrivadas(identidades.value.map((i) => i.arquivo_url ?? null))
    void atualizarAbertos('identidade', identidades.value.map((i) => i.id))
  } catch { message.error('Erro de conexão') }
  finally { loadingIdent.value = false }
}

// O cartão do grupo (aba Grupos) mostra a situação do documento de quem pediu
// e só libera "Aprovar" com a identidade aprovada. Decidida a identidade, a
// fila de grupos é relida em silêncio, senão o botão fica travado até recarregar a página.
async function recarregarDepoisDaIdentidade() {
  await Promise.all([loadIdentidades(), loadGrupos(true)])
}
async function aprovarIdentidade(id: string) {
  busy.value = id
  try {
    const r = await api.post(`/auth/moderacao/identidades/${id}/aprovar`)
    if (r.ok) { message.success('Identidade aprovada — a pessoa foi avisada'); await recarregarDepoisDaIdentidade() }
    else { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Falha ao aprovar') }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}
function abrirRejeicaoIdentidade(i: Identidade) {
  reasonTarget.value = i as any
  reasonAlvo.value = nomeDe(i.usuario)
  reasonMode.value = 'rejeitar'
  reasonQueue.value = 'identidade'
  reasonText.value = ''
  showReasonModal.value = true
}

// ── Arquivos PRIVADOS (bucket privado → proxy autenticado) ──────────────────
// <img src> puro não manda Authorization; cada caminho /auth vira blob uma
// vez (cache por URL). PDF não vira thumb — fica o 📄 e o clique abre o blob.
const privadas = ref<Record<string, string>>({})
function srcDoc(url: string | null): string | null {
  if (!url) return null
  if (!url.startsWith('/auth')) return url
  const v = privadas.value[url]
  return v && v !== 'pdf' ? v : null
}
async function resolverPrivadas(urls: Array<string | null>) {
  for (const url of urls) {
    if (!url || !url.startsWith('/auth') || privadas.value[url]) continue
    try {
      const r = await api.get(url)
      if (!r.ok) continue
      const blob = await r.blob()
      privadas.value[url] = blob.type === 'application/pdf' ? 'pdf' : URL.createObjectURL(blob)
      if (blob.type === 'application/pdf') privadasPdf.value[url] = URL.createObjectURL(blob)
    } catch { /* thumb fica no 📄 */ }
  }
}
const privadasPdf = ref<Record<string, string>>({})

// `silencioso`: recarrega sem trocar a lista pelo spinner (depois de registrar
// uma conversa/visita, o cartão não pode sumir e voltar).
async function loadVendedores(silencioso = false, buscar: Buscar = buscarEGuardar) {
  if (!silencioso) loadingVend.value = true
  try {
    const r = await buscar('/auth/vendedor/autorizacao')
    if (r.ok) {
      vendedores.value = await r.json()
      void resolverPrivadas(vendedores.value.flatMap((a: any) => (a.documentos ?? []).map((d: any) => d.imagem_url)))
      void atualizarAbertos('vendedor', vendedores.value.map((a: any) => a.id))
    }
    else message.error('Falha ao carregar solicitações de vendedores')
  } catch { message.error('Erro de conexão') }
  finally { loadingVend.value = false }
}

async function loadGrupos(silencioso = false, buscar: Buscar = buscarEGuardar) {
  if (!silencioso) loadingGrupos.value = true
  try {
    const r = await buscar('/auth/grupo-vendedor/autorizacao')
    if (r.ok) {
      gruposAut.value = await r.json()
      void resolverPrivadas(gruposAut.value.map((a) => a.solicitante_dados?.identidade.arquivo_url ?? null))
      void atualizarAbertos('grupo', gruposAut.value.map((a) => a.id))
    } else message.error('Falha ao carregar solicitações de grupos')
  } catch { message.error('Erro de conexão') }
  finally { loadingGrupos.value = false }
}

async function aprovarGrupo(id: string) {
  busy.value = id
  try {
    const r = await api.post(`/auth/grupo-vendedor/autorizacao/${id}/aprovar`)
    if (r.ok) { message.success('Venda pelo grupo aprovada'); await loadGrupos() }
    else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha ao aprovar')
    }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}

async function aprovarVendedor(id: string) {
  busy.value = id
  try {
    const r = await api.post(`/auth/vendedor/autorizacao/${id}/aprovar`)
    if (r.ok) { message.success('Vendedor aprovado'); await loadVendedores() }
    else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha ao aprovar')
    }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}


async function loadDenuncias(silencioso = false, buscar: Buscar = buscarEGuardar) {
  if (!silencioso) loadingDen.value = true
  try {
    const r = await buscar('/auth/denuncias')
    if (r.ok) denuncias.value = await r.json()
    else message.error('Falha ao carregar denúncias')
  } catch { message.error('Erro de conexão') }
  finally { loadingDen.value = false }
}

interface VendaSemNota {
  tipo: 'usuario' | 'grupo'
  usuario: UserRef | null
  grupo: { id: string; nome: string | null; username_slug?: string | null } | null
  quantidade: number
  mais_antiga_em: string | null
  /** Autorização de venda em vigor; null = já foi revogada. */
  autorizacao_id: string | null
}
const vendasSemNota = ref<VendaSemNota[]>([])
const loadingNotas = ref(false)
async function loadVendasSemNota(silencioso = false, buscar: Buscar = buscarEGuardar) {
  if (!silencioso) loadingNotas.value = true
  try {
    const r = await buscar('/auth/moderacao/vendas-sem-nota')
    if (r.ok) vendasSemNota.value = await r.json()
    else message.error('Falha ao carregar as notas fiscais')
  } catch { message.error('Erro de conexão') }
  finally { loadingNotas.value = false }
}
const vendasEmAberto = ref<PainelVendasEmAberto | null>(null)
const loadingAbertas = ref(false)
/** Compra aberta em "Ver a compra" (null = fechado). */
const compraVista = ref<string | null>(null)
async function loadVendasEmAberto(silencioso = false, buscar: Buscar = buscarEGuardar) {
  if (!silencioso) loadingAbertas.value = true
  try {
    const r = await buscar('/auth/moderacao/vendas-em-aberto')
    const corpo = r.ok ? await r.json() : null
    if (corpo?.vendedores) vendasEmAberto.value = corpo
    else if (!r.ok) message.error('Falha ao carregar as vendas em aberto')
  } catch { message.error('Erro de conexão') }
  finally { loadingAbertas.value = false }
}
function confirmarAcaoDoTeto(a: AcaoDoTeto) {
  pedirConfirmacao({
    id: a.id, titulo: a.titulo, pergunta: a.pergunta, efeito: a.efeito, rotulo: a.rotulo,
    executar: async () => {
      busy.value = a.id
      try {
        const r = await api.post(a.url, a.corpo)
        if (r.ok) message.success(a.sucesso)
        else message.error((await r.json().catch(() => null))?.error ?? 'Não foi possível concluir')
        await loadVendasEmAberto(true)
      } catch { message.error('Erro de conexão') }
      finally { busy.value = null }
    },
  })
}
function nomeDaVendaSemNota(v: VendaSemNota): string {
  return v.tipo === 'grupo' ? (v.grupo?.nome ?? 'Grupo') : nomeDe(v.usuario)
}
/** O mesmo modal de motivo das filas de autorização, aberto pela aba Notas fiscais. */
function abrirRevogacaoPorNota(v: VendaSemNota) {
  if (!v.autorizacao_id) return
  reasonTarget.value = { id: v.autorizacao_id }
  reasonAlvo.value = nomeDaVendaSemNota(v)
  reasonMode.value = 'revogar'
  reasonQueue.value = v.tipo === 'grupo' ? 'grupo' : 'vendedor'
  reasonText.value = ''
  showReasonModal.value = true
}

async function loadDenunciasUsuarios(silencioso = false, buscar: Buscar = buscarEGuardar) {
  if (!silencioso) loadingDenUsu.value = true
  try {
    const r = await buscar('/auth/denuncias-usuarios')
    if (r.ok) denunciasUsuarios.value = await r.json()
    else message.error('Falha ao carregar denúncias de usuários')
  } catch { message.error('Erro de conexão') }
  finally { loadingDenUsu.value = false }
}

// ── Confirmação das aprovações ──────────────────────────────────────────────
// Aprovar não pede motivo, então antes disparava no clique. Agora cada botão
// abre este modal, que nomeia quem/o que será aprovado e só executa no "Sim".
interface ConfirmAcao { id: string; titulo: string; pergunta: string; efeito: string; rotulo: string; executar: () => Promise<void> }
const showConfirmModal = ref(false)
const confirmAcao = ref<ConfirmAcao | null>(null)
function pedirConfirmacao(acao: ConfirmAcao) {
  confirmAcao.value = acao
  showConfirmModal.value = true
}
async function executarConfirmacao() {
  const acao = confirmAcao.value
  if (!acao || busy.value === acao.id) return
  await acao.executar()
  if (acao === confirmAcao.value) showConfirmModal.value = false
}
/** Nome exibível de um usuário (nome, senão @slug, senão travessão). */
function nomeDe(u: UserRef | null | undefined): string {
  if (!u) return '—'
  return u.nome ?? (u.username_slug ? `@${u.username_slug}` : u.id.slice(0, 8))
}
function confirmarAprovacaoVendedor(a: VendedorAutorizacao) {
  pedirConfirmacao({
    id: a.id,
    titulo: 'Aprovar vendedor',
    pergunta: `Aprovar ${nomeDe(a.usuario)} como vendedor?`,
    efeito: 'A pessoa poderá anunciar produtos e receberá um aviso da aprovação.',
    rotulo: 'Aprovar',
    executar: () => aprovarVendedor(a.id),
  })
}
interface EventoExclusao { id: string; evento: string; rotulo: string; em: string; ator: UserRef | null; conta_relacionada: UserRef | null; ip: string | null; detalhe: string | null }
// D81: linha do tempo de moderação (anúncio ou conta) num modal.
const showLinhaDoTempo = ref(false)
const linhaDoTempoAlvo = ref<{ tipo: 'produto' | 'usuario'; id: string } | null>(null)
const linhaDoTempoNome = ref('')
function abrirLinhaDoTempo(tipo: 'produto' | 'usuario', id: string, nome: string) {
  linhaDoTempoAlvo.value = { tipo, id }
  linhaDoTempoNome.value = nome
  showLinhaDoTempo.value = true
}
const showHistExclusao = ref(false)
const histExclusao = ref<EventoExclusao[]>([])
const histExclusaoNome = ref('')
async function abrirHistoricoExclusao(usuarioId: string, nome: string) {
  busy.value = 'hist-' + usuarioId
  try {
    const r = await api.get(`/auth/moderacao/usuarios/${usuarioId}/historico-exclusao`)
    if (!r.ok) { message.error('Não foi possível carregar o histórico'); return }
    histExclusao.value = await r.json()
    histExclusaoNome.value = nome
    showHistExclusao.value = true
  } finally { busy.value = null }
}
async function vincularContaAnterior(id: string) {
  busy.value = id
  try {
    const r = await api.post(`/auth/moderacao/identidades/${id}/vincular-conta-anterior`)
    if (r.ok) { message.success('Histórico vinculado — a pessoa foi avisada'); await loadIdentidades() }
    else { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Não foi possível vincular') }
  } finally { busy.value = null }
}
function confirmarVinculoContaAnterior(i: Identidade) {
  pedirConfirmacao({
    id: i.id,
    titulo: 'Vincular histórico da conta anterior',
    pergunta: `Ligar a conta de ${nomeDe(i.usuario)} à conta apagada com o mesmo ${i.conta_anterior_candidata?.documento.toUpperCase() ?? 'documento'}?`,
    efeito: 'O cadastro fiscal e os pedidos antigos passam a ser vistos por esta conta. Faça isso só se o documento aprovado é mesmo dessa pessoa.',
    rotulo: 'Vincular',
    executar: () => vincularContaAnterior(i.id),
  })
}
function confirmarAprovacaoIdentidade(i: Identidade) {
  pedirConfirmacao({
    id: i.id,
    titulo: 'Aprovar identidade',
    pergunta: `Aprovar o documento de identidade de ${nomeDe(i.usuario)}?`,
    efeito: 'A conta fica com identidade verificada e a pessoa é avisada.',
    rotulo: 'Aprovar',
    executar: () => aprovarIdentidade(i.id),
  })
}
// ── Consulta pública do CNPJ do grupo (2026-10-26) ─────────────────────────
interface ConsultaCnpjDados {
  consulta: {
    cnpj: string; razao_social: string | null; nome_fantasia: string | null; situacao: string | null
    natureza_juridica: string | null; mei: boolean | null; municipio: string | null; uf: string | null
    atividade_principal: string | null; qsa: Array<{ nome: string; qualificacao: string | null; cpf_mascarado: string | null }>
    consultado_em: string; fonte: string
  }
  digitado: { razao_social: string | null; mei: boolean | null }
  conferencias: { situacao_ativa: boolean | null; razao_social_confere: boolean | null; mei_confere: boolean | null; mei_cpf_bate: boolean | null; solicitante_no_qsa: boolean | null }
}
const cnpjConsultas = ref<Record<string, { carregando: boolean; erro: string | null; dados: ConsultaCnpjDados | null }>>({})
async function consultarCnpj(a: GrupoAutorizacao) {
  cnpjConsultas.value[a.id] = { carregando: true, erro: null, dados: cnpjConsultas.value[a.id]?.dados ?? null }
  try {
    const r = await api.get(`/auth/grupo-vendedor/autorizacao/${a.id}/cnpj`)
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { cnpjConsultas.value[a.id] = { carregando: false, erro: body?.error ?? 'Não foi possível consultar o CNPJ', dados: null }; return }
    cnpjConsultas.value[a.id] = { carregando: false, erro: null, dados: body }
  } catch { cnpjConsultas.value[a.id] = { carregando: false, erro: 'Erro de conexão', dados: null } }
}
/** As conferências como lista rotulada; null = não dá para conferir (ex.: MEI não tem quadro de sócios). */
function conferenciasLista(c: ConsultaCnpjDados['conferencias']) {
  return [
    { chave: 'ativa', rotulo: 'situação ativa', ok: c.situacao_ativa },
    { chave: 'razao', rotulo: 'razão social confere com a digitada', ok: c.razao_social_confere },
    { chave: 'mei', rotulo: 'MEI confere com o cadastro', ok: c.mei_confere },
    { chave: 'cpf', rotulo: 'CPF do MEI é de quem pediu', ok: c.mei_cpf_bate },
    { chave: 'qsa', rotulo: 'quem pediu está no quadro de sócios (nome ou CPF)', ok: c.solicitante_no_qsa },
  ].filter((x) => !(x.ok === null && (x.chave === 'cpf' || x.chave === 'qsa')))
}

/** O servidor recusa sem CPF + identidade aprovada; o botão avisa antes. */
function podeAprovarGrupo(a: GrupoAutorizacao): boolean {
  const d = a.solicitante_dados
  return !!d && d.cpf_valido && d.identidade.status === 'aprovada'
}
function identidadeLabel(s: SolicitanteDados['identidade']['status'] | undefined): string {
  if (s === 'aprovada') return 'aprovada'
  if (s === 'pendente') return 'em análise'
  if (s === 'rejeitada') return 'rejeitada'
  return 'não enviada'
}
function identidadeTagType(s: SolicitanteDados['identidade']['status'] | undefined): 'success' | 'warning' | 'error' | 'default' {
  if (s === 'aprovada') return 'success'
  if (s === 'pendente') return 'warning'
  if (s === 'rejeitada') return 'error'
  return 'default'
}
function perfilFiscalLabel(p: string): string {
  return (PERFIL_FISCAL_LABEL as Record<string, string>)[p] ?? p
}
function confirmarAprovacaoGrupo(a: GrupoAutorizacao) {
  pedirConfirmacao({
    id: a.id,
    titulo: 'Aprovar venda pelo grupo',
    pergunta: `Aprovar a venda pelo grupo ${a.grupo?.nome ?? '—'}, solicitada por ${nomeDe(a.solicitante)} (CPF ${a.solicitante_dados?.cpf_mascarado ?? '—'}, identidade ${identidadeLabel(a.solicitante_dados?.identidade.status)})?`,
    efeito: 'O grupo poderá anunciar produtos.',
    rotulo: 'Aprovar',
    executar: () => aprovarGrupo(a.id),
  })
}
// ── Reject / revoke reason flow ─────────────────────────────────────────────
// Shared by the two authorization queues (vendedores / grupos) — the
// `reasonQueue` picks which endpoint family the confirm posts to.
const showReasonModal = ref(false)
const reasonText = ref('')
const reasonTarget = ref<{ id: string } | null>(null)
/** Quem/o que a ação do modal de motivo atinge (nome exibível). */
const reasonAlvo = ref('')
/** Decisão de denúncia aguardando o motivo no modal (A3). */
const denunciaPendente = ref<{ status: 'procedente' | 'improcedente'; action: string; fila: 'produto' | 'usuario' } | null>(null)
const reasonMode = ref<'rejeitar' | 'revogar' | 'reativar' | 'denuncia'>('rejeitar')
/** Cor do botão do modal de motivo: vermelho quando tira algo de alguém, verde quando devolve, só avisa ou arquiva a denúncia. */
const reasonPositivo = computed(() => reasonMode.value === 'denuncia'
  ? !['remover_produto', 'revogar_venda'].includes(denunciaPendente.value?.action ?? '')
  : reasonMode.value === 'reativar')
/** Pedido dela (2026-12-18): ao rejeitar documento de identidade, "Confirmar" é azul e "Cancelar" vermelho. */
const reasonCoresTrocadas = computed(() => reasonMode.value === 'rejeitar' && reasonQueue.value === 'identidade')
const reasonQueue = ref<'vendedor' | 'grupo' | 'identidade'>('vendedor')
const reasonTitle = computed(() =>
  reasonMode.value === 'rejeitar' ? 'Rejeitar solicitação'
    : reasonMode.value === 'reativar' ? 'Reverter revogação'
    : reasonMode.value === 'denuncia'
      ? (denunciaPendente.value?.status === 'improcedente' ? 'Marcar como improcedente' : `Procedente — ${actionLabel(denunciaPendente.value?.action ?? '')}`)
    : 'Revogar autorização',
)
const reasonAcao = computed(() => {
  switch (reasonMode.value) {
    case 'rejeitar': return 'Rejeitar'
    case 'revogar': return 'Revogar'
    case 'reativar': return 'Reverter revogação'
    case 'denuncia':
      if (denunciaPendente.value?.status === 'improcedente') return 'Arquivar'
      if (denunciaPendente.value?.action === 'revogar_venda') return 'Revogar a venda'
      if (denunciaPendente.value?.action === 'remover_produto') return 'Remover anúncio'
      if (denunciaPendente.value?.action?.startsWith('avisar_')) return 'Enviar aviso'
      return 'Confirmar'
  }
})
/** D178: o que toda revogação faz (compraCancelamento.encerrarVendas). */
const EFEITO_DA_REVOGACAO = 'Os anúncios saem do ar, os pedidos sem pagamento são cancelados e quem comprou é avisado. Os pedidos já pagos seguem até a entrega.'
/** Frase que explica, antes do motivo, o que exatamente vai acontecer e com quem. */
const reasonResumo = computed(() => {
  const alvo = reasonAlvo.value || '—'
  const m = reasonMode.value
  if (m === 'denuncia') {
    const action = denunciaPendente.value?.action
    const quem = denunciaPendente.value?.fila === 'produto' ? `o produto ${alvo}` : alvo
    if (denunciaPendente.value?.status === 'improcedente') return `A denúncia contra ${quem} será arquivada como improcedente. Nada acontece com a conta ou o anúncio; a nota abaixo fica registrada.`
    if (action === 'remover_produto') return `O produto ${alvo} será removido do mercado e o vendedor receberá a nota abaixo.`
    if (action === 'avisar_vendedor') return `O vendedor do produto ${alvo} receberá um aviso da moderação com a nota abaixo. O anúncio continua no ar.`
    if (action === 'revogar_venda') return `A autorização de ${alvo} para vender será revogada. ${EFEITO_DA_REVOGACAO} ${alvo.startsWith('grupo ') ? 'O grupo' : 'A pessoa'} recebe a nota abaixo.`
    if (action === 'conta_bloqueada') return `A denúncia contra ${alvo} será encerrada como procedente. A conta já está bloqueada; a nota abaixo fica registrada.`
    if (action === 'avisar_usuario') return `${alvo} receberá um aviso da moderação com a nota abaixo. A conta continua ativa.`
    return `A denúncia contra ${quem} será marcada como procedente.`
  }
  const q = reasonQueue.value
  if (m === 'rejeitar') {
    if (q === 'identidade') return `O documento de identidade de ${alvo} será rejeitado e a pessoa avisada com o motivo abaixo. Ela pode enviar outro.`
    if (q === 'grupo') return `A solicitação de venda pelo grupo ${alvo} será rejeitada. O grupo receberá o motivo abaixo.`
    return `A solicitação de ${alvo} para vender será rejeitada. A pessoa receberá o motivo abaixo.`
  }
  if (m === 'revogar') {
    if (q === 'grupo') return `A autorização do grupo ${alvo} será revogada. ${EFEITO_DA_REVOGACAO} O grupo recebe o motivo abaixo.`
    return `A autorização de ${alvo} será revogada. ${EFEITO_DA_REVOGACAO} A pessoa recebe o motivo abaixo.`
  }
  if (q === 'grupo') return `A revogação do grupo ${alvo} será revertida: volta a poder anunciar.`
  return `A revogação de ${alvo} será revertida: a pessoa volta a poder anunciar produtos.`
})
const nomeDoGrupoDenunciado = (d: Denuncia) => d.grupo?.nome ?? d.grupo?.username_slug ?? (d.grupo_id ?? '').slice(0, 8)
/** Abre o modal de motivo para uma decisão de denúncia (produto, pessoa ou grupo). */
function abrirDecisaoDenuncia(d: Denuncia, status: 'procedente' | 'improcedente', action: string, fila: 'produto' | 'usuario') {
  reasonTarget.value = d
  // Denúncia de produto não traz usuário: o alvo é o anúncio (mesmo id curto do card).
  reasonAlvo.value = fila === 'produto' ? `${d.produto_id.slice(0, 8)}…` : d.grupo_id ? `grupo ${nomeDoGrupoDenunciado(d)}` : nomeDe(d.usuario)
  denunciaPendente.value = { status, action, fila }
  reasonMode.value = 'denuncia'
  reasonText.value = ''
  showReasonModal.value = true
}
function abrirRejeicaoVendedor(a: VendedorAutorizacao) {
  reasonTarget.value = a
  reasonAlvo.value = nomeDe(a.usuario)
  reasonMode.value = 'rejeitar'
  reasonQueue.value = 'vendedor'
  reasonText.value = ''
  showReasonModal.value = true
}
function abrirRevogacaoVendedor(a: VendedorAutorizacao) {
  reasonTarget.value = a
  reasonAlvo.value = nomeDe(a.usuario)
  reasonMode.value = 'revogar'
  reasonQueue.value = 'vendedor'
  reasonText.value = ''
  showReasonModal.value = true
}
/** Revogada → aprovada de novo, na mesma linha (fila de vendedor). */
function abrirReativacaoVendedor(a: VendedorAutorizacao) {
  reasonTarget.value = a
  reasonAlvo.value = nomeDe(a.usuario)
  reasonMode.value = 'reativar'
  reasonQueue.value = 'vendedor'
  reasonText.value = ''
  showReasonModal.value = true
}
function abrirRejeicaoGrupo(a: GrupoAutorizacao) {
  reasonTarget.value = a
  reasonAlvo.value = a.grupo?.nome ?? '—'
  reasonMode.value = 'rejeitar'
  reasonQueue.value = 'grupo'
  reasonText.value = ''
  showReasonModal.value = true
}
function abrirRevogacaoGrupo(a: GrupoAutorizacao) {
  reasonTarget.value = a
  reasonAlvo.value = a.grupo?.nome ?? '—'
  reasonMode.value = 'revogar'
  reasonQueue.value = 'grupo'
  reasonText.value = ''
  showReasonModal.value = true
}
function abrirReativacaoGrupo(a: GrupoAutorizacao) {
  reasonTarget.value = a
  reasonAlvo.value = a.grupo?.nome ?? '—'
  reasonMode.value = 'reativar'
  reasonQueue.value = 'grupo'
  reasonText.value = ''
  showReasonModal.value = true
}
async function confirmReason() {
  if (!reasonTarget.value || !reasonText.value.trim() || busy.value === reasonTarget.value.id) return
  const id = reasonTarget.value.id
  const path = reasonMode.value === 'rejeitar' ? 'rejeitar' : reasonMode.value === 'reativar' ? 'reativar' : 'revogar'
  if (reasonMode.value === 'denuncia' && denunciaPendente.value) {
    const { status, action, fila } = denunciaPendente.value
    busy.value = id
    try {
      const base = fila === 'usuario' ? '/auth/denuncias-usuarios' : '/auth/denuncias'
      const r = await api.post(`${base}/${id}/review`, { status, action_taken: action, nota: reasonText.value.trim() })
      if (r.ok) {
        message.success(status === 'improcedente' ? 'Denúncia marcada como improcedente' : `Denúncia procedente — ${actionLabel(action).toLowerCase()}`)
        showReasonModal.value = false
        if (fila === 'usuario') await loadDenunciasUsuarios(); else await loadDenuncias()
        if (action === 'revogar_venda') void Promise.all([loadVendedores(true), loadGrupos(true), loadVendasSemNota(true)])
      } else { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Falha ao revisar') }
    } catch { message.error('Erro de conexão') }
    finally { busy.value = null }
    return
  }
  if (reasonQueue.value === 'identidade') {
    busy.value = id
    try {
      const r = await api.post(`/auth/moderacao/identidades/${id}/rejeitar`, { motivo: reasonText.value.trim() })
      if (r.ok) { message.success('Documento rejeitado — a pessoa foi avisada'); showReasonModal.value = false; await recarregarDepoisDaIdentidade() }
      else { const b = await r.json().catch(() => ({})); message.error(b?.error ?? 'Falha na operação') }
    } catch { message.error('Erro de conexão') }
    finally { busy.value = null }
    return
  }
  const base = reasonQueue.value === 'grupo' ? '/auth/grupo-vendedor/autorizacao' : '/auth/vendedor/autorizacao'
  busy.value = id
  try {
    const r = await api.post(`${base}/${id}/${path}`, { reason: reasonText.value.trim() })
    if (r.ok) {
      const b = await r.json().catch(() => ({}))
      const cancelados = Number(b?.pedidos_cancelados ?? 0)
      message.success(reasonMode.value === 'rejeitar' ? 'Solicitação rejeitada' : reasonMode.value === 'reativar' ? (reasonQueue.value === 'grupo' ? 'Revogação revertida — o grupo volta a poder anunciar' : 'Revogação revertida — a pessoa volta a poder anunciar') : `Autorização revogada${cancelados ? ` — ${cancelados} ${cancelados === 1 ? 'pedido cancelado' : 'pedidos cancelados'}` : ''}`)
      showReasonModal.value = false
      await Promise.all([reasonQueue.value === 'grupo' ? loadGrupos() : loadVendedores(), loadVendasSemNota(true)])
    } else {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Falha na operação')
    }
  } catch { message.error('Erro de conexão') }
  finally { busy.value = null }
}

function abrirProduto(produtoId: string) {
  router.push({ name: 'mercado', query: { produto: produtoId } })
}

function setModo(m: 'pendente' | 'historico') {
  modo.value = m
}

// ── Image preview ───────────────────────────────────────────────────────────
const showImgModal = ref(false)
const imgUrl = ref<string | null>(null)
const imgCaption = ref<string | null>(null)
function abrirImagem(url: string | null, caption: string | null) {
  if (!url) return
  // Documento privado em PDF: o visor de imagem não renderiza — abre o blob.
  if (privadasPdf.value[url]) { window.open(privadasPdf.value[url], '_blank', 'noopener'); return }
  imgUrl.value = url
  imgCaption.value = caption
  showImgModal.value = true
}

// ── Ajuda modal ─────────────────────────────────────────────────────────────
const showAjudaModal = ref(false)

// ── Display helpers ────────────────────────────────────────────────────────
function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('pt-BR')
}
function statusTagType(s: string): 'warning' | 'success' | 'error' | 'default' {
  if (s === 'pendente' || s === 'documento_pedido') return 'warning'
  if (s === 'aprovada' || s === 'documento_enviado') return 'success'
  if (s === 'rejeitada' || s === 'revogada') return 'error'
  return 'default'
}
function motivoLabel(m: string): string {
  if (m === 'ofensivo') return 'Ofensivo'
  if (m === 'sementes_ilegais') return 'Venda ilegal de sementes'
  if (m === 'assedio') return 'Assédio'
  if (m === 'spam') return 'Spam'
  if (m === 'golpe') return 'Golpe'
  return 'Outro'
}
function motivoTagType(m: string): 'error' | 'warning' | 'default' {
  if (m === 'sementes_ilegais') return 'error'
  if (m === 'ofensivo') return 'warning'
  return 'default'
}
function denunciaStatusTagType(s: string): 'success' | 'error' | 'warning' | 'default' {
  if (s === 'procedente') return 'error'
  if (s === 'improcedente') return 'success'
  if (s === 'pendente') return 'warning'
  return 'default'
}
function actionLabel(a: string): string {
  if (a === 'remover_produto') return 'Produto removido'
  if (a === 'banir_usuario' || a === 'suspender_usuario') return 'Usuário suspenso'
  if (a === 'revogar_venda') return 'Venda revogada'
  if (a === 'conta_bloqueada') return 'Conta bloqueada'
  if (a === 'avisar_vendedor') return 'Vendedor avisado'
  if (a === 'avisar_usuario') return 'Aviso enviado'
  if (a === 'nenhuma') return 'Nenhuma'
  return a
}

watch(modo, () => { void loadIdentidades() })


// Leitura confortável no celular (ver utils/adminNoCelular.ts).
useAdminNoCelular()

// Quem modera já se identificou? (null = ainda não se sabe; não mostra o aviso)
const moderadorIdentificado = ref<boolean | null>(null)
function onMinhaIdentidade(st: StatusIdentidade) { moderadorIdentificado.value = st === 'aprovada' }
async function carregarMinhaIdentidade() {
  try {
    const r = await api.get('/auth/identidade')
    if (!r.ok) return
    const d = await r.json()
    moderadorIdentificado.value = d?.exigida === false || d?.status === 'aprovada'
  } catch { /* sem rede: o servidor continua travando a consulta */ }
}

// ── D160 (2026-12-20): aviso tocado → o cartão daquele pedido já aberto ─────
// O endereço do aviso traz `pedido=<id>` (notificacaoService, comPedido). A
// tela espera a fila chegar, abre os dados do cartão (a consulta fica
// registrada como em qualquer "Ver dados"), rola até ele e tira o `pedido`
// do endereço, para o Voltar e o recarregar não abrirem de novo.
const TIPO_DA_ABA: Partial<Record<Aba, TipoDeDados>> = { vendedores: 'vendedor', identidades: 'identidade', grupos: 'grupo' }
const pedidoDoAviso = ref<string | null>(typeof route.query.pedido === 'string' && route.query.pedido ? route.query.pedido : null)
async function abrirPedidoDoAviso() {
  const id = pedidoDoAviso.value
  const tipo = TIPO_DA_ABA[aba.value]
  if (!id || !tipo) return
  // Pedido novo está sempre entre os pendentes.
  if (modo.value !== 'pendente') { modo.value = 'pendente'; return }
  const fila: Array<{ id: string; resumo?: boolean; _aberto?: boolean }> =
    tipo === 'vendedor' ? vendedoresFiltrados.value : tipo === 'identidade' ? identidadesFiltradas.value : gruposFiltrados.value
  const item = fila.find((i) => i.id === id)
  if (!item) return // a fila ainda não chegou (ou o pedido já saiu dela): tenta de novo quando ela mudar
  pedidoDoAviso.value = null
  void router.replace({ query: { ...route.query, pedido: undefined } }).catch(() => undefined)
  if (!podeVer(item)) await abrirDados(tipo, id)
  await nextTick()
  document.querySelector(`[data-pedido="${tipo}:${id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' })
}
// Aviso tocado com a tela já aberta: o endereço muda e traz outro pedido.
watch(() => route.query.pedido, (v) => {
  if (typeof v !== 'string' || !v) return
  pedidoDoAviso.value = v
  void abrirPedidoDoAviso()
})
watch([vendedoresFiltrados, identidadesFiltradas, gruposFiltrados, aba, modo], () => { if (pedidoDoAviso.value) void abrirPedidoDoAviso() })

onMounted(() => {
  void carregarMinhaIdentidade()
  // 2026-12-18: com as listas já guardadas (pré-carga ou visita anterior), a
  // tela abre preenchida e confere com o servidor em silêncio (leituraGuardada.ts).
  const L = LEITURAS_DE_ABERTURA.moderacao
  void abrirComGuardado([...L.vendedores], loadVendedores)
  void abrirComGuardado([...L.identidades], loadIdentidades)
  void abrirComGuardado([...L.grupos], loadGrupos)
  void abrirComGuardado([...L.denuncias], loadDenuncias)
  void abrirComGuardado([...L.denunciasUsuarios], loadDenunciasUsuarios)
  void abrirComGuardado([...L.vendasSemNota], loadVendasSemNota)
  void abrirComGuardado([...L.vendasEmAberto], loadVendasEmAberto)
  offRealtime = onRealtime('notificacao', (n: any) => { FILA_DO_AVISO[String(n?.tipo ?? '')]?.() })
  document.addEventListener('visibilitychange', aoVoltarParaATela)
})
onBeforeUnmount(() => {
  offRealtime?.()
  document.removeEventListener('visibilitychange', aoVoltarParaATela)
})

// D143 (2026-12-15): com a tela aberta, a pendência nova aparece sozinha.
// O servidor avisa a moderação a cada coisa que chega para conferir
// (avisoModeracaoService.ts); o aviso vem pelo mesmo canal do sino, e aqui
// ele recarrega só a fila daquele tipo, em silêncio: sem trocar a lista pelo
// spinner, sem fechar cartão aberto nem apagar o que está sendo digitado.
const FILA_DO_AVISO: Record<string, () => void> = {
  moderacao_vendedor_pedido: () => { void loadVendedores(true) },
  moderacao_grupo_pedido: () => { void loadGrupos(true) },
  // O cartão do grupo mostra a situação do documento de quem pediu.
  moderacao_identidade_enviada: () => { void loadIdentidades(true); void loadGrupos(true) },
  // O mesmo tipo serve ao documento pedido à pessoa (D95) e ao grupo (D136).
  vendedor_documento_enviado: () => { void loadVendedores(true); void loadGrupos(true) },
  moderacao_denuncia: () => { void loadDenuncias(true) },
  moderacao_denuncia_usuario: () => { void loadDenunciasUsuarios(true) },
  moderacao_nota_atrasada: () => { void loadVendasSemNota(true) },
  moderacao_pedido_grande: () => { void loadVendasEmAberto(true) },
  moderacao_nao_recebi: () => { void loadVendasEmAberto(true) },
}
let offRealtime: (() => void) | null = null
// O celular corta o canal em tempo real quando o navegador vai para o fundo:
// ao voltar para a tela, recarrega as filas para não ficar com a lista velha.
function aoVoltarParaATela() {
  if (document.visibilityState !== 'visible') return
  for (const recarregar of [loadVendedores, loadIdentidades, loadGrupos, loadDenuncias, loadDenunciasUsuarios, loadVendasSemNota, loadVendasEmAberto]) void recarregar(true)
}

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showAjudaModal)
useBackButtonClose(showImgModal)
useBackButtonClose(showReasonModal)
useBackButtonClose(showConfirmModal)
useBackButtonClose(showLinhaDoTempo)
useBackButtonClose(showHistExclusao)
</script>

<style scoped lang="sass">
.bloco-titulo
  margin: 14px 0 8px
  font-size: 0.95rem
  font-weight: 600

.ver-dados
  display: flex
  flex-direction: column
  align-items: center
  gap: 8px
  font-size: .85rem
  color: #cedbd2
  justify-content: center
  margin-top: 10px

$tablet: 640px

.moderacao-page
  // Same top padding Mercado uses to clear TopMenu's iconsRow chrome.
  padding-top: 1.25rem
  padding-bottom: 20px

// Teleported "Moderação ?" pair that lives inside TopMenu's
// `.topmenu-actions-slot` (a `flex: 1` zone to the left of the cart/
// notif icons). Sized to read as a section label, not a page-title h1 —
// the bar is ~40px tall and shares space with three icons, so the text is
// trimmed to fit. "?" sits to its right with subtle hover color.
.moderacao-titulo-slot
  display: flex
  align-items: center
  gap: 6px
  // The slot itself is centered horizontally relative to the leftover
  // flex space (everything after the icons). `padding-left` gives a small
  // gutter from the left edge of the bar so the text doesn't crowd the
  // tab strip above.
  padding-left: 10px
  min-width: 0
  overflow: hidden

.moderacao-titulo-text
  color: white
  font-weight: bold
  font-size: 0.95rem
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

.ajuda-btn
  color: rgba(255, 255, 255, 0.6)
  flex-shrink: 0
  &:hover
    color: rgba(255, 255, 255, 0.9)

.container
  display: flex
  flex-direction: column
  align-items: center
  width: 100%

.nav-container
  width: 100%
  max-width: 720px
  // 30px de respiro abaixo do bloco das subabas (pedido dela, 2026-12-18).
  margin: 0 auto 30px

// Grade das subabas. 700px é o mesmo corte de utils/adminNoCelular.ts.
.moderacao-subabas-grade
  display: none

.subaba-botao
  appearance: none
  background: transparent
  color: rgba(255, 255, 255, 0.82)
  border: 1px solid rgba(255, 255, 255, 0.24)
  border-radius: 6px
  padding: 4px
  min-height: 34px
  font: inherit
  font-size: 0.8rem
  line-height: 1.15
  text-align: center
  overflow-wrap: anywhere
  cursor: pointer
  // Código de cores: âmbar = há coisa esperando a moderação nesta fila;
  // cinza = nada pendente; fundo azul = a fila aberta agora. O âmbar é o
  // `warning` do tema escuro do Naive, o azul é o `info`.
  &.pendente
    color: #f2c97d
    border-color: #f2c97d
    font-weight: 600
  &.ativa
    border-color: #70c0e8
    background: rgba(112, 192, 232, 0.2)
    font-weight: 600
  &.ativa:not(.pendente)
    color: #70c0e8

@media (max-width: 700px)
  .moderacao-subabas-grade
    display: grid
    grid-template-columns: repeat(3, minmax(0, 1fr))
    gap: 6px
    width: 100%
    padding: 0 8px
    box-sizing: border-box

// Computador (2026-12-24, pedido dela): a grade vale também na tela cheia,
// com o desenho dos botões da faixa de subabas do topo (AbasMenu.vue):
// caixa escura com contorno, letra da janela, destaque na aberta com a barra
// em cima. O âmbar de "há coisa esperando" continua.
@media (min-width: 701px)
  .moderacao-subabas-grade
    display: grid
    grid-template-columns: repeat(auto-fit, minmax(128px, 1fr))
    gap: 6px
    width: 100%
  .subaba-botao
    min-height: 40px
    padding: 2px 4px
    border-color: var(--janela-borda)
    border-radius: 7px
    background: var(--janela-fundo)
    color: #c1c9ca
    font: 500 .8rem/1.3 var(--janela-fonte)
    &:hover, &:focus-visible, &.ativa:not(.pendente)
      color: var(--janela-destaque)
      border-color: currentColor
    &.pendente
      color: #f2c97d
      border-color: currentColor
    &.ativa
      background: color-mix(in srgb, currentColor 10%, var(--janela-fundo))
      border-radius: 3px 3px 7px 7px
      box-shadow: inset 0 3px 0 currentColor
    &:focus-visible
      outline: 2px solid currentColor
      outline-offset: -5px
  .nav-container
    max-width: 1200px
    padding: 0 12px
    box-sizing: border-box

.lista
  display: flex
  flex-direction: column
  gap: 12px
  width: 100%
  max-width: 720px
  margin: 12px auto 0

// D160: o cartão aberto por um aviso rola até o topo sem ficar debaixo do menu.
[data-pedido]
  scroll-margin-top: 120px

.item-card
  background-color: rgba(255, 255, 255, 0.04)

.item-header
  display: flex
  flex-wrap: wrap
  overflow-wrap: anywhere
  justify-content: space-between
  align-items: flex-start
  gap: 12px
  margin-bottom: 8px

.header-tags
  display: flex
  flex-direction: column
  align-items: flex-end
  gap: 4px

.item-titulo
  color: #8eeab6
  font-family: "IBM Plex Mono", monospace
  font-weight: 600
  font-size: 0.95rem

// O @slug é link para o perfil público: quem modera confere o que a
// pessoa/grupo mostra ao mundo. Desde 2026-12-18 abre DENTRO do app (antes era
// em nova aba, que no app instalado virava uma janela de navegador por cima);
// o Voltar reabre a mesma fila, porque a subaba fica no endereço (`?aba=`).
// Os links de WhatsApp continuam com target="_blank": saem do app de propósito.
.item-handle
  font-weight: normal
  font-size: 0.82rem
  color: #70c0e8
  margin-left: 6px
  text-decoration: none
  &:hover, &:focus-visible
    color: #8fd0f2
    text-decoration: underline

.item-sub
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)
  margin-top: 4px
  display: flex
  align-items: center
  gap: 6px
  flex-wrap: wrap

.ident-busca
  display: flex
  gap: 8px
  margin-bottom: 10px

.cadastro-pedido
  margin: 8px 0 12px
  padding: 8px 10px
  border: 1px solid rgba(128, 128, 128, 0.3)
  border-radius: 6px
  font-size: 0.88rem

.cadastro-linha
  display: flex
  gap: 10px
  padding: 2px 0
  overflow-wrap: anywhere

.cadastro-rotulo
  flex: 0 0 76px
  color: rgba(255, 255, 255, 0.55)
  font-size: 0.78rem
  padding-top: 2px

.cadastro-conversar
  display: flex
  width: fit-content
  margin: 8px auto 0

.aviso-sem-conversa
  margin: 10px 0 0
  font-size: 0.82rem
  text-align: center
  color: #f2c97d

// Rejeitar à esquerda, Aprovar à direita; pedir documento na linha de baixo.
.acoes-decisao
  display: flex
  justify-content: space-around
  gap: 8px
  margin-top: 18px

.acoes-pedir-doc
  display: flex
  flex-direction: column
  align-items: center
  margin-top: 14px

.acoes-pedir-doc, .acoes-decisao
  :deep(.n-button)
    min-height: 40px

.item-observacao
  font-size: 0.85rem
  color: rgba(255, 255, 255, 0.75)
  margin: 8px 0 12px
  line-height: 1.5

.item-revisor
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.65)
  margin-top: 6px
  line-height: 1.5

.documentos
  margin-top: 8px
  margin-bottom: 12px

.grupo-dados
  margin-top: 8px
  font-size: 0.9rem
  display: flex
  flex-direction: column
  gap: 3px
.grupo-solicitante-tags
  display: flex
  gap: 6px
  flex-wrap: wrap
.cnpj-consulta
  border-left: 3px solid #2080f0
  padding-left: 8px
  display: flex
  flex-direction: column
  gap: 3px
.cnpj-linha
  display: flex
  align-items: center
  gap: 6px
  flex-wrap: wrap

.documentos-label
  font-size: 0.78rem
  color: rgba(255, 255, 255, 0.55)
  margin-bottom: 6px

.documentos-grid
  display: grid
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr))
  gap: 8px

.documento-thumb
  position: relative
  background-color: rgba(255, 255, 255, 0.05)
  border-radius: 4px
  overflow: hidden
  height: 96px
  cursor: pointer
  display: flex
  align-items: center
  justify-content: center
  font-size: 2rem
  &:hover
    background-color: rgba(255, 255, 255, 0.08)
  img
    width: 100%
    height: 100%
    object-fit: cover

.documento-legenda
  position: absolute
  bottom: 0
  left: 0
  right: 0
  background-color: rgba(0, 0, 0, 0.5)
  color: white
  font-size: 0.65rem
  padding: 2px 4px
  text-align: center
  white-space: nowrap
  overflow: hidden
  text-overflow: ellipsis

.acoes
  display: flex
  gap: 8px
  flex-wrap: wrap
  margin-top: 12px

.rejection
  font-size: 0.82rem
  color: rgba(255, 100, 100, 0.85)
  margin-top: 8px

// Histórico de decisões do card de vendedor — uma linha por evento.
.historico
  margin-top: 10px
  padding-top: 8px
  border-top: 1px dashed rgba(255, 255, 255, 0.15)
  display: flex
  flex-direction: column
  gap: 4px

.historico-label
  font-size: 0.78rem
  font-weight: 600
  opacity: 0.75

.historico-item
  display: flex
  align-items: center
  gap: 6px
  flex-wrap: wrap
  font-size: 0.8rem

.historico-meta
  color: rgba(255, 255, 255, 0.65)

.historico-motivo
  color: rgba(255, 255, 255, 0.85)

// Spacer that pushes the last list item above the bottom bar so the bar
// never overlays content. Sized for `.bottom-action-bar` height (64px) +
// some breathing room. Mirrors Mercado's `.mercado-filler`.
.moderacao-filler
  height: 84px

// Ajuda modal (replaces the inline intro paragraph).
.ajuda-paragrafo
  font-size: 0.9rem
  line-height: 1.55
  color: rgba(255, 255, 255, 0.85)
  margin: 0 0 12px

.ajuda-lista
  margin: 0 0 12px
  padding-left: 22px
  font-size: 0.9rem
  line-height: 1.55
  color: rgba(255, 255, 255, 0.85)
  li
    margin-bottom: 10px

// ── Bottom action bar — same shape as Mercado's `.bottom-action-bar` ──────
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

// Bottom-bar button — same vertical icon-on-top / label-below stack
// Mercado uses, with the same 2px ::before top-line that fades to the
// primary green on the active state.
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

.conta-anterior
  margin: 8px 0
  font-size: 0.85rem
</style>
