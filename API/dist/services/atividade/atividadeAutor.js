"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.mascaraDeAutor = mascaraDeAutor;
const prismaClient_1 = require("../../prismaClient");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const userProfileSelect_1 = require("../user/userProfileSelect");
/**
 * Quem aparece como autor de cada foto/anotação/mudança de uma produção,
 * conforme quem está olhando (2026-10-31).
 *
 * - De dentro (dona, raiz, membro com `producao / visualizar`): a pessoa,
 *   com `@` e link para o perfil — reconhecimento e responsabilidade dentro
 *   do grupo.
 * - De fora (visitante deslogado, outra conta numa produção pública): o
 *   GRUPO, com nome e logo. O `@` de um membro não sai pela produção do
 *   grupo — a pessoa pode ter o perfil privado ou ter escolhido não mostrar
 *   o vínculo (perfil_mostra_grupos), e o card não pode desfazer isso pelo
 *   outro lado.
 * - Produção pessoal (sem grupo): a autora é a dona, que já assina o anúncio
 *   de onde o visitante veio; nada muda.
 *
 * Devolve `deDentro` e a função que o serviço aplica a cada `creator` já
 * serializado. Quem é de fora também não recebe o `created_by` cru das
 * linhas (há rota pública por id de usuário): os serviços o anulam com
 * `deDentro`.
 */
async function mascaraDeAutor(viewerId, atividadeId) {
    const a = await prismaClient_1.prisma.atividade.findUnique({
        where: { id: atividadeId },
        select: { grupo_id: true, grupo: { select: userProfileSelect_1.grupoChipSelect } },
    });
    if (!a?.grupo_id)
        return { deDentro: true, autor: (p) => p };
    if (await resourceAuthService_1.ResourceAuthService.isInsider(viewerId, 'atividade', atividadeId))
        return { deDentro: true, autor: (p) => p };
    const chip = (0, userProfileSelect_1.toGrupoChip)(a.grupo);
    return { deDentro: false, autor: (p) => (p ? chip : null) };
}
//# sourceMappingURL=atividadeAutor.js.map