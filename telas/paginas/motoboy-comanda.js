// =====================================================================
// MOTOBOY > ESCANEAR COMANDAS: marca os pedidos pelo QR Code do papel
//
// No aplicativo Android a câmera abre numa janela dele (window.CameraAndroid).
// No navegador: ao vivo quando o endereço é https; senão, tira uma foto.
// =====================================================================
import { html, useState, useEffect, useRef, Janela, Campo, Acao } from '/base.js';
import { Icone } from '/icones.js';
import { temCamera, ligarCamera, lerFoto } from '/leitor.js';

// "http://192.168.0.10:8090/#levar-123" vira 123. É o id da venda, que nunca se repete. O título do papel tem outro número, o que volta para 1 todo dia (servidor/sequencia.js).
// Só o fim importa: o endereço do computador pode ter mudado. "MC-PEDIDO:123" é das comandas impressas até a versão 0.6.0
export function pedidoDoCodigo(texto) { const m = /^(?:MC-PEDIDO:|https?:\/\/[^\s#]+#levar-)(\d{1,9})$/i.exec(String(texto).trim()); return m ? Number(m[1]) : null; }

// lido(texto) ou lido('', número digitado) devolve { ok, texto } com o que mostrar para a pessoa
// online = endereço da internet, se o restaurante usa: por ele a câmera ao vivo funciona
export function Escanear({ lido, quantos, online, fechar }) {
  const noAplicativo = !!window.CameraAndroid, antigo = !noAplicativo && (!!window.TelasAndroid || /; wv\)/.test(navigator.userAgent)), // aplicativo de antes da 0.6, sem a câmera
    android = /Android/i.test(navigator.userAgent), aoVivo = !noAplicativo && !antigo && temCamera();
  const atalho = navigator.standalone === true; // atalho na tela de início do iPhone: a câmera comum abre o Safari, que tem outra entrada
  const [aviso, avisar] = useState(null), [lendo, porLendo] = useState(false), [semCamera, porErro] = useState(''), [numero, digitar] = useState('');
  const video = useRef(), foto = useRef(), atual = useRef(lido); atual.current = lido;
  const ler = async (texto, digitado) => { const r = await atual.current(texto, digitado); avisar(r); if (r.ok) navigator.vibrate?.(80); return r; };

  // Aplicativo: ele mostra a câmera por cima e avisa cada código que leu
  useEffect(() => {
    if (!noAplicativo) return;
    const codigo = async (e) => { const r = await ler(e.detail); window.CameraAndroid.mostrar(r.texto, r.ok); };
    const erro = (e) => porErro(e.detail);
    window.addEventListener('codigo', codigo); window.addEventListener('camera-erro', erro); window.addEventListener('camera-fechou', fechar);
    window.CameraAndroid.abrir();
    return () => { window.removeEventListener('codigo', codigo); window.removeEventListener('camera-erro', erro); window.removeEventListener('camera-fechou', fechar); window.CameraAndroid.fechar(); };
  }, []);
  useEffect(() => {
    if (!aoVivo) return; let parar, saiu = false;
    ligarCamera(video.current, (texto) => ler(texto)).then((p) => { if (saiu) p(); else parar = p; }).catch(() => porErro('Não consegui abrir a câmera. Veja se o navegador tem permissão para usar a câmera.'));
    return () => { saiu = true; parar?.(); };
  }, []);

  const daFoto = async (e) => {
    const campo = e.target, arquivo = campo.files[0]; if (!arquivo) return;
    porLendo(true); avisar(null); await new Promise((ok) => setTimeout(ok, 30)); // mostra o "Lendo" antes de começar
    const texto = await lerFoto(arquivo, (x) => !!pedidoDoCodigo(x)); campo.value = ''; porLendo(false);
    if (texto) await ler(texto); else avisar({ ok: false, texto: 'Não achei o código na foto. Chegue mais perto do código, com luz, e tente de novo. Ou digite o número.' });
  };
  const doNumero = async () => { const r = await ler('', Number(numero)); if (r.ok) digitar(''); };
  return html`<${Janela} titulo="Escanear comandas" fechar=${fechar} pe=${html`<button type="button" class="botao grande largo" onClick=${fechar}>${quantos ? `Pronto (${quantos === 1 ? '1 pedido' : `${quantos} pedidos`})` : 'Pronto'}</button>`}>
    ${aviso && html`<p class=${'aviso' + (aviso.ok ? ' certo' : ' erro')} role="status">${aviso.texto}</p>`}
    ${semCamera && html`<p class="aviso erro" role="alert">${semCamera}</p>`}
    ${semCamera && noAplicativo && html`<button type="button" class="botao grande largo" onClick=${() => { porErro(''); window.CameraAndroid.abrir(); }}><${Icone} nome="camera" t="1.2" />Abrir a câmera de novo</button>`}
    ${antigo && html`<p class="aviso">Para usar a câmera, baixe de novo o aplicativo no caixa: Ajustes, Celulares. Enquanto isso, digite o número.</p>`}
    ${aoVivo && !semCamera && html`<video ref=${video} muted playsinline style="width:100%;max-height:42vh;object-fit:cover;border-radius:var(--raio);background:#000"></video><p class="suave">Aponte para o código do motoboy, no fim da comanda. Pode ler uma atrás da outra.</p>`}
    ${!noAplicativo && !antigo && (!aoVivo || semCamera) && html`
      ${android && !aoVivo && html`<div class="aviso certo coluna"><div><b>Escaneie direto pelo aplicativo.</b> Aqui no navegador, o celular não deixa abrir a câmera ao vivo.</div><a class="botao grande largo" href="/baixar"><${Icone} nome="celular" t="1.2" />Usar o aplicativo</a></div>`}
      ${!android && !aoVivo && (online ? html`<div class="aviso certo coluna"><div><b>A câmera ao vivo funciona pelo endereço da internet.</b> Abra, entre com seu usuário e coloque esse na tela de início, no lugar deste.</div><a class="botao claro largo" href=${online} target="_blank" rel="noopener">Abrir pela internet</a></div>`
        : html`<p><b>Por que foto?</b> Na rede do restaurante, este celular não deixa o programa abrir a câmera ao vivo.</p>`)}
      <p>${android ? 'Ou aponte' : html`<b>Para escanear direto,</b> aponte`} a câmera do próprio celular para o código da comanda: o pedido abre já marcado${atalho && ', no Safari. Entre lá uma vez e siga a rota por ele'}.</p><input ref=${foto} type="file" accept="image/*" capture="environment" hidden onChange=${daFoto} />
      <button type="button" class=${`botao largo ${android ? 'claro' : 'grande'}`} disabled=${lendo} onClick=${() => foto.current.click()}><${Icone} nome="camera" t="1.2" />${lendo ? 'Lendo a foto...' : aviso?.ok ? 'Tirar foto da próxima' : 'Tirar foto da comanda'}</button>`}
    <form class="linha" style="align-items:flex-end" onSubmit=${(e) => { e.preventDefault(); if (Number(numero)) doNumero(); }}><div class="cresce"><${Campo} nome="Ou digite o número do pedido" inputmode="numeric" maxlength="9" autocomplete="off" valor=${numero} mudar=${(v) => digitar(v.replace(/\D/g, ''))} /></div>
      <${Acao} classe="claro" disabled=${!Number(numero)} fazer=${doNumero}>Marcar<//></form><//>`;
}
