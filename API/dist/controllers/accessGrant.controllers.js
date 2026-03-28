"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.getAllActiveGrants = exports.setOneTimePassword = exports.getUserGrantHistory = exports.getUserGrants = exports.revokeUserAccess = exports.grantUserAccess = exports.listUsuarios = exports.listAcessos = exports.listFuncionalidades = void 0;
const prismaClient_1 = require("../prismaClient");
const accessGrantService_1 = __importStar(require("../services/accessGrantService"));
const passwordService_1 = require("../services/passwordService");
// ─── Lookup helpers ───────────────────────────────────────────────────────────
/** List all funcionalidades */
const listFuncionalidades = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.funcionalidade.findMany({ orderBy: { funcionalidade: 'asc' } });
        res.json(rows);
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listFuncionalidades = listFuncionalidades;
/** List all acessos */
const listAcessos = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.acesso.findMany({ orderBy: { acesso: 'asc' } });
        res.json(rows);
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listAcessos = listAcessos;
/** List all users (id + email + latest name) for the grant picker */
const listUsuarios = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.usuario.findMany({
            where: { banned: false, deleted_at: null },
            select: {
                id: true,
                email: true,
                usuario_nomes: {
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                    select: { nome: true },
                },
            },
            orderBy: { email: 'asc' },
        });
        res.json(rows.map(u => ({
            id: u.id,
            email: u.email,
            nome: u.usuario_nomes[0]?.nome ?? null,
        })));
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.listUsuarios = listUsuarios;
// ─── Grant / revoke user-level access ────────────────────────────────────────
const grantUserAccess = async (req, res) => {
    try {
        const { targetUserId, funcionalidadeId, acessoId } = req.body;
        if (!targetUserId || !funcionalidadeId || !acessoId) {
            res.status(400).json({ error: 'targetUserId, funcionalidadeId e acessoId são obrigatórios' });
            return;
        }
        const grant = await accessGrantService_1.default.grantUserAccess({
            granterId: req.user.id,
            targetUserId,
            funcionalidadeId,
            acessoId,
        });
        res.status(201).json(grant);
    }
    catch (e) {
        if (e instanceof accessGrantService_1.ProtectedPermissionError) {
            res.status(403).json({ error: e.message });
            return;
        }
        if (e instanceof accessGrantService_1.AccessDeniedError) {
            res.status(403).json({ error: e.message });
            return;
        }
        if (e instanceof accessGrantService_1.AlreadyGrantedError) {
            res.status(409).json({ error: e.message });
            return;
        }
        console.error('[accessGrant] grantUserAccess:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.grantUserAccess = grantUserAccess;
const revokeUserAccess = async (req, res) => {
    try {
        const { targetUserId, funcionalidadeId, acessoId } = req.body;
        if (!targetUserId || !funcionalidadeId || !acessoId) {
            res.status(400).json({ error: 'targetUserId, funcionalidadeId e acessoId são obrigatórios' });
            return;
        }
        const revoked = await accessGrantService_1.default.revokeUserAccess({
            revokerId: req.user.id,
            targetUserId,
            funcionalidadeId,
            acessoId,
        });
        if (!revoked) {
            res.status(404).json({ error: 'Permissão ativa não encontrada' });
            return;
        }
        res.json({ message: 'Permissão revogada com sucesso' });
    }
    catch (e) {
        if (e instanceof accessGrantService_1.ProtectedPermissionError) {
            res.status(403).json({ error: e.message });
            return;
        }
        if (e instanceof accessGrantService_1.AccessDeniedError) {
            res.status(403).json({ error: e.message });
            return;
        }
        console.error('[accessGrant] revokeUserAccess:', e);
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.revokeUserAccess = revokeUserAccess;
const getUserGrants = async (req, res) => {
    try {
        const { usuarioId } = req.params;
        const grants = await accessGrantService_1.default.getUserGrants(usuarioId);
        res.json(grants);
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getUserGrants = getUserGrants;
const getUserGrantHistory = async (req, res) => {
    try {
        const { usuarioId } = req.params;
        const history = await accessGrantService_1.default.getUserGrantHistory(usuarioId);
        res.json(history);
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getUserGrantHistory = getUserGrantHistory;
/** Set a one-time (temporary) password for a user */
const setOneTimePassword = async (req, res) => {
    try {
        const { targetUserId } = req.body;
        if (!targetUserId) {
            res.status(400).json({ error: 'targetUserId é obrigatório' });
            return;
        }
        const adminId = req.user.id;
        const result = await passwordService_1.PasswordService.setOneTimePassword(targetUserId, adminId);
        res.status(200).json({ temporaryPassword: result.temporaryPassword });
    }
    catch (e) {
        if (e?.name === 'NotFoundError' || e?.message?.includes('não encontrado')) {
            res.status(404).json({ error: e.message });
            return;
        }
        console.error('[accessGrant] setOneTimePassword:', e);
        res.status(500).json({ error: 'Erro ao gerar senha temporária', details: e?.message });
    }
};
exports.setOneTimePassword = setOneTimePassword;
/** All active grants for every user — for the management overview table */
const getAllActiveGrants = async (_req, res) => {
    try {
        const rows = await prismaClient_1.prisma.usuarioFuncionalidadeAcesso.findMany({
            where: { deleted_at: null },
            include: {
                usuario: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
                funcionalidade: true,
                acesso: true,
                granter: { select: { id: true, email: true, usuario_nomes: { orderBy: { timestamp: 'desc' }, take: 1, select: { nome: true } } } },
            },
            orderBy: { granted_at: 'desc' },
        });
        res.json(rows);
    }
    catch (e) {
        res.status(500).json({ error: 'Erro interno do servidor' });
    }
};
exports.getAllActiveGrants = getAllActiveGrants;
//# sourceMappingURL=accessGrant.controllers.js.map