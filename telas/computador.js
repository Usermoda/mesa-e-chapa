// =====================================================================
// PARA QUE SERVE ESTE COMPUTADOR
//   'completo'     mostra tudo que a pessoa pode usar (é o normal)
//   'retaguarda'   só gerência: relatórios, estoque, clientes, ajustes. Sem telas de venda
// A escolha fica guardada no próprio aparelho. Ela arruma o menu; quem protege os dados é o tipo de usuário.
// =====================================================================
import { useState, useEffect } from '/lib/preact.js';

const CHAVE = 'uso-computador', USOS = ['completo', 'retaguarda'];
export const DE_VENDA = ['caixa', 'mesas', 'delivery', 'entregas', 'cozinha', 'fechar']; // telas que a retaguarda não mostra

const ler = () => { try { return localStorage.getItem(CHAVE) === 'retaguarda' ? 'retaguarda' : 'completo'; } catch { return 'completo'; } };
export function mudarUso(uso) { try { localStorage.setItem(CHAVE, uso); } catch { /* sem espaço: fica completo */ } window.dispatchEvent(new Event(CHAVE)); }
export function useUso() {
  const [uso, mudar] = useState(ler);
  useEffect(() => { const ver = () => mudar(ler()); window.addEventListener(CHAVE, ver); return () => window.removeEventListener(CHAVE, ver); }, []);
  return uso;
}

// O programa do terminal abre com ?uso=retaguarda, conforme o que foi escolhido ao instalar
const pedido = new URLSearchParams(location.search).get('uso');
if (USOS.includes(pedido)) {
  try { localStorage.setItem(CHAVE, pedido); } catch { /* fica completo */ }
  history.replaceState(null, '', location.pathname + location.hash);
}
