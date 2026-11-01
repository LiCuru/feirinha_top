"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.grupoPlataformaId = grupoPlataformaId;
exports.ehGrupoPlataforma = ehGrupoPlataforma;
/**
 * O grupo da PLATAFORMA (2026-11-01): o grupo da própria Feirinha dentro do
 * app, apontado pela env `GRUPO_PLATAFORMA_ID`. Até 2026-10-31 o conceito
 * morava em `AfiliacaoService` (a venda da assinatura pelo link de quem fazia
 * parte dele). Com o fim da cobrança (D78) o grupo da plataforma passou a
 * servir a outra coisa: a prestação de contas. Qualquer pessoa logada consulta
 * as finanças dele pela lente (D79, `GrupoAuthService.podeConsultarFinancas`).
 */
function grupoPlataformaId() {
    const v = process.env.GRUPO_PLATAFORMA_ID?.trim();
    return v || null;
}
function ehGrupoPlataforma(grupoId) {
    const p = grupoPlataformaId();
    return !!p && !!grupoId && p === grupoId;
}
//# sourceMappingURL=plataforma.js.map