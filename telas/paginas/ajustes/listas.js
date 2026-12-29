// AJUSTES > BAIRROS E TAXAS  e  AJUSTES > FORMAS DE PAGAMENTO
import { html, useState, reais, centavos, paraCampo, Campo, CampoDinheiro, Lista } from '/base.js';
import { Icone } from '/icones.js';
import { Ficha, Parte, Novo, Mudar } from '/paginas/ajustes/comum.js';

export function Bairros({ a }) {
  const [aberto, abrir] = useState(null), item = aberto === 'novo' ? null : aberto;
  const lista = [...a.dados.bairros].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
  return html`<${Parte} a=${a} botao=${html`<${Novo} abrir=${() => abrir('novo')}>Novo bairro<//>`}>
    ${lista.length ? html`<div class="aj-cartoes">${lista.map((b) => html`<div key=${b.id} class="cartao"><div class="linha quebra"><div class="linha" style="flex:1 1 8.5rem"><span class="aj-simbolo"><${Icone} nome="lugar" /></span><div class="cresce"><div class="forte">${b.nome}</div><div class="suave valor">${b.taxa ? reais(b.taxa) : 'Entrega grátis'}</div></div></div>
        <${Mudar} nome=${b.nome} abrir=${() => abrir(b)} /></div></div>`)}</div>`
      : html`<div class="vazio"><${Icone} nome="bairro" t="3" /><p>Nenhum bairro ainda. Sem bairro não dá para fazer entregas.</p></div>`}
    ${aberto && html`<${Ficha} a=${a} tabela="bairros" item=${item} titulo=${item ? 'Mudar bairro' : 'Novo bairro'} fechar=${() => abrir(null)} apagar=${`Não vai mais dar para entregar em ${item?.nome}.`}
      inicial=${{ nome: item?.nome || '', taxa: item ? paraCampo(item.taxa) : '' }}
      montar=${(f) => { const taxa = centavos(f.taxa); if (taxa === null) throw new Error('Taxa: digite um valor, como 8,00.'); return { nome: f.nome.trim(), taxa }; }}
      campos=${(f, m) => html`<${Campo} nome="Nome do bairro" valor=${f.nome} mudar=${m('nome')} maxlength="80" />
        <${CampoDinheiro} nome="Taxa de entrega (R$)" ajuda="Se a entrega é grátis, digite 0." valor=${f.taxa} mudar=${m('taxa')} />`} />`}<//>`;
}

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
