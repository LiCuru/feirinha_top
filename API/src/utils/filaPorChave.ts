/**
 * Uma coisa de cada vez por chave (revisão de 2026-12-21, A07-6).
 *
 * A conferência de um código (2FA do login) lê "a conta está bloqueada?" e só
 * depois grava o erro. Mil pedidos simultâneos passavam todos pela leitura
 * antes de o primeiro erro existir — o limite de 5 tentativas não valia para
 * uma rajada. Com a fila, os pedidos da MESMA conta entram um por vez: o
 * segundo só lê depois de o primeiro ter gravado.
 *
 * Vale para um processo só, que é como a API roda (os limitadores por IP
 * também são em memória).
 */
const filas = new Map<string, Promise<void>>();

export async function entrarNaFila(chave: string): Promise<() => void> {
    const anterior = filas.get(chave) ?? Promise.resolve();
    let liberar!: () => void;
    const minha = new Promise<void>((resolve) => { liberar = resolve; });
    const cauda = anterior.then(() => minha);
    filas.set(chave, cauda);
    await anterior;
    return () => {
        liberar();
        // Ninguém entrou depois de mim: a chave sai do mapa.
        if (filas.get(chave) === cauda) filas.delete(chave);
    };
}
