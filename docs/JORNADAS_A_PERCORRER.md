# Jornadas a percorrer — o QA andando pelo sistema

> Criado em 2026-10-10. Esta é a lista de referência do QA por jornadas: cada
> item é um caminho que uma pessoa de verdade faz no app, do começo ao fim,
> no aparelho de verdade. O método (D-QA, 2026-10-05): escolher uma jornada,
> andar por ela como a persona, e corrigir tudo que confunde ou quebra, na
> ordem em que aparece. O que está construído é "rascunho a lápis"; percorrer
> é "passar a limpo".
>
> A versão adversária das mesmas jornadas (a mesma pessoa querendo levar
> vantagem) está em `GUIA_RACIOCINIO_SEGURANCA.md`, seção 10. O estudo de
> cada fluxo está em `estudos/dominar_o_sistema/`.
>
> Revisado em 2026-11-19: entrou a lista "O que falta percorrer"; C7 e F4
> voltaram (a mensalidade voltou, manual, na D93); os caminhos de B2, C1,
> C2, C4, C5, D7, D8, D10, D11 e F1 foram acertados com o que mudou desde
> outubro (D59, D90, D91, D92, D95); D1, D5, D6, E2 e E3 foram marcadas
> como parciais pelo que o diário registra. No mesmo dia, mais tarde: B3
> ganhou o registro do produto devolvido (quem vende registra, com foto, que
> o produto voltou).
>
> Revisado em 2026-11-25: entrou a F8 (convidar para o teste fechado, D100);
> C1, D5 e F1 ganharam o caminho com o teste fechado ligado; B3 já trazia o
> roteiro da devolução por item (D99) e B1 a exigência do nome (D96), os
> dois de 24/11 e ainda não percorridos no celular.
> No mesmo dia, mais tarde: entraram as **fases** (jornadas gerais, de 0 a
> 8), que costuram os trechos na ordem da vida real e passam a ser a ordem
> de trabalho. E a F9 (conta denunciada como criada por um criminoso); a
> suspensão ganhou o que faltava para ela ser percorrida (D101). A F1
> ganhou o registro de conversa e visita com quem pede para vender (D102).
>
> Revisado em 2026-12-27: suspensão e quarentena saíram do sistema (D178);
> F3, F6, F7, F9 e F10 reescritas.
>
> Revisado em 2026-11-26: entrou a F10 (suspender um grupo, D103). F8
> ganhou a lista de convites retirados; F9 ganhou a tabela "o que
> acontece" antes de suspender e o aviso no cartão "Bloqueio de conta" da
> tela de Segurança. Nada disso foi visto no celular.
> A1 (aprovada) ganhou um trecho novo: o anúncio tocado antes de entrar vai
> para o carrinho depois do login. O estado dela continua `[x]`, com o
> trecho novo anotado como não visto.
> No fim do dia: entrou a seção "Trechos novos ainda não vistos no
> celular", que junta num lugar só tudo o que mudou em 25 e 26/11; A2, A5,
> B1, D5, F3, F5, F6 e F7 receberam o trecho que cabe a cada uma, e o
> resumo marca com "+ trecho novo" as jornadas aprovadas que mudaram.

## Como usar

- **Estado**: `[ ]` não percorrida · `[~]` parcial (diga até onde) · `[x]`
  percorrida, com a data. Atualize aqui no dia; o `DIARIO_DE_BORDO.md` conta
  o que mudou por causa dela.
- **Aparelho**: celular real e navegador do app (o do Instagram/WhatsApp
  também), não só o desktop. Os achados de 05/10 só apareceram no celular.
- **Duas contas**: quase toda jornada tem dois lados (quem vende e quem
  compra; gestora e produtora; pessoa e moderação). Use dois logins e
  alterne; anote o que cada lado vê do outro.
- **Dados de teste**: use o banco de desenvolvimento com o seed. Para pular
  esperas (carência de 30 dias, vencimento de repasse, prazo de contestação),
  recue a data no banco e dispare a varredura correspondente, como os testes
  automatizados fazem.

## O que falta percorrer (em 2026-12-27)

Das 43 jornadas vivas, 22 estão percorridas e aprovadas (A1, A2, A3, B1,
B2, C1, C3, C4, C5, C6, D1, D2, D4, D5, D6, D7, D11, F1, F2, F3, F7, F8), 4
estão pela metade e 17 não foram começadas. O teste fechado, só de convidados, começa em 11/04/2027
(D100). A ordem de trabalho agora é a das **fases** (seção seguinte); a
lista abaixo agrupa as mesmas jornadas por assunto:

1. **Pessoa comprando e vendendo (primeira onda).**
   - Aprovadas em 2026-11-24: A1, A2, B1, B2, C3, C4, C5, C6.
   - Percorridas em dezembro: C1 (13/12) e F8, convidar para o teste
     fechado (20/12); A3 e F7 (26/12).
   - Não começadas: C2, C7 (mensalidade), F4 (conferir a
     mensalidade), F5.
   - Aprovadas, mas com trecho novo sem conferir no celular: A1 e A2 (o
     anúncio tocado antes de entrar vai para o carrinho, 26/11; o botão
     "Ver mais" no fim do Mercado, 07/12), B1 (o
     nome passou a ser exigido na compra, 24/11; chegar com o produto já
     no carrinho, 26/11; o botão "Ver mais" na vitrine e no Mercado,
     07/12) e F1 (o "Pedir documento", de 18/11, e o registro
     de conversa e visita, de 25/11).
2. **Repasse do grupo.**
   - Aprovadas em 2026-11-24: D7, D11.
   - Pela metade: D8 (o teste manual é anterior à regra nova, D90).
   - Não começadas: D9, D10.
3. **O resto do grupo.**
   - Percorridas em 2026-12-20: D4 (enviar a identidade), D5 (o grupo
     vira vendedor) e D6 (anunciar pelo grupo, até o primeiro produto à
     venda). Em 2026-12-26: D1. Em 2026-12-27: D2.
   - Pela metade: E3 (andada em outubro, com achados
     corrigidos; falta fechar do começo ao fim).
   - Não começadas: D3 (fica para antes de convidar o segundo grupo), D12, E4.
4. **Conta e pós-venda.** Não começadas: A4, A5 (com o que o apagamento
   passou a fazer em 26/11), A6, B3 (inclui a devolução por item, de
   24/11).
5. **Produção e finanças pessoais.** Pela metade: E2. Não começadas: E1,
   E5.
6. **Operadora.** F2 percorrida em 2026-12-26. Pela metade: F6 (falta a unificação de espécies; o painel ganhou o aviso no cartão
   "Bloqueio de conta", 27/12). Não começadas: F9 (conta denunciada como
   fraude), F10 (revogar a venda de um grupo, D178) e F5 (há uma versão
   nova dos textos, de 25/11, para publicar).

**Na moderação, ao longo da fase (trechos novos):** registrar a conversa
e a visita antes de aprovar a pessoa e o grupo (F1, D102); depois de
aprovar o grupo, abrir "Ver histórico" na aba Grupos vendedores e só olhar
o cartão e o botão "Revogar autorização" (D5; a revogação em si é a F10).
**Fecha quando:** uma pessoa de fora consegue abrir o link compartilhado e
ver os produtos à venda, e nenhum passo precisou de ajuda fora da tela.

### Fase 2 — Quem compra: comprar e depois se arrepender ou cancelar
**Quem:** compradora, com quem vende do outro lado (pessoa e grupo da
Fase 1).
**Roteiro:**
1. **Comprar de novo.** Com conta sem nome cadastrado, conferir que o modal
   pede o nome completo antes de pagar (B1).
2. **Cancelar antes de pagar.** Fazer um pedido e cancelar sem enviar
   comprovante (B2).
3. **Desistir antes da entrega.** Pedido pago, "Desistir da compra": é do
   pedido inteiro; quem vende devolve o dinheiro com comprovante (B3, com
   C3 do outro lado).
4. **Devolver depois da entrega, por item.** Pedido com vários itens,
   entregue (C4, C5): "Quero devolver" → marcar itens e quantidades → quem
   vende aceita com o comprovante. Os três casos da B3: 1 unidade de um
   item com 3; um item inteiro de um pedido com dois; tudo.
5. **Fechar o reembolso.** Confirmar o recebimento, ou "Não recebi"; quem
   vende registra o produto de volta, com foto (B3).
6. **Repetir numa venda de grupo**, para ver o repasse da produtora do item
   devolvido diminuir (B3, e prepara a Fase 7).
**Fecha quando:** os dois lados entendem, só pela tela, quanto volta, para
quem, e o que aconteceu com o frete.

### Fase 3 — Registrar uma produção
**Quem:** produtora, na lente pessoal e na do grupo.
**Roteiro:** cadastrar uma planta cultivada e um produto artesanal →
registrar plantio, colheita e fabricação, com data, quantidade e fotos
(E1) → ligar a produção a um anúncio da Fase 1 e ver a proveniência no
anúncio (E1 com C2) → olhar o risco ZARC da planta (E5) → compartilhar uma
planta com o grupo e devolver (E4).
**Fecha quando:** a produção registrada aparece no anúncio certo e nada da
lente pessoal vaza para a do grupo.

### Fase 4 — Administrar as finanças
**Quem:** produtora (as próprias) e quem cuida do financeiro do grupo.
**Roteiro:** abrir "Minhas finanças" depois das vendas das fases 1 e 2 →
ver um card por produto com vendas, gastos e saldo → resumo por período e
por espécie → horas e valor-hora → frete dos Correios como card próprio
(E2) → trocar para a lente do grupo, "Nossas finanças": ledger coletivo,
"De quem é" em cada anúncio, prestação de contas só com dinheiro; repetir
com quem só visualiza (E3).
**Fecha quando:** os números batem com os pedidos das fases 1 e 2,
incluindo a devolução parcial, e as duas lentes nunca se misturam.
As fases 5 e 6 são dois trechos desta, percorridos com mais cuidado.

### Fase 5 — Adicionar uma despesa
**Quem:** produtora; depois, quem gerencia o financeiro do grupo.
**Roteiro:** em "Minhas finanças", "+ gasto" no card de um produto → gasto
preso a uma atividade ou planta → lançamento manual (espécie, produto,
atividade avulsa) → editar e apagar → ver o saldo do card e o resumo do
período mudarem (E2). Repetir em "Nossas finanças" (E3).
**Conferir:** todo campo digitado tem botão "Salvar"; o gasto aparece no
card certo e no período certo; quem só visualiza não edita.
**Estado do trecho:** os gastos pessoais foram percorridos em 2026-10-29;
falta refazer junto com a fase e no grupo.

### Fase 6 — Adicionar um ganho
**Quem:** produtora; depois, quem gerencia o financeiro do grupo.
**Roteiro:** "+ ganho" no card de um produto (uma venda feita fora da
plataforma, por exemplo) → editar e apagar → ver ganho, gasto e saldo do
card e do resumo mudarem (E2). Conferir que as vendas feitas pela
plataforma entram sozinhas, sem lançar à mão, e que o quinhão recebido do
grupo não aparece como ganho pessoal (D7). Repetir em "Nossas finanças"
(E3).
**Conferir:** ganho manual e venda da plataforma não se somam em dobro; a
devolução parcial da Fase 2 diminui o ganho do produto.

### Fase 7 — Fazer os repasses
**Quem:** quem tem `financeiro / gerenciar` no grupo.
**Roteiro:** depois das vendas de grupo das fases 1 e 2, conferir em
Nossas Vendas quanto cabe a cada pessoa (D7) → `/repasses` → pendências
por pessoa → fechar o lote → QR Pix da pessoa → pagar e anexar o
comprovante: o lote já conta como pago (D8) → forçar um vencimento no
banco e viver a escada de avisos, a suspensão aos 15 dias e o desbloqueio
ao pagar (D9).
**Conferir:** o item devolvido na Fase 2 não entra no repasse; o repasse só
libera depois dos 7 dias do arrependimento.

### Fase 8 — Receber os repasses
**Quem:** produtora com conta, do outro lado da Fase 7.
**Roteiro:** aviso do repasse → Meus repasses → lote → ver o comprovante →
conferir no extrato → "Não recebi / comprovante inválido" num dos lotes
(volta a dever) → deixar outro lote encerrar no prazo de 15 dias (D10).
**Fecha quando:** a produtora sabe, só pela tela, quanto recebeu, de quais
vendas, e até quando pode reclamar.

### Jornadas fora das fases
Continuam valendo, sem fase por enquanto: A5 e A6 (apagar a conta e
voltar), C6 e D11 (já aprovadas), D12 (migrar de pessoa para grupo), F3
(outras moderações), F4 (conferir a mensalidade, junto com o resto da C7),
F5 (publicar termos e viver o reaceite), F6 (segurança e espécies), F7
(avisos), F9 (conta denunciada como fraude) e F10 (revogar um grupo).
Das necessárias para o teste de 11/04/2027, ficam de fora das fases: F4,
F5, F7, F9 e F10 (com gente de fora vendendo, a reclamação pode chegar, e
pode ser contra um grupo).

## Trechos novos ainda não vistos no celular (2026-11-25 a 28)

Tudo o que entrou nestes dois dias passa nos testes automáticos e não foi
visto no aparelho. Esta lista existe para ninguém precisar lembrar: cada
linha diz em que jornada o trecho mora. Riscar aqui quando conferir.

| Feito | O que mudou | Jornada | Onde olhar |
|---|---|---|---|
| `[ ]` | Moderação sem a fila de sementes (D177, 2026-12-27). (1) A grade tem sete botões, sem "Sementes crioulas"; (2) anunciar um produto comum continua funcionando; (3) um aviso antigo de sementes abre a Moderação. | D5 | Moderação, Mercado |
| `[ ]` | "Quero vender" em partes e documento em PDF (D176, 2026-12-27). (1) Conta sem convite: Vender mostra o mesmo "Gratidão pelo interesse!" no perfil pessoal e no do grupo; (2) conta convidada: "Quero vender" abre em "Seus dados", e tocar nas outras partes abre e fecha sem perder o que foi digitado; (3) enviar com algo faltando abre a parte marcada "Revisar"; (4) anexar um PDF mostra o nome do arquivo; (5) na Moderação, "Abrir documento (PDF)" abre o arquivo; (6) o mesmo com PDF na identidade e no documento pedido. | F1, C1, D5 | Mercado, Moderação |
| `[ ]` | Avisos da moderação a quem quer vender (2026-12-27). Com o site FECHADO no celular de quem pediu e os avisos ligados: (1) pedir documento à pessoa: o toque abre a janela do documento no perfil pessoal; (2) pedir documento ao grupo: abre "Vender pelo grupo" no perfil do grupo; (3) aprovar a pessoa: abre Minhas vendas, com "Venda autorizada"; (4) aprovar o grupo: abre Nossas vendas no perfil do grupo; (5) num grupo com duas gestoras, as duas recebem (2) e (4). | F1, C1, D5 | Notificações, Mercado |
| `[ ]` | Vender fechado para quem não foi convidada, mesmo com grupo (2026-12-27). Com uma conta sem convite que criou um grupo ainda sem autorização, no perfil pessoal: (1) tocar em Vender abre "Gratidão pelo interesse!" e a tela continua em Comprar; (2) fechar e reabrir o app não volta para Vendas; (3) na lente do grupo, Vender abre o aviso do grupo; (4) com o grupo já autorizado, no perfil pessoal Vender continua fechado e no perfil do grupo abre (D175); (5) uma pessoa que só entrega faz a entrega pelo perfil do grupo; (6) em Repasses, no perfil pessoal, "Ver esta venda" abre o perfil do grupo. | F8, C1, D5 | Mercado |
| `[ ]` | "Cadastrar senha" leva até a senha (2026-12-27). Com uma conta que entrou pelo Google e não tem senha, tentar criar um grupo: na janela "Cadastre uma senha primeiro", tocar em "Cadastrar senha". A tela para com o título "Senha" no alto e o campo logo abaixo, mesmo depois de tudo carregar; ao tocar na tela, ela não puxa de volta. | A3, D1 | Configurações do perfil |
| `[ ]` | Criar o primeiro grupo e pedir a venda (2026-12-27). (1) Com uma conta nova, criar o grupo: a janela "Ligamos a verificação em duas etapas" fica aberta até tocar em "Entendi", e só então o site entra no grupo. (2) Em "Vender pelo grupo", digitar uma chave Pix de CPF com menos de 11 dígitos e confirmar: aparece "O pedido ainda não foi enviado à moderação". (3) Corrigir e confirmar: quem modera recebe "Novo pedido de venda por grupo", e o toque abre o cartão do grupo na Moderação. | D1, D5 | Meus grupos, Vender pelo grupo, Moderação |
| `[ ]` | O grupo cuida dos próprios repasses (D174, 2026-12-27). (1) Com repasse atrasado, a faixa em Repasses avisa e o grupo segue vendendo e anunciando. (2) `/moderacao` sem a aba Repasses. (3) Venda de grupo com dois produtores: o cartão mostra "Quem produziu" com a soma, sem nomes, para quem vende e para quem compra. (4) Quem tem o financeiro ainda vê o valor de cada pessoa em Repasses. (5) O "i" dos repasses e o convite do grupo não falam em parar de vender. | D9, F3 | Repasses, Moderação, Mercado |
| `[ ]` | Senha e código em "Pix e vendas" (D173, 2026-12-27). (1) Perfil → Pix e vendas: cadastrar a primeira chave Pix e trocar a chave pedem senha e código; cancelar a janela não grava. (2) Pedir para vender: pede uma vez só no formulário inteiro. (3) Grupo → Pix e vendas: desligar "Vender pelo grupo" explica, pede senha e código e tira os anúncios do ar. (4) Tentar anunciar pelo grupo: recusado, com o caminho. (5) Ligar logo em seguida: pede senha e código de novo; reativar um anúncio funciona. (6) Um pedido feito antes de desligar segue até a entrega. (7) Fechar uma compra informando o CPF pela primeira vez: não pede senha. | D9, E2 | Perfil e Configurações do grupo → Pix e vendas |
| `[ ]` | Comissão e repasse cadastrados juntos (D171 e D172, 2026-12-27). (1) Configurações do grupo → Comissão e repasse: os dois ficam no mesmo cartão, com um botão Salvar só, e nada grava antes dele. (2) Preencher só a comissão e salvar: abre "Marque o dia do repasse" e nada é gravado. (3) Preencher só o repasse e salvar: abre "Defina a comissão". (4) Comissão de 15% com "Sem repasse": abre "Marque o dia do repasse"; com 0%, grava. (5) Preencher os dois: grava, com 2FA se já havia valor. (6) No "Vender pelo grupo", os dois campos aparecem juntos e o erro fica no campo que falta. (7) Grupo que já estava com comissão e "Sem repasse" (Área Gourmet): Mercado → Vendas mostra "Vendas travadas" e o caminho; Entregas abre; cadastrado o dia, a aba volta. (8) Quem não cuida das finanças lê "Avise essa pessoa". | D9, E2 | Configurações do grupo → Comissão e repasse; Vender pelo grupo; Mercado → Vendas |
| `[ ]` | Convite para o grupo chega ao celular (2026-12-26). A pessoa convidada precisa ter ligado os avisos do aparelho. (1) Com o site FECHADO no celular dela, convidá-la: chega "Convite para o grupo …", dizendo que agora ela pode fazer parte do grupo e com qual acesso (das 21h às 7h chega sem som). (2) Tocar: abre Meus grupos com o convite no alto da tela, com Aceitar e Recusar, mesmo que ela estivesse na lente de outro grupo. (3) Pelo sino: o mesmo aviso e o mesmo destino. (4) Com Meus grupos já aberta quando o convite chega: ele aparece sem recarregar. | D2 | celular da convidada; sino; Meus grupos |
| `[ ]` | Membros do grupo: áreas e aviso de gestora única (2026-12-26). Num grupo com uma gestora só, em Configurações do grupo → Membros: (1) em "Área do grupo" não aparece "Compras do grupo", e a primeira letra de "Gestão do grupo (acesso total)" é maiúscula, também na etiqueta da pessoa e em Meus grupos. (2) Convidar alguém para a gestão: na hora, sem recarregar, o aviso vermelho "Só uma pessoa administra este grupo" vira o amarelo "Convite de gestão enviado, falta a pessoa aceitar". (3) Com a tela aberta, a pessoa aceita no celular dela: o aviso some sozinho e a etiqueta "Convite pendente" também. (4) Se ela recusar, o aviso vermelho volta. | D2, D3 | Configurações do grupo → Membros; Meus grupos |
| `[ ]` | Gerenciar membros do grupo pede senha e código (D170, 2026-12-26). Em Configurações do grupo → Membros, com o 2FA ligado: (1) convidar uma pessoa: abre "Confirme que é você" pedindo o código E a senha; confirmar envia o convite sem precisar tocar de novo. (2) Logo depois, adicionar uma pessoa sem conta: não pede de novo (vale 10 minutos). Tirar uma permissão ou cancelar um convite: pede código e senha TODA VEZ, mesmo logo depois de outra confirmação; por e-mail, pode ser preciso esperar 1 minuto e tocar em "Mandar outro código". (3) Passados os 10 minutos, trocar a chave Pix de uma pessoa: pede de novo; fechar a janela no X ou no voltar deixa a chave como estava. (4) Com uma gestora SEM 2FA: aparece "Ative a verificação em duas etapas" e nada muda. (5) Quem foi convidada aceita o convite sem código. | D2, D3 | Configurações do grupo → Membros; Meus grupos |
| `[ ]` | Desfazer a entrega marcada por engano (D169, 2026-12-26). Com um pedido pago de Delivery ou retirada: (1) em Entregas, "Registrar entrega": a janela mostra a quantidade de itens, o total e o aviso "Marcou o pedido errado? Dá para desfazer por 30 minutos". (2) Confirmar; em Vendas, o pedido aparece com "Entregue" marcado e LIBERADO para desmarcar. (3) Desmarcar: a janela explica que é só para engano; confirmar. O pedido volta para a etapa anterior e reaparece em Entregas pendentes. (4) No celular de quem comprou chega "A entrega foi marcada por engano". (5) Marcar a entrega de novo funciona. (6) Um pedido entregue há mais de 30 minutos, ou despachado (Postado), fica com "Entregue" travado. (7) Com um "não recebi" de quem comprou, desmarcar mostra a recusa com o motivo. (8) No Histórico de entregas, abrir a gaveta de uma entrega feita há menos de 30 minutos: aparece o botão "Desfazer entrega"; tocar abre a confirmação com o nome de quem comprou; confirmar tira a entrega do histórico e ela volta para Entregas pendentes. Entrega antiga ou despachada não mostra o botão. | C4, C5, B2 | Mercado → Vender → Entregas e Vendas |
| `[ ]` | "Para colher e separar": o produto abre com a etiqueta de quanto separar (2026-12-26). Com pelo menos um pedido PAGO ainda não separado: (1) em Vendas, na lista "Para colher e separar", tocar no nome de um produto: abre a página do anúncio e, na frente do card, aparece a etiqueta amarela "Para separar: …" com a mesma quantidade que a lista mostrava. (2) Produto com duas variantes pagas: a etiqueta traz as duas, separadas por um ponto. (3) Sob a lente do grupo, escolher outra produtora no seletor e tocar no produto: a etiqueta mostra a quantidade DELA. (4) Produto que só aparece em "Aguardando baixa": abre sem etiqueta. (5) Abrir o mesmo anúncio pelo feed: sem etiqueta. | C3, D6 | Mercado → Vender → Vendas |
| `[ ]` | Botão voltar fecha as janelas das Configurações (2026-12-26). No CELULAR, em Configurações do perfil, abrir cada janela e tocar no voltar do aparelho: a janela fecha e a tela continua nas Configurações. (1) "Apagar conta". (2) Trocar a chave Pix já cadastrada: abre "Confirme que é você" (código); voltar fecha e a chave NÃO muda. (3) Onde ainda abre "Confirme a sua senha": voltar fecha e nada muda. (4) Melhor Envio → "Desconectar a conta?". (5) Quero vender → depois de enviar, a janela "Pedido enviado": voltar fecha a janela e o formulário. (6) Nas Configurações do grupo: histórico do Pix e anúncios excluídos. (7) Código por e-mail na janela "Confirme que é você" abre o teclado numérico. | C1, D5 | Configurações do perfil e do grupo |
| `[ ]` | Modal de anunciar sem "Semente crioula" e "É uma doação", e uma pergunta só para perecível (2026-12-26). (1) Abrir "Anunciar": não aparecem as caixas "Semente crioula" nem "É uma doação"; o campo de preço está sempre liberado. (2) Na pergunta "Este produto é perecível?", marcar "Sim, é perecível": não aparecem os campos de peso e medidas. (3) Marcar "Não é perecível": aparecem o peso (obrigatório) e as medidas; publicar sem peso mostra o aviso pedindo o peso. (4) Publicar sem responder a pergunta mostra o aviso da pergunta. (5) Um anúncio não perecível publicado aparece com despacho para quem compra, se quem vende tem o Melhor Envio ligado. (6) A caixa "Produto de origem animal" continua lá. | C1 | Mercado → Vender → Anunciar |
| `[ ]` | Banco do Pix só da lista do código e aviso de mudança da ligação (D168, 2026-12-26). Com a conta do Efí de Homologação ligada de novo: (1) comprar de quem tem a conta ligada ao banco e ver o QR aparecer normalmente (o código do banco passa na conferência nova). (2) No arquivo de ambiente, trocar `PIX_BANCO_1_CHAVE` por outra chave da mesma conta e reiniciar a API: quem modera recebe no sino "A ligação de uma conta ao banco mudou". Desfazer a troca gera outro aviso. | A2, moderação | Carrinho → Pagar com PIX; sino da conta de moderação |
| `[ ]` | Janela "Pagamento PIX" sem "Anexar comprovante" e sem "WhatsApp" no Pix conferido pelo banco (2026-12-26). (1) Comprar de quem tem a conta ligada ao banco (hoje, o NIP Artes): na janela aparecem o QR, "Copiar código" e "Já paguei — conferir agora", e NÃO aparecem "Anexar comprovante" nem "WhatsApp". (2) Comprar de quem recebe por Pix com comprovante: os dois botões continuam lá. (3) Em Compras feitas → "Pagar com PIX" de um pedido do banco: a mesma janela, sem os dois botões. | A2 | Carrinho → Pagar com PIX; Compras feitas → Pagar com PIX |
| `[ ]` | Teclado numérico no código do 2FA (2026-12-25). No celular: (1) entrar com uma conta que recebe o código por e-mail: ao tocar no campo do código abre o teclado só de números. (2) Em Configurações, ligar o 2FA pelo aplicativo: o campo "Código do aplicativo" abre o teclado de números. (3) Entrar com uma conta que usa o aplicativo: o campo continua com o teclado inteiro, porque ali também vale o código de backup, que tem letras. | login; segurança da conta | tela de login; Configurações → 2FA |
| `[ ]` | Vitrines de quem vende com os cards largos na tela cheia (2026-12-24). Conferir NO COMPUTADOR, em tela cheia: (1) na vitrine de uma pessoa que vende (`/u/@`), o cabeçalho (foto, nome, contatos) e os filtros continuam na coluna estreita, e SÓ os cards vão de um lado ao outro, na mesma largura da aba Segurança, do mesmo tamanho e na mesma disposição do feed da feirinha. (2) O mesmo na vitrine de um grupo (`/g/@`) e na subaba Perfil do grupo. Nas vitrines de grupo, a linha das visitas nos últimos 30 dias e o botão Compartilhar ficam alinhados com o cabeçalho, não nas bordas da página. (3) Abrir as três também sem estar logada: os cards ficam centrados, sem barra de rolagem para os lados e sem card cortado na borda. (4) Com a janela entre o tamanho de tablet e 900px, e no tablet: as vitrines de grupo passaram a mostrar dois cards por linha, como o feed (antes era um). (5) No celular nada mudou: um por linha. | A1, D5 | `/u/@`; `/g/@`; lente do grupo → Perfil |
| `[ ]` | Feed de produtos largo na tela cheia (2026-12-24). Conferir NO COMPUTADOR, com a janela em tela cheia: (1) em Mercado → Produtos, a parte dos anúncios vai de um lado ao outro da área do app (a mesma largura da aba Segurança), com três ou mais anúncios por linha conforme a largura; a cidade, a busca e os filtros continuam na coluna estreita do meio. (2) O mesmo no feed de quem não entrou (tela de login → aba da feirinha). (3) Rolar bastante, tocar em "Ver mais", abrir um produto e voltar: a tela volta no mesmo lugar, sem pular. (4) Estreitar a janela: abaixo de 900px volta a ser dois por linha. (5) No celular nada mudou. | A1, C1 | Mercado → Produtos; tela de login |
| `[ ]` | Subabas da Moderação e da Segurança em botões também no computador (2026-12-24). Conferir NO COMPUTADOR, com a janela em tela cheia: (1) em Moderação, as nove filas aparecem como botões com contorno (o mesmo desenho dos botões de subaba do topo), a aberta com a cor de destaque e a barrinha em cima, as que têm coisa esperando em âmbar; trocar de fila funciona e o Voltar reabre a anterior. (2) Em Segurança, as doze abas aparecem do mesmo jeito, com o nome inteiro de cada uma ("Alertas de Segurança", "Logs de Atividades Suspeitas"…), e a faixa antiga de abas não aparece mais; as faixas internas ("Alertas atuais" / "Histórico de alertas") continuam. (3) Estreitar a janela: os botões quebram em mais linhas sem cortar texto. (4) No celular nada mudou. | Moderação, Segurança | `/moderacao`; `/seguranca` |
| `[ ]` | Aviso do documento pedido abre a janela do documento (D163, 2026-12-24). Com uma conta de moderação e outra comum, cada uma num aparelho: (1) a moderação pede um documento no pedido de venda da PESSOA: tocar no aviso do sino abre o "Quero vender" já parado no quadro amarelo "A moderação pediu um documento", com o botão de enviar a foto. (2) A moderação pede um documento no pedido de venda de um GRUPO: quem fez o pedido recebe o aviso; tocar nele abre o "Vender pelo grupo" com o quadro "Documento solicitado" no topo, e o app fica na lente do grupo (conferir estando antes na lente pessoal). (3) Repetir os dois com o app fechado, tocando no aviso que chega no celular. (4) Enviar a foto por ali: o pedido volta para a fila da moderação. | F1, D5 | sino; aviso do celular; `/moderacao` → Vendedores e Grupos |
| `[ ]` | Aviso "Pagamento confirmado" abre o card da compra (2026-12-25). Como quem comprou, com o pedido pago: tocar no aviso do sino, e depois no aviso do celular com o app fechado, abre Compras feitas com o card DAQUELE pedido aberto e a tela parada nele, sem janela por cima. Conferir que os avisos de separado, conferido e entregue continuam abrindo a janela da etapa. | A2 | sino; aviso do celular; Compras feitas |
| `[ ]` | "Pagamento recebido" para quem cuida da conta do grupo (2026-12-25). Num grupo com duas contas, uma que publicou o anúncio e outra que só tem o acesso de financeiro (ou criou o grupo): quando o pedido do grupo fica pago, as DUAS recebem "Pagamento recebido" no sino e no celular, com o texto "O grupo Tal recebeu um Pix de R$ … de um pedido.". Conferir também que tocar no aviso leva a algum lugar útil para quem só tem o acesso de financeiro. | B1, D1 | sino; aviso do celular |
| `[ ]` | Código de confirmação, cadastro de senha e 2FA automático (D166, 2026-12-25). (1) Com uma conta que entrou pelo Google e não tem senha: em Configurações → Senha aparece "Cadastrar senha"; ao cadastrar, abre a janela "Confirme que é você", chega um código no e-mail, e com ele a senha é cadastrada. (2) Com outra conta do Google sem senha: tentar "Quero vender" e criar um grupo abre "Cadastre uma senha primeiro", e o botão leva à seção Senha. (3) Com senha: enviar o "Quero vender" (ou criar um grupo) mostra "Ligamos a verificação em duas etapas da sua conta"; sair e entrar com e-mail e senha passa a pedir o código do e-mail. (4) Mudar um campo já preenchido nas configurações abre a janela do código; confirmado, a mudança salva sozinha, e as mudanças seguintes não pedem código por 10 minutos. (5) Trocar a senha e pedir a exclusão da conta pedem o código; a exclusão pede também a senha. (6) Ligar o 2FA de aplicativo pede a senha e o código do e-mail. (7) Trocar a chave Pix pede o código e a senha na mesma janela (D167). (8) D167: mudar a descrição, a foto, os horários ou as formas de entrega salva direto, sem janela. (9) D167: com uma conta que só compra e não tem 2FA, mudar o endereço ou o WhatsApp abre a janela do código por e-mail (não a de "Ative a verificação em duas etapas"). | A5, F1, D1 | `/perfil`; "Quero vender"; criar grupo; e-mail da conta |
| `[ ]` | 2FA para alterar o que já está preenchido (D165, ajustada pela D167, 2026-12-25). Com uma conta que VENDE (ou criou grupo) e está SEM verificação em duas etapas: (1) em Configurações do perfil, cadastrar o primeiro WhatsApp salva normalmente. (2) Apagar esse WhatsApp, ou mudar o nome, abre a janela "Ative a verificação em duas etapas" e nada muda. (3) O mesmo nas configurações de um grupo: mudar o nome, trocar a chave Pix, apagar um WhatsApp. (4) Ativar o 2FA em Configurações → Duas etapas e repetir: abre a janela do código e, confirmado, a mudança passa. (5) Com uma conta que tem só o acesso de financeiro no grupo: consegue trocar a chave Pix e não consegue mudar o nome. | A5, D5 | `/perfil`; configurações do grupo |
| `[ ]` | Aviso do banco no Pix (webhook, D164, 2026-12-25). No desenvolvimento, com o Banco de Mentira e `PIX_BANCO_1_WEBHOOK_SEGREDO` no arquivo de ambiente: (1) o log da partida diz "aviso do banco (webhook) cadastrado". (2) Fazer um pedido de quem foi ligado e deixar a tela do Pix aberta num aparelho; no outro, abrir o QR e tocar em **Pagar**: a tela do Pix fecha sozinha com "Pagamento confirmado pelo banco" em um ou dois segundos, sem tocar em "Já paguei". (3) Repetir com a tela do Pix fechada: o aviso "Pagamento confirmado" chega no sino e o pedido aparece pago em Compras. (4) Tirar a linha do segredo e reiniciar: tudo segue funcionando, só que em até um minuto. | A2, B1 | tela do Pix; sino; log da API |
| `[ ]` | "Quero vender" com menos texto (2026-12-23). (1) Abrir o formulário com uma conta que ainda não pediu: não há mais a frase de introdução no topo, nem as frases explicativas em "Forma de entrega", "Cadastro fiscal" e "Documentos", nem o bloco "Quanto custa vender". Depois de marcar o cadastro fiscal, não aparece "Respondido em (data)". No "Vender pelo grupo", a frase de entrega também saiu. (2) Preencher alguns campos, marcar uma opção do cadastro fiscal e tocar em "O que é isso?": a ajuda abre numa janela por cima; fechar (X ou botão voltar do celular) e conferir que tudo o que foi digitado continua lá. (3) Com uma conta que já enviou o pedido, tocar em "Vender": aparece a janela curta "Pedido para vender na Feirinha Top enviado. Aguardando aprovação da moderação." | A2 | Mercado → Vender |
| `[ ]` | "+ Registrar horas" sempre junto do gráfico de horas (2026-12-23). Com uma conta que é membro de um grupo e NÃO é dona de nenhum anúncio dele (ou num grupo em que todos os anúncios são "Do grupo"): na lente do grupo, em Minhas finanças, o gráfico "Horas da semana" aparece com o botão "+ Registrar horas" ao lado; tocar abre a janela, a lista "De qual card são estas horas?" traz os anúncios do grupo; registrar 1 hora num deles: o card desse anúncio passa a aparecer na tela com as horas e o botão "+ horas". | E1, E2 | lente do grupo → Minhas finanças |
| `[ ]` | Sem "+ adicionar produção" (2026-12-23). (1) Em Produção e em Finanças (pessoal e na lente do grupo) não existe mais o botão "+ adicionar produção" no rodapé. (2) Em Produção, o card de um anúncio continua com "+ produção" (ou "+ novo lote") e registra normalmente. (3) Uma conta sem anúncio nenhum vê, em Produção, o texto que explica que a produção aparece quando houver um produto anunciado. (4) As produções que já existiam continuam lá, com os lotes delas. | B1, E1 | Produção; Finanças |
| `[ ]` | Finanças depois de uma devolução parcial, e a tela de Finanças dividida em partes (2026-12-23). (1) Abrir Finanças (pessoal e na lente do grupo) e olhar se nada mudou de lugar, cor ou espaçamento: o resumo do topo, os cards, e na lente do grupo as visões Comissão e Frete (card de frete, "ver extrato", tocar num pedido abre a janela do pedido; o Voltar do celular fecha a janela). (2) Num pedido entregue com dois ou mais itens não perecíveis, quem comprou pede a devolução de UM item e quem vende reembolsa: em Finanças → Detalhes do anúncio, a linha da venda mostra as unidades que ficaram, o valor menor e "1 devolvida" em laranja; na lente do grupo, Comissão mostra o mesmo valor. | E1, E2 | Finanças; Finanças do grupo → Comissão e Frete |
| `[ ]` | Comprovante do reembolso: tela que se atualiza e aviso que abre o pedido (2026-12-22). Com quem vende num aparelho e quem comprou em outro: (1) reembolsar um pedido pago anexando o comprovante: em Minhas vendas o pedido aparece reembolsado com o comprovante, sem sair e voltar. (2) Em quem comprou chega UM aviso "Pedido reembolsado"; tocar nele (sino e aviso do celular, inclusive com o app fechado) abre Minhas compras com o pedido aberto, parado no comprovante, sem janela no meio. (3) Com Minhas compras já aberta no pedido, quem vende toca em "Enviar outro comprovante": o novo aparece sozinho na tela de quem comprou, sem recarregar e sem o card fechar. (4) Quem comprou toca em "Recebi o reembolso" (e, noutro pedido, contesta): a tela de quem vende mostra a confirmação ou a contestação sozinha. | reembolso (compradora e vendedora) | Minhas vendas → card do pedido; Minhas compras; sino |
| `[ ]` | "Criar grupo" sem o interruptor de vendedor (2026-12-16). O modal tem só o nome e o @. Criado o grupo, tocar em "Vender" pela lente dele abre "Vender pelo grupo". | D1, D5 | Meus grupos → Criar grupo |
| `[ ]` | "Sem repasse" para qualquer cadastro fiscal (D147, 2026-12-16). Com um grupo "Nenhum — só CPF", escolher "Sem repasse" no "Vender pelo grupo" e nas Configurações do grupo: grava, e o grupo anuncia. Num grupo com repasse em aberto, a opção é recusada, com a explicação. | D1, D5 | lente do grupo → Vender; Configurações do grupo → Dia do repasse |
| `[ ]` | Documento pedido com mais de uma foto (D146, 2026-12-16). A moderação pede um documento; em "Vender pelo grupo", enviar frente e verso: escolher duas de uma vez e também pelo "Adicionar outra foto", tirar uma, enviar. Na Moderação aparecem todas, na ordem. Repetir no "Quero vender" da pessoa. | D5, F1 | lente do grupo → Vender; `/moderacao` → Grupos |
| `[ ]` | Modal ao tocar no aviso de aprovação (D151, 2026-12-19). Com uma conta de moderação e outra comum, cada uma num aparelho: (1) aprovar a identidade: tocar no aviso do sino abre a janela "Sua identificação foi reconhecida pela moderação". (2) Aprovar o pedido de venda da pessoa: a janela diz que ela foi autorizada a vender. (3) Aprovar a venda de um grupo: a janela traz o nome do grupo e o app fica na lente dele. (4) Repetir os três com o app fechado, tocando no aviso que chega no celular (push), inclusive pelo app instalado. (5) Recarregar a página depois de fechar a janela: ela não volta. (6) Recusar um pedido: o aviso aparece no sino e tocar nele não abre janela. | F1, F2, D5 | sino; aviso do celular; `/moderacao` |
| `[ ]` | Voltar do celular nas sub-abas da Moderação e da Segurança (2026-12-19). (1) Na Moderação, tocar em Identidades, depois Grupos, depois Repasses; apertar Voltar três vezes: reabre Grupos, Identidades e Vendedores, e só o quarto Voltar sai da tela. (2) Abrir uma janela (ajuda, foto de documento) numa sub-aba e apertar Voltar: fecha só a janela, a sub-aba fica. (3) Na Segurança, o mesmo com Atividade, IPs e Trocas; conferir que a lista da aba reaberta aparece carregada. (4) Em Alertas, ir a "Histórico de alertas" e Voltar: reabre "Alertas atuais". (5) Repetir pelo app instalado e com o gesto de arrastar da borda. (6) Entrar na Moderação e apertar Voltar sem tocar em nada: sai direto. | F1 | `/moderacao`; `/seguranca` |
| `[ ]` | Convidar um grupo: o campo formata o @ (2026-12-19). Em Moderação → Convites, digitar "Feirinha Top" no campo do grupo: vira "feirinha-top" enquanto se digita. Colar o link inteiro da página de um grupo: o campo fica só com o @. Tocar em Convidar: o grupo entra na lista. | F1 | `/moderacao?aba=convites` |
| `[ ]` | Sem sessão não há lente (2026-12-19). Entrar na lente de um grupo; em outro aparelho, pela Segurança, encerrar essa sessão; recarregar a página no primeiro: a vitrine abre deslogada, com a aba do topo no desenho normal do Mercado, sem o nome do grupo em laranja. | A1 | vitrine deslogada |
| `[ ]` | Etiqueta numa janela (2026-12-20). Em "Anunciar produto", tocar no "+" das etiquetas: abre a janela com o campo e as etiquetas que já existem. (1) Tocar numa existente: entra no anúncio e a janela fecha. (2) Escrever um nome novo e tocar em "Adicionar". (3) Escrever algumas letras: a lista filtra a cada tecla, sem esperar a palavra terminar. (4) Com o teclado aberto, conferir se o campo e o botão "Adicionar" ficam à vista. (5) Voltar do celular com a janela aberta: fecha só a janela, o formulário do anúncio continua. (6) Repetir em editar anúncio, em Produção (produto) e em Finanças (etiquetas de um lançamento). | B1, C7 | Vender → + Anunciar produto |
| `[ ]` | Confirmações com o desenho da Moderação (2026-12-20). Abrir e cancelar: "Sair da conta"; remover um WhatsApp nas Configurações; apagar um anúncio; "Tirar convite" na Moderação; "Sair" de um grupo; "não recebi" num repasse. Em cada uma: cartão escuro com faixa colorida no topo, título, e dois botões largos no rodapé que cabem na tela. Conferir também uma janela com formulário dentro (endereço obrigatório, devolução): nada cortado nem espremido. O Voltar fecha a caixa sem executar a ação. | várias | sistema inteiro |
| `[ ]` | Reembolsar no card da entrega pendente (2026-12-20). Com um pedido pago na fila, abrir a gaveta: "Conversar com o cliente" aparece (se quem comprou tem WhatsApp) e "Reembolsar" fica por último, em vermelho, longe do "Registrar entrega". Tocar em Reembolsar abre a janela com o item, quem comprou e o valor; cancelar não muda nada. Na lente do grupo, com uma conta que só entrega, o Reembolsar não aparece. | vendedora | Entregas pendentes |
| `[ ]` | E-mail da postagem (2026-12-20). Com o envio de e-mail configurado, registrar a postagem de um pedido de despacho e abrir a caixa de entrada de quem comprou: chega "Seu pedido foi postado" com itens, frete, total, endereço, o código de rastreio e o botão "Acompanhar a entrega" abrindo o rastreio certo. Sem código na hora (etiqueta do Melhor Envio), nenhum e-mail chega; em até uma hora depois de a transportadora liberar o código, chega sozinho o e-mail já com ele (ou na hora, se a vendedora abrir a etiqueta de novo). O link "parar de receber" abre a página de descadastro. Conferir como o e-mail fica no celular. | compradora | e-mail |
| `[ ]` | Despacho só com etiqueta; rastreio do Melhor Envio (2026-12-20). Num pedido de despacho sem etiqueta, "Registrar postagem" não deixa seguir e manda gerar a etiqueta (não aparece mais o formulário de rastreio, valor e recibo à mão). Depois de gerar a etiqueta, anotar qual código aparece no card; registrar a postagem; conferir que o mesmo código está no pedido de quem comprou e que "Acompanhar a entrega" abre o Melhor Rastreio e encontra o objeto. | vendedora e compradora | Entregas pendentes, Compras feitas |
| `[ ]` | Filtros no perfil de quem vende (2026-12-20). Abrir a vitrine de uma pessoa (/u/@) e a de um grupo (/g/@) com anúncios: aparecem "R$ mín", "R$ máx" e o botão "Etiquetas". Digitar um preço máximo encolhe a lista; escolher uma etiqueta também; tocar numa etiqueta do card filtra por ela; "Limpar filtros" volta tudo. Com filtro que não acha nada, aparece "Nenhum anúncio com esses filtros" e os campos continuam lá. Conferir que os dois campos de preço cabem lado a lado no celular e que o teclado numérico abre. | visitante e compradora | vitrine do perfil |
| `[ ]` | Campo de adicionar pessoa volta vazio (2026-12-20). Em Configurações do grupo → Membros, buscar uma pessoa, escolher área e nível e enviar o convite: o campo de busca, a etiqueta com o nome, a área e o nível ficam vazios, e o aviso verde diz o nome de quem foi adicionada. Começar outra busca apaga o aviso. | gestora do grupo | Configurações do grupo |
| `[ ]` | Melhor Envio dentro do "Vender pelo grupo" (D145, 2026-12-16). (1) O formulário mostra só os campos que faltam. (2) Preencher alguns campos, marcar "Despacho por transportadora" e tocar em "Conectar conta do Melhor Envio": autorizar lá e conferir que o formulário reabre com tudo preenchido e "conta já está conectada". (3) Repetir recusando a autorização, e de novo voltando pelo botão do celular: o que foi preenchido continua quando o formulário é reaberto. Fazer também pelo app instalado. | D1, D5 | lente do grupo → Vender; Configurações do grupo → Vendedor |
| `[ ]` | Botões da Moderação num estilo só (2026-12-16). Em todas as subabas, os botões têm só contorno: azul nos comuns, vermelho nos negativos (rejeitar, revogar, suspender, remover, tirar, cortar). Conferir se dá para tocar neles com folga no celular e se a janela de motivo usa a mesma cor. | Moderação | `/moderacao` (todas as abas) |
| `[ ]` | Cartão do grupo na Moderação e WhatsApp do grupo (D144, 2026-12-16). (1) "Vender pelo grupo" com um grupo sem WhatsApp: confirmar vazio marca o campo em vermelho e o pedido não sai; com o número, sai, e o número aparece na página do grupo. (2) Moderação → Grupos → "Ver dados": a foto do documento de identidade aparece aberta, no meio, e amplia ao tocar; o WhatsApp do grupo aparece com "Conversar no WhatsApp"; "Rejeitar" à esquerda e "Aprovar" à direita na mesma linha; "Pedir documento" centralizado embaixo. | D5, F1 | lente do grupo → Vender; `/moderacao` → Grupos |
| `[ ]` | Foto nova no "Quem está usando?" (2026-12-16). Trocar a foto do perfil e, sem recarregar, abrir a gaveta pelo avatar do topo: os dois já mostram a foto nova. Repetir trocando a foto do grupo, pela lente dele: o topo, a gaveta e a linha do grupo na lista acompanham. | C1, D1 | Configurações do perfil; Configurações do grupo; avatar do topo |
| `[ ]` | "Vender pelo grupo" pede tudo no formulário (D143, 2026-12-15). Com uma conta SEM nome, CPF nem documento, criar um grupo e abrir "Vender pelo grupo": o bloco "Quem pede (você)" mostra o campo do nome, o do CPF e o botão de enviar o documento, sem mandar ir ao perfil. Confirmar vazio marca os três em vermelho e não grava nada. Enviar a foto: aparece "✓ Documento de identidade enviado" e o que já estava digitado continua. Preencher o resto e confirmar: abre "Pedido enviado", dizendo que foi junto com o documento. | D1, D4, D5 | lente do grupo → Vender → Anunciar; Configurações do grupo → Vendedor |
| `[ ]` | Aviso à moderação e fila que se atualiza (D143, 2026-12-15). Com a Moderação aberta num aparelho (conta de moderação) e outra conta em outro: (1) enviar o documento de identidade e o pedido do grupo: no aparelho da moderação o sino ganha dois avisos, e as abas Identidades e Grupos mostram a pendência nova SEM recarregar a página, com o número da aba subindo. (2) Um cartão aberto com "Ver dados" continua aberto quando chega outro pedido. (3) Tocar no aviso com a Moderação já aberta troca para a aba certa. (4) Repetir com um pedido de venda de pessoa e com uma denúncia. (5) Com o navegador do celular em segundo plano, o push chega; ao voltar para a tela, a fila já está atualizada. (6) A moderação só aprova o grupo depois de aprovar a identidade de quem pediu. | F1, F2, D5 | `/moderacao` (todas as abas); sino |
| `[ ]` | Card de anúncio na cor do fundo (2026-12-14). No feed, no perfil de quem vende, na página do grupo e em "Meus anúncios": o card não tem mais a caixa cinza nem os cantos arredondados; entre um anúncio e outro há um espaço maior e uma linha fina. Conferir (1) se dá para saber de qual anúncio é cada botão, (2) se a linha aparece o bastante sem pesar, (3) se a foto de canto reto agrada, (4) como fica o cartão roxo de outra feirinha ao lado dos cards sem cor. |
| `[ ]` | Identidade só para grupo que vende (D137, 2026-12-14). (1) Conta sem documento cria um grupo: entra na lente e mexe em tudo SEM o aviso "Identidade necessária". (2) No "Vender pelo grupo", "Quem pede (você)" traz o botão de enviar o documento ali mesmo. (3) Depois que a moderação aprova a venda do grupo, um membro sem identidade aprovada abre a lente e vê o aviso, que não fecha; enviado o documento, aparece a janela "Documento enviado". (4) Nenhuma tela diz mais que o documento "fica em área privada". | Criar grupo; vender pelo grupo | Meus grupos → Criar grupo; Configurações do grupo; lente de um grupo que vende |
| `[ ]` | "Ver dados" na moderação (D140, 2026-12-14). Em Vendedores, Identidades e Grupos, cada cartão chega fechado, só com nome, @, data e situação, e o botão azul "Ver dados". Ao tocar, o cartão abre com CPF, WhatsApp, cidade, documentos, conversas e os botões de aprovar e rejeitar. Depois de aprovar ou registrar uma conversa, o cartão continua aberto. Em Segurança → Consultas a dados aparece uma linha "Dados consultados" com o nome de quem foi aberto, e nenhuma para quem ficou fechado. | Moderação | Moderação → Vendedores, Identidades, Grupos |
| `[ ]` | Nomes clicáveis no registro (D141, 2026-12-14). Em Segurança → Consultas a dados, tocar no nome de quem consultou ou de quem foi consultada abre uma janela com nome, @, e-mail, CPF, WhatsApp, cidade, criação da conta, identidade e acessos de administração; o @ leva ao perfil público; o botão voltar do celular fecha a janela; ao atualizar a lista aparece uma linha nova dessa leitura. | Moderação | Segurança → Consultas a dados |
| `[ ]` | Registro de consultas (D139, 2026-12-14). Segurança → "🔎 Consultas a dados": depois de abrir a Moderação e a foto de um documento, a lista mostra uma linha "Dados consultados" por fila e uma "Documento aberto" com quem consultou, de quem e a hora; o filtro "Quem consultou" e o de período funcionam; a lista cabe na tela do celular. | Moderação | Segurança → Consultas a dados |
| `[ ]` | Moderação identificada e consulta registrada (D138, 2026-12-14). Com uma conta de moderação SEM identidade aprovada: as abas Vendedores, Identidades e Grupos mostram o aviso "Você ainda não se identificou" com o envio do documento, e as fotos dos documentos não abrem. Com a identidade aprovada: abrem, e a linha do tempo da conta consultada ganha "Documento consultado pela moderação" a cada abertura. | Moderação | Moderação → Vendedores, Identidades, Grupos |
| `[ ]` | Telas pequenas de 2026-12-14. "Meu perfil" vazio mostra só "Seu perfil está vazio" e o botão; "Meus grupos" só o botão "Criar grupo", sem linhas em volta; no "Criar grupo" o @ se corrige ao digitar e um @ recusado abre a janela "Este @ não pode ser usado"; ligar "Vendedor" nas Configurações do grupo abre "Vender pelo grupo" (e não o "Quero vender" da pessoa). | Criar grupo | Meu perfil; Meus grupos; Configurações do grupo |
| `[ ]` | Pedir documento ao grupo (D136, 2026-12-13). Moderação → Grupos, num pedido pendente: "Pedir documento", dizer qual e escrever a mensagem; o card continua na fila com "Aguardando o grupo enviar". Pela conta que administra o grupo: o aviso chega; "Vender pelo grupo" mostra o que foi pedido e a mensagem; escolher a foto, conferir na prévia e enviar. De volta à moderação: o pedido voltou a pendente e o documento aparece aberto no card; aprovar. Conferir também que quem não administra o grupo vê o pedido sem o botão de enviar | D5, F1 | `/moderacao` → Grupos; lente do grupo → Vender |
| `[ ]` | Grupo sem a venda aprovada não entra em Vender (2026-12-13). Pela lente de um grupo não convidado: tocar em "Vender" mantém em Comprar e abre "Vender pelo grupo" com "Inscrições fechadas durante o teste". Grupo convidado e sem pedido: abre o formulário. Grupo com pedido em análise: abre com o aviso da fila. Grupo aprovado: entra em Nossas vendas como antes | D5, F8 | lente do grupo → botão Vender |
| `[ ]` | "Vender pelo grupo", identidade e busca (D135, 2026-12-13). (1) Conta aprovada como vendedora cria um grupo e entra na lente: o site NÃO pede o documento de identidade de novo. (2) Pela lente de um grupo sem venda aprovada, tocar em "Anunciar produto" abre o formulário "Vender pelo grupo": o que já está feito aparece com ✓; CEP preenche o endereço; um botão grava tudo e manda o pedido; abre a janela "Pedido enviado". (3) Moderação → Identidades: buscar pelo nome e pelo @, nos pendentes e no histórico; o @ do cartão abre o perfil; conta sem @ aparece como "ainda sem @" | C1, D1, D4, D5, F2 | lente do grupo → Vender → Anunciar; `/moderacao` → Identidades |
| `[ ]` | "Postado" no despacho (2026-12-13). Num pedido de despacho por transportadora: o botão da fila é "Registrar postagem ✓" e a janela, "Confirmar postagem?"; quem comprou recebe o aviso "Pedido postado", com o rastreio; o card da compra e o da venda mostram "postado" e a etapa "Postado"; abrir o aviso explica que o pacote está a caminho. Num pedido de entrega na cidade ou retirada, tudo continua "entregue". No mesmo card: tocar no título do item abre o anúncio (com a gaveta aberta) | B1, B2, C5 | Vender → Entregas; Compras; sino |
| `[ ]` | Coleta na cotação (2026-12-13). No carrinho, a opção de despacho diz "Com coleta: a transportadora busca o pacote com quem vende" ou "Sem coleta: quem vende leva o pacote a um ponto de postagem". No card de Entregas de quem vende, antes de gerar a etiqueta, a mesma informação | B1, C5 | carrinho com endereço de entrega → opções de frete; Vender → Entregas |
| `[ ]` | De quem é a conta do Melhor Envio (D134, 2026-12-13). Conectar a conta no sandbox: Configurações passa a mostrar "Conta do Melhor Envio: nome (e-mail)". Conectar a MESMA conta numa segunda conta da Feirinha (ou no grupo): as duas telas mostram o aviso com o nome da outra. Desconectar uma: o aviso some da outra. Conexão feita antes desta data: diz que não sabe de quem é e sugere conectar de novo | C5, D1 | Configurações → Despacho por transportadora (pessoal e do grupo) |
| `[ ]` | Sem forma de entrega não anuncia (D133, 2026-12-13). Conta aprovada, com retirada, entrega e despacho desligados: "Anunciar produto" abre o "Quero vender" pedindo a forma de entrega; depois de marcar uma, anuncia. Só o despacho marcado, sem conta do Melhor Envio conectada: não anuncia e o aviso explica. No grupo sem forma de entrega: tentar publicar mostra a mensagem "nas Configurações do grupo"; com a entrega do grupo configurada, quem não tem entrega pessoal anuncia pelo grupo normalmente | C1, C2, D6 | Mercado → Vender → Anunciar produto (pessoal e pela lente do grupo) |
| `[ ]` | Abas de administração abrem tão rápido quanto as outras (2026-12-13): com a conta de administração, abrir o app, esperar uns segundos na primeira tela e tocar em Moderação, Segurança, Termos e Mensalidades pela primeira vez; comparar com a primeira troca para Finanças ou Perfil. E o registro de conversa sem anotação: "Salvar" desligado até escrever | F1 a F10 | menu de cima; `/moderacao` → Vendedores → Registrar conversa ou visita |
| `[ ]` | Aba Vendedores da moderação, no celular (D132, 2026-12-13). Sem conversa registrada o "Aprovar" fica desligado, com o aviso; depois de registrar, liga. "Rejeitar" em vermelho à esquerda, "Aprovar" à direita, "Pedir documento" na linha de baixo, no meio. O documento enviado aparece aberto, como o comprovante no card da venda, com "Documento 1" e a data do envio. "Conversar no WhatsApp" no meio. Em "Registrar conversa ou visita": a data é digitada como dia/mês/ano (as barras entram sozinhas), fica no meio, recusa data que não existe ou no futuro; "Cancelar" e "Salvar" maiores e espaçados. o "Histórico de conversas" fica sempre à vista no card, com a anotação inteira de cada registro e o que foi tirado riscado, com quem tirou; "Registrar conversa ou visita" tem a largura do texto | F1 | `/moderacao` → Vendedores (um pedido pendente) |
| `[ ]` | Nome obrigatório e dados na moderação (2026-12-13). No "Quero vender", conta sem nome vê o campo Nome em primeiro lugar e não envia o pedido sem ele (o servidor também recusa). Na Moderação → Vendedores, cada pedido mostra Nome, CPF, WhatsApp e Cidade de quem pede, e o botão "Conversar no WhatsApp" abre a conversa com o número dela | C1, F1 | Mercado → Vender (conta nova, sem nome); `/moderacao` → Vendedores |
| `[ ]` | "Quero vender na feirinha" virou um formulário só (2026-12-13). Campos numa coluna centralizada, sem botão "Salvar" em cada um; o CEP preenche rua, bairro e cidade (só leitura) e sobra "Número e complemento"; a forma de entrega ganhou "Vou despachar por transportadora (Melhor Envio)", com o aviso de que a conta é conectada depois em Configurações (ou, se já conectada, o despacho liga junto); um botão no fim, "Confirmar e enviar para revisão", confere tudo, mostra em vermelho o que falta e grava na ordem. Conferir: confirmar vazio não grava nada; CPF errado é recusado na hora; o que já estava cadastrado aparece com ✓ e não pede de novo; depois de confirmar abre a janela "Pedido enviado" com o botão "Entendi", que fecha tudo; reabrindo, aparece "na fila da moderação" | C1, F8 | Mercado → Vender (conta convidada, ainda não vendedora) |
| `[ ]` | Telas de administração no celular (2026-12-13). Na Segurança, cada linha de tabela aparece como um cartão ("título da coluna: valor"), as colunas com filtro viram uma faixa de filtros acima dos cartões, e as gavetas de histórico e detalhe cabem na tela. O guia dos alertas e a busca de @ rolam de lado dentro da própria tabela. Moderação, Mensalidades e Termos só ganharam margem. No computador, conferir que as tabelas continuam tabelas | F1 a F10 | `/seguranca` (todas as abas, "Ver histórico", "Ver detalhes", "Guia dos alertas"), `/moderacao`, `/mensalidades`, `/admin/termos` |
| `[ ]` | A baixa do Pix numa venda de grupo é de quem cuida do financeiro (D131, 2026-12-12). Num pedido do grupo aguardando Pix com comprovante: com uma conta que tem só `produtos / gerenciar`, no lugar de "Confirmar pagamento recebido" e "Comprovante não confere" aparece o aviso de que é com o financeiro; com a conta que tem `financeiro / gerenciar` (e `produtos / visualizar`, para ver a lista), os dois botões aparecem e funcionam; desfazer a baixa também só com o financeiro. Comprar do próprio grupo com a conta do financeiro e tentar confirmar: recusado | C3, D7 | lente do grupo → Nossas Vendas → um pedido aguardando pagamento |
| `[ ]` | Fotos de lançamento no cofre, gasto e ganho (D129, 2026-12-12). Em "Minhas finanças" e nas finanças de um grupo: criar um gasto já com a foto do comprovante (a prévia aparece no formulário); abrir o gasto e ver o comprovante; editar e anexar mais um; tirar um. Conferir que a foto do comprovante NÃO aparece no carrossel do card. Num ganho: abrir pelo lápis, anexar uma foto e ver que ela aparece no próprio lançamento, não no carrossel. O gasto "Claude" do grupo Feirinha Top e o ganho "Muro piscina Tombo", que já tinham foto, devem continuar mostrando a foto | E2, E3 | Finanças → um card → "+ Gasto"; o lápis de um gasto |
| `[ ]` | Prestação de contas só para quem vende (D128, 2026-12-12). Três contas: (1) vendedora aprovada que NÃO é do grupo da plataforma: a entrada "Prestação de contas" aparece no seletor e abre as Finanças em leitura; (2) conta que só compra: a entrada NÃO aparece; (3) conta com o pedido de vendedora ainda em análise: também não aparece. Depois, aprovar o pedido da conta 3 e ver a entrada surgir. Na conta 1, abrir um gasto que tem comprovante: quem consulta NÃO vê a foto do comprovante nem o aviso "sem comprovante"; a gestora, na mesma tela, vê. No primeiro teste não há mensalidade: lançar antes um ou dois gastos da plataforma (servidor, domínio) para a vendedora ter o que ver | F4, C1 | toque no avatar do topo → seletor de grupo → "Prestação de contas" |
| `[ ]` | Chaves `MOTOBOY` e `ZARC_E_CLIMA` (D126, 2026-12-12). No computador de desenvolvimento as duas vêm ligadas e nada muda. Para ver desligado: tirar as duas linhas do `compose.yaml` (ou pôr `=false`), rodar `scripts/subir.sh` e conferir: o botão "Chamar motoboy" some do pedido de Delivery; abrir `/corrida/qualquer` e `/entregador` volta para o começo do site; a aba "Risco ZARC" some da faixa de Produção e o arrasto não para nela; escolher a cidade no Mercado continua funcionando. Depois, devolver as linhas | C5, E5 | Vendas → Entregas; faixa de Produção; o seletor de cidade do Mercado |
| `[ ]` | Aviso de inscrições fechadas sem promessa de data: "ainda estão sem data marcada" (2026-12-12) | F8, C1, D5 | tocar em "Vender" sem convite; Configurações do perfil e do grupo |
| `[ ]` | Pix conferido pelo banco, para grupos e para pessoas (D123/D124, 2026-12-09). Só aparece com o Banco de Mentira ligado no `API/.env.docker` (`PIX_BANCO_SIMULADOR=true`, `PIX_BANCO_1_GRUPO_ID` + `PIX_BANCO_1_CHAVE`, e `PIX_BANCO_2_USUARIO_ID` + `PIX_BANCO_2_CHAVE` para uma pessoa; ver `COMO_LIGAR_O_PIX_PELO_BANCO.md`, seção 12). Ver os dois casos: anúncio do grupo ligado e anúncio pessoal da pessoa ligada; um anúncio de quem não foi ligado continua pedindo comprovante. Comprar de um anúncio ligado: o modal do Pix avisa que a conferência é automática; o QR abre a página "Banco de Mentira"; tocar em Pagar e voltar: o pedido fica pago sozinho e cai em Compras feitas. Ver também o botão "Já paguei" antes de pagar, e o aviso "Pagamento recebido" de quem vende | vender no grupo, comprar | carrinho → Pagar com PIX; Vendas feitas do grupo; histórico do pedido |
| `[ ]` | Teste fechado: só vende quem foi convidado (D100) | F8, C1, D5 | "Quero vender", Configurações do perfil e do grupo, aba Convites |
| `[ ]` | Convites retirados aparecem numa lista de histórico | F8 | `/moderacao` → Convites → "Convites retirados" |
| `[ ]` | Tirar o convite de quem não criou conta apaga o e-mail | F8 | o aviso do botão "Tirar convite" e a lista depois |
| `[ ]` | Denunciar pessoa ou grupo (D180, 2026-12-27). (1) Compras, pedido de um grupo: "Denunciar o grupo", escolher o motivo, contar o que houve, enviar. (2) Repetir: avisa que a anterior ainda está em análise. (3) Moderação → Denúncias, "Contra pessoas e grupos": aparece o grupo, "Ver a compra" abre. (4) "Procedente — Avisar": as gestoras recebem. (5) "Denunciar" no perfil de uma pessoa e na página do grupo; não aparece no próprio perfil nem para quem não entrou. (6) Na página pública de um grupo, cada cartão de anúncio tem o botão vermelho de denunciar no canto (28/12). | F3, F6, F10 | `/mercado?aba=compras`; `/moderacao?aba=denuncias` |
| `[ ]` | Ordem e filtros das entregas (2026-12-28). (1) Com dois pedidos pagos, marcar o mais antigo como separado: ele sobe para o topo de Entregas pendentes, com "Separado em" e a hora. (2) Escolher uma etapa, "Sem nota fiscal" e "7 dias"; "Ver todas" limpa. (3) Entregar os dois: no Histórico, o último entregue vem primeiro. (4) No Histórico, filtrar com e sem nota fiscal. | F3 | `/mercado?aba=entregas`; `/mercado?aba=entregas-historico` |
| `[ ]` | Teto de vendas em aberto (D179, 2026-12-27). (1) Com uma conta que vende e ainda não entregou nada, comprar R$ 700 de uma vez: abre "Quase lá" e o carrinho fica guardado. (2) O aviso leva a moderação a "Vendas em aberto"; "Liberar este pedido". (3) Quem comprou recebe o aviso, o carrinho abre e o Pix sai. (4) "Tirar o teto" e "Voltar o teto". (5) "Não recebi" num pedido entregue: a moderação é avisada, "Ver a compra" abre, "Resolvido" tira da lista. (6) A oitava aba cabe na grade do celular. | F3 | `/mercado?carrinho=1`; `/moderacao?aba=abertas` |
| `[ ]` | Moderação simplificada (D178, 2026-12-27). (1) As sete abas: Usuários vendedores, Identidades, Grupos vendedores, Denúncias, Notas fiscais, Convites, Feirinhas; o número cabe em cada botão. (2) Denúncias: os blocos "Contra anúncios" e "Contra pessoas"; numa conta que vende aparece "Procedente — Revogar a venda". (3) Revogar a venda de uma pessoa e de um grupo: o anúncio some, o pedido sem pagamento é cancelado e quem comprou recebe o aviso; o pedido pago continua, e quem foi revogado ainda abre Vender e consegue reembolsar. (4) `/seguranca` → Gerenciar Acessos: ler o aviso do cartão "Bloqueio de conta" e bloquear uma conta de teste com ∞: ela cai, não entra mais e a venda é revogada. Depois de bloquear, abre a janela "Conta bloqueada para sempre", que explica a revogação com os números; repetir com uma conta que não vende. (5) "Comprovantes recusados" só consulta, sem botões. | F3, F6, F9, F10 | `/moderacao`; `/seguranca` |
| `[ ]` | Conversa e visita antes de aprovar (D102) | F1, D5 | cartões das abas Vendedores e Grupos |
| `[ ]` | Carrinho antes de entrar: vários produtos, prévia, tirar e pôr mais | A1, A2, B1 | "Comprar + 1" e "Ir para o carrinho" nas quatro vitrines deslogadas, a prévia, o aviso no login, o carrinho depois de entrar |
| `[ ]` | Apagar a conta: some a anotação das conversas e visitas e o convite do teste; conta suspensa não é apagada | A5, A6 | depois da varredura, na moderação |
| `[ ]` | Política de Privacidade de 25/11 (itens 2.1, 3.3, 3.5, 3.11, 3.12, 4.4, 5.6 a 5.9, 6.3) | F5 | `/admin/termos` → "Carregar texto redigido" → publicar |
| `[ ]` | Na fase de teste ninguém paga mensalidade (D104) | C7, F4, C1, F8 | Configurações → Mensalidade ("sem cobrança na fase de teste"), "Quero vender" → "Quanto custa vender", aba Mensalidades (aviso "Cobrança desligada") |
| `[ ]` | Fora da fase de teste, a caixa da pessoa começa por "Caso você queira vender pela Feirinha Top, tem que pagar uma mensalidade." | C7 | Configurações → Mensalidade, antes do primeiro anúncio, com o teste fechado desligado |
| `[ ]` | User Activity Log: a coluna "Sessão" mostra a sessão, e tocar nela filtra o que aquela sessão fez (2026-11-28) | F6 | `/seguranca` → User Activity Log; conferir também uma linha de login |
| `[ ]` | Aparelho: atualizar o navegador ou virar o celular não cria aparelho novo; a proibição geral avisa quantas contas usam o identificador (D108) | F6 | `/seguranca` → Gerenciar Acessos → aparelhos; entrar de novo depois de uma atualização do navegador e ver que a lista não cresce |
| `[ ]` | Aparelho conhecido (D109): entrar certo num navegador; de outro navegador (ou aba anônima) errar a senha 5 vezes; a aba anônima fica bloqueada, e o primeiro navegador entra normalmente | A3, F6 | tela de login, com a conta de teste, em dois navegadores |
| `[ ]` | Trocar a senha: o navegador que trocou continua conhecido; os outros voltam a ser desconhecidos | A3 | Configurações → senha, depois repetir o teste acima |
| `[ ]` | Errar a senha 5 vezes não deixa mais o aparelho em espera; só a conta fica bloqueada para navegadores desconhecidos | A3 | depois do bloqueio, entrar em OUTRA conta pelo mesmo navegador |
| `[ ]` | Motivo de cada bloqueio (D110): depois de errar a senha 5 vezes, a conta aparece em contas bloqueadas com a coluna "Motivo"; tocar abre a regra, quem decidiu, os números e as provas | F6 | `/seguranca` → Gerenciar Acessos → contas bloqueadas e aparelhos proibidos |
| `[ ]` | Bloqueio à mão exige motivo (D110): bloquear uma conta, proibir um aparelho numa conta e proibir para todos abrem a janela do motivo; sem texto não bloqueia; o texto aparece na coluna "Motivo" | F6 | `/seguranca` → Gerenciar Acessos, nos três botões |
| `[ ]` | Porta de origem do IPv4 no User Activity Log (aparece como `endereço:porta`; pelo túnel de desenvolvimento fica vazia) | F6 | `/seguranca` → User Activity Log, coluna IP |
| `[ ]` | Política 3.3: a tentativa de login guarda o IP | F5 | `/admin/termos` → "Carregar texto redigido" |
| `[ ]` | Termos 10.7: sem cobrança na fase de teste | F5 | `/admin/termos` → "Carregar texto redigido" |
| `[ ]` | Taxa do Delivery: vírgula fixa, teclado numérico, sem + e −; grava ao sair do campo, no Enter ou no "Salvar" | C1 | Configurações do perfil → Forma de entrega → "Faço Delivery" → Taxa do Delivery |
| `[ ]` | CNPJ do cadastro fiscal: máscara enquanto digita; conferir no Android se os dígitos ficam na ordem e se dá para corrigir um dígito no meio | C1, D5 | Configurações do perfil → Cadastro fiscal → MEI ou CNPJ (o mesmo campo nas Configurações do grupo) |
| `[ ]` | Razão social preenchida pela Receita ao digitar o CNPJ (D105): nome do MEI sem CPF, avisos de "não é MEI" e de situação, e o campo continua editável | C1, D5 | Configurações do perfil → Cadastro fiscal → MEI, com um CNPJ de MEI de verdade; repetir nas Configurações do grupo |
| `[ ]` | Política de Privacidade 4.2: consulta de CNPJ na BrasilAPI | F5 | `/admin/termos` → "Carregar texto redigido" → publicar |
| `[ ]` | CPF travado para quem vende (D106): campo desabilitado, "Pedir correção do CPF", desistir, motivo da recusa | C1 | Configurações do perfil → campo CPF, com uma conta aprovada para vender; conferir que uma conta que só compra continua editando |
| `[ ]` | Correções de CPF na moderação (D106): aprovar troca o CPF, recusar exige motivo, avisos no sino dos dois lados | F1 | `/moderacao` → Vendedores → "Correções de CPF pedidas"; depois "histórico" |
| `[ ]` | Política de Privacidade, item 3: correção de CPF de quem vende | F5 | `/admin/termos` → "Carregar texto redigido" → publicar |
| `[ ]` | CPF com máscara enquanto digita; conferir no Android se os dígitos ficam na ordem | C1, D5 | Configurações do perfil → CPF; "Pedir correção do CPF"; passo a passo "Quero vender"; Configurações do grupo → CPF de quem pede a venda |
| `[ ]` | Chave Pix: teclado numérico e máscara para CPF, CNPJ e telefone; teclado de e-mail no e-mail; telefone salvo aparece sem o +55 | C1, D5 | Configurações do perfil → Tipo de chave PIX e Chave PIX, trocando o tipo; o mesmo nas Configurações do grupo e no passo a passo "Quero vender" |
| `[ ]` | Pré-carga das abas: a primeira troca de aba deve abrir sem a espera de antes | todas | abrir o app, esperar uns 10 segundos na primeira tela e só então trocar para Perfil, Plantas e Grupo |
| `[ ]` | Chave público/privado em cada WhatsApp, rede social e endereço já cadastrado; tornar público pede confirmação; conferir no perfil público que o dado aparece e some | A4, D5 | cabeçalho das Configurações do perfil e das Configurações do grupo; depois abrir o perfil público |
| `[ ]` | Rede social só aceita endereço (URL): `@usuario` sozinho fica bloqueado com aviso; Facebook, Instagram, YouTube, TikTok, X, LinkedIn, Pinterest e WhatsApp aparecem com a própria logo; outro site aparece com o elo de link | A4, D5 | cabeçalho das Configurações do perfil e do grupo → "+ rede social"; depois o perfil público da pessoa e do grupo |
| `[ ]` | Contagem do app instalado: abrir o app pelo ícone (logada) e conferir que o número sobe; instalar no Chrome/Android e conferir "o navegador avisou a instalação" | F1 | abrir pelo ícone da tela inicial; depois, com conta de segurança, Painel de segurança → "Logs de Atividade" → caixa "App instalado" (e filtro de endpoint `/auth/pwa`) |
| `[ ]` | Política de Privacidade, item 3.3: linha "Uso do aplicativo instalado" | F5 | `/admin/termos` → "Carregar texto redigido" → publicar |
| `[-]` | **Saiu em 2026-12-23** (o cadastro de produção solta foi retirado; não há mais o que conferir). ~~Produção escolhe etiqueta no cadastro:~~ digitar uma nova, tocar numa que já existe; as etiquetas aparecem no card da produção e em Finanças → "Por etiqueta" | B1 | aba Produção → "+" (cadastrar produção) → campo "Etiquetas (categorias)" |
| `[ ]` | Anúncio cria a produção da etiqueta: escolher uma etiqueta em "Ou criar a produção de uma etiqueta"; depois de publicar, o card aparece na aba Produção com o nome da etiqueta e o anúncio vinculado; um segundo anúncio com a mesma etiqueta cai no mesmo card | B1, C2 | Mercado → "+ Anunciar produto" → pôr uma etiqueta → seção "Vincular produção" |
| `[ ]` | "Vincular produção" num anúncio em branco: a produção escolhida no cadastro fica vinculada (antes era descartada) | C2 | Mercado → "+ Anunciar produto" → "Vincular produção" → publicar → conferir o ícone de elo do card |
| `[ ]` | Dados financeiros antes do Cadastro fiscal | C1 | Configurações do perfil, ordem dos blocos |
| `[ ]` | Cadastro fiscal "Nenhum — só CPF": mostra o CPF dos Dados financeiros; sem CPF, manda preencher lá | C1 | Configurações do perfil → Cadastro fiscal → marcar "Nenhum" |
| `[ ]` | Prestação de contas de volta (D107): entrar pela lente "Prestação de contas" com uma conta de vendedora aprovada (D128) que NÃO é do grupo Feirinha Top; só a aba Finanças, só leitura, aviso no topo, mensalidade sem nome de quem pagou | F4, D-prestação de contas | toque no avatar do topo → "Prestação de contas" → Feirinha Top; tentar abrir Perfil e Mercado por link (deve voltar para Finanças) |
| `[ ]` | Termos 10.8 e Política 3.8/4.3: prestação de contas | F5 | `/admin/termos` → "Carregar texto redigido" → publicar |
| `[ ]` | Fonte mista (2026-11-29, no lugar do experimento de 28/11 com tudo em mono): texto em IBM Plex Sans; preços, totais, saldos, quantidades e códigos em IBM Plex Mono. Ver se sobrou número em letra de texto ou rótulo em letra de número, e se algum texto estoura botão | todas | vitrine (preço no card), um anúncio com descrição longa, carrinho, gastos/repasses e prestação de contas do grupo, mensalidades. Achou um fora do lugar: dizer a tela |
| `[ ]` | Prestação de contas vista de fora (2026-11-29): com uma conta de vendedora aprovada (D128) que NÃO é do grupo da plataforma e SEM documento de identidade aprovado para agir por grupo, abrir "Prestação de contas" e conferir que o app não pede identidade e que nenhum card mostra "+ gasto" / "+ venda", o "i" do histórico, lápis ou lixeira | F5 | seletor de grupo → "Prestação de contas" → abrir alguns cards |
| `[ ]` | Comprovante do gasto no desenho dos cards de compra e venda (2026-12-04): "Comprovante N" + data do envio, imagem inteira centrada, toque amplia em tela cheia e o botão voltar fecha. Ver também um gasto com duas fotos e um sem nenhuma (segue o aviso "⚠ sem comprovante"). O carrossel de fotos do card NÃO deve mostrar o comprovante | D-prestação de contas, E2 | Finanças do grupo → abrir um card → gasto com comprovante; repetir na lente pessoal |
| `[ ]` | Termos 2.1 e 11.1 de volta a "software livre (licença AGPL)" (2026-12-05, D115, desfaz a D108) | F5 | `/admin/termos` → "Carregar texto redigido" → conferir os itens 2.1 e 11.1 → publicar |
| `[ ]` | Etiqueta de acesso logo abaixo do título (2026-11-28), antes do filtro de período; "Só você pode acessar" (azul) em "Minhas finanças" e "Meus repasses" dentro de um grupo | C7 | lente de um grupo → Finanças do grupo / Minhas finanças; Repasses do grupo / Meus repasses |
| `[ ]` | Finanças: filtro de período some ao rolar para baixo e volta ao rolar para cima (2026-11-28), junto com o menu; ver se não treme nem corta o calendário aberto | C7 | Finanças → rolar a lista para baixo e para cima |
| `[ ]` | Compra pelo grupo desligada (2026-11-28): atuando como um grupo, tocar em "+" num card (ou escolher uma opção de embalagem) não põe no carrinho e abre o modal "Só a pessoa física pode comprar" ("Agora não" / "Sair do grupo"); o carrinho mostra "Só a pessoa física pode comprar" com o botão "Sair do grupo e comprar como pessoa" (carrinho intacto depois de sair); a aba de compras mostra o mesmo aviso; em Membros → conceder acesso, "Compras do grupo" não aparece na lista | C2, C7 | lente de um grupo → Mercado → carrinho; lente → Mercado → Compras; Grupo → Membros → Conceder acesso |
| `[ ]` | Aba vazia / sem sub-abas (2026-11-28): fechar e abrir o app uma vez para pegar a correção; depois, se a tela vazia da foto voltar a aparecer, anotar o que foi feito logo antes (quanto tempo o app ficou em segundo plano, qual aba foi tocada) | todas | qualquer troca de aba depois de deixar o app um tempo em segundo plano |
| `[ ]` | Etiquetas com um visual só (2026-11-28): pílula de contorno azul igual aos filtros do feed. Ver se cabem e se dá para ler/tocar em cada lugar, e se o ✕ de tirar a etiqueta no campo de digitar aparece | B1, C7 | card do produto no feed; Mercado → "+ Anunciar produto" e editar anúncio → "Etiquetas (categorias)"; lápis das etiquetas em Nossos anúncios; Finanças (etiquetas embaixo do nome do card; tocar numa filtra e ela fica preenchida); aba Produção (card e cadastro) |
| `[ ]` | Etiquetas do card (2026-11-28): até 4, duas por linha, encostadas à direita; tocar numa abre a pergunta "Quer ver só os anúncios com a etiqueta …?" e "Filtrar" faz ela aparecer ao lado do botão "Etiquetas" no topo do feed, com ✕ para tirar. O botão "Etiquetas" abre e fecha a lista inteira. No cadastro do anúncio, a quinta etiqueta não entra | B1, C7 | feed da Feirinha Top (deslogada e logada) → tocar numa etiqueta azul do card; Mercado → "+ Anunciar produto" → "Etiquetas (categorias)" |
| `[ ]` | Filtros com letra 25% menor (2026-11-28): ver se ainda dá para ler e tocar | B1, C7 | feed da Feirinha Top (preço, ordem, etiquetas); 7 dias / 30 dias / Tudo em Minhas Compras, Vendas feitas e Finanças; em Finanças, Produção / Comissão / Frete e a linha de ordenação |
| `[ ]` | Tamanho da letra (2026-11-29): 15% maior que o de 28/11 (que era 10% menor que o padrão), ou seja, um pouco acima do padrão. Os 20px entre parágrafos continuam. Ver se a faixa do TopMenu ainda cabe, se algum botão ou card quebra linha feio e se os filtros (que ficaram pequenos de propósito) destoam | todas | faixa do TopMenu no celular, cards da vitrine, modais com explicação, Configurações, "Quero vender" |
| `[ ]` | Etiquetas com letra 20% maior (2026-11-29): de 10,5px para 12,6px, a pílula com a mesma altura. Ver se a letra cabe bem na pílula, se card com 4 etiquetas quebra linha feio e se destoa dos botões de filtro do topo do feed, que continuam pequenos | todas | card de produto na vitrine, edição de um anúncio (campo de etiquetas), cards de Finanças e de Produção |
| `[ ]` | Experimento da moldura quadrada (2026-11-28): toda foto de card em 1:1, cortada pelas bordas. Ver se algum corte pegou mal (foto em pé), se os cards ficaram da mesma altura e se tocar na foto ainda mostra ela inteira | B1, C1, C7 | feed da Feirinha Top, Minha produção, Finanças, e a prévia ao anunciar um produto com foto em pé |
| `[ ]` | Produção sem foto não entra na vitrine: tirar a última foto de uma produção vinculada desfaz o vínculo e abre o aviso "Produção desvinculada da vitrine" (2026-11-29) | E1, D2 | Produção → abrir uma produção vinculada a um anúncio → excluir a única foto; depois ver o anúncio na vitrine sem o slide "Clique para ver a produção" |
| `[ ]` | "Vincular produção": produção sem foto aparece apagada, com "Sem foto", e não dá para escolher (2026-11-29) | D2 | Mercado → Meus anúncios → Vincular produção, e o mesmo campo no "+ Anunciar produto" |
| `[ ]` | "+ produção" no card de um anúncio pede ao menos uma foto (2026-11-29) | E1 | Produção → card de um anúncio → "+ produção" sem foto e depois com foto |
| `[ ]` | "Criar a produção de uma etiqueta": o card nasce, mas o anúncio só fica vinculado se já houver registro com foto; senão aparece o aviso amarelo (2026-11-29) | D2, E1 | "+ Anunciar produto" escolhendo uma etiqueta para virar produção |
| `[ ]` | Melhor Envio: conectar e desconectar a conta (D111; precisa das variáveis `MELHOR_ENVIO_*` e de aplicativo no sandbox) | C1, D1 | Configurações da pessoa e do grupo → Entrega → "Etiqueta pelo Melhor Envio", com o despacho ligado |
| `[ ]` | Melhor Envio: frete do despacho com transportadora, prazo e "com coleta" (D111) | B1 | checkout de um produto que pode ser despachado, de vendedora com a conta conectada |
| `[ ]` | Melhor Envio: gerar, abrir e cancelar a etiqueta; baixa sem rastreio, valor nem recibo (D111) | C5, D11 | Mercado → Entregas → card do pedido de despacho |
| `[ ]` | Delivery por km: campo "Valor por km" com Salvar, abaixo da Taxa do Delivery (D114; precisa de `LOCATIONIQ_API_KEY` ou `GOOGLE_MAPS_API_KEY`) | C1, D1 | Configurações da pessoa e do grupo → Entrega → Delivery ligado |
| `[ ]` | Delivery por km: no checkout o Delivery mostra o valor (taxa + km) e "x km de caminho"; conferir se a distância bate com a real (D114) | B1 | checkout com endereço na cidade, de vendedora com valor por km |
| `[ ]` | Motoboy: "Chamar motoboy" → valor oferecido → mensagem pronta → "Enviar no WhatsApp" abre o WhatsApp para escolher o grupo (D114) | C5, D11 | Mercado → Entregas → card do pedido de Delivery |
| `[ ]` | Motoboy: abrir o link em OUTRO aparelho, sem login; ver só bairros e valor; aceitar com nome e WhatsApp; ver endereços e contatos; abrir o mesmo link num terceiro aparelho e ver "Corrida já aceita" (D114) | C5 | link `/corrida/…` da mensagem |
| `[ ]` | Motoboy: o card mostra "Corrida aceita por …" e "Conversar com o motoboy"; "Trocar de motoboy" mata o link; quem comprou vê "Entrega por motoboy" com o nome (D114) | C5, B1 | Mercado → Entregas e Mercado → Minhas Compras |
| `[ ]` | Cadastro de entregador (D125, 2026-12-11): em Entregas, no card de um pedido de Delivery pago, tocar em "Enviar o link de cadastro aos seus motoboys" (abre o WhatsApp com o convite). Abrir `/entregador` sem conta → "Entrar ou criar conta" → criar a conta → abrir o link do e-mail → "Entrar e continuar o cadastro" → entrar → aceitar termos e política → cai de volta em `/entregador`, sem passar pela vitrine. Lá: digitar o nome e tocar em Salvar ("✓ Nome salvo"), e enviar o documento na mesma tela; fica "a moderação ainda vai conferir". Aprovar em `/moderacao` → identidades; a página passa a dizer "Tudo certo". Repetir abrindo o link do e-mail em OUTRO navegador (pede a senha e segue igual) | C5, D11, F2, A1 | card do pedido em Entregas; `/entregador`; e-mail de verificação; `/moderacao` |
| `[ ]` | Entregador: CPF, confirmação da foto e "Dados enviados" (2026-12-11): em `/entregador`, logada, salvar o nome e o CPF (CPF errado avisa; CPF de outra conta é recusado); escolher a foto do documento → abre a janela "Enviar este documento de identidade?" → "Escolher outro" não envia; escolher de novo e confirmar. Com os três prontos abre o modal "Dados enviados", com o botão "Ativar notificações neste aparelho"; ativar e fechar: cai na tela inicial. Em `/moderacao` → identidades, o cartão mostra "CPF cadastrado: …"; aprovar. Conferir: aviso no sino, push no aparelho e **e-mail** "Identidade aprovada", os três abrindo `/entregador` com "Tudo certo". Repetir recusando o documento: e-mail e aviso com o motivo | C5, D11, F2, F7 | `/entregador`; `/moderacao`; caixa de e-mail; sino |
| `[ ]` | Pedir a corrida (D125): abrir o link da corrida SEM conta: só bairros, distância e valor, e "Entrar ou criar conta". Com conta sem documento aprovado: o envio do documento no lugar do botão. Com identidade aprovada: nome da conta fixo, WhatsApp preenchido, "Quero esta corrida"; a página fica em "Você pediu esta corrida", sem endereço. Outro aparelho ou outra conta: "Outro entregador pediu esta corrida". Quem comprou ou quem vende o pedido não consegue pedir | C5, D11 | link da corrida |
| `[ ]` | Confirmar ou recusar o entregador (D125): quem vende recebe "Entregador quer a corrida"; o card mostra o nome, "documento de identidade conferido", **Confirmar** e **Recusar**. Recusar: a corrida volta a "aguardando alguém pedir" e o mesmo link reabre. Confirmar: o entregador recebe "Corrida confirmada" e a página dele mostra os endereços, em qualquer aparelho com a conta dele. "Trocar de motoboy" tira o acesso e avisa o entregador | C5, D11, F7 | Mercado → Entregas; sino dos dois lados; link da corrida |
| `[ ]` | Motoboy avisa que entregou (2026-12-11): na página da corrida confirmada, tocar em "Avisar que entreguei"; a página passa a dizer "Aviso enviado às …". Quem vende recebe "Motoboy avisou que entregou" e o card mostra "… avisou que entregou às …". O pedido NÃO some da fila: tocar em "Registrar entrega" e só então conferir no Histórico de entregas a linha "levado pelo motoboy …" | C5, D11, F7 | link da corrida; Mercado → Entregas; sino; Histórico de entregas |
| `[ ]` | Termos 7.3-B e Política (itens 3, 4.2 e o que quem vende vê): entregador com identidade conferida, confirmação por quem vende, aviso de entrega (D125) | F5 | `/admin/termos` → "Carregar texto redigido" → publicar |
| `[ ]` | Quem vende só com CPF liga o despacho e vê o aviso (D112; desde a D158 o aviso fala da nota fiscal, não da declaração de conteúdo) | C1, D1 | Configurações da pessoa e do grupo → Entrega → "Despacho pelos correios"; texto novo em "Quero vender" |
| `[ ]` | Etiqueta só com a nota fiscal (D158, 2026-12-20): pedido de despacho pago, sem nota: na aba Entregas o botão "Gerar etiqueta" fica apagado e aparece "Falta a nota fiscal"; na aba Vendas o pedido mostra "Nota fiscal · pendente"; depois de anexar a chave de 44 dígitos, o botão acende. Em Configurações → Entrega, o texto novo no lugar do aviso da declaração de conteúdo e o seguro marcado e travado | C1, D1, E | aba Entregas e aba Vendas de quem vende; Configurações da pessoa e do grupo |
| `[ ]` | Termos 5.6 e 7.1: despacho só com nota fiscal anexada (D158) | F5 | `/admin/termos` → "Carregar texto redigido" → publicar |
| `[ ]` | Etiqueta gravada ao anunciar e no histórico (2026-12-20): anunciar um produto já com etiqueta: ela aparece no card em "Aprovar anúncios" e em "Nossos anúncios" sem precisar editar; no "i" (histórico) do anúncio aparece "Etiqueta adicionada: …"; tirar uma etiqueta registra "Etiqueta removida: …" | C2, D2 | Mercado → Vender → anunciar, com e sem o grupo |
| `[ ]` | Anúncio de grupo avisa da aprovação (2026-12-20): publicar um anúncio sob a lente do grupo: a janela "Publicar anúncio?" diz que ele vai para a aprovação do grupo, e depois de confirmar aparece "Anúncio enviado para a aprovação do grupo…"; na conta pessoal continua "Anúncio publicado!" | D2 | Mercado → Vender → anunciar, com o grupo escolhido |
| `[ ]` | Etiquetas do anúncio só pela janela (2026-12-20): em "Anunciar produto" não há mais etiquetas sugeridas embaixo do campo; o "+" abre "Adicionar etiqueta" no desenho dos outros modais, com "N de 4 etiquetas", o campo e as que já existem; com 4 etiquetas o "+" some | C2 | Mercado → Vender → anunciar; editar anúncio; "Etiquetas" no card do anúncio |
| `[ ]` | Prévia do documento no pedido para vender (2026-12-20): em "Quero vender", escolher a foto do documento: ela aparece inteira no formulário, tocar amplia, "Remover" tira. Em "Vender pelo grupo", enviar o documento de identidade: a foto aparece abaixo de "Documento de identidade enviado" | C1, D1 | Perfil → "Quero vender"; grupo → "Vender pelo grupo" |
| `[ ]` | Cadastro fiscal sem "só CPF" (D161, 2026-12-20): em "Quero vender", em "Vender pelo grupo" e em Configurações → Cadastro fiscal aparecem só MEI, Inscrição Estadual e CNPJ; sem marcar e informar o documento, o pedido de venda não sai | C1, D1 | conta nova; e uma conta antiga que tinha "só CPF": o cadastro volta sem nada marcado |
| `[ ]` | Histórico de entregas com a nota fiscal (2026-12-20): abrir a gaveta de um despacho: aparece "Nota fiscal" com a chave (tocar copia), a linha "Nota fiscal anexada por …" na trilha, o código de rastreio com o link (ou "Ainda sem código") e nenhum botão de anexar comprovante dos Correios | E | Mercado → Vender → Histórico de entregas |
| `[ ]` | Conectar o Melhor Envio no "Quero vender" (D159, 2026-12-20): marcar "Envio por transportadora", tocar em "Conectar conta do Melhor Envio", autorizar lá e voltar: o formulário reabre com o que estava digitado e diz "já está conectada" | C1 | Perfil → "Quero vender" (e o mesmo formulário aberto pelo Mercado) |
| `[ ]` | Aceite dos Termos sem a caixa âmbar (2026-12-20): só os dois documentos e o botão "Aceitar Termos de Uso e Política de Privacidade" | A2 | conta nova, logo depois de confirmar o e-mail |
| `[ ]` | Aviso da moderação abre o cartão (D160, 2026-12-20): com a conta que modera, tocar no aviso de um pedido de vendedora, de grupo e de identidade: cai na fila certa, o cartão daquele pedido já vem aberto e a tela rola até ele | F | sino → aviso; conferir também com a Moderação já aberta em outra fila |
| `[ ]` | Sem a aba Usuários na parte deslogada (2026-12-05, D116): só Entrar e Feirinha Top; deslizar o dedo troca entre as duas | A1, A4 | tela de entrada, uma vitrine `/u/…`, um grupo `/g/…` e um anúncio `/produto/…`, sem estar logada |
| `[x]` 2026-12-08 | Chave "Outras feirinhas" (D116): aparece só com `FEDERACAO=true` no servidor; desligar e ligar grava na hora e continua assim ao reabrir a tela | A3, D1 | Configurações da pessoa (cabeçalho do perfil) e do grupo, ao lado de Público/Privado |
| `[ ]` | Etiquetas juntam acento e singular/plural (D116): "doce" e "doces", "hortaliça" e "hortalicas" viram um botão só; tocar na etiqueta de um card marca o botão certo no topo | B1 | Mercado logado e a aba Feirinha Top deslogada, com dois anúncios de grafias diferentes |
| `[x]` 2026-12-08 | Catálogo público (D116): abre no navegador e lista só o que a vitrine deslogada mostra; anúncio de quem desligou a chave não aparece; vitrine privada vem sem `slug` | F6 | `…/api/federacao/catalogo` (o caminho da API), com `FEDERACAO=true` |
| `[x]` 2026-12-08 | Aba Feirinhas (D116): adicionar uma feirinha pelo endereço do site, "Buscar agora", ver quantos anúncios vieram ou o motivo da falha; cortar pede motivo e religar desfaz; o teto só grava no botão Salvar; endereço com http ou com caminho é recusado com explicação | F6 | `/moderacao` → Feirinhas, com `FEDERACAO=true`; a segunda feirinha sobe com `scripts/federacao-dev.sh subir` (a B fica em `http://127.0.0.1:5174`) |
| `[x]` 2026-12-08 | Cartão "De outra feirinha" (D116): aparece misturado aos de casa, na ordem de data e de preço; tocar no anúncio, na foto, no título ou em "Ver em …" abre a outra feirinha em outra aba; o nome de quem vende só é link com vitrine pública; não tem carrinho nem estoque; a etiqueta filtra o feed | B1 | Mercado logado e a aba Feirinha Top deslogada, com as duas feirinhas no ar (`scripts/federacao-dev.sh subir`) |
| `[x]` 2026-12-08 | Cartão "De outra feirinha" com carrossel (D116, parte 4): com mais de uma foto ou com produção vinculada, o cartão vira carrossel; arrastar troca de slide sem abrir nada; tocar numa foto abre o anúncio na outra feirinha; tocar em "Clique para ver a produção" abre a página da produção na outra feirinha, deslogada, em outra aba | B1 | Mercado, com as duas feirinhas no ar (`scripts/federacao-dev.sh subir`); na Feirinha do Vale os anúncios de sementes da Ana têm produção |
| `[x]` 2026-12-08 | Chegada de outra feirinha (D116, parte 5): abrindo um anúncio ou uma produção pelo cartão de fora, a página da outra feirinha mostra no topo esquerdo "← Voltar · <nome dela>", que leva ao feed dela; o Voltar do celular faz o mesmo em vez de fechar a aba; aberta por link comum (WhatsApp), a página não mostra o botão | B1 | Mercado → cartão "De outra feirinha", com as duas feirinhas no ar |
| `[ ]` | "Ver mais" na vitrine deslogada (2026-12-07, no lugar de "Anterior / Próxima"): com mais de 24 anúncios aparece o botão "Ver mais" e "24 de N anúncios" no fim da lista; tocar junta os próximos 24 embaixo, sem a tela subir; no último lote o botão some; abrir um anúncio do segundo lote e voltar reabre a lista com os dois lotes, no mesmo cartão; trocar a cidade ou a etiqueta volta ao primeiro lote | B1 | Aba Feirinha Top deslogada, com as duas feirinhas no ar |
| `[ ]` | "Ver mais" no Mercado logado (2026-12-07): o mesmo botão no fim da lista; depois de abrir dois ou três lotes, ir a um anúncio, a Minhas compras ou a Nossas Finanças e voltar reabre os mesmos lotes na mesma altura; buscar, filtrar por preço, ordenar, trocar a etiqueta ou a cidade volta ao primeiro lote; pôr no carrinho um anúncio do terceiro lote funciona como no primeiro | A1, A2, B1 | Mercado logado, com mais de 24 anúncios (as duas feirinhas no ar ajudam) |
| `[ ]` | Feed leve (D120, 2026-12-07): as fotos dos cartões aparecem nítidas (são miniaturas) e a foto da página do anúncio continua grande e nítida; rolando rápido uma lista com três ou mais lotes, os cartões aparecem sem a tela pular; anúncio com foto antiga (sem miniatura) mostra a foto normalmente; depois de voltar de um anúncio, a lista está no mesmo cartão e, rolando para cima e para baixo, não pula | A1, B1 | Mercado logado e aba Feirinha Top deslogada, num celular Android simples e, se houver, num iPhone |
| `[ ]` | Botão "cancelados ou reembolsados" nas vendas (2026-12-07): abaixo de "pendentes" e "entregues" há um terceiro botão, da largura dos dois somados, no mesmo estilo, com a contagem e o total do recorte; tocar nele acende só ele e lista as vendas canceladas e as reembolsadas; tocar de novo apaga e a lista mostra todas; os filtros de período e de status continuam valendo; com zero no recorte, a lista diz "Nenhuma venda cancelada ou reembolsada nesse recorte" | A2, B1 | Mercado → Minhas/Nossas vendas, com período "Tudo" para achar uma venda cancelada |
| `[ ]` | O aplicativo abre nas vendas para quem vende (2026-12-07): fechar o aplicativo e abrir pelo ícone, com uma conta que tem anúncio na prateleira ou venda pendente, cai em Minhas vendas; sob a lente de um grupo com anúncio ou venda pendente, cai em Nossas vendas; o mesmo logo depois de fazer login; com uma conta que só compra, abre na vitrine como antes; tocar na aba Feirinha no menu de cima continua levando à vitrine; link direto para um anúncio, uma compra ou outra tela continua abrindo o que o link pede | A1, A2, B1 | Ícone do aplicativo instalado e tela de login, com três contas: uma que só compra, uma que vende, uma sob a lente de grupo |
| `[ ]` | "Vender" abre em Minhas/Nossas vendas (2026-12-07): tocar em "Vender" na barra de baixo abre a sub-aba das vendas, na pessoa e sob a lente do grupo, mesmo depois de ter visitado Meus anúncios ou Entregas; as outras sub-abas continuam a um toque; sair para outra página e voltar ao Mercado devolve a sub-aba em que estava; o Voltar do celular percorre as abas como antes | A2, B1 | Mercado, barra de baixo |
| `[ ]` | Carrinho com nomes em azul (2026-12-07): no modal do carrinho, o título de cada item e o nome do vendedor (ou do grupo) aparecem no azul do botão "Compartilhar" do card; tocar neles abre o anúncio e a vitrine; vendedor sem vitrine fica em branco | A2 | Mercado, carrinho |
| `[ ]` | Vitrine do grupo sem barra de baixo (2026-12-07): no Perfil do grupo (sob a lente) e na página pública do grupo (/g/@) não há mais a barra Produtos \| Membros nem a lista de membros; aparecem só o cabeçalho e os anúncios; os membros continuam em Configurações do grupo | B1 | Perfil do grupo, página pública do grupo |
| `[ ]` | Seguro no despacho (D122, 2026-12-07): (1) no pedido antigo dos dois brincos, com a chave da nota anexada, o card da venda e a fila de entregas mostram o aviso âmbar "A etiqueta deste pedido vai custar mais do que o frete cobrado", com o texto de pedido anterior; o link abre as Configurações do grupo já roladas até "Despacho por transportadora"; "Gerar etiqueta" funciona no sandbox; (2) nas Configurações do grupo (que emite nota) a caixa "Despachamos com seguro" aparece marcada e travada, com a explicação; (3) numa conta que vende só com CPF, a caixa "Despachar com seguro" liga e desliga, cada estado com o seu texto, e grava na hora; (4) com ela desligada, o frete de um pedido novo sai mais barato e a etiqueta sai sem seguro; ligada, o custo da etiqueta bate com o frete cobrado | A1, A2, B1 | Configurações (perfil e grupo) → Entregas; checkout com despacho; Mercado → Minhas/Nossas vendas e Entregas pendentes, com a conta de teste do Melhor Envio conectada |
| `[ ]` | Nota fiscal logo abaixo das etapas (2026-12-07): no card da venda, o bloco da nota fiscal aparece imediatamente abaixo da fileira de caixas (Pago, Separado, …), antes do Pix usado e dos comprovantes; marcar a caixa "Nota fiscal" abre o formulário ali mesmo, sem precisar rolar; anexar a nota continua funcionando | A2, B1 | Mercado → Minhas/Nossas vendas, numa venda paga que mostra a nota fiscal |
| `[ ]` | Dois produtos com o mesmo nome em "Para colher e separar" (2026-12-07): o pedido com dois brincos diferentes, os dois chamados "Brinco", aparece em DUAS linhas "Brinco — 1 unidade"; tocar em cada uma abre um brinco diferente; o mesmo anúncio comprado em dois pedidos continua somado numa linha só | A2, B1 | Mercado → Nossas vendas, sob a lente do grupo, com o pedido dos dois brincos ainda sem baixa ou já pago |
| `[ ]` | Itens do card da venda (2026-12-07): em Minhas/Nossas vendas, o nome de cada produto aparece no mesmo azul do botão "Compartilhar" do card de produto e tocar nele abre o anúncio; a quantidade × preço está no branco de sempre; o subtotal não mudou; em Minhas compras os itens continuam na cor da lente | A2, B1 | Mercado → Minhas vendas, com uma venda de dois ou mais itens; no endereço do site, o perfil em Configurações mostra "URL pública: <site>/u/…" e Meus Grupos mostra "<site>/g/…" com o endereço que está na barra do navegador |
| `[x]` 2026-12-08 | Cor do cartão de fora (D121, 2026-12-07): o cartão "De outra feirinha" tem fundo roxo bem escuro, a faixa do topo num roxo um pouco mais claro e um filete lilás na borda esquerda; ao lado de um cartão de casa a diferença se percebe sem ler, e o de fora não chama mais atenção que o de casa; textos, preço e o botão azul "Ver em …" continuam legíveis, inclusive com o celular no sol | B1 | Mercado logado e aba Feirinha Top deslogada, com as duas feirinhas no ar |
| `[x]` 2026-12-08 | Esconder um anúncio de fora (D116): "Esconder este anúncio daqui" só para quem modera, pede motivo, o cartão some; em Moderação → Feirinhas, "Ver os escondidos" → "Mostrar de novo" devolve | F6 | Mercado logado como moderadora, depois `/moderacao` → Feirinhas |
| `[x]` 2026-12-08 | Travas da federação (D118, 2026-12-07): depois de "Buscar agora", o Mercado mostra os anúncios de fora na mesma ordem de antes e com as fotos; esconder um anúncio some com ele na hora (sem esperar 1 minuto) e "Mostrar de novo" devolve na hora; cortar e religar a feirinha também valem na hora | B1, F6 | Mercado e `/moderacao` → Feirinhas, com as duas feirinhas no ar (`scripts/federacao-dev.sh subir`) |
| `[ ]` | Termos 5.8 e 12.5 e Política 4.5 (D116): anúncios em outras feirinhas e de outras feirinhas | F5 | `/admin/termos` → "Carregar texto redigido" → conferir e publicar |
| `[ ]` | Despacho só com o Melhor Envio (D117), nas Configurações: a conta do Melhor Envio aparece antes da chave; sem conta a chave "Despacho por transportadora" fica travada com a explicação; conectando, ela liga; desconectando, ela desliga sozinha | C1, D5 | Configurações → Formas de entrega, da pessoa e do grupo, com as variáveis do Melhor Envio no servidor (sandbox) |
| `[ ]` | Despacho só com o Melhor Envio (D117), na compra: vendedora sem conta conectada não oferece despacho (o anúncio some para quem está em outra cidade); com conta, o carrinho mostra a transportadora e o preço cotado | B1 | Mercado e carrinho, comprando de outra cidade |
| `[ ]` | Despacho só com etiqueta (D117): "Registrar entrega" num despacho sem etiqueta avisa para gerar a etiqueta; depois de gerar, a baixa não pede rastreio, valor nem recibo; o filtro e o rótulo dizem "Despacho" | C5 | Mercado → Entregas e Vendas feitas, com um pedido de despacho pago |
| `[ ]` | Termos 7.1, 7.2, 7.3, 7.3-A e 12.1 e Política 4.2 (D117): despacho só pelo Melhor Envio | F5 | `/admin/termos` → "Carregar texto redigido" → conferir e publicar |
| `[ ]` | Revisão de segurança (D162, 2026-12-21), entrar e sair: entrar com e-mail e senha, recarregar a página e tocar em "Sair" — a tela volta ao login e, reabrindo o site, continua deslogada; entrar com Google funciona como antes |
| `[ ]` | Revisão de segurança (D162), 2FA: com o aplicativo ativado, o login pede o código e entra; um código de dois passos atrás (mais de 30 s vencido) é recusado; o link de "perdi o acesso ao aplicativo" chega por e-mail e funciona com a senha |
| `[ ]` | Revisão de segurança (D162), anúncio retirado: depois de a moderação retirar um anúncio por denúncia, ligar o anúncio de novo mostra a mensagem "foi retirado pela moderação"; anúncio na lixeira não liga sem "restaurar" |
| `[ ]` | Revisão de segurança (D162), chave Pix: trocar a chave Pix nas Configurações faz chegar no sino o aviso "Sua chave Pix de recebimento foi alterada"; no grupo, o aviso chega às gestoras e a quem cuida do financeiro |
| `[ ]` | Revisão de segurança (2026-12-21, noite), senha na chave Pix: com uma chave Pix já salva nas Configurações, trocar a chave e tocar em Salvar abre a janela "Confirme a sua senha"; senha errada mostra "Senha incorreta" e a janela fica; senha certa grava; Cancelar devolve a chave antiga ao campo. O mesmo nas Configurações do grupo |
| `[ ]` | Revisão de segurança (2026-12-21, noite), teto de reserva: conta nova tenta fechar um pedido com mais de 100 unidades — o pedido é recusado com a explicação do limite; com até 100, passa |
| `[ ]` | Revisão de segurança (2026-12-21, noite), 2FA de aplicativo: entrar com o código do aplicativo funciona como antes; o mesmo código digitado de novo logo em seguida (outra aba) é recusado |
| `[ ]` | Abas que tinham sumido (2026-12-22): deslogada, a aba "Entrar" aparece ao lado de "Feirinha Top", na tela de entrada e na vitrine de uma pessoa ou grupo; na Moderação, as nove abas de dentro aparecem com o nome e o número |
| `[ ]` | Carrinho deslogada (2026-12-22): sem o texto da prévia; o título de cada produto é azul e tocar nele abre a página do produto, de onde o ícone do carrinho reabre o carrinho com os itens; apertar Voltar na página do produto reabre o carrinho, e outro Voltar o fecha sem sair da tela (testar com o botão do aparelho e com o gesto de arrastar); a linha do total diz "Total sem frete" e não há valor embaixo de cada produto; dois botões azuis no centro, "Continuar escolhendo" e "Concluir compra", com espaço entre eles (em tela estreita ficam um embaixo do outro); "Concluir compra" leva à tela de entrar |
| `[ ]` | Card do Pix (2026-12-22): fechar um pedido com Pix de comprovante — o card não traz mais a frase "Os itens continuam no carrinho até você anexar o comprovante…"; o resto do card está igual |
| `[ ]` | "Confirmar cadastro?" (2026-12-22): conta nova, tocar no carrinho, preencher nome, CPF, WhatsApp e CEP e tocar em Cadastrar — na janela de confirmação cada informação aparece numa linha, nada cortado; Cancelar volta ao formulário com tudo preenchido |
| `[ ]` | Janela do cadastro antes do carrinho (2026-12-22): conta nova, tocar no carrinho — o título é "Cadastro para compra", sem a frase "Para comprar, informe…" e sem a explicação do CPF; os campos e o botão continuam funcionando |
| `[ ]` | Etiquetas direto no card (2026-12-22): em Meus anúncios e em Nossos anúncios, tocar em "+ adicionar etiqueta" abre direto a janela "Adicionar etiqueta" (sem a janela do meio); tocar numa que já existe ou escrever e tocar em Adicionar põe a etiqueta no card na hora, com o aviso "Etiquetas salvas"; o ✕ da etiqueta tira na hora; com 4 etiquetas o botão some. Em Anunciar produto e em Editar anúncio o botão diz "+ adicionar etiqueta" e abre a mesma janela |
| `[ ]` | Cabeçalho do perfil sem borda (2026-12-22): no perfil da pessoa ou de quem vende, nas Configurações do perfil e nas telas do grupo, o bloco com avatar, nome e @ aparece sem a linha em volta e sem a faixa verde em cima |
| `[ ]` | Filtro de preço sem "− +" (2026-12-22): no Mercado logado e nos perfis de pessoa e de grupo (logada e deslogada), os campos "R$ mín" e "R$ máx" aparecem sem os botões de menos e mais; digitar um valor continua filtrando |
| `[ ]` | Botão de conectar o Melhor Envio (2026-12-22): nas Configurações do perfil (e do grupo), sem conta conectada, o botão "Conectar minha conta" aparece no centro, verde como "Ativar 2FA"; tocar continua levando ao Melhor Envio |
| `[ ]` | "Conferido" com foto (2026-12-22, conserto): em Vendas, num pedido separado, tocar em "Conferido", tirar a foto, tocar em "É esta, usar" — a janela "Confirmar etapa?" continua aberta com a foto aparecendo; "Sim, confirmar" marca a etapa e a foto aparece no pedido para os dois lados |
| `[ ]` | Produção em anúncio de grupo (2026-12-22, conserto): na lente do grupo, em Nossas produções, adicionar produção (com foto) a um anúncio aprovado — a tela recarrega e rola até o card do anúncio, que mostra a produção nova e o aviso "aguardando aprovação do grupo para voltar ao Mercado"; depois de aprovar de novo na aba Aprovar o aviso some |
| `[ ]` | Botões de período (2026-12-22): em Finanças, Repasses, Minhas compras, Vendas, Histórico de entregas, Produção e Visitas da vitrine, "Hoje / 7 dias / 30 dias / Tudo" aparecem com letra maior, os quatro numa linha só, e o escolhido fica com contorno e filete de cima verdes (âmbar na lente do grupo), como a aba ativa do menu |
| `[ ]` | Filtros de pessoa em Nossas produções (2026-12-22): na lente do grupo, "Quem cadastrou" e "De quem é" aparecem um embaixo do outro, no centro, com espaço entre eles, letra mono e contorno cinza; escolher uma pessoa continua filtrando os cards |
| `[ ]` | Filtro "Quem cadastrou" (2026-12-22, conserto): em Nossas produções, escolher uma pessoa deixa só os cards de anúncio que ela publicou (ou cujo produto ela cadastrou) e os cards de produto dela; limpar o filtro traz todos de volta |
| `[ ]` | Nota fiscal atrasada (D178, 2026-12-27): com uma conta que deve nota, marcar como entregue em mãos um pedido sem nota. Na hora, a moderação não recebe nada. Sete dias depois, por volta das 9h, chega "Nota fiscal não cadastrada" no sino, no celular e por e-mail; tocar abre a aba Notas fiscais, com a pessoa ou o grupo, quantas entregas e "Revogar autorização". Cadastrar a nota no pedido tira a linha da lista |
| `[ ]` | Tarifa do banco nas Finanças (2026-12-22): com uma conta de banco ligada e `PIX_BANCO_<n>_TARIFA_PERCENTUAL` preenchida, um pedido pago e confirmado pelo banco aparece em Finanças (lente do grupo, visão Frete) no card "Tarifa do banco (estimada)": recebido, tarifa (1,19% do Pix) e líquido; "ver pedidos" lista o pedido; comparar com o extrato do banco; pedido pago com comprovante não entra |
| `[ ]` | Tela de Termos (2026-12-22): conta nova, na tela de aceite, sem título e sem borda em volta dos botões, aparecem só os dois botões dos documentos ("Termos de Uso" e "Política de Privacidade", sem "Ler:" na frente; tocar abre o texto) e o botão de aceitar — sem etiqueta ao lado dos documentos e sem "Meus aceites (histórico)"; não há botão "Sair" na tela, e o ícone de sair do menu do topo funciona dali; o botão de aceitar é azul como os outros e o texto dele cabe no cartão (quebra em duas linhas se precisar); aceitar leva adiante como antes |
| `[ ]` | Revisão de segurança (D162), fotos e comprovantes: enviar foto de produto, foto de produção, logo do grupo, comprovante de Pix, comprovante de gasto e nota fiscal continua funcionando (todos esses envios mudaram o jeito de levar a sessão) |
| `[ ]` | Revisão de segurança (D162), membros do grupo: na lista de membros, um convite ainda não aceito aparece sem e-mail e sem bio; quem já aceitou aparece como antes |

## Resumo

| # | Jornada | Persona | Estado |
|---|---|---|---|
| A1 | Entrar pela primeira vez | qualquer pessoa | `[x]` 2026-11-24: refeita do zero com conta nova, aprovada. + trecho novo de 26/11 (produto vai para o carrinho) |
| A2 | Entrar com Google | qualquer pessoa | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada. + trecho novo de 26/11 (produto vai para o carrinho) |
| A3 | Editar o perfil pessoal | qualquer pessoa | `[x]` 2026-12-26: percorrida por ela |
| A4 | Procurar o próprio perfil e compartilhar | vendedora | `[ ]` |
| A5 | Apagar a conta e voltar dentro de 30 dias | qualquer pessoa | `[ ]` |
| A6 | Conta apagada há mais de 30 dias quer os dados de volta (mesmo CPF) | pessoa + moderação | `[ ]` |
| B1 | Comprar | comprador | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada. + trechos novos de 24/11 (nome) e 26/11 (chegar com o produto no carrinho) |
| B2 | Enviar o comprovante e acompanhar o pedido | comprador | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| B3 | Devolver, pedir reembolso, contestar, receber o produto de volta | comprador + vendedora | `[ ]` |
| C1 | Virar vendedora | vendedora avulsa | `[x]` 2026-12-13: percorrida por ela, até a aprovação pela moderação |
| C2 | Cadastrar produto | vendedora | `[ ]` |
| C3 | Receber o comprovante de pagamento | vendedora | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| C4 | Separar o produto | vendedora | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| C5 | Entregar o produto | vendedora | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| C6 | Verificar as próprias vendas | vendedora | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| C7 | Pagar a mensalidade (voltou na D93, 2026-11-18) | vendedora ou quem administra o grupo | `[ ]` |
| D1 | Criar o grupo e atualizar o perfil do grupo | gestora | `[x]` 2026-12-26: percorrida por ela |
| D2 | Adicionar membros e pessoas do grupo | gestora | `[ ]` |
| D3 | Verificar membros e permissões | gestora e membro | `[ ]` |
| D4 | Enviar a identidade para agir pelo grupo | membro | `[x]` 2026-12-20: percorrida por ela |
| D5 | O grupo vira vendedor | gestora + moderação | `[x]` 2026-12-20: percorrida por ela, do pedido de autorização até a moderação autorizar |
| D6 | Anunciar pelo grupo e aprovar o anúncio | membro + aprovadora | `[x]` 2026-12-20: percorrida por ela, até o primeiro produto à venda pelo grupo |
| D7 | Verificar vendas do grupo e vendas próprias | gestora e produtora | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| D8 | Fazer o repasse | financeiro do grupo | `[~]` teste manual anterior à D90; refazer |
| D9 | Mandar o repasse depois de um alerta | financeiro do grupo | `[ ]` |
| D10 | Verificar o repasse recebido | produtora | `[ ]` |
| D11 | Entregar pelo grupo | entregador do grupo | `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada |
| D12 | Começar como pessoa e migrar para o grupo depois de meses | representante + membro + moderação | `[ ]` roteiro e seed prontos (2026-10-24) |
| E1 | Adicionar plantio, colheita ou fabricação | produtora | `[ ]` |
| E2 | Verificar as próprias finanças | produtora | `[~]` 2026-10-29, gastos |
| E3 | Verificar as finanças do grupo | financeiro do grupo | `[~]` 2026-10-14 a 20 |
| E4 | Compartilhar uma planta com o grupo e devolver | produtora | `[ ]` |
| E5 | Olhar o risco ZARC | produtora | `[ ]` |
| E6 | ~~Cadastrar dicas de cultivo~~ | — | removida em 2026-10-12 (D63) |
| F1 | Aceitar que um perfil vire vendedor | moderação | `[x]` 2026-10-08. + trechos novos de 18/11 (pedir documento) e 25/11 (conversa e visita) |
| F2 | Aceitar a identidade (e vincular a conta anterior) | moderação | `[x]` 2026-12-26: percorrida por ela, com o vínculo |
| F3 | As outras moderações | moderação | `[x]` 2026-10-08. Repetir as denúncias com as abas da D178 |
| F4 | Conferir a mensalidade e dar cortesia (voltou na D93, 2026-11-18) | operadora | `[ ]` |
| F5 | Publicar termos e política e viver o reaceite | compliance + qualquer pessoa | `[ ]` |
| F6 | Painel de segurança e unificação de espécies | operadora | `[x]` 2026-10-08 (painel, + aviso novo de 26/11); `[ ]` espécies |
| F7 | Avisos: sino, push e e-mail | qualquer pessoa | `[x]` 2026-12-26: percorrida por ela |
| F8 | Convidar para o teste fechado (nova na D100, 2026-11-25) | moderação + pessoa e grupo convidados | `[x]` 2026-12-20: percorrida por ela |
| F9 | Conta denunciada como criada por um criminoso (nova em 2026-11-25) | moderação + vítima, conta falsa e compradora | `[ ]` |
| F10 | Revogar a venda de um grupo (D178, 2026-12-27) | moderação + grupo que vende e compradora | `[ ]` |

---

## A. Entrada e conta

### A1 — Entrar pela primeira vez
**Quem:** alguém que chegou por um link (Instagram, WhatsApp) sem conta.
**Caminho:** link de um anúncio ou vitrine (`/produto/:id`, `/u/:slug`,
`/g/:slug`) → "Entrar para comprar" → cadastro com e-mail e senha → e-mail de
confirmação → login → captcha → aceite dos Termos e da Política em um clique
(`/termos`) → volta ao destino que a trouxe.
**Conferir:** o destino sobrevive ao login; o e-mail de confirmação chega e o
link funciona no celular; a tela de aceite mostra os dois textos; o rodapé
do login leva às páginas públicas; a senha temporária força a troca.
**Estado:** `[x]` 2026-11-24: refeita do zero com uma conta nova (a de teste
foi apagada do banco antes) e aprovada. Primeira passada em 2026-10-05, do
link ao login (achados: logo morta, redirect perdido, produtos fora da
área), já corrigidos.
**Trecho novo depois da aprovação (2026-11-26, ainda não visto no
celular):** o "Entrar para comprar" saiu das vitrines deslogadas. No lugar
dele, o mesmo controle de quem já entrou: "Comprar + 1", "Remover − 1" e
"Ir para o carrinho". Pôr dois ou três produtos de vitrines diferentes
(Feirinha Top, um perfil, um grupo, a página de um anúncio), um deles com
mais de uma embalagem. "Ir para o carrinho" abre a prévia: conferir a
lista, mudar uma quantidade, tirar um item, tocar "Continuar escolhendo" e
pôr mais um. Fechar e reabrir o navegador: o carrinho continua lá. Em
"Entrar para concluir a compra", a tela de entrada mostra "Seu carrinho tem
N itens guardados"; depois de entrar (ou de criar a conta e aceitar os
Termos), todos os produtos estão no carrinho de verdade, que abre sozinho.
O final da jornada mudou: a pessoa termina no carrinho, não na vitrine.
Conferir também: criar a conta pelo link do e-mail, no mesmo navegador,
ainda leva os produtos ao carrinho; produto sem estoque ou fora da área
avisa por que não entrou; entrar com Google (A2) dá o mesmo resultado.

### A2 — Entrar com Google
**Quem:** pessoa que prefere não criar senha.
**Caminho:** `/login` → "Entrar com o Google" → popup → conta nova criada já
validada, ou conta existente reconhecida pelo e-mail → 2FA se ligado → aceite
dos termos → destino.
**Conferir:** o botão só aparece com `VITE_GOOGLE_CLIENT_ID`; e-mail não
verificado no Google é recusado; conta suspensa é recusada; a pessoa cria
senha depois em Segurança se quiser.
**Trecho novo depois da aprovação (2026-11-26, ainda não visto no
celular):** pôr produtos no carrinho deslogada (ver A1) e entrar com o
Google. O aviso "Seu carrinho tem N itens guardados" aparece na tela de
entrada, e depois do Google os produtos estão no carrinho, que abre sozinho.
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada. O ID do cliente no Google Cloud já existe (ver
`LOGIN_COM_GOOGLE.md`).

### A3 — Editar o perfil pessoal
**Quem:** qualquer pessoa logada.
**Caminho:** `/perfil` → subaba Configurações (a edição mora só ali; "Meu
perfil" é leitura) → nome de exibição e @ → foto → bio, site, gênero,
nascimento → WhatsApp e redes (cada um com público/privado) → endereços e
localização → horários de atendimento → segurança (senha, 2FA, aparelhos,
sessões).
**Conferir:** o padrão de contato é privado; marcar WhatsApp como público
muda a vitrine (pré-venda vai para o WhatsApp); o histórico de @ e de nome
fica; trocar o @ não quebra links antigos; a troca de senha derruba as
outras sessões; todo campo digitado tem botão "Salvar".
**Estado:** `[ ]`

### A4 — Procurar o próprio perfil e compartilhar
**Quem:** vendedora que quer mandar o link para clientes.
**Caminho:** subaba "Meu perfil" (exige @) → "Compartilhar"
→ folha nativa do celular ou copiar → abrir o link no WhatsApp e ver a prévia
(foto com a logo, título, preço) → abrir deslogada.
**Conferir:** o link compartilhado é sempre o público (`/u/@`), nunca o
endereço da aba (corrigido em 2026-11-18); perfil privado gera prévia só
com o @; produto excluído,
pausado ou de vendedora suspensa dá 404; o link abre no app e no navegador.
**Estado:** `[ ]`

### A5 — Apagar a conta e voltar dentro de 30 dias
**Quem:** qualquer pessoa.
**Caminho:** `/perfil` → "Apagar minha conta" → digitar APAGAR → desconectada
→ e-mail com a data → anúncios somem da vitrine → entrar de novo → tela
`/conta-em-exclusao` → "Manter minha conta" → tudo volta.
**Conferir:** nada além de ver, cancelar, baixar dados e sair responde na
carência (API devolve `ACCOUNT_DELETION_PENDING`); pedidos em andamento
seguem; "Baixar meus dados" funciona antes de apagar.
**Conferir (2026-11-26, ainda não visto no celular):** depois que a conta
é apagada de vez (forçar a carência, como na A6), na moderação: o cartão
de "Conhecer quem vende" da pessoa mantém o tipo e o dia das conversas e
visitas, sem a anotação; o convite do teste fechado dela some da aba
Convites, inclusive de "Convites retirados"; uma conta **suspensa** que
tinha pedido o apagamento **não** é apagada pela varredura enquanto durar
a suspensão.
**Estado:** `[ ]`

### A6 — Conta apagada há mais de 30 dias quer os dados de volta
**Quem:** a mesma pessoa, refazendo a conta com o mesmo CPF (D57).
**Caminho:** A5 sem cancelar → forçar a carência (no banco,
`exclusao_solicitada_em` 31 dias atrás, depois
`ContaExclusaoService.executarPendentes()`) → conta nova → cadastro fiscal
com o mesmo CPF (passa, sem vínculo) → enviar documento de identidade →
**moderação**: fila de identidades mostra "bate com conta apagada", aprova,
"Vincular histórico" → **pessoa**: "Conta anterior" em `/perfil` e o bloco
`conta_anterior` em "Baixar meus dados" → **moderação**: "Histórico de
exclusão e recuperação" mostra a trilha.
**Conferir:** antes do vínculo a conta nova não vê nada da antiga; sem
identidade aprovada o vínculo é recusado; duas contas não recuperam a mesma;
o número do CPF não aparece na trilha.
**Estado:** `[ ]`

## B. Comprar

### B1 — Comprar
**Quem:** comprador da região.
**Caminho:** `/mercado` → escolher a cidade → prateleira → produto → carrinho
(vários vendedores) → endereço de entrega → frete (na cidade, retirada,
Correios) → "Finalizar com PIX" → um Pix por vendedor → QR e cópia-e-cola.
**Conferir:** perecível de quem não entrega na cidade sai do carrinho; o
pedido fica no carrinho até o comprovante (D55); reabrir e finalizar devolve
o mesmo Pix; compra em nome de grupo com CNPJ avisa "sem arrependimento".
Desde 2026-11-22 a porta do carrinho pede também o nome de quem ainda não
tem (conta criada por e-mail); o servidor recusa o pedido sem nome.

Desde 2026-11-22 (D96) a porta do carrinho pede também o CPF de quem ainda
não informou, e o pedido mostra "CPF no pedido": conferir no repasse da
jornada.
**Trecho novo depois da aprovação (2026-11-26, ainda não visto no
celular):** começar a compra já com os produtos no carrinho, escolhidos
antes de entrar (A1). Conferir que entraram as quantidades e as embalagens
da prévia, que um produto sem estoque vira aviso em vez de sumir calado,
que dá para mudar a quantidade ali mesmo, e que as
portas do carrinho (cidade, nome, CPF, WhatsApp) aparecem normalmente
para a conta recém-criada.
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### B2 — Enviar o comprovante e acompanhar o pedido
**Quem:** comprador.
**Caminho:** pedido no `/mercado` (aba de compras) → anexar comprovante (foto,
PDF, ou compartilhado do app do banco em `/comprovante-compartilhado`) → sino
e push "comprovante recebido" → vendedora confirma ou marca "Não confere" →
reenviar → 48 h sem novo comprovante cancela → conversa com quem vende pelo
WhatsApp (o chat interno saiu na D59) → linha do tempo até "entregue".
**Conferir:** o comprovante só é visível às partes; a recusa mostra o motivo;
a terceira recusa cancela; o texto dos avisos manda conferir o extrato e
nunca diz "pagamento confirmado"; o código Pix e o QR usados ficam num
bloco fechado acima do comprovante; a nota fiscal, quando anexada, aparece
(a plataforma não exige nota, só avisa, D51).
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### B3 — Devolver, pedir reembolso, contestar, receber o produto de volta
**Quem:** comprador, com a vendedora do outro lado.
**Caminho:** pedido entregue com item não perecível → "Pedir devolução"
dentro de 7 dias → vendedora aceita (ou 3 dias de silêncio aceitam) →
vendedora anexa o comprovante do reembolso → comprador confirma ou "Não
recebi" → 7 dias sem contestação encerra.
O produto de volta (2026-11-19): a vendedora (ou alguém do grupo) busca o
produto na casa de quem desistiu, ou a pessoa traz/posta de volta → no card
da venda, "Registrar que recebi o produto de volta" → foto do produto como
voltou, "volta à venda / não volta" e uma observação → aparece o bloco
"Produto devolvido" no card da venda e no da compra, e uma linha na linha
do tempo → comprador recebe o aviso no sino. Percorrer nas duas ordens:
registrar o produto antes do reembolso e depois dele.
Devolução por item (2026-11-24, D99): em pedido já entregue, "Quero
devolver" abre a lista dos itens → marcar o que volta e, em item com mais
de uma unidade, quantas → o modal mostra o valor a receber de volta →
vendedora vê no card o que volta e quanto reembolsar → aceita com o
comprovante. Percorrer três casos: devolver 1 unidade de um item com 3;
devolver um item inteiro de um pedido com dois itens; devolver tudo.
Conferir da devolução por item: perecível e item "não recebido" aparecem
desligados com o motivo; devolvendo parte, o pedido continua "entregue",
o item ganha a etiqueta "devolvido" nos dois cards, o frete fica com quem
vendeu e "Para onde vai o dinheiro" passa a somar só o que ficou;
devolvendo tudo (de uma vez ou em duas rodadas) o pedido fecha em
"reembolsado" e o frete volta; em venda de grupo, o repasse da produtora
do item devolvido diminui; o resumo do ano mostra o valor em "Devolvido";
antes da entrega não há lista, a desistência é do pedido inteiro.
**Conferir:** perecível não oferece devolução; o reembolso inclui o frete;
"Não recebi" avisa a vendedora e não muda o estado; compra por grupo com
CNPJ não oferece arrependimento.
Do produto de volta: o botão só aparece em pedido que chegou a ser entregue
(quem desistiu antes de receber não tem o que devolver); sem foto não
registra; registra uma vez só e some o botão; o estado do pedido não muda e
o reembolso não fica preso ao registro (o aceite automático de 3 dias
continua valendo); o estoque não volta sozinho, mesmo com "volta à venda":
é preciso repor no anúncio; na lente do grupo, quem gerencia os anúncios ou
a produtora do item consegue registrar, e a linha do tempo diz quem foi.
Ainda não existe na plataforma (fica para depois do lançamento): a coleta
como item de Entregas pendentes, as tentativas de coleta, o repasse de quem
foi buscar e o rastreio da devolução pelos Correios; por enquanto a busca é
combinada pelo WhatsApp.
**Estado:** `[ ]`

## C. Vender como pessoa

### C1 — Virar vendedora
**Quem:** produtora avulsa com conta.
**Caminho:** `/mercado` (aba de vendas) → "Quero vender" → cadastro fiscal
(CPF/CNPJ, IE, MEI) e perfil fiscal derivado → chave Pix → área de entrega e
taxa → documentos para a moderação → espera → aprovação (sino, e-mail) →
anunciar liberado.
Se a moderação pedir um documento que faltou (D95): aviso → "Quero vender"
mostra a mensagem → enviar a foto, com prévia → a solicitação volta à fila.
Com o teste fechado ligado (D100, `MODO_TESTE_FECHADO=true`): quem não foi
convidada vê o aviso de fase de teste no lugar do formulário; a moderação
convida pelo e-mail na aba Convites e o formulário volta a aparecer.
**Conferir:** a tela diz exatamente o que falta; o perfil fiscal explica
quando a lei pede nota (a plataforma não exige, só avisa); a chave Pix é a
própria; o texto "Quanto custa vender" fala da mensalidade e do mês de
teste, sem dizer que é gratuito.
**Estado:** `[ ]` (é a "vendedora do zero" anotada em 2026-10-08).

### C2 — Cadastrar produto
**Quem:** vendedora aprovada.
**Caminho:** `/mercado` → "Novo anúncio" → título, descrição, preço, unidade e
estoque por variante → fotos → perecível, Correios → proveniência (ligar a
plantio/colheita/fabricação, E1) →
publicar → ver o próprio cartão na feirinha → pausar, ajustar estoque,
excluir e recuperar da lixeira.
**Conferir:** a imagem passa pela análise automática; cada ajuste vira
evento no histórico do anúncio; o anúncio aparece só na área de entrega; o
primeiro anúncio publicado começa o mês de teste da mensalidade (C7).
**Estado:** `[ ]`

### C3 — Receber o comprovante de pagamento
**Quem:** vendedora.
**Caminho:** push/sino "comprovante chegou" → pedido → ver o comprovante →
conferir o extrato do banco → "Confirmar pagamento recebido" (reversível) ou
"Não confere" com motivo → opcionalmente bloquear o comprador (D56).
**Conferir:** o aviso não afirma pagamento; a recusa registra e avisa; o
bloqueio cancela só os pendentes daquele par e abre denúncia.
Desde 2026-11-22 (D96) o card da venda mostra "CPF de quem comprou".
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### C4 — Separar o produto
**Quem:** vendedora.
**Caminho:** Minhas Vendas → lista "Para colher e separar" no topo (soma os
itens dos pedidos pagos, por produto e unidade) → pedido pago → "Separado"
→ foto de conferência → "Conferido" → cada passo com autor e data; reverter
com motivo.
**Conferir:** estados fora de ordem são recusados; a foto fica no pedido para
as duas partes; pedido com comprovante sem baixa aparece à parte, como
"aguardando baixa — ainda não colher"; ao marcar "Separado" os itens saem
da lista; os filtros da tela não mudam a lista; o nome do produto abre o
anúncio. Em 2026-11-17 a lista só foi vista nos testes: falta vê-la na tela
com um pedido pago de verdade.
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### C5 — Entregar o produto
**Quem:** vendedora (ou entregador do grupo, D11).
**Caminho:** na cidade: "Entregue" → data de liberação (perecível: na hora;
senão 7 dias). Retirada: comprador busca → "Entregue". Correios: rastreio,
valor pago, recibo de postagem → "Postado". Nota fiscal quando exigida:
chave de 44 dígitos ou arquivo; o aviso não trava (D51). Quando a entrega
não acontece (D92): "Não consegui entregar" com o motivo → o pedido segue
na fila → quem comprou é avisada.
**Conferir:** o frete mostrado é o cobrado; o recibo fica visível ao
comprador; `entregue_sem_nota` fica registrado; a página `/ajuda/nota-fiscal`
explica; o card mostra quantas tentativas de entrega houve e lista todas,
e cada tentativa entra na história do pedido dos dois lados.
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### C6 — Verificar as próprias vendas
**Quem:** vendedora.
**Caminho:** `/mercado` (aba de vendas) → lista por estado → totais → filtro
por período → CSV de operações (quando for o caso).
**Conferir:** vendas pela lente pessoal nunca mostram as do grupo (D7); o
card mostra a data e a hora do pedido; com a mensalidade vencida ou
suspensa aparece o aviso com "Pagar agora" (C7).
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### C7 — Pagar a mensalidade
**Atenção (D104, 2026-11-27):** com o teste fechado ligado ninguém é
cobrado, e esta jornada não tem como ser percorrida: a caixa só diz "sem
cobrança na fase de teste". O servidor de desenvolvimento está com o modo
ligado. Para percorrer C7 e F4 é preciso desligar `MODO_TESTE_FECHADO` e
reiniciar a API; com o modo ligado, o que se confere é só esse aviso.
A assinatura saiu em 2026-11-01 (D78) e a mensalidade voltou em 2026-11-18
(D93), manual: Pix e comprovante, sem provedor de pagamento.
**Quem:** vendedora em nome próprio, ou quem administra um grupo que vende.
Quem só compra não paga; o grupo da própria plataforma é isento.
**Caminho:** publicar o primeiro anúncio → começa o mês de teste → aviso 7
dias antes do vencimento (sino; tocar leva à caixa da Mensalidade) →
Configurações → Mensalidade (da pessoa ou do grupo) → QR e código Pix →
pagar no banco → anexar o comprovante (abre a prévia antes de enviar) →
espera a conferência (F4) → "pagamento confirmado" e mais um mês, contado
do fim do período atual. Recusado: ler o motivo e enviar de novo.
**Conferir:** em dia, o Pix fica escondido e a caixa diz quando volta a
aparecer; vencido, nada muda por 7 dias; depois os anúncios saem da
vitrine e não entram pedidos nem anúncios novos, mas pedidos feitos,
repasses, finanças e dados continuam; comprovante aguardando conferência
segura a suspensão; cada período abre mostrando o comprovante que o pagou;
no grupo, só quem administra vê o aviso e paga.
**Depende de:** os dois valores definidos e a chave Pix do grupo da
plataforma cadastrada (F4). Sem isso ninguém consegue pagar.
**Estado:** `[ ]` (em 2026-11-18 testada pela API e por testes de tela; as
telas não foram abertas no navegador).

## D. Grupo

### D1 — Criar o grupo e atualizar o perfil do grupo
**Quem:** quem vai gerir o coletivo.
**Caminho:** `/grupos` → "Novo grupo" → nome, @ do grupo, foto, bio →
`/grupos/:id` → contatos e endereço → cadastro fiscal do grupo e chave Pix →
dia do repasse (semanal/mensal) → área de entrega e taxa → `/g/:slug` como o
público vê.
**Conferir:** sem dia do repasse o grupo não anuncia; o histórico de nome e @
fica; quem criou não sai do grupo.
**Estado:** `[~]` 2026-10-25: andada até o cadastro fiscal do grupo, que não
salvava (corrigido). Falta fechar do começo ao fim, com `/g/:slug`.

### D2 — Adicionar membros e pessoas do grupo
**Quem:** gestora (`perfil / gerenciar`).
**Caminho:** `/grupos/:id` (membros) → convidar por @ ou e-mail → escolher
grants (produção, produtos, financeiro, entregas, compras) → a pessoa aceita
→ "pessoas do grupo" sem conta (nome e Pix) → vincular uma pessoa a uma
conta depois.
**Conferir:** convite pendente não dá acesso; o convite com
`financeiro / gerenciar` diz o que a pessoa assume; remover uma pessoa exclui
os anúncios em nome dela com auditoria.
**Estado:** `[x]` percorrida em 2026-12-27.

### D3 — Verificar membros e permissões
**Quem:** gestora e um membro comum.
**Caminho:** quadro de membros → o que cada um pode → revogar e conceder →
como membro: abrir uma tela sem grant → painel "quem gerencia" → "Pedir
acesso" → a gestora recebe o aviso.
**Conferir:** nenhum botão aparece sem a permissão; `aprovar` não vem junto
com `gerenciar`; só quem criou concede `perfil / gerenciar`.
**Estado:** `[ ]`

### D4 — Enviar a identidade para agir pelo grupo
**Quem:** membro com algum grant.
**Caminho:** trocar para a lente do grupo → porta fechada (`IdentidadeGate`)
→ enviar foto ou PDF do documento → espera → aprovado (sino) → lente abre.
**Conferir:** o arquivo vai para o cofre privado; rejeição vem com motivo e
permite reenviar.
**Estado:** `[ ]`

### D5 — O grupo vira vendedor
**Quem:** gestora, com a moderação do outro lado (F1).
**Caminho:** pedir autorização de venda do grupo → documentos → moderação
aprova → cadastro fiscal do grupo completo → anunciar pelo grupo liberado.
Com o teste fechado ligado (D100): grupo não convidado vê o aviso de fase
de teste no lugar do botão de solicitar, nas Configurações do grupo; a
moderação convida o grupo pelo endereço dele (F8) e o botão volta.
**Conferir:** quem pede precisa estar identificada; a moderação vê os dados
antes de aprovar; com o teste fechado, o grupo sem convite continua
funcionando para todo o resto.
**Conferir (2026-11-25 e 26, ainda não visto no celular):** antes de
aprovar, o cartão do grupo na moderação mostra "Conhecer quem vende", com
conversa e visita (D102); depois de aprovado, em "Ver histórico", o cartão
tem o botão "Revogar autorização" (a revogação em si é a F10).
**Estado:** `[~]` 2026-10-25 e 26: pedido de autorização feito na jornada
"vender no grupo". Falta a volta inteira com a moderação do outro lado.

### D6 — Anunciar pelo grupo e aprovar o anúncio
**Quem:** membro com `produtos / gerenciar` e outra pessoa com `aprovar`.
**Caminho:** lente do grupo → novo anúncio com "de quem é" (pessoa do grupo)
→ fila de aprovação interna → aprovadora vê e aprova → cartão do grupo na
feirinha → estoque por unidade.
**Conferir:** quem gerencia não aprova o próprio anúncio; grupo com repasse
atrasado não anuncia nem aprova.
**Estado:** `[~]` 2026-10-20 e 26: anunciar pelo grupo com outra pessoa como
produtora (achados: o card mostrava quem publicou; "+ Anunciar produto"
não abria). Falta a aprovação por uma segunda pessoa. O estoque está em
`TESTE_MANUAL_ESTOQUE_DE_GRUPO.md`.

### D7 — Verificar vendas do grupo e vendas próprias
**Quem:** gestora e uma produtora do grupo.
**Caminho:** lente do grupo → Nossas Vendas → "Para colher e separar" com o
dropdown da produtora ("você", cada pessoa, "Todo o grupo") → "Por pessoa"
em Repasses (vendido, quinhão, pago, pendente; o "i" explica as colunas) →
trocar para a lente pessoal → só as vendas próprias.
**Conferir:** a partição é estrita; o quinhão nunca aparece em "Minhas
finanças".
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### D8 — Fazer o repasse
**Quem:** `financeiro / gerenciar`.
**Caminho:** `/repasses` → pendências por pessoa → fechar lote → QR Pix da
pessoa → pagar no banco → anexar comprovante → o lote já conta como pago
(D90, 2026-11-10: a produtora não precisa mais confirmar).
**Conferir:** registrar o pagamento e enviar o comprovante são um passo só;
o lote mostra "pago — comprovante anexado" ou "falta anexar o comprovante";
o código Pix e o QR usados ficam guardados no lote.
**Estado:** `[~]` `TESTE_MANUAL_REPASSES_DE_GRUPO.md`, feito antes da D90:
refazer com a regra nova.

### D9 — Mandar o repasse depois de um alerta
**Quem:** `financeiro / gerenciar`.
**Caminho:** forçar o vencimento no banco → avisos (2 dias antes, no dia, 7
depois) por sino, push e e-mail → clicar no e-mail abre o lote certo → aos 15
dias sem pagamento: aviso a quem paga e a quem espera, e o grupo **continua
vendendo** (D174) → pagar a parcela vencida → a faixa some.
**Conferir:** o "i" da tela de Repasses descreve exatamente os avisos que
saem; o link de descadastro desliga só aquela categoria.
**Estado:** `[ ]`

### D10 — Verificar o repasse recebido
**Quem:** produtora com conta.
**Caminho:** aviso do repasse → Meus repasses → lote → ver o comprovante →
conferir o extrato → se o dinheiro não chegou, "Não recebi / comprovante
inválido" (lote contestado, valor volta a dever). Não é preciso confirmar:
comprovante anexado já é pago (D90).
**Conferir:** o prazo para contestar é de 15 dias a partir do comprovante,
com a data-limite no lote e um aviso 5 dias antes (D91); encerrado, o lote
mostra "prazo para contestar encerrado" e nenhum botão; cada compra mostra
só os itens de quem recebe, com link para a venda; pessoa sem conta não
contesta pelo app; o grupo vê a contestação pela lente.
**Estado:** `[ ]`

### D11 — Entregar pelo grupo
**Quem:** membro com `entrega_local`, `entrega_correios` ou
`entrega_retirada`.
**Caminho:** lente do grupo → pedidos a entregar do tipo que ela pode →
marcar entregue/postado, ou "Não consegui entregar" com o motivo (D92) →
`gerenciar` vê o histórico com totais.
**Conferir:** quando quem tentou entregar não é quem vende, as duas recebem
o aviso da tentativa.
**Estado:** `[x]` 2026-11-24: percorrida no celular, corrigida e aprovada.

### D12 — Começar como pessoa e migrar para o grupo depois de meses
**Quem:** a pessoa que representa um grupo e vendeu em nome próprio por
meses (Rosa), um futuro membro (Tião), o cliente de sempre (Pedro) e a
moderação.
**Caminho:** um ano de vendas, produção e horas como pessoa → criar o grupo
(D1), Pix, fiscal, dia do repasse, autorização de venda (D5) → convidar o
membro (D2) e ele enviar a identidade (D4) → na lente do grupo, "Trazer
minha produção e meus anúncios para o grupo" → ler o plano → migrar →
aprovar os anúncios (D6) → "De quem é" em cada card → vender pelo grupo e
fazer o repasse (D8, D10).
**Conferir:** o plano bate com o que existia; a avulsa não vai; os links
antigos `/u/:slug` e do anúncio que os clientes têm; os dois pedidos em
andamento no dia da migração; o que sobra em Minhas finanças da pessoa
(gastos, horas, R$/h); a avaliação do produto sobrevive; quem gerencia não
aprova o próprio anúncio migrado.
**Estado:** `[ ]` roteiro e dados prontos em
`ROTEIRO_MIGRACAO_PESSOA_PARA_GRUPO.md` (seed `seed-migracao-grupo.ts`,
2026-10-24).

## E. Produção e finanças

### E1 — Adicionar plantio, colheita ou fabricação
**Quem:** produtora (lente pessoal ou do grupo).
**Caminho:** `/plantas` → planta cultivada (espécie do autocomplete, nova ou
anônima; variedade; crioula) ou produto artesanal → atividade (plantio,
colheita, fabricação) com data, quantidade, fotos, origem → filtro de
período → `/atividades/:id`.
**Conferir:** atividade fora do período muda o filtro para "Tudo" com aviso;
ligar a um anúncio a torna pública; horas trabalhadas ficam fora da lente do
grupo.
**Estado:** `[ ]`

### E2 — Verificar as próprias finanças
**Quem:** produtora.
**Caminho:** `/gastos` → gasto preso a uma atividade ou planta → lançamento
manual (espécie, produto, atividade avulsa) → horas e valor-hora → resumo
por período e por espécie → frete dos Correios como card próprio.
**Estado:** `[~]` 2026-10-29: a parte de gastos foi percorrida (saiu o
vínculo de gasto com produção). Falta horas, resumo e frete.

### E3 — Verificar as finanças do grupo
**Quem:** `financeiro / visualizar` e `gerenciar`.
**Caminho:** lente do grupo → "Nossas finanças" → ledger coletivo → quem
gerencia edita qualquer linha; quem visualiza só lê.
**Conferir:** nunca mistura com a lente pessoal; cada anúncio do grupo
aparece com a dona certa ("De quem é"); a prestação de contas mostra só
dinheiro, sem horas (D89).
**Estado:** `[~]` 2026-10-14 a 20: percorrida com achados ("De quem é", um
card por produto, drawer por venda e por gasto). Falta repetir depois da
D89 e com quem só visualiza.

### E4 — Compartilhar uma planta com o grupo e devolver
**Quem:** quem cadastrou a planta.
**Caminho:** `/plantas` → "Compartilhar com grupo" → some da lente pessoal e
aparece na do grupo com o histórico → "Devolver".
**Estado:** `[ ]`

### E5 — Olhar o risco ZARC
**Quem:** produtora.
**Caminho:** `/zarc` → `/o-que-plantar` (lugar e data → culturas na janela)
→ `/risco-zarc-especie` (uma cultura ao longo do ano) → banner no detalhe da
atividade.
**Conferir:** sem chave do LocationIQ tudo degrada para "sem município"; o
app ainda não anexa localização à atividade, então o banner mostra isso.
**Estado:** `[ ]`

### E6 — ~~Cadastrar dicas de cultivo~~
Funcionalidade removida em 2026-10-12 (D63): dicas, revisor botânico,
discussão e o perfil da espécie saíram do sistema.

## F. Operadora

### F1 — Aceitar que um perfil vire vendedor
**Quem:** `moderacao / gerenciar`.
**Caminho:** `/moderacao` → vendedores → documentos → conversar com a
pessoa por WhatsApp (e visitar, quando der) → no cartão, "Registrar
conversa ou visita" → tipo, dia e anotação → Salvar (D102) → aprovar,
rejeitar com motivo ou "Pedir documento" (D95) → a pessoa é avisada →
histórico e CSV.
**Conferir (D102):** o cartão começa com "sem conversa" e "sem visita";
depois de salvar, a marca vira "conversa feita" (chamada de vídeo também
conta) ou "visita feita" e o registro aparece com o dia e quem lançou; o
cartão não some enquanto recarrega; data no futuro é recusada; "tirar"
remove um registro lançado por engano; a aprovação não fica travada sem
registro; a pessoa que pediu não vê nada disso na conta dela; o mesmo
bloco aparece no cartão do grupo (aba Grupos) e é separado do da pessoa.
**Estado:** `[x]` 2026-10-08. O "Pedir documento" é de 2026-11-18 e ainda
não foi percorrido (anda junto com C1). Com o teste fechado ligado (D100),
só chegam à fila os pedidos de quem foi convidado (F8). O registro de
conversa e visita é de 2026-11-25 (D102) e também não foi percorrido.

### F2 — Aceitar a identidade (e vincular a conta anterior)
**Quem:** moderação.
**Caminho:** `/moderacao` → identidades → ver o documento → aprovar ou
rejeitar com motivo → quando houver aviso "bate com conta apagada":
"Vincular histórico" só depois de aprovar → "Histórico de exclusão e
recuperação".
**Estado:** `[x]` 2026-12-26, com o vínculo.

### F3 — As outras moderações
**Quem:** moderação.
**Caminho:** grupos (autorização de venda) → denúncias contra anúncios
(retirar, avisar, improcedente) → denúncias contra pessoas (revogar a venda,
avisar, improcedente) → notas fiscais.
**Conferir:** a D178 (27/12) tirou a suspensão e a quarentena; o roteiro de
golpe está na F9 e o de grupo na F10.
**Estado:** `[x]` 2026-10-08, com as telas antigas. Repetir com as da D178.

### F4 — Conferir a mensalidade e dar cortesia
**Atenção (D104, 2026-11-27):** com o teste fechado ligado a aba mostra o
aviso "Cobrança desligada: fase de teste" e não chega comprovante. Ver a
nota da C7.
Voltou em 2026-11-18 (D93). O painel `/financeiro` não existe mais (D86).
**Quem:** quem tem a permissão de plataforma `mensalidades / gerenciar`
(desde 2026-11-23, D97; antes era `financeiro / gerenciar` no grupo da
plataforma).
**Caminho:** lente pessoal → aba Mensalidades, no topo, ao lado de Moderação
(a aba some sob a lente de qualquer grupo) →
definir os dois valores (pessoa e grupo), com Salvar → fila "para conferir"
→ abrir o comprovante → conferir o extrato → confirmar, ou recusar com o
motivo → o cliente é avisado → "Ver pagamentos" de um cliente (períodos e
comprovantes) → dar cortesia de 1 a 12 meses → as contas: quanto entrou,
quanto foi dispensado, quanto entraria por mês.
**Conferir:** conta comum não enxerga a aba nem as rotas; cada confirmação
vira um ganho no card "Mensalidades" das Finanças do grupo; teste e
cortesia não entram como ganho; a lista de clientes está em ordem
alfabética e tem busca; as filas vêm de 5 em 5.
**Antes de começar:** cadastrar a chave Pix do grupo da plataforma e os
dois valores.
**Estado:** `[ ]`

### F5 — Publicar termos e política e viver o reaceite
**Quem:** `compliance / gerenciar`, depois qualquer pessoa.
**Caminho:** `/admin/termos` → "Carregar texto redigido" → preencher os
colchetes → publicar → outra conta entra e cai em `/termos` → um clique
aceita os dois → `/privacidade` e `/termos-de-uso` mostram a versão
publicada → publicar de novo e ver os 30 dias de tolerância.
**O que há para publicar (2026-11-26):** a versão de 25/11/2026 dos dois
textos. Os Termos mudaram só de data; a Política mudou nos itens 2.1,
3.3, 3.5, 3.11, 3.12, 4.4, 5.6 a 5.9 e 6.3 (o resumo está em
`TERMOS_E_PRIVACIDADE.md`). Conferir na página pública `/privacidade`,
no celular, que os itens novos 3.11, 3.12, 5.8 e 6.3 aparecem e que a
numeração do 5 e do 6 não ficou repetida.
**Estado:** `[ ]`

### F6 — Painel de segurança e unificação de espécies
**Quem:** `seguranca`.
**Caminho:** `/seguranca` (alertas, histórico, logs, dispositivos, IPs,
contestações) → `/admin/plantas` (unificar duplicatas e desfazer).
**Conferir (2026-11-26, ainda não visto no celular):** em Gerenciar
Acessos, o cartão "Bloqueio de conta" explica o bloqueio por minutos e o
permanente (D178); o texto cabe na tela do celular sem empurrar a tabela.
**Estado:** `[x]` 2026-10-08 para o painel; `[ ]` para espécies.

### F7 — Avisos: sino, push e e-mail
**Quem:** qualquer pessoa, nas duas lentes.
**Caminho:** "Ativar avisos" → push chega com o app fechado (silêncio 21h às
7h) → toque abre a tela certa na lente certa → e-mail de aviso com link de
descadastro (`/avisos/descadastrar`) → sino continua.
**Avisos novos (D178, ainda não vistos no celular):** "A conta de quem
vendeu seu pedido foi bloqueada", para quem já pagou, e "Nota fiscal não
cadastrada", para a moderação. Conferir o sino e o push, e se o toque abre
o lugar certo. São disparados dentro da F9 e da regra dos 7 dias.
**Estado:** `[ ]`

### F8 — Convidar para o teste fechado
**Quem:** `moderacao / gerenciar`, com uma pessoa e um grupo do outro lado.
Nova na D100 (2026-11-25).
**Preparar:** ligar `MODO_TESTE_FECHADO=true` no `API/.env.docker` e recriar
o container (`docker compose up -d server`).
**Caminho:** conta sem convite → "Quero vender" mostra o aviso de fase de
teste; em Configurações do perfil o interruptor de vendedor fica travado,
com o mesmo aviso → `/moderacao` → aba Convites → convidar a pessoa pelo
e-mail → a conta recarrega e o formulário aparece → segue a C1 até a
aprovação. Para o grupo: Configurações do grupo mostram o aviso → convidar
o grupo pelo endereço (o que vem depois de `/g/`) → o botão de solicitar
aparece → segue a D5. Por fim, tirar um convite e ver a porta fechar.
Tirar também o convite de um e-mail que ainda não criou conta.
**Conferir:** a aba diz se o modo está ligado ou desligado no servidor; dá
para convidar um e-mail que ainda não tem conta ("ainda não criou a
conta") e ele passa a "já tem conta" depois do cadastro; e-mail com
maiúsculas casa com a conta; grupo que não existe é recusado com mensagem
clara; quem não foi convidado compra e cria grupo normalmente; quem já
estava aprovado ou com pedido em análise não é afetado; tirar o convite
não revoga uma aprovação; quem anuncia por um grupo convidado precisa do
próprio convite de pessoa; com a variável desligada, tudo volta a aparecer
para todo mundo.
**Conferir (2026-11-26, ainda não visto no celular):** o convite retirado
de quem tem conta, ou de um grupo, desce para "Convites retirados", com
quem convidou, quem tirou e as duas datas; o de quem ainda não criou a
conta some de vez (o e-mail é apagado) e o aviso do botão diz isso;
convidar de novo quem está em "retirados" funciona e a linha antiga
continua no histórico.
**Estado:** `[ ]`

### F9 — Conta denunciada como criada por um criminoso
**Quem:** `moderacao / gerenciar`, com três papéis do outro lado: a conta
"falsa" (uma conta de teste que vende), uma compradora com pedido pago e
a "vítima", que fala de fora do sistema. Nova em 2026-11-25. O
procedimento completo da operadora (o que pedir, o que nunca fazer, os
modelos de resposta) fica fora do repositório público.
**A regra:** não acreditar em nenhum dos dois lados de início. Primeiro
revogar a venda (a pessoa ainda entra e pode responder), guardar, conferir;
só bloquear para sempre se o golpe se confirmar.
**Preparar:** uma conta de teste aprovada como vendedora, com perfil
público, um anúncio no ar e chave Pix; outra conta que compra dela e
deixa um pedido pago e ainda não entregue; a conta "falsa" aberta em um
segundo aparelho ou navegador.
**Caminho:** chega a reclamação ("usaram meus dados nesta conta") →
anotar data, canal e o endereço do perfil → `/moderacao` → Usuários
vendedores → "Ver histórico" → achar a pessoa → "Revogar autorização" →
motivo neutro ("venda interrompida para verificação de identidade") →
abrir o link do anúncio em janela anônima → na conta compradora, ver o
pedido cancelado → conferir o documento da "vítima" com o cadastro →
decidir: não confirmado, "Reverter revogação"; confirmado, `/seguranca` →
Gerenciar Acessos → "Bloqueio de conta" → bloquear com ∞ → no segundo
aparelho a conta cai e não entra mais → responder → só depois do prazo de
guarda, apagar a conta.
**Segunda volta, conta invadida:** a dona ainda tem o e-mail do cadastro
→ redefine a senha por ele → as outras sessões caem → ela confere chave
Pix, telefone e anúncios.
**Conferir (D178):** a revogação tira os anúncios da vitrine e cancela o
pedido sem pagamento; o pago e o que tem comprovante enviado continuam, e a
conta "falsa" ainda entra. O bloqueio com ∞ derruba a sessão na hora, vale
para senha e Google, cancela o que não foi pago e avisa quem já pagou. Os
avisos dizem só o fato e pedem para guardar o comprovante: nada de golpe,
boletim, devolução nem "não nos responsabilizamos". Venda feita pelo grupo
não é tocada. Reverter a revogação deixa a pessoa publicar de novo, mas não
desfaz os cancelamentos.
**Estado:** `[ ]`

### F10 — Revogar a venda de um grupo
**Quem:** `moderacao / gerenciar`, com um grupo que vende e uma compradora
do outro lado. Era "suspender um grupo" até a D178 (2026-12-27).
**Preparar:** um grupo aprovado para vender, com um anúncio no ar; uma
compradora com dois pedidos nesse grupo, um só feito e outro já pago.
**Caminho:** `/moderacao` → Grupos vendedores → "Ver histórico" → "Revogar
autorização" → ler o que vai acontecer → motivo → "Revogar". Ver os dois
pedidos na conta compradora. Depois, "Reverter revogação".
**Conferir:** o anúncio some; o pedido sem pagamento é cancelado, com aviso;
o pago continua e o grupo entrega; quem pediu a autorização recebe o motivo;
as contas das integrantes e a página do grupo não mudam; depois de reverter,
o grupo reativa os anúncios e o cancelado continua cancelado.
**Estado:** `[ ]`
