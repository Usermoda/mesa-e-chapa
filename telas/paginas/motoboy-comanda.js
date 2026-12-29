// =====================================================================
// MOTOBOY > ESCANEAR COMANDAS: marca os pedidos pelo QR Code do papel
//
// No aplicativo Android a câmera abre numa janela dele (window.CameraAndroid).
// No navegador: ao vivo quando o endereço é https; senão, tira uma foto.
// =====================================================================
import { html, useState, useEffect, useRef, Janela, Campo, Acao } from '/base.js';
import { Icone } from '/icones.js';
import { temCamera, ligarCamera, lerFoto } from '/leitor.js';

// "http://192.168.0.10:8090/#levar-123" vira 123. O número é o mesmo do título do papel (impresso em servidor/impressao.js).
// Só o número importa: o endereço do computador pode ter mudado. "MC-PEDIDO:123" é das comandas impressas até a versão 0.6.0
export function pedidoDoCodigo(texto) { const m = /^(?:MC-PEDIDO:|https?:\/\/[^\s#]+#levar-)(\d{1,9})$/i.exec(String(texto).trim()); return m ? Number(m[1]) : null; }

// lido(texto) devolve { ok, texto } com o que mostrar para a pessoa
export function Escanear({ lido, quantos, fechar }) {
  const noAplicativo = !!window.CameraAndroid, antigo = !noAplicativo && !!window.TelasAndroid, aoVivo = !noAplicativo && !antigo && temCamera();
  const [aviso, avisar] = useState(null), [semCamera, porErro] = useState(''), [numero, digitar] = useState('');
  const video = useRef(), foto = useRef(), atual = useRef(lido); atual.current = lido;
  const ler = async (texto) => { const r = await atual.current(texto); avisar(r); if (r.ok) navigator.vibrate?.(80); return r; };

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
    ligarCamera(video.current, ler).then((p) => { if (saiu) p(); else parar = p; }).catch(() => porErro('Não consegui abrir a câmera. Veja se o navegador tem permissão para usar a câmera.'));
    return () => { saiu = true; parar?.(); };
  }, []);

  const daFoto = async (e) => {
    const arquivo = e.target.files[0]; e.target.value = ''; if (!arquivo) return;
    const texto = await lerFoto(arquivo);
    if (texto) await ler(texto); else avisar({ ok: false, texto: 'Não achei o código na foto. Chegue mais perto e tente de novo.' });
  };
  const doNumero = async () => { const r = await ler('MC-PEDIDO:' + numero.trim()); if (r.ok) digitar(''); };
  return html`<${Janela} titulo="Escanear comandas" fechar=${fechar} pe=${html`<button type="button" class="botao grande largo" onClick=${fechar}>${quantos ? `Pronto (${quantos === 1 ? '1 pedido' : `${quantos} pedidos`})` : 'Pronto'}</button>`}>
    ${aviso && html`<p class=${'aviso' + (aviso.ok ? ' certo' : ' erro')} role="status">${aviso.texto}</p>`}
    ${semCamera && html`<p class="aviso erro" role="alert">${semCamera}</p>`}
    ${antigo && html`<p class="aviso">Para usar a câmera, baixe de novo o aplicativo no caixa: Ajustes, Celulares. Enquanto isso, digite o número.</p>`}
    ${aoVivo && !semCamera && html`<video ref=${video} muted playsinline style="width:100%;max-height:42vh;object-fit:cover;border-radius:var(--raio);background:#000"></video><p class="suave">Aponte para o código do motoboy, no fim da comanda. Pode ler uma atrás da outra.</p>`}
    ${!noAplicativo && !antigo && (!aoVivo || semCamera) && html`<p>Tire uma foto do código do motoboy, no fim da comanda.</p><input ref=${foto} type="file" accept="image/*" capture="environment" hidden onChange=${daFoto} />
      <button type="button" class="botao grande largo" onClick=${() => foto.current.click()}><${Icone} nome="camera" t="1.2" />Tirar foto da comanda</button>`}
    <form class="linha" style="align-items:flex-end" onSubmit=${(e) => { e.preventDefault(); if (numero) doNumero(); }}><div class="cresce"><${Campo} nome="Ou digite o número do pedido" inputmode="numeric" maxlength="9" autocomplete="off" valor=${numero} mudar=${(v) => digitar(v.replace(/\D/g, ''))} /></div>
      <${Acao} classe="claro" disabled=${!numero} fazer=${doNumero}>Marcar<//></form><//>`;
}
