// Prepend ISO timestamp to every console output so logs are interpretable without a log aggregator
(['log', 'warn', 'error', 'info', 'debug'] as const).forEach(method => {
    const original = console[method].bind(console);
    (console[method] as any) = (...args: unknown[]) => original(`[${new Date().toISOString()}]`, ...args);
});

// Import necessary modules and types
import express, { Router } from 'express';
import { prisma } from './prismaClient';
import cors from 'cors'; // Import the cors package
import multer from 'multer'; // Import multer for error handling
import cookieParser from 'cookie-parser'; // Import cookie parser

// Import user management controllers
import {
    getUsuarios,
    getUsuariosPublicos,
    getUsuarioById,
    getUsuarioByUsernameSlug,
    setMeuPerfilPublico
    // CEP functions not yet implemented - commented out
    // addCep,
    // getCep,
    // getMyCeps,
} from './controllers/usuarios.controllers';

// Import authentication controllers
import { register, login, googleLogin, logout, resendVerification, logoutAll, getCurrentUser, getUserProfile, verifyEmail, changePassword, forceChangePassword, requestPasswordReset, resetPassword, resetPasswordEtapa, resetPasswordRequestEmailOtp, requestEmailOtpAutenticado, deleteMyAccount, cancelMyAccountDeletion, exportMyData, setup2FA, verifySetup2FA, verifyLogin2FA, requestEmailOtp, disable2FA, regenerateBackupCodes, get2FAStatus, trustDevice, getSecurityInfo, revokeSession, enableEmail2FA, disableEmail2FA } from './controllers/auth.controllers';
import { getFullProfile, updateNome, updateBio, updateSlug, updateHorarios, updateRecebimento, updateEntrega, setAvatar } from './controllers/userProfile.controllers';
import { previewCep, listEnderecos, addEndereco, removeEndereco } from './controllers/userEndereco.controllers';
import { listSocialProfiles, addSocialProfile, removeSocialProfile } from './controllers/userSocialProfile.controllers';
import { listWhatsapp, addWhatsapp, removeWhatsapp } from './controllers/userWhatsapp.controllers';
import { getMinhaAssinatura, listAssinaturas, getAssinaturaHistorico, registrarAssinatura, enviarComprovanteAssinatura, listMeusComprovantesAssinatura, baixarComprovanteAssinatura, baixarComprovanteAssinaturaFinanceiro, listComprovantesAssinatura, confirmarComprovanteAssinatura, recusarComprovanteAssinatura, criarCobrancaAssinatura, listCobrancasAssinatura, situacaoCobrancaAssinatura, cancelarCobrancaAssinatura } from './controllers/assinatura.controllers';
import { getMeuCadastroFiscal, putMeuCadastroFiscal, getCadastroFiscalGrupo, putCadastroFiscalGrupo, anexarNotaFiscalCompra, baixarNotaFiscalCompra, solicitarNotaFiscalCompra, baixarCsvFiscal, baixarCsvVendas } from './controllers/fiscal.controllers';
import { createGrupo, listMyGrupos, getGrupo, updateGrupo, updateGrupoBio, updateGrupoHorarios, getMinhasPermissoesGrupo, getGrupoPublicoBySlug, getGrupoComissao, setGrupoComissao } from './controllers/grupo.controllers';
import {
    updateGrupoNome,
    previewGrupoCep, listGrupoEnderecos, addGrupoEndereco, removeGrupoEndereco, setGrupoEnderecoPrincipal,
    listGrupoSocials, addGrupoSocial, removeGrupoSocial,
    listGrupoWhatsapps, addGrupoWhatsapp, removeGrupoWhatsapp,
    setGrupoLogo, getGrupoLogo, clearGrupoLogo,
} from './controllers/grupoSubresources.controllers';
import {
    grupoIdParams, grupoEnderecoParams, grupoSocialParams, grupoWhatsappParams,
    enderecoIdParams, socialProfileIdParams, whatsappIdParams,
    cadastroFiscalBody, notaFiscalBody, registrarAssinaturaBody,
    updateNomeBody, updateSlugBody, setAvatarBody, updateGrupoBioBody, updateHorariosBody, updateRecebimentoBody,
    cepPreviewBody, addEnderecoBody, socialProfileBody, whatsappBody,
    createGrupoBody, updateGrupoBody, setGrupoComissaoBody,
    avaliarFreteBody, updateEntregaBody, confirmarComprovanteAssinaturaBody, recusarComprovanteAssinaturaBody, comprovanteAssinaturaIdParams,
    solicitarDevolucaoBody,
    grupoGrantParams, grantAccessBody,
    grupoPessoaParams, grupoMembroParams, grupoPessoaBody, grupoPessoaUpdateBody, grupoPessoaVincularBody, responsavelBody, migracaoGrupoBody, produtoResponsavelBody,
    plantaIdParams, plantaImagemParams,
    createPlantaBody, updatePlantaNomeBody, updatePlantaDescricaoBody,
    updatePlantaEspecieBody, updatePlantaVariedadeBody,
    setPlantaPublicBody, addPlantaImagemBody,
    atividadeIdParams, atividadeImagemParams, atividadeComentarioParams,
    createAtividadeBody, updateAtividadeBody, setAtividadePublicBody, setAtividadeVisibilityBody,
    linkAtividadeProdutoArtesanalBody,
    addAtividadeImagemBody, addAtividadeComentarioBody, addAtividadeHorasBody,
    setPlantaVisibilityBody,
    proposePlantaVisibilityBody, plantaVisibilityProposalParams, plantaVisibilityVoteBody,
    targetUserIdParams, blockUserBody, usuarioIdParams, moderacaoMotivoBody,
    produtoArtesanalIdParams, produtoArtesanalImagemParams, createProdutoArtesanalBody,
    updateProdutoArtesanalNomeBody, updateProdutoArtesanalDescricaoBody,
    setProdutoArtesanalPublicBody, setProdutoArtesanalVisibilityBody, addProdutoArtesanalImagemBody,
    createEspecieBody, especieIdParams, createVariedadeBody,
    mergeEspeciesBody, unificacaoIdParams,
    createLocalizacaoBody, localizacaoIdParams, koppenCodeParams,
    produtoIdParams, reprovarProdutoBody, compraIdParams, iniciacaoIdParams, comprovanteArquivoParams, avaliacaoIdParams, vendedorIdParams, compraItemParams,
    produtoImagemParams, addProdutoImagemBody, notificacaoIdParams,
    createProdutoBody, updateProdutoBody, createCompraBody, createCarrinhoBody, avaliarProdutoBody, comentarAvaliacaoBody, naoEntregueBody, contestarReembolsoBody, setCarrinhoItemBody, comprovantePixBody, comprovantePixParams, recusarComprovanteBody, cancelarCompraBody,
    reportUserBody, denunciaUsuarioIdParams, reviewDenunciaUsuarioBody,
    addGastoBody, updateGastoBody, gastoRestoreParams, gastoAlvoAtividadeBody, atividadeGastoParams, plantaGastoParams,
    addAtividadeFinanceiraBody, updateAtividadeFinanceiraBody, moverGastosBody, cardHistoricoParams, aplicarCupomBody, cupomIdParams, cupomAtivoBody, atividadeFinanceiraParams,
    atividadeAvulsaBody, atividadeAvulsaRenameBody, atividadeAvulsaResponsavelBody, atividadeAvulsaParams,
    addHorasTrabalhadasBody, updateHorasTrabalhadasBody, horasTrabalhadasParams,
} from './middleware/validationPerfil';
import {
    createPlanta, listMyPlantas, listPublicPlantas, getPlanta,
    setPlantaPublic, setPlantaVisibility, removePlanta,
    listDeletedPlantas, restorePlanta,
    compartilharPlantaComGrupo, devolverPlantaDoGrupo,
    updatePlantaNome, updatePlantaDescricao, updatePlantaEspecie, updatePlantaVariedade, setPlantaResponsavel,
    listPlantaImagens, addPlantaImagem, setPlantaImagemPrincipal, removePlantaImagem,
} from './controllers/planta.controllers';
import { planejarMigracaoGrupo, migrarParaGrupo } from './controllers/migracaoGrupo.controllers';
import { getAfiliacao, aceitarAfiliacao, getPainelAfiliacao, getSouVendedora, aplicarCupomAssinatura, listCuponsAfiliacao, setCupomAtivo } from './controllers/afiliacao.controllers';
import {
    createProdutoArtesanal, listMyProdutosArtesanais, listPublicProdutosArtesanais,
    listDeletedProdutosArtesanais, getProdutoArtesanal,
    setProdutoArtesanalPublic, setProdutoArtesanalVisibility, removeProdutoArtesanal, restoreProdutoArtesanal,
    compartilharProdutoArtesanalComGrupo, devolverProdutoArtesanalDoGrupo,
    updateProdutoArtesanalNome, updateProdutoArtesanalDescricao, setProdutoArtesanalResponsavel,
    listProdutoArtesanalImagens, addProdutoArtesanalImagem, setProdutoArtesanalImagemPrincipal, removeProdutoArtesanalImagem,
} from './controllers/produtoArtesanal.controllers';
import {
    searchEspecies, createEspecie, listVariedadesForEspecie, createVariedade,
    mergeEspecies, listEspecieUnificacoes, desfazerUnificacao,
} from './controllers/especie.controllers';
import {
    listClimas, classifyClima, getClimaByCode,
    createLocalizacao, getLocalizacao, getPrevisaoTempo,
    assessZarc, listZarcRecomendacoes, recommendZarcCrops,
    searchZarcMunicipios, searchZarcCulturas, getZarcRiscoAnual, getMunicipioPorCoordenada, getMunicipioSugerido, getMunicipioSugeridoPublico, getMunicipioPorCoordenadaPublico, searchMunicipiosPublico,
} from './controllers/geo.controllers';
import {
    createProduto, listMeusProdutos, listProdutosProducao, listProdutosExcluidos, restaurarProduto, searchProdutos, searchProdutosPublic, getProduto, getProdutoPublico, updateProduto, deleteProduto,
    listProdutosPendentesAprovacao, aprovarProduto, reprovarProduto, getProdutoHistorico, getProdutoResponsavelHistorico, setProdutoResponsavel,
    createCompra, getCompra, listMinhasCompras, listMinhasVendas,
    listEntregas, listEntregasHistorico,
    separarCompra, conferirCompra, entregarCompra, enviarComprovanteFrete, baixarComprovanteFrete, enviarComprovanteReembolso, baixarComprovanteReembolso, baixarComprovanteReembolsoPorImagem, confirmarReembolsoCompra, contestarReembolsoCompra, reverterCompra, cancelarCompra, confirmarPagamentoCompra, anexarComprovanteCompra, recusarComprovanteCompra, enviarComprovanteCompra, baixarComprovanteCompra, baixarQrCodeCompra,
    listAvaliacoes, avaliarProduto, comentarAvaliacao, getPagamentoStatus,
    getVendedorAvaliacao, avaliarVendedor, reportarNaoEntregue,
    addProdutoImagem, removeProdutoImagem, setProdutoImagemPrincipal, createCarrinho, reembolsarCompra,
    getCarrinho, setCarrinhoItem, removeCarrinhoItem, clearCarrinho,
    listNotificacoes, countNotificacoes, marcarNotificacaoLida, marcarTodasNotificacoesLidas,
    streamEvents,
    requestSementesAutorizacao, listMinhasSementesAutorizacoes, getSementesAutorizacaoStatus,
    listSementesAutorizacoes, approveSementesAutorizacao, rejectSementesAutorizacao, revokeSementesAutorizacao, reactivateSementesAutorizacao,
    requestVendedorAutorizacao, listMinhasVendedorAutorizacoes, getVendedorTierStatus,
    requestGrupoVendedorAutorizacao, getGrupoVendedorAutorizacaoStatus, listGrupoVendedorAutorizacoes,
    approveGrupoVendedorAutorizacao, rejectGrupoVendedorAutorizacao, revokeGrupoVendedorAutorizacao, reactivateGrupoVendedorAutorizacao,
    getGrupoRepassePendencias, getGrupoRepassesPorPessoa, getGrupoRepasseAtraso, listRepassesAtrasadosModeracao, listGrupoRepasses, pagarGrupoRepasse, enviarComprovanteRepasse,
    confirmarGrupoRepasse, contestarGrupoRepasse, meusRepasses, baixarComprovanteRepasse, rejeitarComprovanteRepasse, baixarQrCodeRepasse,
    listVendedorAutorizacoes, approveVendedorAutorizacao, rejectVendedorAutorizacao, revokeVendedorAutorizacao, reactivateVendedorAutorizacao,
    avaliarFrete,
    getPagamentoModo,
    solicitarDevolucao, aceitarDevolucao,
    fileDenunciaProduto, listDenuncias, reviewDenuncia,
} from './controllers/marketplace.controllers';
import { previaProduto, previaUsuario, previaGrupo, previaImagem } from './controllers/previaLink.controllers';
import {
    getPlantaVisibilityProposal, proposePlantaVisibility,
    votePlantaVisibility, cancelPlantaVisibilityProposal,
} from './controllers/plantaVisibilityProposal.controllers';
import {
    createAtividade, listMyAtividades, listPublicAtividades, getAtividade, updateAtividade, setAtividadeResponsavel,
    setAtividadePublic, setAtividadeVisibility,
    linkAtividadeProdutoArtesanal, unlinkAtividadeProdutoArtesanal, removeAtividade, restoreAtividade,
    listAtividadesByPlanta, listDeletedAtividadesByPlanta,
    listAtividadesByProdutoArtesanal, listDeletedAtividadesByProdutoArtesanal,
    listAtividadeImagens, addAtividadeImagem, setAtividadeImagemPrincipal, removeAtividadeImagem,
    listAtividadeComentarios, addAtividadeComentario, removeAtividadeComentario,
    listAtividadeHoras, addAtividadeHoras, listUnidades,
    getAtividadePublic, listAtividadeImagensPublic, listAtividadeComentariosPublic,
} from './controllers/atividade.controllers';
import {
    blockUser, unblockUser, listBlocked,
    reportUser, listDenunciasUsuario, reviewDenunciaUsuario,
} from './controllers/social.controllers';
import {
    listAtividadeGastos, addAtividadeGasto, updateAtividadeGasto, removeAtividadeGasto, addAtividadeGastoImagem, removeAtividadeGastoImagem,
    listPlantaGastos, addPlantaGasto, updatePlantaGasto, removePlantaGasto, addPlantaGastoImagem, removePlantaGastoImagem,
    getGastosResumo, getGastosResumoMinhaParte, getGastosResumoComissao, restoreGasto, listGastosExcluidos,
    listGastoAlvos, createGastoAlvoAtividade,
    addAtividadeFinanceira, addImagemAtividadeFinanceira, removeImagemAtividadeFinanceira, updateAtividadeFinanceira, moverGastos, listHorasPeriodo, restoreAtividadeFinanceira, removeAtividadeFinanceira,
    createAtividadeAvulsa, renameAtividadeAvulsa, removeAtividadeAvulsa, setAtividadeAvulsaResponsavel,
    addImagemAtividadeAvulsa, removeImagemAtividadeAvulsa,
    addHorasTrabalhadas, updateHorasTrabalhadas, removeHorasTrabalhadas,
} from './controllers/gasto.controllers';
import { getCardHistorico } from './controllers/cardHistorico.controllers';
import {
    listFuncionalidadesAuth, listAcessosAuth,
    listGrupoMembers, searchGrupoUserCandidates,
    grantGrupoMemberAccess, revokeGrupoMemberAccess,
    listMyGrupoConvites, acceptGrupoConvite, declineGrupoConvite, leaveGrupo, getGrupoPermissoesCatalogo,
    pedirAcessoGrupo, listPedidosAcessoGrupo,
} from './controllers/grupoMember.controllers';
// D53: histórico de gestoras, política de repasse e e-mail de avisos.
import { listGrupoGrantsHistorico, getGrupoMembroHistorico, listGrupoExMembros } from './controllers/grupoMember.controllers';
import { getGrupoRepassePolitica } from './controllers/marketplace.controllers';
import { descadastrarEmailAviso, getEmailAvisos, setEmailAviso } from './controllers/avisos.controllers';
import {
    listGrupoPessoas, createGrupoPessoa, updateGrupoPessoa, deleteGrupoPessoa,
    vincularGrupoPessoa, desvincularGrupoPessoa,
    listGrupoPessoaPixHistorico, listGrupoAnunciosExcluidos,
} from './controllers/grupoPessoa.controllers';

// Import 2FA specific controllers
import { request2FARecovery, verify2FARecovery, get2FARecoveryStatus } from './controllers/twoFactor.controllers';

// Import image controllers
import { createImagem, createVideoImagem, deleteImagem, upload, uploadComprovante, getImagensByUserId } from './controllers/imagens.controllers';

// Import security dashboard controllers
import {
  getActiveLockouts, getReembolsosContestados, getComprovantesRecusados, getActiveBlacklistedDevices as getActiveForbiddenDevices,
  getDeviceDetail, getDeviceSwaps, getUserDetail, findUsersBySlug, getGrupoSlugHistorico, getTableRecord,
  getTwoFactorAttempts, getSuspiciousActivities,
  getActivityLogs, getActivityLogUserSuggestions, getActivityLogTableSuggestions,
  getSuspiciousActivityLogs, getSuspiciousActivityReasonSuggestions, reviewSuspiciousActivity,
  getAutoActionLogs, getAutoActionTypeSuggestions, reviewAutoAction,
} from './controllers/securityDashboard.controllers';

// Import device detail view controller
import { getDeviceDetailView } from './controllers/deviceDetailView.controllers';

// Import access grant controllers
import {
  listFuncionalidades, listAcessos, listUsuarios,
  grantUserAccess, revokeUserAccess, getAllActiveGrants,
  setOneTimePassword, listActiveSessions, adminRevokeSession,
  listDevicesForBlacklist, blacklistDevice, unblacklistDevice,
  listAllDevices, globalBlacklistDevice, globalUnblacklistDevice,
  listRevokedSessions, listBlacklistedDevicesHistory as listForbiddenDevicesHistory,
  listGloballyBlacklistedDevices as listGloballyForbiddenDevices, listForbiddenDeviceHistory, listRevokedGrants,
  listActiveLockoutsAdmin, lockUser, unlockUser, listLockoutHistory,
  listUsuariosTwoFactorStatus, setTwoFactorRequired, adminDisable2FA, getTwoFactorHistory,
  adminSetEmailTwoFactorEnabled,
} from './controllers/accessGrant.controllers';

// IP Block Management
import { getIPBlocks, blockIP, unblockIP, getAllIPBlockHistory } from './controllers/ipBlock.controller';

// Terms & Privacy Policy
import {
  getCurrentTermos, getCurrentPolitica, getConsentStatus, getUserSignedDocs,
  signDocumentos,
  publishTermos, publishPolitica,
  getTermosHistory, getPoliticaHistory,
} from './controllers/termsAndPolicy.controllers';

// Security Alerts
import { getSecurityAlerts, getSecurityAlertHistorico, getSecurityAlertOcorrencias, markAsReviewed, extendIPBlock as extendIPBlockAlert } from './controllers/securityAlert.controller';

// Import validation middleware
import { 
    validateBody, 
    validateParams, 
    sanitizeBody,
    loginSchema,
    googleLoginSchema,
    registerSchema,
    changePasswordSchema,
    forceChangePasswordSchema,
    passwordResetRequestSchema,
    passwordResetSchema,
    passwordResetTokenSchema,
    idSchema,
    uuidSchema,
    userIdSchema,
    usernameSlugSchema,
    vitrineVisitaBody,
    createIPRateLimiter,
    createUserRateLimiter,
    createHybridRateLimiter,
    globalRateLimiter
} from './middleware/validation';
// Import session authentication middleware
import { authenticateSession, optionalAuth, authenticateStream } from './middleware/sessionAuth';

// Import device verification middleware

// Import admin authorization middleware
import { requireAdmin, requireGrant, requireSecurityRead } from './middleware/adminAuth';

// Import activity logging middleware
import { initRequestContext, activityLogger } from './middleware/activityLogger';

// Import security check middleware
import { checkSecurityRestrictions } from './middleware/securityCheck';

// Import threat detection middleware
import { detectThreats, monitorThreats } from './middleware/threatDetection';
import { registrarVisitaVitrine, getResumoVisitasVitrine, getVisitasDaMinhaVitrine, getSerieVisitasDaMinhaVitrine } from './controllers/vitrineVisita.controllers';

// Import IP spoofing detection middleware
import { detectAndLogIPSpoofing } from './middleware/ipSpoofingDetection';

// Import session cleanup service
import { sessionCleanupService } from './services/infra/sessionCleanupService';
import { passwordResetTokenCleanupService } from './services/infra/passwordResetTokenCleanupService';
import { devolucaoAutoAceiteService } from './services/marketplace/devolucaoAutoAceiteService';
import { reembolsoEncerramentoService } from './services/marketplace/reembolsoEncerramentoService';
import { comprovanteRecusadoService } from './services/marketplace/comprovanteRecusadoService';
import { configPagamento, iniciarOpenFinance, consultarOpenFinance, webhookOpenFinance, simuladorOpenFinance, decidirSimuladorOpenFinance } from './controllers/openFinance.controllers';
import { situacaoContaBancaria, salvarContaBancaria, ativarContaBancaria, removerContaBancaria, webhookPixBanco, situacaoPagamentoCompra, uploadCertificadoBanco } from './controllers/contaBancariaApi.controllers';
import { pixBancoVarreduraService } from './services/marketplace/pixBanco/pixBancoVarreduraService';
import { paginaPixSimulador, pagarPixSimulador } from './controllers/pixSimulador.controllers';
import {
    enviarDocumentoIdentidade, getIdentidade, listIdentidades, aprovarIdentidade, rejeitarIdentidade,
    baixarIdentidadeArquivo, enviarDocumentoVendedor, baixarDocumentoVendedor,
    vincularContaAnterior, getMinhaContaAnterior, getHistoricoExclusaoUsuario,
} from './controllers/identidade.controllers';
import { suspenderUsuario, reativarUsuario, getSuspensaoUsuario, listUsuariosSuspensos, quarentenarUsuario, liberarQuarentenaUsuario, listUsuariosQuarentena } from './controllers/moderacaoUsuario.controllers';
import { listBloqueiosComprador, desbloquearComprador } from './controllers/compraBloqueio.controllers';
import { bloqueioIdParams } from './middleware/validationPerfil';
import { baixaLembreteService } from './services/marketplace/baixaLembreteService';
import { repasseLembreteService } from './services/marketplace/repasseLembreteService';
import { securityLogCleanupService } from './services/infra/securityLogCleanupService';
import { contaExclusaoService } from './services/user/contaExclusaoService';
import { securityAlertHistoricoService } from './services/infra/securityAlertHistoricoService';
import { getVapidKey, subscribePush, unsubscribePush } from './controllers/push.controllers';
import { exigirConfiguracaoSegura } from './utils/configGuard';
import { reservaExpiracaoService } from './services/marketplace/reservaExpiracaoService';
require('dotenv').config({path:__dirname+'/./../../.env'})

// Create an Express application
export const app = express();
// Sem "X-Powered-By: Express" em resposta nenhuma — inclusive no preflight
// OPTIONS, que o cors() responde antes do middleware de cabeçalhos abaixo.
app.disable('x-powered-by');

// Trust proxy configuration
// SECURITY: the client IP is ONLY ever derived by Express from this list
// (req.ip) — never from a header the client can write (see utils/getClientIP).
// Trusted hops: Cloudflare's edge, plus the private hop right in front of the
// API (Caddy on the VPS compose network, the ingress on k8s, the Docker
// gateway/cloudflared on the dev machine). The reverse proxy in front must
// itself only accept X-Forwarded-For from Cloudflare (deploy/vps/Caddyfile:
// `trusted_proxies`), and the origin must not be reachable from anywhere else
// (docs/DEPLOY_VPS.md: firewall restrito às faixas do Cloudflare).
// Cloudflare IP ranges (update periodically from https://www.cloudflare.com/ips/)
const cloudflareIPRanges = [
  // IPv4
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22',
  '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  // IPv6
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32',
  '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'
];
app.set('trust proxy', ['loopback', 'uniquelocal', ...cloudflareIPRanges]);

// Custom CORS configuration with support for private network development access.
// Problem: Mobile devices on the same LAN often access the frontend via a different 192.168.x.x host
// or the host machine changes IP. Hard-coding a single LAN IP breaks connectivity producing a fetch error
// that the frontend maps to "Erro de conexão com o servidor".
// Solution: Allow common private network ranges in development while keeping production strict.
// Track recent CORS decisions for debugging
const recentCorsDecisions: Array<{ origin: string | undefined; allowed: boolean; reason: string; time: string; }> = [];
function recordCors(origin: string | undefined, allowed: boolean, reason: string) {
    recentCorsDecisions.unshift({ origin, allowed, reason, time: new Date().toISOString() });
    if (recentCorsDecisions.length > 50) recentCorsDecisions.pop();
}

const corsOptions = {
    origin: function (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) {
        const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
        const permissive = !isProd && ((process.env.PERMISSIVE_DEV_CORS || '').toLowerCase() === 'true' || (process.env.DEBUG_FORCE_PERMISSIVE || '').toLowerCase() === 'true');

        if (permissive) {
            recordCors(origin, true, 'PERMISSIVE_DEV_CORS');
            return callback(null, true);
        }

        // Allow requests with no origin (native apps, curl, some security proxies)
        // CrowdStrike and similar enterprise security tools may strip the Origin header
        if (!origin) {
            recordCors(origin, true, 'no-origin-enterprise-proxy');
            return callback(null, true);
        }

        // Domínio definitivo (2026-08-23): feirinhatop.com.
        // + a origem de FRONTEND_BASE_URL (o endereço que o próprio servidor
        //   põe nos links de e-mail — é configuração de confiança) e as de
        //   CORS_EXTRA_ORIGINS (lista separada por vírgula). É o que deixa uma
        //   instância publicada por túnel rodar com NODE_ENV=production e a
        //   allowlist fechada, em vez de PERMISSIVE_DEV_CORS=true.
        const origemDe = (u: string): string | null => { try { return new URL(u).origin; } catch { return null; } };
        const PROD_ORIGINS = [
            'https://feirinhatop.com',
            'https://www.feirinhatop.com',
            'https://staging.feirinhatop.com',
            ...[process.env.FRONTEND_BASE_URL || '', ...(process.env.CORS_EXTRA_ORIGINS || '').split(',')]
                .map((s) => origemDe(s.trim()))
                .filter((o): o is string => !!o),
        ];

        const extraDev = (process.env.DEV_CORS_ALLOW_ORIGINS || '')
            .split(',')
            .map(s => s.trim())
            .filter(Boolean);

        const DEV_EXPLICIT = [
            'http://localhost:5173',
            'https://localhost:5173',
            'http://localhost:3000',
            'https://localhost:3000',
            'http://192.168.2.15:5173',
            ...extraDev
        ];

        // Allow any private LAN host with typical dev ports (3000/5173) or any port if ALLOW_LAN=any_ports
        const privateAnyPort = (process.env.LAN_PORT_FLEX || '').toLowerCase() === 'true';
        const PRIVATE_NET_REGEX = privateAnyPort
            ? /^https?:\/\/(?:localhost|127\.0\.0\.1|192\.168|10\.|172\.(1[6-9]|2[0-9]|3[0-1]))\.(?:\d{1,3})\.(?:\d{1,3})(?::\d{2,5})?$/
            : /^https?:\/\/(?:192\.168|10\.|172\.(1[6-9]|2[0-9]|3[0-1]))\.(?:\d{1,3})\.(?:\d{1,3}):(?:3000|5173)$/;

        if (isProd) {
            if (PROD_ORIGINS.includes(origin)) {
                recordCors(origin, true, 'prod-allowlist');
                return callback(null, true);
            }
            recordCors(origin, false, 'prod-block');
            console.warn('[CORS:PROD] Blocked origin:', origin);
            return callback(new Error('Not allowed by CORS'));
        }

        const allowLan = (process.env.ALLOW_LAN || 'true').toLowerCase() !== 'false';
        if (DEV_EXPLICIT.includes(origin)) {
            recordCors(origin, true, 'dev-explicit');
            return callback(null, true);
        }
        if (allowLan && PRIVATE_NET_REGEX.test(origin)) {
            recordCors(origin, true, 'dev-private-net');
            return callback(null, true);
        }

        recordCors(origin, false, 'dev-block');
        console.warn('[CORS:DEV] Blocked origin:', origin);
        console.info('Explicit dev origins:', DEV_EXPLICIT, 'LAN enabled:', allowLan, 'flex ports:', privateAnyPort);
        return callback(new Error('Not allowed by CORS'));
    },
    methods: 'GET,POST,DELETE,PUT,PATCH,OPTIONS',
    // Include headers commonly added by enterprise security tools
    allowedHeaders: [
        'Content-Type',
        'Authorization',
        'X-Requested-With',
        'Accept',
        'x-device-info',
        // Lens: acting-as-grupo context (see middleware/grupoContexto.ts).
        // Without this entry the browser preflight rejects every in-context
        // request and fetch throws "Erro de conexão" across the whole app.
        'x-grupo-contexto',
        // CrowdStrike and similar tools
        'X-Forwarded-For',
        'X-Forwarded-Host',
        'X-Forwarded-Proto',
        'X-Real-IP',
        // Additional security headers
        'X-Client-IP',
        'X-ProxyUser-IP',
        'CF-Connecting-IP',
        'True-Client-IP',
        // Cache control for security scanning
        'Cache-Control',
        'Pragma',
    ].join(','),
    credentials: true,
    // Handle preflight caching to reduce OPTIONS requests through security proxies
    maxAge: 86400, // 24 hours
};

// Create a Router instance for handling task-related routes
const taskRouter = Router();

// Use the custom CORS options
app.use(cors(corsOptions));

// Optional HTTP debug logging (enable with DEBUG_HTTP=true)
if ((process.env.DEBUG_HTTP || '').toLowerCase() === 'true') {
    app.use((req, res, next) => {
        const start = Date.now();
        const origin = req.headers.origin;
        console.log(`[HTTP-REQ] ${req.method} ${req.originalUrl} origin=${origin}`);
        res.on('finish', () => {
            console.log(`[HTTP-RES] ${req.method} ${req.originalUrl} status=${res.statusCode} dur=${Date.now()-start}ms origin=${origin}`);
        });
        next();
    });
}

// Security headers middleware
app.use((req, res, next) => {
    // Remove server information
    res.removeHeader('X-Powered-By');
    
    // Security headers
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    // "0" desliga o filtro legado de XSS dos navegadores antigos: o modo
    // "1; mode=block" abria brechas próprias e os navegadores atuais o
    // ignoram; a proteção real é a CSP abaixo.
    res.setHeader('X-XSS-Protection', '0');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    // geolocation=(self): mesma política do documento do frontend
    // (deploy/vps/Caddyfile) — o Mercado usa navigator.geolocation para pinar
    // a cidade do comprador. Esta cópia só vale se a API servir HTML.
    res.setHeader('Permissions-Policy', 'geolocation=(self), microphone=(), camera=()');
    
    // Strict-Transport-Security (HSTS) - Force HTTPS in production
    const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    if (isProd) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    
    // Content Security Policy (adjust as needed for your frontend)
    // Allow broader connect-src in development so that a mobile device accessing the frontend via a LAN IP
    // can still reach the API (which may be the same host:3000). In production keep it strict (self + primary domains).
    const connectSrc = isProd
        ? "'self' https://feirinhatop.com https://www.feirinhatop.com"
        : "*"; // In development allow any connect target to simplify LAN/mobile testing
    res.setHeader('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; connect-src ${connectSrc}; frame-ancestors 'none';`);
    
    next();
});

// In development, disable HTTP caching to avoid 304/empty bodies during iteration
if ((process.env.NODE_ENV || '').toLowerCase() !== 'production' && ((process.env.DISABLE_HTTP_CACHE || 'true').toLowerCase() === 'true')) {
    // Disable ETag generation
    app.set('etag', false);
    // Prevent browsers/proxies from caching API responses
    app.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        next();
    });
}

// Configure middleware for parsing JSON and URL-encoded data
// Request bodies are NEVER logged: a login body carries the password in clear.
// 1 MB is ample for every JSON route (files go through multer as multipart,
// with their own limits); the old 10 MB ceiling was a cheap memory-DoS lever.
app.use(express.json({ 
    limit: '1mb',
    verify: (req, res, buf) => {
        // Skip verification for preflight or empty bodies
        if (req.method === 'OPTIONS' || !buf || buf.length === 0) return;
        // Corpo cru para webhooks assinados (Open Finance): o HMAC é sobre os
        // bytes recebidos, não sobre o JSON re-serializado.
        (req as any).rawBody = buf.toString('utf8');
        try {
            JSON.parse(buf.toString());
        } catch (e) {
            throw new Error('Invalid JSON');
        }
    }
}));
app.use(express.urlencoded({ 
    extended: false, 
    limit: '1mb',
    parameterLimit: 100 // Limit number of parameters
}));
// body-parser ≥ 1.20.6 (2026-10-21) deixa req.body indefinido quando o
// Content-Type não é dos que ele entende (text/plain etc.); antes era {}.
// Os controllers desestruturam req.body — sem isto, um POST com tipo errado
// vira 500 em vez de 400.
app.use((req, _res, next) => { if (req.body === undefined) req.body = {}; next(); });
app.use(express.static('public'))

// Add cookie parser middleware
app.use(cookieParser());

// Apply global sanitization middleware
app.use(sanitizeBody);

// Global rate limiter — safety net for every route.
// Per-route limiters are tighter and fire before this ceiling is reached.
app.use(globalRateLimiter);

// Start a per-request AsyncLocalStorage context for auto-detecting touched DB tables.
app.use(initRequestContext);

// Device verification middleware is applied per-route after authenticateSession
// This middleware checks if the device characteristics match the session's stored device

// Per-route rate limiters (tighter limits for sensitive endpoints)
// IP-based limiters for public/unauthenticated endpoints (prevent brute force, account enumeration)
const registerLimiter = createIPRateLimiter(15 * 60 * 1000, 5, 'Máximo 5 registros por IP a cada 15 minutos');
// Leituras públicas (2026-10-21): limitadores próprios abaixo do global de
// 200/min. A busca da feirinha (/produtos) carrega até 500 anúncios com
// perfis e contagens por chamada; perfis/vitrines/prévias carregam grupos e
// contatos. Sem teto próprio um IP sozinho vira pressão no Postgres sem
// tocar em login. A feirinha tem teto mais alto: a tela busca a cada filtro.
const catalogoPublicoLimiter = createIPRateLimiter(60 * 1000, 120, 'Muitas buscas deste IP; tente em um minuto');
const leituraPublicaLimiter = createIPRateLimiter(60 * 1000, 60, 'Muitas consultas deste IP; tente em um minuto');
// Failures only: a group onboarding from one shared IP (CGNAT / one hall
// router) must not lock itself out with successful logins.
const loginLimiter = createIPRateLimiter(15 * 60 * 1000, 10, 'Máximo 10 tentativas de login por IP a cada 15 minutos', { countOnlyFailures: true });
const passwordResetRequestLimiter = createIPRateLimiter(60 * 60 * 1000, 3, 'Máximo 3 solicitações de reset por IP a cada hora');
const cepLimiter = createIPRateLimiter(60 * 1000, 20, 'Máximo 20 consultas de CEP por IP por minuto');
// Consumir um token de reset: a tentativa em si custa um hash, então o teto é
// baixo; quem erra o link dez vezes numa hora não é a dona da conta.
const passwordResetConfirmLimiter = createIPRateLimiter(60 * 60 * 1000, 10, 'Máximo 10 tentativas de redefinição de senha por IP a cada hora');
// Webhook/simulador do Open Finance: público, mas nunca sem teto.
const openFinanceWebhookLimiter = createIPRateLimiter(60 * 1000, 120, 'Muitas chamadas deste IP; tente em um minuto');

// User-based limiters for authenticated endpoints (fair per-user limits)
const uploadImageLimiter = createUserRateLimiter(60 * 1000, 20, 'Máximo 20 uploads de imagem por minuto');
const passwordChangeLimiter = createUserRateLimiter(60 * 60 * 1000, 3, 'Máximo 3 mudanças de senha por hora');

// Content management limiters
const deleteImageLimiter = createUserRateLimiter(60 * 1000, 20, 'Máximo 20 exclusões de imagens por minuto');

// Account management limiters
const logoutLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 logouts por minuto');
const logoutAllLimiter = createUserRateLimiter(5 * 60 * 1000, 3, 'Máximo 3 logouts de todas as sessões a cada 5 minutos');
const revokeSessionLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 revogações de sessão por minuto');

// Hybrid limiters for sensitive operations (both IP and user limits)
const deleteAccountLimiter = createHybridRateLimiter(60 * 60 * 1000, 2, 5, 'Máximo 2 tentativas de exclusão de conta por usuário a cada hora', 'Máximo 5 tentativas de exclusão de conta por IP a cada hora');
const exportDataLimiter = createHybridRateLimiter(60 * 60 * 1000, 3, 10, 'Máximo 3 cópias dos seus dados por hora', 'Máximo 10 cópias de dados por IP a cada hora');
const setup2FALimiter = createHybridRateLimiter(60 * 60 * 1000, 5, 10, 'Máximo 5 configurações de 2FA por usuário a cada hora', 'Máximo 10 configurações de 2FA por IP a cada hora');
const verify2FASetupLimiter = createHybridRateLimiter(60 * 60 * 1000, 10, 20, 'Máximo 10 verificações de 2FA por usuário a cada hora', 'Máximo 20 verificações de 2FA por IP a cada hora');
const disable2FALimiter = createHybridRateLimiter(60 * 60 * 1000, 3, 10, 'Máximo 3 desativações de 2FA por usuário a cada hora', 'Máximo 10 desativações de 2FA por IP a cada hora');
const regenerateBackupCodesLimiter = createHybridRateLimiter(60 * 60 * 1000, 3, 10, 'Máximo 3 regenerações de códigos de backup por usuário a cada hora', 'Máximo 10 regenerações por IP a cada hora');
const trustDeviceLimiter = createHybridRateLimiter(60 * 60 * 1000, 5, 15, 'Máximo 5 dispositivos confiáveis por usuário a cada hora', 'Máximo 15 dispositivos confiáveis por IP a cada hora');
const request2FARecoveryLimiter = createIPRateLimiter(60 * 60 * 1000, 3, 'Máximo 3 solicitações de recuperação 2FA por IP a cada hora');
const verify2FARecoveryLimiter = createIPRateLimiter(60 * 60 * 1000, 5, 'Máximo 5 tentativas de verificação de recuperação 2FA por IP a cada hora');

// Detect and log IP spoofing attempts (before other security middleware)
// This is non-blocking - only logs suspicious activity
taskRouter.use(detectAndLogIPSpoofing);

// Log authenticated requests automatically (skips when req.user is absent).
taskRouter.use(activityLogger);

// User registration (public endpoint)
taskRouter.post('/register', 
    checkSecurityRestrictions,
    detectThreats,
    registerLimiter,
    validateBody(registerSchema),
    register
);

// Authentication routes (no authentication required)
taskRouter.post('/auth/login', 
    checkSecurityRestrictions,
    loginLimiter,
    validateBody(loginSchema),
    login
);
// Entrar com Google — mesmo limitador e mesmas restrições do login por senha.
taskRouter.post('/auth/google',
    checkSecurityRestrictions,
    loginLimiter,
    validateBody(googleLoginSchema),
    googleLogin
);
// Email verification. A confirmação pode levar a senha do cadastro no corpo
// (POST); o limitador conta só falhas — é um ponto onde dá para tentar senha.
const verifyEmailLimiter = createIPRateLimiter(15 * 60 * 1000, 10, 'Máximo 10 tentativas de verificação de e-mail por IP a cada 15 minutos', { countOnlyFailures: true });
taskRouter.post('/auth/verify-email', verifyEmailLimiter, verifyEmail);
taskRouter.get('/auth/verify-email', verifyEmailLimiter, verifyEmail);
// Reenvio do link de verificação (24 h) — saída para quem perdeu o prazo.
taskRouter.post('/auth/resend-verification', passwordResetRequestLimiter, resendVerification);

// Password reset (public endpoint)
taskRouter.post('/auth/reset-password-request',
    checkSecurityRestrictions,
    detectThreats,
    passwordResetRequestLimiter,
    validateBody(passwordResetRequestSchema),
    requestPasswordReset
);
taskRouter.post('/auth/reset-password',
    checkSecurityRestrictions,
    detectThreats,
    passwordResetConfirmLimiter,
    validateBody(passwordResetSchema),
    resetPassword
);
// 2FA na redefinição (2026-10-13): a tela pergunta o que o link exige
// (senha nova só, ou também o código e por quais métodos) e, para contas com
// 2FA por e-mail, pede o código. Mesmo teto por IP do consumo do link.
taskRouter.post('/auth/reset-password/etapa',
    checkSecurityRestrictions,
    detectThreats,
    passwordResetConfirmLimiter,
    validateBody(passwordResetTokenSchema),
    resetPasswordEtapa
);
taskRouter.post('/auth/reset-password/request-email-otp',
    checkSecurityRestrictions,
    detectThreats,
    passwordResetRequestLimiter,
    validateBody(passwordResetTokenSchema),
    resetPasswordRequestEmailOtp
);

// Protected authentication routes (authentication required)
taskRouter.post('/auth/logout', 
    authenticateSession,
    monitorThreats,
    logoutLimiter,
    logout
);
taskRouter.post('/auth/logout-all', 
    authenticateSession,
    detectThreats,
    logoutAllLimiter,
    logoutAll
);
taskRouter.get('/auth/me',
    authenticateSession,
    monitorThreats,
    getCurrentUser
);
taskRouter.get('/auth/profile',
    authenticateSession,
    monitorThreats,
    getUserProfile
);
// ── User profile routes ────────────────────────────────────────────────────
const A = [authenticateSession, monitorThreats] as const;

taskRouter.get('/auth/profile/full',                     ...A, getFullProfile);
taskRouter.put('/auth/profile/nome',                     ...A, validateBody(updateNomeBody), updateNome);
taskRouter.put('/auth/profile/bio',                      ...A, updateBio);
taskRouter.put('/auth/profile/slug',                     ...A, validateBody(updateSlugBody), updateSlug);
// Horário dos pedidos (gates the user's listings in the feirinha) + entregas.
taskRouter.put('/auth/profile/horarios',                 ...A, validateBody(updateHorariosBody), updateHorarios);
// Dados de recebimento do vendedor (CPF + chave Pix).
taskRouter.put('/auth/profile/recebimento',              ...A, validateBody(updateRecebimentoBody), updateRecebimento);
// Configuração de entrega do vendedor (taxa local fixa + opt-in Correios).
taskRouter.put('/auth/profile/entrega',                  ...A, validateBody(updateEntregaBody), updateEntrega);
taskRouter.put('/auth/profile/avatar',                   ...A, validateBody(setAvatarBody),  setAvatar);
// Cadastro fiscal do vendedor ("qual destes você tem?") — deriva perfil_fiscal
// e grava histórico append-only. Gate para anunciar / Pix / Correios.
taskRouter.get('/auth/perfil/cadastro-fiscal',           ...A, getMeuCadastroFiscal);
taskRouter.put('/auth/perfil/cadastro-fiscal',           ...A, validateBody(cadastroFiscalBody), putMeuCadastroFiscal);

taskRouter.post('/auth/profile/enderecos/preview',       ...A, validateBody(cepPreviewBody),  previewCep);
taskRouter.get('/auth/profile/enderecos',                ...A, listEnderecos);
taskRouter.post('/auth/profile/enderecos',               ...A, validateBody(addEnderecoBody), addEndereco);
taskRouter.delete('/auth/profile/enderecos/:enderecoId', ...A, validateParams(enderecoIdParams), removeEndereco);

taskRouter.get('/auth/profile/social-profiles',                          ...A, listSocialProfiles);
taskRouter.post('/auth/profile/social-profiles',                         ...A, validateBody(socialProfileBody), addSocialProfile);
taskRouter.delete('/auth/profile/social-profiles/:socialProfileId',      ...A, validateParams(socialProfileIdParams), removeSocialProfile);

taskRouter.get('/auth/profile/whatsapp',                 ...A, listWhatsapp);
taskRouter.post('/auth/profile/whatsapp',                ...A, validateBody(whatsappBody), addWhatsapp);
taskRouter.delete('/auth/profile/whatsapp/:whatsappId',  ...A, validateParams(whatsappIdParams), removeWhatsapp);

// ── Grupo CRUD ─────────────────────────────────────────────────────────────
taskRouter.post('/auth/grupos',          ...A, validateBody(createGrupoBody),                                    createGrupo);
taskRouter.get('/auth/grupos',           ...A,                                                                   listMyGrupos);
// Invitations — registered before /:grupoId so "convites" isn't captured as an id.
taskRouter.get('/auth/grupos/convites',  ...A,                                                                   listMyGrupoConvites);
// Grant catalogue (funcionalidade × valid acessos) — also before /:grupoId.
taskRouter.get('/auth/grupos/permissoes-catalogo', ...A,                                                         getGrupoPermissoesCatalogo);
taskRouter.get('/auth/grupos/:grupoId',  ...A, validateParams(grupoIdParams),                                    getGrupo);
// Cadastro fiscal do grupo (o veículo de CNPJ): perfil/gerenciar grava; membro lê mascarado.
taskRouter.get('/auth/grupos/:grupoId/cadastro-fiscal', ...A, validateParams(grupoIdParams),                     getCadastroFiscalGrupo);
taskRouter.put('/auth/grupos/:grupoId/cadastro-fiscal', ...A, validateParams(grupoIdParams), validateBody(cadastroFiscalBody), putCadastroFiscalGrupo);
// Must be registered before nothing in particular — distinct path segment, but
// kept next to getGrupo since it is the same resource read from the caller's
// own-access angle.
taskRouter.get('/auth/grupos/:grupoId/minhas-permissoes', ...A, validateParams(grupoIdParams),                   getMinhasPermissoesGrupo);
// Afiliação (2026-10-23): "Vender a Feirinha" — só existe no grupo da plataforma (GRUPO_PLATAFORMA_ID).
taskRouter.get ('/auth/grupos/:grupoId/afiliacao',        ...A, validateParams(grupoIdParams),                   getAfiliacao);
taskRouter.post('/auth/grupos/:grupoId/afiliacao/aceite', ...A, validateParams(grupoIdParams),                   aceitarAfiliacao);
// D71 (2026-10-24): aba "Indicações", cupom na assinatura e operação dos cupons.
taskRouter.get ('/auth/afiliacao/vendedora',             ...A,                                                  getSouVendedora);
taskRouter.get ('/auth/afiliacao/painel',                ...A,                                                  getPainelAfiliacao);
taskRouter.post('/auth/assinatura/cupom',                ...A, validateBody(aplicarCupomBody),                  aplicarCupomAssinatura);
taskRouter.get ('/auth/afiliacao/cupons',                ...A,                                                  listCuponsAfiliacao);
taskRouter.put ('/auth/afiliacao/cupons/:cupomId/ativo', ...A, validateParams(cupomIdParams), validateBody(cupomAtivoBody), setCupomAtivo);
taskRouter.put('/auth/grupos/:grupoId',  ...A, validateParams(grupoIdParams), validateBody(updateGrupoBody),     updateGrupo);

// ── Grupo sub-resources ────────────────────────────────────────────────────
taskRouter.put('/auth/grupos/:grupoId/nome',                        ...A, validateParams(grupoIdParams),       validateBody(updateNomeBody),     updateGrupoNome);
taskRouter.put('/auth/grupos/:grupoId/bio',                         ...A, validateParams(grupoIdParams),       validateBody(updateGrupoBioBody), updateGrupoBio);
// Horário dos pedidos (gates the grupo's listings in the feirinha) + entregas.
taskRouter.put('/auth/grupos/:grupoId/horarios',                    ...A, validateParams(grupoIdParams),       validateBody(updateHorariosBody), updateGrupoHorarios);
// Split de pagamento do grupo — % de cada venda grupo-branded que fica com o
// grupo (o restante vai ao produtor). Leitura: qualquer membro; escrita: quem
// gerencia o perfil (validado no service).
taskRouter.get('/auth/grupos/:grupoId/comissao',                    ...A, validateParams(grupoIdParams),                                         getGrupoComissao);
taskRouter.put('/auth/grupos/:grupoId/comissao',                    ...A, validateParams(grupoIdParams),       validateBody(setGrupoComissaoBody), setGrupoComissao);

taskRouter.post('/auth/grupos/:grupoId/enderecos/preview',          ...A, validateParams(grupoIdParams),       validateBody(cepPreviewBody),     previewGrupoCep);
taskRouter.get('/auth/grupos/:grupoId/enderecos',                   ...A, validateParams(grupoIdParams),                                         listGrupoEnderecos);
taskRouter.post('/auth/grupos/:grupoId/enderecos',                  ...A, validateParams(grupoIdParams),       validateBody(addEnderecoBody),    addGrupoEndereco);
taskRouter.delete('/auth/grupos/:grupoId/enderecos/:enderecoId',    ...A, validateParams(grupoEnderecoParams),                                   removeGrupoEndereco);
// Which address the identity header displays (one per grupo).
taskRouter.put('/auth/grupos/:grupoId/enderecos/:enderecoId/principal', ...A, validateParams(grupoEnderecoParams),                               setGrupoEnderecoPrincipal);

taskRouter.get('/auth/grupos/:grupoId/social-profiles',                     ...A, validateParams(grupoIdParams),                                  listGrupoSocials);
taskRouter.post('/auth/grupos/:grupoId/social-profiles',                    ...A, validateParams(grupoIdParams),     validateBody(socialProfileBody), addGrupoSocial);
taskRouter.delete('/auth/grupos/:grupoId/social-profiles/:socialProfileId', ...A, validateParams(grupoSocialParams),                               removeGrupoSocial);

taskRouter.get('/auth/grupos/:grupoId/whatsapp',                    ...A, validateParams(grupoIdParams),         listGrupoWhatsapps);
taskRouter.post('/auth/grupos/:grupoId/whatsapp',                   ...A, validateParams(grupoIdParams),         validateBody(whatsappBody), addGrupoWhatsapp);
taskRouter.delete('/auth/grupos/:grupoId/whatsapp/:whatsappId',     ...A, validateParams(grupoWhatsappParams),    removeGrupoWhatsapp);

taskRouter.get('/auth/grupos/:grupoId/logo',                        ...A, validateParams(grupoIdParams),         getGrupoLogo);
taskRouter.put('/auth/grupos/:grupoId/logo',                        ...A, validateParams(grupoIdParams),         validateBody(setAvatarBody), setGrupoLogo);
taskRouter.delete('/auth/grupos/:grupoId/logo',                     ...A, validateParams(grupoIdParams),         clearGrupoLogo);

// ── Grupo member access ────────────────────────────────────────────────────
taskRouter.get('/auth/access/funcionalidades',                              ...A, listFuncionalidadesAuth);
taskRouter.get('/auth/access/acessos',                                      ...A, listAcessosAuth);

taskRouter.post('/auth/grupos/:grupoId/convites/aceitar',                   ...A, validateParams(grupoIdParams),    acceptGrupoConvite);
taskRouter.post('/auth/grupos/:grupoId/convites/recusar',                   ...A, validateParams(grupoIdParams),    declineGrupoConvite);
taskRouter.post('/auth/grupos/:grupoId/sair',                               ...A, validateParams(grupoIdParams),    leaveGrupo);
// "Knock": a member asks the managers for a permission (notifies them once per window).
taskRouter.post('/auth/grupos/:grupoId/pedir-acesso',                       ...A, validateParams(grupoIdParams),    pedirAcessoGrupo);
taskRouter.get('/auth/grupos/:grupoId/pedidos-acesso',                      ...A, validateParams(grupoIdParams),    listPedidosAcessoGrupo);
taskRouter.get('/auth/grupos/:grupoId/members',                             ...A, validateParams(grupoIdParams),    listGrupoMembers);
// Busca de pessoas para convidar: teto por usuária (o serviço já não procura
// e-mail por pedaço; isto fecha a enumeração de nomes por força bruta).
taskRouter.get('/auth/grupos/:grupoId/members/search',                      ...A, validateParams(grupoIdParams),    createUserRateLimiter(60 * 1000, 30, 'Máximo 30 buscas de pessoas por minuto'), searchGrupoUserCandidates);
// Histórico de acessos de um membro (o "i") e quem já saiu do grupo (2026-10-22).
taskRouter.get('/auth/grupos/:grupoId/members/antigos',                     ...A, validateParams(grupoIdParams),    listGrupoExMembros);
taskRouter.get('/auth/grupos/:grupoId/members/:usuarioId/historico',        ...A, validateParams(grupoMembroParams), getGrupoMembroHistorico);
taskRouter.post('/auth/grupos/:grupoId/grants',                             ...A, validateParams(grupoIdParams),    validateBody(grantAccessBody), grantGrupoMemberAccess);
taskRouter.delete('/auth/grupos/:grupoId/grants/:grantId',                  ...A, validateParams(grupoGrantParams), revokeGrupoMemberAccess);
// Pessoas do grupo (D42): quem produz/vende pelo grupo, com ou sem conta.
// Listar = qualquer membro; gerir = canManage (quadro de membros).
taskRouter.get('/auth/grupos/:grupoId/pessoas',                             ...A, validateParams(grupoIdParams),    listGrupoPessoas);
taskRouter.post('/auth/grupos/:grupoId/pessoas',                            ...A, validateParams(grupoIdParams),    validateBody(grupoPessoaBody), createGrupoPessoa);
taskRouter.put('/auth/grupos/:grupoId/pessoas/:pessoaId',                   ...A, validateParams(grupoPessoaParams), validateBody(grupoPessoaUpdateBody), updateGrupoPessoa);
taskRouter.delete('/auth/grupos/:grupoId/pessoas/:pessoaId',                ...A, validateParams(grupoPessoaParams), deleteGrupoPessoa);
taskRouter.post('/auth/grupos/:grupoId/pessoas/:pessoaId/vincular',         ...A, validateParams(grupoPessoaParams), validateBody(grupoPessoaVincularBody), vincularGrupoPessoa);
taskRouter.post('/auth/grupos/:grupoId/pessoas/:pessoaId/desvincular',      ...A, validateParams(grupoPessoaParams), desvincularGrupoPessoa);
// Auditoria (2026-09-06): histórico da chave Pix (gerência ou financeiro/visualizar)
// e anúncios excluídos do grupo (gerência) — os que caíram com uma pessoa removida.
taskRouter.get('/auth/grupos/:grupoId/pessoas/:pessoaId/pix-historico',     ...A, validateParams(grupoPessoaParams), listGrupoPessoaPixHistorico);
taskRouter.get('/auth/grupos/:grupoId/anuncios-excluidos',                  ...A, validateParams(grupoIdParams),    listGrupoAnunciosExcluidos);

// ── Plantas (Stage 1) ────────────────────────────────────────────────────────
// LGPD-aligned: plants default to private; only owner sees them until they
// explicitly opt in via PUT /:plantaId/public.
taskRouter.post  ('/auth/plantas',                              ...A, validateBody(createPlantaBody),                                     createPlanta);
taskRouter.get   ('/auth/plantas',                              ...A,                                                                     listMyPlantas);
taskRouter.get   ('/auth/plantas/public',                       ...A,                                                                     listPublicPlantas);
taskRouter.get   ('/auth/plantas/deleted',                      ...A,                                                                     listDeletedPlantas);
taskRouter.get   ('/auth/plantas/:plantaId',                    ...A, validateParams(plantaIdParams),                                     getPlanta);
taskRouter.put   ('/auth/plantas/:plantaId/public',             ...A, validateParams(plantaIdParams),     validateBody(setPlantaPublicBody),    setPlantaPublic);
taskRouter.put   ('/auth/plantas/:plantaId/visibility',         ...A, validateParams(plantaIdParams),     validateBody(setPlantaVisibilityBody), setPlantaVisibility);
// D42: "de quem é" a planta (pessoa do grupo) — lente do grupo dono, producao/gerenciar.
taskRouter.put   ('/auth/plantas/:plantaId/responsavel',        ...A, validateParams(plantaIdParams),     validateBody(responsavelBody),         setPlantaResponsavel);
taskRouter.get   ('/auth/plantas/:plantaId/visibility-proposal', ...A, validateParams(plantaIdParams),                                              getPlantaVisibilityProposal);
taskRouter.post  ('/auth/plantas/:plantaId/visibility-proposal', ...A, validateParams(plantaIdParams),     validateBody(proposePlantaVisibilityBody), proposePlantaVisibility);
taskRouter.post  ('/auth/plantas/:plantaId/visibility-proposal/:proposalId/vote', ...A, validateParams(plantaVisibilityProposalParams), validateBody(plantaVisibilityVoteBody), votePlantaVisibility);
taskRouter.delete('/auth/plantas/:plantaId/visibility-proposal/:proposalId',      ...A, validateParams(plantaVisibilityProposalParams),                                       cancelPlantaVisibilityProposal);
taskRouter.delete('/auth/plantas/:plantaId',                    ...A, validateParams(plantaIdParams),                                     removePlanta);
taskRouter.post  ('/auth/plantas/:plantaId/restaurar',          ...A, validateParams(plantaIdParams),                                     restorePlanta);
// Compartilhar com o grupo (header x-grupo-contexto = grupo alvo, grant
// producao/gerenciar) / devolver para a conta pessoal. Só quem cadastrou.
taskRouter.put   ('/auth/plantas/:plantaId/grupo',              ...A, validateParams(plantaIdParams),                                     compartilharPlantaComGrupo);
taskRouter.delete('/auth/plantas/:plantaId/grupo',              ...A, validateParams(plantaIdParams),                                     devolverPlantaDoGrupo);
// Migrar produção/anúncios pessoais para o grupo (2026-10-23; header
// x-grupo-contexto = grupo alvo). `plano` só mostra o conjunto que iria.
taskRouter.post  ('/auth/grupo/migracao/plano',                 ...A, validateBody(migracaoGrupoBody),                                       planejarMigracaoGrupo);
taskRouter.post  ('/auth/grupo/migracao',                       ...A, validateBody(migracaoGrupoBody),                                       migrarParaGrupo);

taskRouter.put   ('/auth/plantas/:plantaId/nome',               ...A, validateParams(plantaIdParams),     validateBody(updatePlantaNomeBody),      updatePlantaNome);
taskRouter.put   ('/auth/plantas/:plantaId/descricao',          ...A, validateParams(plantaIdParams),     validateBody(updatePlantaDescricaoBody), updatePlantaDescricao);
taskRouter.put   ('/auth/plantas/:plantaId/especie',            ...A, validateParams(plantaIdParams),     validateBody(updatePlantaEspecieBody),   updatePlantaEspecie);
taskRouter.put   ('/auth/plantas/:plantaId/variedade',          ...A, validateParams(plantaIdParams),     validateBody(updatePlantaVariedadeBody), updatePlantaVariedade);

taskRouter.get   ('/auth/plantas/:plantaId/imagens',                       ...A, validateParams(plantaIdParams),                                            listPlantaImagens);
taskRouter.post  ('/auth/plantas/:plantaId/imagens',                       ...A, validateParams(plantaIdParams),     validateBody(addPlantaImagemBody),     addPlantaImagem);
taskRouter.put   ('/auth/plantas/:plantaId/imagens/:plantaImagemId/principal', ...A, validateParams(plantaImagemParams),                                     setPlantaImagemPrincipal);
taskRouter.delete('/auth/plantas/:plantaId/imagens/:plantaImagemId',       ...A, validateParams(plantaImagemParams),                                        removePlantaImagem);

// Atividades (produção) de uma planta — ?tipo= filtra.
taskRouter.get   ('/auth/plantas/:plantaId/atividades',         ...A, validateParams(plantaIdParams),                                       listAtividadesByPlanta);
taskRouter.get   ('/auth/plantas/:plantaId/atividades/deleted', ...A, validateParams(plantaIdParams),                                       listDeletedAtividadesByPlanta);

// ── Produtos artesanais (handmade products; no species, only fabricações) ──
// Same privacy model as plantas: created private; owner opts in via visibility.
taskRouter.post  ('/auth/produtos-artesanais',                          ...A, validateBody(createProdutoArtesanalBody),                                       createProdutoArtesanal);
taskRouter.get   ('/auth/produtos-artesanais',                          ...A,                                                                                 listMyProdutosArtesanais);
taskRouter.get   ('/auth/produtos-artesanais/public',                   ...A,                                                                                 listPublicProdutosArtesanais);
taskRouter.get   ('/auth/produtos-artesanais/deleted',                  ...A,                                                                                 listDeletedProdutosArtesanais);
taskRouter.get   ('/auth/produtos-artesanais/:produtoArtesanalId',      ...A, validateParams(produtoArtesanalIdParams),                                       getProdutoArtesanal);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/public',     ...A, validateParams(produtoArtesanalIdParams), validateBody(setProdutoArtesanalPublicBody),     setProdutoArtesanalPublic);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/visibility', ...A, validateParams(produtoArtesanalIdParams), validateBody(setProdutoArtesanalVisibilityBody), setProdutoArtesanalVisibility);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/responsavel', ...A, validateParams(produtoArtesanalIdParams), validateBody(responsavelBody),                  setProdutoArtesanalResponsavel);
taskRouter.delete('/auth/produtos-artesanais/:produtoArtesanalId',      ...A, validateParams(produtoArtesanalIdParams),                                       removeProdutoArtesanal);
taskRouter.post  ('/auth/produtos-artesanais/:produtoArtesanalId/restaurar',  ...A, validateParams(produtoArtesanalIdParams),                                 restoreProdutoArtesanal);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/grupo',      ...A, validateParams(produtoArtesanalIdParams),                                 compartilharProdutoArtesanalComGrupo);
taskRouter.delete('/auth/produtos-artesanais/:produtoArtesanalId/grupo',      ...A, validateParams(produtoArtesanalIdParams),                                 devolverProdutoArtesanalDoGrupo);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/nome',       ...A, validateParams(produtoArtesanalIdParams), validateBody(updateProdutoArtesanalNomeBody),      updateProdutoArtesanalNome);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/descricao',  ...A, validateParams(produtoArtesanalIdParams), validateBody(updateProdutoArtesanalDescricaoBody), updateProdutoArtesanalDescricao);
taskRouter.get   ('/auth/produtos-artesanais/:produtoArtesanalId/imagens',                              ...A, validateParams(produtoArtesanalIdParams),                                    listProdutoArtesanalImagens);
taskRouter.post  ('/auth/produtos-artesanais/:produtoArtesanalId/imagens',                              ...A, validateParams(produtoArtesanalIdParams), validateBody(addProdutoArtesanalImagemBody), addProdutoArtesanalImagem);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/imagens/:produtoArtesanalImagemId/principal', ...A, validateParams(produtoArtesanalImagemParams),                          setProdutoArtesanalImagemPrincipal);
taskRouter.delete('/auth/produtos-artesanais/:produtoArtesanalId/imagens/:produtoArtesanalImagemId',    ...A, validateParams(produtoArtesanalImagemParams),                                removeProdutoArtesanalImagem);
// Atividades (fabricações) de um produto artesanal.
taskRouter.get   ('/auth/produtos-artesanais/:produtoArtesanalId/atividades',         ...A, validateParams(produtoArtesanalIdParams),                          listAtividadesByProdutoArtesanal);
taskRouter.get   ('/auth/produtos-artesanais/:produtoArtesanalId/atividades/deleted', ...A, validateParams(produtoArtesanalIdParams),                          listDeletedAtividadesByProdutoArtesanal);

// ── Espécie / Variedade (shared botanical catalog) ──────────────────────────
// Read-write to the community-contributed Especie + Variedade tables. Used by
// the planta create flow to explicitly link a plant to its species & variety
// (instead of accepting free-text scientific names that would silently create
// duplicate especie rows).
taskRouter.get   ('/auth/especies/search',                                ...A,                                                                       searchEspecies);
taskRouter.post  ('/auth/especies',                                       ...A, validateBody(createEspecieBody),                                      createEspecie);
taskRouter.get   ('/auth/especies/:especieId/variedades',                 ...A, validateParams(especieIdParams),                                      listVariedadesForEspecie);
taskRouter.post  ('/auth/especies/:especieId/variedades',                 ...A, validateParams(especieIdParams), validateBody(createVariedadeBody),   createVariedade);


// Planta-admin: species deduplication. Gated by the planta_admin/gerenciar grant.
taskRouter.get   ('/admin/especies/unificacoes', authenticateSession, requireGrant('planta_admin', 'gerenciar'),                          listEspecieUnificacoes);
taskRouter.post  ('/admin/especies/unificar',    authenticateSession, requireGrant('planta_admin', 'gerenciar'), validateBody(mergeEspeciesBody), mergeEspecies);
taskRouter.post  ('/admin/especies/unificacoes/:unificacaoId/desfazer', authenticateSession, requireGrant('planta_admin', 'gerenciar'), validateParams(unificacaoIdParams), desfazerUnificacao);

// ── Contexto geográfico (clima / solo / localização) ────────────────────────
// Geographic context for especie_* observations: a Köppen climate reference,
// coordinate classification, observation-location records, and short-range
// weather forecasts. clima/lat,lon classification feeds the planta create flow.
taskRouter.get   ('/auth/clima',                            ...A,                                          listClimas);
taskRouter.get   ('/auth/clima/classificar',                ...A,                                          classifyClima);
taskRouter.get   ('/auth/clima/codigo/:koppenCode',         ...A, validateParams(koppenCodeParams),        getClimaByCode);
taskRouter.post  ('/auth/localizacoes',                     ...A, validateBody(createLocalizacaoBody),     createLocalizacao);
taskRouter.get   ('/auth/localizacoes/:localizacaoId',      ...A, validateParams(localizacaoIdParams),     getLocalizacao);
taskRouter.get   ('/auth/previsao-tempo',                   ...A,                                          getPrevisaoTempo);
// ZARC planting-risk zoning: assess a planting date against the official
// low-climate-risk window, list every window for a coordinate's município, or
// ask "what can I plant here now?" (o-que-plantar).
taskRouter.get   ('/auth/zarc/avaliar',                     ...A,                                          assessZarc);
taskRouter.get   ('/auth/zarc/recomendacoes',               ...A,                                          listZarcRecomendacoes);
taskRouter.get   ('/auth/zarc/o-que-plantar',               ...A,                                          recommendZarcCrops);
taskRouter.get   ('/auth/zarc/municipios',                  ...A,                                          searchZarcMunicipios);
// Coordenada do device → município: o "pin" de localização do comprador no
// Mercado, que decide quais vendedores entregam/atendem retirada para ele.
taskRouter.get   ('/auth/geo/municipio',                    ...A,                                          getMunicipioPorCoordenada);
// Sem GPS (navegador embutido do Instagram etc.): sugestão pela rede.
taskRouter.get   ('/auth/geo/municipio/sugerido',           ...A,                                          getMunicipioSugerido);
// Versões públicas dos três acima, para a feirinha deslogada escolher a cidade
// (ver o bloco "Município do comprador" em geo.controllers.ts). Sem dado de
// usuário; o risco é abuso de serviço externo, daí os limitadores por IP: a
// reversão de coordenada é a cara (LocationIQ) e leva o limite mais apertado.
const geoMunicipiosPublicoLimiter = createIPRateLimiter(60 * 1000, 30, 'Muitas buscas de município deste IP; tente em um minuto');
const geoCoordenadaPublicoLimiter = createIPRateLimiter(60 * 1000, 10, 'Muitas consultas de localização deste IP; tente em um minuto');
const geoSugeridoPublicoLimiter = createIPRateLimiter(60 * 1000, 20, 'Muitas consultas de localização deste IP; tente em um minuto');
taskRouter.get   ('/geo/municipios',                        geoMunicipiosPublicoLimiter, monitorThreats, searchMunicipiosPublico);
taskRouter.get   ('/geo/municipio',                         geoCoordenadaPublicoLimiter, monitorThreats, getMunicipioPorCoordenadaPublico);
taskRouter.get   ('/geo/municipio/sugerido',                geoSugeridoPublicoLimiter,   monitorThreats, getMunicipioSugeridoPublico);
taskRouter.get   ('/auth/zarc/culturas',                    ...A,                                          searchZarcCulturas);
taskRouter.get   ('/auth/zarc/risco-anual',                 ...A,                                          getZarcRiscoAnual);

// ── Marketplace (produto_venda + compra + Pix manual + avaliações) ─
// Public storefront — no auth, so logged-out visitors can browse on the login
// screen. Buying still requires login (the client routes the buy through auth).
taskRouter.get   ('/produtos',                       catalogoPublicoLimiter, searchProdutosPublic);
// Página pública do anúncio (card deslogado com "Entrar para comprar").
taskRouter.get   ('/produtos/:produtoId',            catalogoPublicoLimiter, validateParams(produtoIdParams), getProdutoPublico);
// Proveniência dos anúncios na vitrine deslogada — leitura sem auth dos
// registros public (promovidos ao serem vinculados a um anúncio). O
// ResourceAuthService trata viewer null: privado/denunciado seguem 403.
taskRouter.get   ('/atividades/:atividadeId',                validateParams(atividadeIdParams),      getAtividadePublic);
taskRouter.get   ('/atividades/:atividadeId/imagens',        validateParams(atividadeIdParams),      listAtividadeImagensPublic);
taskRouter.get   ('/atividades/:atividadeId/comentarios',    validateParams(atividadeIdParams),      listAtividadeComentariosPublic);
taskRouter.get   ('/auth/produtos',                  ...A,                                                        searchProdutos);
taskRouter.get   ('/auth/produtos/meus',             ...A,                                                        listMeusProdutos);
// D67 (2026-10-16): os cards da tela de Produção — todo anúncio da lente com as produções vinculadas.
taskRouter.get   ('/auth/produtos/producao',         ...A,                                                        listProdutosProducao);
// Lixeira de Meus/Nossos anúncios (excluídos, recuperáveis) — antes de /:produtoId.
taskRouter.get   ('/auth/produtos/excluidos',        ...A,                                                        listProdutosExcluidos);
taskRouter.post  ('/auth/produtos/:produtoId/restaurar', ...A, validateParams(produtoIdParams),                   restaurarProduto);
// Lens approval flow — fila de aprovação + stamp (grupo `produtos/aprovar`).
taskRouter.get   ('/auth/produtos/aprovacao',        ...A,                                                        listProdutosPendentesAprovacao);
taskRouter.post  ('/auth/produtos/:produtoId/aprovar', ...A, validateParams(produtoIdParams),                     aprovarProduto);
// The same queue's other outcome. Same grant (`produtos / aprovar`), checked in
// the controller; the optional `motivo` becomes the submitter's notificacao.
taskRouter.post  ('/auth/produtos/:produtoId/reprovar', ...A, validateParams(produtoIdParams), validateBody(reprovarProdutoBody), reprovarProduto);
taskRouter.get   ('/auth/produtos/:produtoId/historico', ...A, validateParams(produtoIdParams),                   getProdutoHistorico);
taskRouter.get   ('/auth/produtos/:produtoId/responsavel-historico', ...A, validateParams(produtoIdParams),       getProdutoResponsavelHistorico);
// 2026-10-23: trocar o "de quem é" sem voltar à fila de aprovação (produtos/gerenciar no grupo do anúncio).
taskRouter.put   ('/auth/produtos/:produtoId/responsavel', ...A, validateParams(produtoIdParams), validateBody(produtoResponsavelBody), setProdutoResponsavel);
taskRouter.post  ('/auth/produtos',                  ...A, validateBody(createProdutoBody),                       createProduto);
taskRouter.get   ('/auth/produtos/:produtoId',       ...A, validateParams(produtoIdParams),                       getProduto);
taskRouter.put   ('/auth/produtos/:produtoId',       ...A, validateParams(produtoIdParams), validateBody(updateProdutoBody), updateProduto);
taskRouter.delete('/auth/produtos/:produtoId',       ...A, validateParams(produtoIdParams),                       deleteProduto);
taskRouter.get   ('/auth/produtos/:produtoId/avaliacoes', ...A, validateParams(produtoIdParams),                  listAvaliacoes);
taskRouter.post  ('/auth/produtos/:produtoId/avaliacoes', ...A, validateParams(produtoIdParams), validateBody(avaliarProdutoBody), avaliarProduto);
taskRouter.post  ('/auth/avaliacoes/:avaliacaoId/comentarios', ...A, validateParams(avaliacaoIdParams), validateBody(comentarAvaliacaoBody), comentarAvaliacao);
taskRouter.post  ('/auth/produtos/:produtoId/imagens',              ...A, validateParams(produtoIdParams), validateBody(addProdutoImagemBody), addProdutoImagem);
taskRouter.delete('/auth/produtos/:produtoId/imagens/:imagemId',    ...A, validateParams(produtoImagemParams),                       removeProdutoImagem);
taskRouter.put   ('/auth/produtos/:produtoId/imagens/:imagemId/principal', ...A, validateParams(produtoImagemParams),               setProdutoImagemPrincipal);

// Denúncia (one per produto per user). The detailed queue lives behind the
// moderation routes further down; this is the buyer-facing "Denunciar" action.
taskRouter.post  ('/auth/produtos/:produtoId/denuncias', ...A, validateParams(produtoIdParams),                    fileDenunciaProduto);

// Sementes — autorização de vendedor (Lei 10.711/2003 + Lei 11.326/2006).
// User-facing endpoints: any signed-in user can submit a request or check
// their own status.
taskRouter.post  ('/auth/sementes/autorizacao',                ...A,                                              requestSementesAutorizacao);
taskRouter.get   ('/auth/sementes/autorizacao/minhas',         ...A,                                              listMinhasSementesAutorizacoes);
taskRouter.get   ('/auth/sementes/autorizacao/status',         ...A,                                              getSementesAutorizacaoStatus);
// Moderation queue — gated by the `moderacao / gerenciar` grant (same
// `requireGrant(funcionalidade, acesso)` middleware the security dashboard
// uses for `seguranca / gerenciar`). Only users with this grant see /moderacao
// in the frontend's TopMenu and can call these endpoints.
taskRouter.get   ('/auth/sementes/autorizacao',                ...A, requireGrant('moderacao', 'gerenciar'),       listSementesAutorizacoes);
taskRouter.post  ('/auth/sementes/autorizacao/:autorizacaoId/aprovar',  ...A, requireGrant('moderacao', 'gerenciar'), approveSementesAutorizacao);
taskRouter.post  ('/auth/sementes/autorizacao/:autorizacaoId/rejeitar', ...A, requireGrant('moderacao', 'gerenciar'), rejectSementesAutorizacao);
taskRouter.post  ('/auth/sementes/autorizacao/:autorizacaoId/revogar',  ...A, requireGrant('moderacao', 'gerenciar'), revokeSementesAutorizacao);
taskRouter.post  ('/auth/sementes/autorizacao/:autorizacaoId/reativar', ...A, requireGrant('moderacao', 'gerenciar'), reactivateSementesAutorizacao);

// Vendedor — fila de aprovação manual (Tier 0 do onboarding do marketplace).
// Mesmo desenho da fila de sementes: o usuário solicita com documentos, um
// moderador aprova/rejeita/revoga. GET /auth/vendedor/tier devolve o
// checklist completo de tiers (anunciar / receber / categorias restritas)
// que a tela "Quero vender" renderiza.
taskRouter.post  ('/auth/vendedor/autorizacao',                ...A,                                              requestVendedorAutorizacao);
taskRouter.get   ('/auth/vendedor/autorizacao/minhas',         ...A,                                              listMinhasVendedorAutorizacoes);
taskRouter.get   ('/auth/vendedor/tier',                       ...A,                                              getVendedorTierStatus);
taskRouter.get   ('/auth/vendedor/autorizacao',                ...A, requireGrant('moderacao', 'gerenciar'),       listVendedorAutorizacoes);
taskRouter.post  ('/auth/vendedor/autorizacao/:autorizacaoId/aprovar',  ...A, requireGrant('moderacao', 'gerenciar'), approveVendedorAutorizacao);
taskRouter.post  ('/auth/vendedor/autorizacao/:autorizacaoId/rejeitar', ...A, requireGrant('moderacao', 'gerenciar'), rejectVendedorAutorizacao);
taskRouter.post  ('/auth/vendedor/autorizacao/:autorizacaoId/revogar',  ...A, requireGrant('moderacao', 'gerenciar'), revokeVendedorAutorizacao);
taskRouter.post  ('/auth/vendedor/autorizacao/:autorizacaoId/reativar', ...A, requireGrant('moderacao', 'gerenciar'), reactivateVendedorAutorizacao);
// Documentos da solicitação são RETIDOS após a decisão (registro de quem
// vende — ver vendedorAutorizacaoService); só saem pelo proxy autenticado.

// Grupo vendedor — autorização de venda do GRUPO: o dono solicita, um admin
// da plataforma (grant moderacao/gerenciar) aprova/rejeita/revoga na aba
// Grupos do /moderacao. Anúncio grupo-branded exige o grupo aprovado ALÉM da
// aprovação pessoal de quem anuncia.
// ── Identidade do usuário (documento no bucket privado) ─────────────────────
// Exigida para agir sob a lente de grupo (gate em resolveGrupoContexto*);
// aprovada por quem modera a entrada de vendedores. O upload do documento da
// SOLICITAÇÃO de vendedor também vive aqui (mesmo pipeline privado).
taskRouter.post  ('/auth/identidade/documento',                ...A, uploadImageLimiter, uploadComprovante.single('file'), enviarDocumentoIdentidade);
taskRouter.get   ('/auth/identidade',                          ...A,                                                       getIdentidade);
taskRouter.get   ('/auth/moderacao/identidades',               ...A, requireGrant('moderacao', 'gerenciar'),               listIdentidades);
taskRouter.post  ('/auth/moderacao/identidades/:id/aprovar',   ...A, requireGrant('moderacao', 'gerenciar'),               aprovarIdentidade);
taskRouter.post  ('/auth/moderacao/identidades/:id/rejeitar',  ...A, requireGrant('moderacao', 'gerenciar'),               rejeitarIdentidade);
// D57: recuperar o histórico de uma conta apagada com o mesmo CPF/CNPJ — só após identidade aprovada.
taskRouter.post  ('/auth/moderacao/identidades/:id/vincular-conta-anterior', ...A, requireGrant('moderacao', 'gerenciar'), vincularContaAnterior);
taskRouter.get   ('/auth/perfil/conta-anterior',                ...A,                                                       getMinhaContaAnterior);
taskRouter.get   ('/auth/moderacao/usuarios/:usuarioId/historico-exclusao', ...A, requireGrant('moderacao', 'gerenciar'), validateParams(usuarioIdParams), getHistoricoExclusaoUsuario);
taskRouter.get   ('/auth/moderacao/identidades/:id/arquivo',   ...A,                                                       baixarIdentidadeArquivo);
taskRouter.post  ('/auth/vendedor/autorizacao/documento',      ...A, uploadImageLimiter, uploadComprovante.single('file'), enviarDocumentoVendedor);
taskRouter.get   ('/auth/vendedor/autorizacao/:id/documentos/:docId/arquivo', ...A, requireGrant('moderacao', 'gerenciar'), baixarDocumentoVendedor);

taskRouter.post  ('/auth/grupos/:grupoId/vendedor-autorizacao',        ...A,                                        requestGrupoVendedorAutorizacao);
taskRouter.get   ('/auth/grupos/:grupoId/vendedor-autorizacao/status', ...A,                                        getGrupoVendedorAutorizacaoStatus);
// Rateio grupo→produtor (Pix manual): pendências derivadas dos splits
// congelados; lote pago pelo admin financeiro; comprovante privado (proxy);
// confirmação exclusiva do produtor. Grants checados no service.
taskRouter.get   ('/auth/grupos/:grupoId/repasses/pendencias', ...A,                                     getGrupoRepassePendencias);
// D42: "Repasses por pessoa" — por favorecido (pessoa do grupo, com ou sem conta).
taskRouter.get   ('/auth/grupos/:grupoId/repasses/por-pessoa', ...A,                                     getGrupoRepassesPorPessoa);
taskRouter.get   ('/auth/grupos/:grupoId/repasses/atraso',     ...A,                                     getGrupoRepasseAtraso);
// D53: o "i" da tela de repasses (financeiro/visualizar) e o histórico de quem teve a funcionalidade.
taskRouter.get   ('/auth/grupos/:grupoId/repasses/politica',   ...A,                                     getGrupoRepassePolitica);
taskRouter.get   ('/auth/grupos/:grupoId/grants/historico',    ...A, validateParams(grupoIdParams),      listGrupoGrantsHistorico);
// D53: e-mail de avisos — descadastro pelo link do e-mail (público, token assinado) e estado/ajuste pela conta.
taskRouter.post  ('/avisos/email/descadastrar',                                                          descadastrarEmailAviso);
taskRouter.get   ('/auth/avisos/email',                        ...A,                                     getEmailAvisos);
taskRouter.put   ('/auth/avisos/email/:categoria',             ...A,                                     setEmailAviso);
// Moderação: grupos há mais de um mês sem repassar o quinhão (aba Repasses).
taskRouter.get   ('/auth/moderacao/repasses-atrasados',        ...A, requireGrant('moderacao', 'gerenciar'), listRepassesAtrasadosModeracao);
taskRouter.get   ('/auth/grupos/:grupoId/repasses',            ...A,                                     listGrupoRepasses);
taskRouter.post  ('/auth/grupos/:grupoId/repasses',            ...A,                                     pagarGrupoRepasse);
taskRouter.post  ('/auth/repasses-lote/:loteId/comprovante/arquivo', ...A, uploadImageLimiter, uploadComprovante.single('file'), enviarComprovanteRepasse);
taskRouter.post  ('/auth/repasses-lote/:loteId/confirmar',     ...A,                                     confirmarGrupoRepasse);
taskRouter.post  ('/auth/repasses-lote/:loteId/contestar',     ...A,                                     contestarGrupoRepasse);
taskRouter.post  ('/auth/repasses-lote/:loteId/comprovante/:comprovanteId/rejeitar', ...A,             rejeitarComprovanteRepasse);
taskRouter.get   ('/auth/repasses-lote/meus',                  ...A,                                     meusRepasses);
taskRouter.get   ('/auth/repasses-lote/:loteId/comprovantes/:imagemId/arquivo', ...A,                    baixarComprovanteRepasse);
// QR do lote arquivado no ato do pagamento (auditoria) — produtor favorecido
// ou financeiro/visualizar no grupo.
taskRouter.get   ('/auth/repasses-lote/:loteId/qrcode/arquivo',               ...A,                    baixarQrCodeRepasse);
taskRouter.get   ('/auth/grupo-vendedor/autorizacao',                  ...A, requireGrant('moderacao', 'gerenciar'), listGrupoVendedorAutorizacoes);
taskRouter.post  ('/auth/grupo-vendedor/autorizacao/:autorizacaoId/aprovar',  ...A, requireGrant('moderacao', 'gerenciar'), approveGrupoVendedorAutorizacao);
taskRouter.post  ('/auth/grupo-vendedor/autorizacao/:autorizacaoId/rejeitar', ...A, requireGrant('moderacao', 'gerenciar'), rejectGrupoVendedorAutorizacao);
taskRouter.post  ('/auth/grupo-vendedor/autorizacao/:autorizacaoId/revogar',  ...A, requireGrant('moderacao', 'gerenciar'), revokeGrupoVendedorAutorizacao);
taskRouter.post  ('/auth/grupo-vendedor/autorizacao/:autorizacaoId/reativar', ...A, requireGrant('moderacao', 'gerenciar'), reactivateGrupoVendedorAutorizacao);

// Denúncias — moderation queue + review action (same grant gate).
taskRouter.get   ('/auth/denuncias',                           ...A, requireGrant('moderacao', 'gerenciar'),       listDenuncias);
taskRouter.post  ('/auth/denuncias/:denunciaId/review',        ...A, requireGrant('moderacao', 'gerenciar'),       reviewDenuncia);

taskRouter.get   ('/auth/compras/minhas',            ...A,                                                        listMinhasCompras);
taskRouter.get   ('/auth/compras/vendas',            ...A,                                                        listMinhasVendas);
// CSV das próprias vendas por período (lente: vendas do grupo) — grava user_activity_log.
taskRouter.get   ('/auth/compras/vendas.csv',        ...A,                                                        baixarCsvVendas);
// Aba Entregas — fila de hand-off (pedidos pagos aguardando retirada/postagem/
// entrega) e histórico com totais por entregador. Registradas antes de
// /auth/compras/:compraId para "entregas" não ser capturado como compraId.
taskRouter.get   ('/auth/compras/entregas',            ...A,                                                      listEntregas);
taskRouter.get   ('/auth/compras/entregas/historico',  ...A,                                                      listEntregasHistorico);
taskRouter.post  ('/auth/compras',                   ...A, validateBody(createCompraBody),                        createCompra);
taskRouter.post  ('/auth/compras/carrinho',          ...A, validateBody(createCarrinhoBody),                      createCarrinho);
// Avaliação de entrega do carrinho — métodos por vendedor (local × correios
// com cotação) + itens sem opção de entrega para o endereço do comprador.
taskRouter.post  ('/auth/compras/frete',             ...A, validateBody(avaliarFreteBody),                        avaliarFrete);

// Assinaturas (D35/D40): a receita da plataforma é a MENSALIDADE de quem vende,
// não comissão por venda. A pessoa vê a própria; o admin financeiro registra
// Pix/cortesia. (As rotas GET/PUT /auth/financeiro/comissao foram removidas.)
taskRouter.get   ('/auth/assinatura/minha',          ...A,                                                        getMinhaAssinatura);
taskRouter.get   ('/auth/financeiro/assinaturas',    ...A, requireGrant('financeiro', 'gerenciar'),               listAssinaturas);
taskRouter.get   ('/auth/financeiro/assinaturas/historico', ...A, requireGrant('financeiro', 'gerenciar'),        getAssinaturaHistorico);
taskRouter.post  ('/auth/financeiro/assinaturas',    ...A, requireGrant('financeiro', 'gerenciar'), validateBody(registrarAssinaturaBody), registrarAssinatura);
// Cobrança Pix da mensalidade (2026-10-22): QR dinâmico no banco da plataforma,
// confirmado pelo banco — o mesmo caminho do pagamento de um pedido.
taskRouter.post  ('/auth/assinatura/cobranca',                       ...A, uploadImageLimiter,                                                            criarCobrancaAssinatura);
taskRouter.get   ('/auth/assinatura/cobrancas',                      ...A,                                                                                listCobrancasAssinatura);
taskRouter.get   ('/auth/assinatura/cobrancas/:id/situacao',         ...A, validateParams(comprovanteAssinaturaIdParams),                                situacaoCobrancaAssinatura);
taskRouter.post  ('/auth/assinatura/cobrancas/:id/cancelar',         ...A, validateParams(comprovanteAssinaturaIdParams),                                cancelarCobrancaAssinatura);
// Comprovante do Pix da mensalidade: quem vende anexa (perfil / dados do grupo,
// bucket privado); o admin financeiro confere o extrato e confirma (gera a
// linha em assinatura) ou recusa com motivo.
taskRouter.post  ('/auth/assinatura/comprovante/arquivo',            ...A, uploadImageLimiter, uploadComprovante.single('file'),                    enviarComprovanteAssinatura);
taskRouter.get   ('/auth/assinatura/comprovantes',                   ...A,                                                                          listMeusComprovantesAssinatura);
taskRouter.get   ('/auth/assinatura/comprovantes/:id/arquivo',       ...A, validateParams(comprovanteAssinaturaIdParams),                          baixarComprovanteAssinatura);
taskRouter.get   ('/auth/financeiro/assinaturas/comprovantes',       ...A, requireGrant('financeiro', 'gerenciar'),                                listComprovantesAssinatura);
taskRouter.get   ('/auth/financeiro/assinaturas/comprovantes/:id/arquivo', ...A, requireGrant('financeiro', 'gerenciar'), validateParams(comprovanteAssinaturaIdParams), baixarComprovanteAssinaturaFinanceiro);
taskRouter.post  ('/auth/financeiro/assinaturas/comprovantes/:id/confirmar', ...A, requireGrant('financeiro', 'gerenciar'), validateParams(comprovanteAssinaturaIdParams), validateBody(confirmarComprovanteAssinaturaBody), confirmarComprovanteAssinatura);
taskRouter.post  ('/auth/financeiro/assinaturas/comprovantes/:id/recusar',   ...A, requireGrant('financeiro', 'gerenciar'), validateParams(comprovanteAssinaturaIdParams), validateBody(recusarComprovanteAssinaturaBody),   recusarComprovanteAssinatura);

// Persistent shopping cart (frontend `CartStore` write-through). Distinct
// from `/auth/compras/carrinho` above, which is the *checkout* endpoint that
// turns a cart payload into compras + PIX charges.
taskRouter.get   ('/auth/carrinho',                          ...A,                                                                       getCarrinho);
taskRouter.delete('/auth/carrinho',                          ...A,                                                                       clearCarrinho);
taskRouter.put   ('/auth/carrinho/itens/:produtoId',         ...A, validateParams(produtoIdParams), validateBody(setCarrinhoItemBody),  setCarrinhoItem);
taskRouter.delete('/auth/carrinho/itens/:produtoId',         ...A, validateParams(produtoIdParams),                                     removeCarrinhoItem);
taskRouter.get   ('/auth/compras/:compraId',         ...A, validateParams(compraIdParams),                        getCompra);
// Modo PAGAMENTO_MANUAL: o comprador anexa o comprovante do Pix ao pedido
// (imagem já enviada via POST /imagens) e o vendedor dá a baixa depois de
// conferir; 403 nos outros modos.
taskRouter.post  ('/auth/compras/:compraId/comprovante', ...A, validateParams(compraIdParams), validateBody(comprovantePixBody), anexarComprovanteCompra);
taskRouter.post  ('/auth/compras/:compraId/comprovante/:comprovanteId/recusar', ...A, validateParams(comprovantePixParams), validateBody(recusarComprovanteBody), recusarComprovanteCompra);
// Upload + vínculo numa chamada só (multipart, aceita imagem ou PDF).
taskRouter.post  ('/auth/compras/:compraId/comprovante/arquivo', ...A, uploadImageLimiter, validateParams(compraIdParams), uploadComprovante.single('file'), enviarComprovanteCompra);
// Leitura do comprovante: proxy autenticado (o objeto no bucket é privado e
// não tem URL pública). Comprador ou seller party; streaming de imagem/PDF.
taskRouter.get   ('/auth/compras/:compraId/comprovantes/:imagemId/arquivo', ...A, validateParams(comprovanteArquivoParams), baixarComprovanteCompra);
// QR da cobrança arquivado no bucket privado na criação do pedido (auditoria):
// o PNG exatamente como o comprador viu. Comprador ou seller party.
taskRouter.get   ('/auth/compras/:compraId/qrcode/arquivo', ...A, validateParams(compraIdParams),                 baixarQrCodeCompra);
// Web push (avisos no celular): assinatura por navegador. A chave pública
// VAPID é dado público; assinar/remover exige sessão.
taskRouter.get   ('/auth/push/vapid-key',   ...A, getVapidKey);
taskRouter.post  ('/auth/push/subscribe',   ...A, subscribePush);
taskRouter.delete('/auth/push/subscribe',   ...A, unsubscribePush);
taskRouter.post  ('/auth/compras/:compraId/confirmar-pagamento', ...A, validateParams(compraIdParams),            confirmarPagamentoCompra);
// Pix pelo Open Finance (2026-10-13) — opção padrão de pagamento do pedido.
// A plataforma não recebe o dinheiro: um iniciador licenciado dispara o Pix
// do comprador direto para a chave do vendedor/grupo e avisa o resultado.
taskRouter.get   ('/auth/pagamento/config',                                   ...A,                                    configPagamento);
taskRouter.post  ('/auth/compras/:compraId/pagamento/open-finance',           ...A, validateParams(compraIdParams),    iniciarOpenFinance);
taskRouter.get   ('/auth/compras/:compraId/pagamento/open-finance',           ...A, validateParams(compraIdParams),    consultarOpenFinance);
// Webhook do iniciador (público; assinatura HMAC no header X-Assinatura).
taskRouter.post  ('/webhooks/open-finance', checkSecurityRestrictions, openFinanceWebhookLimiter,                    webhookOpenFinance);
// Conta bancária com API Pix (2026-10-21): confirmação automática pelo banco
// de quem vende. A pessoa em /auth/conta-bancaria; o grupo em
// /auth/grupos/:grupoId/conta-bancaria (quem gerencia o grupo). Salvar,
// ativar e remover exigem a senha. O webhook é público: o token da URL
// identifica a conta e o aviso é só gatilho (reconsulta no banco antes da
// baixa). A Efí chama `<url>/pix`; outras só `<url>` — as duas rotas valem.
taskRouter.get   ('/auth/conta-bancaria',                                     ...A,                                    situacaoContaBancaria);
taskRouter.put   ('/auth/conta-bancaria',                                     ...A, uploadImageLimiter, uploadCertificadoBanco.single('certificado'), salvarContaBancaria);
taskRouter.post  ('/auth/conta-bancaria/ativar',                              ...A, uploadImageLimiter,                 ativarContaBancaria);
taskRouter.delete('/auth/conta-bancaria',                                     ...A,                                    removerContaBancaria);
taskRouter.get   ('/auth/grupos/:grupoId/conta-bancaria',                     ...A, validateParams(grupoIdParams),     situacaoContaBancaria);
taskRouter.put   ('/auth/grupos/:grupoId/conta-bancaria',                     ...A, validateParams(grupoIdParams), uploadImageLimiter, uploadCertificadoBanco.single('certificado'), salvarContaBancaria);
taskRouter.post  ('/auth/grupos/:grupoId/conta-bancaria/ativar',              ...A, validateParams(grupoIdParams), uploadImageLimiter, ativarContaBancaria);
taskRouter.delete('/auth/grupos/:grupoId/conta-bancaria',                     ...A, validateParams(grupoIdParams),     removerContaBancaria);
taskRouter.get   ('/auth/compras/:compraId/pagamento/situacao',               ...A, validateParams(compraIdParams),    situacaoPagamentoCompra);
// Conta da PLATAFORMA (2026-10-22): recebe a mensalidade de quem vende pela
// mesma API Pix; só quem tem o grant financeiro/gerenciar mexe (e a senha).
taskRouter.get   ('/auth/financeiro/conta-bancaria',                          ...A, requireGrant('financeiro', 'gerenciar'),                                    situacaoContaBancaria);
taskRouter.put   ('/auth/financeiro/conta-bancaria',                          ...A, requireGrant('financeiro', 'gerenciar'), uploadImageLimiter, uploadCertificadoBanco.single('certificado'), salvarContaBancaria);
taskRouter.post  ('/auth/financeiro/conta-bancaria/ativar',                   ...A, requireGrant('financeiro', 'gerenciar'), uploadImageLimiter,                 ativarContaBancaria);
taskRouter.delete('/auth/financeiro/conta-bancaria',                          ...A, requireGrant('financeiro', 'gerenciar'),                                    removerContaBancaria);
taskRouter.post  ('/webhooks/pix/:token',     checkSecurityRestrictions, openFinanceWebhookLimiter,                    webhookPixBanco);
taskRouter.post  ('/webhooks/pix/:token/pix', checkSecurityRestrictions, openFinanceWebhookLimiter,                    webhookPixBanco);
// Banco de Mentira da API Pix (só PIX_BANCO_ATIVO fora de produção): a página
// onde o comprador "paga" a cobrança criada pelo simulador — o QR do pedido
// aponta para cá. Ao pagar, o simulador avisa o webhook e o pedido fecha.
taskRouter.get   ('/pix-simulador/pagar/:txid',  openFinanceWebhookLimiter, paginaPixSimulador);
taskRouter.post  ('/pix-simulador/pagar/:txid',  openFinanceWebhookLimiter, pagarPixSimulador);
// Banco de mentira (só OPEN_FINANCE_PROVEDOR=fake fora de produção): a tela
// onde o comprador "autoriza" e volta para a feirinha.
taskRouter.get   ('/open-finance/simulador/:iniciacaoId',          openFinanceWebhookLimiter, validateParams(iniciacaoIdParams), simuladorOpenFinance);
taskRouter.post  ('/open-finance/simulador/:iniciacaoId/decidir',  openFinanceWebhookLimiter, validateParams(iniciacaoIdParams), decidirSimuladorOpenFinance);
taskRouter.post  ('/auth/compras/:compraId/separar', ...A, validateParams(compraIdParams),                        separarCompra);
taskRouter.post  ('/auth/compras/:compraId/conferir',...A, validateParams(compraIdParams),                        conferirCompra);
taskRouter.post  ('/auth/compras/:compraId/entregar',...A, validateParams(compraIdParams),                        entregarCompra);
// Recibo da postagem nos Correios (método correios): anexo pelo entregador —
// junto com o valor pago no balcão ou depois, pelo Histórico — e leitura pelo
// proxy autenticado (bucket privado, sem URL pública). Um por pedido.
taskRouter.post  ('/auth/compras/:compraId/frete-comprovante/arquivo', ...A, uploadImageLimiter, validateParams(compraIdParams), uploadComprovante.single('file'), enviarComprovanteFrete);
taskRouter.get   ('/auth/compras/:compraId/frete-comprovante/arquivo', ...A, validateParams(compraIdParams),         baixarComprovanteFrete);
// Nota fiscal do pedido: o vendedor anexa chave (44 dígitos) e/ou arquivo
// (bucket privado, proxy); o comprador pode PEDIR nota (MEI/produtor
// dispensado). A trava de entregue/postado está em marcarEntregue.
taskRouter.post  ('/auth/compras/:compraId/nota-fiscal',         ...A, uploadImageLimiter, validateParams(compraIdParams), uploadComprovante.single('file'), validateBody(notaFiscalBody), anexarNotaFiscalCompra);
taskRouter.get   ('/auth/compras/:compraId/nota-fiscal/arquivo', ...A, validateParams(compraIdParams),                 baixarNotaFiscalCompra);
taskRouter.post  ('/auth/compras/:compraId/solicitar-nota',      ...A, validateParams(compraIdParams),                 solicitarNotaFiscalCompra);
// Exportação fiscal por período (operador) — grava admin_action_log.
taskRouter.get   ('/auth/admin/fiscal/operacoes.csv',            ...A, requireGrant('moderacao', 'gerenciar'),         baixarCsvFiscal);
taskRouter.post  ('/auth/compras/:compraId/reverter',...A, validateParams(compraIdParams),                        reverterCompra);
taskRouter.post  ('/auth/compras/:compraId/cancelar',...A, validateParams(compraIdParams), validateBody(cancelarCompraBody), cancelarCompra);
// Reembolsar aceita multipart com `file` (comprovante da transferência) — no
// modo manual o serviço só fecha o pedido com ele. Sem arquivo o JSON vazio
// continua válido (PSP real devolve sozinho).
taskRouter.post  ('/auth/compras/:compraId/reembolsar',...A, uploadImageLimiter, validateParams(compraIdParams), uploadComprovante.single('file'), reembolsarCompra);
// Reembolso por fora (modo manual): comprovante do vendedor + confirmação do comprador.
taskRouter.post  ('/auth/compras/:compraId/reembolso-comprovante/arquivo', ...A, uploadImageLimiter, validateParams(compraIdParams), uploadComprovante.single('file'), enviarComprovanteReembolso);
taskRouter.get   ('/auth/compras/:compraId/reembolso-comprovante/arquivo', ...A, validateParams(compraIdParams),     baixarComprovanteReembolso);
// Histórico do reembolso: um arquivo por imagem (o anterior continua visível
// depois de um reenvio).
taskRouter.get   ('/auth/compras/:compraId/reembolso-comprovantes/:imagemId/arquivo', ...A, validateParams(comprovanteArquivoParams), baixarComprovanteReembolsoPorImagem);
taskRouter.post  ('/auth/compras/:compraId/reembolso-confirmar', ...A, validateParams(compraIdParams),               confirmarReembolsoCompra);
// "Não recebi o reembolso": flag sobre 'reembolsado' (sem status novo, sem
// arbitragem) — avisa o vendedor e trava o encerramento automático. Ver
// docs/REEMBOLSO_CONTESTACAO.md.
taskRouter.post  ('/auth/compras/:compraId/reembolso-contestar', ...A, validateParams(compraIdParams), validateBody(contestarReembolsoBody), contestarReembolsoCompra);
taskRouter.post  ('/auth/compras/:compraId/itens/:itemId/nao-entregue', ...A, validateParams(compraItemParams), validateBody(naoEntregueBody), reportarNaoEntregue);
// Arrependimento (CDC art. 49): comprador desiste do pedido entregue dentro
// da janela (o mesmo relógio que segura o repasse); o vendedor aceita e o
// reembolso é integral. NÃO há rota de recusa — o direito é potestativo;
// abuso vira denúncia de usuário (POST /auth/usuarios/:id/denuncias).
taskRouter.post  ('/auth/compras/:compraId/devolucao',         ...A, validateParams(compraIdParams), validateBody(solicitarDevolucaoBody), solicitarDevolucao);
taskRouter.post  ('/auth/compras/:compraId/devolucao/aceitar', ...A, uploadImageLimiter, validateParams(compraIdParams), uploadComprovante.single('file'), aceitarDevolucao);

taskRouter.get   ('/auth/vendedores/:vendedorId/avaliacoes', ...A, validateParams(vendedorIdParams),               getVendedorAvaliacao);
taskRouter.post  ('/auth/vendedores/:vendedorId/avaliacoes', ...A, validateParams(vendedorIdParams), validateBody(avaliarProdutoBody), avaliarVendedor);

// ── Bloqueio e denúncia de usuária ──────────────────────────────────────────
// Estas rotas saíram do arquivo num refactor (2026-08-30) e ficaram só os
// imports: o frontend (Mercado, Moderação) recebia 404, o bloqueio
// conferido no ResourceAuthService nunca podia valer e a "denúncia de
// usuário" citada acima como remédio para abuso não existia. Seguir/deixar de
// seguir continua desmontado — nenhuma tela usa.
const denunciaUsuarioLimiter = createUserRateLimiter(60 * 60 * 1000, 10, 'Máximo 10 denúncias por hora');
taskRouter.get   ('/auth/block',                                   ...A,                                                                                        listBlocked);
taskRouter.post  ('/auth/block/:targetUserId',                     ...A, validateParams(targetUserIdParams),     validateBody(blockUserBody),                    blockUser);
taskRouter.delete('/auth/block/:targetUserId',                     ...A, validateParams(targetUserIdParams),                                                     unblockUser);
taskRouter.post  ('/auth/usuarios/:targetUserId/denuncias',        ...A, denunciaUsuarioLimiter, validateParams(targetUserIdParams), validateBody(reportUserBody), reportUser);
taskRouter.get   ('/auth/denuncias-usuarios',                      ...A, requireGrant('moderacao', 'gerenciar'),                                                 listDenunciasUsuario);
taskRouter.post  ('/auth/denuncias-usuarios/:denunciaId/review',   ...A, requireGrant('moderacao', 'gerenciar'), validateParams(denunciaUsuarioIdParams), validateBody(reviewDenunciaUsuarioBody), reviewDenunciaUsuario);
// Suspensão de usuária pela moderação (a fila acima aplica; aqui lista/reverte).
// "suspensos" antes de /:usuarioId para não ser capturado como id.
// D56: quarentena de compra (lista/coloca/libera) — antes de /:usuarioId.
taskRouter.get   ('/auth/moderacao/usuarios/quarentena',           ...A, requireGrant('moderacao', 'gerenciar'),                                                 listUsuariosQuarentena);
taskRouter.post  ('/auth/moderacao/usuarios/:usuarioId/quarentena',         ...A, requireGrant('moderacao', 'gerenciar'), validateParams(usuarioIdParams), validateBody(moderacaoMotivoBody), quarentenarUsuario);
taskRouter.post  ('/auth/moderacao/usuarios/:usuarioId/quarentena/liberar', ...A, requireGrant('moderacao', 'gerenciar'), validateParams(usuarioIdParams), validateBody(moderacaoMotivoBody), liberarQuarentenaUsuario);
// D56: compradores bloqueados pelo vendedor/grupo (o bloqueio nasce na recusa de comprovante).
taskRouter.get   ('/auth/vendedor/bloqueios',                      ...A,                                                 listBloqueiosComprador);
taskRouter.delete('/auth/vendedor/bloqueios/:bloqueioId',          ...A, validateParams(bloqueioIdParams),               desbloquearComprador);
taskRouter.get   ('/auth/moderacao/usuarios/suspensos',            ...A, requireGrant('moderacao', 'gerenciar'),                                                 listUsuariosSuspensos);
taskRouter.get   ('/auth/moderacao/usuarios/:usuarioId/suspensao', ...A, requireGrant('moderacao', 'gerenciar'), validateParams(usuarioIdParams),                getSuspensaoUsuario);
taskRouter.post  ('/auth/moderacao/usuarios/:usuarioId/suspender', ...A, requireGrant('moderacao', 'gerenciar'), validateParams(usuarioIdParams), validateBody(moderacaoMotivoBody), suspenderUsuario);
taskRouter.post  ('/auth/moderacao/usuarios/:usuarioId/reativar',  ...A, requireGrant('moderacao', 'gerenciar'), validateParams(usuarioIdParams), validateBody(moderacaoMotivoBody), reativarUsuario);

// Notificações (Phase 11a)
taskRouter.get   ('/auth/notificacoes',              ...A,                                                        listNotificacoes);
taskRouter.get   ('/auth/notificacoes/count',        ...A,                                                        countNotificacoes);
taskRouter.post  ('/auth/notificacoes/ler-todas',    ...A,                                                        marcarTodasNotificacoesLidas);
taskRouter.post  ('/auth/notificacoes/:notificacaoId/lida', ...A, validateParams(notificacaoIdParams),            marcarNotificacaoLida);

// Chat interno removido (2026-10-11): a conversa do pedido vai pelo WhatsApp
// (número do comprador exigido no checkout; número do vendedor no pedido).

// Realtime SSE (Phase 11c) — uses authenticateStream (token via ?token=) because
// EventSource can't set custom auth headers.
taskRouter.get   ('/auth/stream',                                     authenticateStream,                                                     streamEvents);

taskRouter.get   ('/auth/pagamento/status',          ...A,                                                        getPagamentoStatus);
// Prazo do aceite automático de devoluções (o front escreve nas telas).
taskRouter.get   ('/auth/pagamento/modo',            ...A,                                                        getPagamentoModo);

// ── Atividades (produção) ─────────────────────────────
// LGPD private-by-default + 3-tier visibility + soft-delete. ?tipo= filtra as listas.
taskRouter.post  ('/auth/atividades',                                ...A, validateBody(createAtividadeBody),                                     createAtividade);
taskRouter.get   ('/auth/atividades',                                ...A,                                                                       listMyAtividades);
taskRouter.get   ('/auth/atividades/public',                         ...A,                                                                       listPublicAtividades);
taskRouter.get   ('/auth/unidades',                                  ...A,                                                                       listUnidades);
taskRouter.get   ('/auth/atividades/:atividadeId',                   ...A, validateParams(atividadeIdParams),                                    getAtividade);
taskRouter.put   ('/auth/atividades/:atividadeId',                   ...A, validateParams(atividadeIdParams), validateBody(updateAtividadeBody),        updateAtividade);
// D42 (2026-10-14): "de quem é" a produção — lente do grupo dono, producao/gerenciar.
taskRouter.put   ('/auth/atividades/:atividadeId/responsavel',       ...A, validateParams(atividadeIdParams), validateBody(responsavelBody),            setAtividadeResponsavel);

taskRouter.put   ('/auth/atividades/:atividadeId/public',            ...A, validateParams(atividadeIdParams), validateBody(setAtividadePublicBody),     setAtividadePublic);
taskRouter.put   ('/auth/atividades/:atividadeId/visibility',        ...A, validateParams(atividadeIdParams), validateBody(setAtividadeVisibilityBody), setAtividadeVisibility);
taskRouter.put   ('/auth/atividades/:atividadeId/produto-artesanal', ...A, validateParams(atividadeIdParams), validateBody(linkAtividadeProdutoArtesanalBody), linkAtividadeProdutoArtesanal);
taskRouter.delete('/auth/atividades/:atividadeId/produto-artesanal', ...A, validateParams(atividadeIdParams),                                    unlinkAtividadeProdutoArtesanal);
taskRouter.delete('/auth/atividades/:atividadeId',                   ...A, validateParams(atividadeIdParams),                                    removeAtividade);
taskRouter.put   ('/auth/atividades/:atividadeId/restore',           ...A, validateParams(atividadeIdParams),                                    restoreAtividade);

// Imagens da atividade
taskRouter.get   ('/auth/atividades/:atividadeId/imagens',                                   ...A, validateParams(atividadeIdParams),                                           listAtividadeImagens);
taskRouter.post  ('/auth/atividades/:atividadeId/imagens',                                   ...A, validateParams(atividadeIdParams),     validateBody(addAtividadeImagemBody),    addAtividadeImagem);
taskRouter.put   ('/auth/atividades/:atividadeId/imagens/:atividadeImagemId/principal',      ...A, validateParams(atividadeImagemParams),                                       setAtividadeImagemPrincipal);
taskRouter.delete('/auth/atividades/:atividadeId/imagens/:atividadeImagemId',                ...A, validateParams(atividadeImagemParams),                                       removeAtividadeImagem);

// Comentários da atividade
taskRouter.get   ('/auth/atividades/:atividadeId/comentarios',                               ...A, validateParams(atividadeIdParams),                                           listAtividadeComentarios);
taskRouter.post  ('/auth/atividades/:atividadeId/comentarios',                               ...A, validateParams(atividadeIdParams),     validateBody(addAtividadeComentarioBody), addAtividadeComentario);
taskRouter.delete('/auth/atividades/:atividadeId/comentarios/:atividadeComentarioId',        ...A, validateParams(atividadeComentarioParams),                                   removeAtividadeComentario);

// Horas trabalhadas na atividade (fonte única: trabalho_registro; edição em /auth/gastos/horas/:registroId)
taskRouter.get   ('/auth/atividades/:atividadeId/horas',                                     ...A, validateParams(atividadeIdParams),                                           listAtividadeHoras);
taskRouter.post  ('/auth/atividades/:atividadeId/horas',                                     ...A, validateParams(atividadeIdParams),     validateBody(addAtividadeHorasBody),     addAtividadeHoras);

// ── Gastos (expenses) — owner-only, attached to an atividade/planta ──────────
// Histórico do card ("i" nos cards de produção e de Finanças, 2026-10-23).
taskRouter.get   ('/auth/cards/:tipo/:id/historico',                                                  ...A, validateParams(cardHistoricoParams),                                         getCardHistorico);
taskRouter.get   ('/auth/gastos/resumo',                                                             ...A,                                                                              getGastosResumo);
// A parte do próprio membro na lente de grupo — autorização por associação
// (canView) no service; dados derivados só do token (dono-só por construção).
taskRouter.get   ('/auth/gastos/resumo-minha-parte',                                                 ...A,                                                                              getGastosResumoMinhaParte);
taskRouter.get   ('/auth/gastos/resumo-comissao',                                                    ...A,                                                                              getGastosResumoComissao);
// Soft-deleted gastos + atividades (recovery modal) and restore by id.
taskRouter.get   ('/auth/gastos/excluidos',                                                          ...A,                                                                              listGastosExcluidos);
// Alvos a lançamento can attach to (atividades of a species or produto
// artesanal) + inline creation of a bare atividade.
taskRouter.get   ('/auth/gastos/alvos',                                                              ...A,                                                                              listGastoAlvos);
taskRouter.post  ('/auth/gastos/alvos/atividades',                                                   ...A,                                       validateBody(gastoAlvoAtividadeBody),     createGastoAlvoAtividade);
taskRouter.post  ('/auth/gastos/:gastoId/restore',                                                   ...A, validateParams(gastoRestoreParams),                                          restoreGasto);

// Atividade avulsa (categoria do ledger): nasce no "+ atividade econômica",
// renomeia num UPDATE só, exclui junto com os lançamentos dela.
taskRouter.post  ('/auth/gastos/atividades-avulsas',                                                 ...A,                                       validateBody(atividadeAvulsaBody),        createAtividadeAvulsa);
taskRouter.put   ('/auth/gastos/atividades-avulsas/:avulsaId',                                       ...A, validateParams(atividadeAvulsaParams), validateBody(atividadeAvulsaRenameBody),  renameAtividadeAvulsa);
// D42 (2026-10-14): "de quem é" a atividade avulsa — lente do grupo dono, financeiro/gerenciar.
taskRouter.put   ('/auth/gastos/atividades-avulsas/:avulsaId/responsavel',                           ...A, validateParams(atividadeAvulsaParams), validateBody(atividadeAvulsaResponsavelBody), setAtividadeAvulsaResponsavel);

taskRouter.delete('/auth/gastos/atividades-avulsas/:avulsaId',                                       ...A, validateParams(atividadeAvulsaParams),                                        removeAtividadeAvulsa);
taskRouter.post  ('/auth/gastos/atividades-avulsas/:avulsaId/imagens',                               ...A, validateParams(atividadeAvulsaParams),                                        addImagemAtividadeAvulsa);
taskRouter.delete('/auth/gastos/atividades-avulsas/:avulsaId/imagens/:imagemLinkId',                 ...A, validateParams(atividadeAvulsaParams),                                        removeImagemAtividadeAvulsa);

// Manual finance entries ("+ Atividade" on Minhas finanças): standalone gasto/ganho rows.
taskRouter.post  ('/auth/gastos/atividades',                                                         ...A,                                       validateBody(addAtividadeFinanceiraBody), addAtividadeFinanceira);
// Mover despesas marcadas num card para outro card (2026-10-23).
taskRouter.post  ('/auth/gastos/mover',                                                              ...A,                                       validateBody(moverGastosBody),            moverGastos);
taskRouter.put   ('/auth/gastos/atividades/:atividadeId',                                            ...A, validateParams(atividadeFinanceiraParams), validateBody(updateAtividadeFinanceiraBody), updateAtividadeFinanceira);
// Photos on a lançamento — managed from the edit modal in Minhas Finanças.
taskRouter.post  ('/auth/gastos/atividades/:atividadeId/imagens',                                    ...A, validateParams(atividadeFinanceiraParams),                                    addImagemAtividadeFinanceira);
taskRouter.delete('/auth/gastos/atividades/:atividadeId/imagens/:imagemLinkId',                     ...A,                                                                             removeImagemAtividadeFinanceira);
taskRouter.post  ('/auth/gastos/atividades/:atividadeId/restore',                                    ...A, validateParams(atividadeFinanceiraParams),                                    restoreAtividadeFinanceira);
taskRouter.delete('/auth/gastos/atividades/:atividadeId',                                            ...A, validateParams(atividadeFinanceiraParams),                                    removeAtividadeFinanceira);
// Horas trabalhadas num produto ("+ hr trabalhada"): só tempo; o resumo deriva R$/h.
taskRouter.post  ('/auth/gastos/horas',                                                              ...A,                                       validateBody(addHorasTrabalhadasBody),  addHorasTrabalhadas);
taskRouter.get   ('/auth/gastos/horas/periodo',                                                      ...A,                                                                              listHorasPeriodo);
taskRouter.put   ('/auth/gastos/horas/:registroId',                                                  ...A, validateParams(horasTrabalhadasParams), validateBody(updateHorasTrabalhadasBody), updateHorasTrabalhadas);
taskRouter.delete('/auth/gastos/horas/:registroId',                                                  ...A, validateParams(horasTrabalhadasParams),                                       removeHorasTrabalhadas);

taskRouter.get   ('/auth/atividades/:atividadeId/gastos',                                            ...A, validateParams(atividadeIdParams),                                           listAtividadeGastos);
taskRouter.post  ('/auth/atividades/:atividadeId/gastos',                                            ...A, validateParams(atividadeIdParams),   validateBody(addGastoBody),               addAtividadeGasto);
taskRouter.put   ('/auth/atividades/:atividadeId/gastos/:gastoId',                                   ...A, validateParams(atividadeGastoParams), validateBody(updateGastoBody),          updateAtividadeGasto);
taskRouter.delete('/auth/atividades/:atividadeId/gastos/:gastoId',                                   ...A, validateParams(atividadeGastoParams),                                        removeAtividadeGasto);
// Comprovante do gasto de produção (2026-10-13): foto opcional, anexada depois do upload em /imagens.
taskRouter.post  ('/auth/atividades/:atividadeId/gastos/:gastoId/imagens',                           ...A, validateParams(atividadeGastoParams),                                        addAtividadeGastoImagem);
taskRouter.delete('/auth/atividades/:atividadeId/gastos/:gastoId/imagens/:imagemLinkId',             ...A, validateParams(atividadeGastoParams),                                        removeAtividadeGastoImagem);

taskRouter.get   ('/auth/plantas/:plantaId/gastos',                                                  ...A, validateParams(plantaIdParams),                                              listPlantaGastos);
taskRouter.post  ('/auth/plantas/:plantaId/gastos',                                                  ...A, validateParams(plantaIdParams),      validateBody(addGastoBody),             addPlantaGasto);
taskRouter.put   ('/auth/plantas/:plantaId/gastos/:gastoId',                                         ...A, validateParams(plantaGastoParams),   validateBody(updateGastoBody),          updatePlantaGasto);
taskRouter.delete('/auth/plantas/:plantaId/gastos/:gastoId',                                         ...A, validateParams(plantaGastoParams),                                           removePlantaGasto);
taskRouter.post  ('/auth/plantas/:plantaId/gastos/:gastoId/imagens',                                 ...A, validateParams(plantaGastoParams),                                           addPlantaGastoImagem);
taskRouter.delete('/auth/plantas/:plantaId/gastos/:gastoId/imagens/:imagemLinkId',                   ...A, validateParams(plantaGastoParams),                                           removePlantaGastoImagem);

taskRouter.put('/auth/change-password',
    authenticateSession,
    detectThreats,
    passwordChangeLimiter,
    validateBody(changePasswordSchema),
    changePassword
);
taskRouter.post('/auth/force-change-password',
    authenticateSession,
    detectThreats,
    passwordChangeLimiter,
    validateBody(forceChangePasswordSchema),
    forceChangePassword
);
// Pedido de exclusão com carência de 30 dias (D57); cancelar dentro do prazo.
taskRouter.delete('/auth/me',
    authenticateSession,
    detectThreats,
    deleteAccountLimiter,
    deleteMyAccount
);
taskRouter.post('/auth/me/exclusao/cancelar',
    authenticateSession,
    detectThreats,
    cancelMyAccountDeletion
);
// Cópia dos dados pessoais (LGPD art. 18 — acesso/portabilidade). Mesma guarda
// do apagamento: sessão + limite, porque a resposta concentra tudo que sabemos
// sobre a pessoa.
taskRouter.get('/auth/me/dados',
    authenticateSession,
    detectThreats,
    exportDataLimiter,
    exportMyData
);

// Two-Factor Authentication routes

// Setup 2FA (requires authentication)
taskRouter.post('/auth/2fa/setup',
    authenticateSession,
    detectThreats,
    setup2FALimiter,
    setup2FA
);

// Verify setup token and enable 2FA (requires authentication)
taskRouter.post('/auth/2fa/verify-setup',
    authenticateSession,
    detectThreats,
    verify2FASetupLimiter,
    verifySetup2FA
);

// Request an email OTP code for 2FA (public — called during login flow).
// 2026-10-21: limitador próprio que conta TODA chamada (o do login só conta
// falhas, e aqui cada 200 é um e-mail enviado); por conta há ainda o teto
// de 1/min e 3/10 min no controller.
const emailOtpLimiter = createIPRateLimiter(15 * 60 * 1000, 6, 'Muitos pedidos de código por e-mail deste IP; tente em 15 minutos');
taskRouter.post('/auth/2fa/request-email-otp',
    checkSecurityRestrictions,
    monitorThreats,
    emailOtpLimiter,
    requestEmailOtp
);

// Verify 2FA during login (no authentication required - called after password verification)
taskRouter.post('/auth/2fa/verify-login',
    checkSecurityRestrictions,
    monitorThreats,
    loginLimiter,
    verifyLogin2FA
);

// Disable 2FA (requires authentication and password)
taskRouter.post('/auth/2fa/disable',
    authenticateSession,
    detectThreats,
    disable2FALimiter,
    disable2FA
);

// Regenerate backup codes (requires authentication)
taskRouter.post('/auth/2fa/regenerate-backup-codes',
    authenticateSession,
    detectThreats,
    regenerateBackupCodesLimiter,
    regenerateBackupCodes
);

// Enable email 2FA (requires authentication)
taskRouter.post('/auth/2fa/email/enable',
    authenticateSession,
    detectThreats,
    enableEmail2FA
);

// Code by e-mail for the logged-in person about to disable email 2FA
// (2026-10-13). Same ceiling as the disable itself.
taskRouter.post('/auth/2fa/email/request-otp',
    authenticateSession,
    detectThreats,
    disable2FALimiter,
    requestEmailOtpAutenticado
);

// Disable email 2FA (requires authentication + password + e-mailed code)
taskRouter.post('/auth/2fa/email/disable',
    authenticateSession,
    detectThreats,
    disable2FALimiter,
    disableEmail2FA
);

// Get 2FA status (requires authentication)
taskRouter.get('/auth/2fa/status',
    authenticateSession,
    monitorThreats,
    get2FAStatus
);

// Request 2FA account recovery (no authentication - user is locked out)
taskRouter.post('/auth/2fa/request-recovery',
    checkSecurityRestrictions,
    detectThreats,
    request2FARecoveryLimiter,
    request2FARecovery
);

// Verify 2FA recovery token and disable 2FA (no authentication - user is locked out)
taskRouter.post('/auth/2fa/verify-recovery',
    checkSecurityRestrictions,
    detectThreats,
    verify2FARecoveryLimiter,
    verify2FARecovery
);

// Get 2FA recovery status (requires authentication)
taskRouter.get('/auth/2fa/recovery-status',
    authenticateSession,
    monitorThreats,
    get2FARecoveryStatus
);

// ADAPTIVE IP BINDING: Trust current device (requires authentication)
taskRouter.post('/auth/trust-device',
    authenticateSession,
    detectThreats,
    trustDeviceLimiter,
    trustDevice
);

// ADAPTIVE IP BINDING: Get security info for user's sessions (requires authentication)
taskRouter.get('/auth/security-info',
    authenticateSession,
    monitorThreats,
    getSecurityInfo
);

// ADAPTIVE IP BINDING: Revoke a specific session (requires authentication)
taskRouter.delete('/auth/sessions/:sessionId',
    authenticateSession,
    detectThreats,
    revokeSessionLimiter,
    revokeSession
);

// User routes

// Contas só nascem por POST /register (limitador por IP, verificação de
// e-mail, aceite dos termos). A antiga POST /usuarios criava conta sem nada
// disso e só não estava aberta porque o limitador "por usuária" respondia 401.
taskRouter.get('/usuarios', 
    leituraPublicaLimiter,
    monitorThreats,
    getUsuarios
);
// Public directory of opted-in public profiles (logged-out "Usuários" tab).
// Registered before /usuarios/:id so "publicos" isn't captured as an :id.
taskRouter.get('/usuarios/publicos',
    leituraPublicaLimiter,
    monitorThreats,
    getUsuariosPublicos
);
taskRouter.get('/usuarios/:id',
    leituraPublicaLimiter,
    validateParams(uuidSchema),
    monitorThreats,
    getUsuarioById
);
taskRouter.get('/usuarios/username/:username_slug',
    leituraPublicaLimiter,
    validateParams(usernameSlugSchema),
    monitorThreats,
    getUsuarioByUsernameSlug
);
// Public grupo profile — the counterpart of the route above. Unauthenticated on
// purpose: product cards credit the grupo that listed them, and those cards are
// visible to logged-out visitors on a seller's storefront. Serves only the
// public subset (see GrupoService.getPublicBySlug).
taskRouter.get('/grupos/username/:username_slug',
    leituraPublicaLimiter,
    validateParams(usernameSlugSchema),
    monitorThreats,
    getGrupoPublicoBySlug
);
// Origem da visita às vitrines públicas (/u, /g): o app manda um POST por
// carregamento; o servidor classifica (instagram, whatsapp, …) e grava. Sem
// login — é o visitante do link que se quer medir. Limite por IP porque é
// aberto. Resumo só para admin.
const visitaVitrineLimiter = createIPRateLimiter(60 * 1000, 60, 'Muitas visitas registradas deste IP; tente em um minuto');
taskRouter.post('/vitrines/visita', visitaVitrineLimiter, monitorThreats, validateBody(vitrineVisitaBody), registrarVisitaVitrine);
taskRouter.get('/admin/vitrines/visitas', authenticateSession, requireAdmin, getResumoVisitasVitrine);
// A dona (ou quem gere o grupo) vê a própria linha de visitas na vitrine.
taskRouter.get('/auth/vitrines/:tipo/:slug/visitas', ...A, getVisitasDaMinhaVitrine);
// Ao tocar na linha: série por dia e por origem na janela escolhida (gráfico + tabelas).
taskRouter.get('/auth/vitrines/:tipo/:slug/visitas/serie', ...A, getSerieVisitasDaMinhaVitrine);
// Owner-only: toggle whether your own profile/storefront is public.
taskRouter.patch('/usuarios/me/perfil-publico', ...A, setMeuPerfilPublico);
// Prévia de link (Open Graph) para robôs do WhatsApp/Telegram/Facebook. O
// proxy na frente do app (plugin do Vite na dev, Caddy no VPS) reescreve
// /produto/X, /u/X e /g/X para cá quando o User-Agent é de robô. Mesmo
// portão público das páginas: nada além do que um visitante deslogado vê.
// Ver previaLink.controllers.ts e docs/EXPLICADOR_GERAL_DO_SISTEMA.md.
taskRouter.get('/previa/produto/:produtoId',  leituraPublicaLimiter, validateParams(produtoIdParams),    monitorThreats, previaProduto);
taskRouter.get('/previa/u/:username_slug',    leituraPublicaLimiter, validateParams(usernameSlugSchema), monitorThreats, previaUsuario);
taskRouter.get('/previa/g/:username_slug',    leituraPublicaLimiter, validateParams(usernameSlugSchema), monitorThreats, previaGrupo);
// A foto da prévia com a logo no canto (og:image). Qualquer User-Agent: é o
// WhatsApp baixando a imagem, não o robô lendo HTML.
const previaImagemLimiter = createIPRateLimiter(60 * 1000, 60, 'Muitas prévias pedidas deste IP; tente em um minuto');
taskRouter.get('/previa/imagem/:tipo/:chave',                 previaImagemLimiter, monitorThreats, previaImagem);

// ─── Security dashboard routes (admin only) ───────────────────────────────────
// (FE-09: a aba de visão geral saiu; overview/risk-users/timelines/revoked-sessions
//  e afins foram removidos junto — sem consumidor, sem rota.)
taskRouter.get('/admin/security/lockouts',            authenticateSession, requireSecurityRead, monitorThreats, getActiveLockouts);
taskRouter.get('/admin/security/reembolsos-contestados', authenticateSession, requireSecurityRead, monitorThreats, getReembolsosContestados);
taskRouter.get('/admin/security/comprovantes-recusados', authenticateSession, requireSecurityRead, monitorThreats, getComprovantesRecusados);
taskRouter.get('/admin/security/blacklisted-devices', authenticateSession, requireSecurityRead, monitorThreats, getActiveForbiddenDevices);
taskRouter.get('/admin/security/device-swaps',        authenticateSession, requireSecurityRead, monitorThreats, getDeviceSwaps);
taskRouter.get('/admin/security/device/:deviceId',      authenticateSession, requireSecurityRead, monitorThreats, getDeviceDetail);
taskRouter.get('/admin/security/device-detail-view/:id', authenticateSession, requireSecurityRead, monitorThreats, getDeviceDetailView);
taskRouter.get('/admin/security/two-factor-attempts', authenticateSession, requireSecurityRead, monitorThreats, getTwoFactorAttempts);
taskRouter.get('/admin/security/suspicious-activities', authenticateSession, requireSecurityRead, monitorThreats, getSuspiciousActivities);
taskRouter.get('/admin/security/activity-logs',              authenticateSession, requireSecurityRead, monitorThreats, getActivityLogs);
taskRouter.get('/admin/security/activity-logs/user-suggestions',  authenticateSession, requireSecurityRead, monitorThreats, getActivityLogUserSuggestions);
taskRouter.get('/admin/security/activity-logs/table-suggestions', authenticateSession, requireSecurityRead, monitorThreats, getActivityLogTableSuggestions);
taskRouter.get('/admin/security/suspicious-activity-logs',        authenticateSession, requireSecurityRead, monitorThreats, getSuspiciousActivityLogs);
taskRouter.get('/admin/security/suspicious-activity-logs/reason-suggestions', authenticateSession, requireSecurityRead, monitorThreats, getSuspiciousActivityReasonSuggestions);
taskRouter.put('/admin/security/suspicious-activity/:id/review', authenticateSession, requireAdmin, detectThreats, reviewSuspiciousActivity);
taskRouter.get('/admin/security/auto-action-logs',                authenticateSession, requireSecurityRead, monitorThreats, getAutoActionLogs);
taskRouter.get('/admin/security/auto-action-logs/type-suggestions', authenticateSession, requireSecurityRead, monitorThreats, getAutoActionTypeSuggestions);
taskRouter.put('/admin/security/auto-action/:id/review',          authenticateSession, requireAdmin, detectThreats, reviewAutoAction);
taskRouter.get('/admin/security/usuario/:usuarioId',         authenticateSession, requireSecurityRead, monitorThreats, getUserDetail);
// Auditoria do @username: quem já usou um @ e quando (histórico append-only).
taskRouter.get('/admin/security/slugs',                       authenticateSession, requireSecurityRead, monitorThreats, findUsersBySlug);
taskRouter.get('/admin/security/grupo/:grupoId/slugs',        authenticateSession, requireSecurityRead, monitorThreats, getGrupoSlugHistorico);
taskRouter.get('/admin/security/record/:tableName/:tableId', authenticateSession, requireSecurityRead, monitorThreats, getTableRecord);

// ─── Security alerts routes (admin only) ──────────────────────────────────────
taskRouter.get('/admin/security/alerts',                    authenticateSession, requireSecurityRead, monitorThreats, getSecurityAlerts);
taskRouter.get('/admin/security/alerts/historico',          authenticateSession, requireSecurityRead, monitorThreats, getSecurityAlertHistorico);
taskRouter.get('/admin/security/alerts/historico/:id/ocorrencias', authenticateSession, requireSecurityRead, monitorThreats, getSecurityAlertOcorrencias);
taskRouter.post('/admin/security/alerts/:activityId/review', authenticateSession, requireAdmin, detectThreats, markAsReviewed);
taskRouter.post('/admin/security/alerts/ip-blocks/:blockId/extend', authenticateSession, requireAdmin, detectThreats, extendIPBlockAlert);

// ─── Access grant routes (admin only) ─────────────────────────────────────────
taskRouter.get('/admin/access/funcionalidades',       authenticateSession, requireSecurityRead, monitorThreats, listFuncionalidades);
taskRouter.get('/admin/access/acessos',               authenticateSession, requireSecurityRead, monitorThreats, listAcessos);
taskRouter.get('/admin/access/usuarios',              authenticateSession, requireSecurityRead, monitorThreats, listUsuarios);
taskRouter.get('/admin/access/grants',                authenticateSession, requireSecurityRead, monitorThreats, getAllActiveGrants);
taskRouter.post('/admin/access/grant',                authenticateSession, requireAdmin, detectThreats, grantUserAccess);
taskRouter.post('/admin/access/revoke',               authenticateSession, requireAdmin, detectThreats, revokeUserAccess);
taskRouter.post('/admin/access/set-one-time-password', authenticateSession, requireAdmin, detectThreats, setOneTimePassword);
taskRouter.get('/admin/access/sessions',               authenticateSession, requireSecurityRead, monitorThreats, listActiveSessions);
taskRouter.delete('/admin/access/sessions/:sessionId', authenticateSession, requireAdmin, detectThreats, adminRevokeSession);
taskRouter.get('/admin/access/devices',                    authenticateSession, requireSecurityRead, monitorThreats, listDevicesForBlacklist);
taskRouter.post('/admin/access/blacklist-device',          authenticateSession, requireAdmin, detectThreats, blacklistDevice);
taskRouter.delete('/admin/access/blacklist-device/:entryId', authenticateSession, requireAdmin, detectThreats, unblacklistDevice);
taskRouter.get('/admin/access/all-devices',                authenticateSession, requireSecurityRead, monitorThreats, listAllDevices);
taskRouter.post('/admin/access/global-blacklist-device',   authenticateSession, requireAdmin, detectThreats, globalBlacklistDevice);
taskRouter.delete('/admin/access/global-blacklist-device/:deviceDetailId', authenticateSession, requireAdmin, detectThreats, globalUnblacklistDevice);
taskRouter.get('/admin/access/lockouts',                      authenticateSession, requireSecurityRead, monitorThreats, listActiveLockoutsAdmin);
taskRouter.post('/admin/access/lockouts',                     authenticateSession, requireAdmin, detectThreats, lockUser);
taskRouter.delete('/admin/access/lockouts/:usuarioId',        authenticateSession, requireAdmin, detectThreats, unlockUser);
taskRouter.get('/admin/access/lockout-history',               authenticateSession, requireSecurityRead, monitorThreats, listLockoutHistory);
taskRouter.get('/admin/access/revoked-sessions',              authenticateSession, requireSecurityRead, monitorThreats, listRevokedSessions);
taskRouter.get('/admin/access/blacklisted-devices-history',   authenticateSession, requireSecurityRead, monitorThreats, listForbiddenDevicesHistory);
taskRouter.get('/admin/access/globally-blacklisted-devices',  authenticateSession, requireSecurityRead, monitorThreats, listGloballyForbiddenDevices);
taskRouter.get('/admin/access/forbidden-device-history',       authenticateSession, requireSecurityRead, monitorThreats, listForbiddenDeviceHistory);
taskRouter.get('/admin/access/revoked-grants',                authenticateSession, requireSecurityRead, monitorThreats, listRevokedGrants);
taskRouter.get('/admin/access/two-factor-status',             authenticateSession, requireSecurityRead, monitorThreats, listUsuariosTwoFactorStatus);
taskRouter.get('/admin/access/two-factor-history',            authenticateSession, requireSecurityRead, monitorThreats, getTwoFactorHistory);
taskRouter.post('/admin/access/two-factor-required',          authenticateSession, requireAdmin, detectThreats, setTwoFactorRequired);
taskRouter.delete('/admin/access/two-factor/:usuarioId',      authenticateSession, requireAdmin, detectThreats, adminDisable2FA);
taskRouter.patch('/admin/access/two-factor/email/:usuarioId', authenticateSession, requireAdmin, detectThreats, adminSetEmailTwoFactorEnabled);

// ── Terms of Use & Privacy Policy routes ──────────────────────────────────────
// Public document reads (no auth required so login flow can fetch them)
taskRouter.get('/terms/termos',   getCurrentTermos);
taskRouter.get('/terms/politica', getCurrentPolitica);

// Authenticated: consent status & signed doc history
taskRouter.get('/terms/consent-status', authenticateSession, getConsentStatus);
taskRouter.get('/terms/my-docs',        authenticateSession, getUserSignedDocs);

// Authenticated: aceite — um clique cobre Termos e Política (body: termosId e/ou politicaId).
// Não há "revogar": quem não quer mais os termos para de usar ou apaga a conta
// (DELETE /auth/me/dados); o histórico append-only continua em /terms/my-docs.
taskRouter.post('/terms/sign', authenticateSession, signDocumentos);

// Compliance: list publication history of both documents
taskRouter.get('/admin/terms/termos/history',   authenticateSession, requireGrant('compliance', 'gerenciar'), getTermosHistory);
taskRouter.get('/admin/terms/politica/history', authenticateSession, requireGrant('compliance', 'gerenciar'), getPoliticaHistory);

// Compliance: publish new document versions
taskRouter.post('/admin/terms/termos',   authenticateSession, requireGrant('compliance', 'gerenciar'), publishTermos);
taskRouter.post('/admin/terms/politica', authenticateSession, requireGrant('compliance', 'gerenciar'), publishPolitica);

// Debug routes: development AND an explicit ENABLE_DEBUG_ROUTES=true. The dev
// instance is sometimes published through a tunnel, so NODE_ENV alone is not a
// safe gate (see docs/CORRECOES_SEGURANCA_2026-10-06.md, URG-1).
const debugRoutesEnabled =
    process.env.NODE_ENV === 'development' &&
    (process.env.ENABLE_DEBUG_ROUTES || '').toLowerCase() === 'true';
if (debugRoutesEnabled) {
  const { debugFingerprintCheck, debugDeploymentInfo } = require('./controllers/debug.controllers');
  taskRouter.get('/debug/fingerprint-check', authenticateSession, debugFingerprintCheck);
  taskRouter.get('/debug/deployment-info', debugDeploymentInfo);
}

// Image routes

taskRouter.post('/imagens',
    authenticateSession,
    monitorThreats,
    uploadImageLimiter,
    upload.single('file'),
    createImagem
);
// Create an image row from a YouTube link (no file upload). Returns the same
// { imagem } shape so callers reuse the existing attach-by-imagem_id flow.
taskRouter.post('/imagens/video',
    authenticateSession,
    monitorThreats,
    uploadImageLimiter,
    createVideoImagem
);
// Só o próprio dono lista as próprias imagens: o controller compara o :userId
// com o do token. Sem authenticateSession esta rota devolvia, sem login, as
// keys de bucket privado (comprovantes de Pix, documentos de identidade) de
// qualquer usuário — ver docs/SCAN_SEGURANCA_PRE_GRUPO.md (A2).
taskRouter.get('/imagens/user/:userId',
    authenticateSession,
    validateParams(userIdSchema),
    monitorThreats,
    getImagensByUserId
);
taskRouter.delete('/imagens/:id',
    authenticateSession,
    monitorThreats,
    deleteImageLimiter,
    validateParams(uuidSchema),
    deleteImagem
);

/* DISABLED - CEP routes need to be refactored for new Endereco schema
// CEP became 'endereco' in database with new structure:
// - Endereco table stores address data (includes cep field)
// - UsuarioEndereco links users to addresses
// - GrupoEndereco links groups to addresses
// Need to implement: addEndereco, getEndereco, getMyEnderecos

// CEP routes
taskRouter.post('/cep',
    cepLimiter,
    authenticateSession,
    validateBody(Joi.object({
        cep: Joi.string()
            .length(8)
            .pattern(/^[0-9]{8}$/)
            .required()
            .messages({
                'string.length': 'CEP deve conter exatamente 8 dígitos',
                'string.pattern.base': 'CEP deve conter apenas números',
                'any.required': 'CEP é obrigatório'
            })
    })),
    addCep
);

taskRouter.get('/cep/:cep',
    validateParams(Joi.object({
        cep: Joi.string()
            .length(8)
            .pattern(/^[0-9]{8}$/)
            .required()
            .messages({
                'string.length': 'CEP deve conter exatamente 8 dígitos',
                'string.pattern.base': 'CEP deve conter apenas números',
                'any.required': 'CEP é obrigatório'
            })
    })),
    getCep
);

taskRouter.get('/me/ceps',
    authenticateSession,
    getMyCeps
);
*/

// ═══════════════════════════════════════════════════════════════════════════
// IP BLOCK MANAGEMENT ROUTES (Admin)
// ═══════════════════════════════════════════════════════════════════════════

taskRouter.get('/admin/security/ip-blocks',
    authenticateSession,
    requireAdmin,
    monitorThreats,
    getIPBlocks
);

taskRouter.post('/admin/security/ip-blocks',
    authenticateSession,
    requireAdmin,
    detectThreats,
    blockIP
);

taskRouter.delete('/admin/security/ip-blocks/:ipAddress',
    authenticateSession,
    requireAdmin,
    detectThreats,
    unblockIP
);

taskRouter.get('/admin/security/ip-blocks/history',
    authenticateSession,
    requireAdmin,
    monitorThreats,
    getAllIPBlockHistory
);

// Use the taskRouter for paths starting with '/api'
app.use(taskRouter);

// Error handling middleware for multer. Precisa vir DEPOIS de app.use(taskRouter):
// o Express só entrega o erro a handlers registrados após a rota que o lançou —
// registrado antes, este bloco nunca rodava, e "arquivo muito grande" / "tipo
// inválido" caíam no handler final como 500 "Erro interno do servidor", sem
// campo `error` (2026-09-06: era isso que o front mostrava como "Falha ao
// enviar imagem" ao anexar foto de celular acima do limite).
app.use((error: any, req: any, res: any, next: any) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                code: 400,
                message: 'Arquivo muito grande! Tamanho máximo permitido: 10MB',
                error: 'Arquivo muito grande! Tamanho máximo: 10MB'
            });
        }
        if (error.code === 'LIMIT_FILE_COUNT') {
            return res.status(400).json({
                code: 400,
                message: 'Muitos arquivos! Máximo permitido: 1 arquivo por vez',
                error: 'Muitos arquivos! Máximo: 1 arquivo por vez'
            });
        }
        return res.status(400).json({
            code: 400,
            message: 'Erro no upload do arquivo',
            error: 'Erro no upload: ' + error.message
        });
    }
    if (error.message === 'Apenas arquivos de imagem são permitidos!') {
        return res.status(400).json({
            code: 400,
            message: 'Apenas arquivos de imagem são permitidos!',
            error: 'Apenas arquivos de imagem são permitidos!'
        });
    }
    next(error);
});

// Health & CORS debug endpoints
app.get('/health', async (req, res) => {
    // BE-05: don't leak environment/CORS posture to unauthenticated callers in prod.
    const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    // Toca o banco de propósito: assim o tempo de resposta medido pelo monitor
    // externo (UptimeRobot) sobe quando o Postgres engasga, não só quando cai
    // (docs/DEPLOY_VPS.md §9). Banco fora → 503, que é o alerta certo.
    const t0 = Date.now();
    let dbOk = true;
    try {
        await prisma.$queryRaw`SELECT 1`;
    } catch {
        dbOk = false;
    }
    res.status(dbOk ? 200 : 503).json({
        status: dbOk ? 'ok' : 'degraded',
        db: dbOk ? 'ok' : 'erro',
        dbMs: Date.now() - t0,
        time: new Date().toISOString(),
        ...(isProd ? {} : {
            nodeEnv: process.env.NODE_ENV,
            permissive: (process.env.PERMISSIVE_DEV_CORS || '').toLowerCase() === 'true',
        }),
    });
});

// Simple connectivity ping (text/plain) to distinguish network vs JSON routing issues
app.get('/ping', (req, res) => {
    res.setHeader('Content-Type', 'text/plain');
    res.status(200).send('pong');
});

// Proxy/CORS diagnostic page — enabled via CORS_DEBUG=true env var.
// Navigate to /proxy-debug in the browser address bar (no dev tools needed).
// Shows exactly what the proxy is sending so the CORS issue can be diagnosed.
// BE-05: this reflects the full request header set (incl. Cookie/Authorization)
// into an HTML page, so it must never be reachable in production — the env flag
// alone is not a sufficient gate.
const proxyDebugEnabled =
    (process.env.CORS_DEBUG || '').toLowerCase() === 'true' &&
    process.env.NODE_ENV !== 'production' &&
    process.env.NODE_ENV !== 'staging';
if (proxyDebugEnabled) {
    app.get('/proxy-debug', (req, res) => {
        const h = req.headers;
        const origin = h['origin'] || '(not sent)';
        const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';

        // Would this origin pass CORS?
        const PROD_ORIGINS = [
            'https://feirinhatop.com', 'https://www.feirinhatop.com',
            'https://staging.feirinhatop.com',
        ];
        const extraDev = (process.env.DEV_CORS_ALLOW_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
        const DEV_EXPLICIT = ['http://localhost:5173', 'https://localhost:5173', 'http://localhost:3000', ...extraDev];
        const PRIVATE_NET_REGEX = /^https?:\/\/(?:192\.168|10\.|172\.(1[6-9]|2[0-9]|3[0-1]))\.(?:\d{1,3})\.(?:\d{1,3}):(?:3000|5173)$/;

        let corsVerdict = '⚠️ No origin header — proxy stripped it (browser may still block response)';
        if (h['origin']) {
            if (!isProd && DEV_EXPLICIT.includes(h['origin'] as string)) corsVerdict = '✅ Allowed (dev explicit)';
            else if (!isProd && PRIVATE_NET_REGEX.test(h['origin'] as string)) corsVerdict = '✅ Allowed (dev LAN)';
            else if (isProd && PROD_ORIGINS.includes(h['origin'] as string)) corsVerdict = '✅ Allowed (prod allowlist)';
            else corsVerdict = '❌ BLOCKED — this origin is not in the allowlist';
        }

        const row = (label: string, value: string) =>
            `<tr><td style="padding:6px 12px;font-weight:600;white-space:nowrap;color:#555">${label}</td><td style="padding:6px 12px;font-family:monospace;word-break:break-all">${value || '<em style="color:#aaa">not present</em>'}</td></tr>`;

        const allHeaders = Object.entries(h)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => row(k, Array.isArray(v) ? v.join(', ') : (v ?? '')))
            .join('');

        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.status(200).send(`<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8"><title>Proxy / CORS Diagnostic</title>
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  body{font-family:system-ui,sans-serif;max-width:900px;margin:2rem auto;padding:0 1rem;color:#222}
  h1{font-size:1.4rem;margin-bottom:0.25rem}
  h2{font-size:1rem;margin:1.5rem 0 0.5rem;color:#444;border-bottom:1px solid #ddd;padding-bottom:4px}
  table{width:100%;border-collapse:collapse;font-size:0.9rem}
  tr:nth-child(even){background:#f8f8f8}
  .verdict{padding:10px 14px;border-radius:6px;font-size:1rem;margin:0.5rem 0 1rem}
  .ok{background:#d4edda;color:#155724} .warn{background:#fff3cd;color:#856404} .fail{background:#f8d7da;color:#721c24}
  .recent{font-size:0.85rem}
  .recent-entry{padding:6px 10px;margin:4px 0;border-radius:4px;font-family:monospace}
  .recent-ok{background:#d4edda} .recent-fail{background:#f8d7da}
</style></head>
<body>
<h1>🔍 Proxy / CORS Diagnostic</h1>
<p style="color:#666;font-size:0.9rem">Generated at ${new Date().toISOString()} · server env: <strong>${process.env.NODE_ENV || 'unknown'}</strong></p>

<h2>Origin header</h2>
<p style="font-family:monospace;font-size:1.05rem">${origin}</p>

<h2>CORS verdict for this origin</h2>
<div class="verdict ${corsVerdict.startsWith('✅') ? 'ok' : corsVerdict.startsWith('❌') ? 'fail' : 'warn'}">${corsVerdict}</div>

<h2>Key proxy / forwarding headers</h2>
<table>
${row('x-forwarded-for', Array.isArray(h['x-forwarded-for']) ? h['x-forwarded-for'].join(', ') : (h['x-forwarded-for'] as string ?? ''))}
${row('x-forwarded-host', h['x-forwarded-host'] as string ?? '')}
${row('x-forwarded-proto', h['x-forwarded-proto'] as string ?? '')}
${row('x-real-ip', h['x-real-ip'] as string ?? '')}
${row('cf-connecting-ip', h['cf-connecting-ip'] as string ?? '')}
${row('cf-ray', h['cf-ray'] as string ?? '')}
${row('cf-ipcountry', h['cf-ipcountry'] as string ?? '')}
${row('via', h['via'] as string ?? '')}
${row('host', h['host'] as string ?? '')}
${row('socket IP (req.socket)', req.socket?.remoteAddress ?? '')}
${row('req.ip (express)', req.ip ?? '')}
</table>

<h2>Recent CORS decisions (last 10)</h2>
<div class="recent">
${recentCorsDecisions.slice(0, 10).map(d =>
    `<div class="recent-entry ${d.allowed ? 'recent-ok' : 'recent-fail'}">
      ${d.allowed ? '✅' : '❌'} <strong>${d.origin || '(no origin)'}</strong> — ${d.reason} <span style="color:#888">${d.time}</span>
    </div>`
).join('') || '<p style="color:#aaa">No decisions recorded yet.</p>'}
</div>

<h2>All request headers</h2>
<table>${allHeaders}</table>
</body></html>`);
    });
}

// Debug endpoints - development + ENABLE_DEBUG_ROUTES=true only
if (debugRoutesEnabled) {
    app.get('/__debug/cors', (req, res) => {
        res.status(200).json({
            recent: recentCorsDecisions,
            env: {
                NODE_ENV: process.env.NODE_ENV,
                ALLOW_LAN: process.env.ALLOW_LAN,
                PERMISSIVE_DEV_CORS: process.env.PERMISSIVE_DEV_CORS,
                DEV_CORS_ALLOW_ORIGINS: process.env.DEV_CORS_ALLOW_ORIGINS,
                LAN_PORT_FLEX: process.env.LAN_PORT_FLEX
            }
        });
    });

    // Echo endpoint to inspect what the mobile device sends (origin, headers, method, body)
    app.all('/__debug/echo', (req, res) => {
        res.status(200).json({
            method: req.method,
            url: req.originalUrl,
            time: new Date().toISOString(),
            originHeader: req.headers.origin,
            hostHeader: req.headers.host,
            ip: req.ip,
            ips: (req as any).ips,
            headers: req.headers,
            body: req.body,
            query: req.query
        });
    });
}

// JSON 404 fallback
// Generic error handler (after routes, before 404) to ensure CORS headers are still applied upstream
// eslint-disable-next-line @typescript-eslint/no-unused-vars
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    // CORS headers are NOT added here. For an allowed origin the cors()
    // middleware already set them before the route ran; for a refused origin
    // (this handler also receives cors()'s own "Not allowed by CORS") echoing
    // the Origin back with credentials would hand the response to exactly the
    // site the allowlist rejected.
    const status = err.status && Number.isInteger(err.status) ? err.status : 500;
    const payload: any = { code: status, message: status === 500 ? 'Erro interno do servidor' : err.message };
    if (status !== 500) payload.error = err.message;
    res.status(status).json(payload);
});

app.use((req, res) => {
    res.status(404).json({ code: 404, message: 'Rota não encontrada', path: req.originalUrl });
});

// Set up the Express application to listen on configured port (only in non-test environment)
if (process.env.NODE_ENV !== 'test') {
  // Em production/staging, configuração insegura não sobe (captcha sem chave,
  // bucket privado ausente, pagamento simulado ligado…).
  exigirConfiguracaoSegura();
  const PORT = process.env.PORT ? parseInt(process.env.PORT) : 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server is running on port ${PORT}`);
    
    // Start session cleanup service (cleanup expired sessions every hour)
    const cleanupInterval = parseInt(process.env.SESSION_CLEANUP_INTERVAL_MS || '3600000', 10);
    sessionCleanupService.startCleanup(cleanupInterval);
    
    // Start password reset token cleanup service (cleanup expired tokens every hour)
    passwordResetTokenCleanupService.start(); // Default: 1 hour

    // Aceite automático de devoluções silenciosas (CDC art. 49) — a cada hora.
    devolucaoAutoAceiteService.start();
    reembolsoEncerramentoService.start();
    comprovanteRecusadoService.start();
    // Pedidos que nunca foram pagos devolvem o estoque reservado.
    reservaExpiracaoService.start();
    pixBancoVarreduraService.start();

    // Lembrete matinal de baixas pendentes do Pix manual (08:00 Brasília).
    baixaLembreteService.start();

    // Lembrete semanal de repasses a fazer, para quem cuida do dinheiro do
    // grupo (sexta, 08:00 Brasília).
    repasseLembreteService.start();

    // Retention/pruning for security log tables (daily).
    securityLogCleanupService.start();
    // Exclusão de conta após a carência de 30 dias + purga fiscal de 6 anos (D57) — diário.
    contaExclusaoService.start();

    // Recalcula os alertas de segurança periodicamente para alimentar o
    // histórico (auditoria) mesmo sem ninguém abrir o painel.
    securityAlertHistoricoService.start();
  });
}

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully...');
  sessionCleanupService.stopCleanup();
  passwordResetTokenCleanupService.stop();
  devolucaoAutoAceiteService.stop();
  reembolsoEncerramentoService.stop();
  comprovanteRecusadoService.stop();
  reservaExpiracaoService.stop();
  pixBancoVarreduraService.stop();
  baixaLembreteService.stop();
  repasseLembreteService.stop();
  securityLogCleanupService.stop();
  securityAlertHistoricoService.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  sessionCleanupService.stopCleanup();
  passwordResetTokenCleanupService.stop();
  devolucaoAutoAceiteService.stop();
  reembolsoEncerramentoService.stop();
  comprovanteRecusadoService.stop();
  reservaExpiracaoService.stop();
  pixBancoVarreduraService.stop();
  baixaLembreteService.stop();
  repasseLembreteService.stop();
  securityLogCleanupService.stop();
  securityAlertHistoricoService.stop();
  process.exit(0);
});