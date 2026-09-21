// Captura o `beforeinstallprompt` ANTES do bundle da SPA: o Chrome Android
// dispara o evento assim que os critérios de instalação são atendidos — em
// revisitas (SW já ativo) isso acontece enquanto o bundle ainda baixa/parseia,
// e um listener adicionado só no onMounted do Vue perde o evento PARA SEMPRE
// (sem evento, sem convite). Aqui só se guarda; quem decide mostrar é o
// ConviteInstalarApp.vue. preventDefault só no celular: no desktop o Chrome
// mantém o ícone discreto de instalação da omnibox, e o convite não existe lá.
//
// Arquivo externo (não inline) de propósito: permite uma Content-Security-Policy
// com `script-src 'self'` no documento, sem precisar de 'unsafe-inline'.
// Servido de /public, roda antes do módulo (deferido) do bundle.
window.addEventListener('beforeinstallprompt', function (e) {
  if (!/android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent)) return
  e.preventDefault()
  window.__bipEvent = e
})
window.addEventListener('appinstalled', function () {
  window.__bipEvent = null
})
