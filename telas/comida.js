// =====================================================================
// FOTO DO PRODUTO. Se o restaurante não colocou foto, mostra um desenho
// que combina com o nome do produto (ou da categoria).
// Desenhos: coleção Fluent Emoji, da Microsoft (licença MIT).
// =====================================================================
import { html } from '/lib/preact.js';
import { semAcento } from '/base.js';

// [palavras que aparecem no nome, desenho]. Vale a primeira que combinar, então o mais específico vem antes.
const PALAVRAS = [
  ['cachorro|hot ?dog|dog\\b', 'cachorro-quente'], ['batata|frita|fritas', 'batata'], ['pizza', 'pizza'], ['calzone|torta|empadao', 'torta'], ['wrap|burrito|beirute', 'wrap'], ['taco|nacho', 'taco'], ['kebab|shawarma', 'kebab'],
  ['refri|coca|guarana|fanta|sprite|soda|pepsi|lata', 'refrigerante'], ['cerveja|chopp|chope|long neck|beer|ipa\\b', 'cerveja'], ['vinho|taca', 'vinho'], ['caipi|drink|drinque|gin\\b|coquetel|dose|whisky|vodka', 'drinque'], ['cafe|capuc|expresso|espresso|\\bcha\\b', 'cafe'], ['laranja|limonada', 'laranja'], ['suco|vitamina|smoothie', 'suco'], ['agua', 'agua'], ['leite|milk|shake|achocolatado', 'leite'],
  ['pudim|flan|mousse', 'pudim'], ['sorvete|acai|sundae|gelato|casquinha', 'sorvete'], ['bolo|cheesecake|fatia', 'bolo'], ['donut|rosquinha', 'rosquinha'], ['brownie|chocolate|petit|brigadeiro', 'chocolate'],
  ['pastel|risole|empada', 'pastel'], ['coxinha|kibe|bolinho|salgad|croquete', 'salgado'], ['croissant', 'croissant'], ['\\bpao\\b|torrada', 'pao'],
  ['salada completa|salada verde|^salada', 'salada'], ['massa|macarr|espaguete|lasanha|nhoque|talharim', 'massa'], ['sopa|caldo|feijoada|ensopado', 'sopa'], ['camar', 'camarao'], ['sushi|temaki|sashimi', 'sushi'], ['peixe|tilapia|salmao', 'peixe'],
  ['^x[- ]|burg|lanche|artesanal|smash', 'hamburguer'], ['bauru|sanduic|misto|toast', 'sanduiche'], ['frango|galinha|asinha', 'frango'], ['bife|carne|picanha|file|churrasco|costela|espeto|alcatra', 'carne'], ['bacon', 'bacon'], ['queijo', 'queijo'], ['ovo|omelete', 'ovo'], ['minuta|prato|feito|executivo|almoco|marmita|parmegiana|strogonoff', 'prato'], ['arroz|risoto', 'arroz'],
  ['bebida', 'refrigerante'], ['doce|sobremesa', 'pudim'], ['porco?es|porcao|petisco|entrada', 'batata'],
].map(([p, d]) => [new RegExp(p), d]);

const achar = (nome) => PALAVRAS.find(([p]) => p.test(semAcento(nome)))?.[1];
export const desenho = (nome, categoria = '') => `/comida/${achar(nome) || achar(categoria) || 'talheres'}.webp`;

// <${Foto} produto=${p} categoria="Lanches" />   ocupa o tamanho da caixa onde está
export const Foto = ({ produto, categoria }) => (produto.foto
  ? html`<img class="foto" src=${`/api/produtos/${produto.id}/foto?v=${produto.foto}`} alt="" loading="lazy" draggable="false" />`
  : html`<img class="foto desenho" src=${desenho(produto.nome, categoria)} alt="" loading="lazy" draggable="false" />`);
