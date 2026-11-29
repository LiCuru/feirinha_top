import { mascararCpfInput, mascararCnpjInput, somenteDigitos } from './documentosFiscais'
import { mascaraTelefone } from './contatoFormat'

/**
 * Máscara da chave Pix conforme o tipo (2026-11-27). CPF, CNPJ e telefone
 * são só dígitos e ganham máscara; e-mail e chave aleatória ficam como
 * foram digitados (null = sem máscara).
 *
 * Telefone: o servidor guarda "+55DDDNÚMERO" (é assim que o Pix espera) e a
 * pessoa digita só DDD + número. O 55 da frente sai quando o texto começa
 * com "+" (valor salvo ou colado) ou quando chegam 12-13 dígitos de uma vez
 * (colado sem o "+"). Digitar um 12º dígito num número já completo não conta
 * como "colar": é ignorado — senão um DDD 55 (RS) perderia o DDD.
 */
export type TipoChavePix = 'cpf' | 'cnpj' | 'telefone' | 'email' | 'aleatoria'

export function tipoComMascara(tipo: string | null | undefined): tipo is 'cpf' | 'cnpj' | 'telefone' {
  return tipo === 'cpf' || tipo === 'cnpj' || tipo === 'telefone'
}

export function mascararChavePix(tipo: string | null | undefined, texto: string, anterior = ''): string {
  if (tipo === 'cpf') return mascararCpfInput(texto)
  if (tipo === 'cnpj') return mascararCnpjInput(texto)
  if (tipo === 'telefone') {
    let d = somenteDigitos(texto)
    const comDdi = (d.length === 12 || d.length === 13) && d.startsWith('55')
    const digitouMaisUm = somenteDigitos(anterior).length === 11 && d.startsWith(somenteDigitos(anterior))
    if (comDdi && (texto.trim().startsWith('+') || !digitouMaisUm)) d = d.slice(2)
    return mascaraTelefone(d.slice(0, 11))
  }
  return texto
}

/** Teclado do celular para cada tipo: numérico nos três de dígitos, de e-mail no e-mail. */
export function inputmodeChavePix(tipo: string | null | undefined): 'numeric' | 'tel' | 'email' | 'text' {
  if (tipo === 'cpf' || tipo === 'cnpj') return 'numeric'
  if (tipo === 'telefone') return 'tel'
  if (tipo === 'email') return 'email'
  return 'text'
}

export function placeholderChavePix(tipo: string | null | undefined, padrao: string): string {
  if (tipo === 'cpf') return '000.000.000-00'
  if (tipo === 'cnpj') return '00.000.000/0000-00'
  if (tipo === 'telefone') return '(00) 00000-0000'
  if (tipo === 'email') return 'nome@exemplo.com'
  return padrao
}
