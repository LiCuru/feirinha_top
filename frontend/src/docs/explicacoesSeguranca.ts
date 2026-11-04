/**
 * Explicações didáticas das razões de atividade suspeita e dos tipos de ação
 * automática, para o painel de segurança. Abrem ao clicar na razão (Logs de
 * atividades suspeitas, Log de ação automática) e no tipo de ação.
 *
 * Fonte dos critérios: API/src/services/security/threatDetection (detectores,
 * AutoActionStrategy) e suspiciousActivityAutoActionService. Se um limite
 * mudar lá, atualize aqui — o texto é o que a pessoa que opera o painel lê.
 */

export interface ExplicacaoRazao {
  titulo: string;
  /** O que o sinal significa, em linguagem simples. */
  oQueE: string;
  /** O gatilho exato no código (limites, janela de tempo). */
  comoDetecta: string;
  /** Pontuação de risco (0–10) que o detector atribui. */
  risco: string;
  /** O que o sistema faz sozinho e o que cabe à pessoa decidir. */
  oQueFazer: string;
  /** Quando NÃO é ataque: situações legítimas que também disparam o sinal. */
  falsoPositivo?: string;
}

export interface ExplicacaoAcao {
  titulo: string;
  oQueFaz: string;
  duracao: string;
  comoReverter: string;
  /** Quando a estratégia escolhe esta ação. */
  quandoAcontece: string;
}

export const RAZOES: Record<string, ExplicacaoRazao> = {
  concurrent_session_anomaly: {
    titulo: 'Sessões simultâneas de redes diferentes',
    oQueE: 'A mesma conta está logada ao mesmo tempo a partir de redes distintas. Pode ser a pessoa no celular (4G) e no computador (casa), mas também pode ser alguém usando uma senha vazada enquanto o dono segue conectado.',
    comoDetecta: 'Avaliado só quando uma sessão NASCE (login ou 2FA concluído). Conta as sessões ativas da conta (não revogadas, não expiradas e usadas nos últimos 7 dias — variável SESSION_INACTIVITY_DAYS; uma sessão abandonada num navegador que nunca mais abriu o site não conta) e agrupa por faixa de rede: rede privada/LAN/Docker vira uma só ("local"), IPv4 por /16, IPv6 por /32. Dispara com 3 ou mais faixas diferentes (variável CONCURRENT_SESSION_MIN_NETWORKS, mínimo 2).',
    risco: '7 (alto).',
    oQueFazer: 'Ação automática: pedir verificação adicional (sinal passivo, não derruba ninguém). O alerta mostra cada sessão aberta com IP, localidade e aparelho, e o botão "Atividade" abre os Logs de Atividade filtrados só por aquela sessão (o que ela leu, criou e alterou; gravado desde 03/11/2026). Se os aparelhos e lugares fazem sentido para a pessoa, revise e siga. Se há uma sessão de lugar estranho, veja o que ela fez, revogue as sessões e avise a pessoa para trocar a senha.',
    falsoPositivo: 'Pessoa que troca de Wi-Fi para 4G sem deslogar, ou que usa o app em casa, no trabalho e no celular. Por isso o limiar é 3 redes, não 2.',
  },
  bot_detected: {
    titulo: 'Robô ou automação detectada',
    oQueE: 'O programa que fez a requisição se apresentou como ferramenta automática (curl, python-requests, scanner, crawler), não como um navegador de pessoa.',
    comoDetecta: 'O User-Agent bate com a lista de padrões de bot (BOT_PATTERNS) no BehaviorThreatDetector. User-Agent apenas estranho (sem ser bot declarado) cai em suspicious_user_agent, risco 5.',
    risco: '6 (médio).',
    oQueFazer: 'Ação automática: exigir captcha. Robôs de busca legítimos (Google) só leem páginas públicas e não precisam logar; qualquer bot em rota autenticada merece olhar o que ele tentou acessar (aba Logs de atividade, filtrando pelo aparelho).',
    falsoPositivo: 'Monitor de disponibilidade seu, script de teste, ou leitor de feed. Se for seu, adicione o User-Agent à lista de permitidos em vez de revisar um a um.',
  },
  suspicious_user_agent: {
    titulo: 'User-Agent suspeito',
    oQueE: 'A identificação do navegador veio vazia, malformada ou com padrão típico de ferramenta de ataque, sem ser um bot declarado.',
    comoDetecta: 'SUSPICIOUS_UA_PATTERNS no BehaviorThreatDetector.',
    risco: '5 (médio).',
    oQueFazer: 'Normalmente só registrar. Vale olhar o aparelho se vier junto com tentativas de login falhas.',
  },
  brute_force_pattern_detected: {
    titulo: 'Padrão de força bruta (início)',
    oQueE: 'Várias tentativas de login erradas vindas do mesmo aparelho em pouco tempo. Alguém está chutando senhas, ou a pessoa esqueceu a senha de vez.',
    comoDetecta: '5 ou mais logins falhos do aparelho nos últimos 15 minutos (AttackPatternDetector).',
    risco: '6.',
    oQueFazer: 'Ação automática: limitar a taxa de requisições (rate limit) por 15 minutos. Se continuar, escala para brute_force_attack.',
    falsoPositivo: 'Pessoa tentando lembrar a senha. O rate limit só a atrasa; ela pode usar "esqueci minha senha".',
  },
  brute_force_attack: {
    titulo: 'Ataque de força bruta',
    oQueE: 'Volume de tentativas de login erradas que já não é esquecimento: alguém está testando senhas sistematicamente contra uma conta.',
    comoDetecta: '10 ou mais logins falhos do aparelho em 15 minutos. Também usado para IPs da lista estática de faixas maliciosas (risco 9).',
    risco: '8 (alto); 9 se o IP está em faixa maliciosa conhecida.',
    oQueFazer: 'Ação automática: bloqueio temporário do IP (4 horas em risco 7–8; 24 horas em risco 9). Confira se a conta alvo tem 2FA ligado; se não tem, avise a pessoa.',
  },
  brute_force_critical: {
    titulo: 'Força bruta crítica',
    oQueE: 'Ataque de senha em volume alto e sustentado.',
    comoDetecta: '15 ou mais logins falhos do aparelho em 15 minutos.',
    risco: '10 (crítico).',
    oQueFazer: 'Ação automática: travar a conta alvo por 24 horas (account_locked). Depois, o dono precisa redefinir a senha. Verifique se outras contas receberam o mesmo ataque (credential_stuffing ou password_spray).',
  },
  credential_stuffing: {
    titulo: 'Credential stuffing (senhas vazadas em lote)',
    oQueE: 'Alguém testa pares de e-mail e senha vazados de outros sites, um atrás do outro, para ver quais funcionam aqui. Diferente da força bruta, cada e-mail recebe poucas tentativas.',
    comoDetecta: '10 ou mais tentativas falhas do aparelho com 5 ou mais e-mails distintos.',
    risco: '9 (crítico).',
    oQueFazer: 'Ação automática: colocar o aparelho na lista proibida (device_blacklisted). Veja quais e-mails foram testados: os que existem na base merecem aviso para trocar senha e ligar 2FA.',
  },
  password_spray_attack: {
    titulo: 'Password spray (uma senha, muitas contas)',
    oQueE: 'O inverso da força bruta: uma senha comum ("123456") testada contra muitas contas, para não disparar o bloqueio por conta.',
    comoDetecta: '10 ou mais tentativas com 5 ou mais usuários distintos.',
    risco: '8 (alto).',
    oQueFazer: 'Ação automática: bloqueio temporário do IP (4 horas). Considere obrigar senhas fortes se muitas contas caíram.',
  },
  account_enumeration: {
    titulo: 'Enumeração de contas',
    oQueE: 'Alguém testa e-mails para descobrir quais têm conta aqui, olhando a diferença de resposta entre "senha errada" e "usuário não existe". É preparação para outro ataque.',
    comoDetecta: '5 ou mais respostas user_not_found para o mesmo aparelho em 30 minutos.',
    risco: '4 (baixo).',
    oQueFazer: 'Ação automática: sinal passivo (account_enumeration_blocked). O login já responde igual para os dois casos, então o dano é pequeno; registre e observe o aparelho.',
  },
  '2fa_bypass_attempt': {
    titulo: 'Tentativa de burlar o 2FA',
    oQueE: 'Códigos de segundo fator errados em sequência. A senha provavelmente já está com o atacante; o 2FA é a última barreira.',
    comoDetecta: '5 ou mais códigos 2FA falhos para a conta em 15 minutos.',
    risco: '7 (alto).',
    oQueFazer: 'Ação automática: rate limit por 15 minutos. Avise o dono da conta para trocar a senha: alguém já passou da primeira porta.',
    falsoPositivo: 'Relógio do celular atrasado (código TOTP sempre "errado"). Oriente a sincronizar a hora.',
  },
  '2fa_backup_code_brute_force': {
    titulo: 'Força bruta nos códigos de backup do 2FA',
    oQueE: 'Volume alto de códigos de segundo fator errados: chute sistemático nos códigos de recuperação.',
    comoDetecta: '10 ou mais códigos 2FA falhos em 15 minutos.',
    risco: '9 (crítico).',
    oQueFazer: 'Ação automática: travar a conta por 24 horas. Gere códigos de backup novos para a pessoa depois de confirmar a identidade.',
  },
  '2fa_recovery_abuse': {
    titulo: 'Abuso da recuperação de 2FA',
    oQueE: 'Tentativas repetidas de usar o fluxo "perdi meu 2FA", que é o caminho mais fraco para entrar numa conta protegida.',
    comoDetecta: '3 ou mais verificações de recuperação falhas em 1 hora.',
    risco: '9 (crítico).',
    oQueFazer: 'Ação automática: travar a conta por 24 horas. Só reative a recuperação depois de falar com a pessoa por outro canal.',
  },
  password_reset_abuse: {
    titulo: 'Abuso de redefinição de senha',
    oQueE: 'Pedidos repetidos de "esqueci minha senha", seja para inundar a caixa de e-mail de alguém, seja para tentar adivinhar o token.',
    comoDetecta: 'Razão declarada no código; hoje nenhum detector a emite. O rate limit da rota de reset já segura o volume.',
    risco: '5–7.',
    oQueFazer: 'Se aparecer, veja a aba de tentativas de reset filtrando pelo e-mail.',
  },
  account_takeover_indicator: {
    titulo: 'Indício de conta tomada',
    oQueE: 'Logo após um login, aconteceram coisas que um invasor faz para se fixar na conta: trocar a senha, desligar o 2FA, entrar de um aparelho que já tinha sido proibido.',
    comoDetecta: '2 ou mais indicadores em 5 minutos após o login: troca de senha (que não seja senha temporária de admin), 2FA desligado pela própria conta, login de aparelho antes proibido.',
    risco: '9 (crítico).',
    oQueFazer: 'Ação automática: revogar a sessão (se houver) ou travar a conta. Fale com o dono por um canal fora do sistema antes de liberar.',
  },
  geolocation_anomaly: {
    titulo: 'Anomalia de localização',
    oQueE: 'O login veio de um país diferente dos logins recentes da pessoa.',
    comoDetecta: 'País do IP (tabela estática IP_LOCATION_MAP) diferente do país dos logins das últimas 24 horas.',
    risco: '6 (médio).',
    oQueFazer: 'Sinal para o operador. Viagem é comum; combine com outros sinais (horário, aparelho novo) antes de agir.',
    falsoPositivo: 'VPN corporativa, operadora que roteia pelo exterior, ou viagem de verdade.',
  },
  impossible_travel: {
    titulo: 'Viagem impossível',
    oQueE: 'Dois logins da mesma conta em lugares tão distantes, em tão pouco tempo, que ninguém poderia ter se deslocado entre eles. Quase sempre são duas pessoas (ou uma pessoa e uma VPN).',
    comoDetecta: 'Mais de 1.000 km em menos de 60 minutos, ou mais de 5.000 km em menos de 6 horas, pela geolocalização dos IPs.',
    risco: '8 (alto).',
    oQueFazer: 'Ação automática: revogar a sessão se houver; senão, verificação adicional. Confirme com a pessoa qual dos dois lugares é ela.',
    falsoPositivo: 'VPN ligada e desligada entre os dois logins.',
  },
  tor_network_access: {
    titulo: 'Acesso pela rede Tor',
    oQueE: 'O IP é um nó de saída do Tor, rede que esconde a origem real da conexão. Não é crime, mas é o que ataques usam para não serem rastreados.',
    comoDetecta: 'IP na lista estática TOR_EXIT_NODES.',
    risco: '7 (alto).',
    oQueFazer: 'Ação automática: verificação adicional. Em uma feira local, um usuário legítimo via Tor é raro; vale olhar o que a conta fez.',
  },
  vpn_proxy_detected: {
    titulo: 'VPN ou proxy detectado',
    oQueE: 'A conexão passa por VPN ou proxy conhecido, então o IP não diz onde a pessoa está.',
    comoDetecta: 'IP na lista estática VPN_PROXY_RANGES.',
    risco: '5 (médio).',
    oQueFazer: 'Só registro. Muita gente usa VPN por privacidade; a anomalia de localização pode aparecer junto por causa disso.',
  },
  unusual_access_time: {
    titulo: 'Horário incomum de acesso',
    oQueE: 'Acesso de madrugada. Sozinho não diz nada; combinado com outros sinais ajuda a pesar.',
    comoDetecta: 'Entre 02:00 e 05:00 no horário do servidor (BehaviorThreatDetector).',
    risco: '4 (baixo).',
    oQueFazer: 'Nada por si só.',
    falsoPositivo: 'Produtor que acorda cedo. O horário do servidor pode nem ser o do Brasil.',
  },
  session_hijacking_detected: {
    titulo: 'Sequestro de sessão',
    oQueE: 'A sessão (o cookie) parece estar sendo usada por outra pessoa, não por quem fez o login.',
    comoDetecta: 'Razão declarada; na prática o sistema trata isso pela rotação de IP (ip_rotation) e pela impressão digital do aparelho (fingerprint_mismatch), dentro da validação de sessão.',
    risco: '7–10.',
    oQueFazer: 'Revogar a sessão e avisar a pessoa.',
  },
  ip_rotation: {
    titulo: 'Rotação de IP na mesma sessão',
    oQueE: 'A mesma sessão apareceu de muitos IPs diferentes em poucos minutos. Celular trocando de antena faz isso um pouco; dezenas de IPs em minutos é cookie roubado ou rede de proxies.',
    comoDetecta: 'Registro por sessão em sessao_ip_log: aviso com 2 IPs distintos e proibição com 4 em 10 minutos, ou 30 ao longo da vida da sessão (variáveis IP_ROTATION_*).',
    risco: '7–9.',
    oQueFazer: 'Automático: o aparelho é proibido para aquele usuário e a sessão exige novo login.',
    falsoPositivo: 'Operadora móvel com NAT agressivo. Os limites padrão já toleram o normal.',
  },
  fingerprint_mismatch: {
    titulo: 'Impressão digital do aparelho não bate',
    oQueE: 'O cookie de sessão veio de um aparelho cuja assinatura (navegador, sistema, tela) não é a do aparelho que fez o login. Sinal forte de cookie copiado.',
    comoDetecta: 'Comparação da fingerprint na validação de cada requisição (SecureSessionService).',
    risco: '8–9.',
    oQueFazer: 'Automático: a sessão é revogada na hora, com revoked_reason = fingerprint_mismatch.',
    falsoPositivo: 'Atualização grande do navegador no meio da sessão. A pessoa só precisa logar de novo.',
  },
  device_fingerprint_mismatch: {
    titulo: 'Impressão digital do aparelho não bate',
    oQueE: 'Mesmo que fingerprint_mismatch: o cookie veio de um aparelho com assinatura diferente da que fez o login.',
    comoDetecta: 'Comparação da fingerprint na validação de sessão.',
    risco: '8–9.',
    oQueFazer: 'Automático: sessão revogada.',
  },
  rate_limit_exceeded: {
    titulo: 'Limite de requisições excedido',
    oQueE: 'Mais requisições do que o permitido numa janela de tempo.',
    comoDetecta: 'Razão declarada; os limites HTTP são aplicados pelos middlewares de rate limit e não geram linha aqui.',
    risco: '5–7.',
    oQueFazer: 'Nada: o middleware já responde 429.',
  },
  unauthorized_access_attempt: {
    titulo: 'Tentativa de acesso não autorizado',
    oQueE: 'Requisição a uma rota ou recurso que a conta não tem permissão de usar.',
    comoDetecta: 'Registrado pelo controle de acesso (user_activity_log de acesso proibido ligado à atividade).',
    risco: 'Varia.',
    oQueFazer: 'Veja o endpoint tentado na aba Logs de atividade. Um ou dois é erro de interface; muitos, com rotas de admin, é sondagem.',
  },
  ip_spoofing: {
    titulo: 'Tentativa de falsificar o IP de origem',
    oQueE: 'A requisição trouxe cabeçalhos de proxy forjados (X-Forwarded-For e parecidos) tentando fingir que vem de outro endereço. Serve para escapar de bloqueios por IP ou para sujar os logs.',
    comoDetecta: 'Middleware ipSpoofingDetection: cabeçalhos de encaminhamento que não combinam com o caminho real pelo Cloudflare/proxy. O texto depois de "IP spoofing" diz qual incoerência foi vista.',
    risco: '8 (alto).',
    oQueFazer: 'Ação automática: a requisição é bloqueada (request_blocked). O IP real fica registrado; vale bloquear temporariamente se insistir.',
    falsoPositivo: 'Mudança na configuração do proxy/Cloudflare (lista de IPs confiáveis desatualizada) faz TODO tráfego parecer forjado. Se vier em lote de usuários normais, olhe a configuração antes de bloquear alguém.',
  },
  account_locked: {
    titulo: 'Conta travada',
    oQueE: 'Tentativa de login numa conta que está travada por ação automática ou por administrador.',
    comoDetecta: 'Registrado no login quando a conta tem usuario_lockout ativo.',
    risco: 'Varia.',
    oQueFazer: 'Se a pessoa é legítima, libere o lockout e oriente a redefinir a senha.',
  },
  device_blacklisted: {
    titulo: 'Aparelho na lista proibida',
    oQueE: 'Requisição de um aparelho que está em forbidden_device.',
    comoDetecta: 'Checagem na validação de sessão e no login.',
    risco: 'Varia.',
    oQueFazer: 'Se o bloqueio foi engano, remova em Visualização de dispositivo.',
  },
  user_not_found: {
    titulo: 'Usuário não encontrado',
    oQueE: 'Tentativa de login com e-mail que não existe. Isolado é erro de digitação; em série, vira enumeração de contas.',
    comoDetecta: 'Resposta do login.',
    risco: 'Baixo.',
    oQueFazer: 'Nada por si só.',
  },
};

export const ACOES: Record<string, ExplicacaoAcao> = {
  rate_limited: {
    titulo: 'Limitar a taxa (rate limit)',
    oQueFaz: 'Marca o aparelho como limitado: as requisições dele passam a ser recusadas ou atrasadas pelo middleware. Não derruba sessão nem trava conta.',
    duracao: '15 minutos a partir da última marcação (o middleware olha o auto_action_log dos últimos 15 minutos).',
    comoReverter: 'Expira sozinho em 15 minutos. O painel não tem botão para liberar antes; se precisar, apague ou ajuste a linha em auto_action_log.',
    quandoAcontece: 'Risco alto (7–8) sem estratégia específica, 2fa_bypass_attempt, brute_force_pattern_detected.',
  },
  temporary_ip_block: {
    titulo: 'Bloqueio temporário do IP',
    oQueFaz: 'Cria uma linha em ip_block. Toda requisição daquele IP é recusada enquanto o bloqueio vale.',
    duracao: 'Pelo risco: 15 minutos (até 4), 1 hora (5–6), 4 horas (7–8), 24 horas (9–10).',
    comoReverter: 'Aba Bloqueio de IPs: desbloquear, informando o motivo. Também dá para estender pelo alerta "Bloqueio expirando".',
    quandoAcontece: 'brute_force_attack, password_spray_attack.',
  },
  account_locked: {
    titulo: 'Travar a conta',
    oQueFaz: 'Cria um usuario_lockout: a conta não consegue logar, mesmo com a senha certa.',
    duracao: '24 horas.',
    comoReverter: 'Desbloquear o usuário no painel (bloqueios ativos de conta) depois de confirmar a identidade da pessoa por outro canal.',
    quandoAcontece: 'brute_force_critical, 2fa_backup_code_brute_force, 2fa_recovery_abuse, e account_takeover_indicator / concurrent_session_anomaly em risco crítico quando não há sessão para revogar.',
  },
  session_revoked: {
    titulo: 'Revogar a sessão',
    oQueFaz: 'Marca a sessão como revogada: o cookie deixa de valer e a pessoa cai para a tela de login. Não trava a conta.',
    duracao: 'Imediato e definitivo para aquela sessão.',
    comoReverter: 'Não precisa: basta logar de novo. Se a sessão era de um invasor, ele precisaria da senha (e do 2FA) de novo.',
    quandoAcontece: 'impossible_travel e account_takeover_indicator quando há sessão; fingerprint_mismatch na validação de sessão.',
  },
  device_blacklisted: {
    titulo: 'Proibir o aparelho',
    oQueFaz: 'Cria uma linha em forbidden_device: aquele aparelho (pela impressão digital) não consegue mais logar nem usar sessões, para qualquer conta.',
    duracao: 'Até alguém remover.',
    comoReverter: 'Visualização de dispositivo → remover da lista proibida.',
    quandoAcontece: 'credential_stuffing, IP em faixa maliciosa, e o padrão para risco crítico sem estratégia específica.',
  },
  additional_verification_required: {
    titulo: 'Exigir verificação adicional',
    oQueFaz: 'Sinal passivo: registra que a conta deveria confirmar a identidade (2FA, e-mail). Hoje não bloqueia nada por si; serve para o operador julgar.',
    duracao: 'Só o registro.',
    comoReverter: 'Marcar a atividade como revisada.',
    quandoAcontece: 'concurrent_session_anomaly, tor_network_access, vpn_proxy_access, impossible_travel sem sessão.',
  },
  captcha_required: {
    titulo: 'Exigir captcha',
    oQueFaz: 'Sinal passivo: o aparelho deve passar pelo desafio (Turnstile) antes de seguir. A exigência em si é aplicada nas rotas que já pedem captcha.',
    duracao: 'Só o registro.',
    comoReverter: 'Nada a reverter.',
    quandoAcontece: 'bot_detected.',
  },
  account_enumeration_blocked: {
    titulo: 'Enumeração de contas bloqueada',
    oQueFaz: 'Sinal passivo: registra que o aparelho estava sondando e-mails. O login já responde igual para "senha errada" e "não existe", então não há mais nada a fazer.',
    duracao: 'Só o registro.',
    comoReverter: 'Nada a reverter.',
    quandoAcontece: 'account_enumeration.',
  },
  request_blocked: {
    titulo: 'Requisição bloqueada',
    oQueFaz: 'A requisição específica foi recusada (por exemplo, cabeçalhos de IP forjados). Não afeta as próximas.',
    duracao: 'Só aquela requisição.',
    comoReverter: 'Nada a reverter.',
    quandoAcontece: 'Tentativa de falsificar IP (ip spoofing).',
  },
  none: {
    titulo: 'Nenhuma ação',
    oQueFaz: 'A ameaça foi registrada, mas a estratégia decidiu não agir (risco baixo, ou faltava contexto: sem sessão, sem IP, sem aparelho).',
    duracao: '—',
    comoReverter: '—',
    quandoAcontece: 'Risco baixo, ou ação escolhida impossível de executar com o que se sabia da requisição.',
  },
};

/** Explicação de uma razão, cobrindo também os textos livres (ex.: "IP spoofing attempt: …"). */
export function explicarRazao(razao: string | null | undefined): ExplicacaoRazao {
  const r = (razao ?? '').trim();
  if (RAZOES[r]) return RAZOES[r];
  const baixo = r.toLowerCase();
  if (baixo.startsWith('ip spoofing')) {
    return { ...RAZOES.ip_spoofing, comoDetecta: `${RAZOES.ip_spoofing.comoDetecta} Neste registro: "${r}".` };
  }
  const prefixo = Object.keys(RAZOES).find(k => baixo.startsWith(k));
  if (prefixo) return RAZOES[prefixo];
  return {
    titulo: r || 'Sem razão registrada',
    oQueE: 'Esta razão não está no catálogo do painel. Pode vir de uma versão antiga do detector ou de um texto livre gravado por um middleware.',
    comoDetecta: 'Procure a string no código da API (threatDetection, middleware) para ver quem a emite.',
    risco: 'Veja a coluna Risco da linha.',
    oQueFazer: 'Trate pelo risco e pelo contexto (aparelho, usuário, endpoint). Se for recorrente, adicione ao catálogo em frontend/src/docs/explicacoesSeguranca.ts.',
  };
}

export function explicarAcao(acao: string | null | undefined): ExplicacaoAcao {
  const a = (acao ?? '').trim();
  if (ACOES[a]) return ACOES[a];
  return {
    titulo: a || 'Ação desconhecida',
    oQueFaz: 'Este tipo de ação não está no catálogo do painel.',
    duracao: '—',
    comoReverter: '—',
    quandoAcontece: 'Procure a string em AutoActionStrategy e suspiciousActivityAutoActionService.',
  };
}
