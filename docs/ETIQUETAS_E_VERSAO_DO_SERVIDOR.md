# Etiquetas e a versão que está no servidor

Um guia para ter ao lado nos primeiros deploys, até a rotina virar
costume. Explica o que é uma etiqueta do git, quais nomes este projeto
usa, e o que digitar em cada momento.

Quem faz o trabalho é o `scripts/marcar-producao.sh`. Você não precisa
decorar os comandos do git: eles estão aqui para você entender o que o
script faz e para consertar um engano.

> Escrito em dezembro de 2026, antes do primeiro deploy. A rotina foi
> ensaiada numa cópia do repositório, não num servidor de verdade.

---

## 1. O que é uma etiqueta

Pense no histórico do git como um caderno. Cada **commit** é uma
página já escrita, com um número difícil de lembrar (`840b52e`).

Uma **etiqueta** (em inglês, *tag*) é um marcador adesivo colado na
borda de uma página, com um nome legível.

- **Não faz parte do commit.** Você não a escreve no `git commit`. É
  outro comando, dado depois, que aponta para um commit que já existe.
- **Não muda o código.** Colar ou descolar o marcador não altera a
  página.
- **Não anda.** Fica colada onde foi posta. Por isso serve para dizer
  "foi exatamente esta versão".
- **Não vai junto no `git push` comum.** Precisa ser enviada à parte.

Uma **branch** (como a `main`) também aponta para um commit, mas anda
sozinha: a cada commit novo ela avança. Essa é a diferença.

---

## 2. Os quatro nomes deste projeto

- **`main`** — branch. É o desenvolvimento. Anda todo dia. É onde você
  trabalha e onde os consertos são feitos.
- **`producao`** — branch. Quer dizer "o que está no servidor agora".
  Só anda quando você marca um deploy. **Ninguém trabalha nela.**
- **`producao-AAAA-MM-DD`** — etiqueta, por exemplo
  `producao-2027-02-14`. É o histórico: cada deploy ganha a sua e ela
  nunca mais sai do lugar. No segundo deploy do mesmo dia o nome ganha
  `-2`.
- **`IMAGE_TAG`** — não é do git. É o nome da versão das imagens do
  Docker, escrito no arquivo `.env` do servidor. O guia de deploy usa
  para isso o número curto do commit (`840b52e`). Assim, olhando o
  servidor, você sabe de qual commit ele saiu.

O código é um só. A `producao` não é uma cópia diferente do sistema: é
a `main`, parada num ponto que foi conferido.

---

## 3. A rotina do primeiro deploy

Os passos de montar o servidor estão no
[`DEPLOY_VPS.md`](./DEPLOY_VPS.md). Aqui está só a parte das versões.

1. **Tudo commitado.** No seu computador, na raiz do repositório:

   ```sh
   git status
   ```

   Tem de dizer que não há nada a commitar. O que vai para o servidor
   precisa ser um commit; senão, depois, não há como saber o que roda
   lá.

2. **Olhe o que vai ser marcado.** Não muda nada:

   ```sh
   scripts/marcar-producao.sh ver
   ```

   Ele mostra o commit, o nome da versão das imagens (o `TAG` da
   seção 4 do guia de deploy) e a migração de banco mais recente.

3. **Construa as imagens e suba o servidor** (seções 4 a 6 do guia de
   deploy). O `IMAGE_TAG` do `.env` do servidor é o número que o passo
   2 mostrou.

4. **Faça a conferência** (seção 14 do guia de deploy).

5. **Só agora, marque:**

   ```sh
   scripts/marcar-producao.sh marcar
   ```

   Ele mostra de novo o que vai marcar e pergunta. Responda `s`.
   Depois pergunta se envia para o GitHub. Responda `s` se quiser que
   a marca fique guardada fora do seu computador (recomendado).

Pronto. A branch `producao` e a etiqueta `producao-AAAA-MM-DD` existem
e apontam para o commit que está no ar.

**Se você construiu as imagens de um commit e depois continuou
trabalhando**, diga ao script qual foi o commit:

```sh
scripts/marcar-producao.sh marcar 840b52e
```

---

## 4. A rotina de cada atualização

É sempre a mesma: **ver antes, marcar depois.**

1. **Ver o que vai entrar:**

   ```sh
   scripts/marcar-producao.sh ver
   ```

   Ele mostra três coisas:
   - a versão que está no servidor hoje;
   - os commits novos desde ela;
   - **as migrações de banco que ainda não foram aplicadas lá.**

2. **Backup manual no servidor**, antes de qualquer coisa.

3. **Aplicar as migrações da lista**, na ordem (seção 10 do guia de
   deploy).

4. **Construir as imagens novas, trocar o `IMAGE_TAG` e subir.**

5. **Conferência.**

6. **Marcar:**

   ```sh
   scripts/marcar-producao.sh marcar
   ```

**Não pule o passo 6.** É ele que faz a lista de migrações do passo 1
estar certa na próxima vez. O banco não guarda quais migrações já
rodaram; quem sabe é o git, pela marca.

---

## 5. Voltar para uma versão anterior

1. Veja as versões que já foram ao ar e o `IMAGE_TAG` de cada uma:

   ```sh
   git tag -n3 --list 'producao-*'
   ```

2. No servidor, ponha o `IMAGE_TAG` da versão anterior no `.env` e
   suba de novo.

3. Marque a volta, dizendo o commit:

   ```sh
   scripts/marcar-producao.sh marcar 840b52e
   ```

   O script avisa que isso é voltar atrás. É o esperado.

**Atenção:** voltar o código não desfaz o banco. Se a versão nova
aplicou uma migração, a volta completa é restaurar o backup feito
antes da atualização.

---

## 6. Comandos para olhar, sem mudar nada

```sh
scripts/marcar-producao.sh ver        # o resumo: no ar, o que mudou, migrações
git tag --list 'producao-*'           # todas as versões que já foram ao ar
git tag -n3 --list 'producao-*'       # as mesmas, com a anotação de cada uma
git show producao-2027-02-14          # para qual commit a etiqueta aponta
git log --oneline producao..main      # o que a main tem e o servidor não
git branch                            # em qual branch você está (o asterisco)
```

No servidor, para saber o que está rodando:

```sh
grep IMAGE_TAG /srv/feirinha/.env
```

---

## 7. Enganos comuns, e como consertar

**Esqueci de marcar depois de um deploy.**
Veja no servidor qual `IMAGE_TAG` está rodando (comando acima) e
marque aquele commit:

```sh
scripts/marcar-producao.sh marcar 840b52e
```

**Marquei o commit errado e ainda não enviei.**
Marque o certo; a branch `producao` vai para ele. Depois apague a
etiqueta errada, que só existe no seu computador:

```sh
scripts/marcar-producao.sh marcar <commit certo>
git tag -d producao-2027-02-14        # a etiqueta errada
```

**Marquei o commit errado e já enviei.**
Faça o mesmo, envie a marca certa quando o script perguntar, e apague
a etiqueta errada também no GitHub:

```sh
git push github --delete producao-2027-02-14
```

**O script disse que há mudanças não commitadas.**
Ele está protegendo você. Se as imagens do servidor foram construídas
com essas mudanças, faça o commit e construa de novo. Se vieram de um
commit anterior, diga qual: `marcar <commit>`.

**O script disse que estou na branch `producao`.**
Volte para a `main` e rode de novo:

```sh
git switch main
```

**Enviei os commits, mas a etiqueta não apareceu no GitHub.**
O `git push` comum não envia etiquetas. Envie a marca à parte:

```sh
git push github producao producao-2027-02-14
```

---

## 8. Três coisas para não fazer

- **Não trabalhe na branch `producao`.** Nada de commit nela. Todo
  conserto é feito na `main`; a `producao` só anda pelo script.
- **Não mude de lugar uma etiqueta já enviada.** Se foi engano, apague
  e crie outra (seção 7). Etiqueta que muda de lugar deixa de ser
  prova do que foi ao ar.
- **Não apague as etiquetas antigas.** Elas são o histórico dos
  deploys e o caminho de volta.

---

## 9. O que ainda não existe

Uma etapa em que o GitHub roda todos os testes e, se passarem,
constrói e publica as imagens sozinho, a partir de uma etiqueta
`candidata-AAAA-MM-DD`. Foi discutida em dezembro de 2026 e não está
feita. Por enquanto as imagens são construídas à mão, pela seção 4 do
guia de deploy. Quando existir, ela entra neste guia entre "ver" e
"subir".
