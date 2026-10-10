# Guia dos alertas de segurança

O guia vive em `frontend/src/docs/GUIA_ALERTAS_SEGURANCA.md` e é embutido no app:
aparece no botão **📖 Guia dos alertas** da aba *Alertas de segurança* do painel,
tanto em *Alertas atuais* quanto em *Histórico de alertas*.

Mora dentro de `frontend/` porque só essa pasta é montada no container do
frontend (compose.yaml); o Vite importa o arquivo com `?raw` e o renderiza com
`frontend/src/utils/markdownBasico.ts`, sem dependência nova.

Para editar o guia, edite o arquivo em `frontend/src/docs/`. Se os limites dos
alertas mudarem em `API/src/services/security/securityAlertService.ts`, a
tabela de critérios do guia precisa acompanhar.
