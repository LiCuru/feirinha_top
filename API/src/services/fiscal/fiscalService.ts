// src/services/fiscal/fiscalService.ts
//
// Cadastro fiscal do vendedor e regra da nota no pedido.
//
// Pergunta do cadastro: "qual destes você tem?" — nunca "você emite nota?"
// (pergunta jurídica que o vendedor não sabe responder). O perfil fiscal é
// DERIVADO dos documentos e decide a trava da nota no pedido:
//
//   nao_contribuinte    só CPF — nada a emitir (abaixo do teto, não é
//                       contribuinte de IBS/CBS); não usa Correios
//   mei_dispensado_pf   CNPJ + MEI — dispensado para pessoa física; obrigado
//                       se o comprador pedir ou for CNPJ; obrigado nos Correios
//   produtor_ie         Inscrição Estadual de produtor rural, sem CNPJ — NFP-e
//                       em regra; dispensa estadual na venda a PF é a flag
//                       FISCAL_PRODUTOR_IE_DISPENSA_PF (resposta do contador)
//   obrigado_sempre     CNPJ (coop, empresa, agroindústria) — toda venda
//
// A trava segue a OBRIGAÇÃO, não o canal de entrega: acontece no clique de
// "entregue" (local/retirada) ou "postado" (Correios), dentro de
// CompraService.marcarEntregue — nunca no pagamento nem na entrega física.
// A plataforma não emite nota, não calcula imposto, não pede credencial da
// SEFAZ; só registra a chave (44 dígitos) e/ou o arquivo da nota emitida fora.
// Base: LC 214/2025 art. 22; docs/NOTA_FISCAL.md; docs/PLANO_NOTA_FISCAL_E_COMPRA_POR_GRUPO.md.

import { ValidationError } from '../../middleware/errorHandler';
import { isValidCnpj, isValidIE, isUF, somenteDigitos } from './documentos';

export const PERFIS_FISCAIS = ['nao_contribuinte', 'mei_dispensado_pf', 'produtor_ie', 'obrigado_sempre'] as const;
export type PerfilFiscal = (typeof PERFIS_FISCAIS)[number];

export function isPerfilFiscal(s: string | null | undefined): s is PerfilFiscal {
    return (PERFIS_FISCAIS as readonly string[]).includes(s ?? '');
}

export interface DocumentosFiscais {
    cnpj?: string | null;
    mei?: boolean | null;
    inscricaoEstadual?: string | null;
    inscricaoEstadualUf?: string | null;
    razaoSocial?: string | null;
}

export type MotivoNota = 'correios' | 'perfil' | 'solicitada' | 'comprador_cnpj' | null;

export class FiscalService {
    /** Perfil a partir dos documentos — puro, sem banco. */
    static derivarPerfil(d: DocumentosFiscais): PerfilFiscal {
        const cnpj = somenteDigitos(d.cnpj);
        const ie = somenteDigitos(d.inscricaoEstadual);
        if (cnpj) return d.mei ? 'mei_dispensado_pf' : 'obrigado_sempre';
        if (ie) return 'produtor_ie';
        return 'nao_contribuinte';
    }

    /**
     * Valida e normaliza os documentos. Devolve os campos prontos para gravar
     * (só dígitos, UF maiúscula) ou lança com a mensagem para o usuário.
     */
    static normalizarDocumentos(d: DocumentosFiscais): {
        cnpj: string | null; mei: boolean | null; inscricao_estadual: string | null;
        inscricao_estadual_uf: string | null; razao_social: string | null; perfil_fiscal: PerfilFiscal;
    } {
        const cnpj = somenteDigitos(d.cnpj) || null;
        const ie = somenteDigitos(d.inscricaoEstadual) || null;
        const uf = (d.inscricaoEstadualUf ?? '').trim().toUpperCase() || null;
        const razao = (d.razaoSocial ?? '').trim() || null;
        const mei = d.mei == null ? null : Boolean(d.mei);
        const erros: string[] = [];
        if (cnpj && !isValidCnpj(cnpj)) erros.push('CNPJ inválido');
        if (cnpj && !razao) erros.push('Informe a razão social do CNPJ');
        if (razao && razao.length > 120) erros.push('Razão social: até 120 caracteres');
        if (mei && !cnpj) erros.push('MEI exige o CNPJ');
        if (ie && !uf) erros.push('Informe a UF da Inscrição Estadual');
        if (ie && uf && !isUF(uf)) erros.push('UF inválida');
        if (ie && uf && isUF(uf) && !isValidIE(uf, ie)) erros.push('Inscrição Estadual inválida');
        if (uf && !ie) erros.push('Informe a Inscrição Estadual');
        if (erros.length) throw new ValidationError(erros.join('; '));
        return {
            cnpj,
            mei: cnpj ? Boolean(mei) : null,
            inscricao_estadual: ie,
            inscricao_estadual_uf: ie ? uf : null,
            razao_social: cnpj ? razao : null,
            perfil_fiscal: this.derivarPerfil({ cnpj, mei, inscricaoEstadual: ie }),
        };
    }

    /** Produtor com IE vendendo a PF: dispensa estadual confirmada? (resposta do contador, por env). */
    static produtorIeDispensadoPf(): boolean {
        return process.env.FISCAL_PRODUTOR_IE_DISPENSA_PF === 'true';
    }

    /**
     * A nota é obrigatória para este pedido? Puro: recebe o snapshot gravado
     * na venda. `compradorCnpj` = compra em nome de grupo (frente C).
     */
    static motivoNota(args: {
        vendedorPerfil: string | null | undefined;
        freteMetodo: string | null | undefined;
        compradorCnpj: boolean;
        solicitada: boolean;
    }): MotivoNota {
        const perfil = isPerfilFiscal(args.vendedorPerfil) ? args.vendedorPerfil : 'nao_contribuinte';
        if (perfil === 'nao_contribuinte') return null; // não tem como emitir; Correios já é barrado no cadastro
        if (args.freteMetodo === 'correios') return 'correios';
        if (args.compradorCnpj) return 'comprador_cnpj';
        if (perfil === 'obrigado_sempre') return 'perfil';
        if (perfil === 'produtor_ie' && !this.produtorIeDispensadoPf()) return 'perfil';
        if (args.solicitada) return 'solicitada';
        return null;
    }

    static notaObrigatoria(args: Parameters<typeof FiscalService.motivoNota>[0]): boolean {
        return this.motivoNota(args) !== null;
    }

    /** Modelo exigido na chave: comprador CNPJ precisa de NF-e (55); NFC-e (65) é de consumidor final. */
    static modeloExigido(compradorCnpj: boolean): '55' | null {
        return compradorCnpj ? '55' : null;
    }

    /** O comprador pode PEDIR nota (perfis dispensados)? */
    static podeSolicitarNota(vendedorPerfil: string | null | undefined): boolean {
        return vendedorPerfil === 'mei_dispensado_pf' || (vendedorPerfil === 'produtor_ie' && this.produtorIeDispensadoPf());
    }

    static mensagemNota(motivo: MotivoNota): string {
        switch (motivo) {
            case 'correios': return 'Anexe a nota fiscal antes de registrar a postagem nos Correios';
            case 'solicitada': return 'O comprador pediu nota fiscal — anexe antes de marcar como entregue';
            case 'comprador_cnpj': return 'Compra em nome de empresa — anexe a nota fiscal (NF-e modelo 55) antes de marcar como entregue';
            case 'perfil': return 'Anexe a nota fiscal antes de marcar como entregue';
            default: return '';
        }
    }
}
