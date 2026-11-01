import { prisma } from '../../prismaClient';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { grupoChipSelect, toGrupoChip, type GrupoChip, type PublicUserProfile } from '../user/userProfileSelect';

export type AutorChip = PublicUserProfile | GrupoChip;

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
export async function mascaraDeAutor(viewerId: string | null, atividadeId: string): Promise<{
    deDentro: boolean;
    autor: (pessoa: PublicUserProfile | null) => AutorChip | null;
}> {
    const a = await prisma.atividade.findUnique({
        where: { id: atividadeId },
        select: { grupo_id: true, grupo: { select: grupoChipSelect } },
    });
    if (!a?.grupo_id) return { deDentro: true, autor: (p) => p };
    if (await ResourceAuthService.isInsider(viewerId, 'atividade', atividadeId)) return { deDentro: true, autor: (p) => p };
    const chip = toGrupoChip(a.grupo);
    return { deDentro: false, autor: (p) => (p ? chip : null) };
}
