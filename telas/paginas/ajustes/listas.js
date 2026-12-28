// AJUSTES > BAIRROS E TAXAS  e  AJUSTES > FORMAS DE PAGAMENTO
import { html, useState, reais, centavos, paraCampo, Campo, CampoDinheiro, Lista } from '/base.js';
import { Ficha } from '/paginas/ajustes/comum.js';

export function Bairros({ a }) {
  const [aberto, abrir] = useState(null), item = aberto === 'novo' ? null : aberto;
  const lista = [...a.dados.bairros].sort((x, y) => x.nome.localeCompare(y.nome, 'pt-BR'));
  return html`<h2>Quanto custa entregar em cada bairro?</h2>
    <button type="button" class="botao grande" onClick=${() => abrir('novo')}>Cadastrar um bairro</button>
    <div>${lista.map((b) => html`<div key=${b.id} class="linha quebra aj-linha"><span class="forte cresce" style="flex-basis:9rem">${b.nome}</span><span class="forte valor">${reais(b.taxa)}</span><button type="button" class="botao claro" aria-label=${'Mudar ' + b.nome} onClick=${() => abrir(b)}>Mudar</button></div>`)}
      ${!lista.length && html`<p class="centro suave">Nenhum bairro ainda. Sem bairro não dá para fazer entregas.</p>`}</div>
    ${aberto && html`<${Ficha} a=${a} tabela="bairros" item=${item} titulo=${item ? 'Mudar bairro' : 'Novo bairro'} fechar=${() => abrir(null)} apagar=${`Não vai mais dar para entregar em ${item?.nome}.`}
      inicial=${{ nome: item?.nome || '', taxa: item ? paraCampo(item.taxa) : '' }}
      montar=${(f) => { const taxa = centavos(f.taxa); if (taxa === null) throw new Error('Taxa: digite um valor, como 8,00.'); return { nome: f.nome.trim(), taxa }; }}
      campos=${(f, m) => html`<${Campo} nome="Nome do bairro" valor=${f.nome} mudar=${m('nome')} maxlength="80" />
        <${CampoDinheiro} nome="Taxa de entrega (R$)" ajuda="Se a entrega é grátis, digite 0." valor=${f.taxa} mudar=${m('taxa')} />`} />`}`;
}

const TIPOS = [['dinheiro', 'Dinheiro (tem troco)'], ['pix', 'Pix'], ['debito', 'Cartão de débito'], ['credito', 'Cartão de crédito'], ['outro', 'Outro (vale, fiado...)']];
export function Formas({ a }) {
  const [aberta, abrir] = useState(null), item = aberta === 'nova' ? null : aberta;
  return html`<h2>Como o cliente pode pagar?</h2>
    <button type="button" class="botao grande" onClick=${() => abrir('nova')}>Criar forma de pagamento</button>
    <div>${a.dados.formas_pagamento.map((x) => html`<div key=${x.id} class="linha quebra aj-linha"><div class="cresce" style="flex-basis:11rem"><div class="forte">${x.nome}</div><div class="suave">${TIPOS.find(([t]) => t === x.tipo)[1]}</div></div><button type="button" class="botao claro" aria-label=${'Mudar ' + x.nome} onClick=${() => abrir(x)}>Mudar</button></div>`)}</div>
    ${aberta && html`<${Ficha} a=${a} tabela="formas_pagamento" item=${item} titulo=${item ? 'Mudar forma de pagamento' : 'Nova forma de pagamento'} fechar=${() => abrir(null)} apagar=${`${item?.nome} não vai mais aparecer na hora de receber.`}
      inicial=${{ nome: item?.nome || '', tipo: item?.tipo || 'pix' }} montar=${(f) => ({ ...f, nome: f.nome.trim() })}
      campos=${(f, m) => html`<${Campo} nome="Nome" ajuda="Exemplo: Vale-refeição." valor=${f.nome} mudar=${m('nome')} maxlength="40" />
        <${Lista} nome="Que tipo é?" ajuda="Só o tipo Dinheiro calcula troco e conta na gaveta." valor=${f.tipo} mudar=${m('tipo')} opcoes=${TIPOS} />`} />`}`;
}
