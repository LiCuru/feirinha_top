# Política de Uso de Conhecimento Tradicional

> Revisado em 2026-09-10: corrigidos o modo como a categoria CTA é bloqueada (não exibida + rejeitada no servidor), o modelo de monetização (assinatura, não comissão), a inexistência de revisão prévia/flag automática para espécies nativas e o estado das fases da estratégia.

**Plataforma:** Feirinha da Esquina (Feirinha de Sementes)
**Última atualização:** 2026-06-06
**Status:** Documento de posição da plataforma. Compromisso operacional e jurídico.

---

## Por que este documento existe

A Feirinha da Esquina é uma plataforma colaborativa em que pessoas compartilham observações e conhecimentos sobre o cultivo de plantas. Boa parte deste conhecimento é experiência pessoal individual e não traz risco regulatório. Uma parte, porém, pode tocar em **conhecimentos tradicionais associados ao patrimônio genético** brasileiro — saberes desenvolvidos e mantidos por povos indígenas, comunidades quilombolas, ribeirinhos, e agricultores tradicionais.

A **Lei nº 13.123/2015 (Marco Legal da Biodiversidade)** e o **Decreto nº 8.772/2016** regulam o acesso a estes conhecimentos. Esta política descreve o compromisso da plataforma em respeitar essa legislação e os direitos dessas comunidades, **antes** de aceitar qualquer contribuição que entre em sua jurisdição.

A política aqui descrita é vinculante para o operador da plataforma e foi construída para ser sustentada por uma equipe pequena.

---

## 1. Taxonomia de Contribuições

Toda contribuição feita à base de conhecimento botânico é classificada em uma de três categorias na hora da submissão. A categoria determina o tratamento legal e operacional da contribuição.

### 1.1. Experiência Pessoal (`experiencia_pessoal`)

Observação individual do próprio contribuidor. *"Plantei tomate em setembro no meu quintal em São Paulo e funcionou."*

- **Posição legal:** fora do escopo do Marco Legal da Biodiversidade. Tratada como observação pessoal protegida pela liberdade de expressão.
- **Default na interface:** esta é a categoria padrão e cobre a maior parte das contribuições esperadas.
- **Compromissos do contribuidor:** declarar que a contribuição é sua observação pessoal; respeitar a Lei nº 13.123/2015; não publicar como pessoal um conhecimento que pertence a uma comunidade tradicional identificável.

### 1.2. Fonte Publicada (`fonte_publicada`)

Citação de fonte pública (literatura agronômica, ZARC/MAPA, EMBRAPA, livros didáticos, artigos científicos). *"A EMBRAPA recomenda plantar X em Y."*

- **Posição legal:** fora do escopo do Marco Legal. Conhecimento em domínio público.
- **Requisito:** campo de citação obrigatório no momento da submissão. Sem citação, a contribuição é rejeitada.
- **Compromissos do contribuidor:** citar a fonte de forma identificável; não fabricar citações; reconhecer que a contribuição pode ser verificada contra a fonte original.

### 1.3. Conhecimento Tradicional Associado (`conhecimento_tradicional`)

Saber desenvolvido por uma comunidade tradicional identificável — indígena, quilombola, ribeirinha, ou agricultor tradicional reconhecido — sobre uso, cultivo, manejo, ou propriedades de plantas nativas.

- **Posição legal:** dentro do escopo do Marco Legal da Biodiversidade. Sujeito à exigência de **Consentimento Prévio Informado (PIC)** e às demais disposições da Lei nº 13.123/2015.
- **Estado na plataforma: a categoria não é suportada.** A plataforma **não aceita** contribuições nesta categoria, e essa posição não tem data de revisão. A opção **não é exibida** na interface (só as duas categorias suportadas aparecem no formulário de dicas de cultivo) e o servidor rejeita o valor `conhecimento_tradicional` mesmo que enviado direto pela API (`EspecieProfileService.parseTaxonomy`).
- **Razão da não-suportação:** verificar um PIC com seriedade exige (a) avaliar a representatividade da comunidade signatária, (b) confirmar que a assembleia ou processo de consentimento ocorreu e (c) confirmar que o escopo da contribuição está coberto pelo consentimento. Nenhuma dessas verificações pode ser feita pela plataforma com a infraestrutura institucional que ela tem. Aceitar contribuições CTA sem essa capacidade significaria fornecer uma vitrine para apropriação indevida de conhecimento tradicional sob aparência de conformidade — o oposto do que o Marco Legal pretende.
- **O que isto não significa:** o platform **não nega** que comunidades tradicionais tenham o direito de publicar e atribuir seu conhecimento. Significa apenas que **este canal específico** (a Feirinha da Esquina) **não é o canal apropriado** para essa publicação. Comunidades que desejem divulgar seu conhecimento têm canais melhores — publicação acadêmica, EMBRAPA, sites próprios da comunidade, parcerias formais com universidades e ONGs especializadas em direito ambiental.
- **Denúncia de conhecimento tradicional mal classificado:** se você encontrar na plataforma uma contribuição rotulada como `experiencia_pessoal` ou `fonte_publicada` que na verdade reproduz conhecimento de uma comunidade tradicional identificável sem o consentimento dela, use o canal de contato descrito na seção 6 desta política. A plataforma se compromete a tratar essas denúncias com seriedade dentro do prazo de 7 dias.

---

## 2. Compromisso da plataforma em relação ao CTA

A plataforma adota os seguintes compromissos vinculantes em relação a conhecimento tradicional associado:

### 2.1. Não comercialização da base de dados

A plataforma **não vende acesso à base de dados de contribuições botânicas**. A plataforma não licencia esta base para uso comercial por terceiros. A plataforma não treina modelos de inteligência artificial públicos sobre esta base sem licença explícita. A monetização da Feirinha da Esquina ocorre exclusivamente através do mercado de produtos (Mercado — pelo plano de assinatura de vendedores e grupos definido em 2026-08, não por comissão), nunca através da exploração comercial do conhecimento botânico contribuído.

Este compromisso é incondicional. Mesmo se a categoria de conhecimento tradicional vier a ser habilitada, a base de dados continuará protegida de exploração comercial.

### 2.2. Atribuição

Toda contribuição é atribuída publicamente ao seu contribuidor pelo nome de usuário (ou pseudônimo configurado), exceto quando o contribuidor solicita anonimização explícita. Para contribuições da categoria `conhecimento_tradicional` (quando habilitada), a atribuição inclui obrigatoriamente o nome da **comunidade tradicional** de origem.

### 2.3. Direito de remoção (takedown)

Qualquer comunidade tradicional que tenha sido nomeada como fonte de uma contribuição, ou que tenha conhecimento sobre o tema da contribuição e demonstre legitimidade para agir em seu próprio nome, pode solicitar a remoção da contribuição. O pedido pode ser enviado:

- Pela interface da plataforma (quando a categoria CTA estiver habilitada e a comunidade estiver registrada).
- Por e-mail para o endereço de contato da plataforma, descrito nos Termos de Uso.
- Por qualquer outro meio que documente a identidade do solicitante e a contribuição em questão.

**Compromisso de SLA:** pedidos de remoção são revisados e respondidos em até **7 (sete) dias corridos** a partir do recebimento. Quando o pedido vem de uma comunidade tradicional verificável, a remoção é a resposta padrão; a permanência só ocorre por meio de diálogo explícito entre a plataforma e a comunidade que demonstrou interesse.

### 2.4. Não retenção pós-remoção

Quando uma contribuição é removida a pedido de uma comunidade tradicional, ela é **excluída** da base de dados em produção. Não permanece como dado "soft-deleted" acessível ao operador. Os backups de banco em ciclo natural de rotação serão sobrescritos pela retenção padrão. A plataforma não mantém cópias da contribuição removida fora deste ciclo.

### 2.5. Engajamento com o CGEN

A plataforma se compromete a **engajar proativamente** com o **Conselho de Gestão do Patrimônio Genético (CGEN)** antes de habilitar a categoria `conhecimento_tradicional`. O resultado deste engajamento é documentado no histórico de versões deste documento.

Se em algum momento o operador tomar conhecimento de que a plataforma está em desacordo com a interpretação do CGEN sobre o Marco Legal, a plataforma adota a interpretação do regulador como referência operacional.

### 2.6. Plantas exóticas e nativas

A maior parte das espécies cultivadas no Brasil são exóticas (tomate, alface, manjericão, café arábica, banana, milho, feijão, etc.). O acesso a essas espécies não está sujeito ao Marco Legal da Biodiversidade. Contribuições sobre o cultivo destas espécies são, por padrão, tratadas como `experiencia_pessoal` ou `fonte_publicada` sem necessidade de análise adicional.

Para espécies nativas brasileiras (mandioca, urucum, açaí, mate, plantas medicinais nativas, sementes crioulas de origem nativa), a plataforma adota tratamento mais conservador: contribuições que tocam em uso medicinal, propriedades agroecológicas específicas, ou conhecimentos de manejo associados a estas espécies merecem atenção redobrada. Hoje não existe sinalização automática nem revisão prévia: as dicas de cultivo são publicadas de imediato e o tratamento é posterior — por denúncia (seção 6), pela remoção feita pela operadora e, nas discussões botânicas, pela remoção de mensagens por quem tem a funcionalidade `moderacao`.

---

## 3. O que a plataforma não promete

Para ser direta sobre os limites desta política:

- A plataforma **não é** uma entidade certificada pelo CGEN para acesso a patrimônio genético ou conhecimento tradicional associado para fins de pesquisa ou bioprospecção.
- A plataforma **não substitui** a consulta a um advogado especializado em direito ambiental e biodiversidade para usuários, comunidades, pesquisadores, ou empresas que pretendam usar conhecimento da base para fins regulados.
- A plataforma **não tem capacidade** de identificar automaticamente quando uma contribuição classificada como `experiencia_pessoal` na verdade reproduz conhecimento tradicional de uma comunidade identificável sem o consentimento dela. Esta detecção depende de denúncia humana, e a plataforma se compromete a tratar denúncias deste tipo com seriedade.
- A plataforma **não garante** que uma comunidade tradicional que solicite a remoção de uma contribuição receberá compensação financeira. A política de não-comercialização da base (2.1) torna esta questão menos premente, mas não a substitui caso a legislação venha a exigir repartição de benefícios em algum cenário específico.

---

## 4. Como esta política se relaciona com o resto do sistema

- **Termos de Uso** (`API/banco_de_dados/termos_de_uso.md`): contém as cláusulas vinculantes para os usuários, derivadas desta política. O documento de termos é o que o usuário aceita; este documento explica o porquê.
- **Política de Privacidade** (`API/banco_de_dados/politica_de_privacidade.md`): contém a aplicação da LGPD e do Marco Legal aos dados pessoais. Inclui referência a esta política para tudo que toca em conhecimento tradicional.
- **Estratégia de Implementação** (`API/docs/CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md`): descreve o roadmap técnico original (documento histórico). As Fases 0–6 foram implementadas — e, em 2026-07-14, a coleção botânica ampla foi reduzida a *dicas de cultivo* + *discussão botânica* + revisor credenciado (`revisor_botanico`); a Fase 7 (habilitação do CTA) foi construída e depois **abandonada em definitivo**, e não será retomada até que esta política seja revisada e expandida.

---

## 5. Versionamento

Mudanças significativas a este documento são versionadas no histórico do repositório. O usuário pode solicitar via Termos de Uso o histórico das alterações relevantes.

A próxima revisão obrigatória deste documento ocorrerá:
- Antes da habilitação da categoria `conhecimento_tradicional`, **ou**
- Quando o CGEN emitir nova interpretação relevante, **ou**
- Em 12 meses a partir da data desta versão, o que ocorrer primeiro.

---

## 6. Contato

Para dúvidas, denúncias relativas a uso de conhecimento tradicional, pedidos de remoção, ou comunicações de comunidades tradicionais, o canal de contato é o endereço de e-mail descrito na seção de contato da Política de Privacidade da plataforma.

A plataforma se compromete a responder mensagens deste canal em até **7 dias corridos**.
