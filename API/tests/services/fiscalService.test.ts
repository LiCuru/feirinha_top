import { describe, it, expect, afterEach } from '@jest/globals';
import { isValidCnpj, isValidIE, parseChaveNFe, montarChaveNFe, mascararCpf, formatarCnpj, isValidCpf } from '../../src/services/fiscal/documentos';
import { FiscalService } from '../../src/services/fiscal/fiscalService';

// ── About this suite ─────────────────────────────────────────────────────────
// Parte PURA do cadastro fiscal e da regra da nota (sem banco): validadores
// de documento (DV offline), derivação do perfil fiscal a partir de "qual
// documento você tem?", e a matriz de obrigatoriedade da nota por perfil ×
// frete × comprador × pedido do comprador, com a flag da dispensa do
// produtor com IE.

const CNPJ_OK = '11.222.333/0001-81';
const IE_PR_OK = '123.45678-50';

describe('documentos — validadores offline', () => {
    it('CNPJ: válido, inválido, sequência repetida, tamanho errado', () => {
        expect(isValidCnpj(CNPJ_OK)).toBe(true);
        expect(isValidCnpj('11222333000182')).toBe(false);
        expect(isValidCnpj('11111111111111')).toBe(false);
        expect(isValidCnpj('1122233300018')).toBe(false);
        expect(isValidCnpj(null)).toBe(false);
    });

    it('IE-PR: DV certo/errado; outras UFs só comprimento; UF inválida', () => {
        expect(isValidIE('PR', IE_PR_OK)).toBe(true);
        expect(isValidIE('pr', '1234567850')).toBe(true);
        expect(isValidIE('PR', '1234567851')).toBe(false);
        expect(isValidIE('PR', '1111111111')).toBe(false);
        expect(isValidIE('SP', '123456789012')).toBe(true);
        expect(isValidIE('SP', '1234567')).toBe(false);
        expect(isValidIE('XX', '1234567850')).toBe(false);
    });

    it('CPF continua o de marketplaceUtils; máscara e formatação', () => {
        expect(isValidCpf('52998224725')).toBe(true);
        expect(mascararCpf('52998224725')).toBe('***.982.247-**');
        expect(mascararCpf('123')).toBeNull();
        expect(formatarCnpj('11222333000181')).toBe('11.222.333/0001-81');
    });

    it('chave NF-e: decompõe, confere DV, UF por IBGE', () => {
        const chave = montarChaveNFe({ ufCodigo: '41', anoMes: '2608', emitente: '11222333000181', modelo: '55' });
        expect(chave).toHaveLength(44);
        const p = parseChaveNFe(chave)!;
        expect(p.dvValido).toBe(true);
        expect(p.uf).toBe('PR');
        expect(p.anoMes).toBe('2608');
        expect(p.emitente).toBe('11222333000181');
        expect(p.modelo).toBe('55');
        // DV trocado → inválido; 43 dígitos → null; aceita pontuação/espaços
        const errado = chave.slice(0, 43) + String((Number(chave[43]) + 1) % 10);
        expect(parseChaveNFe(errado)!.dvValido).toBe(false);
        expect(parseChaveNFe(chave.slice(1))).toBeNull();
        expect(parseChaveNFe(chave.replace(/(\d{4})/g, '$1 '))!.dvValido).toBe(true);
        // CPF do produtor (NFP-e) entra com zeros à esquerda
        const nfp = parseChaveNFe(montarChaveNFe({ ufCodigo: '41', anoMes: '2608', emitente: '52998224725', modelo: '55' }))!;
        expect(nfp.emitente).toBe('00052998224725');
    });
});

describe('FiscalService.derivarPerfil / normalizarDocumentos', () => {
    it('deriva os quatro perfis e as combinações', () => {
        expect(FiscalService.derivarPerfil({})).toBe('nao_contribuinte');
        expect(FiscalService.derivarPerfil({ cnpj: CNPJ_OK })).toBe('obrigado_sempre');
        expect(FiscalService.derivarPerfil({ cnpj: CNPJ_OK, mei: true })).toBe('mei_dispensado_pf');
        expect(FiscalService.derivarPerfil({ inscricaoEstadual: IE_PR_OK, inscricaoEstadualUf: 'PR' })).toBe('produtor_ie');
        // CNPJ + IE → a IE é só informativa
        expect(FiscalService.derivarPerfil({ cnpj: CNPJ_OK, inscricaoEstadual: IE_PR_OK })).toBe('obrigado_sempre');
        expect(FiscalService.derivarPerfil({ cnpj: CNPJ_OK, mei: true, inscricaoEstadual: IE_PR_OK })).toBe('mei_dispensado_pf');
    });

    it('normaliza (só dígitos, UF maiúscula) e rejeita combinações inválidas', () => {
        const ok = FiscalService.normalizarDocumentos({ cnpj: CNPJ_OK, razaoSocial: ' Coop X ', mei: false });
        expect(ok).toEqual({ cnpj: '11222333000181', mei: false, inscricao_estadual: null, inscricao_estadual_uf: null, razao_social: 'Coop X', perfil_fiscal: 'obrigado_sempre' });
        const ie = FiscalService.normalizarDocumentos({ inscricaoEstadual: IE_PR_OK, inscricaoEstadualUf: 'pr' });
        expect(ie.inscricao_estadual).toBe('1234567850');
        expect(ie.inscricao_estadual_uf).toBe('PR');
        expect(ie.perfil_fiscal).toBe('produtor_ie');
        expect(FiscalService.normalizarDocumentos({}).perfil_fiscal).toBe('nao_contribuinte');
        expect(() => FiscalService.normalizarDocumentos({ cnpj: '11222333000182', razaoSocial: 'x' })).toThrow(/CNPJ inválido/);
        expect(() => FiscalService.normalizarDocumentos({ cnpj: CNPJ_OK })).toThrow(/razão social/);
        expect(() => FiscalService.normalizarDocumentos({ mei: true })).toThrow(/MEI exige o CNPJ/);
        expect(() => FiscalService.normalizarDocumentos({ inscricaoEstadual: IE_PR_OK })).toThrow(/UF/);
        expect(() => FiscalService.normalizarDocumentos({ inscricaoEstadual: '1234567851', inscricaoEstadualUf: 'PR' })).toThrow(/Inscrição Estadual inválida/);
        expect(() => FiscalService.normalizarDocumentos({ inscricaoEstadualUf: 'PR' })).toThrow(/Informe a Inscrição Estadual/);
    });
});

describe('FiscalService.motivoNota — matriz perfil × frete × comprador × pedido', () => {
    const prev = process.env.FISCAL_PRODUTOR_IE_DISPENSA_PF;
    afterEach(() => {
        if (prev === undefined) delete process.env.FISCAL_PRODUTOR_IE_DISPENSA_PF; else process.env.FISCAL_PRODUTOR_IE_DISPENSA_PF = prev;
    });
    const m = (vendedorPerfil: string, freteMetodo: string | null, compradorCnpj = false, solicitada = false) =>
        FiscalService.motivoNota({ vendedorPerfil, freteMetodo, compradorCnpj, solicitada });

    it('informal nunca (salvo comprador CNPJ); perfil desconhecido trata como informal', () => {
        expect(m('nao_contribuinte', 'local')).toBeNull();
        // D158: no despacho a nota é exigida de todos (a etiqueta só sai com ela).
        expect(m('nao_contribuinte', 'correios', false, true)).toBe('correios');
        expect(m('qualquer', 'correios', false, true)).toBe('correios');
        expect(m('qualquer', 'local', false, true)).toBeNull();
    });

    it('comprador CNPJ: nota obrigatória sempre, vença o que vencer (até o atalho do informal)', () => {
        expect(m('nao_contribuinte', 'local', true)).toBe('comprador_cnpj');
        expect(m('qualquer', 'correios', true, true)).toBe('comprador_cnpj');
        expect(m('mei_dispensado_pf', 'correios', true)).toBe('comprador_cnpj');
        expect(m('obrigado_sempre', 'correios', true)).toBe('comprador_cnpj');
    });

    it('obrigado_sempre: sempre, com o motivo mais específico primeiro', () => {
        expect(m('obrigado_sempre', 'local')).toBe('perfil');
        expect(m('obrigado_sempre', 'correios')).toBe('correios');
        expect(m('obrigado_sempre', 'local', true)).toBe('comprador_cnpj');
        expect(m('obrigado_sempre', 'correios', true)).toBe('comprador_cnpj');
    });

    it('MEI: só Correios, comprador CNPJ ou pedido do comprador', () => {
        expect(m('mei_dispensado_pf', 'local')).toBeNull();
        expect(m('mei_dispensado_pf', null)).toBeNull();
        expect(m('mei_dispensado_pf', 'correios')).toBe('correios');
        expect(m('mei_dispensado_pf', 'local', true)).toBe('comprador_cnpj');
        expect(m('mei_dispensado_pf', 'local', false, true)).toBe('solicitada');
        expect(FiscalService.podeSolicitarNota('mei_dispensado_pf')).toBe(true);
        expect(FiscalService.podeSolicitarNota('obrigado_sempre')).toBe(false);
        expect(FiscalService.podeSolicitarNota('nao_contribuinte')).toBe(false);
    });

    it('produtor_ie: obrigado por padrão; com a flag, vira MEI para PF', () => {
        delete process.env.FISCAL_PRODUTOR_IE_DISPENSA_PF;
        expect(m('produtor_ie', 'local')).toBe('perfil');
        expect(FiscalService.podeSolicitarNota('produtor_ie')).toBe(false);
        process.env.FISCAL_PRODUTOR_IE_DISPENSA_PF = 'true';
        expect(m('produtor_ie', 'local')).toBeNull();
        expect(m('produtor_ie', 'local', false, true)).toBe('solicitada');
        expect(m('produtor_ie', 'correios')).toBe('correios');
        expect(m('produtor_ie', 'local', true)).toBe('comprador_cnpj');
        expect(FiscalService.podeSolicitarNota('produtor_ie')).toBe(true);
    });

    it('modelo exigido e mensagens', () => {
        expect(FiscalService.modeloExigido(true)).toBe('55');
        expect(FiscalService.modeloExigido(false)).toBeNull();
        expect(FiscalService.mensagemNota('correios')).toMatch(/etiqueta só é gerada com a nota fiscal/);
        expect(FiscalService.mensagemNota(null)).toBe('');
        expect(FiscalService.notaObrigatoria({ vendedorPerfil: 'obrigado_sempre', freteMetodo: 'local', compradorCnpj: false, solicitada: false })).toBe(true);
    });
});
