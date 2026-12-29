import { describe, it, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoAuthService } from '../../src/services/grupo/grupoAuthService';
import { UserProfileService } from '../../src/services/user/userProfileService';
import { setEmailTwoFactorEnabled } from '../../src/services/auth/twoFactorHistoryService';
import bcrypt from 'bcrypt';
import {
    doisFatoresPerfil as P2, doisFatoresGrupo as G2, mudou, preenchido, doisFatoresExigidos,
    confirmarAntes, exigirSenhaPara, ligarDoisFatoresAoConcluir, soQuemVende,
} from '../../src/middleware/doisFatoresParaAlterar';
import { confirmar, esquecerTodasAsConfirmacoes, estaConfirmada } from '../../src/services/security/confirmacaoEmDuasEtapas';
import { esquecerErrosDeSenha } from '../../src/services/security/confirmacaoDeSenha';
import { getTwoFactorEnabled, getEmailTwoFactorEnabled } from '../../src/services/auth/twoFactorHistoryService';
import { cadastrarSenha } from '../../src/controllers/confirmacao.controllers';
import { PasswordService } from '../../src/services/auth/passwordService';
import { problemasDeConfiguracao } from '../../src/utils/configGuard';
import { readFileSync } from 'fs';
import { join } from 'path';

/**
 * D165 (2026-12-25): alterar o que já está preenchido nas configurações do
 * perfil ou do grupo exige 2FA cadastrado; preencher pela primeira vez não.
 * E a chave Pix do grupo passa a ser de `financeiro / gerenciar`.
 */
type Passo = { passou: boolean; status: number; code?: string; error?: string; confirmacao?: any };
/** Cada conta tem a sua sessão de mentira: a confirmação vale para a sessão. */
const sessaoDe = (usuarioId: string) => `sessao-${usuarioId}`;
async function rodar(mw: any, usuarioId: string, body: any = {}, params: any = {}): Promise<Passo> {
    const saida: Passo = { passou: false, status: 200 };
    const res: any = { status(n: number) { saida.status = n; return this; }, json(b: any) { saida.code = b?.code; saida.error = b?.error; saida.confirmacao = b?.confirmacao; return this; } };
    await mw({ user: { id: usuarioId }, sessionId: sessaoDe(usuarioId), body, params } as any, res, () => { saida.passou = true; });
    return saida;
}
/** Põe no banco um código de e-mail conhecido (o de verdade só existe no e-mail). */
async function codigoPorEmail(usuarioId: string, codigo = '123456'): Promise<string> {
    await prisma.twoFactorEmailOtp.updateMany({ where: { usuario_id: usuarioId, used_at: null }, data: { used_at: new Date() } });
    await prisma.twoFactorEmailOtp.create({ data: { usuario_id: usuarioId, code_hash: await bcrypt.hash(codigo, 4), expires_at: new Date(Date.now() + 600_000) } });
    return codigo;
}
/** A pessoa digitou o código do e-mail (e a senha, se pedida): a sessão fica confirmada. */
async function confirmarSessao(usuarioId: string, senha: string | null = null, soEmail = false) {
    return confirmar(sessaoDe(usuarioId), usuarioId, { metodo: 'email', codigo: await codigoPorEmail(usuarioId), senha, soEmail });
}
const EMAIL = (l: string) => `test-2fa-alterar-${l}-${randomUUID()}@example.com`;

describe('2FA para alterar o que já está preenchido (D165)', () => {
    let sem: string; let com: string; let financeira: string; let comum: string;
    let grupoId: string;

    beforeAll(async () => {
        const novo = async (l: string) => (await createUserWithPassword({ email: EMAIL(l), senha: 'Senha123!', email_validado: true })).id as string;
        [sem, com, financeira, comum] = [await novo('sem'), await novo('com'), await novo('fin'), await novo('comum')];
        await setEmailTwoFactorEnabled(com, true, com);
        grupoId = (await GrupoService.create(sem, { nome: 'Grupo do 2FA', repasse_ciclo: 'semanal', repasse_dia: 5 })).id;
        const dar = async (usuarioId: string, funcionalidade: string) => {
            const ids = (await GrupoAuthService.resolvePair(funcionalidade, 'gerenciar'))!;
            await prisma.grupoUsuarioFuncionalidadeAcesso.create({
                data: { grupo_id: grupoId, usuario_id: usuarioId, funcionalidade_id: ids.funcionalidadeId, acesso_id: ids.acessoId, granted_by: sem, accepted_at: new Date() },
            });
        };
        await dar(financeira, 'financeiro');
        await dar(comum, 'produtos');
        await dar(com, 'perfil');
    });

    // Por padrão a conta COM 2FA já confirmou com o código nesta sessão; os
    // testes da confirmação em si começam esquecendo isso.
    beforeEach(async () => {
        process.env.DOIS_FATORES_EXIGIR = 'true';
        esquecerTodasAsConfirmacoes();
        esquecerErrosDeSenha();
        await confirmarSessao(com);
    });

    afterAll(async () => {
        process.env.DOIS_FATORES_EXIGIR = 'false';
        const ids = [sem, com, financeira, comum];
        await prisma.grupoUsuarioFuncionalidadeAcesso.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoWhatsapp.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoBio.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoCommission.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoNome.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupoPessoa.deleteMany({ where: { grupo_id: grupoId } }).catch(() => {});
        await prisma.grupo.deleteMany({ where: { id: grupoId } }).catch(() => {});
        await prisma.twoFactorEmailOtp.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuarioBio.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuarioNome.deleteMany({ where: { usuario_id: { in: ids } } }).catch(() => {});
        await prisma.usuario.deleteMany({ where: { id: { in: ids } } }).catch(() => {});
    });

    it('"preenchido" e "mudou": vazio não é alteração, igual não é alteração', () => {
        for (const v of [null, undefined, '', '   ', [], false]) expect(preenchido(v)).toBe(false);
        for (const v of ['a', 0, 12.5, true, ['x']]) expect(preenchido(v)).toBe(true);
        expect(mudou(null, 'novo')).toBe(false);
        expect(mudou('', 'novo')).toBe(false);
        expect(mudou('igual', ' igual ')).toBe(false);
        expect(mudou('12.50', 12.5)).toBe(false);
        expect(mudou('antigo', 'novo')).toBe(true);
        expect(mudou('antigo', null)).toBe(true); // apagar o que existe é alterar
        expect(mudou(true, false)).toBe(true);
        expect(mudou(false, true)).toBe(false);
    });

    it('pessoa que vende: mudar o nome pede 2FA ligado; salvar igual não; descrição, foto, horários e entrega não têm portão (D167)', async () => {
        const nomeAtual = (await prisma.usuarioNome.findFirst({ where: { usuario_id: sem }, orderBy: { timestamp: 'desc' } }))!.nome;
        expect((await rodar(P2.nome, sem, { nome: nomeAtual })).passou).toBe(true); // salvar igual
        const r = await rodar(P2.nome, sem, { nome: 'Outro Nome' }); // `sem` criou um grupo: é "quem vende"
        expect(r).toMatchObject({ passou: false, status: 403, code: 'DOIS_FATORES_EXIGIDO' });
        expect(r.error).toMatch(/verificação em duas etapas/);
        expect((await rodar(P2.nome, com, { nome: 'Outro Nome' })).passou).toBe(true);
        for (const sumiu of ['bio', 'horarios', 'entrega', 'avatar', 'recebimento']) expect((P2 as any)[sumiu]).toBeUndefined();
        for (const sumiu of ['bio', 'horarios', 'logo', 'logoApagar']) expect((G2 as any)[sumiu]).toBeUndefined();
    });

    it('quem só compra e não tem 2FA não é barrada: confirma com o código mandado ao e-mail (D167)', async () => {
        const pede = await rodar(P2.nome, comum, { nome: 'Nome Novo da Compradora' });
        expect(pede).toMatchObject({ passou: false, status: 403, code: 'CONFIRMACAO_EXIGIDA' });
        expect(pede.confirmacao).toMatchObject({ metodos: ['email'], pede_senha: false });
        await confirmarSessao(comum);
        expect((await rodar(P2.nome, comum, { nome: 'Nome Novo da Compradora' })).passou).toBe(true);
        expect((await rodar(P2.whatsapp, comum)).passou).toBe(true);
        // No GRUPO a regra não afrouxa: sem 2FA ligado, não altera.
        expect((await rodar(G2.nome, comum, { nome: 'Outro nome' }, { grupoId })).code).toBe('DOIS_FATORES_EXIGIDO');
    });

    it('pessoa: cadastrar, trocar e apagar a chave Pix pedem código E senha na mesma janela; a mesma chave escrita de outro jeito não', async () => {
        const primeira = await rodar(P2.pix, sem, { pix_key: '11999990000', pix_key_type: 'telefone' });
        expect(primeira.code).toBe('DOIS_FATORES_EXIGIDO');
        expect(primeira.error).not.toMatch(/primeira vez/);
        expect((await rodar(P2.pix, sem, {})).passou).toBe(true); // o pedido não fala de Pix
        await prisma.usuario.update({ where: { id: sem }, data: { pix_key: '+5511999990000', pix_key_type: 'telefone' } });
        expect((await rodar(P2.pix, sem, { pix_key: '(11) 99999-0000' })).passou).toBe(true);
        expect((await rodar(P2.pix, sem, { pix_key: '11988887777' })).code).toBe('DOIS_FATORES_EXIGIDO');
        expect((await rodar(P2.pix, sem, { pix_key: null })).code).toBe('DOIS_FATORES_EXIGIDO');
        expect((await rodar(P2.pix, sem, { pix_key_type: 'email' })).code).toBe('DOIS_FATORES_EXIGIDO');
        // Quem tem 2FA e confirmou só com o código: falta a senha.
        await prisma.usuario.update({ where: { id: com }, data: { pix_key: 'antiga@pix.example', pix_key_type: 'email' } });
        const falta = await rodar(P2.pix, com, { pix_key: 'nova@pix.example' });
        expect(falta.code).toBe('CONFIRMACAO_EXIGIDA');
        expect(falta.confirmacao.pede_senha).toBe(true);
        await confirmarSessao(com, 'Senha123!');
        expect((await rodar(P2.pix, com, { pix_key: 'nova@pix.example' })).passou).toBe(true);
        // Com a senha conferida na confirmação, o serviço não a pede de novo; sem isso, pede.
        await expect(UserProfileService.updateRecebimento(com, { pix_key: 'nova@pix.example' })).rejects.toThrow(/confirme a sua senha/);
        await UserProfileService.updateRecebimento(com, { pix_key: 'nova@pix.example', senhaConfirmada: true });
        expect((await prisma.usuario.findUnique({ where: { id: com }, select: { pix_key: true } }))?.pix_key).toBe('nova@pix.example');
        // CPF: o primeiro é livre (quem compra usa a mesma rota); trocar pede código e senha.
        expect((await rodar(P2.cpf, com, {})).passou).toBe(true);
        esquecerTodasAsConfirmacoes();
        await prisma.usuario.update({ where: { id: com }, data: { cpf: null } });
        expect((await rodar(P2.cpf, com, { cpf: '52998224725' })).passou).toBe(true);
        await prisma.usuario.update({ where: { id: com }, data: { cpf: '52998224725' } });
        expect((await rodar(P2.cpf, com, { cpf: '11144477735' })).confirmacao).toMatchObject({ pede_senha: true });
        await prisma.usuario.update({ where: { id: com }, data: { cpf: null } });
    });

    it('pessoa: o primeiro WhatsApp é livre; o segundo, apagar e mudar "público" pedem 2FA', async () => {
        await prisma.usuarioWhatsapp.deleteMany({ where: { usuario_id: sem } }); // o ajudante dos testes já cria um
        expect((await rodar(P2.whatsappNovo, sem, { whatsapp_number: '+5511999990000' })).passou).toBe(true);
        await prisma.usuarioWhatsapp.create({ data: { usuario_id: sem, whatsapp_number: '+5511999990000', added_by: sem } });
        expect((await rodar(P2.whatsappNovo, sem, { whatsapp_number: '+5511988887777' })).code).toBe('DOIS_FATORES_EXIGIDO');
        expect((await rodar(P2.whatsapp, sem)).code).toBe('DOIS_FATORES_EXIGIDO');
        expect((await rodar(P2.whatsapp, com)).passou).toBe(true);
    });

    it('grupo: o nome sempre existe, então mudá-lo pede 2FA; a primeira descrição e o primeiro WhatsApp não', async () => {
        const p = { grupoId };
        expect((await rodar(G2.nome, sem, { nome: 'Grupo do 2FA' }, p)).passou).toBe(true); // igual
        expect((await rodar(G2.nome, sem, { nome: 'Outro nome' }, p)).code).toBe('DOIS_FATORES_EXIGIDO');
        expect((await rodar(G2.nome, com, { nome: 'Outro nome' }, p)).passou).toBe(true);
        expect((await rodar(G2.whatsappNovo, sem, {}, p)).passou).toBe(true);
        expect((await rodar(G2.endereco, sem, {}, p)).code).toBe('DOIS_FATORES_EXIGIDO'); // apagar/"público"/principal
    });

    it('gerenciar membros do grupo pede sempre 2FA ligado, senha e código na mesma janela (D170)', async () => {
        const p = { grupoId };
        const semDois = await rodar(G2.membros, sem, {}, p);
        expect(semDois.code).toBe('DOIS_FATORES_EXIGIDO');
        expect(semDois.error).not.toMatch(/primeira vez/); // aqui não há primeira vez livre
        // Confirmada só com o código (beforeEach): ainda falta a senha.
        const falta = await rodar(G2.membros, com, {}, p);
        expect(falta).toMatchObject({ passou: false, status: 403, code: 'CONFIRMACAO_EXIGIDA' });
        expect(falta.confirmacao).toMatchObject({ pede_senha: true, o_que: 'gerenciar os membros do grupo' });
        await confirmarSessao(com, 'Senha123!');
        expect((await rodar(G2.membros, com, {}, p)).passou).toBe(true);
    });

    it('toda rota que muda membros, acessos ou pessoas do grupo tem o portão (D170)', () => {
        const rotas = readFileSync(join(__dirname, '../../src/index.ts'), 'utf8').split('\n')
            .filter((l) => /^taskRouter\.(post|put|patch|delete)\s*\('\/auth\/grupos\/:grupoId\/(grants|pessoas|members)[/']/.test(l));
        expect(rotas).toHaveLength(7);
        for (const r of rotas) expect(r).toMatch(/G2\.(membros|tirarAcesso),/);
        expect(rotas.find((r) => r.includes('revokeGrupoMemberAccess'))).toContain('G2.tirarAcesso');
    });

    it('tirar o acesso de um membro pede senha e código TODA VEZ, mesmo logo depois de outra confirmação', async () => {
        const p = { grupoId };
        // Como aconteceu com ela: confirma para convidar e, em seguida, tira um acesso.
        await confirmarSessao(com, 'Senha123!');
        expect((await rodar(G2.membros, com, {}, p)).passou).toBe(true);
        const pede = await rodar(G2.tirarAcesso, com, {}, p);
        expect(pede).toMatchObject({ passou: false, code: 'CONFIRMACAO_EXIGIDA' });
        expect(pede.confirmacao).toMatchObject({ pede_senha: true, toda_vez: true });
        // Só o código não basta, ainda que a senha tenha sido digitada antes.
        await confirmarSessao(com);
        expect((await rodar(G2.tirarAcesso, com, {}, p)).passou).toBe(false);
        // Confirmou para isto: passa uma vez; a próxima retirada pede de novo.
        await confirmarSessao(com, 'Senha123!');
        expect((await rodar(G2.tirarAcesso, com, {}, p)).passou).toBe(true);
        expect((await rodar(G2.tirarAcesso, com, {}, p)).code).toBe('CONFIRMACAO_EXIGIDA');
        // As outras ações seguem valendo pelos 10 minutos.
        expect((await rodar(G2.membros, com, {}, p)).passou).toBe(true);
    });

    it('D173: pedir para vender e corrigir o CPF pedem senha e código; valem os 10 minutos', async () => {
        for (const [mw, params] of [[P2.pedirVenda, {}], [P2.corrigirCpf, {}], [G2.pedirVenda, { grupoId }]] as const) {
            esquecerTodasAsConfirmacoes();
            await confirmarSessao(com); // só o código: falta a senha
            const pede = await rodar(mw, com, {}, params);
            expect(pede).toMatchObject({ passou: false, code: 'CONFIRMACAO_EXIGIDA' });
            expect(pede.confirmacao).toMatchObject({ pede_senha: true });
            await confirmarSessao(com, 'Senha123!');
            expect((await rodar(mw, com, {}, params)).passou).toBe(true);
            expect((await rodar(mw, com, {}, params)).passou).toBe(true);
        }
        // Pedir para vender sem 2FA ligado: confirma pelo e-mail (o pedido é que liga o 2FA).
        expect((await rodar(P2.pedirVenda, sem)).confirmacao).toMatchObject({ metodos: ['email'], pede_senha: true });
    });

    it('D173: ligar e desligar a venda do grupo pede senha e código TODA VEZ; o mesmo valor não', async () => {
        const p = { grupoId };
        await prisma.grupo.update({ where: { id: grupoId }, data: { is_vendedor: false } });
        await confirmarSessao(com, 'Senha123!');
        expect((await rodar(G2.membros, com, {}, p)).passou).toBe(true); // gasta a confirmação recente
        expect((await rodar(G2.vender, com, { is_vendedor: false }, p)).passou).toBe(true);
        expect((await rodar(G2.vender, com, { retirada_local: true }, p)).passou).toBe(true);
        for (const alvo of [true, false]) {
            const pede = await rodar(G2.vender, com, { is_vendedor: alvo }, p);
            expect(pede.confirmacao).toMatchObject({ pede_senha: true, toda_vez: true });
            await confirmarSessao(com, 'Senha123!');
            expect((await rodar(G2.vender, com, { is_vendedor: alvo }, p)).passou).toBe(true);
            await prisma.grupo.update({ where: { id: grupoId }, data: { is_vendedor: alvo } });
        }
    });

    it('D173: as rotas de escrita de "Pix e vendas" têm o portão', () => {
        const linhas = readFileSync(join(__dirname, '../../src/index.ts'), 'utf8').split('\n');
        const rota = (inicio: RegExp) => { const l = linhas.filter((x) => inicio.test(x)); expect(l).toHaveLength(1); return l[0]; };
        expect(rota(/^taskRouter\.put\('\/auth\/profile\/recebimento'/)).toMatch(/P2\.cpf, P2\.pix/);
        expect(rota(/^taskRouter\.post\s*\('\/auth\/profile\/cpf-correcao'/)).toContain('P2.corrigirCpf');
        expect(rota(/^taskRouter\.delete\s*\('\/auth\/profile\/cpf-correcao'/)).toContain('P2.corrigirCpf');
        expect(rota(/^taskRouter\.post\s*\('\/auth\/vendedor\/autorizacao',/)).toContain('P2.pedirVenda');
        expect(rota(/^taskRouter\.put\('\/auth\/grupos\/:grupoId',/)).toMatch(/G2\.pix, G2\.vender/);
        expect(rota(/^taskRouter\.post\s*\('\/auth\/grupos\/:grupoId\/vendedor-autorizacao',/)).toContain('G2.pedirVenda');
    });

    it('grupo: primeira comissão livre; chave Pix sempre, e trocar pede 2FA; vitrine e entrega não têm portão', async () => {
        const p = { grupoId };
        expect((await rodar(G2.pix, sem, { pix_key: 'grupo@pix.example', pix_key_type: 'email' }, p)).code).toBe('DOIS_FATORES_EXIGIDO');
        await prisma.grupo.update({ where: { id: grupoId }, data: { pix_key: 'grupo@pix.example', pix_key_type: 'email', retirada_local: true } });
        expect((await rodar(G2.pix, sem, { pix_key: 'grupo@pix.example' }, p)).passou).toBe(true);
        expect((await rodar(G2.pix, sem, { pix_key: 'outra@pix.example' }, p)).code).toBe('DOIS_FATORES_EXIGIDO');
        expect((await rodar(G2.pix, com, { pix_key: 'outra@pix.example' }, p)).confirmacao?.pede_senha).toBe(true);
        await confirmarSessao(com, 'Senha123!');
        expect((await rodar(G2.pix, com, { pix_key: 'outra@pix.example' }, p)).passou).toBe(true);
        expect((await rodar(G2.dados, sem, { repasse_dia: 2 }, p)).code).toBe('DOIS_FATORES_EXIGIDO');
        // D167: formas de entrega e vitrine pública salvam direto.
        expect((await rodar(G2.dados, sem, { retirada_local: false, perfil_publico: false, entrega_local_valor: 9 }, p)).passou).toBe(true);

        expect((await rodar(G2.comissao, sem, { percentual_grupo: 10 }, p)).passou).toBe(true);
        await prisma.grupoCommission.create({ data: { grupo_id: grupoId, commission_percent: 10, created_by: sem } as any });
        expect((await rodar(G2.comissao, sem, { percentual_grupo: 10 }, p)).passou).toBe(true);
        expect((await rodar(G2.comissao, sem, { percentual_grupo: 15 }, p)).code).toBe('DOIS_FATORES_EXIGIDO');
        // D172: o repasse vem na mesma rota; igual passa, trocar o dia pede.
        expect((await rodar(G2.comissao, sem, { percentual_grupo: 10, repasse_ciclo: 'semanal', repasse_dia: 5 }, p)).passou).toBe(true);
        expect((await rodar(G2.comissao, sem, { percentual_grupo: 10, repasse_ciclo: 'semanal', repasse_dia: 2 }, p)).code).toBe('DOIS_FATORES_EXIGIDO');
        expect((await rodar(G2.comissao, sem, { percentual_grupo: 10, repasse_ciclo: 'nenhum', repasse_dia: null }, p)).code).toBe('DOIS_FATORES_EXIGIDO');
    });

    it('a chave de desenvolvimento desliga a exigência fora de produção, e a API não sobe com ela em produção', async () => {
        process.env.DOIS_FATORES_EXIGIR = 'false';
        expect(doisFatoresExigidos()).toBe(false);
        expect((await rodar(G2.nome, sem, { nome: 'Outro nome' }, { grupoId })).passou).toBe(true);
        const antes = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try { expect(doisFatoresExigidos()).toBe(true); } finally { process.env.NODE_ENV = antes; }
        expect(problemasDeConfiguracao({ ...process.env, NODE_ENV: 'production', DOIS_FATORES_EXIGIR: 'false' }).join(' ')).toMatch(/DOIS_FATORES_EXIGIR/);
    });

    it('grupo: chave Pix e dia do repasse são de quem gerencia as finanças; o resto, de quem gerencia o perfil', async () => {
        // financeiro / gerenciar: mexe no Pix e no repasse, não no perfil.
        await GrupoService.update(grupoId, financeira, { pix_key_type: 'email', pix_key: 'financeiro@pix.example', senhaAtual: 'Senha123!' } as any);
        expect((await prisma.grupo.findUnique({ where: { id: grupoId }, select: { pix_key: true } }))?.pix_key).toBe('financeiro@pix.example');
        await expect(GrupoService.update(grupoId, financeira, { perfil_publico: false } as any)).rejects.toThrow(/permissão/);
        await expect(GrupoService.update(grupoId, financeira, { pix_key: 'x@pix.example', perfil_publico: false, senhaAtual: 'Senha123!' } as any)).rejects.toThrow(/permissão/);
        // Outro acesso qualquer (produtos): nem um, nem outro.
        await expect(GrupoService.update(grupoId, comum, { pix_key: 'comum@pix.example' } as any)).rejects.toThrow(/finanças/);
        await expect(GrupoService.update(grupoId, comum, { perfil_publico: false } as any)).rejects.toThrow(/permissão/);
        // perfil / gerenciar e quem criou o grupo passam nos dois.
        await GrupoService.update(grupoId, com, { perfil_publico: true, pix_key: 'perfil@pix.example', senhaAtual: 'Senha123!' } as any);
        await GrupoService.update(grupoId, sem, { pix_key: 'criadora@pix.example', senhaAtual: 'Senha123!' } as any);
        expect((await prisma.grupo.findUnique({ where: { id: grupoId }, select: { pix_key: true } }))?.pix_key).toBe('criadora@pix.example');
    });
    // ── D166: confirmação por código, senha cadastrada, 2FA automático ──────

    it('ter o 2FA ligado não basta: a alteração pede o código, vale 10 minutos e só para a sessão que confirmou', async () => {
        esquecerTodasAsConfirmacoes();
        const p = { grupoId };
        const antes = await rodar(G2.nome, com, { nome: 'Nome novo' }, p);
        expect(antes).toMatchObject({ passou: false, status: 403, code: 'CONFIRMACAO_EXIGIDA' });
        expect(antes.confirmacao).toMatchObject({ metodos: ['email'], pede_senha: false });
        // Código errado não confirma.
        await codigoPorEmail(com, '654321');
        await expect(confirmar(sessaoDe(com), com, { metodo: 'email', codigo: '000000' })).rejects.toThrow(/incorreto/);
        expect((await rodar(G2.nome, com, { nome: 'Nome novo' }, p)).code).toBe('CONFIRMACAO_EXIGIDA');
        // Código certo confirma esta sessão...
        const r = await confirmar(sessaoDe(com), com, { metodo: 'email', codigo: '654321' });
        expect(r.valida_ate.getTime() - Date.now()).toBeGreaterThan(9 * 60_000);
        expect((await rodar(G2.nome, com, { nome: 'Nome novo' }, p)).passou).toBe(true);
        // ...e o mesmo código não vale de novo, nem a confirmação vale em outra sessão.
        await expect(confirmar('outra-sessao', com, { metodo: 'email', codigo: '654321' })).rejects.toThrow(/incorreto/);
        expect(estaConfirmada('outra-sessao', com)).toBe(false);
        // Quem não tem 2FA ligado continua barrada antes de chegar ao código (D165).
        expect((await rodar(G2.nome, sem, { nome: 'Nome novo' }, p)).code).toBe('DOIS_FATORES_EXIGIDO');
    });

    it('cinco códigos errados travam novas tentativas por 15 minutos', async () => {
        esquecerTodasAsConfirmacoes();
        await codigoPorEmail(com, '111111');
        for (let i = 0; i < 5; i++) await expect(confirmar(sessaoDe(com), com, { metodo: 'email', codigo: '999999' })).rejects.toThrow(/incorreto/);
        await expect(confirmar(sessaoDe(com), com, { metodo: 'email', codigo: '111111' })).rejects.toThrow(/Muitos códigos/);
    });

    it('cadastro fiscal já respondido: senha e código na mesma confirmação; senha errada não gasta o código', async () => {
        await prisma.usuario.update({ where: { id: com }, data: { perfil_fiscal_em: new Date() } });
        // A confirmação do beforeEach foi só com o código: falta a senha.
        const r = await rodar(P2.cadastroFiscal, com, {});
        expect(r.code).toBe('CONFIRMACAO_EXIGIDA');
        expect(r.confirmacao.pede_senha).toBe(true);
        const codigo = await codigoPorEmail(com, '222222');
        await expect(confirmar(sessaoDe(com), com, { metodo: 'email', codigo, senha: 'errada' })).rejects.toThrow(/Senha incorreta/);
        await confirmar(sessaoDe(com), com, { metodo: 'email', codigo, senha: 'Senha123!' });
        expect((await rodar(P2.cadastroFiscal, com, {})).passou).toBe(true);
        // Primeira resposta do cadastro fiscal continua livre.
        expect((await rodar(P2.cadastroFiscal, sem, {})).passou).toBe(true);
    });

    it('conta que entrou pelo Google (sem senha): não pede para vender nem cria grupo; cadastra a senha com o código do e-mail', async () => {
        const google = (await createUserWithPassword({ email: EMAIL('google'), senha: 'Senha123!', email_validado: true })).id as string;
        await prisma.usuarioPassword.deleteMany({ where: { usuario_id: google } });
        try {
            const barrada = await rodar(exigirSenhaPara('criar um grupo'), google);
            expect(barrada).toMatchObject({ passou: false, status: 403, code: 'SENHA_NAO_CADASTRADA' });
            expect(barrada.error).toMatch(/cadastre em Configurações/);
            expect((await rodar(exigirSenhaPara('criar um grupo'), com)).passou).toBe(true);
            // Excluir a conta, trocar a chave Pix e ligar o 2FA de aplicativo também pedem a senha cadastrada.
            expect((await rodar(confirmarAntes('pedir a exclusão da conta', { senhaCadastrada: true }), google)).code).toBe('SENHA_NAO_CADASTRADA');
            expect((await rodar(confirmarAntes('ligar o 2FA por aplicativo', { soEmail: true, senhaCadastrada: true }), google)).code).toBe('SENHA_NAO_CADASTRADA');

            // Cadastrar a senha: pede o código do e-mail, mesmo sem 2FA ligado.
            const portao = confirmarAntes('cadastrar a senha', { soEmail: true });
            const pede = await rodar(portao, google);
            expect(pede.code).toBe('CONFIRMACAO_EXIGIDA');
            expect(pede.confirmacao).toMatchObject({ metodos: ['email'], so_email: true });
            await confirmarSessao(google, null, true);
            expect((await rodar(portao, google)).passou).toBe(true);
            const res: any = { codigo: 0, corpo: null, status(n: number) { this.codigo = n; return this; }, json(b: any) { this.corpo = b; return this; } };
            await cadastrarSenha({ user: { id: google }, body: { novaSenha: 'NovaSenha1!' } } as any, res);
            expect(res.codigo).toBe(200);
            const guardada = await PasswordService.getLatestPassword(google);
            expect(await PasswordService.verifyPassword('NovaSenha1!', guardada!.senha_hash)).toBe(true);
            // Com senha, as portas abrem; e a rota não serve para trocar uma senha que já existe.
            expect((await rodar(exigirSenhaPara('criar um grupo'), google)).passou).toBe(true);
            await cadastrarSenha({ user: { id: google }, body: { novaSenha: 'OutraSenha1!' } } as any, res);
            expect(res.codigo).toBe(400);
        } finally {
            await prisma.twoFactorEmailOtp.deleteMany({ where: { usuario_id: google } }).catch(() => {});
            await prisma.usuario.deleteMany({ where: { id: google } }).catch(() => {});
        }
    });

    it('ligar o 2FA de aplicativo e cadastrar senha só aceitam o código do e-mail; trocar a senha aceita o método da conta', async () => {
        // A sessão de `com` foi confirmada por e-mail no beforeEach.
        expect((await rodar(confirmarAntes('ligar o 2FA por aplicativo', { soEmail: true, senhaCadastrada: true }), com)).passou).toBe(true);
        expect((await rodar(confirmarAntes('trocar a senha'), com)).passou).toBe(true);
        // Conta sem 2FA nenhum troca a senha confirmando pelo e-mail.
        const r = await rodar(confirmarAntes('trocar a senha'), sem);
        expect(r.code).toBe('CONFIRMACAO_EXIGIDA');
        expect(r.confirmacao.metodos).toEqual(['email']);
        await confirmarSessao(sem);
        expect((await rodar(confirmarAntes('trocar a senha'), sem)).passou).toBe(true);
    });

    it('pedir para vender ou criar grupo liga o 2FA por e-mail sozinho e avisa a tela; quem já tinha não muda', async () => {
        const nova = (await createUserWithPassword({ email: EMAIL('nova'), senha: 'Senha123!', email_validado: true })).id as string;
        try {
            const chamar = async (usuarioId: string, status = 200) => new Promise<Record<string, string>>((resolve) => {
                const cabecalhos: Record<string, string> = {};
                const res: any = {
                    statusCode: status, headersSent: false,
                    setHeader(k: string, v: string) { cabecalhos[k] = v; },
                    json() { resolve(cabecalhos); return this; },
                };
                ligarDoisFatoresAoConcluir('pessoa')({ user: { id: usuarioId } } as any, res, () => { res.json({ ok: true }); });
            });
            // Pedido que falhou não liga nada.
            expect(await chamar(nova, 400)).toEqual({});
            expect(await getTwoFactorEnabled(nova)).toBe(false);
            // Pedido que deu certo liga o 2FA por e-mail e manda o aviso.
            expect(await chamar(nova)).toEqual({ 'x-dois-fatores-ligado': 'pessoa' });
            expect(await getEmailTwoFactorEnabled(nova)).toBe(true);
            // Da segunda vez (ou para quem já tinha), nada de aviso.
            expect(await chamar(nova)).toEqual({});
            expect(await chamar(com)).toEqual({});
        } finally {
            await prisma.usuario.deleteMany({ where: { id: nova } }).catch(() => {});
        }
    });

    it('"quem vende": quem criou grupo ou pediu para vender entra na regra do 2FA ligado; quem só compra, não', async () => {
        expect(await soQuemVende({} as any, sem)).toBe(true); // criou o grupo
        expect(await soQuemVende({} as any, comum)).toBe(false);
    });

    it('grupo: com a senha conferida na confirmação, a troca da chave Pix não pede a senha de novo', async () => {
        await prisma.grupo.update({ where: { id: grupoId }, data: { pix_key: 'antes@pix.example', pix_key_type: 'email' } });
        await expect(GrupoService.update(grupoId, sem, { pix_key: 'depois@pix.example' } as any)).rejects.toThrow(/confirme a sua senha/);
        await GrupoService.update(grupoId, sem, { pix_key: 'depois@pix.example', senhaConfirmada: true } as any);
        expect((await prisma.grupo.findUnique({ where: { id: grupoId }, select: { pix_key: true } }))?.pix_key).toBe('depois@pix.example');
    });
});
