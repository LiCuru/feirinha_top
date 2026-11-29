import { ref, computed, type ComputedRef, type Ref } from 'vue'
import { useMessage } from 'naive-ui'
import { api } from './api'

/**
 * A grupo's contact block — WhatsApp numbers, social profiles and addresses —
 * in the exact shape `PerfilHeader`'s `comContatos` slot consumes.
 *
 * Two screens show that header for the same grupo: the settings view
 * (AtualizarGrupo) and "Nosso perfil" (GrupoPerfil). Both hit the same
 * endpoints, so the state, the loaders, the header projections and the
 * add/remove handlers live here once rather than being copied into each — the
 * kind of duplication that quietly drifts until the two screens disagree.
 *
 * `grupoId` is read on every call, so a host whose route param changes needs
 * only call `carregar()` again.
 */

export interface EnderecoItem {
    id: string
    cep: string
    logradouro?: string | null
    complemento?: string | null
    bairro?: string | null
    localidade?: string | null
    uf?: string | null
    estado?: string | null
    nome?: string | null
    horario?: string | null
    publico?: boolean
    principal?: boolean
}
export interface SocialItem { id: string; social_profile: string; publico: boolean; added_at: string }
export interface WhatsItem { id: string; whatsapp_number: string; publico: boolean; added_at: string }

export function formatCep(cep: string | null | undefined): string {
    if (!cep) return ''
    const n = (cep ?? '').replace(/\D/g, '')
    return n.length === 8 ? `${n.slice(0, 5)}-${n.slice(5)}` : cep
}

export function formatEndereco(end: Partial<EnderecoItem>): string {
    const parts = [
        end.logradouro,
        end.complemento,
        end.bairro,
        end.localidade && end.uf ? `${end.localidade}/${end.uf}` : (end.localidade || end.uf),
    ].filter(Boolean)
    return parts.length ? parts.join(', ') : 'Endereço sem detalhes'
}

export function useGrupoContatos(grupoId: Ref<string> | ComputedRef<string>) {
    const message = useMessage()

    const enderecos = ref<EnderecoItem[]>([])
    const enderecosLoading = ref(true)
    const enderecoSaving = ref(false)
    const enderecoRemovingId = ref<string | null>(null)

    const socials = ref<SocialItem[]>([])
    const socialsLoading = ref(true)
    const socialSaving = ref(false)
    const socialRemovingId = ref<string | null>(null)

    const whatsapps = ref<WhatsItem[]>([])
    const whatsappsLoading = ref(true)
    const whatsappSaving = ref(false)
    const whatsappRemovingId = ref<string | null>(null)

    /** True while any contact write is in flight — feeds the header's `salvando`. */
    const salvando = computed(() =>
        whatsappSaving.value || socialSaving.value || enderecoSaving.value,
    )

    // ── Header projections ────────────────────────────────────────────────────
    const whatsappsHeader = computed(() =>
        whatsapps.value.map((w) => ({ id: w.id, numero: w.whatsapp_number, publico: w.publico })),
    )
    const sociaisHeader = computed(() =>
        socials.value.map((sp) => ({ id: sp.id, perfil: sp.social_profile, publico: sp.publico })),
    )
    const enderecosHeader = computed(() =>
        enderecos.value.map((e) => ({
            id: e.id,
            texto: `${e.nome ? e.nome + ' — ' : ''}${formatEndereco(e)} · CEP ${formatCep(e.cep)}${e.horario ? ' · ' + e.horario : ''}`,
            publico: e.publico ?? false,
            principal: e.principal ?? false,
        })),
    )

    // ── Loaders ───────────────────────────────────────────────────────────────
    async function loadEnderecos() {
        enderecosLoading.value = true
        try {
            const res = await api.get(`/auth/grupos/${grupoId.value}/enderecos`)
            if (!res.ok) { message.error('Erro ao carregar endereços'); return }
            enderecos.value = await res.json()
        } catch { message.error('Erro de conexão') }
        finally { enderecosLoading.value = false }
    }

    async function loadSocials() {
        socialsLoading.value = true
        try {
            const res = await api.get(`/auth/grupos/${grupoId.value}/social-profiles`)
            if (!res.ok) { message.error('Erro ao carregar redes sociais'); return }
            socials.value = await res.json()
        } catch { message.error('Erro de conexão') }
        finally { socialsLoading.value = false }
    }

    async function loadWhatsapps() {
        whatsappsLoading.value = true
        try {
            const res = await api.get(`/auth/grupos/${grupoId.value}/whatsapp`)
            if (!res.ok) { message.error('Erro ao carregar WhatsApp'); return }
            whatsapps.value = await res.json()
        } catch { message.error('Erro de conexão') }
        finally { whatsappsLoading.value = false }
    }

    /** All three at once — what a host wants on mount. */
    function carregar() {
        return Promise.all([loadEnderecos(), loadSocials(), loadWhatsapps()])
    }

    // ── Endereços ─────────────────────────────────────────────────────────────
    /** CEP → formatted preview for the header's add-modal (null on miss). */
    async function buscarCepHeader(cep: string): Promise<string | null> {
        try {
            const res = await api.post(`/auth/grupos/${grupoId.value}/enderecos/preview`, { cep })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) { message.error(data?.error ?? 'CEP não encontrado'); return null }
            return formatEndereco(data)
        } catch { message.error('Erro de conexão'); return null }
    }

    async function handleAddEndereco(payload: { cep: string; complemento: string; nome: string; publico: boolean }) {
        enderecoSaving.value = true
        try {
            // No `horario`: the address form no longer collects one. The column
            // and the API field stay, so addresses that already carry a value
            // keep rendering it (see enderecosHeader below).
            const res = await api.post(`/auth/grupos/${grupoId.value}/enderecos`, {
                cep: payload.cep,
                complemento: payload.complemento || undefined,
                nome: payload.nome || undefined,
                publico: payload.publico,
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar endereço'); return }
            // Reload instead of prepending: the server decides publico/principal
            // (the first active address auto-becomes the header's display one).
            await loadEnderecos()
            message.success('Endereço adicionado')
        } catch { message.error('Erro de conexão') }
        finally { enderecoSaving.value = false }
    }

    /** Pick which address the identity header displays. */
    async function handleSetEnderecoPrincipal(enderecoId: string) {
        try {
            const res = await api.put(`/auth/grupos/${grupoId.value}/enderecos/${enderecoId}/principal`, {})
            const data = await res.json().catch(() => ({}))
            if (!res.ok) { message.error(data?.error ?? 'Erro ao definir endereço principal'); return }
            await loadEnderecos()
            message.success('Endereço em exibição atualizado')
        } catch { message.error('Erro de conexão') }
    }

    /** Contato já cadastrado passa a público ou privado (2026-11-27). */
    async function handleAlterarPublico(p: { tipo: 'whatsapp' | 'social' | 'endereco'; id: string; publico: boolean }) {
        const caminho = p.tipo === 'whatsapp' ? 'whatsapp' : p.tipo === 'social' ? 'social-profiles' : 'enderecos'
        try {
            const res = await api.put(`/auth/grupos/${grupoId.value}/${caminho}/${p.id}/publico`, { publico: p.publico })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) { message.error(data?.error ?? 'Erro ao mudar a visibilidade'); return }
            if (p.tipo === 'whatsapp') await loadWhatsapps()
            else if (p.tipo === 'social') await loadSocials()
            else await loadEnderecos()
            message.success(p.publico ? 'Agora é público' : 'Agora é privado')
        } catch { message.error('Erro de conexão') }
    }

    async function handleRemoveEndereco(enderecoId: string) {
        enderecoRemovingId.value = enderecoId
        try {
            const res = await api.delete(`/auth/grupos/${grupoId.value}/enderecos/${enderecoId}`)
            const data = await res.json().catch(() => ({}))
            if (!res.ok) { message.error(data?.error ?? 'Erro ao remover'); return }
            enderecos.value = enderecos.value.filter((e) => e.id !== enderecoId)
            message.success('Endereço removido')
        } catch { message.error('Erro de conexão') }
        finally { enderecoRemovingId.value = null }
    }

    // ── Redes sociais ─────────────────────────────────────────────────────────
    async function handleAddSocial(payload: { perfil: string; publico: boolean }) {
        if (!payload.perfil) return
        socialSaving.value = true
        try {
            const res = await api.post(`/auth/grupos/${grupoId.value}/social-profiles`, {
                social_profile: payload.perfil,
                publico: payload.publico,
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar'); return }
            socials.value = [data.social_profile, ...socials.value]
            message.success('Rede social adicionada')
        } catch { message.error('Erro de conexão') }
        finally { socialSaving.value = false }
    }

    async function handleRemoveSocial(id: string) {
        socialRemovingId.value = id
        try {
            const res = await api.delete(`/auth/grupos/${grupoId.value}/social-profiles/${id}`)
            const data = await res.json().catch(() => ({}))
            if (!res.ok) { message.error(data?.error ?? 'Erro ao remover'); return }
            socials.value = socials.value.filter((s) => s.id !== id)
            message.success('Removido')
        } catch { message.error('Erro de conexão') }
        finally { socialRemovingId.value = null }
    }

    // ── WhatsApp ──────────────────────────────────────────────────────────────
    async function handleAddWhatsapp(payload: { numero: string; publico: boolean }) {
        if (!payload.numero) return
        whatsappSaving.value = true
        try {
            const res = await api.post(`/auth/grupos/${grupoId.value}/whatsapp`, {
                whatsapp_number: payload.numero,
                publico: payload.publico,
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok) { message.error(data?.error ?? 'Erro ao adicionar'); return }
            whatsapps.value = [data.whatsapp, ...whatsapps.value]
            message.success('WhatsApp adicionado')
        } catch { message.error('Erro de conexão') }
        finally { whatsappSaving.value = false }
    }

    async function handleRemoveWhatsapp(id: string) {
        whatsappRemovingId.value = id
        try {
            const res = await api.delete(`/auth/grupos/${grupoId.value}/whatsapp/${id}`)
            const data = await res.json().catch(() => ({}))
            if (!res.ok) { message.error(data?.error ?? 'Erro ao remover'); return }
            whatsapps.value = whatsapps.value.filter((w) => w.id !== id)
            message.success('Removido')
        } catch { message.error('Erro de conexão') }
        finally { whatsappRemovingId.value = null }
    }

    return {
        enderecos, enderecosLoading, enderecoSaving, enderecoRemovingId,
        socials, socialsLoading, socialSaving, socialRemovingId,
        whatsapps, whatsappsLoading, whatsappSaving, whatsappRemovingId,
        salvando,
        whatsappsHeader, sociaisHeader, enderecosHeader,
        carregar, loadEnderecos, loadSocials, loadWhatsapps,
        buscarCepHeader,
        handleAddEndereco, handleSetEnderecoPrincipal, handleRemoveEndereco,
        handleAddSocial, handleRemoveSocial,
        handleAddWhatsapp, handleRemoveWhatsapp,
        handleAlterarPublico,
    }
}
