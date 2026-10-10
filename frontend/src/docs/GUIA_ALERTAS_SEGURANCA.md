# Guia dos alertas de segurança

Este guia explica de onde vem cada card da aba **Alertas de segurança**, qual o critério exato que o faz aparecer e sumir, e onde consultar o que já foi alertado.

## Como a aba funciona

Os alertas **não são linhas gravadas**: são calculados na hora, toda vez que a aba é aberta ou o botão "Atualizar alertas" é clicado, lendo quatro tabelas do banco. Um card some sozinho assim que a condição que o criou deixa de valer.

Para que o que foi alertado não se perca, cada cálculo também é registrado na tabela `security_alert_historico`. É ela que alimenta a sub-aba **Histórico de alertas** (veja a seção "Onde consultar o histórico").

## Tipos de alerta

| Tipo (etiqueta no card) | Tabela de origem | Critério para aparecer | Gravidade | Quando some |
|---|---|---|---|---|
| **Não revisado** | `suspicious_activity_log` | Risco 7 ou mais e sem revisor. Cards iguais (mesma razão e mesmo usuário; sem usuário, mesmo aparelho) viram um só, com "×N". Lê no máximo 50 linhas, das mais graves e recentes. | Crítico se risco 9 ou mais; senão aviso | Quando a atividade é marcada como revisada |
| **Ação falhou** | `auto_action_log` | Ação automática dos últimos 7 dias com status diferente de "executed" ou com mensagem de erro. Máximo 30. | Aviso | Quando a linha completa 7 dias |
| **Bloqueio expirando** | `ip_block` | Bloqueio ainda ativo (sem `unblocked_at`) que vence nas próximas 48 horas. Máximo 30, o que vence antes primeiro. | Informação; aviso se faltam 6 horas ou menos | Quando vence, é desbloqueado ou é estendido para além de 48 horas |
| **Ameaças repetidas** | `suspicious_activity_log` + `device_detail` + `sessao` | Nas últimas 24 horas, 3 ou mais atividades com risco 6 ou mais vindas do mesmo par IP da sessão + impressão digital do aparelho. Máximo 20. | Crítico se 5 ou mais eventos ou risco máximo 9; senão aviso | Quando a janela de 24 horas passa |
| **Cluster de alto risco** | `suspicious_activity_log` | Na última hora, 5 ou mais atividades com risco 8 ou mais, de qualquer origem. | Crítico se 10 ou mais; senão aviso | Quando a hora passa |
| **Comprador em quarentena** | `usuario` | Conta com `compra_bloqueada_em` preenchido (quarentena de compra, automática ou pela moderação). Máximo 20, mais recentes primeiro. | Aviso | Quando a quarentena é liberada em /moderacao |

A escala de risco é de 0 a 10. Os limites acima são os do código hoje; se mudarem, este guia precisa acompanhar.

## De quem é o alerta

Uma linha de `suspicious_activity_log` não guarda o usuário diretamente. Ele é resolvido pelo primeiro vínculo que existir, nesta ordem: sessão, tentativa de login, tentativa de 2FA, reset de senha, acesso proibido. Sessões simultâneas detectadas no login ficam ligadas à tentativa de login, porque a sessão ainda está nascendo naquele instante. Sem nenhum vínculo com usuário, o card e o agrupamento usam o aparelho.

## Ações disponíveis em cada card

- **Marcar como revisado** (Não revisado): grava quem revisou e quando na atividade e em todas as iguais ainda não revisadas, com a nota "Revisada em lote". O card some e o episódio no histórico é encerrado com motivo "revisado".
- **Estender bloqueio** (Bloqueio expirando): soma 6 horas, 24 horas, 3 dias ou 7 dias ao vencimento.
- **Ver detalhes**: abre o modal com os metadados. Para sessões simultâneas, mostra o retrato que o detector tirou na hora: cada sessão aberta, IP, localidade, aparelho e qual era a atual.

## Onde consultar o histórico

### Sub-aba Histórico de alertas

Cada linha é um **episódio**: um alerta que apareceu em algum cálculo.

- **Início**: a primeira vez em que o alerta foi calculado.
- **Fim**: quando deixou de aparecer. Vazio significa que ainda está ativo.
- **Motivo do fim**: "revisado" quando alguém marcou a atividade como revisada; "condição passou" quando o alerta simplesmente deixou de ser calculado (bloqueio venceu ou foi estendido, quarentena liberada, janela de tempo passou, linha de ação completou 7 dias).
- **Visto**: quantos cálculos encontraram o alerta. Texto, gravidade e metadados são os do último cálculo em que ele apareceu.
- **Revisão**: para "Não revisado", quem revisou, quando e a nota gravada na atividade representante do card.

O filtro de período traz os episódios que estiveram ativos em qualquer momento do intervalo. O servidor recalcula os alertas a cada 15 minutos (variável `SECURITY_ALERT_HISTORY_INTERVAL_MIN`), além de cada abertura da aba. Por isso o início e o fim de um episódio têm precisão de até 15 minutos.

A tabela de histórico não tem chave estrangeira para as tabelas de origem, de propósito: a limpeza de retenção dos logs de segurança não apaga o histórico. Se a mesma condição voltar depois de encerrada, é um episódio novo, outra linha.

### Outras abas com histórico linha a linha

- **Logs de atividades suspeitas**: cada linha de `suspicious_activity_log`, com usuário, revisor, data e nota. O filtro "Revisado?" separa o que já foi tratado. O modal de revisão mostra o retrato das sessões simultâneas.
- **Log de ação automática**: cada ação executada, falha ou pulada, com usuário e resultado.
- **Bloqueio de IPs**: bloqueios ativos e o histórico de bloqueios passados, com quem desbloqueou.

## Limites que convém saber

- Um alerta que nasce e morre entre dois cálculos (menos de 15 minutos, sem ninguém abrir a aba) não entra no histórico.
- Os máximos por tipo (50, 30, 20) valem para o cálculo. Se houver mais do que isso ao mesmo tempo, os excedentes não viram card nem episódio até os primeiros saírem.
- "Cluster de alto risco" é um único alerta global: enquanto a última hora continuar cheia, o episódio segue aberto.
