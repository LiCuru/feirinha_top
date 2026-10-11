"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rotuloAtividade = exports.isAtividadeTipo = exports.ATIVIDADE_TIPOS = void 0;
exports.ATIVIDADE_TIPOS = ['producao'];
const isAtividadeTipo = (t) => typeof t === 'string' && exports.ATIVIDADE_TIPOS.includes(t);
exports.isAtividadeTipo = isAtividadeTipo;
const TIPO_ROTULO = { producao: 'Produção' };
/** "Produção" | "Produção (secagem)". */
const rotuloAtividade = (tipo, subtipo) => {
    const base = TIPO_ROTULO[(tipo ?? '')] ?? 'Produção';
    return subtipo ? `${base} (${subtipo})` : base;
};
exports.rotuloAtividade = rotuloAtividade;
//# sourceMappingURL=atividadeRotulo.js.map