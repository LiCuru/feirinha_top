"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.responsavelEmbedSelect = void 0;
exports.toResponsavelEmbed = toResponsavelEmbed;
const userProfileSelect_1 = require("../user/userProfileSelect");
/**
 * Embed de "responsável" (D42): a pessoa do grupo de quem é a planta, o
 * produto, o anúncio ou o lançamento. Módulo sem dependência de serviço para
 * poder entrar em selects avaliados na carga do módulo (ex.: listingSelect).
 */
exports.responsavelEmbedSelect = {
    id: true, nome: true, usuario_id: true, deleted_at: true,
    usuario: { select: userProfileSelect_1.userProfileSelect },
};
function toResponsavelEmbed(row) {
    if (!row)
        return null;
    const usuario = (0, userProfileSelect_1.toUserProfile)(row.usuario);
    return {
        id: row.id,
        nome: usuario?.nome ?? row.nome,
        sem_conta: row.usuario_id === null,
        usuario,
        removida: row.deleted_at !== null,
    };
}
//# sourceMappingURL=responsavelEmbed.js.map