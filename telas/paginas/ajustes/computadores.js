// AJUSTES > COMPUTADORES: para que serve este computador e como colocar outro
import { html, useDados, recado } from '/base.js';
import { Icone } from '/icones.js';
import { Parte } from '/paginas/ajustes/comum.js';
import { useUso, mudarUso } from '/computador.js';

const USOS = [['completo', 'loja', 'Vendas e gerência', 'Mostra tudo que a pessoa pode usar: caixa, mesas, delivery e o resto.'], ['retaguarda', 'grafico', 'Só retaguarda', 'Mostra relatórios, estoque, clientes e ajustes. Sem as telas de venda e sem o aviso de pedido novo.']];

export function Computadores({ a }) {
  const uso = useUso(), { dados } = useDados('/celulares'), endereco = dados?.enderecos[0]?.replace('http://', '');
  return html`<${Parte} a=${a}><div class="aj-blocos">
    <div class="cartao coluna"><h3>Para que serve este computador?</h3><p class="suave">Vale só para o aparelho que você está usando agora.</p>
      ${USOS.map(([v, icone, nome, ajuda]) => html`<button key=${v} type="button" class="escolha linha" style="text-align:left;padding:.8rem 1rem" aria-pressed=${uso === v} onClick=${() => { mudarUso(v); recado(v === 'retaguarda' ? 'Este computador agora é só da retaguarda' : 'Este computador agora mostra tudo'); }}><${Icone} nome=${icone} t="1.7" /><span>${nome}<small class="suave" style="display:block;font-weight:450">${ajuda}</small></span></button>`)}
      <p class="suave">Na retaguarda só entram o Admin e o gestor.</p></div>
    <div class="cartao coluna"><h3>Colocar outro computador</h3><ol style="margin:0;padding-left:1.4rem;display:grid;gap:.6rem"><li>Ligue o outro computador na <b>mesma rede</b> deste restaurante.</li><li>Instale o Mesa e Chapa nele.</li><li>Na primeira tela, escolha <b>É um terminal</b>. Ele acha o computador principal sozinho.</li><li>Entre com o seu usuário e a sua senha.</li></ol>
      ${endereco && html`<div><div class="suave">Se ele não achar, digite este endereço:</div><div class="forte" style="font-size:1.2rem">${endereco}</div></div>`}
      <p class="suave">Também dá para usar sem instalar: abra o endereço no navegador. Se não abrir, use <b>Liberar no Windows</b> em Celulares.</p></div></div><//>`;
}
