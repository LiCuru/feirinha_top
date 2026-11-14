import QRCode from 'qrcode';
import { Prisma } from '@prisma/client';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError, ConflictError } from '../../middleware/errorHandler';
import { randomUUID } from 'crypto';
import { fetchUserProfiles, fetchGrupoRefs, decToNum } from './marketplaceUtils';
import { FiscalService, MotivoNota } from '../fiscal/fiscalService';
import { parseChaveNFe, somenteDigitos, formatarCnpj, documentoExibicao } from '../fiscal/documentos';
import { AccessGrantService } from '../security/accessGrantService';
import { PixManualService } from './pixManualService';
import { PixQrArquivoService } from './pixQrArquivoService';
import { NotificacaoService } from './notificacaoService';
import { FreteService, FreteEscolha, FreteMetodo } from './freteService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { GrupoRepasseService } from './grupoRepasseService';
import { SpacesService } from '../infra/spacesService';
import { ImageService } from '../content/imageService';
import { CompraBloqueioService, LadoVendedor } from './compraBloqueioService';
import { CompraQuarentenaService } from './compraQuarentenaService';
import { DenunciaService } from '../social/denunciaService';
import { AdminActionLogService } from '../security/adminActionLogService';

// ── Estoque do pedido: reserva e troca de estado das unidades ───────────────
// Saiu de compraService.ts em 2026-11-13, sem mudar comportamento. A reserva
// usa SELECT … FOR UPDATE SKIP LOCKED, que é o que impede dois compradores de
// levarem a mesma unidade. Também ficam aqui as duas garantias do checkout
// que não dependem do pedido (WhatsApp cadastrado, endereço próprio).

/** WhatsApp obrigatório para comprar (2026-10-11): sem chat interno, é por
 *  ele que o vendedor combina a entrega. O front pede o número junto do
 *  endereço na porta do carrinho; aqui é a garantia. */
export async function assertCompradorTemWhatsapp(userId: string): Promise<void> {
    const w = await prisma.usuarioWhatsapp.findFirst({
        where: { usuario_id: userId, deleted_at: null },
        select: { id: true },
    });
    if (!w) throw new ValidationError('Cadastre um WhatsApp para comprar — é por ele que o vendedor combina a entrega com você');
}

export async function assertEnderecoOwned(userId: string, enderecoId: string): Promise<void> {
    const link = await prisma.usuarioEndereco.findFirst({
        where: { usuario_id: userId, endereco_id: enderecoId },
        select: { id: true },
    });
    if (!link) throw new ValidationError('Endereço de entrega inválido');
}

/**
 * Atomically claim `n` available units of a variant via SKIP LOCKED. The CTE
 * picks the first N free rows (skipping any other transaction's locks), and
 * the UPDATE flips them to 'reservado' with reservado_por + reservado_em set.
 * Returns the IDs of the units claimed. If fewer than `n` rows came back,
 * the caller must throw → the transaction rolls back and the partial claim
 * disappears.
 */
export async function claimUnits(
    tx: Prisma.TransactionClient,
    tipoId: string,
    n: number,
    reservadoPor: string,
): Promise<string[]> {
    // Kept as raw SQL on purpose: `FOR UPDATE SKIP LOCKED` is the concurrency
    // guard that lets parallel buyers claim distinct units without blocking or
    // double-selling. Prisma's query builder has no equivalent, so converting
    // this would reintroduce the race it exists to prevent.
    const picked = await tx.$queryRawUnsafe<{ id: string }[]>(
        `WITH picked AS (
             SELECT id FROM produto_unidade
              WHERE produto_unidade_tipo_id = $1::uuid
                AND status = 'disponivel'
              LIMIT $2::int
              FOR UPDATE SKIP LOCKED
         )
         UPDATE produto_unidade pu
            SET status = 'reservado', reservado_por = $3::uuid, reservado_em = NOW()
           FROM picked p
          WHERE pu.id = p.id
         RETURNING pu.id`,
        tipoId, n, reservadoPor,
    );
    return picked.map((r) => r.id);
}

/**
 * Link a set of reserved units to a compra_produto line (so the order
 * detail can later say "these are the specific packs you bought").
 */
export async function linkUnitsToCompraProduto(
    tx: Prisma.TransactionClient,
    unitIds: string[],
    compraProdutoId: string,
): Promise<void> {
    if (unitIds.length === 0) return;
    await tx.produtoUnidade.updateMany({
        where: { id: { in: unitIds } },
        data:  { compra_produto_id: compraProdutoId },
    });
}

/**
 * Flip the units owned by a compra_produto line to a new status. Used on PIX
 * confirmation (reservado → vendido), refund (vendido → devolvido) and
 * cancellation (reservado → disponivel).
 */
export async function transitionCompraProdutoUnits(
    tx: Prisma.TransactionClient,
    compraProdutoId: string,
    from: string[],
    to: string,
): Promise<number> {
    const data: Prisma.ProdutoUnidadeUncheckedUpdateManyInput =
        to === 'devolvido'
            ? { status: to, devolvido_em: new Date() }
            : to === 'disponivel'
            ? { status: to, reservado_por: null, reservado_em: null, compra_produto_id: null }
            : { status: to };
    const { count } = await tx.produtoUnidade.updateMany({
        where: { compra_produto_id: compraProdutoId, status: { in: from } },
        data,
    });
    return count;
}
