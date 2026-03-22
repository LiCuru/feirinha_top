<template>
    <n-config-provider :theme="darkTheme">
        <div class ='containerDoContainer'>
        <div class = 'container'>
        <n-card title="" style="margin-bottom: 16px; border-style: none;">
        <div class="menu-header">
            <div class="user-info">
                <n-text style="color: #fff; font-size: 0.9rem;">
                    Olá, {{ authStore.user?.nome }}!
                </n-text>
            </div>
            <n-button 
                text 
                style="color: #fff;"
                @click="handleLogout"
                :loading="authStore.isLoading"
            >
                <template #icon>
                    <n-icon>
                        <svg viewBox="0 0 24 24"><path fill="currentColor" d="M16 17v-3H9v-4h7V7l5 5-5 5M14 2a2 2 0 0 1 2 2v2h-2V4H4v16h10v-2h2v2a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h10Z"/></svg>
                    </n-icon>
                </template>
                Sair
            </n-button>
        </div>
        <n-tabs 
            default-value="Meus Produtos" 
            justify-content="space-evenly" 
            type="line"
            @update:value="handleTabChange"
        >
            <n-tab-pane class="descricao" name="Meus Produtos" tab="Meus produtos" @click="handleTabChange">
            </n-tab-pane>
            <n-tab-pane class="descricao" name="Posts" tab="Posts" @click="handleTabChange">
            </n-tab-pane>
            <n-tab-pane class="descricao" name="Perfil" tab="Perfil" @click="handleTabChange">
            </n-tab-pane>
            <n-tab-pane v-if="authStore.isAdmin" class="descricao" name="Segurança" tab="🔐 Segurança" @click="handleTabChange">
            </n-tab-pane>
        </n-tabs>
        </n-card>
        </div>
        </div>
    </n-config-provider>
</template>
<script lang="ts">
    import { defineComponent } from 'vue'
    import { darkTheme } from 'naive-ui'
    import { useTelaPrincipalStore } from '../stores/TelaPrincipalStore'
    import { useAuthStore } from '../stores/AuthStore'
    import { useMessage } from 'naive-ui'
    import { useProdutosMercadoStore } from '../stores/ProdutosMercadoStore'

    // Type for tab names
    type TabName = 'Meus Produtos' | 'Posts' | 'Perfil' | 'Segurança'

    export default defineComponent({
    setup() {
        const message = useMessage()
        return {
        darkTheme, // No explicit type needed (inferred from naive-ui)
        message
        }
    },
    methods: {
        handleTabChange(name: TabName): void {
          if (name === 'Posts') {
            this.ProdutosMercadoStore.fetchProdutos()
          }
          this.TelaPrincipalStore.updateTelaPrincipal(name)
        },
        async handleLogout(): Promise<void> {
        try {
            await this.authStore.logout()
            this.message.success('Logout realizado com sucesso!')
        } catch (error) {
            this.message.error('Erro ao fazer logout')
            console.error('Logout error:', error)
        }
        }
    },
    data(): { 
        TelaPrincipalStore: ReturnType<typeof useTelaPrincipalStore>,
        authStore: ReturnType<typeof useAuthStore>,
        ProdutosMercadoStore: ReturnType<typeof useProdutosMercadoStore>
    } {
        return {
      TelaPrincipalStore: useTelaPrincipalStore(),
      authStore: useAuthStore(),
      ProdutosMercadoStore: useProdutosMercadoStore()
    }
    }
    })
</script>
<style scoped lang="sass">
$tablet: 640px
$desktop: 900px
.containerDoContainer
    position: fixed
    z-index: 1000
    width: 100%
    background-color: rgb(24, 24, 28);


.container
    width: 50%
    margin: auto

.descricao
    text-align: center

//phone
@media (max-width: $tablet)
    .container
        width: 100vw
        margin: auto

//tablet
@media (min-width: $tablet)
    .container
        width: 45rem
        margin: auto

//desktop
@media (min-width: $desktop)
    .container
        width: 45rem
        margin: auto

</style>