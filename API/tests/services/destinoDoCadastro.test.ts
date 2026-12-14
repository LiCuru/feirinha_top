import { describe, it, expect } from '@jest/globals';
import { destinoDoCadastro } from '../../src/services/auth/emailVerificationService';

// O destino de quem cria a conta a partir do cadastro de entregador vai no
// link do e-mail de verificação (D125, 2026-12-11). Só dois caminhos do
// próprio site entram; o resto é descartado.
describe('destinoDoCadastro', () => {
    const REF = '6a5c1b9e-0f3d-4a7b-9c2e-1d4f5a6b7c8d.' + 'A'.repeat(43);
    it('aceita o cadastro de entregador e um link de corrida bem formado', () => {
        expect(destinoDoCadastro('/entregador')).toBe('/entregador');
        expect(destinoDoCadastro(`/corrida/${REF}`)).toBe(`/corrida/${REF}`);
    });
    it('descarta qualquer outra coisa: outro caminho, outro site, parâmetros, tipos errados', () => {
        for (const v of ['/perfil', '/entregador/', '/entregador?x=1', '//fora.exemplo/entregador', 'https://fora.exemplo/entregador',
            '/corrida/qualquer', `/corrida/${REF}/x`, `/corrida/${REF}?a=b`, '', null, undefined, 5, { a: 1 }, ['/entregador']]) {
            expect(destinoDoCadastro(v)).toBeNull();
        }
    });
});
