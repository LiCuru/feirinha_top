<template>
  <!--
    D103 (2026-11-26) — o que a suspensão faz, mostrado à moderação ANTES de
    confirmar. Uma tabela para a conta de uma pessoa e outra para o grupo: as
    duas ações se parecem e alcançam coisas diferentes.

    Cada linha descreve uma regra do servidor (UsuarioSuspensaoService,
    GrupoSuspensaoService, CompraService.encerrarVendas*). Mudou a regra, muda
    a linha.
  -->
  <div class="suspensao-efeitos" :data-test="`suspensao-efeitos-${alvo}`">
    <div class="titulo">{{ alvo === 'grupo' ? 'O que acontece ao suspender o grupo' : 'O que acontece ao suspender a conta' }}</div>
    <table>
      <tbody>
        <tr v-for="l in linhas" :key="l.oQue" :class="{ 'nao-muda': l.naoMuda }">
          <th scope="row">{{ l.oQue }}</th>
          <td>{{ l.acontece }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ alvo: 'usuario' | 'grupo' }>()

interface Linha { oQue: string; acontece: string; naoMuda?: boolean }

const USUARIO: Linha[] = [
  { oQue: 'Entrar na conta', acontece: 'A pessoa cai na hora, em todos os aparelhos, e não entra mais.' },
  { oQue: 'O motivo que você escrever', acontece: 'A pessoa lê o motivo, com a data, quando tenta entrar. Escreva o fato (o que aconteceu e quando), sem acusar de crime e sem citar quem denunciou.' },
  { oQue: 'Perfil', acontece: 'Sai do ar: o endereço do perfil passa a dizer "não encontrado".' },
  { oQue: 'Anúncios', acontece: 'Saem da vitrine e o link direto para de abrir. Vale também para os que ela publicou por um grupo.' },
  { oQue: 'Pedido novo', acontece: 'Ninguém consegue comprar dela.' },
  { oQue: 'Vendas sem pagamento confirmado', acontece: 'São canceladas e as unidades voltam ao estoque. Quem comprou é avisado; se já tinha feito o Pix, o aviso pede que guarde o comprovante.' },
  { oQue: 'Vendas com pagamento confirmado', acontece: 'Não são canceladas. Quem comprou recebe o aviso de que a conta foi suspensa e que deve guardar o comprovante do Pix.' },
  { oQue: 'Compras dela ainda não pagas', acontece: 'São canceladas, para soltar o estoque de quem vende.' },
  { oQue: 'Vendas dos grupos de que ela participa', acontece: 'Os pedidos do grupo não mudam. Para tirar o grupo do ar, suspenda o grupo, na aba Grupos.', naoMuda: true },
  { oQue: 'Dados da conta', acontece: 'Nada é apagado. Um pedido de apagamento fica em espera enquanto durar a suspensão.', naoMuda: true },
  { oQue: 'Aviso à pessoa', acontece: 'O motivo escrito abaixo fica registrado e aparece para ela se a conta for reativada.' },
  { oQue: 'Como reverter', acontece: 'Em "Ver histórico", "Reverter suspensão". A conta e os anúncios voltam; os pedidos cancelados não voltam.' },
]

const GRUPO: Linha[] = [
  { oQue: 'Página do grupo', acontece: 'Sai do ar: o endereço do grupo passa a dizer "não encontrado".' },
  { oQue: 'Anúncios do grupo', acontece: 'Saem da vitrine e o link direto para de abrir.' },
  { oQue: 'Pedido novo e anúncio novo', acontece: 'Ninguém consegue comprar do grupo, e ninguém publica anúncio por ele.' },
  { oQue: 'Vendas sem pagamento confirmado', acontece: 'São canceladas e as unidades voltam ao estoque. Quem comprou é avisado; se já tinha feito o Pix, o aviso pede que guarde o comprovante.' },
  { oQue: 'Vendas com pagamento confirmado', acontece: 'Não são canceladas. Quem comprou recebe o aviso de que o grupo foi suspenso e que deve guardar o comprovante do Pix.' },
  { oQue: 'Contas das integrantes', acontece: 'Não mudam: cada uma continua entrando, comprando e vendendo em nome próprio. Para atingir uma pessoa, suspenda a conta dela, na aba Usuários.', naoMuda: true },
  { oQue: 'Caixa e prestação de contas', acontece: 'Continuam visíveis às integrantes. Nada é apagado.', naoMuda: true },
  { oQue: 'Aviso ao grupo', acontece: 'Quem criou o grupo e quem pediu a autorização de venda recebem o motivo escrito abaixo.' },
  { oQue: 'Como reverter', acontece: 'Em "Ver histórico", "Reverter suspensão" no cartão do grupo. A página e os anúncios voltam; os pedidos cancelados não voltam.' },
]

const linhas = computed(() => (props.alvo === 'grupo' ? GRUPO : USUARIO))
</script>

<style scoped lang="sass">
.suspensao-efeitos
  margin: 18px 0 12px

.titulo
  font-weight: 700
  font-size: 0.9rem
  margin-bottom: 6px

table
  width: 100%
  border-collapse: collapse
  font-size: 0.84rem
  line-height: 1.55

th, td
  text-align: left
  vertical-align: top
  padding: 6px 8px
  border: 1px solid rgba(128, 128, 128, 0.3)

th
  width: 36%
  font-weight: 600

tr.nao-muda td, tr.nao-muda th
  background: rgba(128, 128, 128, 0.1)

@media (max-width: 520px)
  table, tbody, tr, th, td
    display: block
  tr
    border-top: 1px solid #ffffff26
    padding: 10px 0
  th, td
    padding: 0
    border: 0
    width: auto
  th
    color: #ffce87
    margin-bottom: 3px
  tr.nao-muda
    th
      color: #83e7ae
    td, th
      background: transparent
</style>
