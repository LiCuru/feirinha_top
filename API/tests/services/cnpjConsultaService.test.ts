import { describe, it, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { CnpjConsultaService, normalizarNome, razaoSocialSemCpf, type ConsultaCnpj } from '../../src/services/fiscal/cnpjConsultaService';

// Consulta pública do CNPJ para a moderação (2026-10-26): fetch stubado —
// nada toca a rede. As conferências são puras; a consulta por solicitação
// junta grupo + quem pediu.

const realFetch = global.fetch;
let ultimoInit: any = null;
function stubFetch(impl: (url: string) => { ok: boolean; status: number; body: unknown }): void {
    global.fetch = (async (url: any, init?: any) => {
        ultimoInit = init;
        const r = impl(String(url));
        return { ok: r.ok, status: r.status, json: async () => r.body };
    }) as any;
}
afterEach(() => { global.fetch = realFetch; });

const CPF = '52998224725';
const CNPJ_MEI = '11222333000181';
const CNPJ_EMPRESA = '11444777000161';

const RECEITA_MEI = {
    razao_social: `MARIA DA SILVA ${CPF}`, nome_fantasia: '', descricao_situacao_cadastral: 'ATIVA', data_situacao_cadastral: '2020-01-10',
    natureza_juridica: 'Empresário (Individual)', opcao_pelo_mei: true, porte: 'MICRO EMPRESA', municipio: 'CURITIBA', uf: 'PR',
    cnae_fiscal_descricao: 'Fabricação de produtos de panificação', qsa: [],
};
const RECEITA_EMPRESA = {
    razao_social: 'COOPERATIVA DOS PRODUTORES DO VALE LTDA', nome_fantasia: 'COOP VALE', descricao_situacao_cadastral: 'BAIXADA', data_situacao_cadastral: '2024-03-01',
    natureza_juridica: 'Cooperativa', opcao_pelo_mei: false, porte: 'DEMAIS', municipio: 'LONDRINA', uf: 'PR',
    cnae_fiscal_descricao: 'Comércio atacadista de hortifrutigranjeiros',
    qsa: [{ nome_socio: 'JOSE ANTONIO PEREIRA', qualificacao_socio: 'Presidente', cnpj_cpf_do_socio: '***982247**' }, { nome_socio: 'ANA LUCIA MOTA', qualificacao_socio: 'Diretor', cnpj_cpf_do_socio: '***444777**' }],
};

const base = (over: Partial<ConsultaCnpj> = {}): ConsultaCnpj => ({
    cnpj: '11.222.333/0001-81', razao_social: `MARIA DA SILVA ${CPF}`, nome_fantasia: null, situacao: 'ATIVA', situacao_em: null,
    natureza_juridica: null, mei: true, porte: null, municipio: null, uf: null, atividade_principal: null, qsa: [],
    consultado_em: new Date().toISOString(), fonte: 'teste', ...over,
});

describe('normalizarNome', () => {
    it('tira acento, pontuação e espaços repetidos; maiúsculo', () => {
        expect(normalizarNome('  José  Antônio Pereira-Lima Ltda. ')).toBe('JOSE ANTONIO PEREIRA LIMA LTDA');
        expect(normalizarNome(null)).toBe('');
    });
});

describe('CnpjConsultaService.conferir (puro)', () => {
    it('MEI: razão social confere com acento/caixa diferentes e o CPF embutido bate com quem pediu', () => {
        const c = CnpjConsultaService.conferir(base(), { razao_social: 'Maria da Silva', mei: true }, { nome: 'Maria da Silva', cpf: '529.982.247-25' });
        expect(c).toEqual({ situacao_ativa: true, razao_social_confere: true, mei_confere: true, mei_cpf_bate: true, solicitante_no_qsa: null });
    });

    it('MEI: outro CPF embutido não bate; sem CPF do solicitante não dá para conferir', () => {
        expect(CnpjConsultaService.conferir(base(), { razao_social: 'Maria da Silva', mei: true }, { nome: 'Maria', cpf: '11144477735' }).mei_cpf_bate).toBe(false);
        expect(CnpjConsultaService.conferir(base(), { razao_social: 'Maria da Silva', mei: true }, { nome: 'Maria', cpf: null }).mei_cpf_bate).toBeNull();
    });

    it('empresa: quem pediu no quadro de sócios (por nome completo ou pelos sobrenomes), situação não ativa, MEI marcado errado', () => {
        const consulta = base({ razao_social: 'COOPERATIVA DOS PRODUTORES DO VALE LTDA', situacao: 'BAIXADA', mei: false, qsa: [{ nome: 'JOSE ANTONIO PEREIRA', qualificacao: 'Presidente', cpf_mascarado: '***550179**' }] });
        const c = CnpjConsultaService.conferir(consulta, { razao_social: 'Cooperativa dos Produtores do Vale', mei: true }, { nome: 'José Antônio Pereira', cpf: CPF });
        expect(c).toEqual({ situacao_ativa: false, razao_social_confere: true, mei_confere: false, mei_cpf_bate: null, solicitante_no_qsa: true });
        const fora = CnpjConsultaService.conferir(consulta, { razao_social: 'Outra Coisa', mei: false }, { nome: 'Ana Lucia Mota', cpf: CPF });
        expect(fora.razao_social_confere).toBe(false);
        expect(fora.solicitante_no_qsa).toBe(false);
        expect(fora.mei_confere).toBe(true);
        // Pelo CPF mascarado da Receita (seis dígitos do meio), mesmo com o nome diferente.
        const porCpf = CnpjConsultaService.conferir(consulta, { razao_social: null, mei: false }, { nome: 'J. A. P.', cpf: '12355017912' });
        expect(porCpf.solicitante_no_qsa).toBe(true);
        expect(porCpf.razao_social_confere).toBeNull();
    });
});

describe('CnpjConsultaService.consultar / consultarParaAutorizacao', () => {
    let dono: { id: string }; let grupoId: string;
    beforeAll(async () => {
        dono = await createUserWithPassword({ email: `cnpj-${randomUUID()}@example.com`, senha: 'Senha123!' });
        await prisma.usuario.update({ where: { id: dono.id }, data: { cpf: CPF } });
        await prisma.usuarioNome.create({ data: { usuario_id: dono.id, nome: 'Maria da Silva' } });
        grupoId = (await GrupoService.create(dono.id, { nome: 'Grupo CNPJ' })).id;
    });
    afterAll(async () => {
        await prisma.grupo.deleteMany({ where: { created_by: dono.id } });
        await prisma.usuario.deleteMany({ where: { id: dono.id } });
    });

    it('CNPJ inválido → 400; 404 da Receita → 404; serviço fora → 503', async () => {
        await expect(CnpjConsultaService.consultar('123')).rejects.toMatchObject({ statusCode: 400 });
        stubFetch(() => ({ ok: false, status: 404, body: { message: 'CNPJ não encontrado' } }));
        await expect(CnpjConsultaService.consultar('99999999000191')).rejects.toMatchObject({ statusCode: 404 });
        stubFetch(() => ({ ok: false, status: 500, body: {} }));
        await expect(CnpjConsultaService.consultar('99999999000191')).rejects.toMatchObject({ statusCode: 503 });
        global.fetch = (async () => { throw new Error('rede'); }) as any;
        await expect(CnpjConsultaService.consultar('99999999000191')).rejects.toMatchObject({ statusCode: 503 });
    });

    it('mapeia a resposta da BrasilAPI e cacheia (segunda consulta não bate na rede)', async () => {
        let chamadas = 0;
        stubFetch((url) => { chamadas++; expect(url).toContain(`/cnpj/v1/${CNPJ_EMPRESA}`); return { ok: true, status: 200, body: RECEITA_EMPRESA }; });
        const c = await CnpjConsultaService.consultar(CNPJ_EMPRESA);
        expect(c).toMatchObject({ cnpj: '11.444.777/0001-61', razao_social: RECEITA_EMPRESA.razao_social, nome_fantasia: 'COOP VALE', situacao: 'BAIXADA', mei: false, municipio: 'LONDRINA', uf: 'PR' });
        expect(c.qsa).toEqual([{ nome: 'JOSE ANTONIO PEREIRA', qualificacao: 'Presidente', cpf_mascarado: '***982247**' }, { nome: 'ANA LUCIA MOTA', qualificacao: 'Diretor', cpf_mascarado: '***444777**' }]);
        // A Vercel (BrasilAPI) barra o User-Agent padrão do Node com 403: vai um nome de aplicativo.
        expect(ultimoInit?.headers?.['user-agent']).toMatch(/^feirinha-top\//);
        await CnpjConsultaService.consultar(CNPJ_EMPRESA);
        expect(chamadas).toBe(1);
    });

    it('para a solicitação do grupo: sem CNPJ → 400; com CNPJ de MEI, traz consulta, digitado e conferências', async () => {
        const req = await prisma.grupoVendedorAutorizacao.create({ data: { grupo_id: grupoId, requested_by: dono.id }, select: { id: true } });
        await expect(CnpjConsultaService.consultarParaAutorizacao(req.id)).rejects.toMatchObject({ statusCode: 400 });
        await prisma.grupo.update({ where: { id: grupoId }, data: { cnpj: CNPJ_MEI, razao_social: 'Maria da Silva', mei: true } });
        stubFetch(() => ({ ok: true, status: 200, body: RECEITA_MEI }));
        const r = await CnpjConsultaService.consultarParaAutorizacao(req.id);
        expect(r.consulta.razao_social).toBe(`MARIA DA SILVA ${CPF}`);
        expect(r.digitado).toEqual({ razao_social: 'Maria da Silva', mei: true });
        expect(r.conferencias).toEqual({ situacao_ativa: true, razao_social_confere: true, mei_confere: true, mei_cpf_bate: true, solicitante_no_qsa: null });
        await expect(CnpjConsultaService.consultarParaAutorizacao(randomUUID())).rejects.toMatchObject({ statusCode: 404 });
    });
});

// Preenchimento do cadastro fiscal (2026-11-27): quem digita o próprio CNPJ
// recebe o nome da Receita SEM o CPF embutido do MEI, e só o mínimo.
describe('CnpjConsultaService.paraPreenchimento', () => {
    it('razaoSocialSemCpf tira o CPF embutido e deixa o resto', () => {
        expect(razaoSocialSemCpf(`MARIA DA SILVA ${CPF}`)).toBe('MARIA DA SILVA');
        expect(razaoSocialSemCpf(`${CPF} MARIA DA SILVA`)).toBe('MARIA DA SILVA');
        expect(razaoSocialSemCpf('12.345.678 MARIA DA SILVA')).toBe('12.345.678 MARIA DA SILVA');
        expect(razaoSocialSemCpf('COOPERATIVA DO VALE LTDA')).toBe('COOPERATIVA DO VALE LTDA');
        expect(razaoSocialSemCpf(CPF)).toBeNull();
        expect(razaoSocialSemCpf(null)).toBeNull();
    });

    it('MEI: devolve nome sem CPF, MEI e situação — e nada além disso', async () => {
        stubFetch(() => ({ ok: true, status: 200, body: RECEITA_MEI }));
        const r = await CnpjConsultaService.paraPreenchimento('11.222.333/0001-81');
        expect(r).toEqual({ razao_social: 'MARIA DA SILVA', mei: true, situacao: 'ATIVA', situacao_ativa: true, fonte: expect.any(String) });
        expect(JSON.stringify(r)).not.toContain(CPF);
    });

    it('empresa baixada: situação não ativa; dígito verificador errado → 400 sem bater na rede', async () => {
        stubFetch(() => ({ ok: true, status: 200, body: RECEITA_EMPRESA }));
        const r = await CnpjConsultaService.paraPreenchimento(CNPJ_EMPRESA);
        expect(r).toMatchObject({ razao_social: RECEITA_EMPRESA.razao_social, mei: false, situacao: 'BAIXADA', situacao_ativa: false });
        expect(r).not.toHaveProperty('qsa');
        let chamadas = 0;
        stubFetch(() => { chamadas++; return { ok: true, status: 200, body: RECEITA_EMPRESA }; });
        await expect(CnpjConsultaService.paraPreenchimento('11222333000180')).rejects.toMatchObject({ statusCode: 400 });
        expect(chamadas).toBe(0);
    });
});
