# Termos de Uso e Política de Privacidade — onde estão e como publicar

> Revisado em 2026-10-10: os textos saíram deste arquivo e viraram a FONTE em
> `frontend/src/legal/termos-de-uso.txt` e
> `frontend/src/legal/politica-de-privacidade.txt` (versão de 10/10/2026, nome
> "Feirinha Top"). Reescritos a partir do EXPLICADOR e do código: Pix manual com
> recusa de comprovante e bloqueio (D55/D56), quarentena automática, nota fiscal
> que avisa e não trava (D51), repasse com dia escolhido pelo grupo e suspensão
> aos 15 dias (D53), assinatura sem comissão (D40), PostHog (medição mínima),
> Turnstile, pessoas do grupo sem conta, retenção de 90/365 dias e 5 anos para
> registros de pedido, aceite em um clique (D54), sem "revogar aceite".
>
> Revisões anteriores (2026-10-03, 2026-09-11) estão no histórico do git.

## Como publicar

1. Entre com uma conta que tenha o grant `compliance / gerenciar` e abra
   `/admin/termos`.
2. Em cada aba, clique **"Carregar texto redigido (10/10/2026)"**. O texto
   entra no editor.
3. Preencha os campos entre colchetes (a tela lista os que faltam e não deixa
   publicar com eles no texto):
   - `[NOME COMPLETO DA RESPONSÁVEL]` — quem responde como controladora dos
     dados (pessoa física, enquanto não há CNPJ).
   - `[E-MAIL DE CONTATO]` — um canal real para falar sobre dados e
     reclamações.
   - `[CIDADE/UF]` — o foro para quem não é consumidor.
4. Se publicar noutro dia, ajuste a linha "Versão de ..." no topo.
5. **Publicar**. A partir daí todo mundo que entrar passa pelo portão de aceite
   (`/termos`, um clique para os dois documentos), e as páginas públicas
   `/privacidade` e `/termos-de-uso` passam a mostrar a versão publicada.

Enquanto nada estiver publicado, as páginas públicas (linkadas no rodapé do
login) mostram o texto redigido com o aviso "Texto em revisão". O aceite e o
portão da API usam SÓ a versão publicada.

Para mudar o texto depois: edite o `.txt` (é o que o botão carrega), publique
de novo. Cada publicação revoga a anterior com 30 dias de tolerância.

## O que os textos afirmam que o código precisa continuar cumprindo

Se algum destes pontos mudar no sistema, o texto correspondente precisa ser
republicado:

| Afirmação no texto | Onde está no código |
|---|---|
| Comprovante recusado → 48 h para novo, senão cancela | `compraService` / cancelamento automático (D37) |
| Cobrança Pix vale 24 h; pedido fica no carrinho até o comprovante | D55 |
| Terceira recusa cancela; quarentena de compra; bloqueio pelo vendedor | D56, `UsuarioSuspensaoService` |
| Devolução não perecível: 7 dias; auto-aceite em 3 dias; reembolso inclui frete | `devolucaoAutoAceiteService`, CDC art. 49 |
| Contestação de reembolso: 7 dias | `reembolsoEncerramentoService` |
| Repasse: dia escolhido pelo grupo, 15 dias → suspensão | D53, `grupoRepasseService` |
| Logs de segurança 90 dias, auditoria admin 365 | `securityLogCleanupService` |
| PostHog sem autocapture/gravação, só id interno | `frontend/src/posthog.ts` |
| Efí desligada | variáveis de ambiente ausentes |
| Apagar conta: o que some e o que fica com "Conta removida" | `userService` (apagar conta) |
| Aceite guarda IP, navegador, hash | `termsService.signDocumentos` |
| Mudança de versão → reaceite com 30 dias de tolerância | `termsService.publish*` |

## Pendências jurídicas que os textos NÃO resolvem (para o advogado, 2027)

- Marco Civil art. 15: provedor de aplicação **pessoa jurídica** com fins
  econômicos deve guardar registros de acesso por 6 meses; hoje a poda é de 90
  dias e a operadora é pessoa física. Ao abrir CNPJ, subir
  `SECURITY_LOG_RETENTION_DAYS` para 180 e republicar a política (item 5.2).
- Verificação de idade inexistente (o texto só declara 18+).
- Descarte efetivo de comprovantes/notas após 5 anos ainda não está
  implementado (o texto diz "podem ser descartados").
- Titularidade da chave Pix não é conferida (o texto proíbe chave de
  terceiro, mas o sistema não verifica).
- Transferência internacional: os textos citam "garantias adequadas" dos
  provedores; conferir cláusulas-padrão quando a ANPD consolidar o tema.
- Redação de compra empresarial (grupo com CNPJ, mandato) e de perecíveis no
  art. 49 — pedir confirmação.

**Aviso honesto:** os textos foram escritos a partir do que o código faz, não
são parecer jurídico. Antes de abrir para o público geral, passar por um
advogado.
