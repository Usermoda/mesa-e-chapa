// Janela da câmera do aplicativo. Quem decide o que fazer com o código é a tela do motoboy.
// /leitor.js e /lib/jsqr.js são os mesmos arquivos da pasta telas (ver build.gradle).
import { ligarCamera } from '/leitor.js';
const aviso = document.getElementById('aviso');
window.mostrar = (texto, certo) => { aviso.textContent = texto; aviso.className = certo ? 'certo' : 'erro'; };
document.getElementById('pronto').onclick = () => window.Leitor.pronto();
ligarCamera(document.getElementById('video'), (texto) => window.Leitor.leu(texto)).catch(() => window.Leitor.falhou());
