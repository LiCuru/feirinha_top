import { prisma } from '../../prismaClient';
import { AppError } from '../../middleware/errorHandler';
import { PasswordService } from '../auth/passwordService';
import { TwoFactorService } from '../auth/twoFactorService';
import { getMobileEnabled, getEmailTwoFactorEnabled } from '../auth/twoFactorHistoryService';
import { exigirSenhaAtual } from './confirmacaoDeSenha';

/**
 * Confirmação em duas etapas DENTRO da sessão — D166, 2026-12-25.
 *
 * Ter o 2FA ligado protege a entrada na conta. Isto protege o que vem
 * depois: antes de uma ação sensível (mudar o que já está preenchido nas
 * configurações, trocar a senha, pedir a exclusão da conta, ligar o 2FA de
 * aplicativo, cadastrar a primeira senha), a pessoa digita um código do
 * segundo fator. Quem só tem a sessão aberta (aparelho emprestado, sessão
 * roubada) não passa.
 *
 * A confirmação vale por 10 minutos e só para a sessão que confirmou, para a
 * pessoa não digitar um código a cada campo salvo. Fica em memória: reiniciar
 * a API só faz pedir o código de novo.
 *
 * Métodos: `app` (aplicativo autenticador ou código de reserva) e `email`
 * (código de 6 dígitos mandado ao e-mail da conta). Algumas ações pedem
 * especificamente o e-mail (cadastrar a primeira senha, ligar o 2FA de
 * aplicativo); algumas pedem também a senha, na mesma janela.
 */

export type MetodoConfirmacao = 'app' | 'email';

export const CODIGO_CONFIRMACAO = 'CONFIRMACAO_EXIGIDA';
export const CODIGO_SEM_SENHA = 'SENHA_NAO_CADASTRADA';

const JANELA_MS = 10 * 60_000;
const MAX_ERROS = 5;
const ERROS_JANELA_MS = 15 * 60_000;

/** Prazo para o pedido que abriu a janela ser repetido (ações de uso único). */
const RECENTE_MS = 60_000;

/**
 * `recente`: a última confirmação, enquanto nenhuma ação a usou. As ações de
 * uso único (tirar o acesso de um membro, D170) só passam com ela, e nunca com
 * a janela de 10 minutos aberta por outra ação.
 */
interface Confirmada { usuarioId: string; ate: number; metodos: Set<MetodoConfirmacao>; senha: boolean; recente: { ate: number; metodo: MetodoConfirmacao; senha: boolean } | null }
const confirmadas = new Map<string, Confirmada>();
const erros = new Map<string, { n: number; ate: number }>();

function limpar(agora: number): void {
    if (confirmadas.size > 20_000) for (const [k, v] of confirmadas) if (v.ate <= agora) confirmadas.delete(k);
    if (erros.size > 20_000) for (const [k, v] of erros) if (v.ate <= agora) erros.delete(k);
}

export async function temSenha(usuarioId: string): Promise<boolean> {
    return !!(await PasswordService.getLatestPassword(usuarioId));
}

/** Lança o erro que a tela transforma em "cadastre uma senha" + caminho até lá. */
export async function exigirSenhaCadastrada(usuarioId: string, paraQue: string): Promise<void> {
    if (await temSenha(usuarioId)) return;
    throw new AppError(
        403,
        `Para ${paraQue}, a sua conta precisa ter uma senha. Você entrou pelo Google e ainda não cadastrou uma: cadastre em Configurações do seu perfil → Senha e volte aqui.`,
        CODIGO_SEM_SENHA,
    );
}

/**
 * Com quais métodos esta conta pode confirmar. `soEmail`: a ação pede o
 * código do e-mail (o e-mail da conta já é verificado, então vale mesmo sem o
 * 2FA por e-mail ligado). Sem nenhum 2FA ligado, sobra o e-mail.
 */
export async function metodosDaConta(usuarioId: string, soEmail = false): Promise<MetodoConfirmacao[]> {
    if (soEmail) return ['email'];
    const [app, email] = await Promise.all([getMobileEnabled(usuarioId), getEmailTwoFactorEnabled(usuarioId)]);
    const m: MetodoConfirmacao[] = [];
    if (app) m.push('app');
    if (email) m.push('email');
    return m.length ? m : ['email'];
}

export function estaConfirmada(
    sessionId: string | undefined, usuarioId: string,
    pede: { soEmail?: boolean; senha?: boolean } = {},
): boolean {
    if (!sessionId) return false;
    const c = confirmadas.get(sessionId);
    if (!c || c.usuarioId !== usuarioId || c.ate <= Date.now()) return false;
    if (pede.soEmail && !c.metodos.has('email')) return false;
    if (pede.senha && !c.senha) return false;
    return true;
}

/** Uma ação passou pelo portão: a confirmação recente já foi usada. */
export function gastarConfirmacaoRecente(sessionId: string | undefined): void {
    const c = sessionId ? confirmadas.get(sessionId) : undefined;
    if (c) c.recente = null;
}

/** Ação de uso único: exige uma confirmação feita agora e ainda não usada, e a gasta. */
export function usarConfirmacaoRecente(
    sessionId: string | undefined, usuarioId: string,
    pede: { soEmail?: boolean; senha?: boolean } = {},
): boolean {
    const c = sessionId ? confirmadas.get(sessionId) : undefined;
    if (!c || c.usuarioId !== usuarioId || !c.recente || c.recente.ate <= Date.now()) return false;
    if (pede.soEmail && c.recente.metodo !== 'email') return false;
    if (pede.senha && !c.recente.senha) return false;
    c.recente = null;
    return true;
}

/**
 * Confere o código (e a senha, se veio) e abre a janela de 10 minutos para
 * esta sessão. Cinco códigos errados em 15 minutos travam novas tentativas.
 */
export async function confirmar(
    sessionId: string | undefined, usuarioId: string,
    dados: { metodo: MetodoConfirmacao; codigo: string; senha?: string | null; soEmail?: boolean },
): Promise<{ valida_ate: Date }> {
    if (!sessionId) throw new AppError(401, 'Sessão inválida', 'SESSAO_INVALIDA');
    const agora = Date.now();
    limpar(agora);
    const conta = erros.get(usuarioId);
    if (conta && conta.ate > agora && conta.n >= MAX_ERROS) {
        throw new AppError(429, 'Muitos códigos errados. Espere 15 minutos e tente de novo.', 'CODIGO_BLOQUEADO');
    }
    const permitidos = await metodosDaConta(usuarioId, dados.metodo === 'email' && !!dados.soEmail);
    if (!permitidos.includes(dados.metodo)) throw new AppError(400, 'Este método de confirmação não está disponível nesta conta.', 'METODO_INDISPONIVEL');

    // A senha é conferida antes do código: código de e-mail só vale uma vez,
    // e não deve ser gasto por causa de uma senha digitada errada.
    let senhaOk = false;
    if (typeof dados.senha === 'string' && dados.senha) {
        await exigirSenhaCadastrada(usuarioId, 'confirmar com a senha');
        await exigirSenhaAtual(usuarioId, dados.senha, 'confirmar');
        senhaOk = true;
    }
    const r = await TwoFactorService.conferirCodigo(usuarioId, dados.metodo === 'app' ? 'mobile' : 'email', dados.codigo);
    if (!r.ok) {
        const atual = conta && conta.ate > agora ? conta : { n: 0, ate: agora + ERROS_JANELA_MS };
        atual.n++;
        erros.set(usuarioId, atual);
        throw new AppError(400, 'Código incorreto ou vencido.', 'CODIGO_INCORRETO');
    }
    erros.delete(usuarioId);
    const anterior = confirmadas.get(sessionId);
    const viva = anterior && anterior.usuarioId === usuarioId && anterior.ate > agora ? anterior : null;
    const nova: Confirmada = {
        usuarioId, ate: agora + JANELA_MS,
        metodos: new Set<MetodoConfirmacao>([...(viva?.metodos ?? []), dados.metodo]),
        senha: senhaOk || !!viva?.senha,
        recente: { ate: agora + RECENTE_MS, metodo: dados.metodo, senha: senhaOk },
    };
    confirmadas.set(sessionId, nova);
    return { valida_ate: new Date(nova.ate) };
}

/** A sessão acabou, a senha mudou: a confirmação não sobrevive. */
export function esquecerConfirmacao(sessionId: string | undefined): void {
    if (sessionId) confirmadas.delete(sessionId);
}

/** Só para testes. */
export function esquecerTodasAsConfirmacoes(): void { confirmadas.clear(); erros.clear(); }

/**
 * "Quem vende ou tem grupo": pediu para vender (pedido em análise ou
 * aprovado) ou criou um grupo. É quem tem o 2FA ligado sozinho pelo sistema.
 */
export async function vendeOuTemGrupo(usuarioId: string): Promise<boolean> {
    const pedido = await prisma.usuarioVendedorAutorizacao.findFirst({
        where: { usuario_id: usuarioId }, orderBy: { submitted_at: 'desc' }, select: { status: true },
    });
    if (pedido && !['rejeitada', 'revogada'].includes(pedido.status)) return true;
    return (await prisma.grupo.count({ where: { created_by: usuarioId } })) > 0;
}
