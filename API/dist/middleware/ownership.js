"use strict";
// OWNERSHIP MIDDLEWARE DISABLED - Product functionality moved to posts
// This middleware is disabled because products no longer exist in the schema
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireSameUserParam = exports.requireProductOwnershipFromBody = exports.listMyProdutosHandler = exports.requireProductOwnership = void 0;
// Placeholder functions for backward compatibility
const requireProductOwnership = (req, res, next) => {
    res.status(501).json({ error: 'Product functionality has been moved to posts' });
};
exports.requireProductOwnership = requireProductOwnership;
const listMyProdutosHandler = (req, res) => {
    res.status(501).json({ error: 'Product functionality has been moved to posts' });
};
exports.listMyProdutosHandler = listMyProdutosHandler;
const requireProductOwnershipFromBody = (req, res, next) => {
    res.status(501).json({ error: 'Product functionality has been moved to posts' });
};
exports.requireProductOwnershipFromBody = requireProductOwnershipFromBody;
const requireSameUserParam = (req, res, next) => {
    // This function is still valid - ensures user can only access their own data
    if (!req.user) {
        res.status(401).json({ error: 'Não autenticado' });
        return;
    }
    const paramUserId = req.params.userId || req.params.id;
    if (!paramUserId || parseInt(paramUserId, 10) !== req.user.id) {
        res.status(403).json({ error: 'Acesso negado' });
        return;
    }
    next();
};
exports.requireSameUserParam = requireSameUserParam;
//# sourceMappingURL=ownership.js.map