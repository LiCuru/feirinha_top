<template>
    <n-dialog-provider>
        <!--
          Faixa de subabas no topo (teleportada para #topmenu-actions-slot, a
          mesma linha de ícones que Mercado, Plantas e o grupo usam):
            • meu-perfil → a vitrine da própria pessoa como o comprador a vê
              (<UserProfile>, só leitura — editar é em Configurações);
            • grupos     → <MeusGrupos />;
            • perfil     → Configurações: o conteúdo original desta tela.
          2026-10-22: era o menu de baixo "Configurações | Meu perfil" — o
          único lugar que restava com subviews embaixo. Ordem da faixa:
          Grupos | Meu perfil | Configurações (2026-10-23: Grupos foi para a
          esquerda de Meu perfil), a mesma do swipe (SUBABAS_PERFIL em
          subabas.ts). As três rotas mapeiam para esta view
          em router.ts; `activeSubTab` lê `route.name`, então deep-links abrem
          com a subaba certa.
          Lente de grupo: a faixa some — a identidade em jogo é a do grupo, e
          o watch abaixo redireciona para as telas do grupo.
        -->
        <Teleport v-if="!grupoContexto" to="#topmenu-actions-slot">
            <n-tabs
                :value="activeSubTab"
                type="line"
                justify-content="space-evenly"
                class="perfil-subtabs"
                @update:value="onSubTabChange"
            >
                <n-tab-pane name="grupos">
                    <template #tab>
                        <n-icon :size="20" title="Meus grupos" style="vertical-align: middle;">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16,13C15.71,13 15.38,13 15.03,13.05C16.19,13.89 17,15 17,16.5V19H23V16.5C23,14.17 18.33,13 16,13M8,13C5.67,13 1,14.17 1,16.5V19H15V16.5C15,14.17 10.33,13 8,13M8,11A3,3 0 0,0 11,8A3,3 0 0,0 8,5A3,3 0 0,0 5,8A3,3 0 0,0 8,11M16,11A3,3 0 0,0 19,8A3,3 0 0,0 16,5A3,3 0 0,0 13,8A3,3 0 0,0 16,11Z"/></svg>
                        </n-icon>
                    </template>
                </n-tab-pane>
                <n-tab-pane name="meu-perfil">
                    <template #tab>
                        <n-icon :size="20" title="Meu perfil" style="vertical-align: middle;">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,4A4,4 0 0,1 16,8A4,4 0 0,1 12,12A4,4 0 0,1 8,8A4,4 0 0,1 12,4M12,14C16.42,14 20,15.79 20,18V20H4V18C4,15.79 7.58,14 12,14Z"/></svg>
                        </n-icon>
                    </template>
                </n-tab-pane>
                <n-tab-pane name="perfil">
                    <template #tab>
                        <n-icon :size="20" title="Configurações do perfil" style="vertical-align: middle;">
                            <svg viewBox="0 0 24 24"><path fill="currentColor" d="M12,15.5A3.5,3.5 0 0,1 8.5,12A3.5,3.5 0 0,1 12,8.5A3.5,3.5 0 0,1 15.5,12A3.5,3.5 0 0,1 12,15.5M19.43,12.97C19.47,12.65 19.5,12.33 19.5,12C19.5,11.67 19.47,11.34 19.43,11L21.54,9.37C21.73,9.22 21.78,8.95 21.66,8.73L19.66,5.27C19.54,5.05 19.27,4.96 19.05,5.05L16.56,6.05C16.04,5.66 15.5,5.32 14.87,5.07L14.5,2.42C14.46,2.18 14.25,2 14,2H10C9.75,2 9.54,2.18 9.5,2.42L9.13,5.07C8.5,5.32 7.96,5.66 7.44,6.05L4.95,5.05C4.73,4.96 4.46,5.05 4.34,5.27L2.34,8.73C2.21,8.95 2.27,9.22 2.46,9.37L4.57,11C4.53,11.34 4.5,11.67 4.5,12C4.5,12.33 4.53,12.65 4.57,12.97L2.46,14.63C2.27,14.78 2.21,15.05 2.34,15.27L4.34,18.73C4.46,18.95 4.73,19.03 4.95,18.95L7.44,17.94C7.96,18.34 8.5,18.68 9.13,18.93L9.5,21.58C9.54,21.82 9.75,22 10,22H14C14.25,22 14.46,21.82 14.5,21.58L14.87,18.93C15.5,18.67 16.04,18.34 16.56,17.94L19.05,18.95C19.27,19.03 19.54,18.95 19.66,18.73L21.66,15.27C21.78,15.05 21.73,14.78 21.54,14.63L19.43,12.97Z"/></svg>
                        </n-icon>
                    </template>
                </n-tab-pane>
            </n-tabs>
        </Teleport>

        <!--
          Sub-tab "grupos" → render `<MeusGrupos />` and *only* that.
          Everything below `v-else` is the original AtualizarPerfil content;
          wrapping the whole tree in v-if keeps the two sub-views fully
          separate (no shared state leaks, no stale DOM between tabs).
        -->
        <!-- Sob a lente nada desta tela vale: o watch abaixo redireciona ao
             grupo. Enquanto isso, nada na tela (antes a lista "Meus grupos"
             aparecia com o grupo já escolhido, 2026-10-31). -->
        <div v-if="grupoContexto" data-test="redirecionando-para-o-grupo" />
        <MeusGrupos v-else-if="activeSubTab === 'grupos'" />
        <!--
          "Meu perfil": a vitrine exatamente como quem compra a vê (/u/:slug),
          só leitura — nenhum lápis; o que se edita fica em Configurações. Sem
          @ ainda não existe vitrine: a caixa explica e leva às Configurações.
        -->
        <template v-else-if="activeSubTab === 'meu-perfil'">
            <div class="container meu-perfil-topo">
                <TituloSticky v-if="!slugDaVitrine || !perfilPublico" texto="Meu perfil" icone="perfil" />
                <!-- Nada preenchido (sem foto, nome nem descrição): avisa e leva às Configurações. -->
                <n-alert v-if="perfilVazio" type="warning" :show-icon="false" class="meu-perfil-vazio" data-test="meu-perfil-vazio">
                    <strong>Seu perfil está vazio.</strong>
                    Atualize o seu perfil com foto, nome e descrição para as outras pessoas saberem quem você é.
                    <div style="margin-top: 50px; display: flex; justify-content: center;">
                        <n-button type="info" ghost size="small" class="meu-perfil-cta" @click="router.push({ name: 'perfil' })">Atualizar meu perfil</n-button>
                    </div>
                </n-alert>
                <!-- Com @ mas privado: o perfil só aparece aqui depois de ligado o
                     "Público" — é o que as outras pessoas veriam. -->
                <n-card v-if="slugDaVitrine && !profileLoading && !perfilPublico" class="perfil-card" size="small" data-test="meu-perfil-privado">
                    <p class="campo-explicacao" style="margin: 0;">
                        Seu perfil está privado: as outras pessoas não o veem. Ligue
                        <strong>Público</strong> aqui embaixo e ele aparece nesta tela como elas o veem.
                    </p>
                </n-card>
                <n-card v-if="!slugDaVitrine" class="perfil-card" size="small" data-test="meu-perfil-sem-slug">
                    <p class="campo-explicacao" style="margin-top: 0;">
                        Você ainda não tem um perfil porque ainda não definiu o seu <strong>@</strong>.
                        Não precisa vender para ter um: defina o <strong>@</strong> em Configurações,
                        ponha foto, nome e descrição, e o seu perfil aparece aqui como as outras
                        pessoas o veem, caso ele esteja público.
                    </p>
                    <n-button v-if="!perfilVazio" type="info" ghost size="small" style="display: flex; width: max-content; margin: 50px auto 0;" @click="router.push({ name: 'perfil' })">Ir para Configurações</n-button>
                </n-card>
                <!-- Público/privado também aqui (2026-11-26): é nesta aba que a
                     pessoa vê o perfil como os outros veem, então é aqui que ela
                     decide se os outros veem. Mesmo interruptor das Configurações. -->
                <div v-if="!profileLoading" class="meu-perfil-privacidade" data-test="meu-perfil-privacidade">
                    <n-switch
                        :value="!!perfilPublico"
                        :loading="togglingPublico"
                        :disabled="togglingPublico"
                        size="small"
                        data-test="meu-perfil-publico"
                        @update:value="togglePerfilPublico"
                    >
                        <template #checked>Público</template>
                        <template #unchecked>Privado</template>
                    </n-switch>
                    <span>{{ perfilPublico ? 'Qualquer pessoa vê seu perfil' : 'Só você vê seu perfil' }}</span>
                </div>
            </div>
            <!-- Aparece (e some) na hora em que o interruptor muda — sem recarregar a tela. -->
            <UserProfile v-if="slugDaVitrine && perfilPublico" :slug="slugDaVitrine" />
        </template>
        <template v-else>
        <div class='container'>
            <TituloSticky texto="Configurações do perfil" icone="configuracoes" />
        </div>
        <!--
          ── Identidade ──
          Same UserProfile-style header AtualizarGrupo now uses (avatar + nome
          + @slug + bio, each edited inline via its pencil), replacing the old
          "Perfil"/"Nome"/"@ do perfil"/"Bio" form sections.
        -->
        <div class='container'>
            <PerfilHeader
                :avatar-url="avatarUrl"
                :nome="nomeInput"
                :slug="slugInput"
                :bio="bioInput"
                :editavel="true"
                :salvando="identidadeSaving"
                :slug-hint="`URL pública: ${ENDERECO_DO_SITE}/u/<seu-slug>. Apenas letras minúsculas, números e hifens. Mínimo 2 caracteres.`"
                com-contatos
                :whatsapps="whatsappsHeader"
                :redes-sociais="sociaisHeader"
                :enderecos="enderecosHeader"
                :buscar-cep="buscarCepHeader"
                com-horarios
                :horario-pedidos="horarioPedidos"
                :horario-entregas="horarioEntregas"
                @salvar="onSalvarIdentidade"
                @trocar-avatar="onTrocarAvatar"
                @adicionar-whatsapp="onHeaderAddWhatsapp"
                @remover-whatsapp="handleRemoveWhatsapp"
                @adicionar-social="onHeaderAddSocial"
                @remover-social="handleRemoveSocial"
                @adicionar-endereco="onHeaderAddEndereco"
                @remover-endereco="handleRemoveEndereco"
                @alterar-publico="handleAlterarPublico"
                @salvar-horario="onSalvarHorario"
            >
                <!--
                  Privacidade no canto superior direito do cabeçalho: é um
                  estado da vitrine, então fica junto da identidade que ela
                  publica, não numa seção à parte lá embaixo.
                -->
                <template #acoes>
                    <n-switch
                        :value="!!perfilPublico"
                        :loading="togglingPublico"
                        :disabled="togglingPublico"
                        size="small"
                        @update:value="togglePerfilPublico"
                    >
                        <template #checked>Público</template>
                        <template #unchecked>Privado</template>
                    </n-switch>
                    <span class="privacidade-hint">
                        {{ perfilPublico ? 'Qualquer pessoa vê seu perfil' : 'Só você vê seu perfil' }}
                    </span>
                    <!-- 2026-10-31: os grupos e os anúncios feitos pelo grupo só
                         aparecem no perfil com a autorização da pessoa. Nasce
                         desligado. Interruptor, não campo digitado: salva na hora. -->
                    <n-switch
                        :value="!!perfilMostraGrupos"
                        :loading="togglingMostraGrupos"
                        :disabled="togglingMostraGrupos"
                        size="small"
                        class="mostra-grupos-switch"
                        @update:value="togglePerfilMostraGrupos"
                    >
                        <template #checked>Grupos</template>
                        <template #unchecked>Grupos</template>
                    </n-switch>
                    <span class="privacidade-hint">
                        {{ perfilMostraGrupos
                            ? 'Seu perfil mostra seus grupos e os anúncios que você faz por eles'
                            : 'Seu perfil não mostra seus grupos nem os anúncios feitos por eles' }}
                    </span>
                    <!-- 2026-12-05 (D116): os anúncios pessoais entram no catálogo
                         que outras feirinhas leem. Nasce ligado; só aparece com a
                         federação ligada no servidor. Interruptor: salva na hora. -->
                    <template v-if="federacao">
                        <n-switch
                            :value="anunciosViajam"
                            :loading="togglingViajam"
                            :disabled="togglingViajam"
                            size="small"
                            class="mostra-grupos-switch"
                            data-test="anuncios-viajam"
                            @update:value="toggleAnunciosViajam"
                        >
                            <template #checked>Outras feirinhas</template>
                            <template #unchecked>Outras feirinhas</template>
                        </n-switch>
                        <span class="privacidade-hint" data-test="anuncios-viajam-hint">
                            {{ anunciosViajam
                                ? 'Seus anúncios podem aparecer em outras feirinhas; a venda continua aqui'
                                : 'Seus anúncios aparecem só nesta feirinha' }}
                        </span>
                    </template>
                </template>
            </PerfilHeader>
        </div>


        <!--
          ── Entregas e/ou retiradas ──
          Mesmo desenho da tela do grupo, na primeira pessoa. Estes campos já
          existiam, mas só dentro do modal "Quero vender" — aqui ficam à mão,
          junto do resto do perfil. Os dois lados gravam no mesmo
          PUT /auth/profile/entrega.
        -->
        <div class='container'>
            <h2 class="subtitulo">Forma de entrega</h2>
        </div>
        <div class='container'>
            <n-card class="perfil-card" size="small">
                <n-space vertical size="medium">
                    <div class="grupo-campo-titulo sem-topo">Delivery</div>
                    <!-- Caixas e cidades gravam NA HORA (2026-10-10); a taxa grava
                         ao sair do campo, no Enter e no botão "Salvar"
                         (2026-10-25; máscara de centavos em 2026-11-27). Ver gravarEntrega. -->
                    <n-checkbox v-model:checked="entregaForm.local_ativa" data-test="entrega-local-ativa" @update:checked="onLocalAtiva">
                        Faço Delivery
                    </n-checkbox>
                    <n-form-item v-if="entregaForm.local_ativa" label="Taxa do Delivery" :show-feedback="false">
                        <div class="campo-com-salvar">
                            <!-- Máscara de centavos (vírgula fixa, teclado numérico
                                 no celular, sem botões + e −). Grava ao sair do
                                 campo, no Enter ou no "Salvar". -->
                            <InputDecimalMascara
                                v-model:value="entregaForm.local_valor"
                                :min="0"
                                placeholder="0,00 = grátis"
                                style="width: 140px;"
                                data-test="entrega-taxa"
                                @blur="salvarTaxaEntrega"
                                @keydown.enter.prevent="salvarTaxaEntrega"
                            >
                                <template #prefix>R$</template>
                            </InputDecimalMascara>
                            <n-button strong size="small" type="primary" :disabled="(entregaForm.local_valor ?? 0) === taxaSalva" data-test="entrega-taxa-salvar" @click="salvarTaxaEntrega">Salvar</n-button>
                        </div>
                    </n-form-item>
                    <!-- Delivery por distância: R$ por km, somado à taxa. -->
                    <DeliveryPorKm v-if="entregaForm.local_ativa" :inicial="kmValorSalvo" :taxa="taxaSalva" @salvo="(v: number | null) => { kmValorSalvo = v }" />
                    <!-- As cidades gravam NA HORA, a cada tag marcada ou tirada
                         (onCidadesEntrega) — não dependem do botão lá embaixo. -->
                    <n-form-item v-if="entregaForm.local_ativa" label="Cidades onde eu entrego" :show-feedback="false">
                        <EntregaCidadesPicker
                            :model-value="entregaForm.cidades"
                            data-test="entrega-cidades"
                            @update:model-value="onCidadesEntrega"
                        />
                    </n-form-item>
                    <p v-if="entregaForm.local_ativa" class="campo-explicacao">
                        Além do seu próprio município (do seu endereço). O comprador só vê
                        o Delivery se estiver numa delas. As cidades são salvas
                        na hora, ao marcar ou tirar uma.
                    </p>

                    <!-- D117 (2026-12-05): o despacho só existe pela conta do
                         Melhor Envio. A conta vem primeiro; a chave só liga
                         com ela conectada (desligar é sempre possível). -->
                    <!-- id: o aviso do card da venda (nota anexada num pedido
                         cotado sem seguro) traz a pessoa para cá, já rolado. -->
                    <div id="melhor-envio" class="grupo-campo-titulo">Despacho por transportadora</div>
                    <MelhorEnvioConta @estado="onEstadoMelhorEnvio" />
                    <n-checkbox v-model:checked="entregaForm.correios" :disabled="correiosBloqueado || (!melhorEnvio.conectada && !entregaForm.correios)" data-test="entrega-correios" @update:checked="onCorreios">
                        Despacho por transportadora, com etiqueta do Melhor Envio (produtos não perecíveis)
                    </n-checkbox>
                    <p v-if="melhorEnvio.carregado && !melhorEnvio.disponivel" class="campo-explicacao" data-test="despacho-indisponivel">
                        O despacho por transportadora não está disponível nesta feirinha.
                    </p>
                    <p v-else-if="melhorEnvio.carregado && !melhorEnvio.conectada" class="campo-explicacao" data-test="despacho-sem-conta">
                        Conecte a conta do Melhor Envio acima para ligar o despacho.
                    </p>
                    <!-- D112: quem vende só com CPF pode despachar; a tela avisa do risco. -->
                    <p v-if="correiosBloqueado" class="campo-explicacao">
                        Responda antes o bloco "Cadastro fiscal" (quais documentos você tem).
                    </p>
                    <p v-else-if="despachoSemNota" class="campo-explicacao" data-test="despacho-sem-nota">
                        Você vende só com CPF, sem nota fiscal. O pacote vai com
                        declaração de conteúdo, em que você declara que não é
                        obrigada a emitir nota. Quem vende com frequência em geral
                        é obrigada (o MEI resolve: é gratuito e dispensa a nota na
                        venda para pessoa física). A responsabilidade por essa
                        declaração é sua, e a transportadora pode recusar o pacote
                        ou o fisco pode retê-lo.
                    </p>

                    <!-- Seguro do despacho (2026-12-07). Quem emite nota não
                         escolhe: o Melhor Envio exige valor segurado igual ao
                         da nota. Quem vende só com CPF pode desligar. -->
                    <template v-if="entregaForm.correios">
                        <n-checkbox
                            :checked="seguroObrigatorio || entregaForm.seguro"
                            :disabled="seguroObrigatorio"
                            data-test="entrega-seguro"
                            @update:checked="onSeguro"
                        >
                            Despachar com seguro (no valor dos produtos do pedido)
                        </n-checkbox>
                        <p v-if="seguroObrigatorio" class="campo-explicacao" data-test="entrega-seguro-obrigatorio">
                            Como você emite nota fiscal, o seguro vai em todo
                            despacho: o Melhor Envio só gera a etiqueta de um
                            pacote com nota se o valor segurado for o valor da
                            nota. O frete que a pessoa paga já inclui o seguro.
                        </p>
                        <p v-else-if="entregaForm.seguro" class="campo-explicacao">
                            O frete que a pessoa paga já inclui o seguro. Se o
                            pacote sumir ou chegar quebrado, a transportadora
                            indeniza o valor dos produtos.
                        </p>
                        <p v-else class="campo-explicacao" data-test="entrega-seguro-desligado">
                            Sem seguro o frete fica mais barato e aparecem os
                            serviços com limite de valor (como o Mini Envios dos
                            Correios). Mas, se o pacote sumir ou chegar quebrado,
                            a transportadora devolve só o frete: o prejuízo do
                            produto é seu. E se você anexar uma nota fiscal a um
                            pedido vendido assim, a etiqueta sai com seguro
                            (exigência do Melhor Envio) e custa mais do que o
                            frete que foi cobrado.
                        </p>
                    </template>

                    <!-- Retirada: frete 0, na MESMA área da entrega na cidade
                         (seu município + as cidades declaradas). -->
                    <div class="grupo-campo-titulo">Retirada no local</div>
                    <n-checkbox v-model:checked="entregaForm.retirada" data-test="entrega-retirada" @update:checked="onRetirada">
                        Aceito retirada no local (o comprador busca no meu endereço)
                    </n-checkbox>
                    <p v-if="entregaForm.retirada" class="campo-explicacao">
                        Sem frete, para compradores do seu município e das cidades que
                        você atende. Seu endereço aparece para o comprador na hora de
                        escolher a entrega.
                    </p>
                </n-space>
            </n-card>
        </div>

        <!--
          ── Dados financeiros ──
          O que você precisa para RECEBER. Sem "Comissão do grupo": a divisão
          por comissão é do grupo, não de uma pessoa.
        -->
        <div class='container'>
            <h2 class="subtitulo">Dados financeiros</h2>
        </div>
        <div class='container'>
            <n-card class="perfil-card" size="small">
                <n-space vertical size="medium">
                    <!--
                      Ser vendedor é a aprovação da moderação (Tier 0), não um
                      campo: ligar abre o pedido; já aprovado, o switch fica
                      travado — quem revoga é a moderação.
                    -->
                    <div class="vendedor-toggle">
                        <n-switch
                            :value="vendedorAprovado"
                            :disabled="vendedorAprovado || vendedorPendente || vendedorInscricaoFechada"
                            data-test="vendedor-switch"
                            @update:value="onToggleVendedor"
                        >
                            <template #checked>Vendedor</template>
                            <template #unchecked>Não vendedor</template>
                        </n-switch>
                        <n-tag v-if="vendedorInscricaoFechada" size="small" data-test="vendedor-inscricao-fechada">fase de teste</n-tag>
                        <n-tag v-else-if="vendedorPendente" type="warning" size="small">em análise</n-tag>
                        <n-tag v-else-if="vendedorFaltaDocumento" type="warning" size="small">falta um documento</n-tag>
                        <n-tag v-else-if="vendedorRecusado" type="error" size="small">
                            {{ vendedorSolicitacao?.status === 'revogada' ? 'revogado' : 'recusado' }}
                        </n-tag>
                    </div>
                    <p class="campo-explicacao" style="text-align: center;">
                        {{ vendedorStatusTexto }}
                    </p>

                    <!-- Dados financeiros (2026-10-10): o CPF grava quando fica
                         válido (11 dígitos certos); o tipo de chave, ao escolher.
                         CPF e chave PIX têm botão "Salvar" (2026-10-25) — sem ele,
                         a chave só gravava no Enter e quem não sabia perdia o que
                         digitou. Enter continua valendo. -->
                    <n-form-item label="CPF" :show-feedback="false">
                        <div class="campo-com-salvar">
                            <!-- Máscara 000.000.000-00 enquanto digita (InputCpf). -->
                            <InputCpf
                                v-model:value="recebForm.cpf"
                                data-test="receb-cpf"
                                :disabled="cpfTravado"
                                @update:value="onCpfInput"
                                @keydown.enter.prevent="salvarCpf"
                            />
                            <n-button v-if="!cpfTravado" strong size="small" type="primary" :disabled="somenteDigitos(recebForm.cpf) === cpfSalvo" data-test="receb-cpf-salvar" @click="salvarCpf">Salvar</n-button>
                        </div>
                    </n-form-item>
                    <p v-if="cpfErro" class="campo-explicacao campo-erro" data-test="receb-cpf-erro">{{ cpfErro }}</p>
                    <!-- D106: com venda em análise ou aprovada, o CPF só muda por
                         pedido à moderação — o bloco abaixo trava o campo e
                         oferece o pedido de correção. -->
                    <CpfCorrecao @travado="(v: boolean) => { cpfTravado = v }" />
                    <n-form-item label="Tipo de chave PIX" :show-feedback="false">
                        <!-- Tipo e chave gravam juntos no "Salvar" da chave. -->
                        <n-select
                            v-model:value="recebForm.pix_key_type"
                            :options="pixTypeOptions"
                            placeholder="Selecione o tipo"
                            clearable
                            data-test="pix-tipo"
                        />
                    </n-form-item>
                    <n-form-item label="Chave PIX" :show-feedback="false">
                        <div class="campo-com-salvar">
                            <!-- CPF, CNPJ e telefone: teclado numérico e máscara
                                 conforme o tipo escolhido (InputChavePix). -->
                            <InputChavePix
                                v-model:value="recebForm.pix_key"
                                :tipo="recebForm.pix_key_type"
                                placeholder="A chave que recebe suas vendas"
                                data-test="receb-pix-key"
                                @keydown.enter.prevent="salvarPixKey"
                            />
                            <n-button strong size="small" type="primary" :disabled="!pixMudou" data-test="receb-pix-key-salvar" @click="salvarPixKey">Salvar</n-button>
                        </div>
                    </n-form-item>
                </n-space>
            </n-card>
        </div>

        <!--
          ── Cadastro fiscal ──
          "Qual destes você tem?" — deriva o perfil fiscal e decide quando a
          nota é exigida no pedido. Exigido para pedir autorização de vendedor,
          anunciar, cadastrar Pix e Correios. Banner de grace para vendedor
          aprovado antes do cadastro existir.
        -->
        <div class='container'>
            <h2 class="subtitulo">Cadastro fiscal</h2>
        </div>
        <div class='container'>
            <n-card class="perfil-card" size="small">
                <n-alert
                    v-if="vendedorAprovado && cadastroFiscal && !cadastroFiscal.respondido"
                    type="warning"
                    :show-icon="false"
                    style="margin-bottom: 10px;"
                >
                    <!-- O que a pessoa precisa saber: o que falta, o que isso trava e
                         até quando (grace). Sem jargão ("cadastro fiscal" sozinho não
                         diz nada) e sem listar travas que não existem. -->
                    <strong>Falta uma resposta: qual documento você tem?</strong>
                    Sem ela, você não consegue publicar anúncio novo nem ligar o despacho por transportadora.
                    <template v-if="graceAteTexto">
                        Seus anúncios atuais continuam no ar e você tem até <strong>{{ graceAteTexto }}</strong> para responder.
                    </template>
                    <template v-else>
                        É só marcar uma das opções abaixo — "Nenhum" também vale.
                    </template>
                </n-alert>
                <div class="grupo-campo-titulo sem-topo">Qual destes você tem?</div>
                <CadastroFiscalForm
                    endpoint="/auth/perfil/cadastro-fiscal"
                    :inicial="cadastroFiscal"
                    :cpf="cpfSalvo"
                    @salvo="onCadastroFiscalSalvo"
                />
            </n-card>
        </div>

        <!--
          ── Mensalidade (D93, 2026-11-18) ──
          O que quem vende em nome próprio paga para usar a Feirinha: situação,
          Pix e envio do comprovante. Quem só compra vê só o aviso do mês de teste.
        -->
        <div class='container'>
            <h2 class="subtitulo">Mensalidade</h2>
        </div>
        <div class='container'>
            <MensalidadeCaixa class="perfil-card" />
        </div>

        <!--
          ── Notificações (2026-11-23) ──
          Liga e desliga os avisos (push) neste aparelho.
        -->
        <div class='container'>
            <h2 class="subtitulo">Notificações</h2>
        </div>
        <div class='container'>
            <NotificacoesConfig />
        </div>

        <div class='container'>
            <h2 class="subtitulo">Alterar Senha</h2>
        </div>
        <div class='container'>
            <n-card class="senha-card" size="small">
                <n-form
                    ref="passwordFormRef"
                    :model="passwordData"
                    :rules="passwordRules"
                    label-placement="top"
                    @submit.prevent="handleChangePassword"
                >
                    <n-form-item label="Senha atual" path="senhaAtual">
                        <n-input
                            v-model:value="passwordData.senhaAtual"
                            type="password"
                            show-password-on="click"
                            placeholder="Digite sua senha atual"
                            :maxlength="128"
                            :disabled="passwordSaving"
                        />
                    </n-form-item>
                    <n-form-item label="Nova senha" path="novaSenha">
                        <n-input
                            v-model:value="passwordData.novaSenha"
                            type="password"
                            show-password-on="click"
                            placeholder="Mínimo 8 caracteres, com maiúscula, minúscula, número e símbolo"
                            :maxlength="128"
                            :disabled="passwordSaving"
                        />
                    </n-form-item>
                    <n-form-item label="Confirme a nova senha" path="confirmarNovaSenha">
                        <n-input
                            v-model:value="passwordData.confirmarNovaSenha"
                            type="password"
                            show-password-on="click"
                            placeholder="Repita a nova senha"
                            :maxlength="128"
                            :disabled="passwordSaving"
                            @keyup.enter="handleChangePassword"
                        />
                    </n-form-item>
                    <n-space justify="center">
                        <n-button
                            type="primary"
                            :loading="passwordSaving"
                            :disabled="!passwordFormFilled"
                            @click="handleChangePassword"
                        >
                            Alterar senha
                        </n-button>
                    </n-space>
                </n-form>
            </n-card>
        </div>

        <!-- ── Autenticação em dois fatores ── -->
        <div class='container'>
            <h2 class="subtitulo">Autenticação em dois fatores (2FA)</h2>
        </div>

        <!-- Mobile (celular) 2FA card -->
        <div class='container'>
            <n-card class="twofa-card" size="small">
                <template #header>2FA via celular (aplicativo autenticador)</template>
                <n-spin v-if="statusLoading" />

                <template v-else>
                    <n-space class="twofa-status-row" vertical align="center" justify="center" style="gap: 12px;">
                        <n-space class="twofa-status-info" align="center" justify="center">
                            <n-tag :type="mobileEnabled ? 'success' : 'warning'" size="large">
                                {{ mobileEnabled ? '2FA via celular ativado' : '2FA via celular desativado' }}
                            </n-tag>
                            <!-- Exigência ligada por quem concedeu acesso administrativo
                                 (mobile_required): o login só aceita o aplicativo. -->
                            <n-tag v-if="mobileRequired" type="error" size="small" round data-test="twofa-obrigatorio">
                                obrigatório para a sua conta
                            </n-tag>
                            <n-text v-if="mobileEnabled" depth="3">
                                {{ backupCodesRemaining }} código(s) de backup restante(s)
                            </n-text>
                        </n-space>
                        <n-space class="twofa-status-actions" justify="center">
                            <n-button
                                v-if="!mobileEnabled"
                                type="primary"
                                size="small"
                                :loading="actionLoading"
                                @click="startSetup"
                            >
                                Ativar 2FA via celular
                            </n-button>
                            <template v-else>
                                <n-button
                                    size="small"
                                    :loading="actionLoading"
                                    @click="startRegenBackup"
                                >
                                    Gerar novos códigos de backup
                                </n-button>
                                <n-button
                                    type="error"
                                    size="small"
                                    :loading="actionLoading"
                                    @click="startDisable"
                                >
                                    Desativar 2FA via celular
                                </n-button>
                            </template>
                        </n-space>
                    </n-space>

                    <n-alert v-if="mobileRequired" type="warning" style="margin-top: 14px" :show-icon="false" data-test="twofa-obrigatorio-aviso">
                        <n-text>
                            Sua conta tem acesso administrativo, por isso o aplicativo autenticador é
                            <strong>obrigatório</strong>: é o único segundo fator que o login aceita. O código
                            por e-mail não vale para esta conta, mesmo que esteja ativado abaixo.
                        </n-text>
                    </n-alert>
                    <n-alert v-if="mobileEnabled" type="info" style="margin-top: 14px" :show-icon="false">
                        <n-text>
                            O 2FA via celular protege sua conta mesmo que sua senha seja comprometida.
                            Guarde seus códigos de backup em local seguro — eles permitem acesso de emergência caso perca o dispositivo autenticador.
                        </n-text>
                    </n-alert>
                </template>
            </n-card>
        </div>

        <!-- Email 2FA card — `margin-top` adds extra breathing room above so
             this card reads as a sibling option to the celular 2FA card above
             it, not a continuation of it. (The `.container`'s own
             `margin-bottom` already gives a small gap, but the two cards belong
             to the same "Autenticação em dois fatores" section heading, so a
             larger break makes the separation visible.) -->
        <div class='container' style="margin-top: 1.5rem;">
            <n-card class="twofa-card" size="small">
                <template #header>2FA via email</template>
                <n-spin v-if="statusLoading" />

                <template v-else>
                    <n-space class="twofa-status-row" vertical align="center" justify="center" style="gap: 12px;">
                        <n-space class="twofa-status-info" align="center" justify="center">
                            <n-tag :type="emailEnabled ? 'success' : 'warning'" size="large">
                                {{ emailEnabled ? '2FA via email ativado' : '2FA via email desativado' }}
                            </n-tag>
                        </n-space>
                        <n-space class="twofa-status-actions" justify="center">
                            <n-button
                                v-if="!emailEnabled"
                                type="primary"
                                size="small"
                                :loading="emailActionLoading"
                                @click="startEnableEmail"
                            >
                                Ativar 2FA via email
                            </n-button>
                            <n-button
                                v-else
                                type="error"
                                size="small"
                                :loading="emailActionLoading"
                                @click="startDisableEmail"
                            >
                                Desativar 2FA via email
                            </n-button>
                        </n-space>
                    </n-space>

                    <!-- Com o aplicativo obrigatório, o servidor tira o e-mail da lista de
                         métodos do login (metodosDeSegundoFator). A configuração fica
                         guardada; dizer isso aqui evita "ativei e o login não oferece". -->
                    <n-alert v-if="emailEnabled && mobileRequired" type="warning" style="margin-top: 14px" :show-icon="false" data-test="twofa-email-suspenso">
                        <n-text>
                            Enquanto o aplicativo autenticador for obrigatório para a sua conta, o código por
                            e-mail fica <strong>desativado no login</strong>. A configuração continua guardada e
                            volta a valer se a exigência for retirada.
                        </n-text>
                    </n-alert>
                    <n-alert v-else-if="emailEnabled" type="info" style="margin-top: 14px" :show-icon="false">
                        <n-text>
                            A cada login será enviado um código de verificação para o seu email cadastrado.
                        </n-text>
                    </n-alert>
                    <n-alert v-else type="default" style="margin-top: 14px" :show-icon="false">
                        <n-text depth="3">
                            Ao ativar, um código será enviado ao seu email em cada login. Não é necessário aplicativo autenticador.
                        </n-text>
                    </n-alert>
                </template>
            </n-card>
        </div>

        <!-- ── Modal: Confirmar senha antes de ativar 2FA ── -->
        <n-modal v-model:show="showSetupPasswordModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Confirmar identidade" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-text depth="3">Confirme sua senha para começar a configuração do 2FA.</n-text>
                    <n-form ref="setupPasswordFormRef" :model="setupPasswordData" :rules="setupPasswordRules" @submit.prevent="confirmSetupPassword">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="setupPasswordData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                                @keyup.enter="confirmSetupPassword"
                            />
                        </n-form-item>
                    </n-form>
                    <n-alert v-if="setupPasswordError" type="error" :title="setupPasswordError" closable @close="setupPasswordError = null" />
                    <n-space justify="end">
                        <n-button :disabled="setupPasswordLoading" @click="showSetupPasswordModal = false; setupPasswordData.senha = ''; setupPasswordError = null">Cancelar</n-button>
                        <n-button type="primary" :loading="setupPasswordLoading" @click="confirmSetupPassword">Continuar</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Ativar 2FA — passo 1: QR code ── -->
        <n-modal v-model:show="showSetupModal" :mask-closable="false" :closable="false">
            <n-card style="width: 480px" title="Ativar autenticação em dois fatores" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-spin v-if="setupLoading" style="display: flex; justify-content: center; padding: 24px;" />

                <template v-else-if="setupStep === 'qr'">
                    <n-space vertical size="large">
                        <n-text>
                            Escaneie o QR code abaixo com o seu aplicativo autenticador
                            (Google Authenticator, Authy, etc.).
                        </n-text>

                        <div style="display: flex; justify-content: center;">
                            <img :src="qrCodeUrl" alt="QR Code 2FA" style="width: 200px; height: 200px; border-radius: 8px;" />
                        </div>

                        <n-collapse>
                            <n-collapse-item title="Não consigo escanear o QR code">
                                <n-text depth="3" style="word-break: break-all; font-family: monospace;">
                                    {{ twoFASecret }}
                                </n-text>
                                <br />
                                <n-text depth="3">Insira esta chave manualmente no seu aplicativo.</n-text>
                            </n-collapse-item>
                        </n-collapse>

                        <n-space justify="end">
                            <n-button :disabled="setupLoading" @click="cancelSetup">Cancelar</n-button>
                            <n-button type="primary" @click="setupStep = 'verify'">
                                Já escaneei — verificar código
                            </n-button>
                        </n-space>
                    </n-space>
                </template>

                <template v-else-if="setupStep === 'verify'">
                    <n-space vertical size="large">
                        <n-text>
                            Digite o código de 6 dígitos exibido no seu aplicativo para confirmar que o 2FA foi configurado corretamente.
                        </n-text>
                        <n-form ref="verifyFormRef" :model="verifyData" :rules="codeRules" @submit.prevent="confirmSetup">
                            <n-form-item label="Código do aplicativo" path="code">
                                <n-input
                                    v-model:value="verifyData.code"
                                    placeholder="000000"
                                    maxlength="6"
                                    @keyup.enter="confirmSetup"
                                />
                            </n-form-item>
                        </n-form>
                        <n-alert v-if="setupError" type="error" :title="setupError" closable @close="setupError = null" />
                        <n-space justify="end">
                            <n-button @click="setupStep = 'qr'">Voltar</n-button>
                            <n-button type="primary" :loading="setupLoading" @click="confirmSetup">Ativar 2FA</n-button>
                        </n-space>
                    </n-space>
                </template>

                <template v-else-if="setupStep === 'done'">
                    <n-space vertical size="large">
                        <n-result status="success" title="2FA ativado com sucesso!" />

                        <n-alert type="warning" title="Salve seus códigos de backup agora">
                            <n-text>
                                Se você perder acesso ao seu aplicativo autenticador, precisará desses códigos para entrar na sua conta.
                                Guarde-os em local seguro — eles <n-text strong>não serão exibidos novamente</n-text>.
                            </n-text>
                        </n-alert>

                        <n-card size="small" style="background: #1a1a2e;">
                            <n-grid :cols="2" :x-gap="8" :y-gap="4">
                                <n-gi v-for="code in setupBackupCodes" :key="code">
                                    <n-text style="font-family: monospace; font-size: 0.9rem;">{{ code }}</n-text>
                                </n-gi>
                            </n-grid>
                        </n-card>

                        <n-button block @click="copyBackupCodes">
                            Copiar códigos de backup
                        </n-button>

                        <n-space justify="end">
                            <n-button type="primary" @click="closeSetup">Já salvei meus códigos — fechar</n-button>
                        </n-space>
                    </n-space>
                </template>
            </n-card>
        </n-modal>

        <!-- ── Modal: Desativar 2FA ── -->
        <n-modal v-model:show="showDisableModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Desativar autenticação em dois fatores" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" title="Atenção">
                        Desativar o 2FA reduz a segurança da sua conta.
                        Confirme sua senha e o código do aplicativo para continuar.
                    </n-alert>
                    <!-- 2026-10-13: senha E código. A senha prova quem está logado;
                         o código prova que a pessoa ainda tem o aparelho. -->
                    <n-form ref="disableFormRef" :model="disableData" :rules="disableRules" @submit.prevent="confirmDisable">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="disableData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                            />
                        </n-form-item>
                        <n-form-item label="Código do aplicativo ou código de backup" path="codigo">
                            <n-input
                                v-model:value="disableData.codigo"
                                placeholder="000000 ou XXXXXXXX"
                                maxlength="8"
                                @keyup.enter="confirmDisable"
                            />
                        </n-form-item>
                    </n-form>
                    <n-alert v-if="disableError" type="error" :title="disableError" closable @close="disableError = null" />
                    <n-space justify="end">
                        <n-button :disabled="disableLoading" @click="showDisableModal = false; disableData.senha = ''; disableData.codigo = ''; disableError = null">Cancelar</n-button>
                        <n-button type="error" :loading="disableLoading" @click="confirmDisable">Desativar 2FA</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Confirmar ativação de email 2FA ── -->
        <n-modal v-model:show="showEnableEmailModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Ativar 2FA via email" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-text depth="3">
                        Ao ativar, um código de verificação será enviado ao seu email em cada login.
                        Você não precisará de um aplicativo autenticador.
                    </n-text>
                    <n-alert v-if="enableEmailError" type="error" :title="enableEmailError" closable @close="enableEmailError = null" />
                    <n-space justify="end">
                        <n-button :disabled="emailActionLoading" @click="showEnableEmailModal = false; enableEmailError = null">Cancelar</n-button>
                        <n-button type="primary" :loading="emailActionLoading" @click="confirmEnableEmail">Ativar 2FA via email</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Desativar email 2FA (confirmação de senha) ── -->
        <n-modal v-model:show="showDisableEmailModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Desativar 2FA via email" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" title="Atenção">
                        Desativar o 2FA por email reduz a segurança da sua conta.
                        Confirme sua senha e o código que acabamos de enviar ao seu email.
                    </n-alert>
                    <!-- 2026-10-13: senha E o código enviado ao e-mail ao abrir este
                         modal (prova de que a pessoa ainda lê a caixa protegida). -->
                    <n-alert v-if="disableEmailOtpEnviado" type="success" :show-icon="false">
                        Um código de 6 dígitos foi enviado para o email da sua conta. Ele expira em 10 minutos.
                    </n-alert>
                    <n-form ref="disableEmailFormRef" :model="disableEmailData" :rules="disableEmailRules" @submit.prevent="confirmDisableEmail">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="disableEmailData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                            />
                        </n-form-item>
                        <n-form-item label="Código recebido por email" path="codigo">
                            <n-input
                                v-model:value="disableEmailData.codigo"
                                placeholder="000000"
                                maxlength="6"
                                @keyup.enter="confirmDisableEmail"
                            />
                        </n-form-item>
                    </n-form>
                    <n-button text size="small" :loading="disableEmailOtpEnviando" @click="enviarOtpDesativarEmail">
                        Reenviar código
                    </n-button>
                    <n-alert v-if="disableEmailError" type="error" :title="disableEmailError" closable @close="disableEmailError = null" />
                    <n-space justify="end">
                        <n-button :disabled="emailActionLoading" @click="showDisableEmailModal = false; disableEmailData.senha = ''; disableEmailData.codigo = ''; disableEmailError = null">Cancelar</n-button>
                        <n-button type="error" :loading="emailActionLoading" @click="confirmDisableEmail">Desativar 2FA via email</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Confirmar senha para novos códigos de backup ── -->
        <n-modal v-model:show="showBackupConfirmModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Confirmar identidade" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" :show-icon="true">
                        Gerar novos códigos <n-text strong>invalida todos os códigos anteriores</n-text>.
                        Confirme sua senha e o código do aplicativo para continuar.
                    </n-alert>
                    <n-form ref="regenFormRef" :model="regenData" :rules="regenRules" @submit.prevent="confirmRegen">
                        <n-form-item label="Sua senha" path="senha">
                            <n-input
                                v-model:value="regenData.senha"
                                type="password"
                                show-password-on="click"
                                placeholder="Digite sua senha atual"
                            />
                        </n-form-item>
                        <!-- Senha + código (2026-10-21): códigos novos valem tanto
                             quanto o aparelho; só a senha deixava uma sessão
                             roubada trocar todos. -->
                        <n-form-item label="Código do aplicativo" path="codigo">
                            <n-input
                                v-model:value="regenData.codigo"
                                placeholder="6 dígitos do app (ou um código de backup)"
                                :maxlength="16"
                                @keyup.enter="confirmRegen"
                            />
                        </n-form-item>
                    </n-form>
                    <n-alert v-if="regenError" type="error" :title="regenError" closable @close="regenError = null" />
                    <n-space justify="end">
                        <n-button :disabled="regenLoading" @click="showBackupConfirmModal = false; regenData.senha = ''; regenData.codigo = ''; regenError = null">Cancelar</n-button>
                        <n-button type="primary" :loading="regenLoading" @click="confirmRegen">Gerar novos códigos</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Modal: Novos códigos de backup ── -->
        <n-modal v-model:show="showBackupModal" :mask-closable="false" :closable="false">
            <n-card style="width: 440px" title="Novos códigos de backup" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-alert type="warning" title="Os códigos anteriores foram invalidados">
                        Guarde estes novos códigos em local seguro.
                        Eles <n-text strong>não serão exibidos novamente</n-text>.
                    </n-alert>
                    <n-card size="small" style="background: #1a1a2e;">
                        <n-grid :cols="2" :x-gap="8" :y-gap="4">
                            <n-gi v-for="code in newBackupCodes" :key="code">
                                <n-text style="font-family: monospace; font-size: 0.9rem;">{{ code }}</n-text>
                            </n-gi>
                        </n-grid>
                    </n-card>
                    <n-button block @click="copyNewBackupCodes">Copiar códigos</n-button>
                    <n-space justify="end">
                        <n-button type="primary" @click="showBackupModal = false; refreshStatus()">Fechar</n-button>
                    </n-space>
                </n-space>
            </n-card>
        </n-modal>

        <!-- ── Termos de Uso e Política de Privacidade ── -->
        <div class='container'>
            <h2 class="subtitulo">Termos de Uso e Política de Privacidade</h2>
        </div>

        <div class='container'>
            <n-card class="terms-card" size="small">
                <n-spin v-if="termsLoading" />

                <template v-else>
                    <!-- Leitura + situação. O aceite em si acontece no portão
                         (/termos), um clique para os dois documentos; aqui só
                         aparece o botão se uma versão nova ficou pendente.
                         Não há "revogar": quem não quer mais os termos apaga a
                         conta (seção "Meus dados", abaixo). -->
                    <!-- Um botão por documento; o texto abre em tela inteira
                         (sem scroll dentro de scroll). -->
                    <div class="docs-legais">
                        <DocumentoLegalBotao titulo="Termos de Uso" :texto="termos?.text ?? null" :aceito="termosSignedActive" />
                        <DocumentoLegalBotao titulo="Política de Privacidade" :texto="politica?.text ?? null" :aceito="politicaSignedActive" />
                    </div>

                    <n-space v-if="aceitePendente" justify="center" style="margin-top: 12px;">
                        <n-button type="primary" :loading="termsActionLoading" @click="handleAceitarDocumentos">
                            {{ rotuloAceitePerfil }}
                        </n-button>
                    </n-space>
                </template>
            </n-card>
        </div>

        <!-- ── Histórico recuperado de uma conta apagada (D57) — só aparece se a
             moderação vinculou, depois do documento de identidade. -->
        <template v-if="contaAnterior">
            <div class='container'>
                <h2 class="subtitulo">Conta anterior</h2>
            </div>
            <div class='container'>
                <n-card class="perfil-card" size="small" data-test="conta-anterior">
                    <p style="margin: 0 0 8px 0; font-size: 13px; line-height: 1.6;">
                        A moderação ligou esta conta à sua conta apagada em
                        {{ fmtData(contaAnterior.apagada_em) }} (vínculo feito em {{ fmtData(contaAnterior.vinculada_em) }}).
                        O que foi guardado por obrigação legal voltou a ser seu:
                    </p>
                    <ul style="margin: 0 0 8px 18px; font-size: 13px; line-height: 1.6;">
                        <li>{{ contaAnterior.cadastro_fiscal_historico.length }} registro(s) de cadastro fiscal</li>
                        <li>{{ contaAnterior.compras.length }} compra(s) e {{ contaAnterior.vendas.length }} venda(s)</li>
                    </ul>
                    <p style="margin: 0; font-size: 13px; line-height: 1.6;">
                        O detalhe completo vem em "Baixar meus dados", logo abaixo.
                    </p>
                </n-card>
            </div>
        </template>

        <!-- ── Meus dados: cópia dos dados pessoais (LGPD art. 18) ── -->
        <div class='container'>
            <h2 class="subtitulo">Baixar meus dados</h2>
        </div>
        <div class='container'>
            <n-card class="perfil-card" size="small">
                <p style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.6;">
                    Gera um arquivo com uma cópia dos seus dados pessoais guardados
                    aqui — conta, contatos, endereços, aceites, grupos, produção,
                    finanças pessoais, compras, vendas, mensagens que você enviou e
                    o histórico de acessos. É o seu direito de acesso e portabilidade
                    previsto na LGPD. Senhas e códigos de segurança não vão no arquivo.
                </p>
                <!-- Mesmo desenho dos botões "Ativar 2FA" acima (primary, small). -->
                <n-space justify="center">
                    <n-button type="primary" size="small" :loading="baixandoDados" @click="baixarMeusDados">
                        Baixar meus dados
                    </n-button>
                </n-space>
            </n-card>
        </div>

        <!-- ── Zona de perigo: apagar a própria conta (LGPD) ── -->
        <div class='container'>
            <h2 class="subtitulo">Apagar minha conta</h2>
        </div>
        <div class='container'>
            <n-card class="perfil-card" size="small">
                <p style="margin: 0 0 12px 0; font-size: 13px; line-height: 1.6;">
                    Pede o apagamento da sua conta. Na hora, você é desconectada de
                    todos os aparelhos e seus anúncios saem da vitrine. O apagamento
                    acontece <strong>30 dias depois</strong>: até lá, se mudar de ideia,
                    basta entrar de novo e escolher "Manter minha conta". Depois do
                    prazo, nome, e-mail, contatos, endereços, documentos enviados e
                    chave Pix são apagados de vez. Dados fiscais ficam guardados por
                    6 anos e registros de acesso por 2 anos, por obrigação legal,
                    como explica a Política de Privacidade.
                </p>
                <n-space justify="center">
                    <n-button type="error" :loading="apagandoConta" @click="showApagarConta = true">
                        Apagar minha conta
                    </n-button>
                </n-space>
            </n-card>
        </div>

        <!-- Confirmação de apagamento — digitar APAGAR evita toque acidental. -->
        <n-modal
            v-model:show="showApagarConta"
            preset="card"
            title="Apagar minha conta"
            :mask-closable="false"
            :closable="!apagandoConta"
            style="max-width: 440px;"
        >
            <n-alert type="error" :show-icon="false" style="margin-bottom: 12px;">
                Sua conta será desconectada agora e apagada em 30 dias. Para desistir
                dentro desse prazo, entre de novo e escolha "Manter minha conta".
            </n-alert>
            <p style="margin: 0 0 8px 0; font-size: 13px;">
                Para confirmar, digite <strong>APAGAR</strong> abaixo e a sua senha.
            </p>
            <n-input v-model:value="confirmacaoApagar" placeholder="APAGAR" :disabled="apagandoConta" />
            <!-- Senha (2026-10-21): prova que é a dona, não só alguém com a
                 sessão aberta. Quem entrou só pelo Google não tem senha e o
                 servidor dispensa o campo. -->
            <n-input
                v-model:value="senhaApagar"
                type="password"
                show-password-on="click"
                placeholder="Sua senha (quem entra só pelo Google deixa em branco)"
                :disabled="apagandoConta"
                style="margin-top: 8px;"
            />
            <template #footer>
                <n-space justify="end">
                    <n-button :disabled="apagandoConta" @click="showApagarConta = false">Cancelar</n-button>
                    <n-button
                        type="error"
                        :loading="apagandoConta"
                        :disabled="confirmacaoApagar.trim().toUpperCase() !== 'APAGAR'"
                        @click="apagarMinhaConta"
                    >
                        Pedir o apagamento
                    </n-button>
                </n-space>
            </template>
        </n-modal>

        </template>

        <!-- Pedido de autorização de vendedor (Tier 0) — mesmo fluxo do Mercado. -->
        <VendedorOnboarding v-model:show="showVendedorAutorizacao" @liberado="carregarTierVendedor" />
    </n-dialog-provider>
</template>

<script setup lang="ts">
import { NOME_DA_FEIRINHA } from '../utils/nomeDaFeirinha'
import { ENDERECO_DO_SITE } from '../utils/enderecoDoSite'
import { ref, computed, watch, onMounted, nextTick } from 'vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import { persistRef } from '../utils/persistState'
import { useMessage } from 'naive-ui'
import { useRouter, useRoute } from 'vue-router'
import type { FormInst, FormRules } from 'naive-ui'
import { useAuthStore } from '../stores/AuthStore'
import { grupoContexto } from '../stores/GrupoContexto'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import { api, getDeviceInfo } from '../utils/api'
import { federacao, carregarRecursos } from '../utils/recursos'
void carregarRecursos()
// MeusGrupos lives in its own file but is hosted here as a sub-tab so the
// "Perfil" top-tab in TopMenu covers both this view *and* the user's
// groups list. Vue Router reuses AtualizarPerfil across `/perfil` and
// `/grupos`, so this child mounts/unmounts only when the user flips tabs.
import MeusGrupos from './MeusGrupos.vue'
// "Meu perfil": a vitrine pública embutida (recebe o @ por prop em vez de ler
// a rota), para a pessoa ver o que o comprador vê sem sair da aba Perfil.
import UserProfile from './UserProfile.vue'
import MelhorEnvioConta from '../components/MelhorEnvioConta.vue'
import DocumentoLegalBotao from '../components/DocumentoLegalBotao.vue'
import MensalidadeCaixa from '../components/MensalidadeCaixa.vue'
import NotificacoesConfig from '../components/NotificacoesConfig.vue'
import PerfilHeader from '../components/PerfilHeader.vue'
import TituloSticky from '../components/TituloSticky.vue'
import EntregaCidadesPicker, { type EntregaCidade } from '../components/EntregaCidadesPicker.vue'
import InputDecimalMascara from '../components/InputDecimalMascara.vue'
import DeliveryPorKm from '../components/DeliveryPorKm.vue'
import CpfCorrecao from '../components/CpfCorrecao.vue'
import InputCpf from '../components/InputCpf.vue'
import InputChavePix from '../components/InputChavePix.vue'
import VendedorOnboarding from '../components/VendedorOnboarding.vue'
import CadastroFiscalForm, { type CadastroFiscalDto } from '../components/CadastroFiscalForm.vue'
import { isValidCpf, somenteDigitos } from '../utils/documentosFiscais'
import { useSubTabSwipe } from '../utils/useSubTabSwipe'
import { SUBABAS_PERFIL, type SubabaPerfil } from '../utils/subabas'
import { comprimirParaUpload } from '../utils/imageCompression'

const authStore = useAuthStore()
const message = useMessage()
const router = useRouter()
const route = useRoute()

// ── Baixar os próprios dados (LGPD art. 18 — acesso/portabilidade) ─────────
// GET /auth/me/dados responde um JSON como anexo; a rota é autenticada (cookie
// + x-device-info), então o download tem que passar pelo `api` e virar blob —
// um <a href> direto para a API não levaria os cabeçalhos.
const baixandoDados = ref(false)
async function baixarMeusDados() {
  if (baixandoDados.value) return
  baixandoDados.value = true
  try {
    const r = await api.get('/auth/me/dados')
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível gerar a cópia dos seus dados')
      return
    }
    const blob = await r.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `meus-dados-feirinha-${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(a)
    a.click()
    a.remove()
    // Revoga depois de o navegador ter iniciado o download.
    setTimeout(() => URL.revokeObjectURL(url), 30_000)
    message.success('Cópia dos seus dados gerada')
  } catch {
    message.error('Erro de conexão')
  } finally {
    baixandoDados.value = false
  }
}

// ── Apagar a própria conta (LGPD) ──────────────────────────────────────────
// DELETE /auth/me apaga os dados pessoais e anonimiza a conta no servidor; aqui
// só confirmamos, disparamos e deslogamos. Exige digitar "APAGAR" (guarda no
// template) para não apagar por toque acidental.
const showApagarConta = ref(false)
const confirmacaoApagar = ref('')
const senhaApagar = ref('')
const apagandoConta = ref(false)
async function apagarMinhaConta() {
  if (confirmacaoApagar.value.trim().toUpperCase() !== 'APAGAR') return
  apagandoConta.value = true
  try {
    const r = await api.delete('/auth/me', { body: JSON.stringify({ senha: senhaApagar.value }) })
    if (!r.ok) {
      const body = await r.json().catch(() => ({}))
      message.error(body?.error ?? 'Não foi possível apagar a conta')
      return
    }
    const body = await r.json().catch(() => ({}))
    message.success(body?.message ?? 'Pedido registrado. Sua conta será apagada em 30 dias.', { duration: 8000 })
    showApagarConta.value = false
    // A sessão já foi invalidada no servidor; limpa o estado local e vai ao login.
    await authStore.logout()
    router.replace('/login')
  } catch {
    message.error('Erro de conexão')
  } finally {
    apagandoConta.value = false
  }
}

// Bottom navbar — "Meu perfil" jumps to the owner's public storefront. Uses the
// *saved* slug (originalSlug); if none is set yet, nudge the user to set one.
// ── Sub-tab strip (teleported into TopMenu's icons row) ─────────────────────
// `route.name` is the source of truth — driven by router pushes from the
// tab @update:value handler below. Direct deep-links open with the correct
// sub-tab pre-selected because the computed reads from `route` reactively,
// same way MinhasPlantas's activeSubTab works.
const activeSubTab = computed<SubabaPerfil>(() => {
    // Lens: the personal cluster is redirected to the grupo (watch below);
    // while that happens, 'grupos' is the neutral answer.
    if (grupoContexto.value) return 'grupos'
    if (route.name === 'grupos' || route.name === 'atualizar-grupo') return 'grupos'
    if (route.name === 'meu-perfil') return 'meu-perfil'
    return 'perfil'
})
// O @ da vitrine: o que a sessão sabe, ou o que esta tela acabou de salvar
// (a sessão só refresca no próximo checkAuth).
const slugDaVitrine = computed(() => originalSlug.value || authStore.user?.username_slug || null)
/** Sem foto, nome nem descrição: a aba "Meu perfil" avisa que o perfil está vazio. */
const perfilVazio = computed(() => !profileLoading.value && !originalNome.value.trim() && !originalBio.value.trim() && !avatarUrl.value)

// Lens: in grupo context the personal perfil cluster (/meu-perfil, /perfil,
// /grupos) doesn't exist — the group is already "selected" by the lens.
// /meu-perfil and /perfil land on the grupo's profile (its storefront) and
// /grupos on the grupo's settings (AtualizarGrupo, whose top sub-tab strip
// is Produtos / Membros / Configurações). replace (not push) keeps Back from
// bouncing through the redirect.
watch(
    () => [grupoContexto.value?.id, route.name] as const,
    ([ctxId, name]) => {
        if (ctxId && (name === 'perfil' || name === 'meu-perfil')) {
            router.replace({ name: 'grupo-perfil', params: { grupoId: ctxId } })
        } else if (ctxId && name === 'grupos') {
            router.replace({ name: 'atualizar-grupo', params: { grupoId: ctxId } })
        }
    },
    { immediate: true },
)
function onSubTabChange(name: string | number) {
    const target = String(name) as SubabaPerfil
    if (target === activeSubTab.value) return
    router.push({ name: target })
}
// Sideways swipe between the three sub-tabs — same shape Mercado/MinhasPlantas
// use. Capture-phase listener so it pre-empts TopMenu's bubble-phase route
// swipe; `current` is read off `activeSubTab` so editing a single group
// (`atualizar-grupo`) is treated as the grupos sub-tab too.
useSubTabSwipe({
    // Sob a lente esta faixa não existe: o arrasto passa ao TopMenu (que
    // pousa na rota do grupo), em vez de andar por Grupos | Meu perfil.
    subViews: () => (grupoContexto.value ? [] : SUBABAS_PERFIL),
    current: () => activeSubTab.value,
    onChange: (next) => router.push({ name: next }),
})

// ── Profile (nome + slug) ────────────────────────────────────────────────────
const profileLoading = ref(true)
const nomeInput      = ref('')
const slugInput      = ref('')
const bioInput       = ref('')
const originalNome   = ref('')
const originalSlug   = ref('')
const originalBio    = ref('')
const nomeSaving     = ref(false)
const slugSaving     = ref(false)
const bioSaving      = ref(false)

// One flag for the identity header: any field mid-save disables its pencils.
const identidadeSaving = computed(() =>
  profileLoading.value || nomeSaving.value || slugSaving.value || bioSaving.value || avatarSaving.value
  || horariosSaving.value,
)

/**
 * Dispatch the header's inline edits to the per-field endpoints. Validation
 * that used to live in the buttons' `:disabled` computeds (nomeChanged etc.)
 * happens here instead, since the header has no always-visible inputs.
 */
function onSalvarIdentidade({ campo, valor }: { campo: 'nome' | 'slug' | 'bio'; valor: string }) {
  if (campo === 'nome') {
    const v = valor.trim()
    if (v === originalNome.value) return
    if (v.length < 2) { message.error('Nome deve ter ao menos 2 caracteres'); return }
    nomeInput.value = v
    void handleSaveNome()
  } else if (campo === 'slug') {
    const v = valor.trim().toLowerCase()
    if (v === originalSlug.value) return
    if (v.length < 2 || !/^[a-z0-9-]+$/.test(v)) {
      message.error('Slug inválido — apenas letras minúsculas, números e hifens (mínimo 2)')
      return
    }
    slugInput.value = v
    void handleSaveSlug()
  } else {
    const v = valor.trim()
    if (v === originalBio.value) return
    bioInput.value = v
    void handleSaveBio()
  }
}

// ── Horários (pedidos / entregas) ────────────────────────────────────────────
// 'Horário dos pedidos' is the weekly window (weekdays + hours) in which this
// seller's listings show in the feirinha (null = always visible); 'entregas'
// is informational. `dias` is 0 = domingo … 6 = sábado, null = every day.
interface JanelaHorario { inicio: string | null; fim: string | null; dias: number[] | null }
const horarioPedidos  = ref<JanelaHorario | null>(null)
const horarioEntregas = ref<JanelaHorario | null>(null)
const horariosSaving  = ref(false)

function parseJanela(inicio?: string | null, fim?: string | null, diasCsv?: string | null): JanelaHorario | null {
  const dias = diasCsv
    ? diasCsv.split(',').map(Number).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)
    : null
  const temHoras = !!(inicio && fim)
  if (!temHoras && !dias?.length) return null
  return { inicio: temHoras ? inicio! : null, fim: temHoras ? fim! : null, dias: dias?.length ? dias : null }
}

async function onSalvarHorario({ tipo, inicio, fim, dias }: { tipo: 'pedidos' | 'entregas'; inicio: string | null; fim: string | null; dias: number[] | null }) {
  horariosSaving.value = true
  try {
    const body = tipo === 'pedidos'
      ? { horario_pedidos_inicio: inicio, horario_pedidos_fim: fim, horario_pedidos_dias: dias }
      : { horario_entregas_inicio: inicio, horario_entregas_fim: fim, horario_entregas_dias: dias }
    const res = await api.put('/auth/profile/horarios', body)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao salvar horário'); return }
    horarioPedidos.value  = parseJanela(data.horario_pedidos_inicio, data.horario_pedidos_fim, data.horario_pedidos_dias)
    horarioEntregas.value = parseJanela(data.horario_entregas_inicio, data.horario_entregas_fim, data.horario_entregas_dias)
    message.success(inicio || dias ? 'Horário atualizado' : 'Horário removido')
  } catch {
    message.error('Erro de conexão')
  } finally {
    horariosSaving.value = false
  }
}

// ── Entrega e recebimento ────────────────────────────────────────────────────
// Os mesmos campos que o modal "Quero vender" edita, agora também como seções
// do perfil. Carregam de /auth/profile/full (já buscado por loadProfile) e
// gravam nos endpoints dedicados — recebimento e entrega são salvos separados
// porque o backend os valida separados.
const pixTypeOptions = [
  { label: 'CPF',         value: 'cpf' },
  { label: 'CNPJ',        value: 'cnpj' },
  { label: 'Email',       value: 'email' },
  { label: 'Telefone',    value: 'telefone' },
  { label: 'Aleatória',   value: 'aleatoria' },
]

const recebForm = ref({ cpf: '', pix_key: '', pix_key_type: null as string | null })

const entregaForm = ref({
  local_ativa: false,
  local_valor: 0 as number | null,
  correios: false,
  // Despacho com seguro (padrão ligado; só decide para quem vende sem nota).
  seguro: true,
  retirada: false,
  cidades: [] as EntregaCidade[],
})

// ── Cadastro fiscal ──────────────────────────────────────────────────────────
// Vem em /auth/profile/full (`cadastro_fiscal`); o form grava e devolve o
// DTO novo. O despacho só pede o cadastro respondido; quem vende só com CPF
// (nao_contribuinte) despacha com declaração de conteúdo e vê um aviso (D112).
const cadastroFiscal = ref<CadastroFiscalDto | null>(null)
const correiosBloqueado = computed(() => !cadastroFiscal.value || !cadastroFiscal.value.respondido)
const despachoSemNota = computed(() => cadastroFiscal.value?.perfil_fiscal === 'nao_contribuinte')
// Quem emite nota despacha sempre com seguro (regra do servidor: despachoLevaSeguro).
const seguroObrigatorio = computed(() => !!cadastroFiscal.value?.respondido && !despachoSemNota.value)
const graceAteTexto = computed(() => {
  const g = cadastroFiscal.value?.grace_ate
  return g ? new Date(g).toLocaleDateString('pt-BR') : null
})
function onCadastroFiscalSalvo(dto: CadastroFiscalDto) {
  cadastroFiscal.value = dto
}

// ── Vendedor (Tier 0) ────────────────────────────────────────────────────────
// Não há coluna a alternar: ser vendedor É a aprovação da moderação. O switch
// espelha a fila (`usuario_vendedor_autorizacao`) em vez de guardar estado:
//
//   sem pedido → desligado e clicável (ligar abre o formulário de solicitação)
//   pendente   → desligado e travado (a decisão é da moderação)
//   aprovada   → ligado e travado (revogar também é ato da moderação)
//   rejeitada  → desligado e clicável de novo, com o motivo à vista
//   revogada   → idem: a aprovação foi retirada, dá para pedir de novo
//
// Os nomes vêm do backend (ALL_STATUS em vendedorAutorizacaoService).
const vendedorAprovado = ref(false)
const vendedorSolicitacao = ref<{ status: string; rejection_reason: string | null; documento_pedido?: string | null } | null>(null)
// D95: a moderação pediu um documento; ligar o switch abre o formulário com a mensagem e o campo da foto.
const vendedorFaltaDocumento = computed(() => vendedorSolicitacao.value?.status === 'aguardando_documento')
const showVendedorAutorizacao = ref(false)
// Reload (F5 / pull-to-refresh) não fecha o onboarding de vendedor.
persistRef('perfil:vendedorOnboarding:show', showVendedorAutorizacao)

const vendedorPendente = computed(() => vendedorSolicitacao.value?.status === 'pendente')
// Teste fechado (D100): o servidor diz se a inscrição está aberta para esta
// conta. Fechada só vale para quem não está aprovado nem com pedido andando.
const vendedorTesteFechado = ref(false)
const vendedorInscricaoFechada = computed(
  () => vendedorTesteFechado.value && !vendedorAprovado.value && !vendedorPendente.value && !vendedorFaltaDocumento.value,
)
const vendedorRecusado = computed(
  () => vendedorSolicitacao.value?.status === 'rejeitada' || vendedorSolicitacao.value?.status === 'revogada',
)
const vendedorMotivoRecusa = computed(() => vendedorSolicitacao.value?.rejection_reason ?? null)

/** Frase de estado sob o switch — o que está acontecendo e o que fazer. */
const vendedorStatusTexto = computed(() => {
  if (vendedorAprovado.value) return 'Cadastro aprovado pela moderação.'
  if (vendedorInscricaoFechada.value) return `A ${NOME_DA_FEIRINHA} está em fase de teste: por enquanto só vende quem foi convidado. As inscrições para todo mundo ainda estão sem data marcada.`
  if (vendedorPendente.value) return 'Pedido em análise pela moderação. Você será avisado do resultado.'
  if (vendedorFaltaDocumento.value) return `A moderação pediu um documento: ${vendedorSolicitacao.value?.documento_pedido ?? 'veja a mensagem'}. Ligue para ler a mensagem e enviar a foto.`
  if (vendedorRecusado.value) {
    const revogada = vendedorSolicitacao.value?.status === 'revogada'
    const cabeca = revogada ? 'Autorização revogada' : 'Pedido recusado'
    return vendedorMotivoRecusa.value
      ? `${cabeca}: ${vendedorMotivoRecusa.value} Ligue para enviar de novo.`
      : `${cabeca}. Ligue para enviar de novo.`
  }
  return 'Vender exige aprovação da moderação. Ligue para enviar seu pedido.'
})

async function carregarTierVendedor() {
  try {
    const r = await api.get('/auth/vendedor/tier')
    if (r.ok) {
      const t = await r.json()
      vendedorAprovado.value = t?.anunciar?.requisitos?.aprovado_como_vendedor === true
      vendedorTesteFechado.value = t?.anunciar?.teste_fechado?.ativo === true && t?.anunciar?.teste_fechado?.inscricao_aberta !== true
      const sol = t?.anunciar?.solicitacao
      vendedorSolicitacao.value = sol
        ? { status: String(sol.status), rejection_reason: sol.rejection_reason ?? null }
        : null
    }
  } catch { /* sem tier: o switch fica desligado e abre o pedido ao ligar */ }
}

/** Ligar abre o pedido. Aprovado ou pendente, o switch está travado. */
function onToggleVendedor(v: boolean) {
  if (v) showVendedorAutorizacao.value = true
}

// ── Dados financeiros (2026-10-10) ──────────────────────────────────────────
// PUT /auth/profile/recebimento parcial, um campo por vez. O CPF grava quando
// fica válido (700 ms depois da última tecla), no Enter ou no botão; a chave
// PIX, texto livre, no Enter ou no botão "Salvar" (2026-10-25), junto com o
// tipo. Em falha o campo volta. cpfSalvo/pixKeySalva são
// refs para o botão saber se há algo a gravar.
const cpfSalvo = ref('')
const pixKeySalva = ref('')
const cpfErro = ref<string | null>(null)
/** D106: quem vende (em análise ou aprovada) não troca o CPF direto. */
const cpfTravado = ref(false)
async function gravarRecebimento(patch: Record<string, unknown>, reverter: () => void, okMsg: string): Promise<boolean> {
  try {
    const r = await api.put('/auth/profile/recebimento', patch)
    const data = await r.json().catch(() => ({}))
    if (!r.ok) { reverter(); message.error(data?.error ?? 'Falha ao salvar dados financeiros'); return false }
    message.success(okMsg)
    return true
  } catch { reverter(); message.error('Erro de conexão'); return false }
}
async function salvarCpf() {
  const d = somenteDigitos(recebForm.value.cpf)
  if (d && !isValidCpf(d)) { cpfErro.value = 'CPF inválido (confira os dígitos)'; return }
  cpfErro.value = null
  if (d === cpfSalvo.value) return
  const antes = cpfSalvo.value
  if (await gravarRecebimento({ cpf: d || null }, () => { recebForm.value.cpf = antes }, d ? 'CPF salvo' : 'CPF removido')) cpfSalvo.value = d
}
let cpfTimer: ReturnType<typeof setTimeout> | null = null
function onCpfInput() {
  cpfErro.value = null
  if (cpfTimer) clearTimeout(cpfTimer)
  cpfTimer = setTimeout(() => {
    cpfTimer = null
    const d = somenteDigitos(recebForm.value.cpf)
    if (d.length === 11) void salvarCpf()
  }, 700)
}
async function salvarPixKey() {
  const v = recebForm.value.pix_key.trim()
  if (!pixMudou.value) return
  const tipo = recebForm.value.pix_key_type || null
  const antes = { chave: pixKeySalva.value, tipo: pixTipoSalvo.value }
  const ok = await gravarRecebimento(
    { pix_key: v || null, pix_key_type: tipo },
    () => { recebForm.value.pix_key = antes.chave; recebForm.value.pix_key_type = antes.tipo },
    v ? 'Chave PIX salva' : 'Chave PIX removida',
  )
  if (ok) { pixKeySalva.value = v; pixTipoSalvo.value = tipo }
}

// Cidades de entrega gravam NA HORA (2026-10-10): marcar ou tirar uma tag já
// vai para o backend, num PUT /auth/profile/entrega parcial (o servidor
// substitui a lista inteira). Vai junto a taxa de entrega na cidade: o
// seletor só aparece com "Faço entrega na cidade" marcado, e se essa marca
// ainda não foi salva (taxa NULL no banco), depois do refresh a caixa volta
// desmarcada, o seletor some e a cidade gravada fica invisível — parecia
// que "não adicionou". Correios e retirada continuam no botão "Salvar
// entregas e retiradas". Em falha, a lista volta ao que estava.
// `sequencia` descarta a resposta de um PUT antigo que chegue depois de um
// mais novo (duas tags em sequência).
let sequenciaCidades = 0
async function onCidadesEntrega(cidades: EntregaCidade[]) {
  const anterior = entregaForm.value.cidades
  entregaForm.value.cidades = cidades
  const minha = ++sequenciaCidades
  try {
    const r = await api.put('/auth/profile/entrega', {
      entrega_cidades: cidades,
      entrega_local_valor: entregaForm.value.local_ativa ? (entregaForm.value.local_valor ?? 0) : null,
    })
    const data = await r.json().catch(() => ({}))
    if (minha !== sequenciaCidades) return
    if (!r.ok) {
      entregaForm.value.cidades = anterior
      message.error(data?.error ?? 'Falha ao salvar as cidades de entrega')
      return
    }
    if (Array.isArray(data.entrega_cidades)) entregaForm.value.cidades = data.entrega_cidades
    message.success(cidades.length ? 'Cidades de entrega salvas' : 'Entrega só no seu município')
  } catch {
    if (minha !== sequenciaCidades) return
    entregaForm.value.cidades = anterior
    message.error('Erro de conexão ao salvar as cidades')
  }
}

// ── Entrega: cada campo grava na hora (2026-10-10) ──────────────────────────
// Caixa marcada/desmarcada e taxa alterada vão para o PUT /auth/profile/entrega
// (parcial) sem botão — o mesmo que já valia para as cidades. Em falha o
// campo volta ao que estava. `sequenciaEntrega` descarta a resposta de um PUT
// antigo que chegue depois de um mais novo (duas mudanças em sequência).
let sequenciaEntrega = 0
async function gravarEntrega(patch: Record<string, unknown>, reverter: () => void, okMsg: string): Promise<boolean> {
  const minha = ++sequenciaEntrega
  try {
    const r = await api.put('/auth/profile/entrega', patch)
    const data = await r.json().catch(() => ({}))
    if (minha !== sequenciaEntrega) return false
    if (!r.ok) { reverter(); message.error(data?.error ?? 'Falha ao salvar entregas'); return false }
    message.success(okMsg)
    return true
  } catch {
    if (minha !== sequenciaEntrega) return false
    reverter(); message.error('Erro de conexão')
    return false
  }
}
// null = não faço entrega na cidade; 0 = faço de graça.
async function onLocalAtiva(v: boolean) {
  const taxa = entregaForm.value.local_valor ?? 0
  const ok = await gravarEntrega(
    { entrega_local_valor: v ? taxa : null },
    () => { entregaForm.value.local_ativa = !v },
    v ? 'Delivery ligado' : 'Delivery desligado',
  )
  if (ok && v) taxaSalva.value = taxa
}
// A taxa é digitada com máscara de centavos: grava ao sair do campo, no Enter
// ou no botão "Salvar". Sem gravar "enquanto digita" — com a máscara, "5,00"
// passa por 0,05 e 0,50, e uma pausa gravaria o valor pela metade.
// taxaSalva = o que está no banco.
const taxaSalva = ref<number | null>(0)
// R$ por km do Delivery gravado (null = só a taxa). O campo vive em DeliveryPorKm.
const kmValorSalvo = ref<number | null>(null)
let salvandoTaxa = false
async function salvarTaxaEntrega() {
  // Sair do campo clicando em "Salvar" dispara blur + click: grava uma vez só.
  if (salvandoTaxa) return
  if (!entregaForm.value.local_ativa) return
  const v = entregaForm.value.local_valor ?? 0
  if (v === taxaSalva.value) return
  const antes = taxaSalva.value
  salvandoTaxa = true
  try {
    if (await gravarEntrega({ entrega_local_valor: v }, () => { entregaForm.value.local_valor = antes }, 'Taxa de entrega salva')) taxaSalva.value = v
  } finally {
    salvandoTaxa = false
  }
}
// D117: o despacho só liga com a conta do Melhor Envio conectada.
const melhorEnvio = ref({ carregado: false, disponivel: false, conectada: false })
function onEstadoMelhorEnvio(v: { disponivel: boolean; conectada: boolean }) {
  melhorEnvio.value = { carregado: true, ...v }
  // Desconectou: o servidor já desligou o despacho junto.
  if (!v.conectada) entregaForm.value.correios = false
}
function onCorreios(v: boolean) {
  void gravarEntrega({ envio_correios: v }, () => { entregaForm.value.correios = !v }, v ? 'Despacho por transportadora ligado' : 'Despacho por transportadora desligado')
}
function onSeguro(v: boolean) {
  entregaForm.value.seguro = v
  void gravarEntrega({ despacho_com_seguro: v }, () => { entregaForm.value.seguro = !v }, v ? 'Despacho com seguro ligado' : 'Despacho com seguro desligado')
}
function onRetirada(v: boolean) {
  void gravarEntrega({ retirada_local: v }, () => { entregaForm.value.retirada = !v }, v ? 'Retirada no local ligada' : 'Retirada no local desligada')
}
// Tipo e chave PIX gravam JUNTOS, no Salvar da chave (2026-11-21): gravado
// sozinho, o tipo novo era validado contra a chave antiga e o servidor
// recusava a troca (e-mail → CPF dava "Chave Pix de CPF inválida").
// pixTipoSalvo = o que está no banco.
const pixTipoSalvo = ref<string | null>(null)
const pixMudou = computed(() =>
  recebForm.value.pix_key.trim() !== pixKeySalva.value
  || (recebForm.value.pix_key_type ?? null) !== pixTipoSalvo.value,
)

// ── Privacidade ──────────────────────────────────────────────────────────────
// Master switch da vitrine: com ele desligado, /u/<slug> some para quem não
// está logado e os contatos marcados como públicos ficam recolhidos (o backend
// aplica o duplo portão). Salva na hora, sem botão — é um estado, não um
// formulário.
const perfilPublico   = ref(false)
const togglingPublico = ref(false)
// Autorização para o perfil mostrar os grupos e os anúncios feitos pelo grupo
// (2026-10-31). Sem ela, /u/<slug> lista só anúncios pessoais e nenhum grupo.
const perfilMostraGrupos   = ref(false)
const togglingMostraGrupos = ref(false)
// D116: anúncios pessoais no catálogo lido por outras feirinhas. Nasce ligado.
const anunciosViajam = ref(true)
const togglingViajam = ref(false)
async function toggleAnunciosViajam(v: boolean) {
  togglingViajam.value = true
  try {
    const r = await api.patch('/usuarios/me/anuncios-viajam', { viajam: v })
    if (r.ok) {
      anunciosViajam.value = v
      message.success(v ? 'Seus anúncios podem aparecer em outras feirinhas' : 'Seus anúncios ficam só nesta feirinha')
    } else {
      message.error('Não foi possível alterar')
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    togglingViajam.value = false
  }
}

async function togglePerfilMostraGrupos(v: boolean) {
  togglingMostraGrupos.value = true
  try {
    const r = await api.patch('/usuarios/me/perfil-mostra-grupos', { mostra: v })
    if (r.ok) {
      perfilMostraGrupos.value = v
      message.success(v ? 'Seu perfil passa a mostrar seus grupos' : 'Seu perfil deixa de mostrar seus grupos')
    } else {
      message.error('Não foi possível alterar a exibição dos grupos')
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    togglingMostraGrupos.value = false
  }
}

async function togglePerfilPublico(v: boolean) {
  togglingPublico.value = true
  try {
    const r = await api.patch('/usuarios/me/perfil-publico', { publico: v })
    if (r.ok) {
      perfilPublico.value = v
      message.success(v ? 'Perfil público' : 'Perfil privado')
    } else {
      message.error('Não foi possível alterar a privacidade')
    }
  } catch {
    message.error('Erro de conexão')
  } finally {
    togglingPublico.value = false
  }
}

// ── Avatar ───────────────────────────────────────────────────────────────────
const avatarUrl       = ref<string | null>(null)
const avatarFile      = ref<File | null>(null)
const avatarPreview   = ref<string | null>(null)
const avatarSaving    = ref(false)
const avatarFileInput = ref<HTMLInputElement | null>(null)

// The header's pencil owns the file picker now; picking the file is still
// the save action (upload + `/auth/profile/avatar` PUT kick off immediately).
function onTrocarAvatar(file: File) {
  if (file.size > 10 * 1024 * 1024) {
    message.error('Imagem muito grande (máximo 10MB)')
    return
  }
  avatarFile.value = file
  void handleSaveAvatar()
}

function cancelAvatarSelection() {
  if (avatarPreview.value) URL.revokeObjectURL(avatarPreview.value)
  avatarPreview.value = null
  avatarFile.value    = null
  if (avatarFileInput.value) avatarFileInput.value.value = ''
}

async function handleSaveAvatar() {
  if (!avatarFile.value) return
  avatarSaving.value = true
  try {
    // Reduz no navegador e transcodifica HEIC (iPhone) para JPEG — o servidor
    // não lê HEIC e recusa acima de 10 MB. Mesmo caminho das fotos de anúncio.
    let arquivo: File
    try { arquivo = await comprimirParaUpload(avatarFile.value) }
    catch (e) { message.error(`Não deu para preparar a imagem: ${e instanceof Error ? e.message : 'erro desconhecido'}`); return }
    const formData = new FormData()
    formData.append('file', arquivo, arquivo.name)
    const deviceInfo = getDeviceInfo()
    const uploadRes = await fetch(`${ENDERECO_DE_REDE_DA_API}/imagens`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${authStore.sessionToken}`,
        'x-device-info': JSON.stringify({
          user_agent:         deviceInfo.user_agent,
          device_type:        deviceInfo.device_type,
          screen_resolution:  deviceInfo.screen_resolution,
          screen_color_depth: deviceInfo.screen_color_depth,
          pixel_ratio:        deviceInfo.pixel_ratio,
        }),
      },
      body: formData,
    })
    const uploadData = await uploadRes.json().catch(() => ({}))
    if (!uploadRes.ok) {
      message.error(uploadData?.error ?? 'Falha ao enviar imagem')
      return
    }
    const imagemId = uploadData?.imagem?.id
    if (!imagemId) {
      message.error('Resposta inesperada do servidor de imagens')
      return
    }
    const linkRes = await api.put('/auth/profile/avatar', { imagem_id: imagemId })
    const linkData = await linkRes.json().catch(() => ({}))
    if (!linkRes.ok) {
      message.error(linkData?.error ?? 'Falha ao definir foto de perfil')
      return
    }
    avatarUrl.value = uploadData.imagem.imagem_url
    cancelAvatarSelection()
    message.success('Foto de perfil atualizada')
  } catch {
    message.error('Erro de conexão')
  } finally {
    avatarSaving.value = false
  }
}

async function loadProfile() {
  profileLoading.value = true
  try {
    const res = await api.get('/auth/profile/full')
    if (!res.ok) {
      message.error('Erro ao carregar perfil')
      return
    }
    const data = await res.json()
    nomeInput.value    = data.nome ?? ''
    slugInput.value    = data.username_slug ?? ''
    bioInput.value     = data.bio ?? ''
    avatarUrl.value    = data.avatar_url ?? null
    originalNome.value = data.nome ?? ''
    originalSlug.value = data.username_slug ?? ''
    originalBio.value  = data.bio ?? ''
    horarioPedidos.value  = parseJanela(data.horario_pedidos_inicio, data.horario_pedidos_fim, data.horario_pedidos_dias)
    horarioEntregas.value = parseJanela(data.horario_entregas_inicio, data.horario_entregas_fim, data.horario_entregas_dias)
    perfilPublico.value = data.perfil_publico === true
    perfilMostraGrupos.value = data.perfil_mostra_grupos === true
    anunciosViajam.value = data.anuncios_viajam !== false
    cadastroFiscal.value = data.cadastro_fiscal ?? null
    recebForm.value = {
      cpf: data.cpf ?? '',
      pix_key: data.pix_key ?? '',
      pix_key_type: data.pix_key_type ?? null,
    }
    pixTipoSalvo.value = recebForm.value.pix_key_type
    cpfSalvo.value = somenteDigitos(recebForm.value.cpf)
    pixKeySalva.value = recebForm.value.pix_key.trim()
    taxaSalva.value = data.entrega_local_valor != null ? Number(data.entrega_local_valor) : 0
    kmValorSalvo.value = data.entrega_local_km_valor != null ? Number(data.entrega_local_km_valor) : null
    entregaForm.value = {
      local_ativa: data.entrega_local_valor != null,
      local_valor: data.entrega_local_valor != null ? Number(data.entrega_local_valor) : 0,
      correios: Boolean(data.envio_correios),
      seguro: data.despacho_com_seguro !== false,
      retirada: Boolean(data.retirada_local),
      cidades: Array.isArray(data.entrega_cidades) ? data.entrega_cidades : [],
    }
  } catch {
    message.error('Erro de conexão ao carregar perfil')
  } finally {
    profileLoading.value = false
  }
}

async function handleSaveNome() {
  nomeSaving.value = true
  try {
    const res = await api.put('/auth/profile/nome', { nome: nomeInput.value.trim() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar nome')
      return
    }
    originalNome.value = data.nome
    nomeInput.value    = data.nome
    message.success('Nome atualizado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    nomeSaving.value = false
  }
}

async function handleSaveBio() {
  bioSaving.value = true
  try {
    const res = await api.put('/auth/profile/bio', { bio: bioInput.value.trim() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar bio')
      return
    }
    originalBio.value = data.bio
    bioInput.value    = data.bio
    message.success('Bio atualizada')
  } catch {
    message.error('Erro de conexão')
  } finally {
    bioSaving.value = false
  }
}

async function handleSaveSlug() {
  slugSaving.value = true
  try {
    const res = await api.put('/auth/profile/slug', { slug: slugInput.value.trim().toLowerCase() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao salvar slug')
      return
    }
    originalSlug.value = data.username_slug
    slugInput.value    = data.username_slug
    message.success('Slug atualizado')
  } catch {
    message.error('Erro de conexão')
  } finally {
    slugSaving.value = false
  }
}

// ── Endereços ────────────────────────────────────────────────────────────────
interface EnderecoItem {
  id: string
  cep: string
  logradouro?: string | null
  complemento?: string | null
  bairro?: string | null
  localidade?: string | null
  uf?: string | null
  estado?: string | null
  regiao?: string | null
  nome?: string | null
  publico?: boolean
}

const enderecos             = ref<EnderecoItem[]>([])
const enderecosLoading      = ref(true)
const enderecoSaving        = ref(false)
const enderecoRemovingId    = ref<string | null>(null)

function normalizeCep(cep: string): string {
  return cep.replace(/\D/g, '')
}

function formatCep(cep: string | null | undefined): string {
  if (!cep) return ''
  const n = normalizeCep(cep)
  if (n.length !== 8) return cep
  return `${n.slice(0, 5)}-${n.slice(5)}`
}

function formatEndereco(end: Partial<EnderecoItem>): string {
  const parts = [
    end.logradouro,
    end.complemento,
    end.bairro,
    end.localidade && end.uf ? `${end.localidade}/${end.uf}` : (end.localidade || end.uf),
  ].filter(Boolean)
  return parts.length ? parts.join(', ') : 'Endereço sem detalhes'
}

async function loadEnderecos() {
  enderecosLoading.value = true
  try {
    const res = await api.get('/auth/profile/enderecos')
    if (!res.ok) {
      message.error('Erro ao carregar endereços')
      return
    }
    enderecos.value = await res.json()
  } catch {
    message.error('Erro de conexão ao carregar endereços')
  } finally {
    enderecosLoading.value = false
  }
}

// ── Header contact block ────────────────────────────────────────────────────
// Projections of the lists below into the shape PerfilHeader consumes, plus
// handlers matching its payloads.
//
// `publico` is a real, persisted flag here (same as a grupo): a contact marked
// público shows on /u/<slug>, but ONLY while `perfil_publico` is also on — the
// API double-gates it. `comEnderecoPrincipal` stays off: a person has no
// "display just this one" address, so all their público addresses show.
const whatsappsHeader = computed(() =>
  whatsapps.value.map((w) => ({ id: w.id, numero: w.whatsapp_number, publico: !!w.publico })),
)
const sociaisHeader = computed(() =>
  socials.value.map((sp) => ({ id: sp.id, perfil: sp.social_profile, publico: !!sp.publico })),
)
const enderecosHeader = computed(() =>
  enderecos.value.map((e) => ({
    id: e.id,
    texto: `${e.nome ? e.nome + ' — ' : ''}${formatEndereco(e)} · CEP ${formatCep(e.cep)}`,
    publico: !!e.publico,
    // No `principal` concept on a person's profile — see comEnderecoPrincipal.
    principal: false,
  })),
)

/** CEP → formatted preview for the header's add-modal (null on miss). */
async function buscarCepHeader(cep: string): Promise<string | null> {
  const normalized = normalizeCep(cep)
  if (normalized.length !== 8) return null
  try {
    const res = await api.post('/auth/profile/enderecos/preview', { cep: normalized })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'CEP não encontrado'); return null }
    return formatEndereco(data)
  } catch { message.error('Erro de conexão ao buscar CEP'); return null }
}

async function onHeaderAddWhatsapp(payload: { numero: string; publico: boolean }) {
  if (!payload.numero.trim()) return
  whatsappSaving.value = true
  try {
    const res = await api.post('/auth/profile/whatsapp', {
      whatsapp_number: payload.numero.trim(),
      publico: payload.publico,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar WhatsApp'); return }
    whatsapps.value = [data.whatsapp, ...whatsapps.value]
    message.success('WhatsApp adicionado')
  } catch { message.error('Erro de conexão') }
  finally  { whatsappSaving.value = false }
}

async function onHeaderAddSocial(payload: { perfil: string; publico: boolean }) {
  if (!payload.perfil.trim()) return
  socialSaving.value = true
  try {
    const res = await api.post('/auth/profile/social-profiles', {
      social_profile: payload.perfil.trim(),
      publico: payload.publico,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar rede social'); return }
    socials.value = [data.social_profile, ...socials.value]
    message.success('Rede social adicionada')
  } catch { message.error('Erro de conexão') }
  finally  { socialSaving.value = false }
}

async function onHeaderAddEndereco(payload: { cep: string; complemento: string; nome: string; publico: boolean }) {
  enderecoSaving.value = true
  try {
    const res = await api.post('/auth/profile/enderecos', {
      cep: normalizeCep(payload.cep),
      complemento: payload.complemento.trim() || undefined,
      nome: payload.nome.trim() || undefined,
      publico: payload.publico,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar endereço'); return }
    enderecos.value = [data.endereco, ...enderecos.value]
    message.success('Endereço adicionado')
  } catch { message.error('Erro de conexão') }
  finally  { enderecoSaving.value = false }
}



async function handleRemoveEndereco(enderecoId: string) {
  enderecoRemovingId.value = enderecoId
  try {
    const res = await api.delete(`/auth/profile/enderecos/${enderecoId}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao remover endereço')
      return
    }
    enderecos.value = enderecos.value.filter((e) => e.id !== enderecoId)
    message.success('Endereço removido')
  } catch {
    message.error('Erro de conexão')
  } finally {
    enderecoRemovingId.value = null
  }
}

// ── Redes sociais ───────────────────────────────────────────────────────────
interface SocialProfileItem {
  id: string
  social_profile: string
  publico: boolean
  added_at: string
}

const socials            = ref<SocialProfileItem[]>([])
const socialsLoading     = ref(true)
const socialSaving       = ref(false)
const socialRemovingId   = ref<string | null>(null)

async function loadSocials() {
  socialsLoading.value = true
  try {
    const res = await api.get('/auth/profile/social-profiles')
    if (!res.ok) {
      message.error('Erro ao carregar redes sociais')
      return
    }
    socials.value = await res.json()
  } catch {
    message.error('Erro de conexão ao carregar redes sociais')
  } finally {
    socialsLoading.value = false
  }
}


async function handleRemoveSocial(id: string) {
  socialRemovingId.value = id
  try {
    const res = await api.delete(`/auth/profile/social-profiles/${id}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao remover rede social')
      return
    }
    socials.value = socials.value.filter((s) => s.id !== id)
    message.success('Rede social removida')
  } catch {
    message.error('Erro de conexão')
  } finally {
    socialRemovingId.value = null
  }
}

// ── WhatsApp ────────────────────────────────────────────────────────────────
interface WhatsappItem {
  id: string
  whatsapp_number: string
  publico: boolean
  added_at: string
}

const whatsapps           = ref<WhatsappItem[]>([])
const whatsappsLoading    = ref(true)
const whatsappSaving      = ref(false)
const whatsappRemovingId  = ref<string | null>(null)


async function loadWhatsapps() {
  whatsappsLoading.value = true
  try {
    const res = await api.get('/auth/profile/whatsapp')
    if (!res.ok) {
      message.error('Erro ao carregar WhatsApp')
      return
    }
    whatsapps.value = await res.json()
  } catch {
    message.error('Erro de conexão ao carregar WhatsApp')
  } finally {
    whatsappsLoading.value = false
  }
}


/** Contato já cadastrado passa a público ou privado (2026-11-27). */
async function handleAlterarPublico(p: { tipo: 'whatsapp' | 'social' | 'endereco'; id: string; publico: boolean }) {
  const caminho = p.tipo === 'whatsapp' ? 'whatsapp' : p.tipo === 'social' ? 'social-profiles' : 'enderecos'
  try {
    const res = await api.put(`/auth/profile/${caminho}/${p.id}/publico`, { publico: p.publico })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao mudar a visibilidade'); return }
    if (p.tipo === 'whatsapp') await loadWhatsapps()
    else if (p.tipo === 'social') await loadSocials()
    else await loadEnderecos()
    message.success(p.publico ? 'Agora é público' : 'Agora é privado')
  } catch {
    message.error('Erro de conexão')
  }
}

async function handleRemoveWhatsapp(id: string) {
  whatsappRemovingId.value = id
  try {
    const res = await api.delete(`/auth/profile/whatsapp/${id}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      message.error(data?.error ?? 'Erro ao remover WhatsApp')
      return
    }
    whatsapps.value = whatsapps.value.filter((w) => w.id !== id)
    message.success('WhatsApp removido')
  } catch {
    message.error('Erro de conexão')
  } finally {
    whatsappRemovingId.value = null
  }
}

// ── Alterar senha ───────────────────────────────────────────────────────────
const passwordFormRef = ref<FormInst | null>(null)
const passwordSaving  = ref(false)
const passwordData    = ref({
  senhaAtual: '',
  novaSenha: '',
  confirmarNovaSenha: '',
})

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/

const passwordRules: FormRules = {
  senhaAtual: [
    { required: true, message: 'Senha atual é obrigatória', trigger: ['blur', 'input'] },
  ],
  novaSenha: [
    { required: true, message: 'Nova senha é obrigatória', trigger: ['blur', 'input'] },
    {
      validator: (_r, v: string) => {
        if (!v) return true
        if (v.length < 8) return new Error('Mínimo 8 caracteres')
        if (v.length > 128) return new Error('Máximo 128 caracteres')
        if (!PASSWORD_PATTERN.test(v))
          return new Error('Use ao menos: 1 minúscula, 1 maiúscula, 1 número e 1 símbolo (@$!%*?&)')
        return true
      },
      trigger: ['blur', 'input'],
    },
  ],
  confirmarNovaSenha: [
    { required: true, message: 'Confirme a nova senha', trigger: ['blur', 'input'] },
    {
      validator: (_r, v: string) =>
        v === passwordData.value.novaSenha ? true : new Error('As senhas não coincidem'),
      trigger: ['blur', 'input'],
    },
  ],
}

const passwordFormFilled = computed(
  () =>
    !!passwordData.value.senhaAtual &&
    !!passwordData.value.novaSenha &&
    !!passwordData.value.confirmarNovaSenha,
)

async function handleChangePassword() {
  if (passwordSaving.value) return
  try {
    await passwordFormRef.value?.validate()
  } catch {
    return
  }

  passwordSaving.value = true
  try {
    const res = await api.put('/auth/change-password', {
      senhaAtual: passwordData.value.senhaAtual,
      novaSenha: passwordData.value.novaSenha,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      const detail = Array.isArray(data?.details) ? data.details.join(' ') : ''
      message.error(data?.error ? `${data.error}${detail ? ' — ' + detail : ''}` : 'Erro ao alterar senha')
      return
    }
    passwordData.value.senhaAtual = ''
    passwordData.value.novaSenha = ''
    passwordData.value.confirmarNovaSenha = ''
    passwordFormRef.value?.restoreValidation()
    message.success('Senha alterada com sucesso')
  } catch {
    message.error('Erro de conexão')
  } finally {
    passwordSaving.value = false
  }
}

// ── 2FA state ────────────────────────────────────────────────────────────────
const statusLoading     = ref(true)
const actionLoading     = ref(false)
const emailActionLoading = ref(false)
const mobileEnabled     = ref(false)
/** Aplicativo obrigatório (contas com acesso administrativo): o e-mail não vale no login. */
const mobileRequired    = ref(false)
const emailEnabled      = ref(false)
const backupCodesRemaining = ref(0)

// Setup password-confirm modal
const showSetupPasswordModal  = ref(false)
const setupPasswordLoading    = ref(false)
const setupPasswordError      = ref<string | null>(null)
const setupPasswordFormRef    = ref<FormInst | null>(null)
const setupPasswordData       = ref({ senha: '' })
const setupPasswordRules: FormRules = {
  senha: [{ required: true, message: 'Senha é obrigatória', trigger: 'blur' }],
}

// Setup QR/verify modal
const showSetupModal  = ref(false)
const setupLoading    = ref(false)
const setupStep       = ref<'qr' | 'verify' | 'done'>('qr')
const qrCodeUrl       = ref('')
const twoFASecret     = ref('')
const setupBackupCodes = ref<string[]>([])
const setupError      = ref<string | null>(null)
const verifyFormRef   = ref<FormInst | null>(null)
const verifyData      = ref({ code: '' })

// Disable mobile 2FA modal
const showDisableModal = ref(false)
const disableLoading   = ref(false)
const disableError     = ref<string | null>(null)
const disableFormRef   = ref<FormInst | null>(null)
const disableData      = ref({ senha: '', codigo: '' })

// Enable/disable email 2FA modals
const showEnableEmailModal  = ref(false)
const enableEmailError      = ref<string | null>(null)
const showDisableEmailModal = ref(false)
const disableEmailError     = ref<string | null>(null)
const disableEmailFormRef   = ref<FormInst | null>(null)
const disableEmailData      = ref({ senha: '', codigo: '' })
const disableEmailOtpEnviado  = ref(false)
const disableEmailOtpEnviando = ref(false)
const disableEmailRules: FormRules = {
  senha:  [{ required: true, message: 'Senha é obrigatória', trigger: 'blur' }],
  codigo: [
    { required: true, message: 'Código é obrigatório', trigger: 'blur' },
    { pattern: /^\d{6}$/, message: 'O código deve ter 6 dígitos numéricos', trigger: ['blur', 'input'] },
  ],
}

// Backup codes password-confirm modal
const showBackupConfirmModal = ref(false)
const regenLoading           = ref(false)
const regenError             = ref<string | null>(null)
const regenFormRef           = ref<FormInst | null>(null)
const regenData              = ref({ senha: '', codigo: '' })
const regenRules: FormRules  = {
  senha: [{ required: true, message: 'Senha é obrigatória', trigger: 'blur' }],
  codigo: [{ required: true, message: 'O código do aplicativo é obrigatório', trigger: 'blur' }],
}

// Backup codes result modal
const showBackupModal  = ref(false)
const newBackupCodes   = ref<string[]>([])

const codeRules: FormRules = {
  code: [
    { required: true, message: 'Código é obrigatório', trigger: 'blur' },
    { pattern: /^\d{6}$/, message: 'O código deve ter 6 dígitos numéricos', trigger: ['blur', 'input'] },
  ],
}

const disableRules: FormRules = {
  senha: [
    { required: true, message: 'Senha é obrigatória', trigger: 'blur' },
  ],
  codigo: [
    { required: true, message: 'Código é obrigatório', trigger: 'blur' },
    {
      validator: (_rule, value: string) => {
        if (/^\d{6}$/.test(value)) return true           // app: 6 dígitos
        if (/^[A-Z0-9]{8}$/i.test(value)) return true    // backup: 8 caracteres
        return new Error('Digite um código de 6 dígitos ou um código de backup de 8 caracteres')
      },
      trigger: ['blur', 'input'],
    },
  ],
}

async function refreshStatus() {
  statusLoading.value = true
  const status = await authStore.get2FAStatus()
  if (status) {
    mobileEnabled.value        = status.mobile_enabled
    mobileRequired.value       = !!status.mobile_required
    emailEnabled.value         = status.email_enabled
    backupCodesRemaining.value = status.backupCodesRemaining
  }
  statusLoading.value = false
}

onMounted(async () => {
  refreshStatus(); loadEnderecos(); loadSocials(); loadWhatsapps()
  await loadProfile()
  // Link vindo do aviso do seguro (card da venda): chega com #melhor-envio e
  // a página rola até o despacho, já carregado.
  if (route.hash === '#melhor-envio') {
    await nextTick()
    document.getElementById('melhor-envio')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
})

// ── Enable flow ───────────────────────────────────────────────────────────────

function startSetup() {
  setupPasswordData.value.senha = ''
  setupPasswordError.value      = null
  showSetupPasswordModal.value  = true
}

async function confirmSetupPassword() {
  if (!setupPasswordFormRef.value) return
  try { await setupPasswordFormRef.value.validate() } catch { return }
  setupPasswordLoading.value = true
  setupPasswordError.value   = null
  const result = await authStore.setup2FA(setupPasswordData.value.senha)
  setupPasswordLoading.value = false
  if (!result.ok) {
    setupPasswordError.value = result.error ?? 'Erro ao iniciar configuração do 2FA'
    return
  }
  showSetupPasswordModal.value  = false
  setupPasswordData.value.senha = ''
  qrCodeUrl.value               = result.qrCodeUrl!
  twoFASecret.value             = result.secret!
  setupBackupCodes.value        = result.backupCodes!
  setupError.value              = null
  verifyData.value.code         = ''
  setupStep.value               = 'qr'
  showSetupModal.value          = true
}

async function confirmSetup() {
  if (!verifyFormRef.value) return
  try { await verifyFormRef.value.validate() } catch { return }
  setupLoading.value = true
  setupError.value   = null
  const result = await authStore.verifySetup2FA(verifyData.value.code)
  setupLoading.value = false
  if (!result.ok) {
    setupError.value = result.error ?? 'Código inválido'
    return
  }
  setupStep.value            = 'done'
  mobileEnabled.value        = true
  backupCodesRemaining.value = setupBackupCodes.value.length
}

function cancelSetup() {
  showSetupModal.value   = false
  setupBackupCodes.value = []
  qrCodeUrl.value        = ''
  twoFASecret.value      = ''
  verifyData.value.code  = ''
  setupError.value       = null
}

function closeSetup() {
  showSetupModal.value = false
  refreshStatus()
}

function copyBackupCodes() {
  navigator.clipboard.writeText(setupBackupCodes.value.join('\n'))
  message.success('Códigos copiados!')
}

// ── Disable flow ──────────────────────────────────────────────────────────────

function startDisable() {
  disableData.value.senha  = ''
  disableData.value.codigo = ''
  disableError.value       = null
  showDisableModal.value   = true
}

async function confirmDisable() {
  if (!disableFormRef.value) return
  try { await disableFormRef.value.validate() } catch { return }
  disableLoading.value = true
  disableError.value   = null
  const result = await authStore.disable2FA(disableData.value.senha, disableData.value.codigo.trim())
  disableLoading.value = false
  if (!result.ok) {
    disableError.value = result.error ?? 'Erro ao desativar 2FA'
    return
  }
  showDisableModal.value     = false
  disableData.value.senha    = ''
  disableData.value.codigo   = ''
  mobileEnabled.value        = false
  backupCodesRemaining.value = 0
  message.success('2FA via celular desativado com sucesso')
}

// ── Email 2FA flow ────────────────────────────────────────────────────────────

function startEnableEmail() {
  enableEmailError.value     = null
  showEnableEmailModal.value = true
}

async function confirmEnableEmail() {
  emailActionLoading.value = true
  enableEmailError.value   = null
  const result = await authStore.enableEmail2FA()
  emailActionLoading.value = false
  if (!result.ok) {
    enableEmailError.value = result.error ?? 'Erro ao ativar 2FA por email'
    return
  }
  showEnableEmailModal.value = false
  emailEnabled.value         = true
  message.success('2FA via email ativado com sucesso')
}

function startDisableEmail() {
  disableEmailData.value.senha  = ''
  disableEmailData.value.codigo = ''
  disableEmailError.value       = null
  disableEmailOtpEnviado.value  = false
  showDisableEmailModal.value   = true
  // O código vai para o e-mail assim que o modal abre; "Reenviar" repete.
  void enviarOtpDesativarEmail()
}

async function enviarOtpDesativarEmail() {
  disableEmailOtpEnviando.value = true
  const r = await authStore.requestEmailOtpAutenticado()
  disableEmailOtpEnviando.value = false
  if (!r.ok) {
    disableEmailError.value = r.error ?? 'Erro ao enviar o código por e-mail'
    return
  }
  disableEmailOtpEnviado.value = true
}

async function confirmDisableEmail() {
  if (!disableEmailFormRef.value) return
  try { await disableEmailFormRef.value.validate() } catch { return }
  emailActionLoading.value    = true
  disableEmailError.value     = null
  const result = await authStore.disableEmail2FA(disableEmailData.value.senha, disableEmailData.value.codigo.trim())
  emailActionLoading.value    = false
  if (!result.ok) {
    disableEmailError.value = result.error ?? 'Erro ao desativar 2FA por email'
    return
  }
  showDisableEmailModal.value   = false
  disableEmailData.value.senha  = ''
  disableEmailData.value.codigo = ''
  emailEnabled.value           = false
  message.success('2FA via email desativado com sucesso')
}

// ── Regenerate backup codes ───────────────────────────────────────────────────

function startRegenBackup() {
  regenData.value.senha  = ''
  regenData.value.codigo = ''
  regenError.value       = null
  showBackupConfirmModal.value = true
}

async function confirmRegen() {
  if (!regenFormRef.value) return
  try { await regenFormRef.value.validate() } catch { return }
  regenLoading.value = true
  regenError.value   = null
  const result = await authStore.regenerateBackupCodes(regenData.value.senha, regenData.value.codigo.trim())
  regenLoading.value = false
  if (!result.ok) {
    regenError.value = result.error ?? 'Erro ao gerar códigos de backup'
    return
  }
  showBackupConfirmModal.value = false
  regenData.value.senha        = ''
  regenData.value.codigo       = ''
  newBackupCodes.value         = result.backupCodes!
  showBackupModal.value        = true
}

function copyNewBackupCodes() {
  navigator.clipboard.writeText(newBackupCodes.value.join('\n'))
  message.success('Códigos copiados!')
}

// ── Termos de Uso & Política de Privacidade ──────────────────────────────────

const termsLoading = ref(true)
const termsActionLoading = ref(false)
const termos = ref<{ id: string; text: string; created_at: string } | null>(null)
const politica = ref<{ id: string; text: string; created_at: string } | null>(null)

const termosSignedActive = computed(() => {
  const cs = authStore.consentStatus
  return !!cs && !!cs.termos.signedActiveVersionId
    && (!cs.termos.latestId || cs.termos.signedActiveVersionId === cs.termos.latestId)
})

const politicaSignedActive = computed(() => {
  const cs = authStore.consentStatus
  return !!cs && !!cs.politica.signedActiveVersionId
    && (!cs.politica.latestId || cs.politica.signedActiveVersionId === cs.politica.latestId)
})

async function loadTerms() {
  termsLoading.value = true
  try {
    const [termosRes, politicaRes] = await Promise.all([
      fetch(`${ENDERECO_DE_REDE_DA_API}/terms/termos`),
      fetch(`${ENDERECO_DE_REDE_DA_API}/terms/politica`),
    ])
    termos.value = termosRes.ok ? await termosRes.json() : null
    politica.value = politicaRes.ok ? await politicaRes.json() : null
    await authStore.refreshConsentStatus()
  } catch {
    message.error('Erro ao carregar documentos')
  } finally {
    termsLoading.value = false
  }
}

const aceitePendente = computed(() => {
  const cs = authStore.consentStatus
  return !!cs && ((cs.termos.required && !!termos.value) || (cs.politica.required && !!politica.value))
})
const rotuloAceitePerfil = computed(() => {
  const cs = authStore.consentStatus
  const t = !!cs?.termos.required && !!termos.value
  const p = !!cs?.politica.required && !!politica.value
  if (t && p) return 'Li e aceito os dois: Política de Privacidade e Termos de Uso'
  if (t) return 'Li e aceito a nova versão dos Termos de Uso'
  return 'Li e aceito a nova versão da Política de Privacidade'
})

async function handleAceitarDocumentos() {
  const cs = authStore.consentStatus
  if (!cs) return
  termsActionLoading.value = true
  try {
    const r = await authStore.aceitarDocumentos({
      termosId: cs.termos.required ? termos.value?.id : undefined,
      politicaId: cs.politica.required ? politica.value?.id : undefined,
    })
    if (r.ok) message.success('Documentos aceitos')
    else message.error(r.error ?? 'Erro ao aceitar')
  } finally {
    termsActionLoading.value = false
  }
}

onMounted(loadTerms)

// Conta anterior recuperada (D57): null para quase todo mundo.
interface ContaAnterior { conta_anterior_id: string; apagada_em: string | null; vinculada_em: string | null; cadastro_fiscal_historico: unknown[]; compras: unknown[]; vendas: unknown[] }
const contaAnterior = ref<ContaAnterior | null>(null)
function fmtData(iso: string | null): string { return iso ? new Date(iso).toLocaleDateString('pt-BR') : '—' }
onMounted(async () => {
  try {
    const r = await api.get('/auth/perfil/conta-anterior')
    contaAnterior.value = r.ok ? await r.json() : null
  } catch { contaAnterior.value = null }
})
// Estado do vendedor (Tier 0) para o switch de "Dados financeiros".
onMounted(carregarTierVendedor)

// Phone/browser Back closes these modals instead of navigating away.
useBackButtonClose(showSetupModal)
useBackButtonClose(showSetupPasswordModal)
useBackButtonClose(showDisableModal)
useBackButtonClose(showEnableEmailModal)
useBackButtonClose(showDisableEmailModal)
useBackButtonClose(showBackupModal)
useBackButtonClose(showBackupConfirmModal)
</script>

<style scoped lang="sass">
// Campo digitado + botão "Salvar" embaixo, centralizado (2026-10-25).
.campo-com-salvar
    display: flex
    flex-direction: column
    align-items: center
    gap: 8px
    width: 100%
    > .n-input
        width: 100%

// Inline icon (e.g. the WhatsApp glyph next to its h1) sits on the title's
// Section titles carry the divider mark themselves: a horizontal rule on each
// side of the heading (── Título ──) — same rule AtualizarGrupo uses, so the
// two settings screens read identically. The 16px side padding makes the lines
// end where an n-card's content does (paddingSmall: 12px 16px 12px).
.subtitulo
    display: flex
    align-items: center
    justify-content: center
    gap: 12px
    width: 100%
    max-width: 600px
    box-sizing: border-box
    padding: 0 16px
    // Título longo quebra em duas linhas no celular ("Autenticação em dois
    // fatores (2FA)"): sem isto a segunda linha encosta à esquerda da caixa.
    text-align: center
    color: white
    font-weight: bold
    font-size: 1.45rem
    margin-top: 2rem

    &::before,
    &::after
        content: ''
        flex: 1
        height: 1px
        background-color: rgba(255, 255, 255, 0.2)

// Cards read as plain panels — no outline box (mirrors AtualizarGrupo).
:deep(.n-card.n-card--bordered)
    border: none

// In-card n-dividers keep their centred label but lose the horizontal rule —
// the section-title lines above are the only divider mark (mirrors AtualizarGrupo).
:deep(.n-divider:not(.n-divider--vertical) .n-divider__line)
    background-color: transparent

$tablet: 640px
$desktop: 900px

.container
    display: flex
    justify-content: center

// Match MinhasPlantas's .plantas-card width (max-width: 600px) so every card
// on this page lines up at the same width, even though the wrapping
// .container goes wider on tablet/desktop (90vw / 50vw).
.perfil-card
    width: 100%
    max-width: 600px

.senha-card
    width: 100%
    max-width: 600px

.twofa-card
    width: 100%
    max-width: 600px
    // 2026-10-13: a seção inteira é centralizada em qualquer largura — o
    // cabeçalho do card, a linha de status (tag em cima, botões embaixo) e os
    // avisos. Antes só o celular centralizava; no desktop o status ficava à
    // esquerda e os botões à direita.
    :deep(.n-card-header__main)
        text-align: center
    :deep(.n-alert-body)
        text-align: center
    :deep(.n-alert-body__content)
        text-align: center

.terms-card
    width: 100%
    max-width: 600px

.docs-legais
    display: flex
    flex-direction: column
    gap: 24px
    padding: 8px 0

//phone
@media (max-width: $tablet)
    .container
        width: 100vw
        margin-bottom: 1rem

//tablet
@media (min-width: $tablet)
    .container
        width: 90vw
        margin: auto
        margin-bottom: 3rem

//desktop
@media (min-width: $desktop)
    .container
        width: 50vw
        margin: auto
        margin-bottom: 3rem

// Teleported sub-tab strip — same shape Mercado / MinhasPlantas use for
// their sub-tabs. Lives in scoped CSS but applies through the Teleport
// because Vue stamps the scope attribute on the element before teleport.
// Trim the n-tabs internal padding so the strip fits inside the iconsRow's
// height; hide the empty `n-tab-pane` content area the component injects
// below the nav — only the nav strip belongs here, the actual pane
// content is rendered further down via the perfil/grupos v-if.
.perfil-subtabs
    flex: 1
    min-width: 0
    :deep(.n-tabs-nav)
        padding-bottom: 0
    :deep(.n-tabs-tab)
        padding-left: 6px
        padding-right: 6px
        font-size: 0.82rem
    :deep(.n-tab-pane)
        display: none

// ── Seções "Entregas e/ou retiradas" e "Dados financeiros" ──────────────────
// Mesmas classes (e mesmos valores) da tela do grupo, para as duas telas
// lerem igual. Escopo é por arquivo, então precisam existir aqui também.
.grupo-campo-titulo
    margin-top: 50px
    font-size: 1.2rem
    font-weight: 700
    opacity: 1

    // Abre o cartão: não há bloco anterior do qual se separar.
    &.sem-topo
        margin-top: 0

.vendedor-toggle
    display: flex
    justify-content: center
    padding: 4px 0 2px

.salvar-centro
    display: flex
    justify-content: center

.campo-explicacao
    margin: 0
    font-size: 0.9rem
    opacity: 0.85

// Ar acima de cada rótulo, igual à tela do grupo.
.perfil-card :deep(.n-form-item .n-form-item-label)
    padding-top: 20px
    font-weight: 700

// Legenda do toggle de privacidade, no canto do cabeçalho.
// Segundo interruptor do canto: um respiro acima, para ler como outro ajuste.
.mostra-grupos-switch
    margin-top: 6px

// O .container é flex em linha (centraliza um card só); aqui são vários
// blocos, um embaixo do outro: aviso, mensagem e, por último, o interruptor.
.meu-perfil-topo
    flex-direction: column
    align-items: center
    > .meu-perfil-vazio, > .perfil-card, > .meu-perfil-privacidade
        width: 100%
        max-width: 600px

.meu-perfil-privacidade
    display: flex
    align-items: center
    justify-content: center
    gap: 10px
    margin: 50px 0 12px
    font-size: 0.82rem

.meu-perfil-vazio
    margin-bottom: 12px

.meu-perfil-cta
    background-color: rgb(24, 24, 28)

.privacidade-hint
    font-size: 0.72rem
    color: white
    max-width: 150px
    text-align: right
    line-height: 1.25

.campo-erro
  color: #d03050
</style>
