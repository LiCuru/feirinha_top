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
            <AbasMenu
                :value="activeSubTab"
                :abas="abasPerfil"
                :ordem="SUBABAS_PERFIL"
                class="perfil-subtabs"
                @update:value="onSubTabChange"
            />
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
                <div v-if="perfilVazio" class="meu-perfil-vazio" data-test="meu-perfil-vazio">
                    <strong style="display: block; text-align: center;">Seu perfil está vazio</strong>
                    <div style="margin-top: 24px; display: flex; justify-content: center;">
                        <n-button type="info" ghost size="small" class="meu-perfil-cta" @click="router.push({ name: 'perfil' })">Atualizar meu perfil</n-button>
                    </div>
                </div>
                <!-- Com @ mas privado: o perfil só aparece aqui depois de ligado o
                     "Público" — é o que as outras pessoas veriam. -->
                <n-card v-if="!perfilVazio && slugDaVitrine && !profileLoading && !perfilPublico" class="perfil-card" size="small" data-test="meu-perfil-privado">
                    <p class="campo-explicacao" style="margin: 0;">
                        Ative <strong>Perfil público</strong> para ver como seu perfil aparece para outras pessoas.
                    </p>
                </n-card>
                <n-card v-if="!perfilVazio && !slugDaVitrine" class="perfil-card" size="small" data-test="meu-perfil-sem-slug">
                    <n-space vertical align="center" :size="16">
                        <p class="meu-perfil-sem-slug">
                            Você ainda não tem um perfil porque ainda não definiu o seu <strong>@</strong>.
                        </p>
                        <n-button type="info" ghost size="small" @click="router.push({ name: 'perfil' })">Ir para Configurações</n-button>
                    </n-space>
                </n-card>
                <!-- Público/privado também aqui (2026-11-26): é nesta aba que a
                     pessoa vê o perfil como os outros veem, então é aqui que ela
                     decide se os outros veem. Mesmo interruptor das Configurações. -->
                <div v-if="!profileLoading && !perfilVazio" class="meu-perfil-privacidade" data-test="meu-perfil-privacidade">
                    <OpcaoPrivacidade
                        tipo="pessoa" data-test="meu-perfil-publico"
                        :value="perfilPublico" :sem-arroba="!slugDaVitrine"
                        :loading="togglingPublico" @update:value="togglePerfilPublico"
                    />
                </div>
            </div>
            <!-- Ao ligar, a página recarrega e abre já com a vitrine; ao desligar, ela some na hora. -->
            <UserProfile v-if="!perfilVazio && slugDaVitrine && perfilPublico" :slug="slugDaVitrine" />
        </template>
        <template v-else>
        <div class='container'>
            <TituloSticky texto="Configurações do perfil" icone="configuracoes" />
        </div>
        <IndiceConfiguracoes class="indice-pessoal" :secoes="[
            'entregas', 'financeiro', 'fiscal', caixaMensalidade?.visivel ? 'mensalidade' : null,
            'notificacoes', 'senha', 'duas-etapas', 'termos',
            contaAnterior ? 'conta-anterior' : null, 'dados', 'apagar-conta',
        ]" />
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
                :slug-hint="`URL pública: ${ENDERECO_DO_SITE}/u/<seu-@>. Apenas letras minúsculas, números e hifens. Mínimo 2 caracteres.`"
                :perfil-publico="perfilPublico"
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
                <template #acoes>
                    <OpcaoPrivacidade
                        tipo="pessoa" data-test="perfil-publico"
                        :value="perfilPublico" :sem-arroba="!slugDaVitrine"
                        :loading="togglingPublico" :disabled="profileLoading"
                        @update:value="togglePerfilPublico"
                    />
                    <OpcaoPrivacidade
                        tipo="grupos" data-test="perfil-mostra-grupos"
                        :value="perfilMostraGrupos" :loading="togglingMostraGrupos" :disabled="profileLoading"
                        @update:value="togglePerfilMostraGrupos"
                    />
                    <OpcaoPrivacidade
                        v-if="federacao" tipo="anuncios" data-test="anuncios-viajam"
                        :value="anunciosViajam" :loading="togglingViajam" :disabled="profileLoading"
                        @update:value="toggleAnunciosViajam"
                    />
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
            <TituloSecaoPerfil secao="entregas" />
        </div>
        <div class='container'>
            <n-card class="perfil-card" size="small">
                <div class="campos-perfil">
                    <h3 class="grupo-campo-titulo sem-topo">Entrega local</h3>
                    <!-- Caixas e cidades gravam NA HORA (2026-10-10); a taxa grava
                         ao sair do campo, no Enter e no botão "Salvar"
                         (2026-10-25; máscara de centavos em 2026-11-27). Ver gravarEntrega. -->
                    <n-checkbox v-model:checked="entregaForm.local_ativa" data-test="entrega-local-ativa" @update:checked="onLocalAtiva">
                        Faço entregas locais
                    </n-checkbox>
                    <n-form-item v-if="entregaForm.local_ativa" label="Taxa fixa de entrega" :show-feedback="false">
                        <div class="campo-com-salvar taxa-entrega">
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
                    <n-form-item v-if="entregaForm.local_ativa" label="Outras cidades onde entrego" :show-feedback="false">
                        <EntregaCidadesPicker
                            :model-value="entregaForm.cidades"
                            placeholder="Cidade/UF" data-test="entrega-cidades"
                            @update:model-value="onCidadesEntrega"
                        />
                    </n-form-item>
                    <p v-if="entregaForm.local_ativa" class="campo-explicacao">
                        Sua cidade já está incluída. As alterações são salvas na hora.
                    </p>

                    <!-- D117 (2026-12-05): o despacho só existe pela conta do
                         Melhor Envio. A conta vem primeiro; a chave só liga
                         com ela conectada (desligar é sempre possível). -->
                    <!-- id: o aviso do card da venda (nota anexada num pedido
                         cotado sem seguro) traz a pessoa para cá, já rolado. -->
                    <h3 id="melhor-envio" tabindex="-1" class="grupo-campo-titulo">Envio por transportadora</h3>
                    <MelhorEnvioConta @estado="onEstadoMelhorEnvio" />
                    <n-checkbox v-model:checked="entregaForm.correios" :disabled="correiosBloqueado || (!melhorEnvio.conectada && !entregaForm.correios)" data-test="entrega-correios" @update:checked="onCorreios">
                        Enviar produtos não perecíveis
                    </n-checkbox>
                    <AvisoConfiguracao v-if="melhorEnvio.carregado && !melhorEnvio.disponivel" data-test="despacho-indisponivel">
                        Envio por transportadora indisponível nesta feirinha.
                    </AvisoConfiguracao>
                    <AvisoConfiguracao v-else-if="correiosBloqueado || faltaConectarEnvio"
                        tipo="alerta" tom="atencao" :data-test="faltaConectarEnvio ? 'despacho-sem-conta' : undefined">
                        <template v-if="correiosBloqueado && faltaConectarEnvio">Para enviar, complete o <strong>cadastro fiscal</strong> e conecte o <strong>Melhor Envio</strong>.</template>
                        <template v-else-if="correiosBloqueado">Complete o <strong>cadastro fiscal</strong> para enviar.</template>
                        <template v-else>Conecte o <strong>Melhor Envio</strong> para enviar.</template>
                    </AvisoConfiguracao>
                    <AvisoConfiguracao v-if="despachoSemNota && !correiosBloqueado" tom="atencao" tipo="fiscal" data-test="despacho-sem-nota">
                        Sem nota fiscal, você não consegue gerar a etiqueta e precisa reembolsar o pedido.
                    </AvisoConfiguracao>
                    <p v-else-if="!correiosBloqueado && melhorEnvio.disponivel" class="campo-explicacao" data-test="despacho-com-nota">
                        Anexe a nota fiscal ao pedido para gerar a etiqueta.
                    </p>

                    <!-- Seguro do despacho: sempre ligado desde a D158 (todo
                         despacho sai com nota, e o Melhor Envio exige valor
                         segurado igual ao da nota). -->
                    <template v-if="entregaForm.correios">
                        <n-checkbox
                            :checked="seguroObrigatorio || entregaForm.seguro"
                            :disabled="seguroObrigatorio"
                            data-test="entrega-seguro"
                            @update:checked="onSeguro"
                        >
                            Incluir seguro no frete
                        </n-checkbox>
                        <AvisoSeguroEnvio :obrigatorio="seguroObrigatorio" :ativo="entregaForm.seguro" />
                    </template>

                    <!-- Retirada: frete 0, na MESMA área da entrega na cidade
                         (seu município + as cidades declaradas). -->
                    <h3 class="grupo-campo-titulo">Retirada no local</h3>
                    <n-checkbox v-model:checked="entregaForm.retirada" data-test="entrega-retirada" @update:checked="onRetirada">
                        Aceito retirada no meu endereço
                    </n-checkbox>
                    <AvisoConfiguracao v-if="entregaForm.retirada" tipo="local">
                        Retirada grátis para quem mora nas cidades atendidas. O comprador vê <strong>seu endereço</strong> ao escolher a entrega.
                    </AvisoConfiguracao>
                </div>
            </n-card>
        </div>

        <!--
          ── Dados financeiros ──
          O que você precisa para RECEBER. Sem "Comissão do grupo": a divisão
          por comissão é do grupo, não de uma pessoa.
        -->
        <section class="container pix-vendas" aria-labelledby="financeiro">
            <TituloSecaoPerfil secao="financeiro" />
            <n-card class="perfil-card" size="small">
                <div class="campos-perfil">
                    <!--
                      Ser vendedor é a aprovação da moderação (Tier 0), não um
                      campo: ligar abre o pedido; já aprovado, o switch fica
                      travado — quem revoga é a moderação.
                    -->
                    <div class="vendedor-toggle">
                        <div>
                            <h3 class="grupo-campo-titulo sem-topo">Vender na Feirinha</h3>
                            <p v-if="vendedorAprovado" class="situacao-venda autorizada">
                                <CheckmarkCircleOutline aria-hidden="true" /> Você já pode vender.
                            </p>
                            <p v-else-if="vendedorPendente" class="situacao-venda">Pedido em análise</p>
                            <p v-else-if="vendedorFaltaDocumento" class="situacao-venda">Falta enviar um documento</p>
                            <p v-else-if="vendedorRecusado" class="situacao-venda recusada">
                                {{ vendedorSolicitacao?.status === 'revogada' ? 'Autorização revogada' : 'Pedido recusado' }}
                            </p>
                            <p v-else-if="!vendedorInscricaoFechada" class="situacao-venda neutra">Ative para pedir autorização.</p>
                        </div>
                        <n-switch
                            aria-label="Vender na Feirinha"
                            :value="vendedorAprovado"
                            :disabled="vendedorAprovado || vendedorPendente || vendedorInscricaoFechada"
                            data-test="vendedor-switch"
                            @update:value="onToggleVendedor"
                        />
                    </div>
                    <AvisoVendaEmTeste v-if="vendedorInscricaoFechada" compacto data-test="vendedor-inscricao-fechada" />
                    <template v-else-if="vendedorFaltaDocumento || vendedorRecusado">
                        <p v-if="vendedorDetalhe" class="campo-explicacao">{{ vendedorDetalhe }}</p>
                        <n-button type="primary" size="small" data-test="vendedor-retomar" @click="showVendedorAutorizacao = true">
                            {{ vendedorFaltaDocumento ? 'Ver pedido e enviar documento' : 'Enviar novo pedido' }}
                        </n-button>
                    </template>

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
                    <AvisoConfiguracao v-if="cpfErro" tipo="alerta" tom="erro" data-test="receb-cpf-erro">{{ cpfErro }}</AvisoConfiguracao>
                    <!-- D106: com venda em análise ou aprovada, o CPF só muda por
                         pedido à moderação — o bloco abaixo trava o campo e
                         oferece o pedido de correção. -->
                    <CpfCorrecao @travado="(v: boolean) => { cpfTravado = v }" />
                    <h3 class="grupo-campo-titulo">Receber por Pix</h3>
                    <n-form-item label="Tipo de chave" :show-feedback="false">
                        <!-- Tipo e chave gravam juntos no "Salvar" da chave. -->
                        <n-select
                            v-model:value="recebForm.pix_key_type"
                            :options="pixTypeOptions"
                            placeholder="Selecione o tipo"
                            clearable
                            data-test="pix-tipo"
                        />
                    </n-form-item>
                    <n-form-item label="Chave Pix" :show-feedback="false">
                        <div class="campo-com-salvar">
                            <!-- CPF, CNPJ e telefone: teclado numérico e máscara
                                 conforme o tipo escolhido (InputChavePix). -->
                            <InputChavePix
                                v-model:value="recebForm.pix_key"
                                :tipo="recebForm.pix_key_type"
                                placeholder="Chave para receber as vendas"
                                data-test="receb-pix-key"
                                @keydown.enter.prevent="salvarPixKey"
                            />
                            <n-button strong size="small" type="primary" :disabled="!pixMudou" data-test="receb-pix-key-salvar" @click="salvarPixKey">Salvar</n-button>
                        </div>
                    </n-form-item>
                </div>
            </n-card>
        </section>

        <!--
          ── Cadastro fiscal ──
          "Qual destes você tem?" — deriva o perfil fiscal e decide quando a
          nota é exigida no pedido. Exigido para pedir autorização de vendedor,
          anunciar, cadastrar Pix e Correios. Banner de grace para vendedor
          aprovado antes do cadastro existir.
        -->
        <div class='container'>
            <TituloSecaoPerfil secao="fiscal" />
        </div>
        <div class='container'>
            <n-card class="perfil-card" size="small">
                <AvisoConfiguracao v-if="vendedorAprovado && cadastroFiscal && !cadastroFiscal.respondido"
                    tipo="fiscal" tom="atencao" class="antes-do-campo">
                    Complete o cadastro para anunciar e enviar por transportadora.
                    <template v-if="graceAteTexto">
                        Seus anúncios continuam no ar. Responda até <strong>{{ graceAteTexto }}</strong>.
                    </template>
                </AvisoConfiguracao>
                <h3 class="grupo-campo-titulo sem-topo">Qual documento você tem?</h3>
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
        <div v-if="caixaMensalidade?.visivel" class="container">
            <TituloSecaoPerfil secao="mensalidade" />
        </div>
        <div v-show="caixaMensalidade?.visivel" class="container">
            <MensalidadeCaixa ref="caixaMensalidade" class="perfil-card" />
        </div>

        <!--
          ── Notificações (2026-11-23) ──
          Liga e desliga os avisos (push) neste aparelho.
        -->
        <div class='container'>
            <TituloSecaoPerfil secao="notificacoes" />
        </div>
        <div class='container'>
            <NotificacoesConfig />
        </div>

        <div class='container'>
            <TituloSecaoPerfil secao="senha" />
        </div>
        <div class='container'>
            <!-- D166: quem entrou pelo Google e nunca cadastrou senha cadastra
                 aqui. O servidor pede o código mandado ao e-mail da conta. -->
            <n-card v-if="!temSenha" class="senha-card" size="small" data-test="cadastrar-senha">
                <n-space vertical :size="12">
                    <AvisoConfiguracao tipo="senha" tom="sucesso"><strong>Cadastre sua senha</strong> se você entrou pelo Google</AvisoConfiguracao>
                    <n-input
                        v-model:value="novaSenhaCadastro.novaSenha" type="password" show-password-on="click"
                        placeholder="Nova senha"
                        :maxlength="128" :disabled="cadastrandoSenha" autocomplete="new-password"
                    />
                    <p class="campo-explicacao">{{ dicaSenha }}</p>
                    <n-input
                        v-model:value="novaSenhaCadastro.confirmar" type="password" show-password-on="click"
                        placeholder="Repita a senha" :maxlength="128" :disabled="cadastrandoSenha"
                        autocomplete="new-password" @keyup.enter="cadastrarSenha"
                    />
                    <n-text v-if="erroSenhaCadastro" type="error">{{ erroSenhaCadastro }}</n-text>
                    <n-space justify="center">
                        <n-button type="primary" :loading="cadastrandoSenha" :disabled="!novaSenhaCadastro.novaSenha || !novaSenhaCadastro.confirmar" @click="cadastrarSenha">
                            Cadastrar senha
                        </n-button>
                    </n-space>
                </n-space>
            </n-card>
            <n-card v-else class="senha-card" size="small">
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
                            placeholder="Nova senha"
                            :maxlength="128"
                            :disabled="passwordSaving"
                        />
                    </n-form-item>
                    <p class="campo-explicacao dica-senha">{{ dicaSenha }}</p>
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
            <TituloSecaoPerfil secao="duas-etapas" />
        </div>

        <div class="container">
            <n-card class="twofa-card" size="small">
                <n-spin v-if="statusLoading" />
                <template v-else>
                    <div class="metodo">
                        <div class="metodo-topo">
                            <h3 class="grupo-campo-titulo sem-topo">Aplicativo autenticador</h3>
                            <n-tag size="small" round :type="mobileEnabled ? 'success' : 'default'">{{ mobileEnabled ? 'Ativo' : 'Inativo' }}</n-tag>
                            <n-tag v-if="mobileRequired" type="warning" size="small" round data-test="twofa-obrigatorio">Obrigatório</n-tag>
                        </div>
                        <AvisoConfiguracao v-if="mobileRequired || mobileEnabled" tipo="seguro"
                            :tom="mobileRequired ? 'atencao' : 'sucesso'" :data-test="mobileRequired ? 'twofa-obrigatorio-aviso' : undefined">
                            <p v-if="mobileRequired">Para administrar, use o código do aplicativo ao entrar.</p>
                            <p v-if="mobileEnabled">Guarde os códigos de backup caso perca o celular.</p>
                        </AvisoConfiguracao>
                        <p v-else class="campo-explicacao">Confirme o login com um código gerado no celular.</p>
                        <p v-if="mobileEnabled" class="campo-explicacao">
                            {{ backupCodesRemaining }} {{ backupCodesRemaining === 1 ? 'código de backup disponível' : 'códigos de backup disponíveis' }}
                        </p>
                        <div class="metodo-acoes">
                            <n-button v-if="!mobileEnabled" type="primary" size="small" :loading="actionLoading" @click="startSetup">Ativar aplicativo</n-button>
                            <template v-else>
                                <n-button size="small" :loading="actionLoading" @click="startRegenBackup">Gerar novos códigos de backup</n-button>
                                <n-button type="error" secondary size="small" :loading="actionLoading" @click="startDisable">Desativar aplicativo</n-button>
                            </template>
                        </div>
                    </div>
                    <div class="metodo">
                        <div class="metodo-topo">
                            <h3 class="grupo-campo-titulo sem-topo">Código por e-mail</h3>
                            <n-tag size="small" round :type="emailEnabled && !mobileRequired ? 'success' : 'default'">
                                {{ emailEnabled ? (mobileRequired ? 'Pausado' : 'Ativo') : 'Inativo' }}
                            </n-tag>
                        </div>
                        <AvisoConfiguracao v-if="mobileRequired" tipo="email" tom="atencao" :data-test="emailEnabled ? 'twofa-email-suspenso' : undefined">
                            Com o aplicativo obrigatório, o login não aceita códigos por e-mail.
                            <template v-if="emailEnabled">Sua escolha fica salva.</template>
                        </AvisoConfiguracao>
                        <AvisoConfiguracao v-else-if="emailEnabled" tipo="email" tom="sucesso">
                            A cada login, você recebe um <strong>código por e-mail</strong>.
                        </AvisoConfiguracao>
                        <p v-else class="campo-explicacao">Receba um código por e-mail a cada login.</p>
                        <div class="metodo-acoes">
                            <n-button v-if="!emailEnabled" type="primary" size="small" :loading="emailActionLoading" @click="startEnableEmail">Ativar por e-mail</n-button>
                            <n-button v-else type="error" secondary size="small" :loading="emailActionLoading" @click="startDisableEmail">Desativar por e-mail</n-button>
                        </div>
                    </div>
                </template>
            </n-card>
        </div>

        <!-- ── Modal: Confirmar senha antes de ativar 2FA ── -->
        <n-modal v-model:show="showSetupPasswordModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Confirmar identidade" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <n-text depth="3">Digite sua senha para configurar o aplicativo.</n-text>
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
                </n-space>
              <template #footer>
                <div class="acoes-confirmacao">
                  <n-button secondary :disabled="setupPasswordLoading" @click="showSetupPasswordModal = false; setupPasswordData.senha = ''; setupPasswordError = null">Cancelar</n-button>
                  <n-button type="primary" :loading="setupPasswordLoading" @click="confirmSetupPassword">Continuar</n-button>
                </div>
              </template>
            </n-card>
        </n-modal>

        <!-- ── Modal: Ativar 2FA — passo 1: QR code ── -->
        <n-modal v-model:show="showSetupModal" :mask-closable="false" :closable="false">
            <n-card style="width: 480px" title="Ativar aplicativo autenticador" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-spin v-if="setupLoading" style="display: flex; justify-content: center; padding: 24px;" />

                <template v-else-if="setupStep === 'qr'">
                    <n-space vertical size="large">
                        <n-text>
                            Escaneie o QR Code com o aplicativo autenticador.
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

                        <div class="acoes-confirmacao">
                          <n-button secondary :disabled="setupLoading" @click="cancelSetup">Cancelar</n-button>
                          <n-button type="primary" @click="setupStep = 'verify'">
                              Já escaneei — verificar código
                          </n-button>
                        </div>
                    </n-space>
                </template>

                <template v-else-if="setupStep === 'verify'">
                    <n-space vertical size="large">
                        <n-text>
                            Digite os 6 números que aparecem no aplicativo.
                        </n-text>
                        <n-form ref="verifyFormRef" :model="verifyData" :rules="codeRules" @submit.prevent="confirmSetup">
                            <n-form-item label="Código do aplicativo" path="code">
                                <n-input
                                    v-model:value="verifyData.code"
                                    placeholder="000000"
                                    maxlength="6"
                                    :input-props="{ inputmode: 'numeric', autocomplete: 'one-time-code' }"
                                    @keyup.enter="confirmSetup"
                                />
                            </n-form-item>
                        </n-form>
                        <n-alert v-if="setupError" type="error" :title="setupError" closable @close="setupError = null" />
                        <div class="acoes-confirmacao">
                          <n-button secondary @click="setupStep = 'qr'">Voltar</n-button>
                          <n-button type="primary" :loading="setupLoading" @click="confirmSetup">Ativar aplicativo</n-button>
                        </div>
                    </n-space>
                </template>

                <template v-else-if="setupStep === 'done'">
                    <n-space vertical size="large">
                        <n-result status="success" title="Aplicativo ativado!" />

                        <AvisoConfiguracao tipo="alerta" tom="atencao" titulo="Salve os códigos de backup agora">
                            Se perder o celular, use um deles para entrar. <strong>Eles só aparecem uma vez.</strong>
                        </AvisoConfiguracao>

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
                            <n-button type="primary" @click="closeSetup">Já salvei os códigos</n-button>
                        </n-space>
                    </n-space>
                </template>
            </n-card>
        </n-modal>

        <!-- ── Modal: Desativar 2FA ── -->
        <n-modal v-model:show="showDisableModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Desativar aplicativo autenticador" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <AvisoConfiguracao tipo="alerta" tom="atencao" titulo="Sua conta ficará menos protegida">
                        Confirme com sua senha e o código do aplicativo ou de backup.
                    </AvisoConfiguracao>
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
                </n-space>
              <template #footer>
                <div class="acoes-confirmacao">
                  <n-button secondary :disabled="disableLoading" @click="showDisableModal = false; disableData.senha = ''; disableData.codigo = ''; disableError = null">Cancelar</n-button>
                  <n-button type="error" :loading="disableLoading" @click="confirmDisable">Desativar aplicativo</n-button>
                </div>
              </template>
            </n-card>
        </n-modal>

        <!-- ── Modal: Confirmar ativação de email 2FA ── -->
        <n-modal v-model:show="showEnableEmailModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Ativar código por e-mail" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <AvisoConfiguracao v-if="mobileRequired" tipo="email" tom="atencao">
                        Sua escolha ficará salva. O login só aceitará e-mail quando o aplicativo deixar de ser obrigatório.
                    </AvisoConfiguracao>
                    <AvisoConfiguracao v-else tipo="email">Vamos enviar um código por e-mail a cada login.</AvisoConfiguracao>
                    <n-alert v-if="enableEmailError" type="error" :title="enableEmailError" closable @close="enableEmailError = null" />
                </n-space>
              <template #footer>
                <div class="acoes-confirmacao">
                  <n-button secondary :disabled="emailActionLoading" @click="showEnableEmailModal = false; enableEmailError = null">Cancelar</n-button>
                  <n-button type="primary" :loading="emailActionLoading" @click="confirmEnableEmail">Ativar código por e-mail</n-button>
                </div>
              </template>
            </n-card>
        </n-modal>

        <!-- ── Modal: Desativar email 2FA (confirmação de senha) ── -->
        <n-modal v-model:show="showDisableEmailModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Desativar código por e-mail" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <AvisoConfiguracao tipo="alerta" tom="atencao" titulo="Sua conta ficará menos protegida">
                        Confirme com sua senha e o código enviado por e-mail.
                    </AvisoConfiguracao>
                    <!-- 2026-10-13: senha E o código enviado ao e-mail ao abrir este
                         modal (prova de que a pessoa ainda lê a caixa protegida). -->
                    <AvisoConfiguracao v-if="disableEmailOtpEnviado" tipo="email" tom="sucesso">
                        Enviamos um código de 6 dígitos por e-mail. Ele vale por 10 minutos.
                    </AvisoConfiguracao>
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
                                :input-props="{ inputmode: 'numeric', autocomplete: 'one-time-code' }"
                                @keyup.enter="confirmDisableEmail"
                            />
                        </n-form-item>
                    </n-form>
                    <n-button text size="small" :loading="disableEmailOtpEnviando" @click="enviarOtpDesativarEmail">
                        Reenviar código
                    </n-button>
                    <n-alert v-if="disableEmailError" type="error" :title="disableEmailError" closable @close="disableEmailError = null" />
                </n-space>
              <template #footer>
                <div class="acoes-confirmacao">
                  <n-button secondary :disabled="emailActionLoading" @click="showDisableEmailModal = false; disableEmailData.senha = ''; disableEmailData.codigo = ''; disableEmailError = null">Cancelar</n-button>
                  <n-button type="error" :loading="emailActionLoading" @click="confirmDisableEmail">Desativar código por e-mail</n-button>
                </div>
              </template>
            </n-card>
        </n-modal>

        <!-- ── Modal: Confirmar senha para novos códigos de backup ── -->
        <n-modal v-model:show="showBackupConfirmModal" :mask-closable="false" :closable="false">
            <n-card style="width: 400px" title="Confirmar identidade" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <AvisoConfiguracao tipo="alerta" tom="atencao" titulo="Os códigos antigos deixarão de valer">
                        Confirme com sua senha e o código do aplicativo.
                    </AvisoConfiguracao>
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
                </n-space>
              <template #footer>
                <div class="acoes-confirmacao">
                  <n-button secondary :disabled="regenLoading" @click="showBackupConfirmModal = false; regenData.senha = ''; regenData.codigo = ''; regenError = null">Cancelar</n-button>
                  <n-button type="primary" :loading="regenLoading" @click="confirmRegen">Gerar novos códigos</n-button>
                </div>
              </template>
            </n-card>
        </n-modal>

        <!-- ── Modal: Novos códigos de backup ── -->
        <n-modal v-model:show="showBackupModal" :mask-closable="false" :closable="false">
            <n-card style="width: 440px" title="Novos códigos de backup" :bordered="false" size="huge" role="dialog" aria-modal="true">
                <n-space vertical size="large">
                    <AvisoConfiguracao tipo="alerta" tom="atencao" titulo="Os códigos antigos perderam a validade">
                        Guarde os novos códigos em local seguro. <strong>Eles só aparecem uma vez.</strong>
                    </AvisoConfiguracao>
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
            <TituloSecaoPerfil secao="termos" />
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
                <TituloSecaoPerfil secao="conta-anterior" />
            </div>
            <div class='container'>
                <n-card class="perfil-card" size="small" data-test="conta-anterior">
                    <AvisoConfiguracao tipo="ok" tom="sucesso" titulo="Histórico recuperado" detalhes="O que foi recuperado?">
                        A conta apagada em {{ fmtData(contaAnterior.apagada_em) }} foi vinculada em {{ fmtData(contaAnterior.vinculada_em) }}.
                        <template #detalhes>
                            Registros fiscais ({{ contaAnterior.cadastro_fiscal_historico.length }}), compras ({{ contaAnterior.compras.length }})
                            e vendas ({{ contaAnterior.vendas.length }}). Veja a lista completa em “Meus dados”.
                        </template>
                    </AvisoConfiguracao>
                </n-card>
            </div>
        </template>

        <!-- ── Meus dados: cópia dos dados pessoais (LGPD art. 18) ── -->
        <div class='container'>
            <TituloSecaoPerfil secao="dados" />
        </div>
        <div class='container'>
            <n-card class="perfil-card" size="small">
                <AvisoConfiguracao tipo="dados" class="antes-do-campo" detalhes="O que vem no arquivo?">
                    Baixe uma cópia dos seus dados, sem senhas ou códigos de segurança.
                    <template #detalhes>
                        Inclui cadastro, contatos, endereços, aceites, grupos, produção, finanças pessoais, compras, vendas, mensagens enviadas e histórico de acessos.
                    </template>
                </AvisoConfiguracao>
                <n-space justify="center">
                    <n-button type="primary" size="small" :loading="baixandoDados" @click="baixarMeusDados">
                        Baixar meus dados
                    </n-button>
                </n-space>
            </n-card>
        </div>

        <!-- ── Zona de perigo: apagar a própria conta (LGPD) ── -->
        <div class='container'>
            <TituloSecaoPerfil secao="apagar-conta" />
        </div>
        <div class='container'>
            <n-card class="perfil-card" size="small">
                <AvisoConfiguracao tipo="apagar" tom="perigo" titulo="Exclusão em 30 dias" class="antes-do-campo" detalhes="Quais dados ficam guardados?">
                    Você sai de todos os aparelhos e seus anúncios somem da vitrine na hora.
                    Para cancelar, entre de novo antes do prazo e escolha <strong>Manter minha conta</strong>.
                    <template #detalhes>
                        Dados fiscais ficam por 6 anos e registros de acesso por 2 anos, conforme a Política de Privacidade.
                        Após os 30 dias, apagamos nome, e-mail, contatos, endereços, documentos enviados e chave Pix.
                    </template>
                </AvisoConfiguracao>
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
            <AvisoConfiguracao tipo="apagar" tom="perigo" class="antes-do-campo">
                Você sai agora e a conta será apagada em <strong>30 dias</strong>.
                Para cancelar, entre antes do prazo e escolha “Manter minha conta”.
            </AvisoConfiguracao>
            <p style="margin: 0 0 8px; font-size: 13px;">
                Digite <strong>APAGAR</strong>{{ temSenha ? ' e sua senha' : '' }} para confirmar.
            </p>
            <n-input v-model:value="confirmacaoApagar" placeholder="APAGAR" :disabled="apagandoConta" />
            <!-- Senha (2026-10-21): prova que é a dona, não só alguém com a
                 sessão aberta. Quem entrou só pelo Google não tem senha e o
                 servidor dispensa o campo. -->
            <n-input
                v-model:value="senhaApagar"
                type="password"
                show-password-on="click"
                :placeholder="temSenha ? 'Sua senha' : 'Sem senha? Deixe em branco'"
                :disabled="apagandoConta"
                style="margin-top: 8px;"
            />
            <template #footer>
                <div class="acoes-confirmacao">
                  <n-button secondary :disabled="apagandoConta" @click="showApagarConta = false">Cancelar</n-button>
                  <n-button
                      type="error"
                      :loading="apagandoConta"
                      :disabled="confirmacaoApagar.trim().toUpperCase() !== 'APAGAR'"
                      @click="apagarMinhaConta"
                  >
                      Confirmar exclusão
                  </n-button>
                </div>
            </template>
        </n-modal>

        </template>

        <!-- Pedido de autorização de vendedor (Tier 0) — mesmo fluxo do Mercado. -->
        <VendedorOnboarding v-model:show="showVendedorAutorizacao" @liberado="carregarTierVendedor" />
        <ConfirmarSenhaModal ref="senhaPix" texto="Trocar a chave Pix muda para onde vão os seus próximos pagamentos. Digite a sua senha para confirmar." />
    </n-dialog-provider>
</template>

<script setup lang="ts">
import { CheckmarkCircleOutline } from '@vicons/ionicons5'
import AbasMenu from '../components/AbasMenu.vue'
import { cabecalhoDeSessao, CREDENCIAIS_DA_SESSAO } from '../utils/sessaoNoPedido'
import AvisoVendaEmTeste from '../components/AvisoVendaEmTeste.vue'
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
import AvisoConfiguracao from '../components/AvisoConfiguracao.vue'
import ConfirmarSenhaModal from '../components/ConfirmarSenhaModal.vue'
import AvisoSeguroEnvio from '../components/AvisoSeguroEnvio.vue'
import DocumentoLegalBotao from '../components/DocumentoLegalBotao.vue'
import MensalidadeCaixa from '../components/MensalidadeCaixa.vue'
import NotificacoesConfig from '../components/NotificacoesConfig.vue'
import IndiceConfiguracoes from '../components/IndiceConfiguracoes.vue'
import TituloSecaoPerfil from '../components/TituloSecaoPerfil.vue'
import { irParaSecaoAoChegar } from '../utils/secoesPerfil'
import OpcaoPrivacidade from '../components/OpcaoPrivacidade.vue'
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

const caixaMensalidade = ref<InstanceType<typeof MensalidadeCaixa> | null>(null)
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
const abasPerfil = {
    grupos: { icone: 'grupos', rotulo: 'Meus grupos' },
    'meu-perfil': { icone: 'perfil', rotulo: 'Meu perfil' },
    perfil: { icone: 'configuracoes', rotulo: 'Configurações', titulo: 'Configurações do perfil' },
} as const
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
      message.error('O @ precisa ter pelo menos 2 letras ou números')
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
// (nao_contribuinte) pode ligar o despacho (D112), mas a etiqueta de cada
// pedido só sai com a nota fiscal anexada (D158); a tela avisa.
const cadastroFiscal = ref<CadastroFiscalDto | null>(null)
const correiosBloqueado = computed(() => !cadastroFiscal.value || !cadastroFiscal.value.respondido)
const despachoSemNota = computed(() => cadastroFiscal.value?.perfil_fiscal === 'nao_contribuinte')
// Todo despacho sai com nota, logo com seguro (regra do servidor: despachoLevaSeguro, D158).
const seguroObrigatorio = computed(() => true)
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
const vendedorDetalhe = computed(() => vendedorFaltaDocumento.value
  ? vendedorSolicitacao.value?.documento_pedido
  : vendedorSolicitacao.value?.rejection_reason)

async function carregarTierVendedor() {
  try {
    const r = await api.get('/auth/vendedor/tier')
    if (r.ok) {
      const t = await r.json()
      vendedorAprovado.value = t?.anunciar?.requisitos?.aprovado_como_vendedor === true
      vendedorTesteFechado.value = t?.anunciar?.teste_fechado?.ativo === true && t?.anunciar?.teste_fechado?.inscricao_aberta !== true
      const sol = t?.anunciar?.solicitacao
      vendedorSolicitacao.value = sol
        ? { status: String(sol.status), rejection_reason: sol.rejection_reason ?? null, documento_pedido: sol.documento_pedido ?? null }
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
const senhaPix = ref<InstanceType<typeof ConfirmarSenhaModal> | null>(null)
const cpfErro = ref<string | null>(null)
/** D106: quem vende (em análise ou aprovada) não troca o CPF direto. */
const cpfTravado = ref(false)
async function gravarRecebimento(patch: Record<string, unknown>, reverter: () => void, okMsg: string): Promise<boolean> {
  try {
    const r = await api.put('/auth/profile/recebimento', patch)
    const data = await r.json().catch(() => ({}))
    // A04-1: trocar uma chave Pix que já recebe pede a senha. A janela repete
    // o pedido com a senha e só fecha quando o servidor aceita ou a pessoa desiste.
    if (!r.ok && data?.code === 'SENHA_EXIGIDA' && senhaPix.value) {
      return await new Promise<boolean>((resolve) => {
        senhaPix.value!.pedir(async (senha) => {
          const r2 = await api.put('/auth/profile/recebimento', { ...patch, senhaAtual: senha })
          const d2 = await r2.json().catch(() => ({}))
          if (!r2.ok) return { ok: false, erro: d2?.error ?? 'Falha ao salvar dados financeiros' }
          message.success(okMsg)
          resolve(true)
          return { ok: true }
        }, () => { reverter(); resolve(false) })
      })
    }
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
const faltaConectarEnvio = computed(() => melhorEnvio.value.carregado && melhorEnvio.value.disponivel && !melhorEnvio.value.conectada)
function onEstadoMelhorEnvio(v: { disponivel: boolean; conectada: boolean }) {
  melhorEnvio.value = { carregado: true, ...v }
  // Desconectou: o servidor já desligou o despacho junto.
  if (!v.conectada) entregaForm.value.correios = false
}
function onCorreios(v: boolean) {
  void gravarEntrega({ envio_correios: v }, () => { entregaForm.value.correios = !v }, v ? 'Envio por transportadora ativado' : 'Envio por transportadora desativado')
}
function onSeguro(v: boolean) {
  entregaForm.value.seguro = v
  void gravarEntrega({ despacho_com_seguro: v }, () => { entregaForm.value.seguro = !v }, v ? 'Seguro incluído no frete' : 'Seguro desativado')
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
      message.success(v ? 'Grupos incluídos no perfil' : 'Grupos ocultos no perfil')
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
      // Ligado na aba "Meu perfil": recarrega a página para ela abrir já com o
      // perfil público de verdade (pedido de 2026-12-20), em vez de só encaixar
      // a vitrine na tela que estava aberta.
      if (v && activeSubTab.value === 'meu-perfil') { window.location.reload(); return }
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
      credentials: CREDENCIAIS_DA_SESSAO,
      headers: {
        ...cabecalhoDeSessao(),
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
    authStore.atualizarFoto(avatarUrl.value)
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
      message.error(data?.error ?? 'Erro ao salvar o @')
      return
    }
    originalSlug.value = data.username_slug
    slugInput.value    = data.username_slug
    message.success('@ atualizado')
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
    message.success('Visibilidade salva')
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
const dicaSenha = 'Use 8 ou mais caracteres, com maiúscula, minúscula, número e símbolo.'
const passwordFormRef = ref<FormInst | null>(null)
const passwordSaving  = ref(false)
const passwordData    = ref({
  senhaAtual: '',
  novaSenha: '',
  confirmarNovaSenha: '',
})

const PASSWORD_PATTERN = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]+$/

// D166: primeira senha de quem entrou pelo Google. `temSenha` vem do status do
// 2FA; até ele chegar, a tela mostra o formulário de sempre ("Alterar senha").
const temSenha = ref(true)
const cadastrandoSenha = ref(false)
const novaSenhaCadastro = ref({ novaSenha: '', confirmar: '' })
const erroSenhaCadastro = computed(() => {
  const { novaSenha, confirmar } = novaSenhaCadastro.value
  if (!novaSenha) return ''
  if (novaSenha.length < 8) return 'Mínimo 8 caracteres'
  if (!PASSWORD_PATTERN.test(novaSenha)) return 'Use ao menos: 1 minúscula, 1 maiúscula, 1 número e 1 símbolo (@$!%*?&)'
  if (confirmar && confirmar !== novaSenha) return 'As duas senhas não são iguais'
  return ''
})
async function cadastrarSenha() {
  const { novaSenha, confirmar } = novaSenhaCadastro.value
  if (cadastrandoSenha.value || !novaSenha || !confirmar) return
  if (erroSenhaCadastro.value || novaSenha !== confirmar) { message.error(erroSenhaCadastro.value || 'As duas senhas não são iguais'); return }
  cadastrandoSenha.value = true
  try {
    // O servidor responde pedindo o código do e-mail; a janela de confirmação
    // abre sozinha e este mesmo pedido é repetido depois (utils/api.ts).
    const res = await api.post('/auth/senha/cadastrar', { novaSenha })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      if (data?.code !== 'CONFIRMACAO_EXIGIDA') message.error(data?.error ?? 'Não foi possível cadastrar a senha')
      return
    }
    novaSenhaCadastro.value = { novaSenha: '', confirmar: '' }
    temSenha.value = true
    message.success(data?.message ?? 'Senha cadastrada')
  } catch { message.error('Erro de conexão') }
  finally { cadastrandoSenha.value = false }
}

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
    temSenha.value             = status.tem_senha !== false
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
    irParaSecaoAoChegar('melhor-envio')
  }
  // D166: "Cadastrar senha" (aviso global) chega com #senha.
  if (route.hash === '#senha') {
    await nextTick()
    irParaSecaoAoChegar('senha')
  }
})
// Já nesta tela, quem rola é o próprio aviso (main.ts).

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
    setupPasswordError.value = result.error ?? 'Não foi possível configurar o aplicativo'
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
    disableError.value = result.error ?? 'Não foi possível desativar o aplicativo'
    return
  }
  showDisableModal.value     = false
  disableData.value.senha    = ''
  disableData.value.codigo   = ''
  mobileEnabled.value        = false
  backupCodesRemaining.value = 0
  message.success('Aplicativo autenticador desativado')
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
    enableEmailError.value = result.error ?? 'Não foi possível ativar o código por e-mail'
    return
  }
  showEnableEmailModal.value = false
  emailEnabled.value         = true
  message.success('Código por e-mail ativado')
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
    disableEmailError.value = result.error ?? 'Não foi possível desativar o código por e-mail'
    return
  }
  showDisableEmailModal.value   = false
  disableEmailData.value.senha  = ''
  disableEmailData.value.codigo = ''
  emailEnabled.value           = false
  message.success('Código por e-mail desativado')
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
  if (t && p) return 'Aceitar Termos de Uso e Política de Privacidade'
  if (t) return 'Aceitar Termos de Uso'
  return 'Aceitar Política de Privacidade'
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
useBackButtonClose(showApagarConta)
</script>

<style scoped lang="sass">
@use "./configuracoesPerfil"

// Verde no perfil pessoal. O grupo mantém o âmbar dos componentes compartilhados.
.indice-pessoal, .container
    --secao-cor: #85e9af
    --subtitulo-cor: #a3d7ba
    --secao-fundo: #14231c
    --secao-borda: #397b59
    --secao-realce: #214730


// Cards read as plain panels — no outline box (mirrors AtualizarGrupo).
:deep(.n-card.n-card--bordered)
    border: none

// In-card n-dividers keep their centred label but lose the horizontal rule —
// the section-title lines above are the only divider mark (mirrors AtualizarGrupo).
:deep(.n-divider:not(.n-divider--vertical) .n-divider__line)
    background-color: transparent

.dica-senha
    margin-bottom: 8px

.antes-do-campo
    margin-bottom: 14px

.metodo
    display: grid
    grid-template-columns: minmax(0, 1fr)
    gap: 12px
    & + &
        margin-top: 20px
        padding-top: 20px
        border-top: 1px solid #ffffff1c

.metodo-topo, .metodo-acoes
    display: flex
    align-items: center
    gap: 8px
    flex-wrap: wrap

.metodo-acoes
    justify-content: center

.docs-legais
    display: flex
    flex-direction: column
    gap: 24px
    padding: 8px 0

// O .container é flex em linha (centraliza um card só); aqui são vários
// blocos, um embaixo do outro: aviso, mensagem e, por último, o interruptor.
.meu-perfil-topo
    flex-direction: column
    align-items: center
    > .meu-perfil-vazio, > .perfil-card, > .meu-perfil-privacidade
        width: 100%
        max-width: 600px

.meu-perfil-privacidade
    margin: 14px 0 12px
    border-radius: 14px
    overflow: hidden
    background: var(--janela-fundo)
    border: 1px solid var(--janela-borda)

.meu-perfil-vazio
    margin-block: 16px 12px

.meu-perfil-sem-slug
    margin: 0
    text-align: center
    text-wrap: balance
    line-height: 1.5
    strong
        color: var(--secao-cor)

.meu-perfil-cta
    background-color: rgb(24, 24, 28)

</style>
