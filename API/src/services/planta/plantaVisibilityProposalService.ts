import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { ResourceAuthService } from '../auth/resourceAuthService';
import { PlantaService } from './plantaService';
import { Visibility, isValidVisibility, normalizeVisibility } from '../social/socialGraphService';
import { userProfileSelect, toUserProfile } from '../user/userProfileSelect';

type Vote = 'yes' | 'no';
type ProposalStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'superseded';

/**
 * LGPD / Marco Civil voting flow for plants whose data was contributed by more
 * than one user. The owner proposes a non-private visibility level and every
 * contributor (including the owner) must vote. Unanimous `yes` flips
 * planta_ou_semente.visibility to the proposed level; a single `no` rejects
 * the proposal immediately. Only one pending proposal per plant.
 *
 * "Contributors" are users who own at least one row in planta_nome,
 * planta_descricao, or planta_imagem for this plant. The owner counts.
 */
export class PlantaVisibilityProposalService {
    /** Distinct user IDs who contributed any data to this plant (incl. owner). */
    static async listContributors(plantaId: string): Promise<string[]> {
        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { created_by: true },
        });
        if (!planta) throw new NotFoundError('Planta');

        const [nomes, descs, imgs] = await Promise.all([
            prisma.plantaNome.findMany({
                where: { planta_ou_semente_id: plantaId },
                distinct: ['created_by'],
                select: { created_by: true },
            }),
            prisma.plantaDescricao.findMany({
                where: { planta_ou_semente_id: plantaId },
                distinct: ['created_by'],
                select: { created_by: true },
            }),
            prisma.plantaImagem.findMany({
                where: { planta_ou_semente_id: plantaId },
                distinct: ['created_by'],
                select: { created_by: true },
            }),
        ]);

        const ids = new Set<string>([planta.created_by]);
        for (const r of nomes) ids.add(r.created_by);
        for (const r of descs) ids.add(r.created_by);
        for (const r of imgs)  ids.add(r.created_by);
        return Array.from(ids);
    }

    /** Open proposal (pending) with votes enriched by user profile. Null when none. */
    static async getOpenProposal(viewerId: string, plantaId: string) {
        await ResourceAuthService.assertCanView(viewerId, 'planta', plantaId);

        const proposal = await prisma.plantaVisibilityProposal.findFirst({
            where: { planta_ou_semente_id: plantaId, status: 'pending' },
            orderBy: { proposed_at: 'desc' },
            select: {
                id: true,
                planta_ou_semente_id: true,
                proposed_visibility: true,
                proposed_by: true,
                proposed_at: true,
                status: true,
                proposer: { select: userProfileSelect },
                votes: {
                    select: {
                        voter_id: true,
                        vote: true,
                        voted_at: true,
                        voter: { select: userProfileSelect },
                    },
                },
            },
        });
        if (!proposal) return null;

        const contributors = await this.listContributors(plantaId);
        const votesByVoter = new Map(proposal.votes.map((v) => [v.voter_id, v]));
        const yesVotes = proposal.votes.filter((v) => v.vote === 'yes').length;
        const noVotes  = proposal.votes.filter((v) => v.vote === 'no').length;
        const myVote = votesByVoter.get(viewerId)?.vote ?? null;
        const isContributor = contributors.includes(viewerId);

        return {
            id:                  proposal.id,
            planta_ou_semente_id: proposal.planta_ou_semente_id,
            proposed_visibility:  proposal.proposed_visibility as Visibility,
            proposed_by:         proposal.proposed_by,
            proposed_at:         proposal.proposed_at,
            status:              proposal.status as ProposalStatus,
            proposer:            toUserProfile(proposal.proposer),
            contributors_count:  contributors.length,
            yes_votes:           yesVotes,
            no_votes:            noVotes,
            pending_count:       contributors.length - (yesVotes + noVotes),
            my_vote:             myVote,
            i_am_contributor:    isContributor,
            i_am_proposer:       proposal.proposed_by === viewerId,
            voters: proposal.votes.map((v) => ({
                voter:   toUserProfile(v.voter),
                vote:    v.vote as Vote,
                voted_at: v.voted_at,
            })),
        };
    }

    /**
     * Open a new proposal. Only the plant owner may propose.
     * Any pre-existing pending proposal is superseded.
     * The proposer's `yes` vote is recorded automatically.
     */
    static async propose(userId: string, plantaId: string, visibilityInput: unknown) {
        const visibility = normalizeVisibility(visibilityInput);
        if (!isValidVisibility(visibility)) {
            throw new ValidationError('Visibilidade inválida (private | public)');
        }
        if (visibility === 'private') {
            throw new ValidationError('Use a alteração direta de visibilidade para tornar a planta privada (não há nada a votar).');
        }
        await ResourceAuthService.assertCanManage(userId, 'planta', plantaId);

        const planta = await prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { id: true, created_by: true, visibility: true },
        });
        if (!planta) throw new NotFoundError('Planta');
        if (planta.created_by !== userId) {
            throw new ForbiddenError('Apenas a pessoa que criou a planta pode abrir uma proposta de visibilidade.');
        }
        if (planta.visibility === visibility) {
            throw new ValidationError(`A planta já está com visibilidade "${visibility}".`);
        }

        // Plants with no other contributors don't need this flow — direct setVisibility works.
        const hasOthers = await PlantaService.hasExternalContributions(plantaId, planta.created_by);
        if (!hasOthers) {
            throw new ValidationError('Esta planta tem apenas suas contribuições — use a alteração direta de visibilidade (sem votação).');
        }

        const proposal = await prisma.$transaction(async (tx) => {
            // Supersede any open proposal.
            await tx.plantaVisibilityProposal.updateMany({
                where: { planta_ou_semente_id: plantaId, status: 'pending' },
                data: { status: 'superseded', resolved_at: new Date(), resolved_by: userId },
            });
            const created = await tx.plantaVisibilityProposal.create({
                data: {
                    planta_ou_semente_id: plantaId,
                    proposed_visibility: visibility,
                    proposed_by: userId,
                    status: 'pending',
                },
                select: { id: true },
            });
            await tx.plantaVisibilityVote.create({
                data: { proposal_id: created.id, voter_id: userId, vote: 'yes' },
            });
            return created;
        });

        // Edge case: if the proposer is the only contributor (shouldn't happen
        // because we just guarded with hasExternalContributions, but be safe),
        // auto-resolve.
        await this.tryResolve(proposal.id, userId);

        return this.getOpenProposal(userId, plantaId);
    }

    /** Cast (or update) a vote. Only contributors can vote. Auto-resolves when complete. */
    static async vote(userId: string, proposalId: string, vote: Vote) {
        if (vote !== 'yes' && vote !== 'no') {
            throw new ValidationError('Voto inválido (yes | no)');
        }

        const proposal = await prisma.plantaVisibilityProposal.findUnique({
            where: { id: proposalId },
            select: { id: true, planta_ou_semente_id: true, status: true },
        });
        if (!proposal) throw new NotFoundError('Proposta');
        if (proposal.status !== 'pending') {
            throw new ValidationError('Esta proposta já foi resolvida.');
        }

        await ResourceAuthService.assertCanView(userId, 'planta', proposal.planta_ou_semente_id);

        const contributors = await this.listContributors(proposal.planta_ou_semente_id);
        if (!contributors.includes(userId)) {
            throw new ForbiddenError('Você não contribuiu com dados desta planta — apenas contribuintes podem votar.');
        }

        await prisma.plantaVisibilityVote.upsert({
            where: { proposal_id_voter_id: { proposal_id: proposalId, voter_id: userId } },
            update: { vote, voted_at: new Date() },
            create: { proposal_id: proposalId, voter_id: userId, vote },
        });

        await this.tryResolve(proposalId, userId);
        return this.getOpenProposal(userId, proposal.planta_ou_semente_id);
    }

    /** Cancel the open proposal. Only the proposer can cancel. */
    static async cancel(userId: string, proposalId: string) {
        const proposal = await prisma.plantaVisibilityProposal.findUnique({
            where: { id: proposalId },
            select: { id: true, planta_ou_semente_id: true, status: true, proposed_by: true },
        });
        if (!proposal) throw new NotFoundError('Proposta');
        if (proposal.status !== 'pending') {
            throw new ValidationError('Esta proposta já foi resolvida.');
        }
        if (proposal.proposed_by !== userId) {
            throw new ForbiddenError('Apenas quem abriu a proposta pode cancelá-la.');
        }

        await prisma.plantaVisibilityProposal.update({
            where: { id: proposalId },
            data: { status: 'cancelled', resolved_at: new Date(), resolved_by: userId },
        });
    }

    /**
     * Check whether the proposal has reached a terminal state and apply it.
     * - Any 'no' vote → rejected.
     * - Every contributor voted 'yes' → approved (visibility flips, an audit row is added).
     * Otherwise the proposal stays pending.
     */
    private static async tryResolve(proposalId: string, actorId: string) {
        const proposal = await prisma.plantaVisibilityProposal.findUnique({
            where: { id: proposalId },
            select: {
                id: true,
                planta_ou_semente_id: true,
                proposed_visibility: true,
                status: true,
                votes: { select: { voter_id: true, vote: true } },
            },
        });
        if (!proposal || proposal.status !== 'pending') return;

        const contributors = await this.listContributors(proposal.planta_ou_semente_id);
        const yesIds = new Set(proposal.votes.filter((v) => v.vote === 'yes').map((v) => v.voter_id));
        const hasNo  = proposal.votes.some((v) => v.vote === 'no');

        if (hasNo) {
            await prisma.plantaVisibilityProposal.update({
                where: { id: proposalId },
                data: { status: 'rejected', resolved_at: new Date(), resolved_by: actorId },
            });
            return;
        }

        const everyoneApproved = contributors.every((id) => yesIds.has(id));
        if (everyoneApproved) {
            await prisma.$transaction([
                prisma.plantaOuSemente.update({
                    where: { id: proposal.planta_ou_semente_id },
                    data: { visibility: proposal.proposed_visibility },
                }),
                prisma.plantaOuSementePublic.create({
                    data: {
                        planta_ou_semente_id: proposal.planta_ou_semente_id,
                        visibility: proposal.proposed_visibility,
                        public_by: actorId,
                    },
                }),
                prisma.plantaVisibilityProposal.update({
                    where: { id: proposalId },
                    data: { status: 'approved', resolved_at: new Date(), resolved_by: actorId },
                }),
            ]);
        }
    }
}
