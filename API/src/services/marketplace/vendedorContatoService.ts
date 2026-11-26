import { prisma } from '../../prismaClient';
import { ValidationError, NotFoundError } from '../../middleware/errorHandler';
import { fetchUserProfiles } from './marketplaceUtils';

/**
 * Conhecer quem vende antes de aprovar (D102, 2026-11-25).
 *
 * A moderação registra a conversa por WhatsApp, a chamada de vídeo ou a
 * visita que fez com a pessoa ou o grupo que pede para vender. Serve para
 * duas coisas: mostrar na fila quem ainda não foi contatada e guardar a prova
 * da diligência (quem, quando, o quê).
 *
 * NÃO trava a aprovação — é registro, não portão. Só a moderação lê: a nota
 * pode ter dado pessoal, e a pessoa vendedora não vê estes registros.
 */

export const CONTATO_TIPOS = ['conversa', 'video', 'visita'] as const;
export type ContatoTipo = typeof CONTATO_TIPOS[number];
const NOTA_MAX = 1000;
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface ContatoDto {
    id: string;
    tipo: ContatoTipo;
    /** Dia em que aconteceu, AAAA-MM-DD. */
    feito_em: string;
    nota: string | null;
    registrado_por_nome: string | null;
    created_at: Date;
}

type Alvo = { usuario_id: string } | { grupo_id: string };

/** Hoje no fuso de Brasília, AAAA-MM-DD (o servidor roda em UTC). */
function hojeBrasil(): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(new Date());
}

export class VendedorContatoService {
    static async registrar(
        alvo: { usuario_id?: string | null; grupo_id?: string | null },
        input: { tipo: string; feito_em: string; nota?: string | null },
        moderadorId: string,
    ): Promise<{ id: string }> {
        const temUsuario = !!alvo.usuario_id;
        const temGrupo = !!alvo.grupo_id;
        if (temUsuario === temGrupo) throw new ValidationError('Informe a pessoa ou o grupo (um dos dois)');
        if (!(CONTATO_TIPOS as readonly string[]).includes(input.tipo)) {
            throw new ValidationError(`Tipo inválido (use: ${CONTATO_TIPOS.join(', ')})`);
        }
        const dia = (input.feito_em ?? '').trim();
        const data = new Date(`${dia}T00:00:00.000Z`);
        if (!DATA_RE.test(dia) || Number.isNaN(data.getTime()) || data.toISOString().slice(0, 10) !== dia) {
            throw new ValidationError('Informe a data em que aconteceu');
        }
        if (dia > hojeBrasil()) throw new ValidationError('A data não pode ser no futuro');
        const nota = (input.nota ?? '').trim() || null;
        if (nota && nota.length > NOTA_MAX) throw new ValidationError(`Anotação muito longa (máximo ${NOTA_MAX} caracteres)`);

        if (temUsuario) {
            const u = await prisma.usuario.findUnique({ where: { id: alvo.usuario_id! }, select: { id: true, deleted: true } });
            if (!u || u.deleted) throw new NotFoundError('Usuário');
        } else {
            const g = await prisma.grupo.findUnique({ where: { id: alvo.grupo_id! }, select: { id: true } });
            if (!g) throw new NotFoundError('Grupo');
        }
        const row = await prisma.vendedorContato.create({
            data: {
                usuario_id: temUsuario ? alvo.usuario_id! : null,
                grupo_id: temGrupo ? alvo.grupo_id! : null,
                tipo: input.tipo, feito_em: data, nota, registrado_por: moderadorId,
            },
            select: { id: true },
        });
        return { id: row.id };
    }

    /** Tira um registro feito por engano. A linha fica, com quem tirou e quando. */
    static async remover(id: string, moderadorId: string) {
        const r = await prisma.vendedorContato.updateMany({
            where: { id, removido_em: null },
            data: { removido_em: new Date(), removido_por: moderadorId },
        });
        if (r.count === 0) throw new NotFoundError('Registro');
        return { ok: true };
    }

    /** Contatos valendo de várias pessoas/grupos, mais recente primeiro. */
    private static async porAlvos(campo: 'usuario_id' | 'grupo_id', ids: string[]): Promise<Map<string, ContatoDto[]>> {
        const out = new Map<string, ContatoDto[]>();
        const unicos = [...new Set(ids.filter(Boolean))];
        if (unicos.length === 0) return out;
        const rows = await prisma.vendedorContato.findMany({
            where: { [campo]: { in: unicos }, removido_em: null },
            orderBy: [{ feito_em: 'desc' }, { created_at: 'desc' }],
            select: { id: true, usuario_id: true, grupo_id: true, tipo: true, feito_em: true, nota: true, registrado_por: true, created_at: true },
        });
        const perfis = await fetchUserProfiles(rows.map((r) => r.registrado_por));
        for (const r of rows) {
            const chave = (campo === 'usuario_id' ? r.usuario_id : r.grupo_id) as string;
            const lista = out.get(chave) ?? [];
            lista.push({
                id: r.id,
                tipo: r.tipo as ContatoTipo,
                feito_em: r.feito_em.toISOString().slice(0, 10),
                nota: r.nota,
                registrado_por_nome: r.registrado_por ? perfis.get(r.registrado_por)?.nome ?? null : null,
                created_at: r.created_at,
            });
            out.set(chave, lista);
        }
        return out;
    }

    static async doAlvo(alvo: Alvo): Promise<ContatoDto[]> {
        const [campo, id] = 'usuario_id' in alvo ? ['usuario_id' as const, alvo.usuario_id] : ['grupo_id' as const, alvo.grupo_id];
        return (await this.porAlvos(campo, [id])).get(id) ?? [];
    }

    /**
     * Acrescenta `contatos` a cada item de uma fila da MODERAÇÃO. Fica fora do
     * `hydrate` das autorizações de propósito: aquele também serve a dona do
     * pedido, e ela não lê estes registros.
     */
    static async anexarAFila<T extends Record<string, any>>(itens: T[], campo: 'usuario_id' | 'grupo_id', idDe: (item: T) => string | null | undefined): Promise<(T & { contatos: ContatoDto[] })[]> {
        const mapa = await this.porAlvos(campo, itens.map((i) => idDe(i) ?? '').filter(Boolean));
        return itens.map((i) => ({ ...i, contatos: mapa.get(idDe(i) ?? '') ?? [] }));
    }
}
