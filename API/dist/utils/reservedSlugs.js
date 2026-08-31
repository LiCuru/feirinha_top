"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.RESERVED_SLUGS = void 0;
exports.isReservedSlug = isReservedSlug;
// Slugs that collide with a frontend route, a backend route segment, or a
// common infrastructure path. A user slug matching one of these would shadow
// (or be shadowed by) an application route, so they are rejected at write time.
exports.RESERVED_SLUGS = new Set([
    // Frontend routes — frontend/src/router.ts
    'login', 'perfil', 'grupos', 'plantas', 'plantios', 'colheitas', 'atividades',
    'u', 'seguranca', 'reset-password', '2fa-recovery', 'verify-email',
    'termos', 'admin',
    // Backend route segments — API/src/index.ts
    'auth', 'access', '2fa', 'block', 'cep', 'change-password',
    'especies', 'variedades', 'imagens', 'terms', 'health', 'ping',
    'profile', 'social', 'follow', 'proxy-debug',
    // Common infrastructure / reserved words
    'api', 'www', 'app', 'static', 'assets', 'public', 'root',
    'support', 'help', 'about', 'contact', 'settings', 'signup',
    'signin', 'signout', 'logout', 'register', 'oauth', 'me',
    'user', 'users', 'null', 'undefined',
]);
function isReservedSlug(slug) {
    return exports.RESERVED_SLUGS.has(slug.trim().toLowerCase());
}
//# sourceMappingURL=reservedSlugs.js.map