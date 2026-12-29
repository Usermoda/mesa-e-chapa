// =====================================================================
// LEITOR DE QR CODE pela câmera. A leitura é feita no próprio aparelho.
// Usado pela tela do motoboy no navegador e pela janela da câmera do
// aplicativo Android (android/app/src/main/assets/leitor.html).
//
//   const parar = await ligarCamera(video, (texto) => {...});   // chama a cada código lido
//   const texto = await lerFoto(arquivo);                       // null = não achou código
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

export async function lerFoto(arquivo) {
  const jsQR = await carregar(), quadro = document.createElement('canvas'), endereco = URL.createObjectURL(arquivo), foto = new Image();
  try {
    foto.src = endereco; await foto.decode();
    for (const maximo of [1000, 1600, 600]) { const texto = procurar(jsQR, quadro, foto, foto.naturalWidth, foto.naturalHeight, maximo); if (texto) return texto; }
    return null;
  } catch { return null; } finally { URL.revokeObjectURL(endereco); }
}
