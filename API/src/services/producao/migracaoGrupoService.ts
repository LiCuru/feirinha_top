import { prisma } from '../../prismaClient';
import { ForbiddenError, NotFoundError, ValidationError } from '../../middleware/errorHandler';
import { GrupoAuthService } from '../grupo/grupoAuthService';
import { IdentidadeService } from '../user/identidadeService';
import { GrupoVendedorAutorizacaoService } from '../marketplace/grupoVendedorAutorizacaoService';

/**
 * Migrar produção e anúncios PESSOAIS para um grupo (2026-10-23).
 *
 * É o "Compartilhar com o grupo" (ProducaoGrupoService, 2026-09-01) em
 * escala e com uma regra a mais: o que migra passa a ser DO GRUPO — sem
 * produtor, sem repasse para ninguém. Na produção isso é `responsavel = NULL`
 * (D42: NULL = do grupo); no anúncio é `do_grupo = TRUE` (2026-10-20), e ele
 * volta à fila de aprovação do grupo, como todo anúncio que nasce lá. Depois,
 * quem gere atribui cada item a um membro pelo "De quem é" do card — aí o
 * quinhão e o repasse seguem essa pessoa.
 *
 * Três entradas, um só motor:
 *  - `tudo`: toda a produção pessoal (plantas, produtos artesanais, as
 *    atividades delas) e todos os anúncios pessoais de quem pede;
 *  - um anúncio: ele E a produção pessoal que ele aponta como proveniência
 *    (e os outros anúncios pessoais que apontam a mesma produção);
 *  - uma planta / um produto artesanal: ele E os anúncios pessoais ligados.
 * O fechamento é o que a regra (3) de 2026-09-01 protege: anúncio e
 * proveniência nunca ficam em partições diferentes. Em vez de recusar
 * ("desvincule antes"), a migração leva o conjunto junto — e `planejar`
 * mostra antes exatamente o que vai.
 *
 * Só o que é da pessoa migra (created_by / usuario_vendedor_id = quem pede);
 * algo ligado que seja de outra pessoa ou de outro grupo vira bloqueio.
 * Autoria (`created_by`) fica. Lançamentos de venda do anúncio (dinheiro já
 * recebido na conta pessoal) NÃO mudam de ledger.
 */
export type AlvoMigracao =
    | { tudo: true }
    | { anuncio_id: string }
    | { planta_id: string }
    | { produto_artesanal_id: string };

export interface PlanoMigracao {
    grupo_id: string;
    plantas: { id: string; nome: string | null }[];
    produtos_artesanais: { id: string; nome: string | null }[];
    anuncios: { id: string; titulo: string | null }[];
    atividades: number;
    /** Motivos pelos quais `migrar` seria recusado — vazio = pode ir. */
    bloqueios: string[];
}

type Conjunto = { plantas: Set<string>; pas: Set<string>; anuncios: Set<string>; atividades: Set<string> };

export class MigracaoGrupoService {
    /** O que iria para o grupo, sem mexer em nada. */
    static async planejar(userId: string, grupoId: string, alvo: AlvoMigracao): Promise<PlanoMigracao> {
        await this.exigirGrupo(grupoId);
        await IdentidadeService.exigirAprovada(userId);
        const c = await this.fechar(userId, alvo);
        const bloqueios = await this.bloqueiosDe(userId, grupoId, c);
        return this.descrever(grupoId, c, bloqueios);
    }

    /** Executa a migração do conjunto planejado, numa transação só. */
    static async migrar(userId: string, grupoId: string, alvo: AlvoMigracao): Promise<PlanoMigracao> {
        const plano = await this.planejar(userId, grupoId, alvo);
        if (plano.bloqueios.length > 0) throw new ValidationError(plano.bloqueios[0]);
        const c = await this.fechar(userId, alvo);
        if (c.plantas.size + c.pas.size + c.anuncios.size === 0) {
            throw new ValidationError('Não há nada pessoal para migrar para o grupo');
        }
        const plantas = [...c.plantas]; const pas = [...c.pas]; const ativ = [...c.atividades]; const anuncios = [...c.anuncios];
        await prisma.$transaction(async (tx) => {
            if (plantas.length) await tx.plantaOuSemente.updateMany({ where: { id: { in: plantas } }, data: { grupo_id: grupoId, responsavel_pessoa_id: null } });
            if (pas.length) await tx.produtoArtesanal.updateMany({ where: { id: { in: pas } }, data: { grupo_id: grupoId, responsavel_pessoa_id: null } });
            if (ativ.length) await tx.atividade.updateMany({ where: { id: { in: ativ } }, data: { grupo_id: grupoId, responsavel_pessoa_id: null } });
            // Histórico da produção acompanha (mesma regra do compartilhar):
            // lançamentos presos à planta / ao produto / às atividades, e horas.
            const ledgerOr: any[] = [];
            if (plantas.length) ledgerOr.push({ planta_ou_semente_id: { in: plantas } });
            if (pas.length) ledgerOr.push({ produto_artesanal_id: { in: pas } });
            if (ativ.length) ledgerOr.push({ atividade_id: { in: ativ } });
            if (ledgerOr.length) await tx.atividadeFinanceira.updateMany({ where: { OR: ledgerOr }, data: { grupo_id: grupoId } });
            // Horas só penduram no card (D77): as do produto artesanal acompanham.
            const horasOr: any[] = [];
            if (pas.length) horasOr.push({ produto_artesanal_id: { in: pas } });
            if (horasOr.length) await tx.trabalhoRegistro.updateMany({ where: { OR: horasOr }, data: { grupo_id: grupoId } });
            if (anuncios.length) {
                await tx.produtoVenda.updateMany({
                    where: { id: { in: anuncios } },
                    data: {
                        grupo_vendedor_id: grupoId,
                        do_grupo: true,
                        responsavel_pessoa_id: null,
                        aprovado_em: null, aprovado_por: null,
                        reprovado_em: null, reprovado_por: null, reprovado_motivo: null,
                        updated_at: new Date(),
                    },
                });
                for (const id of anuncios) {
                    await tx.produtoVendaResponsavelHistorico.create({
                        data: { produto_id: id, responsavel_pessoa_id: null, pessoa_nome: null, origem: 'edicao', registrado_por: userId },
                    });
                    await tx.produtoEvento.create({ data: { produto_id: id, tipo: 'migrado_para_grupo', detalhe: null, created_by: userId } });
                    await tx.produtoEvento.create({ data: { produto_id: id, tipo: 'enviado_para_aprovacao', detalhe: null, created_by: userId } });
                }
            }
        });
        return plano;
    }

    // ── internos ────────────────────────────────────────────────────────────

    private static async exigirGrupo(grupoId: string) {
        const g = await prisma.grupo.findUnique({ where: { id: grupoId }, select: { id: true } });
        if (!g) throw new NotFoundError('Grupo');
    }

    /** Fecha o conjunto: tudo o que é pessoal da pessoa e está ligado ao alvo. */
    private static async fechar(userId: string, alvo: AlvoMigracao): Promise<Conjunto> {
        const c: Conjunto = { plantas: new Set(), pas: new Set(), anuncios: new Set(), atividades: new Set() };
        if ('tudo' in alvo) {
            const [plantas, pas, anuncios] = await Promise.all([
                prisma.plantaOuSemente.findMany({ where: { created_by: userId, grupo_id: null, deleted_at: null }, select: { id: true } }),
                prisma.produtoArtesanal.findMany({ where: { created_by: userId, grupo_id: null, deleted_at: null }, select: { id: true } }),
                prisma.produtoVenda.findMany({ where: { usuario_vendedor_id: userId, grupo_vendedor_id: null, excluido_em: null }, select: { id: true } }),
            ]);
            plantas.forEach((p) => c.plantas.add(p.id));
            pas.forEach((p) => c.pas.add(p.id));
            anuncios.forEach((a) => c.anuncios.add(a.id));
            await this.atividadesDe(c);
            return c;
        }
        // Semente única: confere que é da pessoa e pessoal, depois fecha por ligações.
        if ('anuncio_id' in alvo) {
            const a = await prisma.produtoVenda.findUnique({ where: { id: alvo.anuncio_id }, select: { usuario_vendedor_id: true, grupo_vendedor_id: true, excluido_em: true } });
            if (!a || a.excluido_em) throw new NotFoundError('Anúncio');
            if (a.usuario_vendedor_id !== userId) throw new ForbiddenError('Só quem publicou o anúncio pode migrá-lo para o grupo');
            if (a.grupo_vendedor_id) throw new ValidationError('Este anúncio já é de um grupo');
            c.anuncios.add(alvo.anuncio_id);
        } else {
            const tipo = 'planta_id' in alvo ? 'planta' : 'produto_artesanal';
            const id = 'planta_id' in alvo ? alvo.planta_id : alvo.produto_artesanal_id;
            const row = tipo === 'planta'
                ? await prisma.plantaOuSemente.findUnique({ where: { id }, select: { created_by: true, grupo_id: true, deleted_at: true } })
                : await prisma.produtoArtesanal.findUnique({ where: { id }, select: { created_by: true, grupo_id: true, deleted_at: true } });
            if (!row || row.deleted_at) throw new NotFoundError(tipo === 'planta' ? 'Planta' : 'Produto artesanal');
            if (row.created_by !== userId) throw new ForbiddenError(tipo === 'planta' ? 'Só quem cadastrou a planta pode migrá-la' : 'Só quem cadastrou o produto pode migrá-lo');
            if (row.grupo_id) throw new ValidationError(tipo === 'planta' ? 'Esta planta já é de um grupo' : 'Este produto já é de um grupo');
            (tipo === 'planta' ? c.plantas : c.pas).add(id);
        }
        // Ponto fixo: anúncios → atividades → pais → atividades → anúncios.
        let tamanho = -1;
        while (tamanho !== c.plantas.size + c.pas.size + c.anuncios.size + c.atividades.size) {
            tamanho = c.plantas.size + c.pas.size + c.anuncios.size + c.atividades.size;
            await this.atividadesDe(c);
            // Pais das atividades (planta / produto) e atividades ligadas aos anúncios.
            const ativIds = [...c.atividades];
            if (ativIds.length) {
                const ats = await prisma.atividade.findMany({ where: { id: { in: ativIds } }, select: { planta_ou_semente_id: true, produto_artesanal_id: true } });
                for (const a of ats) {
                    if (a.planta_ou_semente_id) c.plantas.add(a.planta_ou_semente_id);
                    if (a.produto_artesanal_id) c.pas.add(a.produto_artesanal_id);
                }
                const links = await prisma.produtoVendaAtividade.findMany({
                    where: { atividade_id: { in: ativIds }, produto: { excluido_em: null } },
                    select: { produto_id: true },
                });
                links.forEach((l) => c.anuncios.add(l.produto_id));
            }
        }
        return c;
    }

    /** Atividades do conjunto: as penduradas nas plantas/produtos e as ligadas aos anúncios. */
    private static async atividadesDe(c: Conjunto) {
        const or: any[] = [];
        if (c.plantas.size) or.push({ planta_ou_semente_id: { in: [...c.plantas] } });
        if (c.pas.size) or.push({ produto_artesanal_id: { in: [...c.pas] } });
        if (c.anuncios.size) or.push({ produtos_vinculados: { some: { produto_id: { in: [...c.anuncios] } } } });
        if (!or.length) return;
        const ats = await prisma.atividade.findMany({ where: { OR: or }, select: { id: true } });
        ats.forEach((a) => c.atividades.add(a.id));
    }

    /** Tudo no conjunto precisa ser pessoal e da pessoa; e o grupo precisa aceitar. */
    private static async bloqueiosDe(userId: string, grupoId: string, c: Conjunto): Promise<string[]> {
        const b: string[] = [];
        if (c.plantas.size) {
            const alheias = await prisma.plantaOuSemente.count({ where: { id: { in: [...c.plantas] }, OR: [{ created_by: { not: userId } }, { grupo_id: { not: null } }] } });
            if (alheias) b.push('Há planta ligada a este conjunto que não é sua ou já é de um grupo — desvincule a produção antes');
        }
        if (c.pas.size) {
            const alheios = await prisma.produtoArtesanal.count({ where: { id: { in: [...c.pas] }, OR: [{ created_by: { not: userId } }, { grupo_id: { not: null } }] } });
            if (alheios) b.push('Há produto ligado a este conjunto que não é seu ou já é de um grupo — desvincule a produção antes');
        }
        if (c.anuncios.size) {
            const alheios = await prisma.produtoVenda.count({ where: { id: { in: [...c.anuncios] }, OR: [{ usuario_vendedor_id: { not: userId } }, { grupo_vendedor_id: { not: null } }] } });
            if (alheios) b.push('Há anúncio ligado a esta produção que não é seu ou já é de um grupo — desvincule antes');
        }
        const temProducao = c.plantas.size + c.pas.size + c.atividades.size > 0;
        if (temProducao && !(await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'producao', 'gerenciar'))) {
            b.push('Você não gerencia a produção deste grupo — peça a permissão Produção · gerenciar');
        }
        if (c.anuncios.size) {
            if (!(await GrupoAuthService.hasGrupoGrant(userId, grupoId, 'produtos', 'gerenciar'))) {
                b.push('Você não gerencia os anúncios deste grupo — peça a permissão Produtos · gerenciar');
            }
            if (GrupoVendedorAutorizacaoService.aprovacaoExigida() && !(await GrupoVendedorAutorizacaoService.isApproved(grupoId))) {
                b.push('O grupo ainda não tem autorização de venda — os anúncios não podem ir para ele');
            }
        }
        return b;
    }

    private static async descrever(grupoId: string, c: Conjunto, bloqueios: string[]): Promise<PlanoMigracao> {
        const [plantas, pas, anuncios] = await Promise.all([
            c.plantas.size ? prisma.plantaOuSemente.findMany({
                where: { id: { in: [...c.plantas] } },
                select: { id: true, planta_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } },
            }) : [],
            c.pas.size ? prisma.produtoArtesanal.findMany({
                where: { id: { in: [...c.pas] } },
                select: { id: true, produto_nomes: { orderBy: { created_at: 'desc' }, take: 1, select: { nome: true } } },
            }) : [],
            c.anuncios.size ? prisma.produtoVenda.findMany({
                where: { id: { in: [...c.anuncios] } },
                select: { id: true, titulos: { orderBy: { created_at: 'desc' }, take: 1, select: { titulo: true } } },
            }) : [],
        ]);
        return {
            grupo_id: grupoId,
            plantas: plantas.map((p) => ({ id: p.id, nome: p.planta_nomes[0]?.nome ?? null })),
            produtos_artesanais: pas.map((p) => ({ id: p.id, nome: p.produto_nomes[0]?.nome ?? null })),
            anuncios: anuncios.map((a) => ({ id: a.id, titulo: a.titulos[0]?.titulo ?? null })),
            atividades: c.atividades.size,
            bloqueios,
        };
    }
}
