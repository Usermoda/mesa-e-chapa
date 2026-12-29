// =====================================================================
// APLICATIVO DO CLIENTE: começa aqui.
// Já tem restaurante escolhido? Abre o cardápio dele. Se não, mostra a lista e o jeito de achar um.
// =====================================================================
import { html, render, useState, useEffect, Janela, Acao, Campo, Confirmar } from '/base.js';
import { Icone } from '/icones.js';
import { restaurantes, aberto, andando, abrir, lembrar, tirar, arrumar, conferir, escolhendo, escolher } from '/publico/lugar.js';
import { Lojas } from '/lojas.js';
import { lerCodigo, ligarVoltar } from '/celular.js';

// O que o aplicativo guarda. O que cada restaurante faz com os dados está em Meus pedidos > Privacidade, dentro dele
function Sobre({ fechar }) {
  const [licencas, mudar] = useState(''); useEffect(() => { fetch('/licencas.txt').then((r) => r.text()).then(mudar, () => {}); }, []);
  return html`<${Janela} titulo="Privacidade" fechar=${fechar}><div class="coluna" style="gap:.9rem"><p>O Mesa e Chapa só mostra o cardápio e leva o pedido até o restaurante que você escolheu. Não há conta, propaganda nem rastreio.</p>
    <h3>Neste celular</h3><p>Ficam a lista de restaurantes, seu nome, celular, endereços e pedidos, separados por restaurante. O botão da lixeira apaga tudo de um restaurante.</p>
    <h3>O que vai para o restaurante</h3><p>Nome, celular, endereço e pedido, quando você pede. Ele é o responsável por esses dados, e o cardápio dele tem a página de privacidade. Quando o dono tem mais de uma loja, a rua e o número que você procura vão às lojas dele, para saber qual entrega aí. Elas não guardam essa busca.</p>
    <h3>Câmera e localização</h3><p>Só quando você toca no botão. A câmera lê o código do restaurante. A localização é aproximada e não sai do celular.</p>
    ${licencas && html`<details><summary>Licenças dos programas usados</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere;font-size:.8rem">${licencas}</pre></details>`}</div><//>`;
}

function Inicio() {
  const [lista, mudarLista] = useState(restaurantes), [digitar, mudarDigitar] = useState(false), [texto, mudar] = useState(''), [erro, porErro] = useState(''), [sair, perguntar] = useState(null), [sobre, verSobre] = useState(false);
  const [marca, mudarMarca] = useState(escolhendo);
  // Uma loja só: vai direto para o cardápio. Mais de uma do mesmo dono: mostra qual é a mais perto
  const entrar = (r) => { if (!r.rede) return abrir(r.casa); escolher(r.rede); mudarMarca(r); };
  const achar = async (t) => { porErro(''); try { const r = await conferir(arrumar(t)); lembrar(r); mudarLista(restaurantes()); entrar(r); } catch (e) { porErro(e.message); } };
  const camera = async () => { porErro(''); let t; try { t = await lerCodigo(); } catch (e) { mudarDigitar(true); return porErro(e.message); } if (t) await achar(t); };
  if (marca) return html`<${Lojas} r=${marca} voltar=${() => { escolher(null); mudarMarca(null); }} />`;
  return html`<div class="loja"><div class="tela"><header class="lugar"><img src="/icone.png" alt="" /><div><h1>Mesa e Chapa</h1><p>Peça direto do restaurante</p></div></header>
    <div class="tela-meio coluna" style="gap:1rem">
      ${lista.length > 0 ? html`<h2>Seus restaurantes</h2><div class="lugar-lista">${lista.map((r) => html`<div key=${r.casa} class="cartao lugar-loja">
          <button type="button" class="lugar-abrir" onClick=${() => entrar(r)}><span class="lugar-marca" style=${{ background: r.cor }}>${r.logo ? html`<img src=${r.logo} alt="" />` : html`<${Icone} nome="loja" />`}</span><span class="cresce"><b>${r.nome}</b>${andando(r) ? html`<br /><span class="suave">Pedido em andamento</span>` : r.rede && html`<br /><span class="suave">${r.rede.lojas.length} lojas</span>`}</span><${Icone} nome="avancar" /></button>
          <button type="button" class="lugar-tirar" aria-label=${`Tirar ${r.nome} da lista`} onClick=${() => perguntar(r)}><${Icone} nome="lixo" t="1.1" /></button></div>`)}</div>`
        : html`<div class="vazio"><${Icone} nome="cardapio" t="3" /><p>Aponte a câmera para o código do cartaz ou da embalagem do restaurante. O cardápio abre aqui.</p></div>`}
      ${digitar && html`<div class="cartao coluna"><${Campo} nome="Endereço do cardápio" ajuda="Está no cartaz e no link que o restaurante mandou" placeholder="cardapio.restaurante.com.br" inputmode="url" autocapitalize="none" autocomplete="off" spellcheck="false" valor=${texto} mudar=${(v) => { mudar(v); porErro(''); }} /><${Acao} classe="largo" disabled=${!texto.trim()} fazer=${() => achar(texto)}>Abrir o cardápio<//></div>`}
    </div>
    <div class="tela-pe coluna">${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" fazer=${camera}><${Icone} nome="camera" />Ler o código do restaurante<//>
      ${!digitar && html`<button type="button" class="botao claro largo" onClick=${() => mudarDigitar(true)}>Digitar o endereço</button>`}<button type="button" class="lugar-sobre" onClick=${() => verSobre(true)}>Privacidade</button></div></div>
    ${sobre && html`<${Sobre} fechar=${() => verSobre(false)} />`}
    ${sair && html`<${Confirmar} titulo=${`Tirar ${sair.nome}?`} texto="A sacola, os endereços e a lista de pedidos deste restaurante saem deste celular. O que já foi pedido continua com o restaurante." botao="Tirar" fechar=${() => perguntar(null)} fazer=${() => { tirar(sair); mudarLista(restaurantes()); perguntar(null); }} />`}</div>`;
}

ligarVoltar();
if (aberto()) import('/publico/app.js'); // as mesmas telas da página da internet
else { const lugar = document.getElementById('app'); lugar.textContent = ''; render(html`<${Inicio} />`, lugar); }
