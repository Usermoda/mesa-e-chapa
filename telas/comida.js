// =====================================================================
// FOTO DO PRODUTO. Se o restaurante não colocou foto, mostra só um ícone
// discreto de imagem.
//
//   <${Foto} produto=${p} />   ocupa o tamanho da caixa onde está
// =====================================================================
import { html } from '/lib/preact.js';
import { Icone } from '/icones.js';

export const Foto = ({ produto }) => (produto.foto
  ? html`<img class="foto" src=${`/api/produtos/${produto.id}/foto?v=${produto.foto}`} alt="" loading="lazy" draggable="false" />`
  : html`<span class="foto sem-foto"><${Icone} nome="imagem" t="1.6" /></span>`);
