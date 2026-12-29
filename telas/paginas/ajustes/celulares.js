// AJUSTES > CELULARES: como abrir o sistema no celular do garçom
import { html, useDados, recado, Acao, Espera } from '/base.js';
import { Parte, apiSemPressa } from '/paginas/ajustes/comum.js';

export function Celulares({ a }) {
  const { dados, erro } = useDados('/celulares');
  if (!dados) return html`<${Parte} a=${a}><${Espera} erro=${erro} /><//>`;
  const [principal, ...outros] = dados.enderecos;
  return html`<${Parte} a=${a}><div class="aj-blocos">
    <div class="cartao coluna"><h3>Usar no celular</h3>${!principal ? html`<p class="aviso">Este computador está sem rede. Ligue no Wi-Fi ou no cabo e abra esta tela de novo.</p>` : html`<div class="linha quebra" style="gap:1.2rem;align-items:flex-start">
      <img src=${dados.qr} alt="Código para abrir no celular" style="width:min(100%,12rem);border:1px solid var(--fio);border-radius:var(--raio)" />
      <div class="cresce coluna" style="flex-basis:15rem"><ol style="margin:0;padding-left:1.4rem;display:grid;gap:.6rem"><li>Ligue o celular no <b>mesmo Wi-Fi</b> deste computador.</li><li>Abra a câmera e aponte para o código.</li><li>Toque no endereço que aparecer.</li><li>${dados.apk ? html`Toque em <b>Baixar no celular</b>, instale e depois em <b>Já instalei, abrir agora</b>. O aplicativo já fica ligado a este computador.` : html`Toque em <b>Usar no navegador</b>. No menu do navegador, escolha <b>Adicionar à tela inicial</b>.`}</li></ol>
        <div><div class="suave">Se a câmera não abrir, digite no navegador:</div><div class="forte" style="font-size:1.2rem;overflow-wrap:anywhere">${principal}/baixar</div></div>
        ${outros.length > 0 && html`<div><div class="suave">Não abriu? Tente este:</div>${outros.map((e) => html`<div class="forte" style="overflow-wrap:anywhere">${e}/baixar</div>`)}</div>`}</div></div>`}</div>
    <div class="cartao coluna"><h3>O celular não abre?</h3><p>Deixe o computador principal ligado, com o programa aberto. Confira se o celular está no mesmo Wi-Fi.</p>
      ${a.eu.papel === 'admin' ? html`<p>Se ainda não abrir, o Windows pode estar bloqueando. Toque no botão e responda <b>Sim</b> na janela que aparece no computador.</p><${Acao} classe="claro" fazer=${async () => { await apiSemPressa('/celulares/liberar', {}); recado('Liberado. Tente abrir no celular.'); }}>Liberar no Windows<//>` : html`<p>Se ainda não abrir, peça ao Admin para liberar no Windows.</p>`}</div></div><//>`;
}
