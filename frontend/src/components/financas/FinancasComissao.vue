<!-- Visão Comissão de Finanças do grupo: a parte do grupo nas vendas dos
     membros, por pessoa e por produto. Só mostra; quem busca é a tela. -->
<template>
    <n-spin v-if="loading" style="display: block; margin: 40px auto;" />
    <template v-else-if="comissao">
        <n-empty
            v-if="comissao.totais.compras === 0"
            :description="!periodo
                ? 'O grupo ainda não tem vendas pagas. A comissão nasce das vendas dos membros no Mercado.'
                : 'Nenhuma venda do grupo neste período.'"
            style="margin-top: 30px;"
        />
        <template v-else>
            <FinancasTotais titulo="Comissão do grupo" :periodo="periodo" :colunas="[
                { rotulo: 'Vendido', valor: comissao.totais.vendido },
                { rotulo: 'Para o grupo', valor: comissao.totais.grupo, cor: 'val-earn', principal: true },
                { rotulo: 'Quinhões', valor: comissao.totais.quinhoes },
            ]">
                {{ comissao.totais.compras }} {{ comissao.totais.compras === 1 ? 'venda paga' : 'vendas pagas' }}<template v-if="comissao.totais.sem_divisao > 0"> · {{ comissao.totais.sem_divisao }} sem divisão registrada (só o bruto conta)</template>
            </FinancasTotais>

            <div v-if="comissao.pessoas.length" class="frete-card">
                <div class="frete-titulo"><IconeAba nome="grupos" /> Por pessoa</div>
                <div v-for="p in comissao.pessoas" :key="p.chave" class="frete-linha comissao-linha">
                    <span>{{ p.nome }} <em class="comissao-sub">vendeu {{ brl(p.vendido) }}</em></span>
                    <strong class="val-earn">{{ brl(p.parte_grupo) }}</strong>
                </div>
            </div>

            <div v-if="comissao.produtos.length" class="frete-card">
                <div class="frete-titulo"><IconeAba nome="plantas" /> Por produto</div>
                <div v-for="p in comissao.produtos" :key="p.post_id" class="frete-linha comissao-linha">
                    <PessoaAvatar v-if="p.responsavel" :pessoa="p.responsavel" :size="24" class="comissao-dono" />
                    <span>{{ p.titulo }} <em class="comissao-sub">{{ p.unidades }} un. · {{ brl(p.vendido) }}</em></span>
                    <strong class="val-earn">{{ p.parte_grupo == null ? '—' : brl(p.parte_grupo) }}</strong>
                </div>
            </div>
            <div class="frete-nota">
                A comissão é a porcentagem do grupo em cada venda, congelada no momento do pagamento.
                O que fica para cada pessoa aparece em Repasses do grupo.
            </div>
        </template>
    </template>
</template>

<script setup lang="ts">
import FinancasTotais from './FinancasTotais.vue'
import IconeAba from '../IconeAba.vue'
import PessoaAvatar from '../PessoaAvatar.vue'
import { brl } from './formatos'
import type { Comissao } from './tipos'

defineProps<{
    comissao: Comissao | null
    loading: boolean
    periodo: string
}>()
</script>

<style scoped src="./cartoes.css"></style>
