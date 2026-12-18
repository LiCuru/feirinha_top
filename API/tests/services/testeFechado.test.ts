import { describe, it, expect, beforeAll, afterAll, afterEach } from '@jest/globals';
import { randomUUID } from 'crypto';
import { prisma } from '../../src/prismaClient';
import { createUserWithPassword } from '../helpers/testHelpers';
import { GrupoService } from '../../src/services/grupo/grupoService';
import { GrupoWhatsappService } from '../../src/services/grupo/grupoWhatsappService';
import { VendedorAutorizacaoService } from '../../src/services/marketplace/vendedorAutorizacaoService';
import { GrupoVendedorAutorizacaoService } from '../../src/services/marketplace/grupoVendedorAutorizacaoService';
import { IdentidadeService } from '../../src/services/user/identidadeService';
import { TesteFechadoService } from '../../src/services/marketplace/testeFechadoService';

// Teste fechado (D100, 2026-11-25): com MODO_TESTE_FECHADO=true só pede
// autorização para vender quem a moderação convidou — pessoa pelo e-mail da
// conta, grupo pelo próprio grupo. Sem a variável, tudo como antes.

let pessoa: { id: string };
let moderadora: { id: string };
let grupoId: string;
let slug: string;
const emailPessoa = `tf-pessoa-${randomUUID()}@example.com`;

async function novaImagem(userId: string): Promise<string> {
    const img = await prisma.imagem.create({ data: { imagem_url: `documentos/${randomUUID()}.jpg`, uploaded_by: userId }, select: { id: true } });
    return img.id;
}

function ligar() { process.env.MODO_TESTE_FECHADO = 'true'; }

beforeAll(async () => {
    pessoa = await createUserWithPassword({ email: emailPessoa, senha: 'Senha123!' });
    moderadora = await createUserWithPassword({ email: `tf-mod-${randomUUID()}@example.com`, senha: 'Senha123!' });
    // Quem pede pelo grupo precisa de identidade aprovada.
    await IdentidadeService.enviar(pessoa.id, await novaImagem(pessoa.id));
    const ident = await prisma.usuarioIdentidade.findUniqueOrThrow({ where: { usuario_id: pessoa.id }, select: { id: true } });
    await IdentidadeService.aprovar(ident.id, moderadora.id);
    grupoId = (await GrupoService.create(pessoa.id, { nome: 'Grupo Teste Fechado' })).id;
    await GrupoWhatsappService.add(pessoa.id, grupoId, '13999990000', true);
    slug = `tf-grupo-${randomUUID().slice(0, 8)}`;
    await prisma.grupo.update({ where: { id: grupoId }, data: { username_slug: slug } });
});

afterEach(() => { delete process.env.MODO_TESTE_FECHADO; });

afterAll(async () => {
    delete process.env.MODO_TESTE_FECHADO;
    await prisma.conviteTeste.deleteMany({ where: { OR: [{ email: emailPessoa }, { grupo_id: grupoId }] } });
    await prisma.usuarioVendedorAutorizacao.deleteMany({ where: { usuario_id: pessoa.id } });
    await prisma.grupo.deleteMany({ where: { created_by: pessoa.id } });
    await prisma.imagem.deleteMany({ where: { uploaded_by: pessoa.id } });
    await prisma.usuario.deleteMany({ where: { id: { in: [pessoa.id, moderadora.id] } } });
});

describe('Teste fechado — inscrição para vender só de convidados', () => {
    it('modo desligado: ninguém é barrado e o status diz que a inscrição está aberta', async () => {
        await expect(TesteFechadoService.exigirPessoaConvidada(pessoa.id)).resolves.toBeUndefined();
        await expect(TesteFechadoService.exigirGrupoConvidado(grupoId)).resolves.toBeUndefined();
        const t = await VendedorAutorizacaoService.tierStatus(pessoa.id);
        expect(t.anunciar.teste_fechado).toEqual({ ativo: false, convidado: false, inscricao_aberta: true });
    });

    it('pessoa: sem convite o servidor recusa o pedido; convidada pelo e-mail, o pedido entra', async () => {
        ligar();
        const documentos = [{ imagem_id: await novaImagem(pessoa.id) }];
        await expect(VendedorAutorizacaoService.request(pessoa.id, { documentos })).rejects.toThrow(/fase de teste/);
        await expect(TesteFechadoService.exigirPessoaConvidada(pessoa.id)).rejects.toThrow(/fase de teste/);
        let t = await VendedorAutorizacaoService.tierStatus(pessoa.id);
        expect(t.anunciar.teste_fechado).toEqual({ ativo: true, convidado: false, inscricao_aberta: false });

        // E-mail com maiúsculas e espaços: o convite casa mesmo assim.
        await TesteFechadoService.convidarPessoa(`  ${emailPessoa.toUpperCase()} `, moderadora.id);
        await expect(TesteFechadoService.convidarPessoa(emailPessoa, moderadora.id)).rejects.toThrow(/já está convidado/);
        t = await VendedorAutorizacaoService.tierStatus(pessoa.id);
        expect(t.anunciar.teste_fechado).toEqual({ ativo: true, convidado: true, inscricao_aberta: true });
        const criada = await VendedorAutorizacaoService.request(pessoa.id, { documentos });
        expect(criada.status).toBe('pendente');
    });

    it('grupo: sem convite não pede; convidado pelo endereço (/g/...), pede', async () => {
        ligar();
        await expect(GrupoVendedorAutorizacaoService.request(grupoId, pessoa.id)).rejects.toThrow(/fase de teste/);
        let st = await GrupoVendedorAutorizacaoService.statusDoGrupo(grupoId, pessoa.id);
        expect(st.teste_fechado).toEqual({ ativo: true, convidado: false, inscricao_aberta: false });

        await expect(TesteFechadoService.convidarGrupo('grupo-que-nao-existe-xyz', moderadora.id)).rejects.toThrow();
        await TesteFechadoService.convidarGrupo(`https://exemplo.test/g/${slug}`, moderadora.id);
        st = await GrupoVendedorAutorizacaoService.statusDoGrupo(grupoId, pessoa.id);
        expect(st.teste_fechado.convidado).toBe(true);
        const criada = await GrupoVendedorAutorizacaoService.request(grupoId, pessoa.id);
        expect(criada.status).toBe('pendente');
    });

    it('lista da moderação mostra os convites; remover fecha a porta de novo', async () => {
        ligar();
        const lista = await TesteFechadoService.listar();
        expect(lista.ativo).toBe(true);
        const daPessoa = lista.convites.find((c) => c.email === emailPessoa);
        const doGrupo = lista.convites.find((c) => c.grupo?.id === grupoId);
        expect(daPessoa?.tem_conta).toBe(true);
        expect(doGrupo?.grupo?.username_slug).toBe(slug);

        await TesteFechadoService.remover(daPessoa!.id, moderadora.id);
        await expect(TesteFechadoService.exigirPessoaConvidada(pessoa.id)).rejects.toThrow(/fase de teste/);
        await expect(TesteFechadoService.remover(daPessoa!.id, moderadora.id)).rejects.toThrow();
        // O registro fica (quem convidou, quem tirou).
        const linha = await prisma.conviteTeste.findUniqueOrThrow({ where: { id: daPessoa!.id } });
        expect(linha.removido_por).toBe(moderadora.id);
        // E aparece no histórico da tela, com quem tirou.
        const depois = await TesteFechadoService.listar();
        expect(depois.convites.find((c) => c.id === daPessoa!.id)).toBeUndefined();
        const retirado = depois.retirados.find((c) => c.id === daPessoa!.id);
        expect(retirado?.email).toBe(emailPessoa);
        expect(retirado?.removido_em).toBeTruthy();
        // E a pessoa pode ser convidada de novo.
        await TesteFechadoService.convidarPessoa(emailPessoa, moderadora.id);
        await expect(TesteFechadoService.exigirPessoaConvidada(pessoa.id)).resolves.toBeUndefined();
    });

    it('tirar o convite de quem ainda não criou a conta apaga o e-mail de vez', async () => {
        const semConta = `sem-conta-${Date.now()}@exemplo.test`;
        const { id } = await TesteFechadoService.convidarPessoa(semConta, moderadora.id);
        await TesteFechadoService.remover(id, moderadora.id);
        expect(await prisma.conviteTeste.count({ where: { email: semConta } })).toBe(0);
        expect((await TesteFechadoService.listar()).retirados.find((c) => c.email === semConta)).toBeUndefined();
    });
});
