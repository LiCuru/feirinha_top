import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { ligarMelhorEnvioDeTeste, desligarMelhorEnvioDeTeste, conectarMelhorEnvioDeTeste, desconectarMelhorEnvioDeTeste, cotacaoFixaDoMelhorEnvio } from '../helpers/melhorEnvioDeTeste';
import { FiscalService } from '../../src/services/fiscal/fiscalService';
import { VendedorAutorizacaoService } from '../../src/services/marketplace/vendedorAutorizacaoService';
import { GrupoVendedorAutorizacaoService } from '../../src/services/marketplace/grupoVendedorAutorizacaoService';
import { ProdutoVendaService } from '../../src/services/marketplace/produtoVendaService';
import { UserProfileService } from '../../src/services/user/userProfileService';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoWhatsappService } from '../../src/services/grupo/grupoWhatsappService';
import { IdentidadeService } from '../../src/services/user/identidadeService';
import { documentoExibicao } from '../../src/services/fiscal/documentos';

// ── About this suite ─────────────────────────────────────────────────────────
// Cadastro fiscal ("qual destes você tem?") — etapa 3 da sprint fiscal:
// atualizar o cadastro nos 4 perfis, histórico append-only, unicidade de
// CNPJ, grace por env, os 4 gates (ligados localmente via
// FISCAL_EXIGIR_CADASTRO), Correios com informal → 403 e DTO público
// mascarado (nunca CPF cru). O global deixa o gate DESLIGADO.

const CPF_VALIDO = '52998224725';
const CNPJ_OK = '11.222.333/0001-81';
const CNPJ_OK_2 = '11.444.777/0001-61';
const IE_PR_OK = '123.45678-50';
const MUNICIPIO = { localidade: 'Curitiba', uf: 'PR', ibge_code: '4106902' };

let u: any; // vendedor
let ator: any; // moderador / outro
let grupoId: string;

async function criarEndereco(userId: string) {
    const e = await prisma.endereco.create({ data: { cep: '80010-000', ...MUNICIPIO, created_by: userId }, select: { id: true } });
    await prisma.usuarioEndereco.create({ data: { usuario_id: userId, endereco_id: e.id, modified_by: userId, modification_type: 'CREATE' } });
    return e.id;
}

async function novaImagem(userId: string) {
    const img = await prisma.imagem.create({ data: { imagem_url: `https://cdn.example.com/${randomUUID()}.jpg`, uploaded_by: userId }, select: { id: true } });
    return img.id;
}

async function withEnv(vars: Record<string, string | undefined>, fn: () => Promise<void>) {
    const prev: Record<string, string | undefined> = {};
    for (const k of Object.keys(vars)) { prev[k] = process.env[k]; if (vars[k] === undefined) delete process.env[k]; else process.env[k] = vars[k]; }
    try { await fn(); } finally {
        for (const k of Object.keys(vars)) { if (prev[k] === undefined) delete process.env[k]; else process.env[k] = prev[k]; }
    }
}

async function resetFiscal(userId: string) {
    await prisma.usuario.update({ where: { id: userId }, data: { cnpj: null, razao_social: null, mei: null, inscricao_estadual: null, inscricao_estadual_uf: null, perfil_fiscal: 'nao_contribuinte', perfil_fiscal_em: null, pix_key: null, envio_correios: false } });
    await prisma.cadastroFiscalHistorico.deleteMany({ where: { usuario_id: userId } });
}

beforeAll(async () => {
    u = await createUserWithPassword({ email: `fisc-${randomUUID()}@example.com`, senha: 'Senha123!' });
    ator = await createUserWithPassword({ email: `fisc-ator-${randomUUID()}@example.com`, senha: 'Senha123!' });
    await prisma.usuario.update({ where: { id: u.id }, data: { cpf: CPF_VALIDO, retirada_local: true } });
    await criarEndereco(u.id);
    // Pedir venda pelo grupo exige identidade aprovada (2026-10-26).
    await IdentidadeService.enviar(u.id, await novaImagem(u.id));
    const ident = await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: u.id }, select: { id: true } });
    await IdentidadeService.aprovar(ident.id, ator.id);
    const g = await GrupoService.create(u.id, { nome: 'Grupo Fiscal', repasse_ciclo: 'semanal', repasse_dia: 5 });
    grupoId = g.id;
});

afterAll(async () => {
    await prisma.produtoVenda.deleteMany({ where: { usuario_vendedor_id: u.id } });
    await prisma.produtoUnidade.deleteMany({ where: { created_by: u.id } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: u.id } });
    await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: u.id } });
    await prisma.grupo.deleteMany({ where: { created_by: u.id } });
    await prisma.usuarioEndereco.deleteMany({ where: { usuario_id: u.id } });
    await prisma.endereco.deleteMany({ where: { created_by: u.id } });
    await prisma.usuario.deleteMany({ where: { id: { in: [u.id, ator.id] } } });
});

beforeEach(async () => {
    await resetFiscal(u.id);
    await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: u.id } });
    await prisma.grupoVendedorAutorizacao.deleteMany({ where: { grupo_id: grupoId } });
    await prisma.grupo.update({ where: { id: grupoId }, data: { cnpj: null, razao_social: null, mei: null, perfil_fiscal: 'nao_contribuinte', perfil_fiscal_em: null, pix_key: null, envio_correios: false } });
});

describe('FiscalService.atualizarCadastro — 4 perfis + histórico', () => {
    // D161 (2026-12-20): não se vende mais só com CPF.
    it('nenhum documento (só CPF) é recusado e nada é gravado; a primeira resposta válida entra no histórico', async () => {
        await expect(FiscalService.atualizarCadastro({ usuarioId: u.id }, {}, u.id, '10.0.0.1')).rejects.toThrow(/MEI, CNPJ ou Inscrição Estadual/);
        expect(await prisma.cadastroFiscalHistorico.count({ where: { usuario_id: u.id } })).toBe(0);
        expect((await FiscalService.getCadastro({ usuarioId: u.id })).respondido).toBe(false);
        // Cadastro antigo, gravado como "só CPF" antes da regra: conta como não respondido.
        await prisma.usuario.update({ where: { id: u.id }, data: { perfil_fiscal: 'nao_contribuinte', perfil_fiscal_em: new Date() } });
        expect((await FiscalService.getCadastro({ usuarioId: u.id })).respondido).toBe(false);
        await withEnv({ FISCAL_EXIGIR_CADASTRO: 'true' }, async () => {
            await expect(FiscalService.exigirCadastro({ usuarioId: u.id })).rejects.toThrow(/cadastro fiscal/i);
        });

        const out = await FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK, razaoSocial: 'Maria MEI', mei: true }, u.id, '10.0.0.1');
        expect(out.perfil_fiscal).toBe('mei_dispensado_pf');
        expect(out.respondido).toBe(true);
        const h = await prisma.cadastroFiscalHistorico.findMany({ where: { usuario_id: u.id } });
        expect(h).toHaveLength(1);
        expect(h[0].para_perfil).toBe('mei_dispensado_pf');
        expect(h[0].ip).toBe('10.0.0.1');
        expect(h[0].alterado_por).toBe(u.id);
    });

    it('CNPJ + MEI → mei_dispensado_pf; CNPJ sem MEI → obrigado_sempre; IE → produtor_ie', async () => {
        let out = await FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK, razaoSocial: 'Maria MEI', mei: true }, u.id);
        expect(out.perfil_fiscal).toBe('mei_dispensado_pf');
        expect(out.cnpj).toBe(CNPJ_OK);
        out = await FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK, razaoSocial: 'Coop', mei: false }, u.id);
        expect(out.perfil_fiscal).toBe('obrigado_sempre');
        out = await FiscalService.atualizarCadastro({ usuarioId: u.id }, { inscricaoEstadual: IE_PR_OK, inscricaoEstadualUf: 'pr' }, u.id);
        expect(out.perfil_fiscal).toBe('produtor_ie');
        expect(out.inscricao_estadual).toBe('1234567850');
        expect(out.inscricao_estadual_uf).toBe('PR');
        expect(out.cnpj).toBeNull(); // substituiu
        const h = await prisma.cadastroFiscalHistorico.findMany({ where: { usuario_id: u.id }, orderBy: { criado_em: 'asc' } });
        expect(h.map((x) => x.para_perfil)).toEqual(['mei_dispensado_pf', 'obrigado_sempre', 'produtor_ie']);
        expect(h[1].de_perfil).toBe('mei_dispensado_pf');
        expect((h[0].snapshot as any).cnpj).toBe('11222333000181');
    });

    it('valida: CNPJ inválido, razão social obrigatória, IE sem UF', async () => {
        await expect(FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: '11222333000182', razaoSocial: 'x' }, u.id)).rejects.toThrow(/CNPJ inválido/);
        await expect(FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK }, u.id)).rejects.toThrow(/razão social/);
        await expect(FiscalService.atualizarCadastro({ usuarioId: u.id }, { inscricaoEstadual: IE_PR_OK }, u.id)).rejects.toThrow(/UF/);
        expect(await prisma.cadastroFiscalHistorico.count({ where: { usuario_id: u.id } })).toBe(0);
    });

    it('CNPJ duplicado em outra conta → erro legível', async () => {
        await FiscalService.atualizarCadastro({ usuarioId: ator.id }, { cnpj: CNPJ_OK_2, razaoSocial: 'Outra', mei: false }, ator.id);
        try {
            await expect(FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK_2, razaoSocial: 'Minha', mei: false }, u.id))
                .rejects.toThrow(/já cadastrado em outra conta/);
        } finally {
            await resetFiscal(ator.id);
        }
    });

    it('grupo: grava no grupo e no histórico com grupo_id', async () => {
        const out = await FiscalService.atualizarCadastro({ grupoId }, { cnpj: CNPJ_OK, razaoSocial: 'Assoc. Feira', mei: false }, u.id);
        expect(out.perfil_fiscal).toBe('obrigado_sempre');
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { cnpj: true, perfil_fiscal_em: true } });
        expect(g?.cnpj).toBe('11222333000181');
        expect(g?.perfil_fiscal_em).not.toBeNull();
        const h = await prisma.cadastroFiscalHistorico.findFirst({ where: { grupo_id: grupoId } });
        expect(h?.usuario_id).toBeNull();
        await prisma.cadastroFiscalHistorico.deleteMany({ where: { grupo_id: grupoId } });
    });

    it('getCadastro mascara a IE para quem não é o dono', async () => {
        await FiscalService.atualizarCadastro({ usuarioId: u.id }, { inscricaoEstadual: IE_PR_OK, inscricaoEstadualUf: 'PR' }, u.id);
        const m = await FiscalService.getCadastro({ usuarioId: u.id });
        expect(m.inscricao_estadual).toBe('******7850');
        const c = await FiscalService.getCadastro({ usuarioId: u.id }, { cru: true });
        expect(c.inscricao_estadual).toBe('1234567850');
    });
});

describe('FiscalService.exigirCadastro — gate, kill-switch e grace', () => {
    it('gate desligado passa sem cadastro; ligado lança', async () => {
        await withEnv({ FISCAL_EXIGIR_CADASTRO: 'false' }, async () => {
            await expect(FiscalService.exigirCadastro({ usuarioId: u.id })).resolves.toBeUndefined();
        });
        await withEnv({ FISCAL_EXIGIR_CADASTRO: 'true' }, async () => {
            await expect(FiscalService.exigirCadastro({ usuarioId: u.id })).rejects.toThrow(/cadastro fiscal/i);
            await FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK, razaoSocial: 'Maria MEI', mei: true }, u.id);
            await expect(FiscalService.exigirCadastro({ usuarioId: u.id })).resolves.toBeUndefined();
        });
    });

    it('grace: vendedor aprovado antes da data passa até a data; depois não', async () => {
        const doc = await novaImagem(u.id);
        const req = await VendedorAutorizacaoService.request(u.id, { documentos: [{ imagem_id: doc }] });
        await prisma.vendedorContato.create({ data: { usuario_id: u.id, tipo: 'conversa', feito_em: new Date('2026-12-01T00:00:00.000Z'), registrado_por: ator.id } }); // D132: sem conversa registrada não aprova
        await VendedorAutorizacaoService.approve(req.id, ator.id);
        // Dois dias para cada lado: toISOString é UTC e, à noite no Brasil, "ontem"
        // em UTC ainda é hoje em -03 (o grace vale até 23:59 -03 da data).
        const amanha = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
        const ontem = new Date(Date.now() - 2 * 86400000).toISOString().slice(0, 10);
        await withEnv({ FISCAL_EXIGIR_CADASTRO: 'true', FISCAL_GRACE_ATE: amanha }, async () => {
            await expect(FiscalService.exigirCadastro({ usuarioId: u.id })).resolves.toBeUndefined();
        });
        await withEnv({ FISCAL_EXIGIR_CADASTRO: 'true', FISCAL_GRACE_ATE: ontem }, async () => {
            await expect(FiscalService.exigirCadastro({ usuarioId: u.id })).rejects.toThrow(/cadastro fiscal/i);
        });
        // Sem autorização aprovada o grace não vale.
        await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: u.id } });
        await withEnv({ FISCAL_EXIGIR_CADASTRO: 'true', FISCAL_GRACE_ATE: amanha }, async () => {
            await expect(FiscalService.exigirCadastro({ usuarioId: u.id })).rejects.toThrow(/cadastro fiscal/i);
        });
    });
});

describe('Os 4 gates (ligados localmente)', () => {
    it('(1) pedir autorização de vendedor exige cadastro; grupo idem', async () => {
        await withEnv({ FISCAL_EXIGIR_CADASTRO: 'true' }, async () => {
            const doc = await novaImagem(u.id);
            await expect(VendedorAutorizacaoService.request(u.id, { documentos: [{ imagem_id: doc }] })).rejects.toThrow(/cadastro fiscal/i);
            await expect(GrupoVendedorAutorizacaoService.request(grupoId, u.id)).rejects.toThrow(/cadastro fiscal do grupo/i);
            await FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK, razaoSocial: 'Maria MEI', mei: true }, u.id);
            await FiscalService.atualizarCadastro({ grupoId }, { cnpj: CNPJ_OK, razaoSocial: 'Grupo MEI', mei: true }, u.id);
            const r = await VendedorAutorizacaoService.request(u.id, { documentos: [{ imagem_id: doc }] });
            expect(r.status).toBe('pendente');
            expect((r as any).fiscal.perfil_fiscal).toBe('mei_dispensado_pf');
            expect((r as any).fiscal.documento_exibicao).toMatch(/^CNPJ /);
            await GrupoWhatsappService.add(u.id, grupoId, '13999990000', true);
            const rg = await GrupoVendedorAutorizacaoService.request(grupoId, u.id);
            expect(rg.status).toBe('pendente');
        });
    });

    it('(2) publicar anúncio exige cadastro do dono da venda', async () => {
        await withEnv({ FISCAL_EXIGIR_CADASTRO: 'true', MARKETPLACE_EXIGIR_VENDEDOR_APROVADO: 'false' }, async () => {
            const input = { titulo: 'Tomate', unidades_tipo: [{ unidade: 'kg', quantidade_por_unidade: 1, preco: 5, quantidade_inicial: 1 }] } as any;
            await expect(ProdutoVendaService.create(u.id, input)).rejects.toThrow(/cadastro fiscal/i);
            await FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK, razaoSocial: 'Maria MEI', mei: true }, u.id);
            const p = await ProdutoVendaService.create(u.id, input);
            expect((p as any).id).toBeTruthy();
        });
    });

    it('(3) chave Pix exige cadastro (usuário e grupo)', async () => {
        await withEnv({ FISCAL_EXIGIR_CADASTRO: 'true' }, async () => {
            await expect(UserProfileService.updateRecebimento(u.id, { pix_key: 'a@b.com', pix_key_type: 'email' })).rejects.toThrow(/cadastro fiscal/i);
            await expect(GrupoService.update(grupoId, u.id, { pix_key: 'a@b.com', pix_key_type: 'email' })).rejects.toThrow(/cadastro fiscal/i);
            await FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK, razaoSocial: 'Maria MEI', mei: true }, u.id);
            await FiscalService.atualizarCadastro({ grupoId }, { cnpj: CNPJ_OK, razaoSocial: 'Grupo MEI', mei: true }, u.id);
            const r = await UserProfileService.updateRecebimento(u.id, { pix_key: 'a@b.com', pix_key_type: 'email' });
            expect(r.pix_key).toBe('a@b.com');
            const g = await GrupoService.update(grupoId, u.id, { pix_key: 'a@b.com', pix_key_type: 'email' });
            expect(g.pix_key).toBe('a@b.com');
            // limpar a chave não exige nada
            await resetFiscal(u.id);
            await expect(UserProfileService.updateRecebimento(u.id, { pix_key: '' })).resolves.toBeTruthy();
        });
    });

    it('(4) despacho exige o cadastro respondido (MEI, CNPJ ou IE; só CPF não vale, D161)', async () => {
        // D117: ligar o despacho exige também a conta do Melhor Envio (coberto
        // em melhorEnvio.test.ts); aqui ela já está conectada, para o teste
        // olhar só o portão fiscal.
        ligarMelhorEnvioDeTeste();
        await conectarMelhorEnvioDeTeste({ usuarioId: u.id }, u.id);
        await conectarMelhorEnvioDeTeste({ grupoId }, u.id);
        await withEnv({ FISCAL_EXIGIR_CADASTRO: 'true' }, async () => {
            await expect(UserProfileService.updateEntrega(u.id, { envio_correios: true })).rejects.toThrow(/cadastro fiscal/i);
            // D161: "só CPF" não é mais resposta; o despacho continua recusado.
            await expect(FiscalService.atualizarCadastro({ usuarioId: u.id }, {}, u.id)).rejects.toThrow(/só com o CPF/);
            await expect(UserProfileService.updateEntrega(u.id, { envio_correios: true })).rejects.toThrow(/cadastro fiscal/i);
            await FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK, razaoSocial: 'Maria MEI', mei: true }, u.id);
            const r = await UserProfileService.updateEntrega(u.id, { envio_correios: true });
            expect(r.envio_correios).toBe(true);
            // desligar nunca exige
            await resetFiscal(u.id);
            await expect(UserProfileService.updateEntrega(u.id, { envio_correios: false })).resolves.toBeTruthy();
            // grupo
            await expect(GrupoService.update(grupoId, u.id, { envio_correios: true })).rejects.toThrow(/cadastro fiscal/i);
            await FiscalService.atualizarCadastro({ grupoId }, { cnpj: CNPJ_OK, razaoSocial: 'Grupo MEI', mei: true }, u.id);
            const g = await GrupoService.update(grupoId, u.id, { envio_correios: true });
            expect((g as any).envio_correios).toBe(true);
            // Sem a conta do grupo, a mesma chave é recusada.
            await GrupoService.update(grupoId, u.id, { envio_correios: false });
            await desconectarMelhorEnvioDeTeste({ grupoId });
            await expect(GrupoService.update(grupoId, u.id, { envio_correios: true })).rejects.toThrow(/Melhor Envio/);
        });
        await desconectarMelhorEnvioDeTeste({ usuarioId: u.id });
        desligarMelhorEnvioDeTeste();
    });
});

describe('DTO público — documento_exibicao sem CPF', () => {
    it('produto expõe CNPJ de empresa; CPF e CNPJ de MEI nunca (2026-10-31)', async () => {
        await withEnv({ MARKETPLACE_EXIGIR_VENDEDOR_APROVADO: 'false' }, async () => {
            const p: any = await ProdutoVendaService.create(u.id, { titulo: 'Alface', unidades_tipo: [{ unidade: 'unidade', quantidade_por_unidade: 1, preco: 3, quantidade_inicial: 2 }] } as any);
            let dto: any = await ProdutoVendaService.getById(p.id, null);
            expect(dto.vendedor_fiscal.documento_exibicao).toBeNull();
            expect(JSON.stringify(dto)).not.toContain('982.247');
            expect(dto.vendedor_fiscal.municipio).toBe('Curitiba - PR');
            expect(JSON.stringify(dto)).not.toContain(CPF_VALIDO);
            // MEI é pessoa física: o CNPJ dela também fica fora da vitrine.
            await FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK, razaoSocial: 'Maria MEI', mei: true }, u.id);
            dto = await ProdutoVendaService.getById(p.id, null);
            expect(dto.vendedor_fiscal.documento_exibicao).toBeNull();
            expect(dto.vendedor_fiscal.perfil_fiscal).toBe('mei_dispensado_pf');
            expect(JSON.stringify(dto)).not.toContain(CNPJ_OK);
            expect(JSON.stringify(dto)).not.toContain(CPF_VALIDO);
            // A moderação continua vendo o CNPJ da MEI.
            expect((await FiscalService.resumoModeracao(u.id)).documento_exibicao).toBe(`CNPJ ${CNPJ_OK}`);
            // Empresa (não MEI): CNPJ inteiro no card.
            await FiscalService.atualizarCadastro({ usuarioId: u.id }, { cnpj: CNPJ_OK, razaoSocial: 'Maria Ltda', mei: false }, u.id);
            dto = await ProdutoVendaService.getById(p.id, null);
            expect(dto.vendedor_fiscal.documento_exibicao).toBe(`CNPJ ${CNPJ_OK}`);
            expect(dto.vendedor_fiscal.perfil_fiscal).toBe('obrigado_sempre');
        });
    });
});

describe('documentoExibicao — o documento de quem vendeu, no pedido', () => {
    it('CNPJ inteiro, CPF mascarado, vazio → null', () => {
        expect(documentoExibicao(CPF_VALIDO)).toBe('CPF ***.982.247-**');
        expect(documentoExibicao(CNPJ_OK.replace(/\D/g, ''))).toBe(`CNPJ ${CNPJ_OK}`);
        expect(documentoExibicao(null)).toBeNull();
        expect(documentoExibicao('123')).toBeNull();
    });
});

describe('CPF único entre perfis (uq_usuario_cpf + checagem amigável)', () => {
    // Outro CPF válido (DV correto), diferente do CPF_VALIDO usado acima.
    const CPF_OUTRO = '11144477735';
    let u2: any;
    beforeAll(async () => {
        u2 = await createUserWithPassword({ email: `fiscal-cpf2-${Date.now()}@example.com`, senha: 'Senha123!', cpf: false });
    });
    afterAll(async () => {
        await prisma.usuario.deleteMany({ where: { id: u2.id } });
    });

    it('segundo perfil com o MESMO CPF → recusa que se entende; outro CPF passa; o próprio dono regrava o seu', async () => {
        // `u` já está com CPF_VALIDO (beforeEach global).
        await expect(UserProfileService.updateRecebimento(u2.id, { cpf: CPF_VALIDO }))
            .rejects.toThrow(/CPF já cadastrado em outra conta/);
        // Nada foi gravado no perfil de u2.
        const depois = await prisma.usuario.findUnique({ where: { id: u2.id }, select: { cpf: true } });
        expect(depois?.cpf).toBeNull();
        // CPF diferente entra normalmente (formatado → dígitos).
        const ok = await UserProfileService.updateRecebimento(u2.id, { cpf: '111.444.777-35' });
        expect(ok.cpf).toBe(CPF_OUTRO);
        // O próprio dono pode reenviar o MESMO CPF (não conflita consigo).
        const proprio = await UserProfileService.updateRecebimento(u.id, { cpf: CPF_VALIDO });
        expect(proprio.cpf).toBe(CPF_VALIDO);
        // Limpar libera o documento para outra conta.
        await UserProfileService.updateRecebimento(u2.id, { cpf: '' });
        expect((await prisma.usuario.findUnique({ where: { id: u2.id }, select: { cpf: true } }))?.cpf).toBeNull();
    });
});
