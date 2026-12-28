// AJUSTES > APLICATIVOS (só o Admin): iFood, 99Food e Uber Direct
import { html, useState, api, recado, Acao, Campo, SimNao, Janela } from '/base.js';

const TEXTO = { ifood: 'Os pedidos entram direto na tela Entregas.', '99food': 'Os pedidos entram direto na tela Entregas.', uber: 'Chama um entregador da Uber. Não recebe pedidos.' };

export function Aplicativos({ a }) {
  const [aberto, abrir] = useState(null);
  return html`<h2>Aplicativos de entrega</h2>
    <p class="aviso">Para ligar, é preciso pedir os dados de acesso a cada empresa e ter a aprovação dela (chamada de homologação). Sem isso, os pedidos não chegam.</p>
    <div class="aj-dois">${a.dados.integracoes.map((i) => html`<div key=${i.canal} class="aj-item coluna"><h3>${i.nome}</h3><p>${TEXTO[i.canal]}</p>
      <div><span class=${'etiqueta ' + (i.ativo ? 'azul' : '')}>${i.so_guarda ? 'Ainda não funciona' : i.ativo ? 'Ligado' : 'Desligado'}</span>${i.situacao && html`<div class="suave" style="margin-top:.4rem">${i.situacao}</div>`}</div>
      <button type="button" class="botao claro" aria-label=${'Configurar ' + i.nome} onClick=${() => abrir(i)}>Configurar</button></div>`)}</div>
    ${aberto && html`<${Configurar} a=${a} item=${aberto} fechar=${() => abrir(null)} />`}`;
}

function Configurar({ a, item, fechar }) {
  const [ativo, ligar] = useState(item.ativo), [campos, mudar] = useState({}), [erro, porErro] = useState('');
  const salvar = async () => {
    porErro('');
    try { await api('/integracoes/' + item.canal, { ativo, campos }); await a.recarregar(); recado('Salvo'); fechar(); } catch (e) { porErro(e.message); }
  };
  return html`<${Janela} titulo=${item.nome} fechar=${fechar}>
    ${item.so_guarda ? html`<p class="aviso">Ainda não dá para ligar. Você pode deixar os dados guardados para o futuro.</p>` : html`<${SimNao} nome=${`Receber pedidos do ${item.nome}?`} valor=${ativo} mudar=${ligar} />`}
    <p class="suave">Copie os dados do site da empresa para parceiros. Eles ficam guardados neste computador e não aparecem de novo.</p>
    ${item.campos.map((c) => html`<${Campo} key=${c.chave} nome=${c.nome} type=${c.chave === 'cliente_segredo' ? 'password' : 'text'} autocomplete=${c.chave === 'cliente_segredo' ? 'new-password' : 'off'} maxlength="500"
      placeholder=${c.preenchido ? 'já preenchido' : ''} ajuda=${c.preenchido ? 'Já preenchido. Só digite se quiser trocar.' : ''} valor=${campos[c.chave] || ''} mudar=${(v) => mudar((x) => ({ ...x, [c.chave]: v }))} />`)}
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
    <${Acao} classe="grande largo" fazer=${salvar}>Salvar<//><//>`;
}
