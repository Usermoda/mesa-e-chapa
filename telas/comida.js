// =====================================================================
// FOTO DO PRODUTO. Se o restaurante não colocou foto, mostra só um ícone
// discreto de imagem.
//
//   <${Foto} produto=${p} />   ocupa o tamanho da caixa onde está
// produto.casa só existe no aplicativo do cliente: é o endereço do restaurante, de onde a foto vem.
// =====================================================================
import { html } from '/lib/preact.js';
import { Icone } from '/icones.js';

export const Foto = ({ produto }) => (produto.foto
  ? html`<img class="foto" src=${`${produto.casa || ''}/api/produtos/${produto.id}/foto?v=${produto.foto}`} alt="" loading="lazy" draggable="false" />`
  : html`<span class="foto sem-foto"><${Icone} nome="imagem" t="1.6" /></span>`);
