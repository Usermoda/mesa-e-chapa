// AJUSTES > CELULARES: como abrir o sistema no celular do garçom
import { html, useState, useDados, api, recado, Acao, Campo, Confirmar, Espera } from '/base.js';
import { Parte, apiSemPressa } from '/paginas/ajustes/comum.js';

export function Celulares({ a }) {
  const { dados, erro, recarregar } = useDados('/celulares');
  if (!dados) return html`<${Parte} a=${a}><${Espera} erro=${erro} /><//>`;
  const [principal, ...outros] = dados.enderecos;
  const passoFinal = dados.apk ? html`Toque em <b>Baixar no celular</b>, instale e depois em <b>Já instalei, abrir agora</b>.` : html`Toque em <b>Usar no navegador</b>.`;
  return html`<${Parte} a=${a}><div class="aj-blocos">
    ${dados.online && html`<div class="cartao coluna"><h3>Pela internet</h3><div class="linha quebra" style="gap:1.2rem;align-items:flex-start">
      <img src=${dados.qr_online} alt="Código para abrir pela internet" style="width:min(100%,12rem);border:1px solid var(--fio);border-radius:var(--raio)" />
      <div class="cresce coluna" style="flex-basis:15rem"><p>Funciona em qualquer lugar. Bom para o <b>motoboy</b> e para ver o restaurante de casa.</p><ol style="margin:0;padding-left:1.4rem;display:grid;gap:.6rem"><li>Abra a câmera e aponte para o código.</li><li>${passoFinal}</li></ol>
        <div><div class="suave">Ou digite no navegador:</div><div class="forte" style="font-size:1.1rem;overflow-wrap:anywhere">${dados.online}/baixar</div></div></div></div></div>`}
    <div class="cartao coluna"><h3>${dados.online ? 'Pelo Wi-Fi do restaurante' : 'Usar no celular'}</h3>${dados.online && html`<p>Continua funcionando mesmo se a internet cair. É o melhor para os <b>garçons</b>.</p>`}${!principal ? html`<p class="aviso">Este computador está sem rede. Ligue no Wi-Fi ou no cabo e abra esta tela de novo.</p>` : html`<div class="linha quebra" style="gap:1.2rem;align-items:flex-start">
      <img src=${dados.qr} alt="Código para abrir no celular" style="width:min(100%,12rem);border:1px solid var(--fio);border-radius:var(--raio)" />
      <div class="cresce coluna" style="flex-basis:15rem"><ol style="margin:0;padding-left:1.4rem;display:grid;gap:.6rem"><li>Ligue o celular no <b>mesmo Wi-Fi</b> deste computador.</li><li>Abra a câmera e aponte para o código.</li><li>Toque no endereço que aparecer.</li><li>${dados.apk ? html`Toque em <b>Baixar no celular</b>, instale e depois em <b>Já instalei, abrir agora</b>. O aplicativo já fica ligado a este computador.` : html`Toque em <b>Usar no navegador</b>. No menu do navegador, escolha <b>Adicionar à tela inicial</b>.`}</li></ol>
        <div><div class="suave">Se a câmera não abrir, digite no navegador:</div><div class="forte" style="font-size:1.2rem;overflow-wrap:anywhere">${principal}/baixar</div></div>
        ${outros.length > 0 && html`<div><div class="suave">Não abriu? Tente este:</div>${outros.map((e) => html`<div class="forte" style="overflow-wrap:anywhere">${e}/baixar</div>`)}</div>`}</div></div>`}</div>
    <div class="cartao coluna"><h3>O celular não abre?</h3><p>Deixe o computador principal ligado, com o programa aberto. Confira se o celular está no mesmo Wi-Fi.</p>
      ${a.eu.papel === 'admin' ? html`<p>Se ainda não abrir, o Windows pode estar bloqueando. Toque no botão e responda <b>Sim</b> na janela que aparece no computador.</p><${Acao} classe="claro" fazer=${async () => { await apiSemPressa('/celulares/liberar', {}); recado('Liberado. Tente abrir no celular.'); }}>Liberar no Windows<//>` : html`<p>Se ainda não abrir, peça ao Admin para liberar no Windows.</p>`}</div>
    ${a.eu.papel === 'admin' && html`<${Internet} atual=${dados.online} recarregar=${recarregar} />`}</div><//>`;
}

// Endereço do túnel do Cloudflare. O servidor só aceita depois de provar que o endereço chega neste computador.
function Internet({ atual, recarregar }) {
  const [endereco, mudar] = useState(''), [erro, porErro] = useState(''), [pergunta, perguntar] = useState(false);
  const ligar = async () => { porErro(''); try { await api('/online', { endereco }); await recarregar(); mudar(''); recado('Pronto. O sistema já abre pela internet.'); } catch (e) { porErro(e.message); } };
  return html`<div class="cartao coluna"><h3>Usar pela internet</h3>
    ${atual ? html`<p><span class="etiqueta verde">Ligado</span></p><p class="forte" style="overflow-wrap:anywhere">${atual}</p><p>Só entra quem tem usuário e senha. Depois de 5 senhas erradas, é preciso esperar.</p>
        <button type="button" class="botao claro" onClick=${() => perguntar(true)}>Desligar</button>`
      : html`<p>Abre o sistema fora do restaurante. Precisa de um túnel do Cloudflare ligado neste computador. Se não tem, deixe desligado: tudo funciona normal no Wi-Fi.</p>
        <${Campo} nome="Endereço do túnel" placeholder="https://pedidos.seurestaurante.com.br" valor=${endereco} mudar=${mudar} inputmode="url" autocomplete="off" autocapitalize="none" spellcheck=${false} maxlength="200" />
        ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} disabled=${!endereco.trim()} fazer=${ligar}>Testar e ligar<//>`}
    ${pergunta && html`<${Confirmar} titulo="Desligar o uso pela internet?" texto="Quem está fora do restaurante perde o acesso agora. No Wi-Fi continua tudo igual." botao="Desligar" fechar=${() => perguntar(false)} fazer=${async () => { await api('/online', null, 'DELETE'); await recarregar(); recado('Desligado'); }} />`}</div>`;
}
