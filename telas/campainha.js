// =====================================================================
// CAMPAINHA: toca enquanto houver pedido novo esperando alguém aceitar.
// O som é feito na hora pelo navegador, sem arquivo de áudio.
// =====================================================================
import { useEffect, useRef, useState } from '/base.js';

let som = null;
// Devolve true se o aparelho tocou mesmo. O navegador só libera o som depois do primeiro toque na tela;
// no programa do computador ele já nasce liberado (autoplayPolicy, em electron/main.js).
export async function tocar() {
  window.dispatchEvent(new Event('campainha'));
  try {
    if (navigator.audioSession) navigator.audioSession.type = 'playback'; // iPhone: toca mesmo com a chave do silencioso
    if (som?.state === 'closed') som = null;
    som ||= new AudioContext();
    if (som.state !== 'running') await Promise.race([som.resume(), new Promise((ok) => setTimeout(ok, 600))]);
    if (som.state !== 'running') return false;
    // Um "ding-dong" repetido 3 vezes: [nota, em que segundo começa, quanto dura]
    for (const volta of [0, 0.75, 1.5]) for (const [nota, quando, dura] of [[1047, 0, 0.3], [1319, 0.28, 0.42]]) for (const [vezes, forca] of [[1, 0.55], [2, 0.2]]) {
      const t = som.currentTime + 0.05 + volta + quando, o = som.createOscillator(), volume = som.createGain();
      o.type = 'triangle'; o.frequency.value = nota * vezes;
      volume.gain.setValueAtTime(0.0001, t); volume.gain.exponentialRampToValueAtTime(forca, t + 0.015); volume.gain.exponentialRampToValueAtTime(0.0001, t + dura);
      o.connect(volume).connect(som.destination); o.start(t); o.stop(t + dura + 0.02);
    }
    return true;
  } catch { return false; } // aparelho sem som: o aviso na tela continua
}

// novos = pedidos que esperam: toca quando chega um e repete a cada 6 segundos.  uma = toca uma vez só para cada (papel que não saiu)
// Devolve true quando o aparelho está mudo, para a tela avisar.
export function useCampainha(novos, uma, ligada) {
  const vistos = useRef(new Set()), [mudo, mudar] = useState(false), lista = novos.join(), outra = uma.join();
  const chamar = async () => mudar(!(await tocar()));
  useEffect(() => {
    if (!ligada || !novos.length) return;
    chamar(); const repete = setInterval(chamar, 6000);
    return () => clearInterval(repete);
  }, [lista, ligada]);
  useEffect(() => { if (ligada && uma.some((n) => !vistos.current.has(n))) chamar(); vistos.current = new Set(uma); }, [outra, ligada]);
  // Estava bloqueado e a pessoa tocou na tela: agora pode
  useEffect(() => { if (!mudo) return; const f = () => chamar(); window.addEventListener('pointerdown', f, { once: true }); return () => window.removeEventListener('pointerdown', f); }, [mudo]);
  return mudo;
}
