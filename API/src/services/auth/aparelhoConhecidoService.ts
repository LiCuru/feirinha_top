import crypto from 'crypto';
import { prisma } from '../../prismaClient';

/**
 * Aparelho conhecido da conta (D109, 2026-11-28).
 *
 * O problema: o bloqueio automático por senhas erradas (5 em 15 minutos) é da
 * CONTA. Quem sabe o e-mail de uma vendedora errava a senha cinco vezes a cada
 * quinze minutos e a mantinha sem conseguir entrar.
 *
 * A saída: depois de um login certo, o navegador recebe um código sorteado
 * (32 bytes), guardado num cookie httpOnly. Quem apresenta um código conhecido
 * da conta não é atingido pelo bloqueio por senhas erradas — os erros de quem
 * não tem o código só trancam quem não tem o código.
 *
 * O que impede o código de virar tentativa sem limite:
 *   • os erros vindos de um código são contados À PARTE, e 5 deles travam só
 *     aquele código por 15 minutos (`bloqueado_ate`);
 *   • trocar ou redefinir a senha revoga todos os códigos da conta;
 *   • o código vence em 180 dias sem uso e cada conta guarda no máximo 20.
 *
 * O que ele NÃO faz: não dispensa a senha, nem o código de verificação em
 * duas etapas, nem os bloqueios aplicados por uma administradora ou pela
 * detecção de ameaças — esses valem para todo mundo.
 *
 * Por que não o identificador do aparelho (device_detail): aquele é montado
 * com dados que o navegador informa (navegador, sistema, tela) — comuns,
 * fáceis de adivinhar e iguais em aparelhos iguais. Aqui o erro de
 * identificação abriria a porta, então é preciso um segredo. No banco fica só
 * o resumo do código; quem lê o banco não consegue usá-lo.
 *
 * O mesmo código pode estar ligado a mais de uma conta (duas pessoas no mesmo
 * navegador): uma linha por par conta + código.
 */

const DIA = 24 * 3600_000;
/** Validade do código, renovada a cada login certo. */
export const APARELHO_VALIDADE_DIAS = 180;
/** Máximo de códigos ativos por conta; o mais antigo sai. */
export const APARELHO_MAX_POR_CONTA = 20;
/** Nome do cookie (httpOnly) e do cabeçalho usado só fora de produção. */
export const APARELHO_COOKIE = 'aparelho';
export const APARELHO_HEADER = 'x-aparelho';

const FORMATO = /^[A-Za-z0-9_-]{43}$/;

function resumo(token: string): string {
    const pepper = process.env.SESSION_TOKEN_PEPPER || process.env.ARGON2_PEPPER || '';
    return pepper
        ? crypto.createHmac('sha256', `${pepper}:aparelho`).update(token).digest('hex')
        : crypto.createHash('sha256').update(`aparelho:${token}`).digest('hex');
}

export interface AparelhoConhecido { id: string; bloqueado_ate: Date | null }

export class AparelhoConhecidoService {
    static formatoValido(token: unknown): token is string {
        return typeof token === 'string' && FORMATO.test(token);
    }

    /** O código é conhecido desta conta (não revogado, não vencido)? */
    static async validar(usuarioId: string | null | undefined, token: unknown): Promise<AparelhoConhecido | null> {
        if (!usuarioId || !this.formatoValido(token)) return null;
        return prisma.usuarioAparelhoConhecido.findFirst({
            where: { usuario_id: usuarioId, token_hash: resumo(token), revoked_at: null, expires_at: { gt: new Date() } },
            select: { id: true, bloqueado_ate: true },
        });
    }

    /**
     * Login certo: liga o navegador à conta e devolve o código que o cookie
     * deve guardar. Reaproveita o código que o navegador já tem (é o que
     * permite duas contas no mesmo navegador); se ele foi revogado para esta
     * conta, ou não existe, sorteia outro.
     */
    static async registrar(usuarioId: string, tokenAtual: unknown, deviceDetailId?: string | null): Promise<string> {
        const agora = new Date();
        const expira = new Date(agora.getTime() + APARELHO_VALIDADE_DIAS * DIA);
        if (this.formatoValido(tokenAtual)) {
            const hash = resumo(tokenAtual);
            const linha = await prisma.usuarioAparelhoConhecido.findUnique({
                where: { usuario_id_token_hash: { usuario_id: usuarioId, token_hash: hash } },
            });
            if (linha && !linha.revoked_at) {
                await prisma.usuarioAparelhoConhecido.update({
                    where: { id: linha.id },
                    data: { last_used_at: agora, expires_at: expira, bloqueado_ate: null, ...(deviceDetailId ? { device_detail_id: deviceDetailId } : {}) },
                });
                return tokenAtual;
            }
            if (!linha) {
                await prisma.usuarioAparelhoConhecido.create({
                    data: { usuario_id: usuarioId, token_hash: hash, device_detail_id: deviceDetailId ?? null, last_used_at: agora, expires_at: expira },
                });
                await this.podar(usuarioId);
                return tokenAtual;
            }
            // Revogado para esta conta (a senha mudou): este navegador ganha um código novo.
        }
        const novo = crypto.randomBytes(32).toString('base64url');
        await prisma.usuarioAparelhoConhecido.create({
            data: { usuario_id: usuarioId, token_hash: resumo(novo), device_detail_id: deviceDetailId ?? null, last_used_at: agora, expires_at: expira },
        });
        await this.podar(usuarioId);
        return novo;
    }

    /** Mantém no máximo APARELHO_MAX_POR_CONTA códigos ativos: revoga os mais antigos. */
    private static async podar(usuarioId: string): Promise<void> {
        const ativos = await prisma.usuarioAparelhoConhecido.findMany({
            where: { usuario_id: usuarioId, revoked_at: null },
            orderBy: [{ last_used_at: 'desc' }, { created_at: 'desc' }],
            select: { id: true },
            skip: APARELHO_MAX_POR_CONTA,
        });
        if (!ativos.length) return;
        await prisma.usuarioAparelhoConhecido.updateMany({
            where: { id: { in: ativos.map((a) => a.id) } },
            data: { revoked_at: new Date(), revoked_reason: 'limite_por_conta' },
        });
    }

    /** 5 senhas erradas vindas deste código: ele fica travado, só ele. */
    static async bloquear(id: string, minutos: number, motivo?: string, detalhes?: unknown): Promise<Date> {
        const agora = new Date();
        const ate = new Date(agora.getTime() + minutos * 60_000);
        await prisma.usuarioAparelhoConhecido.update({
            where: { id },
            // D110: fica gravado quando e por que este código foi travado.
            data: { bloqueado_ate: ate, bloqueado_em: agora, bloqueado_motivo: motivo?.slice(0, 255) ?? null, bloqueado_detalhes: (detalhes as any) ?? undefined },
        });
        return ate;
    }

    /**
     * A senha mudou (troca, redefinição, senha entregue por administradora):
     * todo navegador volta a ser desconhecido. `excetoToken` preserva o
     * navegador de quem acabou de trocar a própria senha, já logada.
     */
    static async revogarTodos(usuarioId: string, motivo: string, excetoToken?: unknown): Promise<number> {
        const manter = this.formatoValido(excetoToken) ? resumo(excetoToken) : null;
        const r = await prisma.usuarioAparelhoConhecido.updateMany({
            where: { usuario_id: usuarioId, revoked_at: null, ...(manter ? { token_hash: { not: manter } } : {}) },
            data: { revoked_at: new Date(), revoked_reason: motivo.slice(0, 60) },
        });
        return r.count;
    }
}
