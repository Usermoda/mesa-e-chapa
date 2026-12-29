// =====================================================================
// CONVITE PARA INSTALAR (PWA): aparece quando o celular abre o sistema
// pelo navegador, para deixar o ícone na tela inicial.
// O botão "Instalar" do próprio navegador só existe com HTTPS, e na rede do
// restaurante usamos HTTP. Por isso, quando ele não vem, mostramos o passo a passo.
// =====================================================================
import { html, useState, useEffect, Janela, Acao } from '/base.js';

let pedido = null; // guardado porque o navegador pode avisar antes de a tela existir
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); pedido = e; window.dispatchEvent(new Event('da-para-instalar')); });

const iphone = /iPhone|iPad/i.test(navigator.userAgent), android = /Android/i.test(navigator.userAgent);
const instalado = matchMedia('(display-mode: standalone)').matches || navigator.standalone || window.ImpressoraAndroid;

export function Convite({ nome, apk }) {
  const [aberto, abrir] = useState((iphone || android) && !instalado && !localStorage.getItem('convite-visto') && !location.hash.startsWith('#levar-'));
  const [pronto, mudarPronto] = useState(!!pedido);
  useEffect(() => { const f = () => mudarPronto(true); window.addEventListener('da-para-instalar', f); return () => window.removeEventListener('da-para-instalar', f); }, []);
  if (!aberto) return null;
  const fechar = () => { localStorage.setItem('convite-visto', '1'); abrir(false); };
  const passos = iphone
    ? html`<li>Abra esta página no <b>Safari</b>.</li><li>Toque em <b>Compartilhar</b> (o quadrado com uma seta para cima).</li><li>Escolha <b>Adicionar à Tela de Início</b> e toque em <b>Adicionar</b>.</li>`
    : html`<li>Toque nos <b>três pontinhos</b> do navegador.</li><li>Escolha <b>Adicionar à tela inicial</b>.</li><li>Confirme em <b>Adicionar</b> ou <b>Instalar</b>.</li>`;
  const botoes = html`${pronto ? html`<${Acao} classe="grande largo" fazer=${async () => { await pedido.prompt(); fechar(); }}>Instalar<//>` : html`<button type="button" class="botao grande largo" onClick=${fechar}>Entendi</button>`}
    ${android && apk && html`<a class="botao claro largo" href="/baixar">Prefiro baixar o aplicativo</a>`}`;
  return html`<${Janela} titulo="Colocar na tela inicial?" fechar=${fechar} pe=${botoes}>
    <p>Assim ${nome} abre com um toque, como um aplicativo.</p>
    ${!pronto && html`<ol style="margin:0;padding-left:1.4rem;display:grid;gap:.6rem">${passos}</ol>`}<//>`;
}
