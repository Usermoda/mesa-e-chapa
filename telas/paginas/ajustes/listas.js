// AJUSTES > FORMAS DE PAGAMENTO
import { html, useState, Campo, Lista } from '/base.js';
import { Icone } from '/icones.js';
import { Ficha, Parte, Novo, Mudar } from '/paginas/ajustes/comum.js';

const TIPOS = [['dinheiro', 'Dinheiro (tem troco)'], ['pix', 'Pix'], ['debito', 'Cartão de débito'], ['credito', 'Cartão de crédito'], ['outro', 'Outro (vale, fiado...)']];
const ICONES = { dinheiro: 'dinheiro', pix: 'pix', debito: 'cartao', credito: 'cartao', outro: 'conta' };
export function Formas({ a }) {
  const [aberta, abrir] = useState(null), item = aberta === 'nova' ? null : aberta;
  return html`<${Parte} a=${a} botao=${html`<${Novo} abrir=${() => abrir('nova')}>Nova forma<//>`}>
    <div class="aj-cartoes">${a.dados.formas_pagamento.map((x) => html`<div key=${x.id} class="cartao"><div class="linha quebra"><div class="linha" style="flex:1 1 8.5rem"><span class="aj-simbolo"><${Icone} nome=${ICONES[x.tipo]} /></span><div class="cresce"><div class="forte">${x.nome}</div><div class="suave">${TIPOS.find(([t]) => t === x.tipo)[1]}</div></div></div>
      <${Mudar} nome=${x.nome} abrir=${() => abrir(x)} /></div></div>`)}</div>
    ${aberta && html`<${Ficha} a=${a} tabela="formas_pagamento" item=${item} titulo=${item ? 'Mudar forma de pagamento' : 'Nova forma de pagamento'} fechar=${() => abrir(null)} apagar=${`${item?.nome} não vai mais aparecer na hora de receber.`}
      inicial=${{ nome: item?.nome || '', tipo: item?.tipo || 'pix' }} montar=${(f) => ({ ...f, nome: f.nome.trim() })}
      campos=${(f, m) => html`<${Campo} nome="Nome" ajuda="Exemplo: Vale-refeição." valor=${f.nome} mudar=${m('nome')} maxlength="40" />
        <${Lista} nome="Que tipo é?" ajuda="Só o tipo Dinheiro calcula troco e conta na gaveta." valor=${f.tipo} mudar=${m('tipo')} opcoes=${TIPOS} />`} />`}<//>`;
}
