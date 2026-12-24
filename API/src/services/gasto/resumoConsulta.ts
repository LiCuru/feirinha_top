/**
 * Prestação de contas (D79, 2026-11-01): o resumo do grupo da plataforma
 * como QUALQUER pessoa logada o vê. Mesma forma do resumo da gestora, para
 * a tela de Finanças desenhar igual, mas sem o que identifica pessoas ou
 * prova pagamento:
 *  - "de quem é" some: `responsavel`/`responsaveis`/`responsavel_pessoa_id`
 *    viram vazios — o gasto de uma pessoa do grupo aparece como gasto do
 *    grupo (pedido da operadora: "mostre os gastos individuais marcados
 *    como gastos do grupo");
 *  - quem comprou (`cliente`), quem lançou (`creator`, `created_by`,
 *    `registrado_por`) e `minha_pessoa_id` somem;
 *  - as fotos dos cards ficam (são as dos anúncios e da produção, as
 *    mesmas da vitrine — pedido da operadora em 2026-11-01); comprovantes
 *    de pagamento nunca estiveram no resumo (vivem no bucket privado);
 *  - as fotos dos LANÇAMENTOS (gasto ou ganho) somem (pedido da operadora
 *    em 2026-12-12): são nota, recibo ou comprovante, e comprovante só vê
 *    quem é do grupo com acesso a finanças;
 *  - as HORAS não saem (D89, 2026-11-09): `horas` vira 0, `valor_hora`
 *    vira null e `registros_horas` vira lista vazia. Hora é anotação da
 *    própria pessoa e só existe em "Minhas finanças"; a prestação de
 *    contas é do dinheiro (o que entrou e o que foi gasto);
 *  - a lista de pedidos do frete (`pedidos`, `extrato`) some — ficam os totais.
 *  - quem pagou cada mensalidade some (D107, 2026-11-27): o lançamento
 *    "Mensalidade de <nome>" aparece só como "Mensalidade".
 * Lista fechada de chaves, aplicada em profundidade: um campo novo no
 * resumo que caia numa dessas chaves já nasce mascarado; um campo novo
 * sensível com outro nome precisa entrar aqui (ver tests/services/
 * consultaFinancas.test.ts).
 */
export function mascararParaConsulta<T>(resumo: T): T {
    const NULOS = new Set(['responsavel', 'responsavel_pessoa_id', 'minha_pessoa_id', 'dono', 'cliente', 'creator', 'created_by', 'registrado_por', 'nota', 'valor_hora']);
    const VAZIOS = new Set(['responsaveis', 'pedidos', 'extrato', 'registros_horas']);
    const ZEROS = new Set<string>(['horas']);
    const walk = (v: unknown): unknown => {
        if (Array.isArray(v)) return v.map((x) => walk(x));
        if (v && typeof v === 'object' && !(v instanceof Date)) {
            const out: Record<string, unknown> = {};
            for (const [k, val] of Object.entries(v as Record<string, unknown>)) {
                if (NULOS.has(k)) out[k] = null;
                // D107: o lançamento de cada mensalidade paga nasce como
                // "Mensalidade de <quem pagou>" (MensalidadeService.
                // contabilizar). Quem consulta vê o valor e o dia, não quem.
                else if (k === 'nome' && typeof val === 'string' && /^Mensalidade de /i.test(val)) out[k] = 'Mensalidade';
                else if (VAZIOS.has(k)) out[k] = [];
                else if (ZEROS.has(k)) out[k] = 0;
                else out[k] = walk(val);
            }
            // 2026-12-12: comprovante é de quem tem acesso às finanças do
            // grupo. A foto de um lançamento (gasto ou ganho) é nota,
            // recibo ou comprovante de Pix: em consulta sai vazia. As
            // fotos dos cards (anúncio, produção) não têm `tipo` e ficam.
            if ((out.tipo === 'gasto' || out.tipo === 'ganho') && Array.isArray(out.imagens)) out.imagens = [];
            return out;
        }
        return v;
    };
    return walk(resumo) as T;
}
