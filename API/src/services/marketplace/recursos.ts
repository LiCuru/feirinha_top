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
 */
import { RotaService } from './rotaService';
import { federacaoAtiva } from '../federacao/federacaoConfig';

export function compraPorGrupoAtiva(): boolean {
    return process.env.COMPRA_POR_GRUPO === 'true';
}

export const COMPRA_POR_GRUPO_DESLIGADA =
    'A compra em nome de grupo está desligada por enquanto. Saia do grupo para comprar como pessoa.';

/** O que o app precisa saber para esconder o que está desligado. Público. */
export function recursosDoApp(): { compra_por_grupo: boolean; delivery_por_km: boolean; federacao: boolean } {
    // delivery_por_km: há serviço de mapas configurado (RotaService) — sem
    // ele as Configurações não oferecem o valor por km.
    // federacao (D116): esta feirinha publica catálogo e mostra anúncios de
    // outras — o app usa para oferecer a chave "aparecer em outras feirinhas".
    return { compra_por_grupo: compraPorGrupoAtiva(), delivery_por_km: RotaService.isConfigured(), federacao: federacaoAtiva() };
}
