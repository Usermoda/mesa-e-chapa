// =====================================================================
// AVISOS DO PEDIDO no celular do cliente.
//   Com a página fechada: o navegador recebe o aviso do restaurante (precisa de permissão e do endereço https)
//   Com a página aberta:  toca um som e treme quando o pedido muda. Funciona em qualquer celular
// =====================================================================
import { html, useState, useEffect, useRef } from '/base.js';
import { Icone } from '/icones.js';
import { pedir, usePagina } from '/publico/base.js';
import { noApp } from '/publico/lugar.js';

const IPHONE = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const NO_ATALHO = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
// No aplicativo das lojas este caminho não existe: o aviso de lá é outro e ainda não foi feito. A tela toca enquanto estiver aberta.
const SEGURO = !noApp && window.isSecureContext && 'serviceWorker' in navigator;
const CONSEGUE = SEGURO && 'PushManager' in window && 'Notification' in window;

const bytes = (t) => Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const letras = (b) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

// Pede ao navegador um endereço para os avisos e manda para o restaurante
async function inscrever(codigo, chave) {
  const registro = await Promise.race([navigator.serviceWorker.ready, new Promise((_, falhou) => setTimeout(() => falhou(new Error('demorou')), 10_000))]);
  let s = await registro.pushManager.getSubscription();
  if (s && letras(s.options.applicationServerKey) !== chave) { await s.unsubscribe(); s = null; } // era de uma instalação antiga
  s ||= await registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(chave) });
  const { endpoint, keys } = s.toJSON();
  return (await pedir(`/pedidos/${codigo}/avisar`, { endereco: endpoint, p256dh: keys.p256dh, auth: keys.auth })).ok;
}
export const desligarAvisos = async () => { try { await (await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription())?.unsubscribe(); } catch { /* não havia nada ligado */ } };

// Duas notas, feitas na hora pelo navegador
let som = null;
function tocar() {
  try {
    som ||= new AudioContext(); if (som.state === 'suspended') som.resume();
    [[784, 0], [1047, 0.2]].forEach(([nota, quando]) => { const t = som.currentTime + quando, o = som.createOscillator(), v = som.createGain(); o.frequency.value = nota;
      v.gain.setValueAtTime(0.0001, t); v.gain.exponentialRampToValueAtTime(0.4, t + 0.02); v.gain.exponentialRampToValueAtTime(0.0001, t + 0.35); o.connect(v).connect(som.destination); o.start(t); o.stop(t + 0.36); });
  } catch { /* celular sem som */ }
  navigator.vibrate?.([200, 100, 200]); window.dispatchEvent(new Event('avisou'));
}

// situacao: '' (nada a oferecer), 'pedir', 'ligado', 'bloqueado' ou 'iphone' (falta colocar na tela de início)
export function useAvisos(codigo, frase, etapa, acabou) {
  const { loja } = usePagina(), chave = loja.avisos;
  const [situacao, mudar] = useState(() => (!chave ? '' : CONSEGUE ? { granted: '', denied: 'bloqueado' }[Notification.permission] ?? 'pedir' : IPHONE && SEGURO && !NO_ATALHO ? 'iphone' : ''));
  const [erro, porErro] = useState(''), antes = useRef(null);
  const inscrito = async () => { porErro(''); try { if (await inscrever(codigo, chave)) mudar('ligado'); } catch { mudar('pedir'); porErro('Não consegui ligar os avisos neste navegador. Deixe esta página aberta: ela toca quando o pedido mudar.'); } };
  // Já deu permissão num pedido anterior: liga sozinho para este
  useEffect(() => { if (etapa && !acabou && chave && CONSEGUE && Notification.permission === 'granted') inscrito(); }, [codigo, !!etapa]);
  // O navegador só deixa perguntar logo depois do toque: por isso a pergunta é a primeira coisa
  const ligar = async () => { const r = await Notification.requestPermission(); if (r === 'granted') return inscrito(); mudar(r === 'denied' ? 'bloqueado' : 'pedir'); };
  // Mudou com a página aberta: toca (se o aviso do celular já não for tocar) e escreve no título da aba
  useEffect(() => {
    if (!etapa) return;
    if (antes.current && antes.current !== etapa) { if (situacao !== 'ligado') tocar(); document.title = `${frase} - ${loja.nome}`; }
    antes.current = etapa;
  }, [etapa]);
  useEffect(() => () => { document.title = loja.nome; }, []);
  // No iPhone o atalho precisa abrir direto neste pedido
  useEffect(() => { const ficha = document.querySelector('link[rel=manifest]'); if (!ficha) return; ficha.href = '/cardapio.webmanifest?pedido=' + codigo; return () => { ficha.href = '/cardapio.webmanifest'; }; }, [codigo]);
  return { situacao, erro, ligar };
}

export function Avisos({ avisos: { situacao, erro, ligar } }) {
  const [indo, mudar] = useState(false);
  const tocou = async () => { mudar(true); try { await ligar(); } finally { mudar(false); } };
  if (situacao === 'ligado') return html`<p class="suave linha" role="status" style="gap:.5rem"><${Icone} nome="certo" t="1.1" /><span>Avisos ligados. Pode fechar a página.</span></p>`;
  if (situacao === 'pedir') return html`<div class="cartao coluna"><div><b>Quer saber quando o pedido mudar?</b><br /><span class="suave">O celular avisa mesmo com a página fechada. É só sobre os seus pedidos, sem propaganda.</span></div>
    ${erro && html`<p class="aviso" role="alert">${erro}</p>`}<button type="button" class="botao largo" disabled=${indo} onClick=${tocou}>${indo ? 'Aguarde...' : 'Quero receber avisos'}</button></div>`;
  if (situacao === 'iphone') return html`<details class="cartao"><summary class="forte">Receber avisos no iPhone</summary><p class="suave" style="margin:.6rem 0">O iPhone só avisa com a página fechada se ela estiver na tela de início.</p>
    <ol style="margin:0;padding-left:1.4rem;display:grid;gap:.5rem"><li>No Safari, toque em <b>Compartilhar</b>, o quadrado com a seta.</li><li>Toque em <b>Adicionar à Tela de Início</b> e depois em <b>Adicionar</b>.</li><li>Abra pelo ícone novo e toque em <b>Quero receber avisos</b>.</li></ol></details>`;
  if (situacao === 'bloqueado') return html`<p class="suave">Os avisos estão bloqueados neste navegador. Para receber, libere as notificações desta página nos ajustes dele. Com a página aberta, ela toca quando o pedido mudar.</p>`;
  return html`<p class="suave">Deixe esta página aberta: ela toca quando o pedido mudar.</p>`;
}
