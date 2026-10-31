import crypto from 'crypto';
import QRCode from 'qrcode';
import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError, ForbiddenError } from '../../middleware/errorHandler';
import { AssinaturaService, PLANOS, type Plano, type Alvo } from './assinaturaService';
import { ContaBancariaApiService } from './pixBanco/contaBancariaApiService';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { fetchUserProfiles, fetchGrupoRefs } from './marketplaceUtils';

/**
 * Cobrança Pix da MENSALIDADE de quem vende (2026-10-22) — o mesmo caminho do
 * pagamento de um pedido, com a plataforma no lugar da vendedora:
 *
 *   1. a pessoa (ou quem gerencia o grupo) escolhe quantos meses e pede a
 *      cobrança; a `cob` nasce na API Pix do banco da PLATAFORMA
 *      (conta_bancaria_api com plataforma = true) com o nosso txid, e a tela
 *      mostra o QR dinâmico + copia-e-cola;
 *   2. quando o Pix cai, o banco avisa `/webhooks/pix/:token` (o token da
 *      conta da plataforma), a varredura confere as abertas de 2 em 2 min e a
 *      tela pergunta "já caiu?" enquanto o QR está no ar;
 *   3. nos três caminhos a baixa só sai depois de RECONSULTAR a cob no banco
 *      (`status === 'CONCLUIDA'`, valor ≥ cobrado) — então `confirmarPeloBanco`
 *      registra a linha em `assinatura` (AssinaturaService.registrar, com o
 *      E2E do Pix) e marca a cobrança como paga. Idempotente: cobrança já paga
 *      não registra duas vezes.
 *
 * Isto substitui a chave Pix estática + comprovante + conferência do extrato
 * por um operador. O operador continua podendo registrar cortesias à mão.
 */

export type StatusCobranca = 'pendente' | 'paga' | 'expirada' | 'cancelada';

/** Prazo do QR — o mesmo da cobrança de um pedido (PixManualService). */
const EXPIRACAO_SEGUNDOS = 24 * 3600;
const TXID_RE = /^[a-zA-Z0-9]{26,35}$/;

type Linha = NonNullable<Awaited<ReturnType<typeof prisma.assinaturaCobranca.findFirst>>>;

export class AssinaturaCobrancaService {
    /**
     * A plataforma consegue cobrar? Precisa da função ligada (PIX_BANCO_ATIVO +
     * cofre) E de uma conta da plataforma ATIVA. O motivo vai para a tela.
     */
    static async disponibilidade(): Promise<{ disponivel: boolean; motivo: string | null }> {
        const m = ContaBancariaApiService.motivoIndisponivel();
        if (m) return { disponivel: false, motivo: m };
        const conta = await ContaBancariaApiService.contaDaPlataforma();
        if (!conta) return { disponivel: false, motivo: 'A plataforma ainda não ligou a conta do banco que recebe a mensalidade. Fale com a coordenação.' };
        return { disponivel: true, motivo: null };
    }

    private static assertAlvo(alvo: Alvo): { usuario_id: string | null; grupo_id: string | null } {
        if (!!alvo.usuarioId === !!alvo.grupoId) throw new ValidationError('Informe usuário OU grupo');
        return { usuario_id: alvo.usuarioId ?? null, grupo_id: alvo.grupoId ?? null };
    }

    /** Quem pode pedir/ver cobranças de um alvo: a própria pessoa, ou quem gerencia o grupo. */
    private static async assertPodeAgir(alvo: Alvo, userId: string): Promise<void> {
        const where = this.assertAlvo(alvo);
        if (where.usuario_id) {
            if (where.usuario_id !== userId) throw new ForbiddenError('Você só pode pagar a sua própria assinatura');
            return;
        }
        await GrupoAuthService.assertCanManage(userId, where.grupo_id!);
    }

    private static novoTxid(): string {
        // 32 caracteres alfanuméricos — dentro do que a API Pix aceita (26–35).
        return crypto.randomBytes(16).toString('hex');
    }

    /**
     * Situação DERIVADA: uma cobrança 'pendente' cujo prazo passou é 'expirada'
     * para a tela, mesmo que a linha ainda não tenha sido marcada.
     */
    private static statusDe(l: Linha, agora = new Date()): StatusCobranca {
        if (l.status === 'pendente' && l.expires_at < agora) return 'expirada';
        return l.status as StatusCobranca;
    }

    static async formatar(l: Linha, agora = new Date()) {
        const status = this.statusDe(l, agora);
        const simulador = /^https?:\/\/.+\/pix-simulador\/pagar\//.test(l.qr_code_text);
        return {
            id: l.id,
            alvo_tipo: l.grupo_id ? 'grupo' as const : 'usuario' as const,
            alvo_id: l.grupo_id ?? l.usuario_id!,
            plano: l.plano,
            plano_rotulo: PLANOS[l.plano as Plano]?.rotulo ?? l.plano,
            meses: l.meses,
            valor_centavos: l.valor_centavos,
            txid: l.txid,
            status,
            // Só uma cobrança no ar mostra o QR; paga/expirada/cancelada ficam no histórico.
            copia_cola: status === 'pendente' ? l.qr_code_text : null,
            qr_code_base64: status === 'pendente' ? await QRCode.toDataURL(l.qr_code_text).catch(() => null) : null,
            // Banco de mentira (dev): o "QR" é a página onde se "paga".
            simulador_url: status === 'pendente' && simulador ? l.qr_code_text : null,
            expira_em: l.expires_at,
            pago_em: l.paid_at,
            pix_e2e: l.pix_e2e,
            assinatura_id: l.assinatura_id,
            criada_em: l.created_at,
        };
    }

    /**
     * Pede a cobrança: cria a cob no banco da plataforma com o nosso txid e
     * guarda a linha. Uma cobrança pendente no ar para o mesmo alvo é
     * reaproveitada se for do mesmo plano/meses — senão é cancelada no banco
     * e nasce outra (a pessoa mudou de ideia sobre quantos meses).
     */
    static async criar(input: { alvo: Alvo; atorId: string; meses: number; plano?: Plano | null }) {
        await this.assertPodeAgir(input.alvo, input.atorId);
        const where = this.assertAlvo(input.alvo);
        if (!Number.isInteger(input.meses) || input.meses < 1 || input.meses > 12) throw new ValidationError('Meses: de 1 a 12');
        const disp = await this.disponibilidade();
        if (!disp.disponivel) throw new ValidationError(disp.motivo!);
        const conta = (await ContaBancariaApiService.contaDaPlataforma())!;

        // Plano: pessoa é sempre individual; grupo usa a faixa de hoje.
        const plano: Plano = where.usuario_id ? 'individual'
            : (input.plano && PLANOS[input.plano] && input.plano !== 'individual') ? input.plano
            : AssinaturaService.planoDoGrupo(await AssinaturaService.contarMembros(where.grupo_id!));
        // D71: tabela ou cupom, conforme o alvo.
        const valor = (await AssinaturaService.precoMensal(plano, input.alvo)).cobrado * input.meses;

        const agora = new Date();
        const aberta = await prisma.assinaturaCobranca.findFirst({
            where: { ...where, status: 'pendente', expires_at: { gt: agora } },
            orderBy: { created_at: 'desc' },
        });
        if (aberta) {
            // D71: o valor entra na comparação — o cupom aplicado depois de abrir a cobrança troca o preço.
            if (aberta.plano === plano && aberta.meses === input.meses && aberta.valor_centavos === valor && aberta.conta_bancaria_api_id === conta.id) return this.formatar(aberta, agora);
            await this.cancelarLinha(aberta, 'substituída por outra cobrança');
        }

        const txid = this.novoTxid();
        const quem = where.grupo_id
            ? (await fetchGrupoRefs([where.grupo_id])).get(where.grupo_id)?.nome ?? 'grupo'
            : (await fetchUserProfiles([where.usuario_id!])).get(where.usuario_id!)?.nome ?? 'vendedor';
        const pagador = await prisma.usuario.findUnique({ where: { id: input.atorId }, select: { email: true } });
        const noBanco = await ContaBancariaApiService.criarCobrancaNoBanco(conta, {
            txid,
            valorCentavos: valor,
            expiracaoSegundos: EXPIRACAO_SEGUNDOS,
            descricao: `Feirinha Top — mensalidade ${PLANOS[plano].rotulo} × ${input.meses} (${quem})`.slice(0, 140),
            pagadorEmail: pagador?.email ?? null,
        });
        // Diferente do pedido, aqui não há BR Code estático para cair: sem
        // banco, não há como confirmar — a pessoa tenta de novo mais tarde.
        if (!noBanco) throw new ValidationError('O banco da plataforma não respondeu agora. Tente de novo em alguns minutos.');

        const row = await prisma.assinaturaCobranca.create({
            data: {
                ...where, plano, meses: input.meses, valor_centavos: valor, txid,
                qr_code_text: noBanco.pixCopiaCola, conta_bancaria_api_id: conta.id,
                expires_at: new Date(agora.getTime() + EXPIRACAO_SEGUNDOS * 1000), criado_por: input.atorId,
            },
        });
        console.log(`[AssinaturaCobranca] criada id=${row.id} txid=${txid} ${where.usuario_id ? 'usuario=' + where.usuario_id : 'grupo=' + where.grupo_id} ${plano}×${input.meses} = ${valor} por=${input.atorId}`);
        return this.formatar(row, agora);
    }

    /** As cobranças de um alvo (a aberta primeiro, depois o histórico), para a caixa da assinatura. */
    static async listar(alvo: Alvo, userId: string) {
        await this.assertPodeAgir(alvo, userId);
        const where = this.assertAlvo(alvo);
        const rows = await prisma.assinaturaCobranca.findMany({
            where: where.usuario_id ? { usuario_id: where.usuario_id } : { grupo_id: where.grupo_id! },
            orderBy: { created_at: 'desc' }, take: 20,
        });
        const agora = new Date();
        return Promise.all(rows.map((r) => this.formatar(r, agora)));
    }

    /**
     * "Já caiu?" — a tela perguntando pela cobrança. Com a cobrança ainda
     * pendente, confere no banco sob demanda (freio de 10 s por txid, o mesmo
     * dos pedidos) para a confirmação aparecer sem esperar o webhook.
     */
    static async situacao(id: string, userId: string) {
        let l = await prisma.assinaturaCobranca.findUnique({ where: { id } });
        if (!l) throw new NotFoundError('Cobrança');
        await this.assertPodeAgir({ usuarioId: l.usuario_id, grupoId: l.grupo_id }, userId);
        if (l.status === 'pendente' && l.expires_at > new Date()) {
            if (await ContaBancariaApiService.conferirAssinaturaSobDemanda(l)) {
                l = (await prisma.assinaturaCobranca.findUnique({ where: { id } })) ?? l;
            }
        }
        return this.formatar(l);
    }

    /** Quem paga desistiu: remove a cob no banco (best-effort) e marca cancelada. */
    static async cancelar(id: string, userId: string) {
        const l = await prisma.assinaturaCobranca.findUnique({ where: { id } });
        if (!l) throw new NotFoundError('Cobrança');
        await this.assertPodeAgir({ usuarioId: l.usuario_id, grupoId: l.grupo_id }, userId);
        if (this.statusDe(l) !== 'pendente') throw new ValidationError(`Esta cobrança já está ${this.statusDe(l)}`);
        return this.formatar(await this.cancelarLinha(l, `cancelada por ${userId}`));
    }

    private static async cancelarLinha(l: Linha, motivo: string): Promise<Linha> {
        if (l.conta_bancaria_api_id) await ContaBancariaApiService.cancelarCobrancaNoBanco(l.conta_bancaria_api_id, l.txid);
        return prisma.assinaturaCobranca.update({ where: { id: l.id }, data: { status: 'cancelada', ultimo_payload: { motivo } } });
    }

    /**
     * Baixa vinda do BANCO da plataforma: a cob voltou CONCLUIDA na
     * reconsulta. Só ContaBancariaApiService chama — depois de conferir no
     * banco, nunca pelo corpo do webhook. Registra a assinatura (append-only,
     * soma ao período vigente) e liga a cobrança a ela. Devolve true se
     * confirmou agora; false se já estava paga/cancelada (idempotente).
     */
    static async confirmarPeloBanco(txid: string, e2e: string | null, payload: Record<string, unknown>): Promise<boolean> {
        if (!TXID_RE.test(txid)) return false;
        const l = await prisma.assinaturaCobranca.findUnique({ where: { txid } });
        if (!l || l.status !== 'pendente') return false;
        // Uma cobrança que expirou mas o banco diz paga: o dinheiro entrou —
        // vale (o banco é quem decide se aceitou o Pix fora do prazo).
        const e2eLimpo = e2e && /^E[0-9A-Z]{31}$/.test(e2e.toUpperCase()) ? e2e.toUpperCase() : null;
        // E2E repetido em outra assinatura (banco reenviando um aviso antigo
        // para outra cob? improvável, mas registrar falharia): registra sem E2E
        // e deixa o E2E no payload da cobrança.
        const e2eJaUsado = e2eLimpo ? await prisma.assinatura.findFirst({ where: { pix_e2e: e2eLimpo }, select: { id: true } }) : null;
        const assinatura = await AssinaturaService.registrar({
            alvo: { usuarioId: l.usuario_id, grupoId: l.grupo_id },
            plano: l.plano as Plano, tipo: 'paga', meses: l.meses, valorCentavos: l.valor_centavos,
            pixE2e: e2eJaUsado ? null : e2eLimpo,
            motivo: `Pix confirmado pelo banco da plataforma (cobrança ${l.txid.slice(0, 8)})`,
            // marcado_por = quem pediu a cobrança; o aviso sai do sistema.
            atorId: l.criado_por,
            notificarComo: null,
        });
        const upd = await prisma.assinaturaCobranca.updateMany({
            where: { id: l.id, status: 'pendente' },
            data: { status: 'paga', paid_at: new Date(), pix_e2e: e2eLimpo, assinatura_id: assinatura.id, ultimo_payload: payload as any },
        });
        console.log(`[AssinaturaCobranca] paga id=${l.id} txid=${txid} assinatura=${assinatura.id} e2e=${e2eLimpo ?? '-'}`);
        return upd.count > 0;
    }

    /** Varredura diária: marca como expiradas as pendentes cujo prazo passou (a tela já as mostrava assim). */
    static async expirarVencidas(agora = new Date()): Promise<number> {
        const r = await prisma.assinaturaCobranca.updateMany({
            where: { status: 'pendente', expires_at: { lt: new Date(agora.getTime() - 60 * 60 * 1000) } },
            data: { status: 'expirada' },
        });
        return r.count;
    }
}
