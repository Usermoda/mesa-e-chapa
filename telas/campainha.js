// =====================================================================
// CAMPAINHA: toca enquanto houver pedido novo esperando alguém aceitar.
// O som é feito na hora pelo navegador (duas notas), sem arquivo de áudio.
// =====================================================================
import { useEffect, useRef } from '/base.js';

let som = null;
function tocar() {
  try {
    som ||= new AudioContext();
    if (som.state === 'suspended') som.resume(); // o navegador só libera o som depois do primeiro toque na tela
    [[880, 0], [1175, 0.18], [880, 0.5], [1175, 0.68]].forEach(([nota, quando]) => { // [frequência, em que segundo começa]
      const t = som.currentTime + quando, o = som.createOscillator(), volume = som.createGain();
      o.frequency.value = nota; volume.gain.setValueAtTime(0.0001, t); volume.gain.exponentialRampToValueAtTime(0.35, t + 0.02); volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.17);
      o.connect(volume).connect(som.destination); o.start(t); o.stop(t + 0.18);
    });
    window.dispatchEvent(new Event('campainha'));
  } catch { /* aparelho sem som: a bolinha amarela no menu continua avisando */ }
}

// novos = os números dos pedidos que esperam.  Toca quando chega um e repete a cada 10 segundos
export function useCampainha(novos, ligada) {
  const vistos = useRef(new Set()), lista = novos.join();
  useEffect(() => {
    if (!ligada || !novos.length) return;
    if (novos.some((n) => !vistos.current.has(n))) tocar();
    vistos.current = new Set(novos);
    const repete = setInterval(tocar, 10_000);
    return () => clearInterval(repete);
  }, [lista, ligada]);
}
