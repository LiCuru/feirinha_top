/**
 * "Digite a sua senha de novo" para ações em que uma sessão aberta não basta
 * (revisão de 2026-12-21, A04-1): trocar a chave Pix de recebimento desvia
 * todo pagamento novo, e quem compra paga de boa-fé. Com a sessão roubada
 * (telefone esquecido aberto, cookie copiado) a pessoa de fora não tem a senha.
 *
 * Conta sem senha (entrou só pelo Google) não tem o que confirmar: passa, e
 * fica com o aviso no sino que a troca já dispara.
 *
 * Cinco senhas erradas em 15 minutos travam a confirmação por esse tempo —
 * senão este seria um lugar para adivinhar a senha de uma sessão alheia.
 */
import { PasswordService } from '../auth/passwordService';
import { ValidationError } from '../../middleware/errorHandler';

const JANELA_MS = 15 * 60 * 1000;
const MAX_ERROS = 5;
const erros = new Map<string, { n: number; ate: number }>();

function erro(mensagem: string, code: string): ValidationError {
    const e = new ValidationError(mensagem);
    e.code = code;
    return e;
}

export async function exigirSenhaAtual(usuarioId: string, senha: unknown, paraQue: string): Promise<void> {
    const guardada = await PasswordService.getLatestPassword(usuarioId);
    if (!guardada) return;
    const agora = Date.now();
    const conta = erros.get(usuarioId);
    if (conta && conta.ate > agora && conta.n >= MAX_ERROS) {
        throw erro('Muitas senhas erradas. Espere 15 minutos e tente de novo.', 'SENHA_BLOQUEADA');
    }
    if (typeof senha !== 'string' || !senha) {
        throw erro(`Para ${paraQue}, confirme a sua senha.`, 'SENHA_EXIGIDA');
    }
    if (!(await PasswordService.verifyPassword(senha, guardada.senha_hash))) {
        const atual = conta && conta.ate > agora ? conta : { n: 0, ate: agora + JANELA_MS };
        atual.n++;
        erros.set(usuarioId, atual);
        if (erros.size > 5000) for (const [k, v] of erros) if (v.ate <= agora) erros.delete(k);
        throw erro('Senha incorreta.', 'SENHA_INCORRETA');
    }
    erros.delete(usuarioId);
}

/** Só para testes. */
export function esquecerErrosDeSenha(): void { erros.clear(); }
