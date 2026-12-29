// AJUSTES > APLICATIVOS (só o Admin): iFood, 99Food, Zé Delivery (em espera) e Uber Direct
import { html, useState, api, recado, Acao, Campo, SimNao, Janela } from '/base.js';
import { Icone } from '/icones.js';
import { Parte } from '/paginas/ajustes/comum.js';
import { AvisoNesteAparelho } from '/pedido-novo.js';

const TEXTO = { ifood: 'Os pedidos entram direto na tela Entregas.', '99food': 'Os pedidos entram direto na tela Entregas.', ze_delivery: 'Em espera. Já dá para guardar os dados da sua loja. Os pedidos ainda não chegam aqui.', uber: 'Chama um entregador da Uber. Não recebe pedidos.' };

export function Aplicativos({ a }) {
  const [aberto, abrir] = useState(null);
  return html`<${Parte} a=${a}>
    <p class="aviso">Para ligar, é preciso pedir os dados de acesso a cada empresa e ter a aprovação dela (chamada de homologação). Sem isso, os pedidos não chegam. Com os dados preenchidos, também dá para trazer os produtos em <b>Cardápio</b>, no botão <b>Copiar cardápio</b>.</p>
    <div class="aj-cartoes">${a.dados.integracoes.map((i) => html`<div key=${i.canal} class="cartao"><div class="coluna" style="gap:.5rem"><div class="linha entre quebra"><h3>${i.nome}</h3><span class=${'etiqueta ' + (i.ativo ? 'verde' : '')}>${!i.liberado ? 'Fora do plano' : i.canal === 'ze_delivery' ? 'Em espera' : i.so_guarda ? 'Ainda não funciona' : i.ativo ? 'Ligado' : 'Desligado'}</span></div>
        <p class="suave">${TEXTO[i.canal]}</p>${!i.liberado && html`<p>Não faz parte do seu plano.</p>`}${i.ativo && html`<p>${i.aceitar ? 'Aceita sozinho e manda para a cozinha' : 'Espera alguém aceitar'}</p>`}${i.situacao && html`<p>${i.situacao}</p>`}</div>
      <button type="button" class="botao claro" aria-label=${'Configurar ' + i.nome} onClick=${() => abrir(i)}><${Icone} nome="ajustes" t="1.1" />Configurar</button></div>`)}
      <div class="cartao coluna aj-ligas"><h3>Aviso de pedido novo</h3><${AvisoNesteAparelho} /></div></div>
    ${aberto && html`<${Configurar} a=${a} item=${aberto} fechar=${() => abrir(null)} />`}<//>`;
}

function Configurar({ a, item, fechar }) {
  const [ativo, ligar] = useState(item.ativo), [aceitar, mudarAceitar] = useState(item.aceitar), [campos, mudar] = useState({}), [erro, porErro] = useState('');
  const salvar = async () => {
    porErro('');
    try { await api('/integracoes/' + item.canal, { ativo, aceitar, campos }); await a.recarregar(); recado('Salvo'); fechar(); } catch (e) { porErro(e.message); }
  };
  return html`<${Janela} titulo=${item.nome} fechar=${fechar} pe=${html`
      ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" fazer=${salvar}>Salvar<//>`}>
    ${item.so_guarda ? html`<p class="aviso">Ainda não dá para ligar. Você pode deixar os dados guardados para o futuro.</p>` : html`<${SimNao} nome=${`Receber pedidos do ${item.nome}?`} valor=${ativo} mudar=${ligar} />
      <${SimNao} nome="Aceitar sozinho" ajuda="Sim: a comanda sai na cozinha na hora. Não: aparece um aviso na tela para alguém aceitar." valor=${aceitar} mudar=${mudarAceitar} />`}
    <p class="suave">Copie os dados do site da empresa para parceiros. Eles ficam guardados neste computador e não aparecem de novo.</p>
    ${item.campos.map((c) => html`<${Campo} key=${c.chave} nome=${c.nome} type=${c.chave === 'cliente_segredo' ? 'password' : 'text'} autocomplete=${c.chave === 'cliente_segredo' ? 'new-password' : 'off'} maxlength="500"
      placeholder=${c.preenchido ? 'já preenchido' : ''} ajuda=${c.preenchido ? 'Já preenchido. Só digite se quiser trocar.' : c.opcional ? 'Pode deixar vazio. Só preencha se a empresa passar outro.' : ''} valor=${campos[c.chave] || ''} mudar=${(v) => mudar((x) => ({ ...x, [c.chave]: v }))} />`)}
  <//>`;
}
