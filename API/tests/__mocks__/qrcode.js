// Mock global do pacote `qrcode` nos testes (aplicado sozinho pelo Jest por
// estar em __mocks__ numa das `roots`).
//
// Por quê: cada compra serializada renderiza o QR Pix como PNG, e o encoder
// PNG em JS puro (pngjs) é lentíssimo dentro do sandbox do Jest — era ~1/3 do
// tempo de CPU das suítes de marketplace (medido em 2026-11-22). Nenhum teste
// precisa dos pixels: basta um data:image/png determinístico pelo texto.
//
// Quem testa o QR de verdade (pixQrArquivoService.test.ts) chama
// jest.unmock('qrcode') no topo do arquivo.
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);

const toBuffer = async (text) => Buffer.concat([PNG_1X1, Buffer.from(String(text))]);
const toDataURL = async (text) => `data:image/png;base64,${(await toBuffer(text)).toString('base64')}`;
const toString = async (text) => String(text);

module.exports = { toBuffer, toDataURL, toString };
