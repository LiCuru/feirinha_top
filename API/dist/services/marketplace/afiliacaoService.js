"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.AfiliacaoService = void 0;
const prismaClient_1 = require("../../prismaClient");
const errorHandler_1 = require("../../middleware/errorHandler");
const grupoAuthService_1 = require("../grupo/grupoAuthService");
const grupoPessoaService_1 = require("../grupo/grupoPessoaService");
const afiliacaoTexto_1 = require("./afiliacaoTexto");
const marketplaceUtils_1 = require("./marketplaceUtils");
/**
 * Afiliação (2026-10-23): a Feirinha vende a própria assinatura pelo link de
 * quem faz parte do GRUPO DA PLATAFORMA (env GRUPO_PLATAFORMA_ID — o grupo da
 * própria empresa dentro do app).
 *
 *  - Link: `/?v=@slug`. O front guarda a indicação por 30 dias e a manda no
 *    cadastro da conta e na criação de grupo (`indicacao_slug`); aqui ela vira
 *    `indicado_por_usuario_id` — a PRIMEIRA indicação vale, não se troca;
 *    ninguém indica a própria conta nem um grupo que cria.
 *  - Aceite: quem vende aceita o contrato (docs/CONTRATO_AFILIACAO.md) na
 *    versão vigente; sem aceite, ou fora do grupo, a indicação não gera
 *    comissão (a venda interna sai "do grupo").
 *  - A comissão em si é o split do grupo da plataforma (AssinaturaVendaService).
 *
 * D71 (2026-10-24) — cupom:
 *  - Cada vendedora tem UM cupom pessoal (código = o @ dela), criado no aceite
 *    da versão vigente do contrato. O link `/?v=@slug` aplica o cupom sozinho;
 *    também dá para digitar o código na tela de assinatura.
 *  - O DESCONTO é da conta/grupo indicado e vale PARA SEMPRE
 *    (preco_cupom_desde): desativar o cupom só impede usos novos.
 *  - A parte do grupo da Feirinha é congelada na indicação
 *    (indicacao_grupo_percent); a da vendedora é o resto, em cada mensalidade
 *    paga, enquanto o cliente paga e enquanto ela estiver no grupo.
 *  - Ninguém usa o próprio cupom nem o de alguém do próprio grupo; a primeira
 *    indicação vale (o cupom não troca quem indicou).
 *  - A comissão vale com o aceite de QUALQUER versão do contrato (os termos
 *    econômicos não pioraram); usar/divulgar o cupom pede a versão vigente.
 */
class AfiliacaoService {
    static grupoPlataformaId() {
        const v = process.env.GRUPO_PLATAFORMA_ID?.trim();
        return v || null;
    }
    static ehGrupoPlataforma(grupoId) {
        const p = this.grupoPlataformaId();
        return !!p && p === grupoId;
    }
    /** `@slug` ou `slug` → id da conta indicadora (viva), ou null. */
    static async resolverIndicador(slug) {
        if (typeof slug !== 'string')
            return null;
        const limpo = slug.trim().replace(/^@/, '').toLowerCase();
        if (!limpo || limpo.length > 100)
            return null;
        const u = await prismaClient_1.prisma.usuario.findFirst({
            where: { username_slug: limpo, deleted: false },
            select: { id: true },
        });
        return u?.id ?? null;
    }
    /** No cadastro: grava quem indicou a conta nova (primeira indicação vale; nunca a si mesma). */
    static async registrarIndicacaoUsuario(usuarioId, slug) {
        const indicador = await this.resolverIndicador(slug);
        if (!indicador || indicador === usuarioId)
            return null;
        const atual = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { indicado_por_usuario_id: true } });
        if (!atual || atual.indicado_por_usuario_id)
            return atual?.indicado_por_usuario_id ?? null;
        // D71: congela a parte do grupo e, com cupom utilizável, dá o desconto.
        await this.gravarIndicacao({ usuario_id: usuarioId, grupo_id: null }, indicador);
        return indicador;
    }
    /** Na criação do grupo: idem; quem cria não indica o próprio grupo. */
    static async registrarIndicacaoGrupo(grupoId, criadorId, slug) {
        const indicador = await this.resolverIndicador(slug);
        if (!indicador || indicador === criadorId)
            return null;
        const atual = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { indicado_por_usuario_id: true } });
        if (!atual || atual.indicado_por_usuario_id)
            return atual?.indicado_por_usuario_id ?? null;
        if (this.ehGrupoPlataforma(grupoId))
            return null;
        await this.gravarIndicacao({ usuario_id: null, grupo_id: grupoId }, indicador);
        return indicador;
    }
    static async aceiteVigente(usuarioId, grupoId) {
        return prismaClient_1.prisma.afiliacaoAceite.findFirst({
            where: { usuario_id: usuarioId, grupo_id: grupoId, versao: this.VERSAO },
            select: { aceito_em: true },
        });
    }
    /** D71: comissão vale com o aceite de qualquer versão (os termos econômicos não pioraram). */
    static async aceiteAlgum(usuarioId, grupoId) {
        return prismaClient_1.prisma.afiliacaoAceite.findFirst({
            where: { usuario_id: usuarioId, grupo_id: grupoId },
            orderBy: { aceito_em: 'desc' },
            select: { aceito_em: true, versao: true },
        });
    }
    // ── Cupom (D71) ─────────────────────────────────────────────────────────
    /** "@Maria.Silva" / " maria.silva " → "maria.silva" (o formato do código). */
    static normalizarCodigo(v) {
        return typeof v === 'string' ? v.trim().replace(/^@/, '').toLowerCase() : '';
    }
    /** A parte do grupo da Feirinha hoje (Configurações → Split), ou null sem configuração. */
    static async percentGrupoAtual() {
        const plataforma = this.grupoPlataformaId();
        if (!plataforma)
            return null;
        const c = await prismaClient_1.prisma.grupoCommission.findFirst({ where: { grupo_id: plataforma }, orderBy: { created_at: 'desc' }, select: { commission_percent: true } });
        return c?.commission_percent == null ? null : Number(c.commission_percent);
    }
    /** Cria o cupom da vendedora (código = o @; sufixo se já houver outro igual). Idempotente. */
    static async garantirCupom(usuarioId) {
        const existente = await prismaClient_1.prisma.cupomAfiliado.findUnique({ where: { usuario_id: usuarioId } });
        if (existente)
            return existente;
        const u = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { username_slug: true } });
        const base = this.normalizarCodigo(u?.username_slug).replace(/[^a-z0-9._-]/g, '-').slice(0, 36);
        if (base.length < 2)
            throw new errorHandler_1.ValidationError('Defina o seu @ em Configurações do perfil — ele vira o seu cupom');
        for (let i = 1; i < 50; i++) {
            const codigo = i === 1 ? base : `${base}-${i}`;
            if (await prismaClient_1.prisma.cupomAfiliado.findUnique({ where: { codigo }, select: { id: true } }))
                continue;
            return prismaClient_1.prisma.cupomAfiliado.create({ data: { usuario_id: usuarioId, codigo } });
        }
        throw new errorHandler_1.ValidationError('Não foi possível gerar o cupom — fale com a administração');
    }
    /** O cupom gera desconto AGORA? Ativo, dona no grupo da Feirinha, aceite da versão vigente. */
    static async cupomUtilizavel(cupom) {
        const plataforma = this.grupoPlataformaId();
        if (!cupom || !cupom.ativo || !plataforma)
            return false;
        if (!(await grupoAuthService_1.GrupoAuthService.isMembro(cupom.usuario_id, plataforma)))
            return false;
        return !!(await this.aceiteVigente(cupom.usuario_id, plataforma));
    }
    /** Quem faz parte do grupo (criador ou membro) não indica o próprio grupo. */
    static async ehDoGrupo(usuarioId, grupoId) {
        const g = await prismaClient_1.prisma.grupo.findUnique({ where: { id: grupoId }, select: { created_by: true } });
        if (g?.created_by === usuarioId)
            return true;
        return grupoAuthService_1.GrupoAuthService.isMembro(usuarioId, grupoId);
    }
    /**
     * Grava a indicação na conta/grupo (se ainda não há), congela a parte do
     * grupo da Feirinha e, se o cupom da indicadora estiver utilizável, dá o
     * desconto. Devolve se o desconto foi aplicado.
     */
    static async gravarIndicacao(alvo, indicador, opts = {}) {
        const cupom = await prismaClient_1.prisma.cupomAfiliado.findUnique({ where: { usuario_id: indicador } });
        const utilizavel = await this.cupomUtilizavel(cupom);
        if (opts.exigirCupom && !utilizavel)
            throw new errorHandler_1.ValidationError('Este cupom não está ativo');
        const percent = await this.percentGrupoAtual();
        const agora = new Date();
        const atual = alvo.usuario_id
            ? await prismaClient_1.prisma.usuario.findUnique({ where: { id: alvo.usuario_id }, select: { indicado_por_usuario_id: true, preco_cupom_desde: true, indicacao_grupo_percent: true } })
            : await prismaClient_1.prisma.grupo.findUnique({ where: { id: alvo.grupo_id }, select: { indicado_por_usuario_id: true, preco_cupom_desde: true, indicacao_grupo_percent: true } });
        if (!atual)
            throw new errorHandler_1.NotFoundError(alvo.usuario_id ? 'Usuário' : 'Grupo');
        if (atual.indicado_por_usuario_id && atual.indicado_por_usuario_id !== indicador) {
            throw new errorHandler_1.ValidationError('Esta conta já foi indicada por outra pessoa — a indicação não troca');
        }
        const data = {};
        if (!atual.indicado_por_usuario_id) {
            data.indicado_por_usuario_id = indicador;
            data.indicado_em = agora;
        }
        if (atual.indicacao_grupo_percent == null && percent != null)
            data.indicacao_grupo_percent = percent;
        const darDesconto = utilizavel && !atual.preco_cupom_desde;
        if (darDesconto) {
            data.cupom_id = cupom.id;
            data.preco_cupom_desde = agora;
        }
        if (Object.keys(data).length) {
            if (alvo.usuario_id)
                await prismaClient_1.prisma.usuario.update({ where: { id: alvo.usuario_id }, data });
            else
                await prismaClient_1.prisma.grupo.update({ where: { id: alvo.grupo_id }, data });
        }
        return darDesconto || !!atual.preco_cupom_desde;
    }
    /**
     * "Tenho um cupom" na tela de assinatura: a própria pessoa, ou quem
     * gerencia o grupo. Mesmas travas da indicação pelo link.
     */
    static async aplicarCupom(input) {
        const plataforma = this.grupoPlataformaId();
        if (!plataforma)
            throw new errorHandler_1.ValidationError('Cupons não estão disponíveis');
        if (!!input.usuarioId === !!input.grupoId)
            throw new errorHandler_1.ValidationError('Informe usuário OU grupo');
        if (input.usuarioId && input.usuarioId !== input.atorId)
            throw new errorHandler_1.ForbiddenError('Você só aplica cupom na sua própria assinatura');
        if (input.grupoId) {
            await grupoAuthService_1.GrupoAuthService.assertCanManage(input.atorId, input.grupoId);
            if (input.grupoId === plataforma)
                throw new errorHandler_1.ValidationError('O grupo da Feirinha não usa cupom');
        }
        const codigo = this.normalizarCodigo(input.codigo);
        if (!codigo)
            throw new errorHandler_1.ValidationError('Digite o cupom');
        const cupom = await prismaClient_1.prisma.cupomAfiliado.findUnique({ where: { codigo } });
        if (!cupom)
            throw new errorHandler_1.NotFoundError('Cupom');
        if (input.usuarioId && cupom.usuario_id === input.usuarioId)
            throw new errorHandler_1.ValidationError('Você não pode usar o próprio cupom');
        if (input.grupoId && await this.ehDoGrupo(cupom.usuario_id, input.grupoId))
            throw new errorHandler_1.ValidationError('Quem faz parte do grupo não pode indicar o próprio grupo');
        const alvo = { usuario_id: input.usuarioId ?? null, grupo_id: input.grupoId ?? null };
        await this.gravarIndicacao(alvo, cupom.usuario_id, { exigirCupom: true });
        return { aplicado: true, codigo: cupom.codigo };
    }
    /** Operação (financeiro/gerenciar do grupo da Feirinha): liga/desliga um cupom. Quem já usou mantém o desconto. */
    static async definirCupomAtivo(atorId, cupomId, ativo) {
        const plataforma = this.grupoPlataformaId();
        if (!plataforma || !(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(atorId, plataforma, 'financeiro', 'gerenciar'))) {
            throw new errorHandler_1.ForbiddenError('Só quem gerencia o financeiro do grupo da Feirinha liga ou desliga cupons');
        }
        const cupom = await prismaClient_1.prisma.cupomAfiliado.findUnique({ where: { id: cupomId } });
        if (!cupom)
            throw new errorHandler_1.NotFoundError('Cupom');
        return prismaClient_1.prisma.cupomAfiliado.update({
            where: { id: cupomId },
            data: ativo ? { ativo: true, desativado_em: null, desativado_por: null } : { ativo: false, desativado_em: new Date(), desativado_por: atorId },
        });
    }
    /** Operação: os cupons das vendedoras (para ligar/desligar), com quantos clientes cada um trouxe. */
    static async listarCupons(atorId) {
        const plataforma = this.grupoPlataformaId();
        if (!plataforma || !(await grupoAuthService_1.GrupoAuthService.hasGrupoGrant(atorId, plataforma, 'financeiro', 'visualizar'))) {
            throw new errorHandler_1.ForbiddenError('Só quem vê o financeiro do grupo da Feirinha lista os cupons');
        }
        const cupons = await prismaClient_1.prisma.cupomAfiliado.findMany({ orderBy: { created_at: 'asc' } });
        const perfis = await (0, marketplaceUtils_1.fetchUserProfiles)(cupons.map((c) => c.usuario_id));
        const out = [];
        for (const c of cupons) {
            const [u, g] = await Promise.all([
                prismaClient_1.prisma.usuario.count({ where: { cupom_id: c.id } }),
                prismaClient_1.prisma.grupo.count({ where: { cupom_id: c.id } }),
            ]);
            out.push({ id: c.id, codigo: c.codigo, ativo: c.ativo, desativado_em: c.desativado_em, vendedora: perfis.get(c.usuario_id) ?? null, clientes: u + g });
        }
        return out;
    }
    /** D71: a aba "Indicações" aparece para quem faz parte do grupo da Feirinha. */
    static async ehVendedora(usuarioId) {
        const plataforma = this.grupoPlataformaId();
        return !!plataforma && grupoAuthService_1.GrupoAuthService.isMembro(usuarioId, plataforma);
    }
    /** Situação de quem vende, para a tela "Vender a Feirinha" (só no grupo da plataforma, só membro). */
    static async status(usuarioId, grupoId) {
        if (!this.ehGrupoPlataforma(grupoId))
            throw new errorHandler_1.NotFoundError('Afiliação');
        if (!(await grupoAuthService_1.GrupoAuthService.isMembro(usuarioId, grupoId)))
            throw new errorHandler_1.ForbiddenError('Só quem faz parte do grupo da Feirinha vende pelo link');
        const [u, aceite, algum, cupom] = await Promise.all([
            prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { username_slug: true } }),
            this.aceiteVigente(usuarioId, grupoId),
            this.aceiteAlgum(usuarioId, grupoId),
            prismaClient_1.prisma.cupomAfiliado.findUnique({ where: { usuario_id: usuarioId }, select: { id: true, codigo: true, ativo: true } }),
        ]);
        return {
            versao: this.VERSAO,
            janela_dias: this.JANELA_DIAS,
            texto: afiliacaoTexto_1.CONTRATO_AFILIACAO_TEXTO,
            aceito: !!aceite,
            aceito_em: aceite?.aceito_em ?? null,
            // D71: aceitou uma versão anterior — a comissão continua; o cupom pede a vigente.
            aceito_versao_anterior: !aceite && !!algum ? algum.versao : null,
            cupom: cupom ?? null,
            // Sem @ não há link: a tela pede para definir o @ em Configurações do perfil.
            slug: u?.username_slug ?? null,
        };
    }
    static async aceitar(usuarioId, grupoId, evidencia) {
        if (!this.ehGrupoPlataforma(grupoId))
            throw new errorHandler_1.NotFoundError('Afiliação');
        if (!(await grupoAuthService_1.GrupoAuthService.isMembro(usuarioId, grupoId)))
            throw new errorHandler_1.ForbiddenError('Só quem faz parte do grupo da Feirinha vende pelo link');
        const u = await prismaClient_1.prisma.usuario.findUnique({ where: { id: usuarioId }, select: { username_slug: true } });
        if (!u?.username_slug)
            throw new errorHandler_1.ValidationError('Defina o seu @ em Configurações do perfil antes de aceitar — ele é o seu link');
        if (!(await this.aceiteVigente(usuarioId, grupoId))) {
            await prismaClient_1.prisma.afiliacaoAceite.create({
                data: {
                    usuario_id: usuarioId, grupo_id: grupoId, versao: this.VERSAO,
                    ip: evidencia?.ip?.slice(0, 45) ?? null, user_agent: evidencia?.userAgent?.slice(0, 255) ?? null,
                },
            });
        }
        // A pessoa do grupo (D42) é quem recebe o quinhão: garante que existe e tem conta vinculada.
        await grupoPessoaService_1.GrupoPessoaService.garantirParaMembros(grupoId);
        // D71: o cupom nasce com o aceite da versão vigente.
        await this.garantirCupom(usuarioId);
        return this.status(usuarioId, grupoId);
    }
    /**
     * Quem indicou uma conta/grupo pagante, se a indicação ainda gera comissão:
     * aceite vigente + membro do grupo da plataforma + pessoa do grupo. Devolve
     * a pessoa do grupo (responsável da venda interna) ou null ("do grupo").
     */
    static async pessoaIndicadora(alvo) {
        return (await this.indicacaoDaVenda(alvo)).pessoaId;
    }
    /**
     * D71: a pessoa que recebe a comissão desta mensalidade (ou null = "do
     * grupo") e a parte do grupo da Feirinha congelada na indicação. Comissão
     * só enquanto a indicadora está no grupo da Feirinha, com algum aceite, e
     * nunca para alguém do próprio grupo pagante.
     */
    static async indicacaoDaVenda(alvo) {
        const plataforma = this.grupoPlataformaId();
        const nada = { pessoaId: null, grupoPercent: null };
        if (!plataforma)
            return nada;
        const row = alvo.grupo_id
            ? await prismaClient_1.prisma.grupo.findUnique({ where: { id: alvo.grupo_id }, select: { indicado_por_usuario_id: true, indicacao_grupo_percent: true } })
            : alvo.usuario_id
                ? await prismaClient_1.prisma.usuario.findUnique({ where: { id: alvo.usuario_id }, select: { indicado_por_usuario_id: true, indicacao_grupo_percent: true } })
                : null;
        const indicador = row?.indicado_por_usuario_id ?? null;
        if (!indicador)
            return nada;
        if (alvo.usuario_id && indicador === alvo.usuario_id)
            return nada;
        if (alvo.grupo_id && await this.ehDoGrupo(indicador, alvo.grupo_id))
            return nada;
        if (!(await this.aceiteAlgum(indicador, plataforma)))
            return nada;
        if (!(await grupoAuthService_1.GrupoAuthService.isMembro(indicador, plataforma)))
            return nada;
        await grupoPessoaService_1.GrupoPessoaService.garantirParaMembros(plataforma);
        const pessoaId = await grupoPessoaService_1.GrupoPessoaService.pessoaIdDoUsuario(plataforma, indicador);
        return { pessoaId, grupoPercent: row?.indicacao_grupo_percent == null ? null : Number(row.indicacao_grupo_percent) };
    }
    /**
     * Painel de quem vende (aba "Indicações", D71): contrato, cupom, preços e o
     * registro POR CLIENTE — quem assinou pela indicação, se ainda paga, e cada
     * mensalidade paga com a comissão e se já foi repassada. Lê as MESMAS
     * vendas internas que Finanças lê (uma fonte só para o dinheiro). Dados
     * do cliente: só nome da conta/grupo, plano e situação (sem contato).
     */
    static async painel(usuarioId) {
        const plataforma = this.grupoPlataformaId();
        if (!plataforma)
            return { disponivel: false };
        const membro = await grupoAuthService_1.GrupoAuthService.isMembro(usuarioId, plataforma);
        if (!membro)
            return { disponivel: true, membro: false };
        const status = await this.status(usuarioId, plataforma);
        const pessoaId = await grupoPessoaService_1.GrupoPessoaService.pessoaIdDoUsuario(plataforma, usuarioId).catch(() => null);
        const [usuarios, grupos] = await Promise.all([
            prismaClient_1.prisma.usuario.findMany({ where: { indicado_por_usuario_id: usuarioId }, select: { id: true, indicado_em: true, preco_cupom_desde: true } }),
            prismaClient_1.prisma.grupo.findMany({ where: { indicado_por_usuario_id: usuarioId }, select: { id: true, indicado_em: true, preco_cupom_desde: true } }),
        ]);
        const [perfis, refs] = await Promise.all([(0, marketplaceUtils_1.fetchUserProfiles)(usuarios.map((u) => u.id)), (0, marketplaceUtils_1.fetchGrupoRefs)(grupos.map((g) => g.id))]);
        const agora = new Date();
        const assinaturas = await prismaClient_1.prisma.assinatura.findMany({
            where: { OR: [{ usuario_id: { in: usuarios.map((u) => u.id) } }, { grupo_id: { in: grupos.map((g) => g.id) } }] },
            orderBy: { valido_ate: 'desc' },
            select: { id: true, usuario_id: true, grupo_id: true, plano: true, tipo: true, valor_centavos: true, valido_de: true, valido_ate: true, created_at: true, compra_id: true },
        });
        const compraIds = assinaturas.map((a) => a.compra_id).filter((x) => !!x);
        const [pagamentos, repasses] = await Promise.all([
            prismaClient_1.prisma.pagamentoPix.findMany({ where: { compra_id: { in: compraIds } }, select: { compra_id: true, splits: true } }),
            pessoaId
                ? prismaClient_1.prisma.repasse.findMany({ where: { compra_id: { in: compraIds }, pessoa_id: pessoaId, papel: 'produtor' }, select: { compra_id: true, pago_em: true, lote: { select: { confirmado_em: true } } } })
                : Promise.resolve([]),
        ]);
        const splitsPor = new Map(pagamentos.map((p) => [p.compra_id, p.splits]));
        const repassePor = new Map(repasses.map((r) => [r.compra_id, r]));
        const nomeDe = (a) => a.usuario_id ? perfis.get(a.usuario_id)?.nome ?? perfis.get(a.usuario_id)?.username_slug ?? 'Conta' : refs.get(a.grupo_id)?.nome ?? 'Grupo';
        const vendas = assinaturas.filter((a) => a.tipo === 'paga' && a.compra_id).map((a) => {
            const prods = splitsPor.get(a.compra_id)?.produtores ?? [];
            const minha = pessoaId ? prods.find((p) => p?.pessoa_id === pessoaId) : null;
            const r = repassePor.get(a.compra_id);
            return {
                assinatura_id: a.id,
                cliente: nomeDe(a),
                tipo_cliente: a.usuario_id ? 'pessoa' : 'grupo',
                plano: a.plano,
                pago_em: a.created_at,
                periodo: { de: a.valido_de, ate: a.valido_ate },
                valor_pago_centavos: a.valor_centavos,
                // Comissão desta venda (0 se ela não estava no grupo / sem aceite na hora).
                comissao_centavos: minha ? Math.round(Number(minha.amount) * 100) : 0,
                repasse: !minha ? 'sem_comissao' : !r ? 'a_receber' : r.lote?.confirmado_em ? 'confirmado' : 'pago',
            };
        });
        const ultimaDe = new Map();
        for (const a of assinaturas) {
            const k = a.usuario_id ? `u:${a.usuario_id}` : `g:${a.grupo_id}`;
            if (!ultimaDe.has(k))
                ultimaDe.set(k, a);
        }
        const situacao = (k) => {
            const u = ultimaDe.get(k);
            return !u ? 'nenhuma' : u.valido_ate < agora ? 'vencida' : u.tipo === 'cortesia' ? 'cortesia' : 'ativa';
        };
        const clientes = [
            ...usuarios.map((u) => ({ tipo: 'pessoa', nome: nomeDe({ usuario_id: u.id, grupo_id: null }), desde: u.indicado_em, com_cupom: !!u.preco_cupom_desde, situacao: situacao(`u:${u.id}`), plano: ultimaDe.get(`u:${u.id}`)?.plano ?? null })),
            ...grupos.map((g) => ({ tipo: 'grupo', nome: nomeDe({ usuario_id: null, grupo_id: g.id }), desde: g.indicado_em, com_cupom: !!g.preco_cupom_desde, situacao: situacao(`g:${g.id}`), plano: ultimaDe.get(`g:${g.id}`)?.plano ?? null })),
        ].sort((a, b) => (b.desde?.getTime() ?? 0) - (a.desde?.getTime() ?? 0));
        const soma = (f) => vendas.filter(f).reduce((t, v) => t + v.comissao_centavos, 0);
        return {
            disponivel: true,
            membro: true,
            ...status,
            grupo_id: plataforma,
            // Parte do grupo hoje: a da vendedora é o resto (congelada em cada indicação nova).
            percent_grupo_atual: await this.percentGrupoAtual(),
            clientes,
            vendas,
            totais: {
                clientes_pagando: clientes.filter((c) => c.situacao === 'ativa').length,
                comissao_total_centavos: soma(() => true),
                a_receber_centavos: soma((v) => v.repasse === 'a_receber'),
                recebido_centavos: soma((v) => v.repasse === 'pago' || v.repasse === 'confirmado'),
            },
        };
    }
}
exports.AfiliacaoService = AfiliacaoService;
/** Versão do contrato. Mudar o texto = nova versão = novo aceite. */
AfiliacaoService.VERSAO = '2026-10-24';
/** Janela do link no front (dias) — documentada no contrato; o back não a impõe. */
AfiliacaoService.JANELA_DIAS = 30;
//# sourceMappingURL=afiliacaoService.js.map