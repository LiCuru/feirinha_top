/**
 * Recursos ligáveis por ambiente (2026-11-28).
 *
 * COMPRA EM NOME DO GRUPO — desligada para o lançamento. A função existe
 * desde 2026-08-22 (pedido no CNPJ do grupo, endereço do grupo, nota
 * obrigatória, grant `compras`), mas a primeira onda é pessoa comprando e
 * vendendo; ninguém pediu compra por grupo ainda, e ela dobra cada caminho
 * de compra a conferir. Fica no código, fora do ar:
 *
 *   COMPRA_POR_GRUPO=true  → ligada (como era).
 *   qualquer outro valor / sem valor → desligada: nenhum pedido NOVO fecha em
 *   nome de grupo (checkout e cotação de frete recusam com 403), o grant
 *   `compras` some do seletor de permissões e o app esconde "Comprar pelo
 *   grupo" e "Compras do grupo".
 *
 * Pedidos de grupo que já existem seguem o curso normal (comprovante,
 * entrega, devolução) — desligar não pode prender um pedido no meio.
 *
 * MOTOBOY e ZARC_E_CLIMA (2026-12-12) — duas chaves para diminuir o que um
 * servidor expõe quando a instalação não usa essas partes (o teste fechado
 * começa sem elas). Vêm DESLIGADAS, como as outras: sem a linha `=true` no
 * arquivo de ambiente as rotas NÃO SÃO REGISTRADAS (index.ts) e respondem 404,
 * como qualquer endereço que não existe; o app pergunta em `GET /recursos` e
 * esconde as telas. O compose de desenvolvimento liga as duas, para quem está
 * conhecendo o sistema ver tudo.
 *
 *   MOTOBOY=true       → chamar motoboy pelo WhatsApp, a página da corrida
 *                        (/corrida/...) e o cadastro de entregador.
 *   ZARC_E_CLIMA=true  → as telas do risco ZARC e as consultas de clima e de
 *                        previsão do tempo. A busca de municípios
 *                        (/auth/zarc/municipios) NÃO depende desta chave: o
 *                        Mercado usa essa lista para a cidade de quem compra.
 *
 * As duas são lidas quando o servidor sobe: mudar o arquivo de ambiente pede
 * recriar o contêiner.
 */
import { RotaService } from './rotaService';
import { federacaoAtiva } from '../federacao/federacaoConfig';

export function compraPorGrupoAtiva(): boolean {
    return process.env.COMPRA_POR_GRUPO === 'true';
}

/** Motoboy pelo WhatsApp (D114, D125): rotas registradas só com MOTOBOY=true. */
export function motoboyAtivo(): boolean {
    return process.env.MOTOBOY === 'true';
}

/** Risco ZARC, clima e previsão do tempo: rotas registradas só com ZARC_E_CLIMA=true. */
export function zarcEClimaAtivo(): boolean {
    return process.env.ZARC_E_CLIMA === 'true';
}

export const COMPRA_POR_GRUPO_DESLIGADA =
    'A compra em nome de grupo está desligada por enquanto. Saia do grupo para comprar como pessoa.';

/** O que o app precisa saber para esconder o que está desligado. Público. */
export function recursosDoApp(): { compra_por_grupo: boolean; delivery_por_km: boolean; federacao: boolean; motoboy: boolean; zarc_e_clima: boolean } {
    // delivery_por_km: há serviço de mapas configurado (RotaService) — sem
    // ele as Configurações não oferecem o valor por km.
    // federacao (D116): esta feirinha publica catálogo e mostra anúncios de
    // outras — o app usa para oferecer a chave "aparecer em outras feirinhas".
    // motoboy / zarc_e_clima (2026-12-12): com a chave desligada as rotas nem
    // existem no servidor; o app esconde o botão, as páginas e a aba.
    return {
        compra_por_grupo: compraPorGrupoAtiva(),
        delivery_por_km: RotaService.isConfigured(),
        federacao: federacaoAtiva(),
        motoboy: motoboyAtivo(),
        zarc_e_clima: zarcEClimaAtivo(),
    };
}
