import { describe, it, expect } from 'vitest'
import { normalizarUrlSocial, redeDaUrl, rotuloSocial } from '../redeSocial'

describe('redeSocial', () => {
    it('só aceita endereço (URL); completa o https:// que faltar', () => {
        expect(normalizarUrlSocial('instagram.com/maria')).toBe('https://instagram.com/maria')
        expect(normalizarUrlSocial(' https://www.facebook.com/feira ')).toBe('https://www.facebook.com/feira')
        for (const ruim of ['', '@maria', 'maria', 'javascript:alert(1)', 'ftp://site.com/a', 'meu perfil.com', 'https://banco.com@golpe.com/x']) {
            expect(normalizarUrlSocial(ruim)).toBeNull()
        }
    })

    it('reconhece as redes mais usadas pelo domínio', () => {
        expect(redeDaUrl('https://www.facebook.com/feira')).toBe('facebook')
        expect(redeDaUrl('m.facebook.com/feira')).toBe('facebook')
        expect(redeDaUrl('instagram.com/maria')).toBe('instagram')
        expect(redeDaUrl('https://youtu.be/abc')).toBe('youtube')
        expect(redeDaUrl('https://www.tiktok.com/@maria')).toBe('tiktok')
        expect(redeDaUrl('https://twitter.com/maria')).toBe('x')
        expect(redeDaUrl('https://br.linkedin.com/in/maria')).toBe('linkedin')
        expect(redeDaUrl('https://br.pinterest.com/maria')).toBe('pinterest')
        expect(redeDaUrl('https://wa.me/5543999990000')).toBe('whatsapp')
    })

    it('site desconhecido ou domínio parecido não ganha logo', () => {
        expect(redeDaUrl('https://minhaloja.com.br')).toBeNull()
        expect(redeDaUrl('https://facebook.com.golpe.net/feira')).toBeNull()
        expect(redeDaUrl('https://meufacebook.com/feira')).toBeNull()
        expect(redeDaUrl('@maria')).toBeNull()
    })

    it('rótulo tira https://, www. e a barra final; texto antigo fica como está', () => {
        expect(rotuloSocial('https://www.instagram.com/maria/')).toBe('instagram.com/maria')
        expect(rotuloSocial('@maria')).toBe('@maria')
    })
})
