"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.rotuloAtividade = exports.isAtividadeTipo = exports.ATIVIDADE_TIPOS = void 0;
exports.ATIVIDADE_TIPOS = ['plantio', 'colheita', 'fabricacao'];
const isAtividadeTipo = (t) => typeof t === 'string' && exports.ATIVIDADE_TIPOS.includes(t);
exports.isAtividadeTipo = isAtividadeTipo;
const TIPO_ROTULO = { plantio: 'Plantio', colheita: 'Colheita', fabricacao: 'Fabricação' };
/** "Plantio" | "Colheita" | "Fabricação" | "Fabricação (secagem)". */
const rotuloAtividade = (tipo, subtipo) => {
    const base = TIPO_ROTULO[(tipo ?? '')] ?? 'Atividade';
    return subtipo ? `${base} (${subtipo})` : base;
};
exports.rotuloAtividade = rotuloAtividade;
//# sourceMappingURL=atividadeRotulo.js.map