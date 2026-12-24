<template>
    <n-dialog-provider>
        <!--
          Subabas no topo: Perfil | Configurações na faixa do TopMenu
          (#topmenu-actions-slot), como Plantas e o Perfil pessoal fazem.
          Perfil é a vitrine do grupo (GrupoPerfil, a mesma página que o
          comprador abre pelo card do produto, com Produtos | Membros na barra
          de baixo — 2026-10-23, pedido da operadora: antes as duas metades
          eram abas aqui no topo, e a vitrine vista pela aba Perfil ficava
          diferente da vista pelo Mercado); Configurações é esta tela. A ordem
          é a do swipe (useSubTabSwipe) e a do pouso vindo de Plantas
          (subabas.ts).
        -->
        <Teleport to="#topmenu-actions-slot">
            <AbasMenu
                :value="subabaAtiva"
                :abas="abasGrupo"
                :ordem="SUBABAS_GRUPO"
                class="grupo-subtabs"
                @update:value="onSubabaChange"
            />
        </Teleport>

        <!-- Subaba Perfil (a vitrine do grupo) — everything below is
             the settings view. -->
        <GrupoPerfil v-if="isPerfilView" />
        <template v-else>
        <n-spin v-if="grupoLoading" style="display: flex; justify-content: center; padding: 40px;" />
        <template v-else-if="!grupo">
            <div class="container">
                <TituloSticky texto="Grupo não encontrado" icone="grupos" />
            </div>
        </template>
        <template v-else>
            <!--
              Access tag. This screen is the grupo's own settings, so the level
              comes straight from `can_manage` (the perfil/gerenciar grant)
              rather than from a funcionalidade lookup — and unlike the other
              surfaces it shows even outside the grupo lens, since you can open
              a grupo's settings from /grupos while acting as yourself.
            -->
            <AcessoTag :nivel="grupo.can_manage ? 'gerenciar' : 'visualizar'" />
            <!-- 2026-10-23 (pedido da operadora): o título diz o que a tela é
                 ("Configurações do perfil", com a engrenagem), como na tela
                 da pessoa; o nome do grupo está no cabeçalho logo abaixo. -->
            <div class="container">
                <TituloSticky texto="Configurações do perfil" icone="configuracoes" />
            </div>

            <IndiceConfiguracoes :secoes="[
                'membros', 'entregas', 'bloqueados', 'dia-do-repasse', 'fiscal',
                caixaMensalidade?.visivel ? 'mensalidade' : null, 'financeiro',
            ]" />

            <!--
              ── Identidade ──
              UserProfile-style header (logo + nome + @slug + descrição)
              replacing the old "Logo do grupo" / "Nome do grupo" / "Descrição"
              form sections — each field edits inline via its pencil. The slug
              moved here from Dados básicos so the grupo's identity lives in
              one place.
            -->
            <div class="container">
                <PerfilHeader
                    :avatar-url="logoUrl"
                    :nome="grupo.nome"
                    :slug="grupo.username_slug"
                    :bio="bioAtual"
                    :editavel="grupo.can_manage"
                    :salvando="identidadeSaving"
                    :pode-remover-avatar="true"
                    slug-hint="Apenas letras minúsculas, números e hifens. Mínimo 2 caracteres."
                    com-contatos
                    com-endereco-principal
                    :whatsapps="whatsappsHeader"
                    :redes-sociais="sociaisHeader"
                    :enderecos="enderecosHeader"
                    :buscar-cep="buscarCepHeader"
                    com-horarios
                    :horario-pedidos="horarioPedidos"
                    :horario-entregas="horarioEntregas"
                    @salvar="onSalvarIdentidade"
                    @trocar-avatar="handleTrocarLogo"
                    @remover-avatar="handleClearLogo"
                    @adicionar-whatsapp="handleAddWhatsapp"
                    @remover-whatsapp="handleRemoveWhatsapp"
                    @adicionar-social="handleAddSocial"
                    @remover-social="handleRemoveSocial"
                    @adicionar-endereco="handleAddEndereco"
                    @remover-endereco="handleRemoveEndereco"
                    @endereco-principal="handleSetEnderecoPrincipal"
                    @alterar-publico="handleAlterarPublico"
                    @salvar-horario="salvarHorario"
                >
                    <!--
                      Privacidade da vitrine no canto superior direito do
                      cabeçalho — só para quem administra; membro sem gerência
                      não muda o estado do grupo. Grava na hora (gravarCampoGrupo).
                    -->
                    <template v-if="grupo.can_manage" #acoes>
                        <n-switch
                            v-model:value="basicForm.perfil_publico"
                            :disabled="basicSaving"
                            size="small"
                            data-test="grupo-perfil-publico"
                            @update:value="(v: boolean) => gravarCampoGrupo({ perfil_publico: v }, ['perfil_publico'], () => { basicForm.perfil_publico = !v }, v ? 'Perfil do grupo público' : 'Perfil do grupo privado')"
                        >
                            <template #checked>Público</template>
                            <template #unchecked>Privado</template>
                        </n-switch>
                        <span class="privacidade-hint">
                            {{ basicForm.perfil_publico
                                ? 'Qualquer pessoa vê o grupo'
                                : 'Só quem participa vê o grupo' }}
                        </span>
                        <!-- 2026-12-05 (D116): anúncios do grupo no catálogo que
                             outras feirinhas leem. Só com a federação ligada. -->
                        <template v-if="federacao">
                            <n-switch
                                v-model:value="basicForm.anuncios_viajam"
                                :disabled="basicSaving"
                                size="small"
                                data-test="grupo-anuncios-viajam"
                                @update:value="(v: boolean) => gravarCampoGrupo({ anuncios_viajam: v }, ['anuncios_viajam'], () => { basicForm.anuncios_viajam = !v }, v ? 'Os anúncios do grupo podem aparecer em outras feirinhas' : 'Os anúncios do grupo ficam só nesta feirinha')"
                            >
                                <template #checked>Outras feirinhas</template>
                                <template #unchecked>Outras feirinhas</template>
                            </n-switch>
                            <span class="privacidade-hint">
                                {{ basicForm.anuncios_viajam
                                    ? 'Os anúncios do grupo podem aparecer em outras feirinhas; a venda continua aqui'
                                    : 'Os anúncios do grupo aparecem só nesta feirinha' }}
                            </span>
                        </template>
                    </template>
                </PerfilHeader>
            </div>

            <!-- ── Membros ── -->
            <div class="container">
                <TituloSecaoPerfil secao="membros" />
            </div>
            <!-- 2026-10-22: o grupo depende de uma pessoa só. Mesmo aviso que
                 um banco dá sobre o código de backup: se ela faltar (doença,
                 morte, desinteresse), ninguém traz outra para administrar.
                 Some assim que uma segunda pessoa tiver acesso total. -->
            <div v-if="grupo.can_manage && grupo.gestores === 1" class="container">
                <n-alert type="error" :show-icon="true" title="Só uma pessoa administra este grupo" data-test="aviso-gestora-unica">
                    Se ela faltar, ninguém consegue trazer outra pessoa para administrar, nem pedir a autorização
                    de venda. Conceda <strong>perfil / gerenciar</strong> a mais alguém de confiança, logo abaixo.
                    <template v-if="convitePerfilPendente"> O convite de acesso total já enviado passa a contar quando a pessoa aceitar.</template>
                </n-alert>
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <n-spin v-if="membersLoading" />
                    <template v-else>
                        <n-empty v-if="members.length === 0" description="Nenhum membro" style="margin-bottom: 12px;" />
                        <n-space v-else vertical size="medium" style="margin-bottom: 16px;">
                            <n-card v-for="m in members" :key="m.id" size="small" :bordered="true">
                                <n-space vertical size="small">
                                    <!--
                                      Mesmo formato do vendedor no card do
                                      produto: avatar + nome (e-mail embaixo),
                                      levando ao perfil público. Sem slug não
                                      há perfil para abrir — aí a linha fica
                                      só informativa.
                                    -->
                                    <div
                                        class="membro-linha"
                                        :class="{ 'is-link': !!m.username_slug }"
                                        @click="irPerfilMembro(m)"
                                    >
                                        <n-avatar
                                            v-if="m.avatar_url"
                                            round
                                            :size="28"
                                            class="membro-avatar"
                                            :src="m.avatar_url"
                                            object-fit="cover"
                                        />
                                        <n-avatar v-else round :size="28" class="membro-avatar">
                                            {{ iniciaisMembro(m) }}
                                        </n-avatar>
                                        <div class="membro-textos">
                                            <span class="membro-nome" :class="{ 'is-link': !!m.username_slug }">{{ m.nome || m.email || m.username_slug || 'Membro' }}</span>
                                            <span v-if="m.nome && m.email" class="membro-email">{{ m.email }}</span>
                                        </div>
                                        <n-tag v-if="m.id === String(authStore.user?.id)" type="success" size="small">Você</n-tag>
                                        <n-tag v-if="m.is_creator" type="success" size="small">
                                            Criador
                                        </n-tag>
                                        <!-- "i" (2026-10-22): o histórico de acessos desta pessoa — toda
                                             concessão e revogação, e quando entrou, saiu e voltou. Só para
                                             quem gerencia; pessoa sem conta não tem acessos. -->
                                        <n-button
                                            v-if="grupo.can_manage && !m.sem_conta"
                                            size="tiny" round secondary class="info-btn membro-info"
                                            title="Histórico de acessos desta pessoa"
                                            data-test="membro-historico"
                                            @click.stop="abrirHistoricoMembro(m.id, m.nome || m.email || m.username_slug || 'Membro')"
                                        >
                                            <span class="info-i">i</span>
                                        </n-button>
                                        <!-- Convite ainda não respondido: a pessoa aparece
                                             aqui (senão some do radar de quem convidou),
                                             mas ainda não é membro. Fechar a tag cancela. -->
                                        <n-tag v-if="m.pending" type="warning" size="small">
                                            Convite pendente
                                        </n-tag>
                                        <!-- D42: pessoa do grupo sem conta — está no quadro, não tem login. -->
                                        <n-tag v-else-if="m.sem_conta" type="warning" size="small" data-test="membro-sem-conta">
                                            Sem conta
                                        </n-tag>
                                    </div>
                                    <!-- Tags de acesso encostadas à direita, como as de
                                         estado (Criador / Convite pendente) na linha acima. -->
                                    <n-space v-if="m.grants.length > 0" size="small" justify="end" style="flex-wrap: wrap;">
                                        <!-- Sempre verde: gerenciar, visualizar, convite
                                             pendente ou não — a cor diz "acesso desta pessoa";
                                             o nível e o pendente estão no texto e no title. -->
                                        <n-tag
                                            v-for="g in m.grants" :key="g.id"
                                            type="success"
                                            :closable="podeRevogar(g)"
                                            :title="g.pending ? 'Remover esta permissão do convite' : 'Fechar remove a permissão'"
                                            @close="pedirRevogar(m, g)"
                                        >
                                            {{ rotuloGrant(g.funcionalidade.funcionalidade, g.acesso.acesso) }}
                                        </n-tag>
                                    </n-space>
                                    <n-text v-else-if="m.is_creator && m.grants.length === 0" depth="3" style="font-size: 0.85rem;">
                                        Acesso total como criador
                                    </n-text>

                                    <!-- 2026-10-26: só pessoa marcada aqui pode ser vinculada como
                                         produtora de um anúncio (o servidor recusa as outras). Com
                                         "sem repasse" só uma pode estar marcada. -->
                                    <div v-if="m.pessoa_id && !m.pending" class="produtora-linha" data-test="produtora-linha">
                                        <n-checkbox
                                            :checked="!!m.produtora_autorizada"
                                            :disabled="!grupo.can_manage || produtoraSalvandoId === m.pessoa_id"
                                            data-test="produtora-checkbox"
                                            @update:checked="(v: boolean) => salvarProdutora(m, v)"
                                        >
                                            Pode ser produtora em anúncios
                                        </n-checkbox>
                                    </div>
                                    <!--
                                      2026-09-06: pessoa sem conta vive no próprio
                                      cartão do membro — chave Pix (editável, com
                                      histórico de quem cadastrou e quando),
                                      "vincular conta" e excluir. A chave só vem
                                      para quem gerencia ou vê o financeiro.
                                    -->
                                    <template v-if="m.sem_conta && m.pessoa_id">
                                        <div v-if="m.pix_key !== undefined" class="pessoa-pix-linha" data-test="pessoa-pix">
                                            <template v-if="pixEdit.pessoaId === m.pessoa_id">
                                                <n-input
                                                    v-model:value="pixEdit.valor"
                                                    size="small"
                                                    maxlength="255"
                                                    placeholder="Chave Pix (vazio = remover)"
                                                    data-test="pessoa-pix-input"
                                                    @keyup.enter="salvarPix(m)"
                                                />
                                                <n-button size="small" type="primary" :loading="pixEdit.salvando" data-test="pessoa-pix-salvar" @click="salvarPix(m)">Salvar</n-button>
                                                <n-button size="small" quaternary :disabled="pixEdit.salvando" @click="pixEdit.pessoaId = null">Cancelar</n-button>
                                            </template>
                                            <template v-else>
                                                <span class="pessoa-pix-rotulo">Pix:</span>
                                                <span class="pessoa-pix-valor" :class="{ vazio: !m.pix_key }">{{ m.pix_key || 'sem chave' }}</span>
                                                <n-button v-if="grupo.can_manage" text size="tiny" title="Editar chave Pix" data-test="pessoa-pix-editar" @click="editarPix(m)">
                                                    <template #icon>
                                                        <n-icon :size="14"><svg viewBox="0 0 24 24"><path fill="currentColor" d="M20.71,7.04C21.1,6.65 21.1,6 20.71,5.63L18.37,3.29C18,2.9 17.35,2.9 16.96,3.29L15.12,5.12L18.87,8.87M3,17.25V21H6.75L17.81,9.93L14.06,6.18L3,17.25Z"/></svg></n-icon>
                                                    </template>
                                                </n-button>
                                                <n-button text size="tiny" title="Histórico de chaves cadastradas" data-test="pessoa-pix-historico" @click="abrirPixHistorico(m)">histórico</n-button>
                                            </template>
                                        </div>
                                        <div v-if="grupo.can_manage" class="pessoa-acoes">
                                            <n-button
                                                size="small"
                                                class="btn-vincular"
                                                title="Vincular a uma conta"
                                                data-test="pessoa-vincular"
                                                @click="pessoasPainel?.abrirVincular({ id: m.pessoa_id, nome: m.nome ?? '' })"
                                            >
                                                vincular conta
                                            </n-button>
                                            <!-- Mesmo ícone de lixeira do "Excluir planta" em Minhas plantas. -->
                                            <ConfirmarAntes titulo="Excluir do grupo?" @positive-click="excluirPessoa(m)">
                                                <template #trigger>
                                                    <n-button
                                                        text
                                                        size="small"
                                                        type="error"
                                                        :loading="pessoaExcluindoId === m.pessoa_id"
                                                        title="Excluir pessoa"
                                                        data-test="pessoa-remover"
                                                    >
                                                        <template #icon>
                                                            <n-icon :size="16">
                                                                <svg viewBox="0 0 24 24"><path fill="currentColor" d="M19,4H15.5L14.5,3H9.5L8.5,4H5V6H19M6,19A2,2 0 0,0 8,21H16A2,2 0 0,0 18,19V7H6V19Z"/></svg>
                                                            </n-icon>
                                                        </template>
                                                    </n-button>
                                                </template>
                                                Excluir {{ m.nome }} do grupo? Os anúncios em nome dela são excluídos
                                                (ficam só em "Anúncios excluídos", para auditoria); plantas e produtos ficam "do grupo".
                                            </ConfirmarAntes>
                                        </div>
                                    </template>
                                </n-space>
                            </n-card>
                        </n-space>

                        <!-- Auditoria: os anúncios que caíram junto com uma pessoa removida. -->
                        <div v-if="grupo.can_manage" class="auditoria-linha">
                            <n-button text size="small" data-test="anuncios-excluidos-abrir" @click="abrirAnunciosExcluidos">
                                Anúncios excluídos
                            </n-button>
                            <n-button text size="small" data-test="ex-membros-abrir" @click="alternarExMembros">
                                {{ exMembros.aberto ? 'Esconder quem já saiu' : 'Quem já saiu do grupo' }}
                            </n-button>
                        </div>
                        <!-- Quem já passou pelo grupo e não está mais (2026-10-22): com a
                             data da última saída e o mesmo "i" do histórico. -->
                        <div v-if="grupo.can_manage && exMembros.aberto" class="ex-membros" data-test="ex-membros">
                            <n-spin v-if="exMembros.carregando" size="small" />
                            <n-empty v-else-if="exMembros.itens.length === 0" description="Ninguém saiu deste grupo até hoje" size="small" />
                            <div v-else class="ex-membro" v-for="e in exMembros.itens" :key="e.id">
                                <div class="ex-membro-textos">
                                    <span class="membro-nome">{{ e.nome || e.email || e.username_slug || 'Membro' }}</span>
                                    <span class="membro-email">
                                        {{ e.saiu_por_si ? 'saiu' : 'removida' }} em {{ formatDataHora(e.saiu_em) }}<template v-if="e.conta_apagada"> · conta apagada</template>
                                    </span>
                                </div>
                                <n-button size="tiny" round secondary class="info-btn" title="Histórico de acessos" data-test="ex-membro-historico" @click="abrirHistoricoMembro(e.id, e.nome || e.email || e.username_slug || 'Membro')">
                                    <span class="info-i">i</span>
                                </n-button>
                            </div>
                        </div>

                        <!-- D42: pessoas sem conta — gestora cadastra pelo nome; vincula conta depois. -->
                        <div class="grupo-campo-titulo">Pessoas sem conta</div>
                        <GrupoPessoasPainel ref="pessoasPainel" :grupo-id="grupoId" :can-manage="!!grupo.can_manage" @changed="loadMembers()" />

                        <template v-if="grupo.can_manage">
                            <div class="grupo-campo-titulo">Convidar ou adicionar permissão</div>
                            <n-alert v-if="falhaCatalogo" type="warning" :show-icon="false">
                                Não foi possível carregar as permissões.
                                <n-button ghost type="warning" @click="loadCatalogs">Tentar de novo</n-button>
                            </n-alert>
                            <n-form v-else :disabled="grantSaving" label-placement="top" style="margin-bottom: 12px;">
                                <n-form-item :show-feedback="false" style="margin-bottom: 14px" label="Usuário">
                                    <div style="width: 100%;">
                                        <n-auto-complete
                                            v-model:value="userSearchQuery"
                                            :options="userSearchOptions"
                                            :loading="userSearchLoading"
                                            :disabled="grantSaving"
                                            placeholder="E-mail completo, @usuário ou nome"
                                            :input-props="{ autocomplete: 'off' }"
                                            data-test="busca-usuario"
                                            @update:value="onUserSearchInput"
                                            @select="onUserSelected"
                                        />
                                        <!-- 2026-10-22: a regra da busca (revisão de segurança de
                                             06/10: nome só acha perfil PÚBLICO; privado só pelo
                                             e-mail completo ou pelo @) ficava só no placeholder, que
                                             some ao digitar — a pessoa digitava o nome de alguém com
                                             perfil privado, nada aparecia e nada explicava. -->
                                        <n-text v-if="falhaBusca" class="busca-dica busca-dica-vazia" role="alert">
                                            A busca falhou. <n-button text type="warning" @click="onUserSearchInput(userSearchQuery)">Tentar de novo</n-button>
                                        </n-text>
                                        <n-text v-else-if="userSearchSemResultado" depth="3" class="busca-dica busca-dica-vazia" data-test="busca-vazia">
                                            <template v-if="buscaEhExata(userSearchSemResultado)">
                                                Nenhuma conta com “{{ userSearchSemResultado }}”. Confira se está escrito certo e se a
                                                pessoa já criou a conta na Feirinha. (Quem criou o grupo já tem tudo e não aparece.)
                                            </template>
                                            <template v-else>
                                                Ninguém encontrado com “{{ userSearchSemResultado }}”. Quem tem perfil privado só aparece
                                                pelo <strong>e-mail completo</strong> ou pelo <strong>@usuário</strong>.
                                            </template>
                                        </n-text>
                                        <n-text v-else-if="!usuarioSelecionado" depth="3" class="busca-dica">
                                            Pelo nome só aparecem perfis públicos. Perfil privado: digite o e-mail completo ou o @usuário,
                                            e toque na pessoa na lista.
                                        </n-text>
                                        <n-tag v-if="usuarioSelecionado" type="success" size="small" :closable="!grantSaving" class="busca-selecionado" data-test="usuario-selecionado" @close="limparUsuarioSelecionado">
                                            {{ usuarioSelecionado.value }}
                                        </n-tag>
                                    </div>
                                </n-form-item>
                                <n-form-item :show-feedback="false" style="margin-bottom: 14px" label="Área do grupo">
                                    <n-select
                                        v-model:value="grantForm.funcionalidadeId"
                                        :options="funcionalidadeOptions"
                                        placeholder="Escolha a área"
                                        clearable
                                        @update:value="onFuncionalidadeChange"
                                    />
                                </n-form-item>
                                <n-form-item :show-feedback="false" style="margin-bottom: 14px" label="Nível de acesso">
                                    <n-select
                                        v-model:value="grantForm.acessoId"
                                        :options="acessoOptions"
                                        :placeholder="grantForm.funcionalidadeId ? 'Selecione o nível' : 'Escolha a área primeiro'"
                                        :disabled="!grantForm.funcionalidadeId"
                                        clearable
                                    />
                                </n-form-item>
                                <p v-if="funcionalidadeSelecionadaNome" class="split-explicacao" style="margin-top: -6px;">
                                    {{ explicacaoFuncionalidade(funcionalidadeSelecionadaNome) }}
                                </p>
                                <div class="salvar-centro">
                                    <n-button
                                        type="primary"
                                        :loading="grantSaving"
                                        :disabled="!grantForm.targetUserId || !grantForm.funcionalidadeId || !grantForm.acessoId"
                                        @click="handleGrantAccess"
                                    >
                                        {{ membroEscolhido ? 'Adicionar permissão' : 'Enviar convite' }}
                                    </n-button>
                                </div>
                                <div v-if="retornoPermissao" ref="avisoPermissao" class="retorno-permissao" role="status">
                                    <!-- 2026-12-20: depois de adicionar, o campo da pessoa
                                         volta vazio; o aviso diz quem foi e fica até a
                                         próxima busca. -->
                                    {{ retornoPermissao }} Para dar outra permissão, busque a pessoa de novo.
                                </div>
                            </n-form>
                        </template>
                    </template>
                </n-card>
            </div>

            <!-- Histórico da chave Pix de uma pessoa sem conta: cada troca, quem registrou, quando. -->
            <!-- Confirmação antes de remover uma permissão (2026-10-22): o "x"
                 da etiqueta é pequeno e fica ao lado de outras; um toque errado
                 tirava o acesso de alguém sem aviso. Mesmo desenho do
                 "Publicar anúncio?": Voltar / ação, e o Voltar do celular fecha. -->
            <n-modal :mask-closable="false" v-model:show="revogarAberto" preset="card" :title="revogar?.pending && revogar.ultimoGrant ? 'Cancelar convite?' : 'Remover permissão?'" style="width: 92vw; max-width: 420px;" data-test="modal-revogar">
                <p v-if="revogar" class="campo-explicacao" style="margin-top: 0;">
                    <template v-if="revogar.pending && revogar.ultimoGrant">
                        Cancelar o convite de <strong>{{ revogar.nome }}</strong> para
                        <strong>{{ revogar.rotulo }}</strong>? A pessoa deixa de ver o convite.
                    </template>
                    <template v-else>
                        Remover <strong>{{ revogar.rotulo }}</strong> de <strong>{{ revogar.nome }}</strong>?
                        <template v-if="revogar.pending">As outras permissões continuam no convite.</template>
                        <template v-else>A pessoa é avisada e perde o acesso na hora.</template>
                        <template v-if="revogar.ultimoGrant"> Era a única permissão dela: ela sai do grupo.</template>
                    </template>
                </p>
                <n-space justify="end">
                    <n-button :disabled="revogando" @click="revogarAberto = false">Voltar</n-button>
                    <n-button type="error" :loading="revogando" data-test="modal-revogar-confirmar" @click="confirmarRevogar">
                        {{ revogar?.pending && revogar.ultimoGrant ? 'Cancelar convite' : 'Remover' }}
                    </n-button>
                </n-space>
            </n-modal>
            <!-- Histórico de acessos de uma pessoa no grupo (2026-10-22). -->
            <n-modal :mask-closable="false" v-model:show="histMembro.aberto" preset="card" :title="`Acessos de ${histMembro.nome}`" style="width: 92vw; max-width: 480px;" data-test="modal-historico-membro">
                <n-spin v-if="histMembro.carregando" size="small" />
                <template v-else-if="histMembro.dados">
                    <p class="campo-explicacao" style="margin-top: 0;">
                        <n-tag size="small" round :type="histMembro.dados.membro_atual ? 'success' : 'default'">
                            {{ histMembro.dados.criador ? 'criou o grupo' : histMembro.dados.membro_atual ? 'membro hoje' : 'não está mais no grupo' }}
                        </n-tag>
                        <template v-if="histMembro.dados.usuario?.conta_apagada"> <n-tag size="small" round type="warning">conta apagada</n-tag></template>
                    </p>
                    <n-empty v-if="histMembro.dados.eventos.length === 0" description="Sem registros" size="small" />
                    <ul v-else class="hist-lista" data-test="historico-eventos">
                        <li v-for="(e, i) in histMembro.dados.eventos" :key="i" class="hist-item" :class="'hist-' + e.tipo">
                            <span class="hist-data">{{ formatDataHora(e.em) }}</span>
                            <span class="hist-texto">{{ textoEventoAcesso(e) }}</span>
                        </li>
                    </ul>
                </template>
                <p v-else class="campo-explicacao">Não foi possível carregar o histórico.</p>
            </n-modal>
            <n-modal :mask-closable="false" v-model:show="pixHist.aberto" preset="card" :title="`Chaves Pix de ${pixHist.nome}`" style="width: 92vw; max-width: 460px;">
                <n-spin v-if="pixHist.carregando" size="small" />
                <n-empty v-else-if="pixHist.itens.length === 0" description="Nenhuma chave cadastrada até agora" size="small" />
                <n-space v-else vertical size="small" data-test="pix-historico-lista">
                    <div v-for="(h, i) in pixHist.itens" :key="h.id" class="pix-hist-item">
                        <div class="pix-hist-topo">
                            <span class="pessoa-pix-valor" :class="{ vazio: !h.pix_key }">{{ h.pix_key || 'chave removida' }}</span>
                            <n-tag v-if="i === 0" size="tiny" round type="success">atual</n-tag>
                        </div>
                        <span class="pix-hist-meta">
                            por {{ h.registrado_por?.nome ?? 'conta apagada' }} · {{ fmtDataHora(h.registrado_em) }}
                        </span>
                    </div>
                </n-space>
            </n-modal>

            <!-- Anúncios excluídos do grupo (auditoria): quem era a responsável, quem excluiu, quando e por quê. -->
            <n-modal :mask-closable="false" v-model:show="anunciosExcluidos.aberto" preset="card" title="Anúncios excluídos" style="width: 92vw; max-width: 520px;">
                <n-text depth="3" style="display: block; margin-bottom: 10px; font-size: 0.85rem;">
                    Anúncios que saíram da prateleira do grupo mas ficam guardados para conferência.
                    Não voltam à venda por aqui.
                </n-text>
                <n-spin v-if="anunciosExcluidos.carregando" size="small" />
                <n-empty v-else-if="anunciosExcluidos.itens.length === 0" description="Nenhum anúncio excluído" size="small" />
                <n-space v-else vertical size="small" data-test="anuncios-excluidos-lista">
                    <div v-for="a in anunciosExcluidos.itens" :key="a.id" class="anuncio-exc-item">
                        <img v-if="a.imagem_url" :src="a.imagem_url" class="anuncio-exc-foto" alt="" />
                        <div v-else class="anuncio-exc-foto vazio" />
                        <div class="anuncio-exc-textos">
                            <span class="anuncio-exc-titulo">{{ a.titulo ?? '(sem título)' }}</span>
                            <span class="pix-hist-meta">
                                De: {{ a.responsavel?.nome ?? 'do grupo' }}<template v-if="a.responsavel?.removida"> (removida do grupo)</template>
                                · publicado por {{ a.publicado_por?.nome ?? '—' }}
                            </span>
                            <span class="pix-hist-meta">
                                Excluído por {{ a.excluido_por?.nome ?? 'conta apagada' }} · {{ fmtDataHora(a.excluido_em) }}
                                · {{ rotuloMotivoExclusao(a.excluido_motivo) }}
                            </span>
                        </div>
                    </div>
                </n-space>
            </n-modal>
            <!--
              ── Entregas e/ou retiradas ──
              Os três meios pelos quais o produto chega ao comprador — regras
              de operação, por isso separadas dos dados financeiros.

              Os campos continuam no mesmo `basicForm` de "Dados financeiros",
              então o botão daqui salva o formulário inteiro — editar o CNPJ e
              salvar por este botão grava tudo, de propósito.
            -->
            <div class="container">
                <TituloSecaoPerfil secao="entregas" />
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <n-space vertical size="medium">
                        <!-- Primeiro do cartão: sem o respiro de cima, que só
                             existe para separar de um bloco anterior. -->
                        <div class="grupo-campo-titulo sem-topo">Delivery</div>
                        <!-- Caixas e cidades gravam NA HORA (2026-10-10); a taxa grava
                             quando a pessoa para de digitar e também tem botão
                             "Salvar" (2026-10-25). Ver gravarCampoGrupo. -->
                        <n-checkbox v-model:checked="basicForm.entrega_local_ativa" :disabled="!grupo.can_manage || basicSaving" data-test="grupo-entrega-local-ativa" @update:checked="onLocalAtivaGrupo">
                            Fazemos Delivery
                        </n-checkbox>
                        <n-form-item v-if="basicForm.entrega_local_ativa" label="Taxa do Delivery" :show-feedback="false">
                            <div class="campo-com-salvar">
                                <n-input-number
                                    v-model:value="basicForm.entrega_local_valor"
                                    :min="0"
                                    :step="0.5"
                                    :disabled="!grupo.can_manage || basicSaving"
                                    placeholder="0 = grátis"
                                    style="width: 140px;"
                                    data-test="grupo-entrega-taxa"
                                    @update:value="onTaxaEntregaGrupo"
                                >
                                    <template #prefix>R$</template>
                                </n-input-number>
                                <n-button strong v-if="grupo.can_manage" size="small" type="primary" :disabled="basicSaving || (basicForm.entrega_local_valor ?? 0) === originalBasic.entrega_local_valor" data-test="grupo-entrega-taxa-salvar" @click="salvarTaxaEntregaGrupo">Salvar</n-button>
                            </div>
                        </n-form-item>
                        <!-- Delivery por distância: R$ por km, somado à taxa. -->
                        <DeliveryPorKm
                            v-if="basicForm.entrega_local_ativa"
                            :grupo-id="grupo.id"
                            :inicial="grupo.entrega_local_km_valor ?? null"
                            :taxa="originalBasic.entrega_local_valor"
                            :pode-editar="!!grupo.can_manage"
                            @salvo="(v: number | null) => { if (grupo) grupo.entrega_local_km_valor = v }"
                        />
                        <n-form-item
                            v-if="basicForm.entrega_local_ativa"
                            label="Cidades onde o grupo entrega"
                            :show-feedback="false"
                        >
                            <!-- Grava NA HORA a cada cidade marcada/tirada
                                 (onCidadesEntregaGrupo) — não espera o Salvar. -->
                            <EntregaCidadesPicker
                                :model-value="basicForm.entrega_cidades"
                                :disabled="!grupo.can_manage || basicSaving"
                                data-test="entrega-cidades-grupo"
                                @update:model-value="onCidadesEntregaGrupo"
                            />
                        </n-form-item>
                        <p v-if="basicForm.entrega_local_ativa" class="split-explicacao" style="margin: 0;">
                            Além do próprio município (do endereço do grupo). O comprador
                            só vê o Delivery se estiver numa delas. As cidades
                            são salvas na hora, ao marcar ou tirar uma.
                        </p>

                        <!-- D117 (2026-12-05): o despacho só existe pela conta do
                             Melhor Envio do grupo. A conta vem primeiro; a
                             chave só liga com ela conectada. -->
                        <!-- id: o aviso do seguro no card da venda traz para cá. -->
                        <div id="melhor-envio" tabindex="-1" class="grupo-campo-titulo">Despacho por transportadora</div>
                        <MelhorEnvioConta :grupo-id="grupo.id" :pode-editar="!!grupo.can_manage" @estado="onEstadoMelhorEnvio" />
                        <n-checkbox v-model:checked="basicForm.envio_correios" :disabled="!grupo.can_manage || basicSaving || (!melhorEnvio.conectada && !basicForm.envio_correios)" data-test="grupo-entrega-correios" @update:checked="(v: boolean) => gravarCampoGrupo({ envio_correios: v }, ['envio_correios'], () => { basicForm.envio_correios = !v }, v ? 'Envio por transportadora ativado' : 'Envio por transportadora desativado')">
                            Oferecer envio de produtos não perecíveis
                        </n-checkbox>
                        <p v-if="melhorEnvio.carregado && !melhorEnvio.disponivel" class="campo-explicacao" data-test="grupo-despacho-indisponivel">
                            Esta feirinha ainda não oferece envio por transportadora.
                        </p>
                        <p v-else-if="melhorEnvio.carregado && !melhorEnvio.conectada" class="campo-explicacao" data-test="grupo-despacho-sem-conta">
                            <template v-if="grupo.can_manage">Conecte a conta do grupo no Melhor Envio e depois marque esta opção.</template>
                            <template v-else>Quem gerencia o grupo pode conectar a conta do Melhor Envio e ativar o envio.</template>
                        </p>
                        <!-- D112: grupo sem CNPJ pode despachar; a tela avisa do risco. -->
                        <p v-if="despachoSemNota" class="campo-explicacao" data-test="grupo-despacho-sem-nota">
                            <strong>O Melhor Envio exige o CNPJ do grupo para gerar a etiqueta.</strong><br>
                            {{ grupo.can_manage ? 'Informe o CNPJ' : 'Peça a quem gerencia o grupo para informar o CNPJ' }}
                            em <strong>Cadastro fiscal</strong>.
                        </p>
                        <p v-if="despachoSemNota" class="campo-explicacao">
                            A etiqueta do despacho só é gerada com a nota fiscal anexada ao pedido.
                            Sem nota, o pedido não pode ser despachado e precisa ser reembolsado.
                        </p>
                        <p v-else class="campo-explicacao" data-test="grupo-despacho-com-nota">
                            A etiqueta do despacho só é gerada com a nota fiscal anexada ao pedido.
                        </p>

                        <!-- Seguro do despacho (2026-12-07): mesma regra do perfil pessoal. -->
                        <template v-if="basicForm.envio_correios">
                            <n-checkbox
                                :checked="seguroObrigatorio || basicForm.despacho_com_seguro"
                                :disabled="!grupo.can_manage || basicSaving || seguroObrigatorio"
                                data-test="grupo-entrega-seguro"
                                @update:checked="(v: boolean) => { basicForm.despacho_com_seguro = v; gravarCampoGrupo({ despacho_com_seguro: v }, ['despacho_com_seguro'], () => { basicForm.despacho_com_seguro = !v }, v ? 'Seguro incluído no frete' : 'Seguro desativado') }"
                            >
                                Incluir seguro no valor dos produtos
                            </n-checkbox>
                            <AvisoSeguroEnvio :obrigatorio="seguroObrigatorio" :ativo="!!basicForm.despacho_com_seguro" grupo />
                        </template>

                        <!-- Retirada: frete 0, na MESMA área da entrega do grupo
                             (município do grupo + cidades declaradas) — cobre
                             até os perecíveis de quem está nessa região. -->
                        <div class="grupo-campo-titulo">Retirada no local</div>
                        <n-checkbox v-model:checked="basicForm.retirada_local" :disabled="!grupo.can_manage || basicSaving" data-test="grupo-entrega-retirada" @update:checked="(v: boolean) => gravarCampoGrupo({ retirada_local: v }, ['retirada_local'], () => { basicForm.retirada_local = !v }, v ? 'Retirada no local ligada' : 'Retirada no local desligada')">
                            Aceitamos retirada no local (o comprador busca no endereço do grupo)
                        </n-checkbox>
                        <p v-if="basicForm.retirada_local" class="split-explicacao" style="margin: 0;">
                            Sem frete, para compradores do município do grupo e das
                            cidades que vocês atendem. O endereço do grupo aparece
                            para o comprador na hora de escolher a entrega.
                        </p>
                    </n-space>
                </n-card>
            </div>

            <!--
              ── Dia do repasse (D53) ──
              O ciclo em que o grupo paga o quinhão a quem produziu. Cada
              venda liberada vence no primeiro dia de repasse a partir da
              liberação; 15 dias depois do vencimento sem pagamento o grupo
              para de vender. Obrigatório para anunciar. perfil/gerenciar edita.
            -->
            <div class="container">
                <TituloSecaoPerfil secao="bloqueados" />
            </div>
            <div class="container">
                <!-- D56: bloqueios feitos pelo grupo ao recusar comprovante. -->
                <CompradoresBloqueados :grupo-id="grupoId" :can-manage="!!grupo.can_manage" />
            </div>
            <div class="container">
                <TituloSecaoPerfil secao="dia-do-repasse" />
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small" data-test="card-repasse">
                    <n-space vertical size="medium">
                        <n-alert v-if="!repasseDefinido" type="warning" :show-icon="false" data-test="repasse-sem-dia">
                            Para publicar anúncios, escolha quando o grupo paga quem produziu ou selecione
                            <strong>Sem repasse</strong> se todo o dinheiro fica com o grupo.
                        </n-alert>
                        <div class="grupo-campo-titulo sem-topo">Quando o grupo paga o quinhão a quem produziu</div>
                        <div class="repasse-campos">
                            <!-- "Sem repasse" (2026-10-26; D147: qualquer cadastro fiscal).
                                 Escolher grava na hora (não tem dia). -->
                            <n-select
                                v-model:value="repasseForm.ciclo"
                                :options="cicloOptions"
                                placeholder="Ciclo"
                                :disabled="!grupo.can_manage || repasseSaving"
                                style="width: 200px;"
                                data-test="repasse-ciclo"
                                @update:value="onCicloRepasse"
                            />
                            <!-- Escolher o dia grava na hora (ciclo + dia juntos);
                                 trocar o ciclo só zera o dia, e nada grava até
                                 escolher o dia novo. -->
                            <n-select
                                v-if="repasseForm.ciclo === 'semanal'"
                                v-model:value="repasseForm.dia"
                                :options="DIAS_SEMANA"
                                placeholder="Dia da semana"
                                :disabled="!grupo.can_manage || repasseSaving"
                                style="width: 180px;"
                                data-test="repasse-dia"
                                @update:value="handleSaveRepasse"
                            />
                            <n-select
                                v-else-if="repasseForm.ciclo === 'mensal'"
                                v-model:value="repasseForm.dia"
                                :options="DIAS_MES"
                                placeholder="Dia do mês"
                                :disabled="!grupo.can_manage || repasseSaving"
                                style="width: 140px;"
                                data-test="repasse-dia"
                                @update:value="handleSaveRepasse"
                            />
                        </div>
                        <p v-if="repasseForm.ciclo && repasseForm.ciclo !== 'nenhum' && repasseForm.dia == null" role="status" class="busca-dica-vazia">
                            Escolha o dia para salvar a mudança.
                        </p>
                        <p v-if="repasseForm.ciclo === 'nenhum'" class="split-explicacao" style="margin: 0;" data-test="repasse-sem-repasse">
                            <strong>Sem repasse:</strong> todo o dinheiro das vendas fica na chave Pix do grupo. O site
                            não calcula parte a pagar a ninguém, nem vencimento, nem bloqueio. No máximo <strong>uma</strong>
                            pessoa pode estar marcada como produtora em Membros.
                        </p>
                        <p v-else class="split-explicacao" style="margin: 0;">
                            Cada venda do grupo vence no primeiro dia de repasse depois de liberada (7 dias após a entrega).
                            O aplicativo avisa quem gerencia o financeiro 2 dias antes, no dia, 7 dias depois e 3 dias antes
                            do bloqueio; avisa quem produziu no dia do vencimento. Passados 15 dias do vencimento sem
                            pagamento registrado, o grupo para de vender até pagar. Detalhes no "i" da tela de Repasses.
                        </p>
                    </n-space>
                </n-card>
            </div>

            <!--
              ── Cadastro fiscal do grupo ──
              O grupo é o veículo de CNPJ: venda grupo-branded usa o perfil do
              grupo; compra em nome do grupo exige CNPJ. perfil/gerenciar
              edita; os demais leem (mascarado pelo servidor).
            -->
            <div class="container">
                <TituloSecaoPerfil secao="fiscal" />
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <div class="grupo-campo-titulo sem-topo">Qual destes o grupo tem?</div>
                    <CadastroFiscalForm
                        :key="grupo.id"
                        :endpoint="`/auth/grupos/${grupo.id}/cadastro-fiscal`"
                        :somente-leitura="!grupo.can_manage"
                        @salvo="onCadastroFiscalSalvo"
                    />
                </n-card>
            </div>

            <!--
              ── Dados financeiros ──
              Última seção da página: o que o grupo precisa para RECEBER —
              identificação fiscal, chave Pix e a fatia que fica com o grupo em
              cada venda. A comissão morava numa seção própria ("Split de
              pagamento"); virou um bloco daqui, porque é a mesma pergunta
              (para onde vai o dinheiro) vista de outro ângulo.
            -->
            <!-- Mensalidade do grupo (D93, 2026-11-18): só quem administra o
                 grupo vê e paga. No grupo da plataforma a caixa não aparece. -->
            <template v-if="grupo.can_manage">
                <div v-if="caixaMensalidade?.visivel" class="container">
                    <TituloSecaoPerfil secao="mensalidade" />
                </div>
                <div v-show="caixaMensalidade?.visivel" class="container">
                    <MensalidadeCaixa ref="caixaMensalidade" class="grupo-card" :grupo-id="grupoId" />
                </div>
            </template>
            <div class="container">
                <TituloSecaoPerfil secao="financeiro" />
            </div>
            <div class="container">
                <n-card class="grupo-card" size="small">
                    <n-space vertical size="medium">
                        <!--
                          Vendedor abre a seção: é a chave que decide se o resto
                          (Pix, comissão) tem qualquer efeito. Centralizado para
                          ler como um estado do grupo, não como mais um campo.
                          Ligar abre o pedido de autorização — vender exige
                          aprovação da moderação (Tier 0), e o toggle sozinho
                          não libera nada. Ver onToggleVendedor.
                        -->
                        <div class="vendedor-toggle">
                            <n-switch
                                :value="basicForm.is_vendedor"
                                :disabled="!grupo.can_manage || basicSaving"
                                @update:value="onToggleVendedor"
                            >
                                <template #checked>Vendedor</template>
                                <template #unchecked>Não vendedor</template>
                            </n-switch>
                        </div>

                        <!--
                          Um campo por linha, cada um com rótulo próprio: o par
                          "tipo de chave + chave" dividia a linha e os dois
                          dependiam do placeholder para se explicar, o que
                          sumia assim que o campo era preenchido.
                        -->
                        <!-- Chave Pix / conta / CNPJ: quem gerencia o grupo ou
                             tem `financeiro`. O servidor já devolve NULL para os
                             demais; sem este v-if a tela mostraria campos
                             vazios e desabilitados, que leem como "não tem". -->
                        <template v-if="grupo.pode_ver_financeiro">
                        <!-- O CNPJ do grupo saiu daqui: mora no bloco "Cadastro
                             fiscal" acima, que deriva o perfil fiscal. -->
                        <n-form-item label="Tipo de chave PIX" :show-feedback="false">
                            <!-- Tipo e chave gravam juntos no "Salvar" da chave. -->
                            <n-select
                                v-model:value="basicForm.pix_key_type"
                                :options="pixTypeOptions"
                                placeholder="Selecione o tipo"
                                :disabled="!grupo.can_manage || basicSaving"
                                clearable
                                data-test="grupo-pix-tipo"
                            />
                        </n-form-item>
                        <n-form-item label="Chave PIX" :show-feedback="false">
                            <!-- Chave PIX é texto livre: grava no Enter ou no botão
                                 "Salvar" (2026-10-25; antes era só no Enter). -->
                            <div class="campo-com-salvar">
                                <InputChavePix
                                    v-model:value="basicForm.pix_key"
                                    :tipo="basicForm.pix_key_type"
                                    placeholder="A chave que recebe os repasses do grupo"
                                    :disabled="!grupo.can_manage"
                                    data-test="grupo-pix-key"
                                    @keydown.enter.prevent="salvarPixKeyGrupo"
                                />
                                <n-button strong v-if="grupo.can_manage" size="small" type="primary" :disabled="!pixGrupoMudou" data-test="grupo-pix-key-salvar" @click="salvarPixKeyGrupo">Salvar</n-button>
                            </div>
                        </n-form-item>
                        </template>
                        <p v-else class="split-explicacao">
                            A chave Pix e o CNPJ do grupo ficam visíveis para quem gerencia
                            o grupo ou tem a permissão <strong>financeiro</strong>.
                        </p>

                        <!-- Autorização de venda do GRUPO: o dono solicita e
                             um admin da plataforma aprova (aba Grupos do
                             /moderacao). Sem ela, anúncios grupo-branded são
                             recusados — e quem anuncia também precisa do
                             próprio cadastro de vendedor aprovado. -->
                        <div class="grupo-campo-titulo">Autorização de venda do grupo</div>
                        <p class="split-explicacao">
                            Para anunciar com a marca do grupo, o grupo precisa da
                            autorização da plataforma: quem criou o grupo solicita, e um
                            administrador revisa.
                        </p>
                        <template v-if="vendaGrupoStatus">
                            <n-tag v-if="vendaGrupoStatus.autorizado" type="success">Grupo autorizado a vender</n-tag>
                            <n-tag v-else-if="vendaGrupoStatus.ultima?.status === 'pendente'" type="warning">Solicitação em análise pela plataforma</n-tag>
                            <!-- D136 (2026-12-13): a moderação pediu um documento ao grupo. -->
                            <template v-else-if="vendaGrupoStatus.ultima?.status === 'aguardando_documento'">
                                <n-tag type="warning" data-test="venda-grupo-doc-pedido">A moderação pediu um documento do grupo</n-tag>
                                <p class="split-explicacao">O pedido de venda fica parado até o documento chegar.</p>
                                <n-button size="small" type="primary" data-test="venda-grupo-doc-abrir" @click="showGrupoVendedorOnboarding = true">Ver o pedido e enviar o documento</n-button>
                            </template>
                            <template v-else>
                                <n-tag>Ainda não autorizado</n-tag>
                                <p
                                    v-if="vendaGrupoStatus.ultima?.rejection_reason"
                                    class="split-explicacao"
                                    style="margin-top: 6px;"
                                >
                                    <strong>Motivo da última decisão:</strong>
                                    {{ vendaGrupoStatus.ultima.rejection_reason }}
                                </p>
                                <!-- 2026-10-26: quem pede responde pelo grupo e precisa
                                     estar identificado — CPF no perfil e documento de
                                     identidade aprovado pela moderação. Os passos que
                                     faltam aparecem aqui; o servidor recusa sem eles. -->
                                <!-- Teste fechado (D100): só grupos convidados pela
                                     moderação pedem a autorização; o servidor recusa os outros. -->
                                <AvisoVendaEmTeste v-if="vendaGrupoFechada" com-titulo data-test="venda-grupo-fechada" />
                                <template v-else-if="vendaGrupoStatus.pode_solicitar">
                                    <div v-if="vendaGrupoStatus.requisitos_solicitante && !solicitanteIdentificado" class="req-solicitante" data-test="venda-grupo-requisitos">
                                        <p class="split-explicacao">
                                            Quem solicita responde pelo grupo. Antes de pedir, a plataforma
                                            precisa saber quem você é:
                                        </p>
                                        <div class="req-passo" :class="{ ok: vendaGrupoStatus.requisitos_solicitante.cpf_valido }">
                                            <span>{{ vendaGrupoStatus.requisitos_solicitante.cpf_valido ? '✓' : '○' }} Seu CPF</span>
                                            <div v-if="!vendaGrupoStatus.requisitos_solicitante.cpf_valido" class="req-form">
                                                <InputCpf v-model:value="cpfSolicitante" size="small" :disabled="salvandoCpfSolicitante" style="max-width: 200px;" data-test="venda-grupo-cpf" />
                                                <n-button strong size="small" type="primary" :loading="salvandoCpfSolicitante" :disabled="!cpfSolicitante.trim()" data-test="venda-grupo-cpf-salvar" @click="salvarCpfSolicitante">Salvar</n-button>
                                            </div>
                                        </div>
                                        <div class="req-passo" :class="{ ok: vendaGrupoStatus.requisitos_solicitante.identidade === 'aprovada' }">
                                            <span>
                                                {{ vendaGrupoStatus.requisitos_solicitante.identidade === 'aprovada' ? '✓' : '○' }}
                                                Documento de identidade (RG ou CNH — foto ou PDF)
                                                <template v-if="vendaGrupoStatus.requisitos_solicitante.identidade === 'pendente'">— enviado, em análise pela moderação</template>
                                                <template v-else-if="vendaGrupoStatus.requisitos_solicitante.identidade === 'rejeitada'">— não aceito{{ vendaGrupoStatus.requisitos_solicitante.identidade_motivo ? `: ${vendaGrupoStatus.requisitos_solicitante.identidade_motivo}` : '' }}. Envie outro.</template>
                                            </span>
                                            <div v-if="vendaGrupoStatus.requisitos_solicitante.identidade === 'nenhum' || vendaGrupoStatus.requisitos_solicitante.identidade === 'rejeitada'" class="req-form">
                                                <input ref="identidadeInput" type="file" accept="image/*,application/pdf" style="display: none;" :disabled="enviandoIdentidade" @change="enviarIdentidadeSolicitante" />
                                                <n-button strong size="small" type="primary" :loading="enviandoIdentidade" data-test="venda-grupo-identidade" @click="identidadeInput?.click()">📎 Enviar documento</n-button>
                                            </div>
                                            <n-button v-else-if="vendaGrupoStatus.requisitos_solicitante.identidade === 'pendente'" size="small" tertiary @click="carregarVendaGrupoStatus">Já fui aprovado — atualizar</n-button>
                                        </div>
                                    </div>
                                    <div class="salvar-centro" style="margin-top: 8px;">
                                        <n-button strong type="primary" :loading="solicitandoVendaGrupo" :disabled="!solicitanteIdentificado" data-test="venda-grupo-solicitar" @click="solicitarVendaGrupo">
                                            Solicitar autorização de venda
                                        </n-button>
                                    </div>
                                </template>
                                <p v-else class="split-explicacao" style="margin-top: 6px;">
                                    Peça a quem administra o grupo para solicitar a autorização.
                                </p>
                            </template>
                        </template>

                        <div class="grupo-campo-titulo">Comissão do grupo</div>
                        <p class="split-explicacao">
                            Em cada venda com a marca do grupo, esta porcentagem fica com o
                            <strong>grupo</strong> e o restante vai para o
                            <strong>produtor</strong> que anunciou. A divisão de cada pedido é
                            congelada no momento da compra — mudar o percentual não afeta
                            vendas passadas.
                        </p>
                        <div class="comissao-linha">
                            <!-- Grava 700 ms depois da última mudança (onComissaoInput)
                                 ou no botão "Salvar" (2026-10-25). -->
                            <n-input-number
                                v-model:value="comissaoForm"
                                :min="0"
                                :max="100"
                                :step="0.5"
                                :disabled="!podeGerirComissao || comissaoSaving"
                                style="width: 140px;"
                                data-test="grupo-comissao"
                                @update:value="onComissaoInput"
                            >
                                <template #suffix>%</template>
                            </n-input-number>
                            <n-tag type="info">Grupo: {{ comissaoForm ?? 0 }}%</n-tag>
                            <n-tag type="success">Produtor: {{ (100 - (comissaoForm ?? 0)).toFixed(1).replace(/\.0$/, '') }}%</n-tag>
                        </div>
                        <div v-if="podeGerirComissao" class="campo-com-salvar">
                            <n-button strong size="small" type="primary" :loading="comissaoSaving" :disabled="comissaoForm == null || comissaoForm === comissaoOriginal" data-test="grupo-comissao-salvar" @click="salvarComissaoAgora">Salvar</n-button>
                        </div>
                    </n-space>
                </n-card>
            </div>

        </template>
        </template>

        <!--
          Autorização de vendedor. Vender exige aprovação da moderação, e essa
          aprovação é da PESSOA que administra o grupo — é com ela que a
          moderação fala. Por isso o toggle abre o mesmo onboarding pessoal que
          o Mercado usa, em vez de uma fila separada de grupo.
        -->
        <GrupoVendedorOnboarding v-model:show="showGrupoVendedorOnboarding" :grupo-id="grupoId" :grupo-nome="grupo?.nome ?? null" @mudou="carregarVendaGrupoStatus" />
        <ConfirmarSenhaModal ref="senhaPix" texto="Trocar a chave Pix muda para onde vão os próximos pagamentos do grupo. Digite a sua senha para confirmar." />
    </n-dialog-provider>
</template>

<script setup lang="ts">
import AbasMenu from '../components/AbasMenu.vue'
import { cabecalhoDeSessao, CREDENCIAIS_DA_SESSAO } from '../utils/sessaoNoPedido'
import ConfirmarAntes from '../components/ConfirmarAntes.vue'
import AvisoVendaEmTeste from '../components/AvisoVendaEmTeste.vue'
import { ref, computed, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import MelhorEnvioConta from '../components/MelhorEnvioConta.vue'
import ConfirmarSenhaModal from '../components/ConfirmarSenhaModal.vue'
import AvisoSeguroEnvio from '../components/AvisoSeguroEnvio.vue'
import DeliveryPorKm from '../components/DeliveryPorKm.vue'
import MensalidadeCaixa from '../components/MensalidadeCaixa.vue'
import InputCpf from '../components/InputCpf.vue'
import InputChavePix from '../components/InputChavePix.vue'
import CompradoresBloqueados from '../components/CompradoresBloqueados.vue'
import { useRoute, useRouter } from 'vue-router'
import { useMessage } from 'naive-ui'
import { api, getDeviceInfo } from '../utils/api'
import { federacao, carregarRecursos } from '../utils/recursos'
void carregarRecursos()
import { isValidCpf, somenteDigitos } from '../utils/documentosFiscais'
import { clearPersisted } from '../utils/persistState'
import { useAuthStore } from '../stores/AuthStore'
import { grupoContexto, setGrupoContexto, sincronizarContextoDoGrupo } from '../stores/GrupoContexto'
import { acessoDe, rotuloGrant, rotuloFuncionalidade } from '../stores/GrupoPermissoes'
import { invalidarPessoas } from '../stores/GrupoPessoas'
import { useGrupoContatos } from '../utils/useGrupoContatos'
import { useGrupoHorarios } from '../utils/useGrupoHorarios'
import { useSubTabSwipe } from '../utils/useSubTabSwipe'
import { comprimirParaUpload, prepararArquivoParaEnvio } from '../utils/imageCompression'
import { reportarFalhaDeUpload } from '../utils/diagnosticoUpload'
import { SUBABAS_GRUPO, type SubabaGrupo } from '../utils/subabas'
import ENDERECO_DE_REDE_DA_API from '../environment/environment'
import GrupoPerfil from '../components/GrupoPerfil.vue'
import AcessoTag from '../components/AcessoTag.vue'
import GrupoPessoasPainel from '../components/GrupoPessoasPainel.vue'
import { useBackButtonClose } from '../utils/backButtonClose'
import EntregaCidadesPicker, { type EntregaCidade } from '../components/EntregaCidadesPicker.vue'
import TituloSticky from '../components/TituloSticky.vue'
import IndiceConfiguracoes from '../components/IndiceConfiguracoes.vue'
import TituloSecaoPerfil from '../components/TituloSecaoPerfil.vue'
import { irParaSecao, rolarAte } from '../utils/secoesPerfil'
import PerfilHeader from '../components/PerfilHeader.vue'
import GrupoVendedorOnboarding from '../components/GrupoVendedorOnboarding.vue'
import CadastroFiscalForm, { type CadastroFiscalDto } from '../components/CadastroFiscalForm.vue'

interface GrupoData {
  id: string
  username_slug: string | null
  cnpj: string | null
  created_by: string | null
  pix_key: string | null
  pix_key_type: string | null
  entrega_local_valor: number | string | null
  entrega_local_km_valor?: number | string | null
  envio_correios: boolean
  despacho_com_seguro?: boolean
  retirada_local: boolean
  is_vendedor: boolean
  perfil_fiscal?: string
  perfil_fiscal_em?: string | null
  perfil_publico: boolean
  nome: string | null
  can_manage: boolean
  is_creator?: boolean
  /** Quantas pessoas vivas administram (criador + perfil/gerenciar). 1 = o grupo depende de uma só. */
  gestores?: number
  pode_ver_financeiro?: boolean
  /** Afiliação (2026-10-23): este é o grupo da própria Feirinha (GRUPO_PLATAFORMA_ID). */
  plataforma?: boolean
}

/** One entry of GET /auth/grupos/permissoes-catalogo: a grupo-grantable
 *  funcionalidade with the acessos that mean something on it. */
interface CatalogoItem { id: string; funcionalidade: string; acessos: { id: string; acesso: string }[] }
interface MemberGrant {
  id: string
  funcionalidade: { id: string; funcionalidade: string }
  acesso: { id: string; acesso: string }
  pending?: boolean
}
interface Member {
  id: string
  email: string
  nome: string | null
  // Já vinham de listMembers; passaram a ser usados pela linha com avatar.
  username_slug: string | null
  avatar_url: string | null
  is_creator: boolean
  pending?: boolean
  /** D42: pessoa do grupo sem conta (id = grupo_pessoa.id). */
  sem_conta?: boolean
  pessoa_id?: string | null
  /** 2026-10-26: pode ser vinculada como produtora de um anúncio (quem gerencia marca). */
  produtora_autorizada?: boolean
  /** Só vem para quem gerencia ou vê o financeiro; ausente = sem permissão de ver. */
  pix_key?: string | null
  grants: MemberGrant[]
}

/** GET …/pessoas/:id/pix-historico */
interface PixHistoricoItem {
  id: string
  pix_key: string | null
  registrado_por: { id: string; nome: string | null } | null
  registrado_em: string
}
/** GET …/anuncios-excluidos */
interface AnuncioExcluido {
  id: string
  titulo: string | null
  imagem_url: string | null
  responsavel: { id: string; nome: string; sem_conta: boolean; removida: boolean } | null
  publicado_por: { id: string; nome: string | null } | null
  excluido_por: { id: string; nome: string | null } | null
  excluido_em: string
  excluido_motivo: string | null
}

const route     = useRoute()
const router    = useRouter()
const message   = useMessage()
const caixaMensalidade = ref<InstanceType<typeof MensalidadeCaixa> | null>(null)
const authStore = useAuthStore()

const grupoId = computed(() => String(route.params.grupoId))

// Both /grupos/:grupoId (settings) and /grupos/:grupoId/perfil (Nosso perfil)
// map to this component; route.name picks the sub-view.
const isPerfilView = computed(() => route.name === 'grupo-perfil')

// Faixa de subabas no topo: Perfil | Configurações. A subaba ativa vem da
// rota (deep-link e Voltar funcionam sem estado próprio).
const abasGrupo = {
    perfil: { icone: 'grupos', rotulo: 'Perfil do grupo' },
    configuracoes: { icone: 'configuracoes', rotulo: 'Configurações', titulo: 'Configurações do perfil' },
} as const
const subabaAtiva = computed<SubabaGrupo>(() => (isPerfilView.value ? 'perfil' : 'configuracoes'))
function irSubaba(aba: SubabaGrupo) {
    if (aba === subabaAtiva.value) return
    if (aba === 'configuracoes') {
        router.push({ name: 'atualizar-grupo', params: { grupoId: grupoId.value } })
        return
    }
    router.push({ name: 'grupo-perfil', params: { grupoId: grupoId.value } })
}
function onSubabaChange(name: string | number) { irSubaba(String(name) as SubabaGrupo) }
// Deslizar entre as duas subabas — mesma montagem de MinhasPlantas /
// AtualizarPerfil (fase de captura, para passar na frente do swipe de abas
// principais do TopMenu).
useSubTabSwipe({
    subViews: () => SUBABAS_GRUPO,
    current: () => subabaAtiva.value,
    onChange: (next) => irSubaba(next as SubabaGrupo),
})

// ── Grupo core ──
const grupo        = ref<GrupoData | null>(null)
const grupoLoading = ref(true)

// Current bio (the header edits it inline and re-reads it from here).
const bioAtual   = ref('')
const nomeSaving = ref(false)
const bioSaving  = ref(false)
const slugSaving = ref(false)

// One flag for the header: any identity/contact save in flight disables it.
const identidadeSaving = computed(() =>
  nomeSaving.value || bioSaving.value || slugSaving.value || logoSaving.value
  || contatosSalvando.value || horariosSalvando.value,
)

/** Dispatch the header's inline edits to the per-field endpoints. */
function onSalvarIdentidade({ campo, valor }: { campo: 'nome' | 'slug' | 'bio'; valor: string }) {
  if (campo === 'nome') void handleSaveNome(valor)
  else if (campo === 'slug') void handleSaveSlug(valor)
  else void handleSaveBio(valor)
}

const basicForm = ref({
  cnpj: '',
  pix_key: '',
  pix_key_type: null as string | null,
  is_vendedor: false,
  // Vitrine pública — o grupo nasce visível, então o default espelha o banco.
  perfil_publico: true,
  // D116: anúncios do grupo no catálogo federado — nasce ligado.
  anuncios_viajam: true,
  // Entrega: ativa + valor (null no backend = não oferece; 0 = grátis).
  // Desmarcada por default, espelhando o banco — o grupo declara a entrega
  // na cidade, ela não vem ligada de graça (mesma regra do perfil pessoal).
  entrega_local_ativa: false,
  entrega_local_valor: 0 as number | null,
  envio_correios: false,
  // Despacho com seguro (padrão ligado; só decide para grupo sem nota).
  despacho_com_seguro: true,
  // Retirada no local: o comprador busca no endereço do grupo.
  retirada_local: false,
  // Cidades atendidas na entrega local (replace-all no PUT).
  entrega_cidades: [] as EntregaCidade[],
})
const originalBasic = ref({ ...basicForm.value })
const basicSaving = ref(false)

// ── Dia do repasse (D53) ────────────────────────────────────────────────────
// Separado do basicForm: tem botão próprio e validação própria (o par ciclo +
// dia vai sempre junto; o servidor recusa um sem o outro).
const DIAS_SEMANA = [
  { label: 'Domingo', value: 0 }, { label: 'Segunda-feira', value: 1 }, { label: 'Terça-feira', value: 2 },
  { label: 'Quarta-feira', value: 3 }, { label: 'Quinta-feira', value: 4 }, { label: 'Sexta-feira', value: 5 }, { label: 'Sábado', value: 6 },
]
const DIAS_MES = Array.from({ length: 28 }, (_, i) => ({ label: `Dia ${i + 1}`, value: i + 1 }))
const repasseForm = ref<{ ciclo: 'semanal' | 'mensal' | 'nenhum' | null; dia: number | null }>({ ciclo: null, dia: null })
const repasseOriginal = ref({ ...repasseForm.value })
const repasseSaving = ref(false)
// "nenhum" (sem repasse) também libera o anúncio: não é um dia, é a ausência de repasse.
const repasseDefinido = computed(() => repasseOriginal.value.ciclo === 'nenhum' || (repasseOriginal.value.ciclo !== null && repasseOriginal.value.dia !== null))
const cicloOptions = computed(() => [
  { label: 'Toda semana', value: 'semanal' },
  { label: 'Todo mês', value: 'mensal' },
  // D147: vale para qualquer cadastro fiscal. O servidor recusa se houver repasse em aberto.
  { label: 'Sem repasse', value: 'nenhum' },
])
function onCicloRepasse(v: 'semanal' | 'mensal' | 'nenhum' | null) {
  repasseForm.value.dia = null
  if (v === 'nenhum') void handleSaveRepasse()
}

// ── Campos que gravam na hora (2026-10-10) ──────────────────────────────────
// Caixas, seletores e a taxa de entrega vão para o PUT /auth/grupos/:id
// (parcial) sem botão. `chaves` são os campos de basicForm que a resposta
// confirma: originalBasic acompanha, para o "Salvar dados básicos" não
// reenviar o que já foi gravado. Em falha, `reverter` devolve o campo.
// `sequenciaCampo` descarta a resposta de um PUT antigo que chegue depois
// de um mais novo (duas mudanças em sequência).
type ChaveBasic = keyof typeof basicForm.value
let sequenciaCampo = 0
// D117: o despacho do grupo só liga com a conta do Melhor Envio do grupo conectada.
const melhorEnvio = ref({ carregado: false, disponivel: false, conectada: false })
function onEstadoMelhorEnvio(v: { disponivel: boolean; conectada: boolean }) {
  melhorEnvio.value = { carregado: true, ...v }
  // Desconectou: o servidor já desligou o despacho junto.
  if (!v.conectada) basicForm.value.envio_correios = false
}
const senhaPix = ref<InstanceType<typeof ConfirmarSenhaModal> | null>(null)
async function gravarCampoGrupo(patch: Record<string, unknown>, chaves: ChaveBasic[], reverter: () => void, okMsg: string) {
  const minha = ++sequenciaCampo
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}`, patch)
    const data = await res.json().catch(() => ({}))
    if (minha !== sequenciaCampo) return
    const gravou = (d: { grupo?: Record<string, unknown> }) => {
      if (grupo.value && d.grupo) Object.assign(grupo.value, d.grupo)
      const orig = { ...originalBasic.value } as Record<string, unknown>
      for (const k of chaves) orig[k] = (basicForm.value as Record<string, unknown>)[k]
      originalBasic.value = orig as typeof originalBasic.value
      message.success(okMsg)
    }
    // A04-1: trocar a chave Pix que já recebe pede a senha de quem troca.
    if (!res.ok && data?.code === 'SENHA_EXIGIDA' && senhaPix.value) {
      senhaPix.value.pedir(async (senha) => {
        const r2 = await api.put(`/auth/grupos/${grupoId.value}`, { ...patch, senhaAtual: senha })
        const d2 = await r2.json().catch(() => ({}))
        if (!r2.ok) return { ok: false, erro: d2?.error ?? d2?.details?.[0] ?? 'Erro ao salvar' }
        gravou(d2)
        return { ok: true }
      }, reverter)
      return
    }
    if (!res.ok) { reverter(); message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao salvar'); return }
    gravou(data)
  } catch {
    if (minha !== sequenciaCampo) return
    reverter(); message.error('Erro de conexão')
  }
}
// null = o grupo não entrega na cidade; 0 = entrega de graça.
function onLocalAtivaGrupo(v: boolean) {
  void gravarCampoGrupo(
    { entrega_local_valor: v ? (basicForm.value.entrega_local_valor ?? 0) : null },
    ['entrega_local_ativa', 'entrega_local_valor'],
    () => { basicForm.value.entrega_local_ativa = !v },
    v ? 'Delivery ligado' : 'Delivery desligado',
  )
}
// A taxa é digitada: grava quando a pessoa para (700 ms) ou no botão
// "Salvar" (2026-10-25).
let taxaTimerGrupo: ReturnType<typeof setTimeout> | null = null
function onTaxaEntregaGrupo() {
  if (taxaTimerGrupo) clearTimeout(taxaTimerGrupo)
  taxaTimerGrupo = setTimeout(() => { taxaTimerGrupo = null; salvarTaxaEntregaGrupo() }, 700)
}
function salvarTaxaEntregaGrupo() {
  if (taxaTimerGrupo) { clearTimeout(taxaTimerGrupo); taxaTimerGrupo = null }
  if (!basicForm.value.entrega_local_ativa) return
  const v = basicForm.value.entrega_local_valor ?? 0
  if (v === originalBasic.value.entrega_local_valor) return
  const antes = originalBasic.value.entrega_local_valor
  basicForm.value.entrega_local_valor = v
  void gravarCampoGrupo({ entrega_local_valor: v }, ['entrega_local_valor'], () => { basicForm.value.entrega_local_valor = antes }, 'Taxa de entrega salva')
}
// Tipo e chave gravam JUNTOS, no Salvar (2026-11-21). Antes o tipo gravava
// sozinho ao ser escolhido: trocar de e-mail para CPF mandava o tipo novo com
// a chave antiga, o servidor recusava ("Chave Pix de CPF inválida") e o
// seletor voltava — não havia como trocar o tipo da chave.
const pixGrupoMudou = computed(() =>
  basicForm.value.pix_key.trim() !== (originalBasic.value.pix_key ?? '').trim()
  || (basicForm.value.pix_key_type ?? null) !== (originalBasic.value.pix_key_type ?? null),
)
function salvarPixKeyGrupo() {
  if (!pixGrupoMudou.value) return
  const v = basicForm.value.pix_key.trim()
  const tipo = basicForm.value.pix_key_type || null
  const antes = { chave: originalBasic.value.pix_key, tipo: originalBasic.value.pix_key_type }
  basicForm.value.pix_key = v
  void gravarCampoGrupo(
    { pix_key: v || null, pix_key_type: tipo },
    ['pix_key', 'pix_key_type'],
    () => { basicForm.value.pix_key = antes.chave; basicForm.value.pix_key_type = antes.tipo },
    v ? 'Chave PIX salva' : 'Chave PIX removida',
  )
}

async function handleSaveRepasse() {
  repasseSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}`, { repasse_ciclo: repasseForm.value.ciclo, repasse_dia: repasseForm.value.dia })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { repasseForm.value = { ...repasseOriginal.value }; message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao salvar'); return }
    if (grupo.value) Object.assign(grupo.value, data.grupo)
    repasseForm.value = { ciclo: data.grupo.repasse_ciclo ?? null, dia: data.grupo.repasse_dia ?? null }
    repasseOriginal.value = { ...repasseForm.value }
    message.success(repasseForm.value.ciclo === 'nenhum' ? 'Sem repasse: todo o dinheiro fica na conta do grupo' : repasseDefinido.value ? 'Dia do repasse salvo' : 'Dia do repasse removido — o grupo não publica anúncios até definir outro')
  } catch { repasseForm.value = { ...repasseOriginal.value }; message.error('Erro de conexão') }
  finally { repasseSaving.value = false }
}

// D112: grupo sem CNPJ (nao_contribuinte) também despacha, com um aviso. O
// perfil vem no GET do grupo; o form de cadastro fiscal atualiza ao salvar.
// O servidor continua exigindo o cadastro fiscal respondido.
const perfilFiscalGrupo = ref<string>('nao_contribuinte')
const despachoSemNota = computed(() => perfilFiscalGrupo.value === 'nao_contribuinte')
// Todo despacho sai com nota, logo com seguro (regra do servidor: despachoLevaSeguro, D158).
const seguroObrigatorio = computed(() => true)
function onCadastroFiscalSalvo(dto: CadastroFiscalDto) {
  perfilFiscalGrupo.value = dto.perfil_fiscal
}

// ── "Vendedor" → pedido de venda do GRUPO ───────────────────────────────────
// O toggle sozinho não libera venda nenhuma: anunciar depende da aprovação da
// moderação. Ligar o toggle abre o formulário "Vender pelo grupo", que pede
// os dados DO GRUPO (endereço, Pix, entrega, repasse). Até 2026-12-14 abria o
// "Quero vender na feirinha", que é da pessoa: quem criava um grupo acabava
// preenchendo os próprios dados em vez dos do grupo.
const showGrupoVendedorOnboarding = ref(false)
// Limpa a marca antiga, que reabria o formulário da pessoa a cada visita.
clearPersisted('grupo:vendedorOnboarding:show')
function onToggleVendedor(v: boolean) {
  basicForm.value.is_vendedor = v
  if (v) showGrupoVendedorOnboarding.value = true
}

// ── Autorização de venda do GRUPO (dono solicita → admin da plataforma) ─────
interface VendaGrupoStatus {
  autorizado: boolean
  pode_solicitar: boolean
  /** O que falta a quem está vendo para poder pedir (2026-10-26). */
  requisitos_solicitante: {
    cpf_valido: boolean
    identidade: 'nenhum' | 'pendente' | 'aprovada' | 'rejeitada'
    identidade_exigida: boolean
    identidade_motivo: string | null
  } | null
  ultima: { status: string; rejection_reason: string | null; submitted_at: string } | null
  /** Teste fechado (D100): só grupos convidados pedem a autorização. */
  teste_fechado?: { ativo: boolean; convidado: boolean; inscricao_aberta: boolean }
}
const vendaGrupoStatus = ref<VendaGrupoStatus | null>(null)
const vendaGrupoFechada = computed(() => {
  const t = vendaGrupoStatus.value?.teste_fechado
  return !!t?.ativo && !t.inscricao_aberta
})
const solicitandoVendaGrupo = ref(false)
/** CPF válido + identidade aprovada (ou gate da identidade desligado). */
const solicitanteIdentificado = computed(() => {
  const r = vendaGrupoStatus.value?.requisitos_solicitante
  if (!r) return true // servidor antigo / sem dados: deixa o servidor decidir
  return r.cpf_valido && (!r.identidade_exigida || r.identidade === 'aprovada')
})
// CPF de quem solicita — mesmo PUT das Configurações do perfil da pessoa.
const cpfSolicitante = ref('')
const salvandoCpfSolicitante = ref(false)
async function salvarCpfSolicitante() {
  const d = somenteDigitos(cpfSolicitante.value)
  if (!isValidCpf(d)) { message.error('CPF inválido — confira os 11 dígitos'); return }
  salvandoCpfSolicitante.value = true
  try {
    const r = await api.put('/auth/profile/recebimento', { cpf: d })
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(body?.error ?? 'Falha ao salvar o CPF'); return }
    message.success('CPF salvo')
    await carregarVendaGrupoStatus()
  } catch { message.error('Erro de conexão') }
  finally { salvandoCpfSolicitante.value = false }
}
// Documento de identidade — mesmo envio do portão da lente (IdentidadeGate.vue).
const identidadeInput = ref<HTMLInputElement | null>(null)
const enviandoIdentidade = ref(false)
async function enviarIdentidadeSolicitante(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  enviandoIdentidade.value = true
  try {
    const form = new FormData()
    const arquivo = await prepararArquivoParaEnvio(file)
    form.append('file', arquivo, arquivo.name)
    const r = await api.postForm('/auth/identidade/documento', form)
    const body = await r.json().catch(() => ({}))
    if (!r.ok) { message.error(body?.error ?? 'Não foi possível enviar o documento'); return }
    message.success('Documento enviado — a moderação avisa quando aprovar')
    await carregarVendaGrupoStatus()
  } catch { message.error('Erro de conexão') }
  finally { enviandoIdentidade.value = false }
}
async function carregarVendaGrupoStatus() {
  try {
    const r = await api.get(`/auth/grupos/${grupoId.value}/vendedor-autorizacao/status`)
    if (r.ok) vendaGrupoStatus.value = await r.json()
  } catch { /* silencioso — a seção simplesmente não aparece */ }
}
async function solicitarVendaGrupo() {
  solicitandoVendaGrupo.value = true
  try {
    const r = await api.post(`/auth/grupos/${grupoId.value}/vendedor-autorizacao`, {})
    const body = await r.json().catch(() => ({}))
    if (r.ok) {
      message.success('Solicitação enviada — a plataforma vai revisar')
      await carregarVendaGrupoStatus()
    } else {
      message.error(body?.error ?? 'Falha ao enviar a solicitação')
    }
  } catch { message.error('Erro de conexão') }
  finally { solicitandoVendaGrupo.value = false }
}

const pixTypeOptions = [
  { label: 'CPF',         value: 'cpf' },
  { label: 'CNPJ',        value: 'cnpj' },
  { label: 'Email',       value: 'email' },
  { label: 'Telefone',    value: 'telefone' },
  { label: 'Aleatória',   value: 'aleatoria' },
]

// ── Logo ──
const logoUrl    = ref<string | null>(null)
// Nome ou logo mudaram aqui (salvar o nome, trocar/remover a logo, recarregar):
// o seletor de perfil acompanha quando a lente está neste grupo.
watch(() => [grupo.value?.nome ?? null, logoUrl.value] as const, ([nome, logo]) => {
  if (grupo.value) sincronizarContextoDoGrupo(grupo.value.id, { nome, logo_url: logo })
})
const logoSaving = ref(false)

// ── Contatos (endereços / redes sociais / WhatsApp) ──
// Shared with GrupoPerfil ("Nosso perfil"), which shows the same header for the
// same grupo — see utils/useGrupoContatos.ts.
const {
  enderecosLoading, socialsLoading, whatsappsLoading,
  whatsappsHeader, sociaisHeader, enderecosHeader,
  salvando: contatosSalvando,
  carregar: loadContatos,
  buscarCepHeader,
  handleAddEndereco, handleSetEnderecoPrincipal, handleRemoveEndereco,
  handleAddSocial, handleRemoveSocial,
  handleAddWhatsapp, handleRemoveWhatsapp,
  handleAlterarPublico,
} = useGrupoContatos(grupoId)

// ── Horários (pedidos / entregas) — shared with GrupoPerfil ──
const {
  horarioPedidos, horarioEntregas,
  salvando: horariosSalvando,
  aplicarDoGrupo: aplicarHorariosDoGrupo,
  salvarHorario,
} = useGrupoHorarios(grupoId)

// ── Members / access ──
const members             = ref<Member[]>([])
const membersLoading      = ref(true)
const grantSaving         = ref(false)
const falhaCatalogo = ref(false)
const falhaBusca = ref(false)
const retornoPermissao = ref('')
const avisoPermissao = ref<HTMLElement | null>(null)
const membroEscolhido = computed(() => members.value.find(m => m.id === grantForm.value.targetUserId))
const catalogo            = ref<CatalogoItem[]>([])
const userSearchQuery     = ref('')
const userSearchOptions   = ref<{ label: string; value: string; userId: string }[]>([])
const userSearchLoading   = ref(false)
let userSearchTimer: ReturnType<typeof setTimeout> | null = null

const grantForm = ref<{ targetUserId: string | null; funcionalidadeId: string | null; acessoId: string | null }>({
  targetUserId: null,
  funcionalidadeId: null,
  acessoId: null,
})

// The catalogue (funcionalidade × valid acessos) comes from the server —
// single source of truth with what grantAccess accepts, so the picker can't
// offer a pair that means nothing (plantas / aprovar, perfil / visualizar…).
// `perfil / gerenciar` is the super-grant (= creator in everything). Since
// 2026-10-22 any manager hands it out — a grupo must be able to outlive its
// creator — so it is offered to every manager.
const funcionalidadeOptions = computed(() =>
  catalogo.value.map((f) => ({ label: rotuloFuncionalidade(f.funcionalidade), value: f.id }))
)
const funcionalidadeSelecionadaNome = computed(() =>
  catalogo.value.find((f) => f.id === grantForm.value.funcionalidadeId)?.funcionalidade ?? null,
)
const acessoOptions = computed(() => {
  const f = catalogo.value.find((x) => x.id === grantForm.value.funcionalidadeId)
  return (f?.acessos ?? []).map((a) => ({ label: a.acesso, value: a.id }))
})
function onFuncionalidadeChange() {
  // The valid acessos change with the funcionalidade — never keep a stale pick.
  grantForm.value.acessoId = null
}
function explicacaoFuncionalidade(nome: string): string {
  switch (nome) {
    case 'producao': return 'Produção do grupo: visualizar lê plantas e produções do grupo; gerenciar cria e edita.'
    case 'produtos': return 'Mercado do grupo: visualizar vê anúncios e vendas; gerenciar anuncia, edita e dá baixa; aprovar permite ver as vendas e liberar anúncios dos outros membros para a feirinha (é uma responsabilidade à parte — gerenciar não aprova).'
    case 'financeiro': return 'Finanças do grupo: visualizar lê o caixa, a chave Pix e os repasses; gerenciar também confirma Pix com comprovante, registra repasses, edita lançamentos e define a comissão.'
    case 'perfil': return 'ACESSO TOTAL: equivale ao criador em tudo — perfil, membros e permissões, autorização de venda, e também produção, anúncios, finanças e entregas. Quem tem este acesso concede e remove; a última pessoa com ele não pode ser removida, para o grupo nunca ficar sem ninguém. Dê a quem coordena o grupo com você — e a pelo menos uma pessoa além de você.'
    case 'entrega_local': return 'Delivery: entregar dá baixa nos pedidos desse tipo; gerenciar também abre o histórico e os totais a receber.'
    case 'entrega_correios': return 'Despachos por transportadora: entregar gera a etiqueta e dá baixa nos pedidos desse tipo; gerenciar também abre o histórico.'
    case 'entrega_retirada': return 'Retiradas no local: entregar dá baixa nos pedidos desse tipo; gerenciar também abre o histórico.'
    case 'compras': return 'Compras do grupo: visualizar vê as compras feitas em nome do grupo (sob a lente); gerenciar fecha pedidos no CNPJ do grupo, anexa comprovante, contesta e pede nota. O grupo precisa ter CNPJ no cadastro fiscal.'
    default: return ''
  }
}
/** Any manager closes any tag (2026-10-22); the server refuses only the last manager's perfil/gerenciar. */
function podeRevogar(_g: MemberGrant): boolean {
  return !!grupo.value?.can_manage
}
/** The split is a finance decision (server: financeiro/gerenciar; can_manage passes). */
const podeGerirComissao = computed(() => !!grupo.value?.can_manage || acessoDe('financeiro') === 'gerenciar')

// ── Helpers ──

// ── Loaders ──
async function loadGrupo() {
  grupoLoading.value = true
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}`)
    if (!res.ok) {
      message.error('Erro ao carregar grupo')
      return
    }
    const data = await res.json()
    grupo.value = data
    bioAtual.value = data.bio ?? ''
    aplicarHorariosDoGrupo(data)
    perfilFiscalGrupo.value = data.perfil_fiscal ?? 'nao_contribuinte'
    basicForm.value = {
      cnpj:         data.cnpj ?? '',
      pix_key:      data.pix_key ?? '',
      pix_key_type: data.pix_key_type ?? null,
      is_vendedor:  Boolean(data.is_vendedor),
      perfil_publico: data.perfil_publico !== false,
      anuncios_viajam: data.anuncios_viajam !== false,
      entrega_local_ativa: data.entrega_local_valor != null,
      entrega_local_valor: data.entrega_local_valor != null ? Number(data.entrega_local_valor) : 0,
      envio_correios: Boolean(data.envio_correios),
      despacho_com_seguro: data.despacho_com_seguro !== false,
      retirada_local: Boolean(data.retirada_local),
      entrega_cidades: Array.isArray(data.entrega_cidades) ? data.entrega_cidades : [],
    }
    originalBasic.value = { ...basicForm.value }
    // D53: dia do repasse.
    repasseForm.value = { ciclo: data.repasse_ciclo ?? null, dia: data.repasse_dia ?? null }
    repasseOriginal.value = { ...repasseForm.value }
    // Split de pagamento — getById já devolve o percentual vigente.
    comissaoForm.value = Number(data.comissao_percent ?? 0)
    comissaoOriginal.value = comissaoForm.value
  } catch {
    message.error('Erro de conexão')
  } finally {
    grupoLoading.value = false
  }
}

// ── Split de pagamento (comissão do grupo) ──
const comissaoForm = ref<number | null>(0)
const comissaoOriginal = ref<number | null>(0)
const comissaoSaving = ref(false)

// A comissão é digitada: espera a pessoa parar (700 ms) antes de gravar.
let comissaoTimer: ReturnType<typeof setTimeout> | null = null
function onComissaoInput() {
  if (comissaoTimer) clearTimeout(comissaoTimer)
  comissaoTimer = setTimeout(() => {
    comissaoTimer = null
    if (comissaoForm.value == null || comissaoForm.value === comissaoOriginal.value) return
    void salvarComissao()
  }, 700)
}
function salvarComissaoAgora() {
  if (comissaoTimer) { clearTimeout(comissaoTimer); comissaoTimer = null }
  void salvarComissao()
}
async function salvarComissao() {
  if (comissaoForm.value == null) return
  comissaoSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}/comissao`, { percentual_grupo: comissaoForm.value })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao salvar split'); return }
    comissaoForm.value = Number(data.percentual_grupo ?? comissaoForm.value)
    comissaoOriginal.value = comissaoForm.value
    message.success('Split de pagamento atualizado')
  } catch { message.error('Erro de conexão') }
  finally  { comissaoSaving.value = false }
}

async function loadLogo() {
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/logo`)
    if (!res.ok) return
    const data = await res.json()
    logoUrl.value = data.logo_url ?? null
  } catch {/* ignore */}
}

async function loadMembers(silencioso = false) {
  if (!silencioso) membersLoading.value = true
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/members`)
    if (!res.ok) { message.error('Erro ao carregar membros'); return }
    members.value = await res.json()
  } catch { message.error('Erro de conexão') }
  finally  { membersLoading.value = false }
}

async function loadCatalogs() {
  try {
    const res = await api.get('/auth/grupos/permissoes-catalogo')
    if (!res.ok) { falhaCatalogo.value = true; return }
    catalogo.value = await res.json()
    falhaCatalogo.value = !catalogo.value.length
  } catch { falhaCatalogo.value = true }
}

// ── Save handlers — basic + nome ──
async function handleSaveNome(valor: string) {
  const nome = valor.trim()
  if (nome === (grupo.value?.nome ?? '')) return
  if (nome.length < 2) { message.error('Nome deve ter ao menos 2 caracteres'); return }
  nomeSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}/nome`, { nome })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao salvar nome'); return }
    if (grupo.value) grupo.value.nome = nome
    message.success('Nome atualizado')
  } catch { message.error('Erro de conexão') }
  finally  { nomeSaving.value = false }
}

async function handleSaveBio(valor: string) {
  const bio = valor.trim()
  if (bio === bioAtual.value) return
  bioSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}/bio`, { bio })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao salvar descrição'); return }
    bioAtual.value = bio
    message.success('Descrição atualizada')
  } catch { message.error('Erro de conexão') }
  finally  { bioSaving.value = false }
}

/** Slug lives in the identity header now — saved alone via the same PUT Dados básicos uses. */
async function handleSaveSlug(valor: string) {
  const slug = valor.trim().toLowerCase()
  if (slug === (grupo.value?.username_slug ?? '')) return
  if (slug.length < 2 || !/^[a-z0-9-]+$/.test(slug)) {
    message.error('O @ precisa ter pelo menos 2 letras ou números')
    return
  }
  slugSaving.value = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}`, { slug })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao salvar o @'); return }
    if (grupo.value) grupo.value.username_slug = data.grupo?.username_slug ?? slug
    message.success('@ atualizado')
  } catch { message.error('Erro de conexão') }
  finally  { slugSaving.value = false }
}

// Cidades de entrega do grupo gravam NA HORA (2026-10-10), igual ao perfil
// da pessoa: marcar ou tirar uma tag já faz o PUT, parcial, com a lista e a
// taxa de entrega na cidade (sem a taxa, "Entrega na cidade" marcada mas
// nunca salva voltava desmarcada no refresh e escondia as cidades gravadas).
// O resto do formulário continua no Salvar. `originalBasic` acompanha, para
// o Salvar não reenviar o que já foi gravado. Em falha, a lista volta.
let sequenciaCidadesGrupo = 0
async function onCidadesEntregaGrupo(cidades: EntregaCidade[]) {
  const anterior = basicForm.value.entrega_cidades
  basicForm.value.entrega_cidades = cidades
  const minha = ++sequenciaCidadesGrupo
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}`, {
      entrega_cidades: cidades,
      entrega_local_valor: basicForm.value.entrega_local_ativa ? (basicForm.value.entrega_local_valor ?? 0) : null,
    })
    const data = await res.json().catch(() => ({}))
    if (minha !== sequenciaCidadesGrupo) return
    if (!res.ok) {
      basicForm.value.entrega_cidades = anterior
      message.error(data?.error ?? data?.details?.[0] ?? 'Falha ao salvar as cidades de entrega')
      return
    }
    if (grupo.value && data.grupo) Object.assign(grupo.value, data.grupo)
    const g = data.grupo ?? {}
    basicForm.value.entrega_cidades = Array.isArray(g.entrega_cidades) ? g.entrega_cidades : cidades
    basicForm.value.entrega_local_ativa = g.entrega_local_valor != null
    basicForm.value.entrega_local_valor = g.entrega_local_valor != null ? Number(g.entrega_local_valor) : 0
    originalBasic.value = {
      ...originalBasic.value,
      entrega_cidades: basicForm.value.entrega_cidades,
      entrega_local_ativa: basicForm.value.entrega_local_ativa,
      entrega_local_valor: basicForm.value.entrega_local_valor,
    }
    message.success(cidades.length ? 'Cidades de entrega salvas' : 'Entrega só no município do grupo')
  } catch {
    if (minha !== sequenciaCidadesGrupo) return
    basicForm.value.entrega_cidades = anterior
    message.error('Erro de conexão ao salvar as cidades')
  }
}

// ── Logo ──
// Picking the file IS the save action (same one-click flow AtualizarPerfil's
// avatar uses) — the header's pencil opens the picker, this uploads and links.
async function handleTrocarLogo(original: File) {
  logoSaving.value = true
  try {
    // Reduz no navegador e transcodifica HEIC (iPhone) para JPEG — o servidor
    // não lê HEIC e recusa acima de 10 MB. Mesmo caminho das fotos de anúncio.
    let file: File
    try { file = await comprimirParaUpload(original) }
    catch (e) { message.error(`Não deu para preparar a imagem: ${e instanceof Error ? e.message : 'erro desconhecido'}`); return }
    const formData = new FormData()
    formData.append('file', file, file.name)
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
    if (!uploadRes.ok) { message.error(uploadData?.error ?? 'Falha ao enviar imagem'); return }
    const imagemId = uploadData?.imagem?.id
    if (!imagemId) { message.error('Resposta inesperada do servidor de imagens'); return }
    const linkRes = await api.put(`/auth/grupos/${grupoId.value}/logo`, { imagem_id: imagemId })
    const linkData = await linkRes.json().catch(() => ({}))
    if (!linkRes.ok) { message.error(linkData?.error ?? 'Falha ao definir logo'); return }
    logoUrl.value = uploadData.imagem.imagem_url
    message.success('Logo atualizado')
  } catch (e) { reportarFalhaDeUpload('logo do grupo', e, original); message.error('Erro de conexão') }
  finally  { logoSaving.value = false }
}
async function handleClearLogo() {
  logoSaving.value = true
  try {
    const res = await api.delete(`/auth/grupos/${grupoId.value}/logo`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao remover logo'); return }
    logoUrl.value = null
    message.success('Logo removido')
  } catch { message.error('Erro de conexão') }
  finally  { logoSaving.value = false }
}

// ── Endereços ──
/** CEP → formatted preview for the header's add-modal (null on miss). */
/** Pick which address the identity header displays. */

// ── Redes sociais ──

// ── WhatsApp ──

// ── Members ──
/** Iniciais do membro para o avatar vazio — mesma regra do ProdutoCard. */
function iniciaisMembro(m: Member): string {
  const nome = m.nome ?? m.username_slug ?? m.email ?? ''
  if (!nome) return '?'
  const partes = nome.trim().split(/\s+/).filter(Boolean)
  const primeira = partes[0]?.[0] ?? ''
  const segunda = partes[1]?.[0] ?? ''
  return ((primeira + segunda) || primeira || '?').toUpperCase()
}

/** Abre o perfil público do membro. Sem slug não há rota — não faz nada. */
function irPerfilMembro(m: Member) {
  if (!m.username_slug) return
  router.push({ name: 'user-profile', params: { slug: m.username_slug } })
}

// ── Pessoa sem conta no quadro (2026-09-06): Pix, histórico, vincular, excluir ──
const pessoasPainel = ref<InstanceType<typeof GrupoPessoasPainel> | null>(null)

function fmtDataHora(iso: string): string {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
}

/** Chave Pix editada em linha; vazio remove (vira linha "chave removida" no histórico). */
const pixEdit = ref<{ pessoaId: string | null; valor: string; salvando: boolean }>({ pessoaId: null, valor: '', salvando: false })
function editarPix(m: Member) {
  pixEdit.value = { pessoaId: m.pessoa_id ?? null, valor: m.pix_key ?? '', salvando: false }
}
// Produtora autorizada (2026-10-26): grava na hora; em falha a caixa volta.
const produtoraSalvandoId = ref<string | null>(null)
async function salvarProdutora(m: Member, v: boolean) {
  if (!m.pessoa_id) return
  const antes = !!m.produtora_autorizada
  m.produtora_autorizada = v
  produtoraSalvandoId.value = m.pessoa_id
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}/pessoas/${m.pessoa_id}`, { produtora_autorizada: v })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { m.produtora_autorizada = antes; message.error(data?.error ?? 'Não foi possível salvar'); return }
    invalidarPessoas()
    message.success(v ? `${m.nome ?? 'Pessoa'} pode ser produtora em anúncios` : `${m.nome ?? 'Pessoa'} não entra mais como produtora em anúncios`)
  } catch { m.produtora_autorizada = antes; message.error('Erro de conexão') }
  finally { produtoraSalvandoId.value = null }
}
async function salvarPix(m: Member) {
  if (!m.pessoa_id || pixEdit.value.salvando) return
  pixEdit.value.salvando = true
  try {
    const res = await api.put(`/auth/grupos/${grupoId.value}/pessoas/${m.pessoa_id}`, { pix_key: pixEdit.value.valor.trim() })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível salvar a chave'); return }
    message.success(pixEdit.value.valor.trim() ? 'Chave Pix salva' : 'Chave Pix removida')
    pixEdit.value.pessoaId = null
    invalidarPessoas()
    await loadMembers()
  } catch { message.error('Erro de conexão') }
  finally { pixEdit.value.salvando = false }
}

// ── Histórico de acessos por membro + quem já saiu (2026-10-22) ─────────────
interface PessoaRef { usuario_id: string; nome: string | null; username_slug: string | null; email?: string | null; conta_apagada?: boolean }
interface EventoAcesso {
  tipo: 'criou_grupo' | 'convite' | 'concedido' | 'aceito' | 'convite_recusado' | 'revogado' | 'saiu' | 'entrou' | 'voltou' | 'removido_do_grupo'
  em: string
  por: PessoaRef | null
  permissao: string | null
}
interface HistoricoMembro { usuario: PessoaRef | null; criador: boolean; membro_atual: boolean; eventos: EventoAcesso[] }
interface ExMembro { id: string; email: string | null; username_slug: string | null; nome: string | null; conta_apagada: boolean; saiu_em: string | null; saiu_por_si: boolean }
const histMembro = ref<{ aberto: boolean; nome: string; carregando: boolean; dados: HistoricoMembro | null }>({ aberto: false, nome: '', carregando: false, dados: null })
useBackButtonClose(computed({ get: () => histMembro.value.aberto, set: (v) => { histMembro.value.aberto = v } }))
async function abrirHistoricoMembro(usuarioId: string, nome: string) {
  histMembro.value = { aberto: true, nome, carregando: true, dados: null }
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/members/${usuarioId}/historico`)
    histMembro.value.dados = res.ok ? await res.json() : null
    if (!res.ok) message.error((await res.json().catch(() => ({})))?.error ?? 'Não foi possível carregar o histórico')
  } catch { message.error('Erro de conexão') }
  finally { histMembro.value.carregando = false }
}
function nomeDe(p: PessoaRef | null): string {
  if (!p) return 'alguém'
  return p.nome || (p.username_slug ? '@' + p.username_slug : null) || p.email || (p.conta_apagada ? 'conta apagada' : 'alguém')
}
/** Uma linha legível por evento, na primeira pessoa do grupo. */
function textoEventoAcesso(e: EventoAcesso): string {
  switch (e.tipo) {
    case 'criou_grupo': return 'Criou o grupo'
    case 'convite': return `Convite de ${e.permissao} enviado por ${nomeDe(e.por)}`
    case 'concedido': return `${e.permissao} concedido por ${nomeDe(e.por)}`
    case 'aceito': return `Aceitou o convite de ${e.permissao}`
    case 'convite_recusado': return e.por && histMembro.value.dados?.usuario?.usuario_id === e.por.usuario_id ? `Recusou o convite de ${e.permissao}` : `Convite de ${e.permissao} cancelado por ${nomeDe(e.por)}`
    case 'revogado': return `${e.permissao} removido por ${nomeDe(e.por)}`
    case 'saiu': return e.permissao ? `Abriu mão de ${e.permissao}` : 'Saiu do grupo'
    case 'entrou': return 'Entrou no grupo'
    case 'voltou': return 'Voltou ao grupo'
    case 'removido_do_grupo': return `Ficou sem nenhum acesso — saiu do grupo (removida por ${nomeDe(e.por)})`
    default: return e.tipo
  }
}
const exMembros = ref<{ aberto: boolean; carregando: boolean; itens: ExMembro[] }>({ aberto: false, carregando: false, itens: [] })
async function alternarExMembros() {
  exMembros.value.aberto = !exMembros.value.aberto
  if (!exMembros.value.aberto) return
  exMembros.value.carregando = true
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/members/antigos`)
    exMembros.value.itens = res.ok ? await res.json() : []
  } catch { exMembros.value.itens = [] }
  finally { exMembros.value.carregando = false }
}
function formatDataHora(iso: string | null | undefined): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

const pixHist = ref<{ aberto: boolean; nome: string; carregando: boolean; itens: PixHistoricoItem[] }>({ aberto: false, nome: '', carregando: false, itens: [] })
async function abrirPixHistorico(m: Member) {
  if (!m.pessoa_id) return
  pixHist.value = { aberto: true, nome: m.nome ?? '', carregando: true, itens: [] }
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/pessoas/${m.pessoa_id}/pix-historico`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível carregar o histórico'); pixHist.value.aberto = false; return }
    pixHist.value.itens = Array.isArray(data) ? data : []
  } catch { message.error('Erro de conexão'); pixHist.value.aberto = false }
  finally { pixHist.value.carregando = false }
}

/** Excluir a pessoa: a API exclui junto os anúncios de que ela é responsável (ficam na auditoria). */
const pessoaExcluindoId = ref<string | null>(null)
async function excluirPessoa(m: Member) {
  if (!m.pessoa_id) return
  pessoaExcluindoId.value = m.pessoa_id
  try {
    const res = await api.delete(`/auth/grupos/${grupoId.value}/pessoas/${m.pessoa_id}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível excluir'); return }
    const n = Number(data?.anuncios_excluidos ?? 0)
    message.success(n > 0
      ? `${m.nome} excluída; ${n} anúncio${n === 1 ? '' : 's'} em nome dela ${n === 1 ? 'foi excluído' : 'foram excluídos'}`
      : `${m.nome} excluída do grupo`)
    invalidarPessoas()
    await loadMembers()
  } catch { message.error('Erro de conexão') }
  finally { pessoaExcluindoId.value = null }
}

const anunciosExcluidos = ref<{ aberto: boolean; carregando: boolean; itens: AnuncioExcluido[] }>({ aberto: false, carregando: false, itens: [] })
async function abrirAnunciosExcluidos() {
  anunciosExcluidos.value = { aberto: true, carregando: true, itens: [] }
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}/anuncios-excluidos`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Não foi possível carregar'); anunciosExcluidos.value.aberto = false; return }
    anunciosExcluidos.value.itens = Array.isArray(data) ? data : []
  } catch { message.error('Erro de conexão'); anunciosExcluidos.value.aberto = false }
  finally { anunciosExcluidos.value.carregando = false }
}
function rotuloMotivoExclusao(m: string | null): string {
  if (m === 'pessoa_removida') return 'pessoa removida do grupo'
  return m ?? 'sem motivo registrado'
}

/** E-mail completo ou @usuário: a busca é exata (e o resultado único já fica escolhido). */
function buscaEhExata(q: string): boolean {
  return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(q) || q.startsWith('@')
}
/** Há convite de perfil/gerenciar ainda não aceito (não conta como gestora até o aceite). */
const convitePerfilPendente = computed(() =>
  members.value.some((m) => m.grants.some((g) => g.pending && g.funcionalidade.funcionalidade === 'perfil' && g.acesso.acesso === 'gerenciar')),
)
/**
 * Recontagem de quem administra, depois de conceder ou remover permissão
 * (2026-10-22): o aviso "só uma pessoa administra" lê `grupo.gestores`, que
 * vinha só no carregamento da tela — concedido o acesso total, o aviso ficava.
 */
async function atualizarGestores() {
  try {
    const res = await api.get(`/auth/grupos/${grupoId.value}`)
    if (res.ok && grupo.value) grupo.value.gestores = (await res.json())?.gestores
  } catch { /* fica o valor anterior; o próximo carregamento acerta */ }
}
/** O texto da última busca que voltou vazia (para a dica); null = sem busca vazia pendente. */
const userSearchSemResultado = ref<string | null>(null)
/** A pessoa escolhida (a tag verde abaixo do campo) — é o que o botão "Conceder acesso" usa. */
const usuarioSelecionado = computed(() => userSearchOptions.value.find((o) => o.userId === grantForm.value.targetUserId) ?? null)
let buscaAtual = 0
function cancelarBusca() {
  buscaAtual++
  if (userSearchTimer) clearTimeout(userSearchTimer)
  userSearchLoading.value = false
}
onBeforeUnmount(cancelarBusca)
function limparUsuarioSelecionado() {
  cancelarBusca()
  retornoPermissao.value = ''
  grantForm.value = { targetUserId: null, funcionalidadeId: null, acessoId: null }
  userSearchQuery.value = ''
  userSearchOptions.value = []
}
function onUserSearchInput(value: string) {
  cancelarBusca()
  const busca = buscaAtual
  falhaBusca.value = false
  retornoPermissao.value = ''
  userSearchSemResultado.value = null
  // Picking an option also fires update:value (with the option's full label),
  // AFTER @select already stored the user id — blindly nulling here wiped the
  // selection and left "Conceder acesso" permanently disabled. Only clear the
  // target when the text no longer matches a listed option.
  const match = userSearchOptions.value.find((o) => o.value === value)
  grantForm.value.targetUserId = match?.userId ?? null
  if (match) return
  userSearchOptions.value = []
  if (!value || value.trim().length < 3) return
  const q = value.trim()
  userSearchTimer = setTimeout(async () => {
    userSearchLoading.value = true
    try {
      const res = await api.get(`/auth/grupos/${grupoId.value}/members/search?q=${encodeURIComponent(q)}`)
      if (busca !== buscaAtual) return
      if (!res.ok) { falhaBusca.value = true; return }
      const users: { id: string; email: string; nome: string | null; membro?: boolean }[] = await res.json()
      if (busca !== buscaAtual) return
      // Quem já é membro aparece marcado (2026-10-22): escolher soma uma permissão.
      userSearchOptions.value = users.map((u) => {
        const base = u.nome ? `${u.nome} (${u.email})` : u.email
        const membro = members.value.find(m => m.id === u.id)
        const texto = membro?.pending ? `${base} — convite pendente` : u.membro ? `${base} — já é membro` : base
        return { label: texto, value: texto, userId: u.id }
      })
      // Só a busca que a pessoa ainda está vendo conta como "vazia".
      if (users.length === 0 && userSearchQuery.value.trim() === q) userSearchSemResultado.value = q
      // E-mail completo ou @ digitados: o servidor devolve exatamente uma
      // conta — já fica escolhida, sem exigir o toque na lista (era aí que
      // "não consigo adicionar": o botão seguia desligado).
      if (buscaEhExata(q) && users.length === 1) grantForm.value.targetUserId = users[0]!.id
    } catch { if (busca === buscaAtual) falhaBusca.value = true }
    finally { if (busca === buscaAtual) userSearchLoading.value = false }
  }, 300)
}
function onUserSelected(value: string) {
  const opt = userSearchOptions.value.find((o) => o.value === value)
  grantForm.value.targetUserId = opt?.userId ?? null
  userSearchSemResultado.value = null
}

async function handleGrantAccess() {
  if (grantSaving.value || !grantForm.value.targetUserId || !grantForm.value.funcionalidadeId || !grantForm.value.acessoId) return
  const area = funcionalidadeSelecionadaNome.value
  const acesso = acessoOptions.value.find(a => a.value === grantForm.value.acessoId)
  if (!area || !acesso) return
  retornoPermissao.value = ''
  grantSaving.value = true
  try {
    const res = await api.post(`/auth/grupos/${grupoId.value}/grants`, {
      targetUserId:     grantForm.value.targetUserId,
      funcionalidadeId: grantForm.value.funcionalidadeId,
      acessoId:         grantForm.value.acessoId,
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? data?.details?.[0] ?? 'Erro ao conceder acesso'); return }
    const pendente = data.grant?.pending === true
    const permissao = rotuloGrant(area, acesso.label)
    const acao = membroEscolhido.value ? 'Permissão adicionada ao convite' : 'Convite enviado'
    // O nome vai no aviso porque o campo da pessoa é apagado logo abaixo.
    const quem = usuarioSelecionado.value?.value ?? membroEscolhido.value?.nome ?? null
    const para = quem ? ` para ${quem}` : ''
    void atualizarGestores()
    // Pedido dela (2026-12-20): adicionada a pessoa, o campo volta vazio —
    // a busca, a pessoa escolhida, a área e o nível.
    limparUsuarioSelecionado()
    retornoPermissao.value = pendente
      ? `${acao}${para} (${permissao}). A pessoa precisa aceitar em Meus grupos.`
      : `Permissão ativa${para} (${permissao}).`
    await loadMembers(true)
    await nextTick()
    if (avisoPermissao.value) rolarAte(avisoPermissao.value, 'nearest')
  } catch { message.error('Erro de conexão') }
  finally  { grantSaving.value = false }
}

// ── Remover permissão: pede confirmação (2026-10-22) ────────────────────────
const revogarAberto = ref(false)
const revogando = ref(false)
const revogar = ref<{ grantId: string; nome: string; rotulo: string; pending: boolean; ultimoGrant: boolean } | null>(null)
useBackButtonClose(revogarAberto)
function pedirRevogar(m: Member, g: MemberGrant) {
  revogar.value = {
    grantId: g.id,
    nome: m.nome ?? m.username_slug ?? m.email,
    rotulo: rotuloGrant(g.funcionalidade.funcionalidade, g.acesso.acesso),
    pending: !!g.pending,
    ultimoGrant: m.grants.length === 1 && !m.is_creator,
  }
  revogarAberto.value = true
}
async function confirmarRevogar() {
  if (!revogar.value) return
  revogando.value = true
  try {
    const ok = await handleRevokeGrant(revogar.value.grantId, revogar.value.pending && revogar.value.ultimoGrant)
    if (ok) { revogarAberto.value = false; revogar.value = null }
  } finally { revogando.value = false }
}
async function handleRevokeGrant(grantId: string, pending = false): Promise<boolean> {
  try {
    const res = await api.delete(`/auth/grupos/${grupoId.value}/grants/${grantId}`)
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { message.error(data?.error ?? 'Erro ao revogar'); return false }
    retornoPermissao.value = ''
    message.success(pending ? 'Convite cancelado' : 'Permissão removida')
    await loadMembers()
    void atualizarGestores()
    return true
  } catch { message.error('Erro de conexão'); return false }
}

onMounted(async () => {
  // Configurações e perfil de um grupo só se veem DENTRO da lente dele: chegar
  // aqui como você mesmo (link antigo, bookmark, criação) troca a lente e
  // recarrega. Sem isso a página oferecia acesso ao grupo no contexto pessoal.
  if (grupoContexto.value?.id !== grupoId.value) {
    setGrupoContexto({ id: grupoId.value, nome: grupoContexto.value?.nome ?? 'Grupo' })
    window.location.reload()
    return
  }
  await loadGrupo()
  // Volta do Melhor Envio (D145, rascunhoVendaGrupo.ts deixa a marca): reabre
  // o "Vender pelo grupo" na chegada.
  try {
    if (grupo.value && sessionStorage.getItem('grupo:abrirVenda') === grupoId.value) {
      sessionStorage.removeItem('grupo:abrirVenda')
      showGrupoVendedorOnboarding.value = true
    }
  } catch { /* sem sessionStorage: a pessoa abre pelo interruptor */ }
  if (grupo.value) {
    await Promise.all([
      loadLogo(),
      loadContatos(),
      loadMembers(),
      loadCatalogs(),
      carregarVendaGrupoStatus(),
    ])
    if (route.hash === '#dia-do-repasse' || route.hash === '#melhor-envio') {
      await nextTick()
      irParaSecao(route.hash.slice(1))
    }
  } else {
    enderecosLoading.value = false
    socialsLoading.value   = false
    whatsappsLoading.value = false
    membersLoading.value   = false
  }
})
</script>

<style scoped lang="sass">
.produtora-linha
    margin-top: 4px
    font-size: 0.9rem

// Passos de identificação de quem solicita a venda pelo grupo (2026-10-26).
.req-solicitante
    display: flex
    flex-direction: column
    gap: 8px
    margin-top: 8px
.req-passo
    display: flex
    flex-direction: column
    gap: 6px
    font-size: 0.9rem
    &.ok
        color: #18a058
.req-form
    display: flex
    gap: 8px
    align-items: center
    flex-wrap: wrap

// Campo digitado + botão "Salvar" embaixo, centralizado (2026-10-25).
.campo-com-salvar
    display: flex
    flex-direction: column
    align-items: center
    gap: 8px
    width: 100%
    > .n-input
        width: 100%

$tablet: 640px
$desktop: 900px

h1
    color: white
    text-align: center
    font-weight: bold
    font-size: 1.3rem
    margin-top: 2.5rem

.retorno-permissao
    color: #91e9b2
    padding: 10px 14px
    border-left: 2px solid currentColor
    background: #16271f
    line-height: 1.5
    margin-top: 12px

#melhor-envio
    scroll-margin-top: 2rem

// Cards read as plain panels now — no outline box. Applies to the section cards
// AND the item cards nested inside them (members, endereços, redes, WhatsApp);
// scope to `.grupo-card` if the inner lists need their separators back.
:deep(.n-card.n-card--bordered)
    border: none

// The sub-section dividers inside cards ("Adicionar endereço", "Conceder
// acesso", …) keep their centred label but lose the horizontal rule — the
// section-title underline above is the only divider mark now. The line is a
// 1px element painted via background-color; clearing it leaves the flex spacers
// that keep the label centred.
:deep(.n-divider:not(.n-divider--vertical) .n-divider__line)
    background-color: transparent

.container
    display: flex
    justify-content: center

.grupo-card
    width: 100%
    max-width: 600px

    overflow: auto

// "i" do membro e histórico de acessos (2026-10-22).
.info-btn
    font-size: 0.78rem
.info-i
    display: inline-flex
    width: 16px
    height: 16px
    border-radius: 50%
    border: 1px solid currentColor
    align-items: center
    justify-content: center
    font-weight: 700
    font-style: italic
    font-size: 0.7rem
.membro-info
    margin-left: auto
.hist-lista
    list-style: none
    padding: 0
    margin: 0
    display: flex
    flex-direction: column
    gap: 6px
.hist-item
    display: flex
    gap: 10px
    font-size: 0.88rem
    line-height: 1.35
    padding: 4px 0
    border-top: 1px solid rgba(255, 255, 255, 0.08)
.hist-data
    flex: none
    width: 7.5rem
    opacity: 0.65
    font-variant-numeric: tabular-nums
.hist-entrou, .hist-voltou
    color: #7fe7c4
.hist-saiu, .hist-removido_do_grupo, .hist-revogado, .hist-convite_recusado
    color: #f5b350
.ex-membros
    display: flex
    flex-direction: column
    gap: 6px
    margin: 4px 0 12px
.ex-membro
    display: flex
    align-items: center
    gap: 10px
    padding: 6px 8px
    border-radius: 6px
    background: rgba(255, 255, 255, 0.04)
.ex-membro-textos
    display: flex
    flex-direction: column
    min-width: 0
    flex: 1
// Dica e seleção da busca de usuário (conceder acesso).
.busca-dica
    display: block
    font-size: 0.8rem
    margin-top: 4px
    line-height: 1.35
.busca-dica-vazia
    color: #f5b350
.busca-selecionado
    margin-top: 6px
.grupo-card :deep(.n-tag)
    max-width: 100%
    height: auto
    min-height: 26px
    white-space: normal
    overflow-wrap: anywhere

@media (max-width: $tablet)
    .container
        width: 100vw
        margin-bottom: 1rem

@media (min-width: $tablet)
    .container
        width: 90vw
        margin: auto
        margin-bottom: 2rem

@media (min-width: $desktop)
    .container
        width: 50vw
        margin: auto
        margin-bottom: 2rem

.split-explicacao
    margin: 0
    font-size: 0.9rem
    opacity: 0.85

// Toggle Vendedor/Não vendedor — abre "Outros dados", centralizado.
.vendedor-toggle
    display: flex
    justify-content: center
    padding: 4px 0 2px

// Botão de salvar centralizado no cartão (n-space embrulha cada filho, então
// `align-self` no botão não pegaria — o item flex é o wrapper).
// D53: ciclo + dia do repasse lado a lado.
.repasse-campos
  display: flex
  gap: 10px
  flex-wrap: wrap

.salvar-centro
    display: flex
    justify-content: center

// Linha do membro — espelha `.produto-seller` do ProdutoCard (avatar 28px +
// nome, e-mail em segunda linha), para uma pessoa ler igual em toda a app.
.membro-linha
    display: flex
    flex-wrap: wrap
    align-items: center
    gap: 10px

    &.is-link
        cursor: pointer
        border-radius: 6px
        margin: -4px -6px
        padding: 4px 6px
        &:hover
            background-color: rgba(255, 255, 255, 0.06)

.membro-avatar
    flex: none

// min-width: 0 deixa as duas linhas usarem ellipsis em vez de esticar a linha.
.membro-textos
    display: flex
    flex-direction: column
    min-width: 0
    flex: 1 1 110px

.membro-nome
    font-size: 0.9rem
    font-weight: 500
    color: rgba(255, 255, 255, 0.92)
    // A linha abre o perfil público do membro: nome na cor de link quando há perfil.
    &.is-link
        color: var(--cor-link)
    white-space: nowrap
    overflow: hidden
    text-overflow: ellipsis

.membro-email
    font-size: 0.8rem
    color: rgba(255, 255, 255, 0.55)
    white-space: nowrap
    overflow: hidden
    text-overflow: ellipsis

// Pessoa sem conta no quadro (2026-09-06): chave Pix e ações no próprio cartão.
.pessoa-pix-linha
    display: flex
    align-items: center
    gap: 6px
    flex-wrap: wrap
    font-size: 0.85rem

.pessoa-pix-rotulo
    color: rgba(255, 255, 255, 0.55)

.pessoa-pix-valor
    font-family: monospace
    word-break: break-all

    &.vazio
        font-family: inherit
        font-style: italic
        opacity: 0.6

// "vincular conta" à esquerda, lixeira encostada à direita (ação destrutiva
// longe da principal, como nos cartões de planta).
.pessoa-acoes
    display: flex
    align-items: center
    justify-content: space-between
    gap: 12px

// "vincular conta": largura do próprio texto e negrito — é a ação principal da linha.
.btn-vincular
    width: min-content
    font-weight: 700
    white-space: nowrap

.auditoria-linha
    display: flex
    justify-content: flex-end
    margin-bottom: 4px

.pix-hist-item
    display: flex
    flex-direction: column
    gap: 2px
    padding: 6px 0
    border-bottom: 1px solid rgba(255, 255, 255, 0.08)

.pix-hist-topo
    display: flex
    align-items: center
    gap: 8px

.pix-hist-meta
    font-size: 0.8rem
    color: rgba(255, 255, 255, 0.6)

.anuncio-exc-item
    display: flex
    align-items: center
    gap: 10px
    padding: 6px 0
    border-bottom: 1px solid rgba(255, 255, 255, 0.08)

.anuncio-exc-foto
    width: 44px
    height: 44px
    border-radius: 6px
    object-fit: cover
    flex: none

    &.vazio
        background: rgba(255, 255, 255, 0.08)

.anuncio-exc-textos
    display: flex
    flex-direction: column
    min-width: 0
    gap: 2px

.anuncio-exc-titulo
    font-weight: 600
    overflow: hidden
    text-overflow: ellipsis
    white-space: nowrap

// Comissão: o campo e as duas fatias resultantes espalhados na linha, para a
// soma ler como uma divisão e não como três controles enfileirados.
.comissao-linha
    display: flex
    align-items: center
    justify-content: space-around
    flex-wrap: wrap
    gap: 10px

// Rótulo de um grupo de opções dentro do cartão (ex.: "Entrega na cidade").
// Mesmo peso e mesmo respiro dos rótulos do n-form-item, para os dois lerem
// como o mesmo nível de título.
.grupo-campo-titulo
    margin-top: 50px
    font-size: 1.2rem
    font-weight: 700
    opacity: 1

    // Abre o cartão: não há bloco anterior do qual se separar.
    &.sem-topo
        margin-top: 0

// Ar acima de cada rótulo do formulário: sem isso o label de um campo colava
// no campo anterior e os dois liam como um bloco só. Negrito para o rótulo
// se separar do valor digitado logo abaixo.
.grupo-card :deep(.n-form-item .n-form-item-label)
    padding-top: 20px
    font-weight: 700

// Legenda do toggle de privacidade, no canto do cabeçalho.
.privacidade-hint
    font-size: 0.72rem
    color: white
    max-width: 150px
    text-align: right
    line-height: 1.25
</style>
