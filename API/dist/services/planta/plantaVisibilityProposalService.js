"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.PlantaVisibilityProposalService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const resourceAuthService_1 = require("../auth/resourceAuthService");
const plantaService_1 = require("./plantaService");
const socialGraphService_1 = require("../social/socialGraphService");
const userProfileSelect_1 = require("../user/userProfileSelect");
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
class PlantaVisibilityProposalService {
    /** Distinct user IDs who contributed any data to this plant (incl. owner). */
    static async listContributors(plantaId) {
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { created_by: true },
        });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        const [nomes, descs, imgs] = await Promise.all([
            prismaClient_1.prisma.plantaNome.findMany({
                where: { planta_ou_semente_id: plantaId },
                distinct: ['created_by'],
                select: { created_by: true },
            }),
            prismaClient_1.prisma.plantaDescricao.findMany({
                where: { planta_ou_semente_id: plantaId },
                distinct: ['created_by'],
                select: { created_by: true },
            }),
            prismaClient_1.prisma.plantaImagem.findMany({
                where: { planta_ou_semente_id: plantaId },
                distinct: ['created_by'],
                select: { created_by: true },
            }),
        ]);
        const ids = new Set([planta.created_by]);
        for (const r of nomes)
            ids.add(r.created_by);
        for (const r of descs)
            ids.add(r.created_by);
        for (const r of imgs)
            ids.add(r.created_by);
        return Array.from(ids);
    }
    /** Open proposal (pending) with votes enriched by user profile. Null when none. */
    static async getOpenProposal(viewerId, plantaId) {
        await resourceAuthService_1.ResourceAuthService.assertCanView(viewerId, 'planta', plantaId);
        const proposal = await prismaClient_1.prisma.plantaVisibilityProposal.findFirst({
            where: { planta_ou_semente_id: plantaId, status: 'pending' },
            orderBy: { proposed_at: 'desc' },
            select: {
                id: true,
                planta_ou_semente_id: true,
                proposed_visibility: true,
                proposed_by: true,
                proposed_at: true,
                status: true,
                proposer: { select: userProfileSelect_1.userProfileSelect },
                votes: {
                    select: {
                        voter_id: true,
                        vote: true,
                        voted_at: true,
                        voter: { select: userProfileSelect_1.userProfileSelect },
                    },
                },
            },
        });
        if (!proposal)
            return null;
        const contributors = await this.listContributors(plantaId);
        const votesByVoter = new Map(proposal.votes.map((v) => [v.voter_id, v]));
        const yesVotes = proposal.votes.filter((v) => v.vote === 'yes').length;
        const noVotes = proposal.votes.filter((v) => v.vote === 'no').length;
        const myVote = votesByVoter.get(viewerId)?.vote ?? null;
        const isContributor = contributors.includes(viewerId);
        return {
            id: proposal.id,
            planta_ou_semente_id: proposal.planta_ou_semente_id,
            proposed_visibility: proposal.proposed_visibility,
            proposed_by: proposal.proposed_by,
            proposed_at: proposal.proposed_at,
            status: proposal.status,
            proposer: (0, userProfileSelect_1.toUserProfile)(proposal.proposer),
            contributors_count: contributors.length,
            yes_votes: yesVotes,
            no_votes: noVotes,
            pending_count: contributors.length - (yesVotes + noVotes),
            my_vote: myVote,
            i_am_contributor: isContributor,
            i_am_proposer: proposal.proposed_by === viewerId,
            voters: proposal.votes.map((v) => ({
                voter: (0, userProfileSelect_1.toUserProfile)(v.voter),
                vote: v.vote,
                voted_at: v.voted_at,
            })),
        };
    }
    /**
     * Open a new proposal. Only the plant owner may propose.
     * Any pre-existing pending proposal is superseded.
     * The proposer's `yes` vote is recorded automatically.
     */
    static async propose(userId, plantaId, visibilityInput) {
        const visibility = (0, socialGraphService_1.normalizeVisibility)(visibilityInput);
        if (!(0, socialGraphService_1.isValidVisibility)(visibility)) {
            throw new errorHandler_1.ValidationError('Visibilidade inválida (private | public)');
        }
        if (visibility === 'private') {
            throw new errorHandler_1.ValidationError('Use a alteração direta de visibilidade para tornar a planta privada (não há nada a votar).');
        }
        await resourceAuthService_1.ResourceAuthService.assertCanManage(userId, 'planta', plantaId);
        const planta = await prismaClient_1.prisma.plantaOuSemente.findUnique({
            where: { id: plantaId },
            select: { id: true, created_by: true, visibility: true },
        });
        if (!planta)
            throw new errorHandler_1.NotFoundError('Planta');
        if (planta.created_by !== userId) {
            throw new errorHandler_1.ForbiddenError('Apenas a pessoa que criou a planta pode abrir uma proposta de visibilidade.');
        }
        if (planta.visibility === visibility) {
            throw new errorHandler_1.ValidationError(`A planta já está com visibilidade "${visibility}".`);
        }
        // Plants with no other contributors don't need this flow — direct setVisibility works.
        const hasOthers = await plantaService_1.PlantaService.hasExternalContributions(plantaId, planta.created_by);
        if (!hasOthers) {
            throw new errorHandler_1.ValidationError('Esta planta tem apenas suas contribuições — use a alteração direta de visibilidade (sem votação).');
        }
        const proposal = await prismaClient_1.prisma.$transaction(async (tx) => {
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
    static async vote(userId, proposalId, vote) {
        if (vote !== 'yes' && vote !== 'no') {
            throw new errorHandler_1.ValidationError('Voto inválido (yes | no)');
        }
        const proposal = await prismaClient_1.prisma.plantaVisibilityProposal.findUnique({
            where: { id: proposalId },
            select: { id: true, planta_ou_semente_id: true, status: true },
        });
        if (!proposal)
            throw new errorHandler_1.NotFoundError('Proposta');
        if (proposal.status !== 'pending') {
            throw new errorHandler_1.ValidationError('Esta proposta já foi resolvida.');
        }
        await resourceAuthService_1.ResourceAuthService.assertCanView(userId, 'planta', proposal.planta_ou_semente_id);
        const contributors = await this.listContributors(proposal.planta_ou_semente_id);
        if (!contributors.includes(userId)) {
            throw new errorHandler_1.ForbiddenError('Você não contribuiu com dados desta planta — apenas contribuintes podem votar.');
        }
        await prismaClient_1.prisma.plantaVisibilityVote.upsert({
            where: { proposal_id_voter_id: { proposal_id: proposalId, voter_id: userId } },
            update: { vote, voted_at: new Date() },
            create: { proposal_id: proposalId, voter_id: userId, vote },
        });
        await this.tryResolve(proposalId, userId);
        return this.getOpenProposal(userId, proposal.planta_ou_semente_id);
    }
    /** Cancel the open proposal. Only the proposer can cancel. */
    static async cancel(userId, proposalId) {
        const proposal = await prismaClient_1.prisma.plantaVisibilityProposal.findUnique({
            where: { id: proposalId },
            select: { id: true, planta_ou_semente_id: true, status: true, proposed_by: true },
        });
        if (!proposal)
            throw new errorHandler_1.NotFoundError('Proposta');
        if (proposal.status !== 'pending') {
            throw new errorHandler_1.ValidationError('Esta proposta já foi resolvida.');
        }
        if (proposal.proposed_by !== userId) {
            throw new errorHandler_1.ForbiddenError('Apenas quem abriu a proposta pode cancelá-la.');
        }
        await prismaClient_1.prisma.plantaVisibilityProposal.update({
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
    static async tryResolve(proposalId, actorId) {
        const proposal = await prismaClient_1.prisma.plantaVisibilityProposal.findUnique({
            where: { id: proposalId },
            select: {
                id: true,
                planta_ou_semente_id: true,
                proposed_visibility: true,
                status: true,
                votes: { select: { voter_id: true, vote: true } },
            },
        });
        if (!proposal || proposal.status !== 'pending')
            return;
        const contributors = await this.listContributors(proposal.planta_ou_semente_id);
        const yesIds = new Set(proposal.votes.filter((v) => v.vote === 'yes').map((v) => v.voter_id));
        const hasNo = proposal.votes.some((v) => v.vote === 'no');
        if (hasNo) {
            await prismaClient_1.prisma.plantaVisibilityProposal.update({
                where: { id: proposalId },
                data: { status: 'rejected', resolved_at: new Date(), resolved_by: actorId },
            });
            return;
        }
        const everyoneApproved = contributors.every((id) => yesIds.has(id));
        if (everyoneApproved) {
            await prismaClient_1.prisma.$transaction([
                prismaClient_1.prisma.plantaOuSemente.update({
                    where: { id: proposal.planta_ou_semente_id },
                    data: { visibility: proposal.proposed_visibility },
                }),
                prismaClient_1.prisma.plantaOuSementePublic.create({
                    data: {
                        planta_ou_semente_id: proposal.planta_ou_semente_id,
                        visibility: proposal.proposed_visibility,
                        public_by: actorId,
                    },
                }),
                prismaClient_1.prisma.plantaVisibilityProposal.update({
                    where: { id: proposalId },
                    data: { status: 'approved', resolved_at: new Date(), resolved_by: actorId },
                }),
            ]);
        }
    }
}
exports.PlantaVisibilityProposalService = PlantaVisibilityProposalService;
//# sourceMappingURL=plantaVisibilityProposalService.js.map