import { userProfileSelect, toUserProfile, type PublicUserProfile } from '../user/userProfileSelect';

/**
 * Embed de "responsável" (D42): a pessoa do grupo de quem é a planta, o
 * produto, o anúncio ou o lançamento. Módulo sem dependência de serviço para
 * poder entrar em selects avaliados na carga do módulo (ex.: listingSelect).
 */
export const responsavelEmbedSelect = {
    id: true, nome: true, usuario_id: true, deleted_at: true,
    usuario: { select: userProfileSelect },
} as const;

export interface ResponsavelEmbed {
    id: string;
    nome: string;
    sem_conta: boolean;
    usuario: PublicUserProfile | null;
    removida: boolean;
}

export function toResponsavelEmbed(row: { id: string; nome: string; usuario_id: string | null; deleted_at: Date | null; usuario: any } | null | undefined): ResponsavelEmbed | null {
    if (!row) return null;
    const usuario = toUserProfile(row.usuario);
    return {
        id: row.id,
        nome: usuario?.nome ?? row.nome,
        sem_conta: row.usuario_id === null,
        usuario,
        removida: row.deleted_at !== null,
    };
}
