/**
 * DIMP: busca as vendas do mês e entrega a prévia e o arquivo por estado
 * (2026-12-18). O leiaute em si está em dimpLeiaute.ts — ler o aviso de lá:
 * o arquivo nunca passou pelo validador oficial e a obrigação de entregar
 * ainda não foi confirmada por advogado.
 *
 * Qual estado recebe cada venda (regra do manual): o estado de quem vende e,
 * se for outro, também o estado de destino da venda. Estado sem nenhuma venda
 * recebe o "arquivo zerado".
 *
 * Quem declara vem do arquivo env (DIMP_*), nunca do banco de dados.
 */
import { prisma } from '../../prismaClient';
import { ValidationError } from '../../middleware/errorHandler';
import {
    DIMP_PISO_PF_QTD, DIMP_PISO_PF_VALOR, UFS, limitesDoMes, montarDimp, vendedoresQueEntram,
    type DimpDeclarante, type DimpVenda, type DimpVendedor,
} from './dimpLeiaute';

const soDigitos = (s: string | null | undefined) => (s ?? '').replace(/\D/g, '');
const ENDERECO = { cep: true, logradouro: true, complemento: true, bairro: true, localidade: true, uf: true, ibge_code: true } as const;
type Endereco = { cep: string | null; logradouro: string | null; complemento: string | null; bairro: string | null; localidade: string | null; uf: string | null; ibge_code: string | null };

/** Pedidos que não contam: nunca pagos de fato ou desfeitos. */
const STATUS_FORA = ['cancelado', 'reembolsado', 'refunded'];

export function declaranteDoEnv(env: NodeJS.ProcessEnv = process.env): DimpDeclarante {
    const v = (k: string) => (env[k] ?? '').trim();
    return {
        cnpj: v('DIMP_CNPJ'), nome: v('DIMP_NOME'), fantasia: v('DIMP_FANTASIA'), endereco: v('DIMP_ENDERECO'), cep: v('DIMP_CEP'),
        codMunicipio: v('DIMP_COD_MUNICIPIO'), uf: v('DIMP_UF').toUpperCase(), responsavel: v('DIMP_RESPONSAVEL'), fone: v('DIMP_FONE'), email: v('DIMP_EMAIL'),
        // Só vira "produção" quando alguém escreve 1 no env; o padrão é homologação.
        ambiente: v('DIMP_AMBIENTE') === '1' ? '1' : '2',
    };
}

/** O que falta nos dados de quem declara (em palavras de tela). */
export function faltasDoDeclarante(d: DimpDeclarante): string[] {
    const f: string[] = [];
    if (soDigitos(d.cnpj).length !== 14) f.push('CNPJ de quem declara (campo obrigatório; sem ele o arquivo é inválido)');
    if (!d.nome) f.push('nome empresarial de quem declara');
    if (!d.fantasia) f.push('nome do site');
    if (!d.endereco) f.push('endereço de quem declara');
    if (soDigitos(d.cep).length !== 8) f.push('CEP de quem declara');
    if (soDigitos(d.codMunicipio).length !== 7) f.push('código IBGE do município de quem declara');
    if (!(UFS as readonly string[]).includes(d.uf)) f.push('estado de quem declara');
    if (!d.responsavel) f.push('nome da pessoa responsável');
    if (!soDigitos(d.fone)) f.push('telefone de contato');
    if (!d.email) f.push('e-mail de contato');
    return f;
}

function enderecoTexto(e: Endereco | null): string {
    return e ? [e.logradouro, e.complemento, e.bairro].filter(Boolean).join(', ') : '';
}

async function enderecoDoUsuario(usuarioId: string): Promise<Endereco | null> {
    const eventos = await prisma.usuarioEndereco.findMany({ where: { usuario_id: usuarioId }, orderBy: { timestamp: 'desc' }, include: { endereco: { select: ENDERECO } } });
    const vistos = new Set<string>();
    for (const ev of eventos) {
        if (vistos.has(ev.endereco_id)) continue;
        vistos.add(ev.endereco_id);
        if (ev.modification_type !== 'DELETE') return ev.endereco;
    }
    return null;
}
async function enderecoDoGrupo(grupoId: string): Promise<Endereco | null> {
    const linhas = await prisma.grupoEndereco.findMany({ where: { grupo_id: grupoId, deleted: false }, orderBy: [{ principal: 'desc' }, { created_at: 'desc' }], take: 1, include: { endereco: { select: ENDERECO } } });
    return linhas[0]?.endereco ?? null;
}

async function vendedorPessoa(id: string, documento: string, ufDoPedido: string): Promise<DimpVendedor> {
    const [u, nome, end, fone, aut] = await Promise.all([
        prisma.usuario.findUnique({ where: { id }, select: { email: true, username_slug: true } }),
        prisma.usuarioNome.findFirst({ where: { usuario_id: id }, orderBy: { timestamp: 'desc' }, select: { nome: true } }).catch(() => null),
        enderecoDoUsuario(id),
        prisma.usuarioWhatsapp.findFirst({ where: { usuario_id: id, deleted_at: null }, orderBy: { added_at: 'desc' }, select: { whatsapp_number: true } }),
        prisma.usuarioVendedorAutorizacao.findFirst({ where: { usuario_id: id }, orderBy: { submitted_at: 'asc' }, select: { submitted_at: true, reviewed_at: true, status: true } }),
    ]);
    return {
        codigo: id, documento, nome: u?.username_slug ?? nome?.nome ?? id, endereco: enderecoTexto(end), cep: end?.cep ?? '', codMunicipio: end?.ibge_code ?? '',
        uf: (ufDoPedido || end?.uf || '').toUpperCase(), responsavel: nome?.nome ?? '', fone: fone?.whatsapp_number ?? '', email: u?.email ?? '',
        credenciadoEm: aut?.reviewed_at ?? aut?.submitted_at ?? null,
    };
}
async function vendedorGrupo(id: string, documento: string, ufDoPedido: string): Promise<DimpVendedor> {
    const [g, nome, end, fone, aut] = await Promise.all([
        prisma.grupo.findUnique({ where: { id }, select: { username_slug: true } }),
        prisma.grupoNome.findFirst({ where: { grupo_id: id }, orderBy: { created_at: 'desc' }, select: { nome: true } }),
        enderecoDoGrupo(id),
        prisma.grupoWhatsapp.findFirst({ where: { grupo_id: id, deleted_at: null }, orderBy: { added_at: 'desc' }, select: { whatsapp_number: true } }),
        prisma.grupoVendedorAutorizacao.findFirst({ where: { grupo_id: id }, orderBy: { submitted_at: 'asc' }, select: { submitted_at: true, reviewed_at: true, requested_by: true } }),
    ]);
    const quemPediu = aut?.requested_by ? await prisma.usuario.findUnique({ where: { id: aut.requested_by }, select: { email: true } }) : null;
    return {
        codigo: id, documento, nome: g?.username_slug ?? nome?.nome ?? id, endereco: enderecoTexto(end), cep: end?.cep ?? '', codMunicipio: end?.ibge_code ?? '',
        uf: (ufDoPedido || end?.uf || '').toUpperCase(), responsavel: nome?.nome ?? '', fone: fone?.whatsapp_number ?? '', email: quemPediu?.email ?? '',
        credenciadoEm: aut?.reviewed_at ?? aut?.submitted_at ?? null,
    };
}

export interface DimpDoMes {
    vendedores: DimpVendedor[];
    vendas: DimpVenda[];
    avisos: string[];
    /** Vendas de pessoa física que ficaram de fora pelo piso (quantidade e valor). */
    foraPeloPiso: { vendas: number; valor: number; vendedores: number };
}

/** Lê as vendas pagas no mês e separa o que entra na declaração. */
export async function lerMes(ano: number, mes: number): Promise<DimpDoMes> {
    const { de, ate } = limitesDoMes(ano, mes);
    const compras = await prisma.compra.findMany({
        where: { paid_at: { gte: de, lte: ate }, status: { notIn: STATUS_FORA } },
        orderBy: { paid_at: 'asc' },
        select: {
            id: true, paid_at: true, total_amount: true, usuario_vendedor_id: true, grupo_vendedor_id: true, usuario_comprador_id: true,
            vendedor_documento: true, vendedor_uf: true, comprador_documento: true, nota_fiscal_chave: true,
            endereco: { select: ENDERECO }, pagamento: { select: { end_to_end_id: true } },
        },
    });
    const avisos: string[] = [];
    const vendedores = new Map<string, DimpVendedor>();
    const destinoDoComprador = new Map<string, Endereco | null>();
    const todas: DimpVenda[] = [];
    let semVendedor = 0, semDestino = 0, destinoPresumido = 0;

    for (const c of compras) {
        const codigo = c.grupo_vendedor_id ?? c.usuario_vendedor_id;
        const doc = soDigitos(c.vendedor_documento);
        // Sem CPF/CNPJ de quem vendeu gravado no pedido não há como declarar a venda.
        if (!codigo || (doc.length !== 11 && doc.length !== 14)) { semVendedor++; continue; }
        if (!vendedores.has(codigo)) {
            vendedores.set(codigo, c.grupo_vendedor_id ? await vendedorGrupo(codigo, doc, c.vendedor_uf ?? '') : await vendedorPessoa(codigo, doc, c.vendedor_uf ?? ''));
        }
        const vend = vendedores.get(codigo)!;
        // Destino: endereço do pedido; sem ele, o de cadastro de quem comprou; sem ele, o de quem vendeu (retirada).
        let destino: Endereco | null = c.endereco;
        if (!destino?.uf) {
            if (!destinoDoComprador.has(c.usuario_comprador_id)) destinoDoComprador.set(c.usuario_comprador_id, await enderecoDoUsuario(c.usuario_comprador_id));
            destino = destinoDoComprador.get(c.usuario_comprador_id) ?? null;
        }
        let ufDestino = (destino?.uf ?? '').toUpperCase();
        let munDestino = destino?.ibge_code ?? '';
        if (!ufDestino) { ufDestino = vend.uf; munDestino = vend.codMunicipio; destinoPresumido++; }
        if (!ufDestino) semDestino++;
        todas.push({
            pedidoId: c.id, vendedorCodigo: codigo, pagoEm: c.paid_at!, valor: Number(c.total_amount ?? 0),
            codAutorizacao: c.pagamento?.end_to_end_id || c.id,
            compradorDocumento: soDigitos(c.comprador_documento), compradorId: c.usuario_comprador_id,
            ufDestino, codMunicipioDestino: munDestino, chaveNota: c.nota_fiscal_chave ?? '',
        });
    }

    const lista = [...vendedores.values()];
    const entram = vendedoresQueEntram(lista, todas);
    const vendas = todas.filter((v) => entram.has(v.vendedorCodigo));
    const fora = todas.filter((v) => !entram.has(v.vendedorCodigo));
    const dentro = lista.filter((v) => entram.has(v.codigo));

    if (semVendedor) avisos.push(`${semVendedor} venda(s) sem CPF ou CNPJ de quem vendeu gravado no pedido ficaram de fora.`);
    if (destinoPresumido) avisos.push(`${destinoPresumido} venda(s) sem endereço de quem comprou: o destino foi presumido como o município de quem vendeu.`);
    if (semDestino) avisos.push(`${semDestino} venda(s) sem estado de destino (nem o de quem vendeu é conhecido).`);
    for (const v of dentro) {
        const falta: string[] = [];
        if (!v.endereco) falta.push('endereço');
        if (soDigitos(v.cep).length !== 8) falta.push('CEP');
        if (soDigitos(v.codMunicipio).length !== 7) falta.push('município (código IBGE)');
        if (!v.uf) falta.push('estado');
        if (!soDigitos(v.fone)) falta.push('telefone');
        if (!v.credenciadoEm) falta.push('data de aprovação');
        if (falta.length) avisos.push(`Cadastro de "${v.nome}" incompleto para a declaração: falta ${falta.join(', ')}.`);
    }
    if (vendas.some((v) => soDigitos(v.codMunicipioDestino).length !== 7)) avisos.push('Há venda(s) sem o código IBGE do município de destino.');

    return {
        vendedores: dentro, vendas, avisos,
        foraPeloPiso: { vendas: fora.length, valor: fora.reduce((s, v) => s + v.valor, 0), vendedores: new Set(fora.map((v) => v.vendedorCodigo)).size },
    };
}

/** As vendas e os vendedores que vão no arquivo de UM estado. */
function recorteDaUf(m: DimpDoMes, uf: string) {
    const ufDe = new Map(m.vendedores.map((v) => [v.codigo, v.uf]));
    const vendas = m.vendas.filter((v) => ufDe.get(v.vendedorCodigo) === uf || v.ufDestino === uf);
    const codigos = new Set(vendas.map((v) => v.vendedorCodigo));
    return { vendas, vendedores: m.vendedores.filter((v) => codigos.has(v.codigo)) };
}

export function mesDaQuery(bruto: unknown): { ano: number; mes: number } {
    const m = /^(\d{4})-(\d{2})$/.exec(typeof bruto === 'string' ? bruto : '');
    const ano = Number(m?.[1]), mes = Number(m?.[2]);
    if (!m || ano < 2020 || ano > 2100 || mes < 1 || mes > 12) throw new ValidationError('Informe o mês no formato AAAA-MM');
    return { ano, mes };
}

export class DimpService {
    /** O que a tela mostra antes de baixar: o que entra, o que falta e para quais estados há venda. */
    static async previa(ano: number, mes: number) {
        const m = await lerMes(ano, mes);
        const d = declaranteDoEnv();
        const porUf = UFS.map((uf) => { const r = recorteDaUf(m, uf); return { uf, vendas: r.vendas.length, valor: r.vendas.reduce((s, v) => s + v.valor, 0) }; }).filter((x) => x.vendas > 0);
        return {
            ano, mes, vendas: m.vendas.length, valor: m.vendas.reduce((s, v) => s + v.valor, 0), vendedores: m.vendedores.length,
            fora_pelo_piso: m.foraPeloPiso, piso: { valor: DIMP_PISO_PF_VALOR, quantidade: DIMP_PISO_PF_QTD },
            estados_com_venda: porUf, faltas_do_declarante: faltasDoDeclarante(d), ambiente: d.ambiente === '1' ? 'producao' : 'homologacao', avisos: m.avisos,
        };
    }

    /** O arquivo de um estado, já em Latin-1 (codificação exigida pelo manual). */
    static async arquivo(uf: string, ano: number, mes: number): Promise<{ nome: string; conteudo: Buffer; vendas: number; finalidade: string }> {
        if (!(UFS as readonly string[]).includes(uf)) throw new ValidationError('Estado inválido');
        const m = await lerMes(ano, mes);
        const r = recorteDaUf(m, uf);
        const { texto, finalidade, vendas } = montarDimp({ uf, ano, mes, declarante: declaranteDoEnv(), vendedores: r.vendedores, vendas: r.vendas });
        return { nome: `DIMP_${uf}_${ano}${String(mes).padStart(2, '0')}${finalidade === '4' ? '_zerado' : ''}.txt`, conteudo: Buffer.from(texto, 'latin1'), vendas, finalidade };
    }
}
