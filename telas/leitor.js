// =====================================================================
// LEITOR DE QR CODE pela câmera. A leitura é feita no próprio aparelho.
// Usado pela tela do motoboy no navegador e pela janela da câmera do
// aplicativo Android (android/app/src/main/assets/leitor.html).
//
//   const parar = await ligarCamera(video, (texto) => {...});   // chama a cada código lido
//   const texto = await lerFoto(arquivo, (texto) => ...);         // null = não achou código
// =====================================================================
const carregar = async () => { if (!self.jsQR) await import('/lib/jsqr.js'); return self.jsQR; }; // jsQR, licença Apache 2.0

// Procura um código na imagem, diminuída para caber em "maximo" pontos
function procurar(jsQR, quadro, imagem, largura, altura, maximo) {
  const escala = Math.min(1, maximo / Math.max(largura, altura)), l = Math.round(largura * escala), a = Math.round(altura * escala);
  if (!l || !a) return null;
  if (quadro.width !== l || quadro.height !== a) { quadro.width = l; quadro.height = a; }
  const x = quadro.getContext('2d', { willReadFrequently: true }); x.drawImage(imagem, 0, 0, l, a);
  return jsQR(x.getImageData(0, 0, l, a).data, l, a, { inversionAttempts: 'dontInvert' })?.data || null;
}

// A câmera ao vivo só existe em página segura (https) ou dentro do aplicativo
export const temCamera = () => self.isSecureContext && !!navigator.mediaDevices?.getUserMedia;

export async function ligarCamera(video, aoLer) {
  const jsQR = await carregar();
  const imagem = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } });
  const quadro = document.createElement('canvas'); let ligada = true, relogio, ultimo = '', visto = 0;
  const parar = () => { ligada = false; clearTimeout(relogio); imagem.getTracks().forEach((t) => t.stop()); video.srcObject = null; };
  imagem.getVideoTracks()[0]?.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {}); // nem todo aparelho tem
  video.srcObject = imagem;
  try { await video.play(); } catch (e) { parar(); throw e; }
  const olhar = () => {
    if (!ligada) return;
    const texto = procurar(jsQR, quadro, video, video.videoWidth, video.videoHeight, 800);
    // O mesmo papel parado na frente da câmera conta uma vez só
    if (texto) { if (texto !== ultimo || Date.now() - visto > 2500) aoLer(texto); ultimo = texto; visto = Date.now(); }
    relogio = setTimeout(olhar, 120);
  };
  olhar();
  return parar;
}

// Abre a foto. O Safari às vezes falha no decode() de foto grande que ele consegue mostrar: nesse caso vale o onload.
async function abrirFoto(arquivo) {
  const endereco = URL.createObjectURL(arquivo), foto = new Image(), abriu = new Promise((ok, nao) => { foto.onload = ok; foto.onerror = () => nao(new Error('foto')); }); abriu.catch(() => {});
  try { foto.src = endereco; try { await foto.decode(); } catch { await abriu; } return foto; } finally { setTimeout(() => URL.revokeObjectURL(endereco), 60_000); }
}
// serve(texto) diz se é o código procurado. A foto pode ter mais de um: o que não serve é coberto, e a procura continua.
// Tenta a foto inteira em vários tamanhos e depois pedaço por pedaço, para o código que ficou pequeno.
// Devolve o código que serve, ou outro que achou, ou null.
export async function lerFoto(arquivo, serve = () => true) {
  let outro = null;
  try {
    const jsQR = await carregar(), foto = await abrirFoto(arquivo), L = foto.naturalWidth, A = foto.naturalHeight, quadro = document.createElement('canvas');
    const olhar = (x, y, l, a, maximo) => {
      const escala = Math.min(1, maximo / Math.max(l, a)); quadro.width = Math.max(1, Math.round(l * escala)); quadro.height = Math.max(1, Math.round(a * escala));
      const c = quadro.getContext('2d', { willReadFrequently: true }); c.imageSmoothingQuality = 'high'; c.fillStyle = '#FFF'; c.drawImage(foto, x, y, l, a, 0, 0, quadro.width, quadro.height);
      for (let vez = 0; vez < 3; vez++) {
        const achou = jsQR(c.getImageData(0, 0, quadro.width, quadro.height).data, quadro.width, quadro.height, { inversionAttempts: 'dontInvert' });
        if (!achou) return null;
        if (achou.data && serve(achou.data)) return achou.data;
        outro ||= achou.data || null;
        const { topLeftCorner: p, topRightCorner: q, bottomRightCorner: r, bottomLeftCorner: s } = achou.location;
        c.beginPath(); for (const k of [p, q, r, s]) c.lineTo(k.x, k.y); c.fill();
      }
      return null;
    };
    for (const maximo of [1000, 1600, 600]) { const texto = olhar(0, 0, L, A, maximo); if (texto) return texto; }
    if (Math.max(L, A) > 1200) for (const y of [0.5, 0.25, 0]) for (const x of [0.25, 0, 0.5]) { // o código fica no fim do papel: começa por baixo
      const texto = olhar(L * x, A * y, L / 2, A / 2, 1200); if (texto) return texto;
      await new Promise((ok) => setTimeout(ok)); // deixa a tela respirar
    }
  } catch { /* não é uma foto */ }
  return outro;
}
