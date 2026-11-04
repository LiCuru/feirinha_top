# Segurança — como avisar de uma falha

Achou uma vulnerabilidade na Feirinha Top? Obrigada por avisar. **Não abra uma
issue pública**: uma falha descrita em público antes de corrigida expõe as
pessoas que usam o sistema.

## Como avisar

Escreva para o e-mail de contato dos Termos de Uso da instância em que você
encontrou a falha (na página `/termos-de-uso` do próprio site). Para o código
em si, use o mesmo e-mail que aparece no perfil de quem mantém este
repositório. Diga:

- o que você fez, passo a passo, e o que viu;
- a rota, a tela ou o arquivo envolvido;
- o que um atacante conseguiria com isso.

Você recebe uma resposta em até 7 dias, com o que vai ser feito. Quando a
correção sair, ela entra no `DIARIO_DE_BORDO.md` e, se você quiser, com o seu
nome no agradecimento.

## O que pedimos

- Não acesse, altere nem baixe dados de outras pessoas além do mínimo para
  demonstrar a falha; use contas de teste suas.
- Não rode varredura automatizada nem teste de carga contra uma instância
  que não é sua: a instância pública roda num computador pessoal.
- Dê tempo para a correção antes de falar em público.

## O que já está no lugar

Senhas em Argon2id com segredo do servidor, sessão presa ao aparelho,
verificação em duas etapas, limitador de tentativas, bloqueio de IP por
risco, cofre privado para documentos e comprovantes com registro de cada
leitura, painel de segurança com detecção de ameaças, backup diário cifrado.
O raciocínio por trás de cada escolha está em
`docs/GUIA_RACIOCINIO_SEGURANCA.md`; os segredos do sistema, em
`docs/SEGURANCA_HASH_SALT_PEPPER.md`.
