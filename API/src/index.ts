// Prepend ISO timestamp to every console output so logs are interpretable without a log aggregator
(['log', 'warn', 'error', 'info', 'debug'] as const).forEach(method => {
    const original = console[method].bind(console);
    (console[method] as any) = (...args: unknown[]) => original(`[${new Date().toISOString()}]`, ...args);
});

// Import necessary modules and types
import express, { Router } from 'express';
import cors from 'cors'; // Import the cors package
import multer from 'multer'; // Import multer for error handling
import cookieParser from 'cookie-parser'; // Import cookie parser

// Import user management controllers
import {
    createUsuario,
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
import { register, login, logout, resendVerification, logoutAll, getCurrentUser, getUserProfile, verifyEmail, changePassword, forceChangePassword, requestPasswordReset, resetPassword, deleteMyAccount, setup2FA, verifySetup2FA, verifyLogin2FA, requestEmailOtp, disable2FA, regenerateBackupCodes, get2FAStatus, trustDevice, getSecurityInfo, revokeSession, enableEmail2FA, disableEmail2FA } from './controllers/auth.controllers';
import { getFullProfile, updateNome, updateBio, updateSlug, updateHorarios, updateRecebimento, updateEntrega, setAvatar } from './controllers/userProfile.controllers';
import { previewCep, listEnderecos, addEndereco, removeEndereco } from './controllers/userEndereco.controllers';
import { listSocialProfiles, addSocialProfile, removeSocialProfile } from './controllers/userSocialProfile.controllers';
import { listWhatsapp, addWhatsapp, removeWhatsapp } from './controllers/userWhatsapp.controllers';
import { getMinhaAssinatura, listAssinaturas, getAssinaturaHistorico, registrarAssinatura } from './controllers/assinatura.controllers';
import { getMeuCadastroFiscal, putMeuCadastroFiscal, getCadastroFiscalGrupo, putCadastroFiscalGrupo, anexarNotaFiscalCompra, baixarNotaFiscalCompra, solicitarNotaFiscalCompra, baixarCsvFiscal } from './controllers/fiscal.controllers';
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
    avaliarFreteBody, setPlataformaComissaoBody, updateEntregaBody, pagarRepasseBody,
    solicitarDevolucaoBody,
    grupoGrantParams, grantAccessBody,
    plantaIdParams, plantaImagemParams,
    createPlantaBody, updatePlantaNomeBody, updatePlantaDescricaoBody,
    updatePlantaEspecieBody, updatePlantaVariedadeBody,
    setPlantaPublicBody, addPlantaImagemBody,
    plantioIdParams, plantioImagemParams,
    createPlantioBody, setPlantioPublicBody, addPlantioImagemBody,
    addPlantioComentarioBody, plantioComentarioParams,
    setPlantaVisibilityBody, setPlantioVisibilityBody,
    proposePlantaVisibilityBody, plantaVisibilityProposalParams, plantaVisibilityVoteBody,
    targetUserIdParams, blockUserBody,
    colheitaIdParams, colheitaImagemParams, colheitaComentarioParams,
    createColheitaBody, setColheitaPublicBody, setColheitaVisibilityBody,
    setColheitaQuantidadeBody, setColheitaUnidadeBody,
    addColheitaImagemBody, addColheitaComentarioBody, linkColheitaPlantioBody,
    processamentoIdParams, processamentoImagemParams, processamentoComentarioParams,
    createProcessamentoBody, setProcessamentoPublicBody, setProcessamentoVisibilityBody,
    setProcessamentoTaxaBody, setProcessamentoLoteBody,
    addProcessamentoImagemBody, addProcessamentoComentarioBody, linkProcessamentoColheitaBody,
    linkProcessamentoProdutoArtesanalBody,
    produtoArtesanalIdParams, produtoArtesanalImagemParams, createProdutoArtesanalBody,
    updateProdutoArtesanalNomeBody, updateProdutoArtesanalDescricaoBody,
    setProdutoArtesanalPublicBody, setProdutoArtesanalVisibilityBody, addProdutoArtesanalImagemBody,
    createEspecieBody, especieIdParams, createVariedadeBody,
    mergeEspeciesBody, unificacaoIdParams,
    createLocalizacaoBody, localizacaoIdParams, koppenCodeParams,
    produtoIdParams, reprovarProdutoBody, compraIdParams, comprovanteArquivoParams, avaliacaoIdParams, vendedorIdParams, compraItemParams,
    produtoImagemParams, addProdutoImagemBody, notificacaoIdParams,
    createProdutoBody, updateProdutoBody, createCompraBody, createCarrinhoBody, avaliarProdutoBody, comentarAvaliacaoBody, naoEntregueBody, contestarReembolsoBody, setCarrinhoItemBody, comprovantePixBody, comprovantePixParams, recusarComprovanteBody, cancelarCompraBody,
    conversaIdParams, enviarMensagemBody, mensagemParams,
    reportUserBody, denunciaUsuarioIdParams, reviewDenunciaUsuarioBody,
    addGastoBody, updateGastoBody, gastoRestoreParams, gastoAlvoProcessamentoBody, plantioGastoParams, colheitaGastoParams, processamentoGastoParams, plantaGastoParams,
    addAtividadeFinanceiraBody, updateAtividadeFinanceiraBody, atividadeFinanceiraParams,
} from './middleware/validationPerfil';
import {
    createPlanta, listMyPlantas, listPublicPlantas, getPlanta,
    setPlantaPublic, setPlantaVisibility, removePlanta,
    listDeletedPlantas, restorePlanta,
    updatePlantaNome, updatePlantaDescricao, updatePlantaEspecie, updatePlantaVariedade,
    listPlantaImagens, addPlantaImagem, setPlantaImagemPrincipal, removePlantaImagem,
} from './controllers/planta.controllers';
import {
    createProdutoArtesanal, listMyProdutosArtesanais, listPublicProdutosArtesanais,
    listDeletedProdutosArtesanais, getProdutoArtesanal,
    setProdutoArtesanalPublic, setProdutoArtesanalVisibility, removeProdutoArtesanal, restoreProdutoArtesanal,
    updateProdutoArtesanalNome, updateProdutoArtesanalDescricao,
    listProdutoArtesanalImagens, addProdutoArtesanalImagem, setProdutoArtesanalImagemPrincipal, removeProdutoArtesanalImagem,
} from './controllers/produtoArtesanal.controllers';
import {
    searchEspecies, createEspecie, listVariedadesForEspecie, createVariedade,
    mergeEspecies, listEspecieUnificacoes, desfazerUnificacao,
    getEspecieProfile, getEspecieProfileFotos,
    addEspecieProfileEntry, deleteEspecieProfileEntry,
    confirmEspecieProfileEntry, unconfirmEspecieProfileEntry,
    listBotanicalDiscussao, postBotanicalDiscussao, removeBotanicalDiscussao,
} from './controllers/especie.controllers';
import {
    listClimas, classifyClima, getClimaByCode,
    createLocalizacao, getLocalizacao, getPrevisaoTempo,
    assessZarc, listZarcRecomendacoes, recommendZarcCrops,
    searchZarcMunicipios, searchZarcCulturas, getZarcRiscoAnual, getMunicipioPorCoordenada,
} from './controllers/geo.controllers';
import {
    createProduto, listMeusProdutos, searchProdutos, searchProdutosPublic, getProduto, updateProduto, deleteProduto,
    listProdutosPendentesAprovacao, aprovarProduto, reprovarProduto, getProdutoHistorico,
    createCompra, getCompra, listMinhasCompras, listMinhasVendas,
    listEntregas, listEntregasHistorico,
    separarCompra, conferirCompra, entregarCompra, enviarComprovanteFrete, baixarComprovanteFrete, enviarComprovanteReembolso, baixarComprovanteReembolso, confirmarReembolsoCompra, contestarReembolsoCompra, reverterCompra, cancelarCompra, confirmarPagamentoCompra, anexarComprovanteCompra, recusarComprovanteCompra, enviarComprovanteCompra, baixarComprovanteCompra, baixarQrCodeCompra,
    listAvaliacoes, avaliarProduto, comentarAvaliacao, getPagamentoStatus, efiPixWebhook,
    getVendedorAvaliacao, avaliarVendedor, reportarNaoEntregue,
    addProdutoImagem, removeProdutoImagem, setProdutoImagemPrincipal, createCarrinho, reembolsarCompra,
    getCarrinho, setCarrinhoItem, removeCarrinhoItem, clearCarrinho,
    listNotificacoes, countNotificacoes, marcarNotificacaoLida, marcarTodasNotificacoesLidas,
    getOrCreateConversa, getOrCreateConversaComVendedor, listConversas, listMensagens, enviarMensagem, deletarMensagem, marcarConversaLida, countMensagens, streamEvents,
    requestSementesAutorizacao, listMinhasSementesAutorizacoes, getSementesAutorizacaoStatus,
    listSementesAutorizacoes, approveSementesAutorizacao, rejectSementesAutorizacao, revokeSementesAutorizacao,
    requestVendedorAutorizacao, listMinhasVendedorAutorizacoes, getVendedorTierStatus,
    requestGrupoVendedorAutorizacao, getGrupoVendedorAutorizacaoStatus, listGrupoVendedorAutorizacoes,
    approveGrupoVendedorAutorizacao, rejectGrupoVendedorAutorizacao, revokeGrupoVendedorAutorizacao,
    getGrupoRepassePendencias, listGrupoRepasses, pagarGrupoRepasse, enviarComprovanteRepasse,
    confirmarGrupoRepasse, meusRepasses, baixarComprovanteRepasse, rejeitarComprovanteRepasse, baixarQrCodeRepasse,
    listVendedorAutorizacoes, approveVendedorAutorizacao, rejectVendedorAutorizacao, revokeVendedorAutorizacao,
    purgeVendedorAutorizacaoDocs,
    avaliarFrete, getPlataformaComissao, setPlataformaComissao,
    simularPagamento, getPagamentoModo,
    listRepasses, pagarRepasse,
    solicitarDevolucao, aceitarDevolucao,
    fileDenunciaProduto, listDenuncias, reviewDenuncia,
} from './controllers/marketplace.controllers';
import {
    getPlantaVisibilityProposal, proposePlantaVisibility,
    votePlantaVisibility, cancelPlantaVisibilityProposal,
} from './controllers/plantaVisibilityProposal.controllers';
import {
    createPlantio, listMyPlantios, listPublicPlantios, listPlantiosByPlanta, getPlantio,
    setPlantioPublic, setPlantioVisibility, removePlantio, restorePlantio, listDeletedPlantiosByPlanta,
    listPlantioImagens, addPlantioImagem, setPlantioImagemPrincipal, removePlantioImagem,
    listPlantioComentarios, addPlantioComentario, removePlantioComentario,
    getPlantioPublic, listPlantioImagensPublic, listPlantioComentariosPublic,
} from './controllers/plantio.controllers';
import {
    followUser, unfollowUser, listFollowing, listFollowers,
    blockUser, unblockUser, listBlocked,
    reportUser, listDenunciasUsuario, reviewDenunciaUsuario,
} from './controllers/social.controllers';
import {
    createColheita, listMyColheitas, listPublicColheitas, listColheitasByPlantio, listColheitasByPlanta, listDeletedColheitasByPlanta, listDeletedColheitasByPlantio,
    getColheita, setColheitaPublic, setColheitaVisibility, setColheitaQuantidade, setColheitaUnidade, listUnidades,
    removeColheita, restoreColheita, linkColheitaPlantio, unlinkColheitaPlantio,
    listColheitaImagens, addColheitaImagem, setColheitaImagemPrincipal, removeColheitaImagem,
    listColheitaComentarios, addColheitaComentario, removeColheitaComentario,
    getColheitaPublic, listColheitaImagensPublic, listColheitaComentariosPublic, listColheitasByPlantioPublic,
} from './controllers/colheita.controllers';
import {
    createProcessamento, listMyProcessamentos, listPublicProcessamentos, listProcessamentosByColheita, listDeletedProcessamentosByColheita,
    listProcessamentosByPlanta, listDeletedProcessamentosByPlanta,
    getProcessamento, setProcessamentoPublic, setProcessamentoVisibility, setProcessamentoTaxa, setProcessamentoLote,
    removeProcessamento, restoreProcessamento, linkProcessamentoColheita, unlinkProcessamentoColheita,
    linkProcessamentoProdutoArtesanal, unlinkProcessamentoProdutoArtesanal,
    listProcessamentosByProdutoArtesanal, listDeletedProcessamentosByProdutoArtesanal,
    listProcessamentoImagens, addProcessamentoImagem, setProcessamentoImagemPrincipal, removeProcessamentoImagem,
    listProcessamentoComentarios, addProcessamentoComentario, removeProcessamentoComentario,
    getProcessamentoPublic, listProcessamentoImagensPublic, listProcessamentoComentariosPublic, listProcessamentosByColheitaPublic,
} from './controllers/processamento.controllers';
import {
    listPlantioGastos, addPlantioGasto, updatePlantioGasto, removePlantioGasto,
    listColheitaGastos, addColheitaGasto, updateColheitaGasto, removeColheitaGasto,
    listProcessamentoGastos, addProcessamentoGasto, updateProcessamentoGasto, removeProcessamentoGasto,
    listPlantaGastos, addPlantaGasto, updatePlantaGasto, removePlantaGasto,
    getGastosResumo, getGastosResumoMinhaParte, restoreGasto, listGastosExcluidos,
    listGastoAlvos, createGastoAlvoProcessamento,
    addAtividadeFinanceira, addImagemAtividadeFinanceira, removeImagemAtividadeFinanceira, updateAtividadeFinanceira, restoreAtividadeFinanceira, removeAtividadeFinanceira,
} from './controllers/gasto.controllers';
import {
    listFuncionalidadesAuth, listAcessosAuth,
    listGrupoMembers, searchGrupoUserCandidates,
    grantGrupoMemberAccess, revokeGrupoMemberAccess,
    listMyGrupoConvites, acceptGrupoConvite, declineGrupoConvite, leaveGrupo, getGrupoPermissoesCatalogo,
    pedirAcessoGrupo, listPedidosAcessoGrupo,
} from './controllers/grupoMember.controllers';

// Import 2FA specific controllers
import { request2FARecovery, verify2FARecovery, get2FARecoveryStatus } from './controllers/twoFactor.controllers';

// Import image controllers
import { createImagem, createVideoImagem, deleteImagem, upload, uploadComprovante, getImagensByUserId } from './controllers/imagens.controllers';

// Import security dashboard controllers
import {
  getSystemOverview, getTopRiskUsers, getLoginTimeline, getSuspiciousTimeline,
  getRecentlyRevokedSessions, getActiveLockouts, getReembolsosContestados, getComprovantesRecusados, getActiveBlacklistedDevices as getActiveForbiddenDevices,
  getDeviceDetail, getUserDetail, getTableRecord,
  getTwoFactorAttempts, getSuspiciousActivities,
  getActivityLogs, getActivityLogUserSuggestions, getActivityLogTableSuggestions,
  getSuspiciousActivityLogs, getSuspiciousActivityReasonSuggestions, reviewSuspiciousActivity,
  getAutoActionLogs, getAutoActionTypeSuggestions, reviewAutoAction,
  getUserSecurityProfile,
} from './controllers/securityDashboard.controllers';

// Import device detail view controller
import { getDeviceDetailView } from './controllers/deviceDetailView.controllers';

// Import access grant controllers
import {
  listFuncionalidades, listAcessos, listUsuarios,
  grantUserAccess, revokeUserAccess, getUserGrants, getUserGrantHistory, getAllActiveGrants,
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
import { getIPBlocks, blockIP, unblockIP, getIPBlockHistory, getAllIPBlockHistory } from './controllers/ipBlock.controller';

// Terms & Privacy Policy
import {
  getCurrentTermos, getCurrentPolitica, getConsentStatus, getUserSignedDocs,
  signTermos, signPolitica, revokeTermos, revokePolitica,
  publishTermos, publishPolitica,
  getTermosHistory, getPoliticaHistory,
} from './controllers/termsAndPolicy.controllers';
import { requireConsent } from './middleware/consentCheck';

// Security Alerts
import { getSecurityAlerts, getAlertStatistics, markAsReviewed, extendIPBlock as extendIPBlockAlert } from './controllers/securityAlert.controller';

// Import validation middleware
import { 
    validateBody, 
    validateParams, 
    sanitizeBody,
    usuarioSchema,
    usuarioUpdateSchema,
    loginSchema,
    registerSchema,
    changePasswordSchema,
    passwordResetRequestSchema,
    passwordResetSchema,
    idSchema,
    uuidSchema,
    userIdSchema,
    usernameSlugSchema,
    createIPRateLimiter,
    createUserRateLimiter,
    createHybridRateLimiter,
    globalRateLimiter
} from './middleware/validation';
// Import session authentication middleware
import { authenticateSession, optionalAuth, authenticateStream } from './middleware/sessionAuth';

// Import device verification middleware
import { verifyDevice } from './middleware/deviceVerification';

// Import admin authorization middleware
import { requireAdmin, requireGrant, requireSecurityRead } from './middleware/adminAuth';

// Import activity logging middleware
import { initRequestContext, activityLogger } from './middleware/activityLogger';

// Import security check middleware
import { checkSecurityRestrictions } from './middleware/securityCheck';

// Import threat detection middleware
import { detectThreats, monitorThreats } from './middleware/threatDetection';

// Import IP spoofing detection middleware
import { detectAndLogIPSpoofing } from './middleware/ipSpoofingDetection';

// Import session cleanup service
import { sessionCleanupService } from './services/infra/sessionCleanupService';
import { passwordResetTokenCleanupService } from './services/infra/passwordResetTokenCleanupService';
import { devolucaoAutoAceiteService } from './services/marketplace/devolucaoAutoAceiteService';
import { reembolsoEncerramentoService } from './services/marketplace/reembolsoEncerramentoService';
import { comprovanteRecusadoService } from './services/marketplace/comprovanteRecusadoService';
import { baixaLembreteService } from './services/marketplace/baixaLembreteService';
import { repasseLembreteService } from './services/marketplace/repasseLembreteService';
import { securityLogCleanupService } from './services/infra/securityLogCleanupService';
import { getVapidKey, subscribePush, unsubscribePush } from './controllers/push.controllers';
require('dotenv').config({path:__dirname+'/./../../.env'})

// Create an Express application
export const app = express();

// Trust proxy configuration
// SECURITY: We ONLY trust Cloudflare proxies to prevent IP spoofing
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
app.set('trust proxy', cloudflareIPRanges);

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

        const PROD_ORIGINS = [
            'https://feirinhadesementes.com',
            'https://www.feirinhadesementes.com',
            'https://staging.feirinhadesementes.com',
            'https://feirinhadaesquina.com',
            'https://www.feirinhadaesquina.com',
            'https://staging.feirinhadaesquina.com',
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

console.log("Configurações do CORS:")
console.log(corsOptions)

console.log("process.env")
console.log(process.env)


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
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
    
    // Strict-Transport-Security (HSTS) - Force HTTPS in production
    const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    if (isProd) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    
    // Content Security Policy (adjust as needed for your frontend)
    // Allow broader connect-src in development so that a mobile device accessing the frontend via a LAN IP
    // can still reach the API (which may be the same host:3000). In production keep it strict (self + primary domains).
    const connectSrc = isProd
        ? "'self' https://feirinhadesementes.com https://www.feirinhadesementes.com"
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
app.use(express.json({ 
    limit: '10mb',
    verify: (req, res, buf) => {
        // Skip verification for preflight or empty bodies
        if (req.method === 'OPTIONS' || !buf || buf.length === 0) return;
        
        // Debug: Log raw body for login requests
        if (req.url === '/auth/login' && req.method === 'POST') {
            const bodyStr = buf.toString();
            console.log('🔴 [RAW BODY] Length:', bodyStr.length, 'chars');
            console.log('🔴 [RAW BODY] Content:', bodyStr.substring(0, 150) + '...');
            try {
                const parsed = JSON.parse(bodyStr);
                console.log('🔴 [RAW BODY] Parsed keys:', Object.keys(parsed));
                console.log('🔴 [RAW BODY] Has captchaToken:', 'captchaToken' in parsed ? 'YES' : 'NO');
                if (parsed.captchaToken) {
                    console.log('🔴 [RAW BODY] captchaToken length:', parsed.captchaToken.length);
                }
            } catch (e) {
                console.error('🔴 [RAW BODY] Parse error:', e);
            }
        }
        
        try {
            JSON.parse(buf.toString());
        } catch (e) {
            throw new Error('Invalid JSON');
        }
    }
}));
app.use(express.urlencoded({ 
    extended: false, 
    limit: '10mb',
    parameterLimit: 100 // Limit number of parameters
}));
app.use(express.static('public'))

// Debug: Log req.body right after express.json parsing
app.use((req, res, next) => {
    if (req.url === '/auth/login' && req.method === 'POST') {
        console.log('🟠 [AFTER JSON PARSE] req.body keys:', Object.keys(req.body || {}));
        console.log('🟠 [AFTER JSON PARSE] Has captchaToken:', 'captchaToken' in (req.body || {}));
    }
    next();
});

// Add cookie parser middleware
app.use(cookieParser());

// Debug: Log req.body after cookie parser
app.use((req, res, next) => {
    if (req.url === '/auth/login' && req.method === 'POST') {
        console.log('🟣 [AFTER COOKIE PARSER] req.body keys:', Object.keys(req.body || {}));
        console.log('🟣 [AFTER COOKIE PARSER] Has captchaToken:', 'captchaToken' in (req.body || {}));
    }
    next();
});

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
// Failures only: a group onboarding from one shared IP (CGNAT / one hall
// router) must not lock itself out with successful logins.
const loginLimiter = createIPRateLimiter(15 * 60 * 1000, 10, 'Máximo 10 tentativas de login por IP a cada 15 minutos', { countOnlyFailures: true });
const passwordResetRequestLimiter = createIPRateLimiter(60 * 60 * 1000, 3, 'Máximo 3 solicitações de reset por IP a cada hora');
const cepLimiter = createIPRateLimiter(60 * 1000, 20, 'Máximo 20 consultas de CEP por IP por minuto');

// User-based limiters for authenticated endpoints (fair per-user limits)
const createUserLimiter = createUserRateLimiter(15 * 60 * 1000, 5, 'Máximo 5 usuários criados por conta a cada 15 minutos');
const uploadImageLimiter = createUserRateLimiter(60 * 1000, 20, 'Máximo 20 uploads de imagem por minuto');
const passwordChangeLimiter = createUserRateLimiter(60 * 60 * 1000, 3, 'Máximo 3 mudanças de senha por hora');

// Content management limiters
const deleteImageLimiter = createUserRateLimiter(60 * 1000, 20, 'Máximo 20 exclusões de imagens por minuto');

// Marketplace chat (Phase 11b): 30 messages/min/user.
const enviarMensagemLimiter = createUserRateLimiter(60 * 1000, 30, 'Máximo 30 mensagens por minuto');

// Account management limiters
const logoutLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 logouts por minuto');
const logoutAllLimiter = createUserRateLimiter(5 * 60 * 1000, 3, 'Máximo 3 logouts de todas as sessões a cada 5 minutos');
const revokeSessionLimiter = createUserRateLimiter(60 * 1000, 10, 'Máximo 10 revogações de sessão por minuto');

// Hybrid limiters for sensitive operations (both IP and user limits)
const deleteAccountLimiter = createHybridRateLimiter(60 * 60 * 1000, 2, 5, 'Máximo 2 tentativas de exclusão de conta por usuário a cada hora', 'Máximo 5 tentativas de exclusão de conta por IP a cada hora');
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
// Email verification
taskRouter.get('/auth/verify-email', verifyEmail);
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
    validateBody(passwordResetSchema),
    resetPassword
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
    verifyDevice,
    monitorThreats,
    getCurrentUser
);
taskRouter.get('/auth/profile',
    authenticateSession,
    verifyDevice,
    monitorThreats,
    getUserProfile
);
// ── User profile routes ────────────────────────────────────────────────────
const A = [authenticateSession, verifyDevice, monitorThreats] as const;

taskRouter.get('/auth/profile/full',                     ...A, getFullProfile);
taskRouter.put('/auth/profile/nome',                     ...A, validateBody(updateNomeBody), updateNome);
taskRouter.put('/auth/profile/bio',                      ...A, updateBio);
taskRouter.put('/auth/profile/slug',                     ...A, validateBody(updateSlugBody), updateSlug);
// Horário dos pedidos (gates the user's listings in the feirinha) + entregas.
taskRouter.put('/auth/profile/horarios',                 ...A, validateBody(updateHorariosBody), updateHorarios);
// Dados de recebimento do vendedor (CPF + chave Pix + conta Efí p/ split).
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
taskRouter.get('/auth/grupos/:grupoId/members/search',                      ...A, validateParams(grupoIdParams),    searchGrupoUserCandidates);
taskRouter.post('/auth/grupos/:grupoId/grants',                             ...A, validateParams(grupoIdParams),    validateBody(grantAccessBody), grantGrupoMemberAccess);
taskRouter.delete('/auth/grupos/:grupoId/grants/:grantId',                  ...A, validateParams(grupoGrantParams), revokeGrupoMemberAccess);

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
taskRouter.get   ('/auth/plantas/:plantaId/visibility-proposal', ...A, validateParams(plantaIdParams),                                              getPlantaVisibilityProposal);
taskRouter.post  ('/auth/plantas/:plantaId/visibility-proposal', ...A, validateParams(plantaIdParams),     validateBody(proposePlantaVisibilityBody), proposePlantaVisibility);
taskRouter.post  ('/auth/plantas/:plantaId/visibility-proposal/:proposalId/vote', ...A, validateParams(plantaVisibilityProposalParams), validateBody(plantaVisibilityVoteBody), votePlantaVisibility);
taskRouter.delete('/auth/plantas/:plantaId/visibility-proposal/:proposalId',      ...A, validateParams(plantaVisibilityProposalParams),                                       cancelPlantaVisibilityProposal);
taskRouter.delete('/auth/plantas/:plantaId',                    ...A, validateParams(plantaIdParams),                                     removePlanta);
taskRouter.post  ('/auth/plantas/:plantaId/restaurar',          ...A, validateParams(plantaIdParams),                                     restorePlanta);

taskRouter.put   ('/auth/plantas/:plantaId/nome',               ...A, validateParams(plantaIdParams),     validateBody(updatePlantaNomeBody),      updatePlantaNome);
taskRouter.put   ('/auth/plantas/:plantaId/descricao',          ...A, validateParams(plantaIdParams),     validateBody(updatePlantaDescricaoBody), updatePlantaDescricao);
taskRouter.put   ('/auth/plantas/:plantaId/especie',            ...A, validateParams(plantaIdParams),     validateBody(updatePlantaEspecieBody),   updatePlantaEspecie);
taskRouter.put   ('/auth/plantas/:plantaId/variedade',          ...A, validateParams(plantaIdParams),     validateBody(updatePlantaVariedadeBody), updatePlantaVariedade);

taskRouter.get   ('/auth/plantas/:plantaId/imagens',                       ...A, validateParams(plantaIdParams),                                            listPlantaImagens);
taskRouter.post  ('/auth/plantas/:plantaId/imagens',                       ...A, validateParams(plantaIdParams),     validateBody(addPlantaImagemBody),     addPlantaImagem);
taskRouter.put   ('/auth/plantas/:plantaId/imagens/:plantaImagemId/principal', ...A, validateParams(plantaImagemParams),                                     setPlantaImagemPrincipal);
taskRouter.delete('/auth/plantas/:plantaId/imagens/:plantaImagemId',       ...A, validateParams(plantaImagemParams),                                        removePlantaImagem);

// Plantios scoped under a planta (handy for "show me this plant's plantings").
taskRouter.get   ('/auth/plantas/:plantaId/plantios',           ...A, validateParams(plantaIdParams),                                       listPlantiosByPlanta);
taskRouter.get   ('/auth/plantas/:plantaId/plantios/deleted',   ...A, validateParams(plantaIdParams),                                       listDeletedPlantiosByPlanta);

// ── Produtos artesanais (handmade products; no species, only processamentos) ──
// Same privacy model as plantas: created private; owner opts in via visibility.
taskRouter.post  ('/auth/produtos-artesanais',                          ...A, validateBody(createProdutoArtesanalBody),                                       createProdutoArtesanal);
taskRouter.get   ('/auth/produtos-artesanais',                          ...A,                                                                                 listMyProdutosArtesanais);
taskRouter.get   ('/auth/produtos-artesanais/public',                   ...A,                                                                                 listPublicProdutosArtesanais);
taskRouter.get   ('/auth/produtos-artesanais/deleted',                  ...A,                                                                                 listDeletedProdutosArtesanais);
taskRouter.get   ('/auth/produtos-artesanais/:produtoArtesanalId',      ...A, validateParams(produtoArtesanalIdParams),                                       getProdutoArtesanal);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/public',     ...A, validateParams(produtoArtesanalIdParams), validateBody(setProdutoArtesanalPublicBody),     setProdutoArtesanalPublic);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/visibility', ...A, validateParams(produtoArtesanalIdParams), validateBody(setProdutoArtesanalVisibilityBody), setProdutoArtesanalVisibility);
taskRouter.delete('/auth/produtos-artesanais/:produtoArtesanalId',      ...A, validateParams(produtoArtesanalIdParams),                                       removeProdutoArtesanal);
taskRouter.post  ('/auth/produtos-artesanais/:produtoArtesanalId/restaurar',  ...A, validateParams(produtoArtesanalIdParams),                                 restoreProdutoArtesanal);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/nome',       ...A, validateParams(produtoArtesanalIdParams), validateBody(updateProdutoArtesanalNomeBody),      updateProdutoArtesanalNome);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/descricao',  ...A, validateParams(produtoArtesanalIdParams), validateBody(updateProdutoArtesanalDescricaoBody), updateProdutoArtesanalDescricao);
taskRouter.get   ('/auth/produtos-artesanais/:produtoArtesanalId/imagens',                              ...A, validateParams(produtoArtesanalIdParams),                                    listProdutoArtesanalImagens);
taskRouter.post  ('/auth/produtos-artesanais/:produtoArtesanalId/imagens',                              ...A, validateParams(produtoArtesanalIdParams), validateBody(addProdutoArtesanalImagemBody), addProdutoArtesanalImagem);
taskRouter.put   ('/auth/produtos-artesanais/:produtoArtesanalId/imagens/:produtoArtesanalImagemId/principal', ...A, validateParams(produtoArtesanalImagemParams),                          setProdutoArtesanalImagemPrincipal);
taskRouter.delete('/auth/produtos-artesanais/:produtoArtesanalId/imagens/:produtoArtesanalImagemId',    ...A, validateParams(produtoArtesanalImagemParams),                                removeProdutoArtesanalImagem);
// Processamentos scoped under a produto artesanal.
taskRouter.get   ('/auth/produtos-artesanais/:produtoArtesanalId/processamentos',         ...A, validateParams(produtoArtesanalIdParams),                          listProcessamentosByProdutoArtesanal);
taskRouter.get   ('/auth/produtos-artesanais/:produtoArtesanalId/processamentos/deleted', ...A, validateParams(produtoArtesanalIdParams),                          listDeletedProcessamentosByProdutoArtesanal);

// ── Espécie / Variedade (shared botanical catalog) ──────────────────────────
// Read-write to the community-contributed Especie + Variedade tables. Used by
// the planta create flow to explicitly link a plant to its species & variety
// (instead of accepting free-text scientific names that would silently create
// duplicate especie rows).
taskRouter.get   ('/auth/especies/search',                                ...A,                                                                       searchEspecies);
taskRouter.post  ('/auth/especies',                                       ...A, validateBody(createEspecieBody),                                      createEspecie);
taskRouter.get   ('/auth/especies/:especieId/variedades',                 ...A, validateParams(especieIdParams),                                      listVariedadesForEspecie);
taskRouter.post  ('/auth/especies/:especieId/variedades',                 ...A, validateParams(especieIdParams), validateBody(createVariedadeBody),   createVariedade);

// Espécie profile — crowdsourced "Dicas de cultivo" (the wider botanical-data
// collection was de-scoped in July 2026; dicas_cultivo is the only categoria).
taskRouter.get   ('/auth/especies/:especieId/profile',                    ...A, validateParams(especieIdParams),                                      getEspecieProfile);
taskRouter.get   ('/auth/especies/:especieId/profile/fotos',              ...A, validateParams(especieIdParams),                                      getEspecieProfileFotos);
taskRouter.post  ('/auth/especies/:especieId/profile/:categoria',         ...A, validateParams(especieIdParams),                                      addEspecieProfileEntry);
taskRouter.delete('/auth/especies/:especieId/profile/:categoria/:entryId',...A, validateParams(especieIdParams),                                      deleteEspecieProfileEntry);

// Phase 4 reviewer hierarchy — gated by `revisor_botanico/gerenciar`. The
// grant is issued one-on-one to vetted reviewers (agronomists, extension
// agents, university extension professors, EMBRAPA researchers). See
// CROWDSOURCING_BOTANICAL_DATA_STRATEGY.md.
taskRouter.post  ('/auth/especies/:especieId/profile/:categoria/:entryId/confirm',   ...A, requireGrant('revisor_botanico', 'gerenciar'), validateParams(especieIdParams), confirmEspecieProfileEntry);
taskRouter.post  ('/auth/especies/:especieId/profile/:categoria/:entryId/unconfirm', ...A, requireGrant('revisor_botanico', 'gerenciar'), validateParams(especieIdParams), unconfirmEspecieProfileEntry);

// Phase 6 — threaded discussion per cell (especie, categoria, optional UF).
// Reads + posts are auth-gated only; removal is gated in-controller (author
// OR moderacao grant).
taskRouter.get   ('/auth/especies/:especieId/discussao/:dimensao',          ...A, validateParams(especieIdParams), listBotanicalDiscussao);
taskRouter.post  ('/auth/especies/:especieId/discussao/:dimensao',          ...A, validateParams(especieIdParams), postBotanicalDiscussao);
taskRouter.delete('/auth/discussao/:messageId',                              ...A,                                  removeBotanicalDiscussao);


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
taskRouter.get   ('/auth/zarc/culturas',                    ...A,                                          searchZarcCulturas);
taskRouter.get   ('/auth/zarc/risco-anual',                 ...A,                                          getZarcRiscoAnual);

// ── Marketplace (produto_venda + compra + pagamento PIX via Efí + avaliações) ─
// Public storefront — no auth, so logged-out visitors can browse on the login
// screen. Buying still requires login (the client routes the buy through auth).
taskRouter.get   ('/produtos',                       searchProdutosPublic);
// Proveniência dos anúncios na vitrine deslogada — leitura sem auth dos
// registros super_public (promovidos ao serem vinculados a um anúncio). O
// ResourceAuthService trata viewer null: privado/public/denunciado seguem 403.
taskRouter.get   ('/plantios/:plantioId',                    validateParams(plantioIdParams),        getPlantioPublic);
taskRouter.get   ('/plantios/:plantioId/imagens',            validateParams(plantioIdParams),        listPlantioImagensPublic);
taskRouter.get   ('/plantios/:plantioId/comentarios',        validateParams(plantioIdParams),        listPlantioComentariosPublic);
taskRouter.get   ('/plantios/:plantioId/colheitas',          validateParams(plantioIdParams),        listColheitasByPlantioPublic);
taskRouter.get   ('/colheitas/:colheitaId',                  validateParams(colheitaIdParams),       getColheitaPublic);
taskRouter.get   ('/colheitas/:colheitaId/imagens',          validateParams(colheitaIdParams),       listColheitaImagensPublic);
taskRouter.get   ('/colheitas/:colheitaId/comentarios',      validateParams(colheitaIdParams),       listColheitaComentariosPublic);
taskRouter.get   ('/colheitas/:colheitaId/processamentos',   validateParams(colheitaIdParams),       listProcessamentosByColheitaPublic);
taskRouter.get   ('/processamentos/:processamentoId',              validateParams(processamentoIdParams), getProcessamentoPublic);
taskRouter.get   ('/processamentos/:processamentoId/imagens',      validateParams(processamentoIdParams), listProcessamentoImagensPublic);
taskRouter.get   ('/processamentos/:processamentoId/comentarios',  validateParams(processamentoIdParams), listProcessamentoComentariosPublic);
taskRouter.get   ('/auth/produtos',                  ...A,                                                        searchProdutos);
taskRouter.get   ('/auth/produtos/meus',             ...A,                                                        listMeusProdutos);
// Lens approval flow — fila de aprovação + stamp (grupo `produtos/aprovar`).
taskRouter.get   ('/auth/produtos/aprovacao',        ...A,                                                        listProdutosPendentesAprovacao);
taskRouter.post  ('/auth/produtos/:produtoId/aprovar', ...A, validateParams(produtoIdParams),                     aprovarProduto);
// The same queue's other outcome. Same grant (`produtos / aprovar`), checked in
// the controller; the optional `motivo` becomes the submitter's notificacao.
taskRouter.post  ('/auth/produtos/:produtoId/reprovar', ...A, validateParams(produtoIdParams), validateBody(reprovarProdutoBody), reprovarProduto);
taskRouter.get   ('/auth/produtos/:produtoId/historico', ...A, validateParams(produtoIdParams),                   getProdutoHistorico);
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
// LGPD (minimização): após a decisão, o moderador apaga os documentos; o
// veredito (quem revisou, quando, resultado) permanece.
taskRouter.post  ('/auth/vendedor/autorizacao/:autorizacaoId/purgar-documentos', ...A, requireGrant('moderacao', 'gerenciar'), purgeVendedorAutorizacaoDocs);

// Grupo vendedor — autorização de venda do GRUPO: o dono solicita, um admin
// da plataforma (grant moderacao/gerenciar) aprova/rejeita/revoga na aba
// Grupos do /moderacao. Anúncio grupo-branded exige o grupo aprovado ALÉM da
// aprovação pessoal de quem anuncia.
taskRouter.post  ('/auth/grupos/:grupoId/vendedor-autorizacao',        ...A,                                        requestGrupoVendedorAutorizacao);
taskRouter.get   ('/auth/grupos/:grupoId/vendedor-autorizacao/status', ...A,                                        getGrupoVendedorAutorizacaoStatus);
// Rateio grupo→produtor (Pix manual): pendências derivadas dos splits
// congelados; lote pago pelo admin financeiro; comprovante privado (proxy);
// confirmação exclusiva do produtor. Grants checados no service.
taskRouter.get   ('/auth/grupos/:grupoId/repasses/pendencias', ...A,                                     getGrupoRepassePendencias);
taskRouter.get   ('/auth/grupos/:grupoId/repasses',            ...A,                                     listGrupoRepasses);
taskRouter.post  ('/auth/grupos/:grupoId/repasses',            ...A,                                     pagarGrupoRepasse);
taskRouter.post  ('/auth/repasses-lote/:loteId/comprovante/arquivo', ...A, uploadImageLimiter, uploadComprovante.single('file'), enviarComprovanteRepasse);
taskRouter.post  ('/auth/repasses-lote/:loteId/confirmar',     ...A,                                     confirmarGrupoRepasse);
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

// Denúncias — moderation queue + review action (same grant gate).
taskRouter.get   ('/auth/denuncias',                           ...A, requireGrant('moderacao', 'gerenciar'),       listDenuncias);
taskRouter.post  ('/auth/denuncias/:denunciaId/review',        ...A, requireGrant('moderacao', 'gerenciar'),       reviewDenuncia);

taskRouter.get   ('/auth/compras/minhas',            ...A,                                                        listMinhasCompras);
taskRouter.get   ('/auth/compras/vendas',            ...A,                                                        listMinhasVendas);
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

// Comissão da plataforma — admin financeiro (grant financeiro/gerenciar).
// Assinaturas (D35): a pessoa vê a própria; o admin financeiro registra Pix/cortesia.
taskRouter.get   ('/auth/assinatura/minha',          ...A,                                                        getMinhaAssinatura);
taskRouter.get   ('/auth/financeiro/assinaturas',    ...A, requireGrant('financeiro', 'gerenciar'),               listAssinaturas);
taskRouter.get   ('/auth/financeiro/assinaturas/historico', ...A, requireGrant('financeiro', 'gerenciar'),        getAssinaturaHistorico);
taskRouter.post  ('/auth/financeiro/assinaturas',    ...A, requireGrant('financeiro', 'gerenciar'), validateBody(registrarAssinaturaBody), registrarAssinatura);
taskRouter.get   ('/auth/financeiro/comissao',       ...A, requireGrant('financeiro', 'gerenciar'),               getPlataformaComissao);
taskRouter.put   ('/auth/financeiro/comissao',       ...A, requireGrant('financeiro', 'gerenciar'), validateBody(setPlataformaComissaoBody), setPlataformaComissao);
// Repasses aos vendedores/grupos — fila derivada (pagas + entregues +
// liberacao_prevista vencida − repasses executados) e execução manual ou via
// Envio Pix da Efí. Mesmo grant do resto do painel financeiro.
taskRouter.get   ('/auth/financeiro/repasses',       ...A, requireGrant('financeiro', 'gerenciar'),               listRepasses);
taskRouter.post  ('/auth/financeiro/repasses/pagar', ...A, requireGrant('financeiro', 'gerenciar'), validateBody(pagarRepasseBody), pagarRepasse);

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

// Notificações (Phase 11a)
taskRouter.get   ('/auth/notificacoes',              ...A,                                                        listNotificacoes);
taskRouter.get   ('/auth/notificacoes/count',        ...A,                                                        countNotificacoes);
taskRouter.post  ('/auth/notificacoes/ler-todas',    ...A,                                                        marcarTodasNotificacoesLidas);
taskRouter.post  ('/auth/notificacoes/:notificacaoId/lida', ...A, validateParams(notificacaoIdParams),            marcarNotificacaoLida);

// Chat (Phase 11b)
taskRouter.get   ('/auth/conversas',                                  ...A,                                                                   listConversas);
taskRouter.get   ('/auth/conversas/mensagens/count',                  ...A,                                                                   countMensagens);
taskRouter.get   ('/auth/compras/:compraId/conversa',                 ...A, validateParams(compraIdParams),                                   getOrCreateConversa);
// Direct (orderless) thread with a seller — "Falar com o vendedor" on a card.
taskRouter.get   ('/auth/vendedores/:vendedorId/conversa',            ...A, validateParams(vendedorIdParams),                                 getOrCreateConversaComVendedor);
taskRouter.get   ('/auth/conversas/:conversaId/mensagens',            ...A, validateParams(conversaIdParams),                                 listMensagens);
taskRouter.post  ('/auth/conversas/:conversaId/mensagens',            ...A, validateParams(conversaIdParams), validateBody(enviarMensagemBody), enviarMensagemLimiter, enviarMensagem);
taskRouter.delete('/auth/conversas/:conversaId/mensagens/:mensagemId',...A, validateParams(mensagemParams),                                   deletarMensagem);
taskRouter.post  ('/auth/conversas/:conversaId/ler',                  ...A, validateParams(conversaIdParams),                                 marcarConversaLida);

// Realtime SSE (Phase 11c) — uses authenticateStream (token via ?token=) because
// EventSource can't set custom auth headers.
taskRouter.get   ('/auth/stream',                                     authenticateStream,                                                     streamEvents);

taskRouter.get   ('/auth/pagamento/status',          ...A,                                                        getPagamentoStatus);
// Modo do provedor de pagamento — o front usa para exibir (ou não) o botão
// "Simular pagamento" no modal do Pix.
taskRouter.get   ('/auth/pagamento/modo',            ...A,                                                        getPagamentoModo);
// Sandbox local: confirma um pagamento fake pelo mesmo caminho do webhook.
// O service recusa quando EFI_FAKE não está ligado (e NODE_ENV=production
// desliga o modo simulado por completo).
taskRouter.post  ('/auth/pagamento/:txid/simular',   ...A,                                                        simularPagamento);
// Efí PIX webhook — no session auth (Efí calls it).
taskRouter.post  ('/webhooks/efi/pix',               efiPixWebhook);

// ── Plantios (Stage 2) ──────────────────────────────────────────────────────
// Same LGPD private-by-default + moderation pattern as plantas.
taskRouter.post  ('/auth/plantios',                              ...A, validateBody(createPlantioBody),                                    createPlantio);
taskRouter.get   ('/auth/plantios',                              ...A,                                                                     listMyPlantios);
taskRouter.get   ('/auth/plantios/public',                       ...A,                                                                     listPublicPlantios);
taskRouter.get   ('/auth/plantios/:plantioId',                   ...A, validateParams(plantioIdParams),                                    getPlantio);
taskRouter.put   ('/auth/plantios/:plantioId/public',            ...A, validateParams(plantioIdParams),    validateBody(setPlantioPublicBody), setPlantioPublic);
taskRouter.put   ('/auth/plantios/:plantioId/visibility',        ...A, validateParams(plantioIdParams),    validateBody(setPlantioVisibilityBody), setPlantioVisibility);
taskRouter.delete('/auth/plantios/:plantioId',                   ...A, validateParams(plantioIdParams),                                    removePlantio);
taskRouter.put   ('/auth/plantios/:plantioId/restore',           ...A, validateParams(plantioIdParams),                                    restorePlantio);

taskRouter.get   ('/auth/plantios/:plantioId/imagens',                          ...A, validateParams(plantioIdParams),                                              listPlantioImagens);
taskRouter.post  ('/auth/plantios/:plantioId/imagens',                          ...A, validateParams(plantioIdParams),     validateBody(addPlantioImagemBody),       addPlantioImagem);
taskRouter.put   ('/auth/plantios/:plantioId/imagens/:plantioImagemId/principal', ...A, validateParams(plantioImagemParams),                                          setPlantioImagemPrincipal);
taskRouter.delete('/auth/plantios/:plantioId/imagens/:plantioImagemId',         ...A, validateParams(plantioImagemParams),                                          removePlantioImagem);

// Comentários
taskRouter.get   ('/auth/plantios/:plantioId/comentarios',                              ...A, validateParams(plantioIdParams),                                              listPlantioComentarios);
taskRouter.post  ('/auth/plantios/:plantioId/comentarios',                              ...A, validateParams(plantioIdParams),     validateBody(addPlantioComentarioBody),  addPlantioComentario);
taskRouter.delete('/auth/plantios/:plantioId/comentarios/:plantioComentarioId',         ...A, validateParams(plantioComentarioParams),                                      removePlantioComentario);

// ── Social graph (follow / block) ──────────────────────────────────────────
// Follow is asymmetric. A friendship (for "public" visibility) requires a
// mutual follow. Blocks override everything.
taskRouter.get   ('/auth/follow/following',                        ...A,                                                                                        listFollowing);
taskRouter.get   ('/auth/follow/followers',                        ...A,                                                                                        listFollowers);
taskRouter.post  ('/auth/follow/:targetUserId',                    ...A, validateParams(targetUserIdParams),                                                     followUser);
taskRouter.delete('/auth/follow/:targetUserId',                    ...A, validateParams(targetUserIdParams),                                                     unfollowUser);

taskRouter.get   ('/auth/block',                                   ...A,                                                                                        listBlocked);
taskRouter.post  ('/auth/block/:targetUserId',                     ...A, validateParams(targetUserIdParams),     validateBody(blockUserBody),                    blockUser);
taskRouter.delete('/auth/block/:targetUserId',                     ...A, validateParams(targetUserIdParams),                                                     unblockUser);

// Report an abusive user (offensive chat, harassment, scams). Moderators
// (moderacao/gerenciar) list + review them.
taskRouter.post  ('/auth/usuarios/:targetUserId/denuncias',        ...A, validateParams(targetUserIdParams),     validateBody(reportUserBody),                   reportUser);
taskRouter.get   ('/auth/denuncias-usuarios',                      ...A, requireGrant('moderacao', 'gerenciar'),                                                 listDenunciasUsuario);
taskRouter.post  ('/auth/denuncias-usuarios/:denunciaId/review',   ...A, requireGrant('moderacao', 'gerenciar'), validateParams(denunciaUsuarioIdParams), validateBody(reviewDenunciaUsuarioBody), reviewDenunciaUsuario);

// ── Colheitas (Stage 3) ────────────────────────────────────────────────────
// Same LGPD private-by-default + 3-tier visibility + soft-delete pattern as plantios.
taskRouter.post  ('/auth/colheitas',                                 ...A, validateBody(createColheitaBody),                                  createColheita);
taskRouter.get   ('/auth/colheitas',                                 ...A,                                                                    listMyColheitas);
taskRouter.get   ('/auth/colheitas/public',                          ...A,                                                                    listPublicColheitas);
taskRouter.get   ('/auth/colheitas/:colheitaId',                     ...A, validateParams(colheitaIdParams),                                  getColheita);
taskRouter.put   ('/auth/colheitas/:colheitaId/public',              ...A, validateParams(colheitaIdParams),    validateBody(setColheitaPublicBody),     setColheitaPublic);
taskRouter.put   ('/auth/colheitas/:colheitaId/visibility',          ...A, validateParams(colheitaIdParams),    validateBody(setColheitaVisibilityBody), setColheitaVisibility);
taskRouter.put   ('/auth/colheitas/:colheitaId/quantidade',          ...A, validateParams(colheitaIdParams),    validateBody(setColheitaQuantidadeBody), setColheitaQuantidade);
taskRouter.put   ('/auth/colheitas/:colheitaId/unidade',             ...A, validateParams(colheitaIdParams),    validateBody(setColheitaUnidadeBody),    setColheitaUnidade);
taskRouter.get   ('/auth/unidades',                                  ...A,                                                                    listUnidades);
taskRouter.delete('/auth/colheitas/:colheitaId',                     ...A, validateParams(colheitaIdParams),                                  removeColheita);
taskRouter.put   ('/auth/colheitas/:colheitaId/restore',             ...A, validateParams(colheitaIdParams),                                  restoreColheita);
taskRouter.put   ('/auth/colheitas/:colheitaId/plantio',             ...A, validateParams(colheitaIdParams),    validateBody(linkColheitaPlantioBody),   linkColheitaPlantio);
taskRouter.delete('/auth/colheitas/:colheitaId/plantio',             ...A, validateParams(colheitaIdParams),                                  unlinkColheitaPlantio);

// Imagens
taskRouter.get   ('/auth/colheitas/:colheitaId/imagens',                              ...A, validateParams(colheitaIdParams),                                              listColheitaImagens);
taskRouter.post  ('/auth/colheitas/:colheitaId/imagens',                              ...A, validateParams(colheitaIdParams),     validateBody(addColheitaImagemBody),       addColheitaImagem);
taskRouter.put   ('/auth/colheitas/:colheitaId/imagens/:colheitaImagemId/principal',  ...A, validateParams(colheitaImagemParams),                                          setColheitaImagemPrincipal);
taskRouter.delete('/auth/colheitas/:colheitaId/imagens/:colheitaImagemId',            ...A, validateParams(colheitaImagemParams),                                          removeColheitaImagem);

// Comentários
taskRouter.get   ('/auth/colheitas/:colheitaId/comentarios',                              ...A, validateParams(colheitaIdParams),                                              listColheitaComentarios);
taskRouter.post  ('/auth/colheitas/:colheitaId/comentarios',                              ...A, validateParams(colheitaIdParams),     validateBody(addColheitaComentarioBody), addColheitaComentario);
taskRouter.delete('/auth/colheitas/:colheitaId/comentarios/:colheitaComentarioId',        ...A, validateParams(colheitaComentarioParams),                                      removeColheitaComentario);

// Plantio-scoped helpers
taskRouter.get   ('/auth/plantios/:plantioId/colheitas',                                  ...A, validateParams(plantioIdParams),                                              listColheitasByPlantio);
taskRouter.get   ('/auth/plantios/:plantioId/colheitas/deleted',                          ...A, validateParams(plantioIdParams),                                              listDeletedColheitasByPlantio);
// Planta-scoped helper (plant card view)
taskRouter.get   ('/auth/plantas/:plantaId/colheitas',                                    ...A, validateParams(plantaIdParams),                                               listColheitasByPlanta);
taskRouter.get   ('/auth/plantas/:plantaId/colheitas/deleted',                            ...A, validateParams(plantaIdParams),                                               listDeletedColheitasByPlanta);

// ── Processamentos (seed processing / beneficiamento) ──────────────────────
// Same LGPD private-by-default + 3-tier visibility + soft-delete pattern as colheitas.
taskRouter.post  ('/auth/processamentos',                            ...A, validateBody(createProcessamentoBody),                                  createProcessamento);
taskRouter.get   ('/auth/processamentos',                            ...A,                                                                       listMyProcessamentos);
taskRouter.get   ('/auth/processamentos/public',                     ...A,                                                                       listPublicProcessamentos);
taskRouter.get   ('/auth/processamentos/:processamentoId',           ...A, validateParams(processamentoIdParams),                                  getProcessamento);
taskRouter.put   ('/auth/processamentos/:processamentoId/public',    ...A, validateParams(processamentoIdParams), validateBody(setProcessamentoPublicBody),     setProcessamentoPublic);
taskRouter.put   ('/auth/processamentos/:processamentoId/visibility',...A, validateParams(processamentoIdParams), validateBody(setProcessamentoVisibilityBody), setProcessamentoVisibility);
taskRouter.put   ('/auth/processamentos/:processamentoId/germinacao',...A, validateParams(processamentoIdParams), validateBody(setProcessamentoTaxaBody),       setProcessamentoTaxa);
taskRouter.put   ('/auth/processamentos/:processamentoId/lote',      ...A, validateParams(processamentoIdParams), validateBody(setProcessamentoLoteBody),       setProcessamentoLote);
taskRouter.delete('/auth/processamentos/:processamentoId',           ...A, validateParams(processamentoIdParams),                                  removeProcessamento);
taskRouter.put   ('/auth/processamentos/:processamentoId/restore',   ...A, validateParams(processamentoIdParams),                                  restoreProcessamento);
taskRouter.put   ('/auth/processamentos/:processamentoId/colheita',  ...A, validateParams(processamentoIdParams), validateBody(linkProcessamentoColheitaBody),  linkProcessamentoColheita);
taskRouter.delete('/auth/processamentos/:processamentoId/colheita',  ...A, validateParams(processamentoIdParams),                                  unlinkProcessamentoColheita);
taskRouter.put   ('/auth/processamentos/:processamentoId/produto-artesanal',  ...A, validateParams(processamentoIdParams), validateBody(linkProcessamentoProdutoArtesanalBody), linkProcessamentoProdutoArtesanal);
taskRouter.delete('/auth/processamentos/:processamentoId/produto-artesanal',  ...A, validateParams(processamentoIdParams),                          unlinkProcessamentoProdutoArtesanal);

// Imagens
taskRouter.get   ('/auth/processamentos/:processamentoId/imagens',                                   ...A, validateParams(processamentoIdParams),                                       listProcessamentoImagens);
taskRouter.post  ('/auth/processamentos/:processamentoId/imagens',                                   ...A, validateParams(processamentoIdParams), validateBody(addProcessamentoImagemBody),    addProcessamentoImagem);
taskRouter.put   ('/auth/processamentos/:processamentoId/imagens/:processamentoImagemId/principal',  ...A, validateParams(processamentoImagemParams),                                   setProcessamentoImagemPrincipal);
taskRouter.delete('/auth/processamentos/:processamentoId/imagens/:processamentoImagemId',            ...A, validateParams(processamentoImagemParams),                                   removeProcessamentoImagem);

// Comentários
taskRouter.get   ('/auth/processamentos/:processamentoId/comentarios',                               ...A, validateParams(processamentoIdParams),                                       listProcessamentoComentarios);
taskRouter.post  ('/auth/processamentos/:processamentoId/comentarios',                               ...A, validateParams(processamentoIdParams), validateBody(addProcessamentoComentarioBody), addProcessamentoComentario);
taskRouter.delete('/auth/processamentos/:processamentoId/comentarios/:processamentoComentarioId',    ...A, validateParams(processamentoComentarioParams),                               removeProcessamentoComentario);

// Colheita-scoped helpers
taskRouter.get   ('/auth/colheitas/:colheitaId/processamentos',                                      ...A, validateParams(colheitaIdParams),                                            listProcessamentosByColheita);
taskRouter.get   ('/auth/colheitas/:colheitaId/processamentos/deleted',                              ...A, validateParams(colheitaIdParams),                                            listDeletedProcessamentosByColheita);
// Planta-scoped helpers (plant card view)
taskRouter.get   ('/auth/plantas/:plantaId/processamentos',                                          ...A, validateParams(plantaIdParams),                                              listProcessamentosByPlanta);
taskRouter.get   ('/auth/plantas/:plantaId/processamentos/deleted',                                  ...A, validateParams(plantaIdParams),                                              listDeletedProcessamentosByPlanta);

// ── Gastos (expenses) — owner-only, attached to a plantio/colheita/processamento/planta ──
taskRouter.get   ('/auth/gastos/resumo',                                                             ...A,                                                                              getGastosResumo);
// A parte do próprio membro na lente de grupo — autorização por associação
// (canView) no service; dados derivados só do token (dono-só por construção).
taskRouter.get   ('/auth/gastos/resumo-minha-parte',                                                 ...A,                                                                              getGastosResumoMinhaParte);
// Soft-deleted gastos + atividades (recovery modal) and restore by id.
taskRouter.get   ('/auth/gastos/excluidos',                                                          ...A,                                                                              listGastosExcluidos);
// Alvos a lançamento can attach to (plantios/colheitas/processamentos of a
// species or produto artesanal) + inline creation of a bare processamento.
taskRouter.get   ('/auth/gastos/alvos',                                                              ...A,                                                                              listGastoAlvos);
taskRouter.post  ('/auth/gastos/alvos/processamentos',                                               ...A,                                       validateBody(gastoAlvoProcessamentoBody), createGastoAlvoProcessamento);
taskRouter.post  ('/auth/gastos/:gastoId/restore',                                                   ...A, validateParams(gastoRestoreParams),                                          restoreGasto);

// Manual finance entries ("+ Atividade" on Minhas finanças): standalone gasto/ganho rows.
taskRouter.post  ('/auth/gastos/atividades',                                                         ...A,                                       validateBody(addAtividadeFinanceiraBody), addAtividadeFinanceira);
taskRouter.put   ('/auth/gastos/atividades/:atividadeId',                                            ...A, validateParams(atividadeFinanceiraParams), validateBody(updateAtividadeFinanceiraBody), updateAtividadeFinanceira);
// Photos on a lançamento — managed from the edit modal in Minhas Finanças.
taskRouter.post  ('/auth/gastos/atividades/:atividadeId/imagens',                                    ...A, validateParams(atividadeFinanceiraParams),                                    addImagemAtividadeFinanceira);
taskRouter.delete('/auth/gastos/atividades/:atividadeId/imagens/:imagemLinkId',                     ...A,                                                                             removeImagemAtividadeFinanceira);
taskRouter.post  ('/auth/gastos/atividades/:atividadeId/restore',                                    ...A, validateParams(atividadeFinanceiraParams),                                    restoreAtividadeFinanceira);
taskRouter.delete('/auth/gastos/atividades/:atividadeId',                                            ...A, validateParams(atividadeFinanceiraParams),                                    removeAtividadeFinanceira);

taskRouter.get   ('/auth/plantios/:plantioId/gastos',                                                ...A, validateParams(plantioIdParams),                                             listPlantioGastos);
taskRouter.post  ('/auth/plantios/:plantioId/gastos',                                                ...A, validateParams(plantioIdParams),     validateBody(addGastoBody),             addPlantioGasto);
taskRouter.put   ('/auth/plantios/:plantioId/gastos/:gastoId',                                       ...A, validateParams(plantioGastoParams),  validateBody(updateGastoBody),          updatePlantioGasto);
taskRouter.delete('/auth/plantios/:plantioId/gastos/:gastoId',                                       ...A, validateParams(plantioGastoParams),                                          removePlantioGasto);

taskRouter.get   ('/auth/colheitas/:colheitaId/gastos',                                              ...A, validateParams(colheitaIdParams),                                            listColheitaGastos);
taskRouter.post  ('/auth/colheitas/:colheitaId/gastos',                                              ...A, validateParams(colheitaIdParams),    validateBody(addGastoBody),             addColheitaGasto);
taskRouter.put   ('/auth/colheitas/:colheitaId/gastos/:gastoId',                                     ...A, validateParams(colheitaGastoParams), validateBody(updateGastoBody),          updateColheitaGasto);
taskRouter.delete('/auth/colheitas/:colheitaId/gastos/:gastoId',                                     ...A, validateParams(colheitaGastoParams),                                         removeColheitaGasto);

taskRouter.get   ('/auth/processamentos/:processamentoId/gastos',                                    ...A, validateParams(processamentoIdParams),                                       listProcessamentoGastos);
taskRouter.post  ('/auth/processamentos/:processamentoId/gastos',                                    ...A, validateParams(processamentoIdParams), validateBody(addGastoBody),           addProcessamentoGasto);
taskRouter.put   ('/auth/processamentos/:processamentoId/gastos/:gastoId',                           ...A, validateParams(processamentoGastoParams), validateBody(updateGastoBody),     updateProcessamentoGasto);
taskRouter.delete('/auth/processamentos/:processamentoId/gastos/:gastoId',                           ...A, validateParams(processamentoGastoParams),                                    removeProcessamentoGasto);

taskRouter.get   ('/auth/plantas/:plantaId/gastos',                                                  ...A, validateParams(plantaIdParams),                                              listPlantaGastos);
taskRouter.post  ('/auth/plantas/:plantaId/gastos',                                                  ...A, validateParams(plantaIdParams),      validateBody(addGastoBody),             addPlantaGasto);
taskRouter.put   ('/auth/plantas/:plantaId/gastos/:gastoId',                                         ...A, validateParams(plantaGastoParams),   validateBody(updateGastoBody),          updatePlantaGasto);
taskRouter.delete('/auth/plantas/:plantaId/gastos/:gastoId',                                         ...A, validateParams(plantaGastoParams),                                           removePlantaGasto);

taskRouter.put('/auth/change-password',
    authenticateSession,
    verifyDevice,
    detectThreats,
    passwordChangeLimiter,
    validateBody(changePasswordSchema),
    changePassword
);
taskRouter.post('/auth/force-change-password',
    authenticateSession,
    detectThreats,
    forceChangePassword
);
taskRouter.delete('/auth/me',
    authenticateSession,
    verifyDevice,
    detectThreats,
    deleteAccountLimiter,
    deleteMyAccount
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

// Request an email OTP code for 2FA (public — called during login flow)
taskRouter.post('/auth/2fa/request-email-otp',
    checkSecurityRestrictions,
    monitorThreats,
    loginLimiter,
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

// Disable email 2FA (requires authentication + password)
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

// Define routes for task operations using the taskRouter with validation
taskRouter.post('/usuarios', 
    monitorThreats,
    createUserLimiter,
    validateBody(usuarioSchema), 
    createUsuario
);
taskRouter.get('/usuarios', 
    monitorThreats,
    getUsuarios
);
// Public directory of opted-in public profiles (logged-out "Usuários" tab).
// Registered before /usuarios/:id so "publicos" isn't captured as an :id.
taskRouter.get('/usuarios/publicos',
    monitorThreats,
    getUsuariosPublicos
);
taskRouter.get('/usuarios/:id',
    validateParams(uuidSchema),
    monitorThreats,
    getUsuarioById
);
taskRouter.get('/usuarios/username/:username_slug',
    validateParams(usernameSlugSchema),
    monitorThreats,
    getUsuarioByUsernameSlug
);
// Public grupo profile — the counterpart of the route above. Unauthenticated on
// purpose: product cards credit the grupo that listed them, and those cards are
// visible to logged-out visitors on a seller's storefront. Serves only the
// public subset (see GrupoService.getPublicBySlug).
taskRouter.get('/grupos/username/:username_slug',
    validateParams(usernameSlugSchema),
    monitorThreats,
    getGrupoPublicoBySlug
);
// Owner-only: toggle whether your own profile/storefront is public.
taskRouter.patch('/usuarios/me/perfil-publico', ...A, setMeuPerfilPublico);

// ─── Security dashboard routes (admin only) ───────────────────────────────────
taskRouter.get('/admin/security/overview',            authenticateSession, requireSecurityRead, monitorThreats, getSystemOverview);
taskRouter.get('/admin/security/risk-users',          authenticateSession, requireSecurityRead, monitorThreats, getTopRiskUsers);
taskRouter.get('/admin/security/login-timeline',      authenticateSession, requireSecurityRead, monitorThreats, getLoginTimeline);
taskRouter.get('/admin/security/suspicious-timeline', authenticateSession, requireSecurityRead, monitorThreats, getSuspiciousTimeline);
taskRouter.get('/admin/security/revoked-sessions',    authenticateSession, requireSecurityRead, monitorThreats, getRecentlyRevokedSessions);
taskRouter.get('/admin/security/lockouts',            authenticateSession, requireSecurityRead, monitorThreats, getActiveLockouts);
taskRouter.get('/admin/security/reembolsos-contestados', authenticateSession, requireSecurityRead, monitorThreats, getReembolsosContestados);
taskRouter.get('/admin/security/comprovantes-recusados', authenticateSession, requireSecurityRead, monitorThreats, getComprovantesRecusados);
taskRouter.get('/admin/security/blacklisted-devices', authenticateSession, requireSecurityRead, monitorThreats, getActiveForbiddenDevices);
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
taskRouter.get('/admin/security/record/:tableName/:tableId', authenticateSession, requireSecurityRead, monitorThreats, getTableRecord);
taskRouter.get('/admin/security/users/:usuarioId',           authenticateSession, requireSecurityRead, monitorThreats, getUserSecurityProfile);

// ─── Security alerts routes (admin only) ──────────────────────────────────────
taskRouter.get('/admin/security/alerts',                    authenticateSession, requireSecurityRead, monitorThreats, getSecurityAlerts);
taskRouter.get('/admin/security/alerts/statistics',         authenticateSession, requireSecurityRead, monitorThreats, getAlertStatistics);
taskRouter.post('/admin/security/alerts/:activityId/review', authenticateSession, requireAdmin, detectThreats, markAsReviewed);
taskRouter.post('/admin/security/alerts/ip-blocks/:blockId/extend', authenticateSession, requireAdmin, detectThreats, extendIPBlockAlert);

// ─── Access grant routes (admin only) ─────────────────────────────────────────
taskRouter.get('/admin/access/funcionalidades',       authenticateSession, requireSecurityRead, monitorThreats, listFuncionalidades);
taskRouter.get('/admin/access/acessos',               authenticateSession, requireSecurityRead, monitorThreats, listAcessos);
taskRouter.get('/admin/access/usuarios',              authenticateSession, requireSecurityRead, monitorThreats, listUsuarios);
taskRouter.get('/admin/access/grants',                authenticateSession, requireSecurityRead, monitorThreats, getAllActiveGrants);
taskRouter.get('/admin/access/grants/:usuarioId',     authenticateSession, requireSecurityRead, monitorThreats, getUserGrants);
taskRouter.get('/admin/access/history/:usuarioId',    authenticateSession, requireSecurityRead, monitorThreats, getUserGrantHistory);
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

// Authenticated: sign documents
taskRouter.post('/terms/sign-termos',   authenticateSession, signTermos);
taskRouter.post('/terms/sign-politica', authenticateSession, signPolitica);

// Authenticated: revoke consent (logs user out)
taskRouter.post('/terms/revoke-termos',   authenticateSession, revokeTermos);
taskRouter.post('/terms/revoke-politica', authenticateSession, revokePolitica);

// Compliance: list publication history of both documents
taskRouter.get('/admin/terms/termos/history',   authenticateSession, requireGrant('compliance', 'gerenciar'), getTermosHistory);
taskRouter.get('/admin/terms/politica/history', authenticateSession, requireGrant('compliance', 'gerenciar'), getPoliticaHistory);

// Compliance: publish new document versions
taskRouter.post('/admin/terms/termos',   authenticateSession, requireGrant('compliance', 'gerenciar'), publishTermos);
taskRouter.post('/admin/terms/politica', authenticateSession, requireGrant('compliance', 'gerenciar'), publishPolitica);

// Debug routes (development only)
if (process.env.NODE_ENV === 'development') {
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
taskRouter.get('/imagens/user/:userId',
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

// Error handling middleware for multer
app.use((error: any, req: any, res: any, next: any) => {
    if (error instanceof multer.MulterError) {
        if (error.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({
                code: 400,
                message: 'Arquivo muito grande! Tamanho máximo permitido: 3MB',
                error: 'Arquivo muito grande! Tamanho máximo: 3MB'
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

taskRouter.get('/admin/security/ip-blocks/:ipAddress/history',
    authenticateSession,
    requireAdmin,
    monitorThreats,
    getIPBlockHistory
);

// Use the taskRouter for paths starting with '/api'
app.use(taskRouter);

const allowedOrigins = [
    // Production
    'https://feirinhadesementes.com',
    'https://www.feirinhadesementes.com',
    'https://feirinhadaesquina.com',
    'https://www.feirinhadaesquina.com',

    // Staging
    'https://staging.feirinhadesementes.com',
    'https://staging.feirinhadaesquina.com',
    
    // Development
    'http://localhost:5173',
    'http://localhost:3000'  // If your dev server runs on different port
];

app.options('*', (req, res) => {
    
    if (!req.headers.origin) {
        const origin = 'null origin'
    } else {
        const origin = req.headers.origin;
    }

    const isAllowed = allowedOrigins.includes(origin);
    
    if (!isAllowed) {
        console.warn(`CORS blocked request from origin: ${origin}`);
    }
    
    res.status(204)
        .set({
            'Access-Control-Allow-Origin': isAllowed ? origin : 'null',
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Methods': 'GET,POST,DELETE,PUT,OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Requested-With,Accept'
        })
        .end();
});

// Health & CORS debug endpoints
app.get('/health', (req, res) => {
    // BE-05: don't leak environment/CORS posture to unauthenticated callers in prod.
    const isProd = process.env.NODE_ENV === 'production' || process.env.NODE_ENV === 'staging';
    res.status(200).json({
        status: 'ok',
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
            'https://feirinhadesementes.com', 'https://www.feirinhadesementes.com',
            'https://staging.feirinhadesementes.com', 'https://feirinhadaesquina.com',
            'https://www.feirinhadaesquina.com', 'https://staging.feirinhadaesquina.com',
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

// Debug endpoints - ONLY available in development
if (process.env.NODE_ENV === 'development') {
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
    // Ensure CORS headers present on errors so browser doesn't treat as network failure
    const origin = req.headers.origin;
    if (origin && !res.get('Access-Control-Allow-Origin')) {
        res.set('Access-Control-Allow-Origin', origin);
        res.set('Vary', 'Origin');
    }
    if (!res.get('Access-Control-Allow-Credentials')) {
        res.set('Access-Control-Allow-Credentials', 'true');
    }
    if (!res.get('Access-Control-Allow-Headers')) {
        res.set('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-Requested-With,Accept');
    }
    if (!res.get('Access-Control-Allow-Methods')) {
        res.set('Access-Control-Allow-Methods', 'GET,POST,DELETE,PUT,OPTIONS');
    }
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

    // Lembrete matinal de baixas pendentes do Pix manual (08:00 Brasília).
    baixaLembreteService.start();

    // Lembrete semanal de repasses a fazer, para quem cuida do dinheiro do
    // grupo (sexta, 08:00 Brasília).
    repasseLembreteService.start();

    // Retention/pruning for security log tables (daily).
    securityLogCleanupService.start();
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
  baixaLembreteService.stop();
  repasseLembreteService.stop();
  securityLogCleanupService.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully...');
  sessionCleanupService.stopCleanup();
  passwordResetTokenCleanupService.stop();
  devolucaoAutoAceiteService.stop();
  reembolsoEncerramentoService.stop();
  comprovanteRecusadoService.stop();
  baixaLembreteService.stop();
  repasseLembreteService.stop();
  securityLogCleanupService.stop();
  process.exit(0);
});