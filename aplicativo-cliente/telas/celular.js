// =====================================================================
// O QUE O APLICATIVO PEDE AO CELULAR: ler um código com a câmera, saber onde ele está e o botão voltar do Android
// =====================================================================
import { registerPlugin } from '/lib/capacitor.js';

const Leitor = registerPlugin('CapacitorBarcodeScanner'), Lugar = registerPlugin('Geolocation'), Aplicativo = registerPlugin('App');
const CANCELOU = 'OS-PLUG-BARC-0006', SEM_PERMISSAO = 'OS-PLUG-BARC-0007';

// Abre a câmera e devolve o que está escrito no código. Desistiu = ''
export async function lerCodigo() {
  try {
    const r = await Leitor.scanBarcode({ hint: 0, scanInstructions: 'Aponte para o código do cartaz do restaurante', scanButton: false, scanText: ' ', cameraDirection: 1, scanOrientation: 3,
      vibrateOnScan: true, cancelButtonAccessibilityLabel: 'Cancelar', torchButtonOnAccessibilityLabel: 'Apagar a lanterna', torchButtonOffAccessibilityLabel: 'Acender a lanterna' });
    return String(r?.ScanResult || '').trim();
  } catch (e) {
    if (e?.code === CANCELOU) return '';
    throw new Error(e?.code === SEM_PERMISSAO ? 'O aplicativo está sem permissão para usar a câmera. Libere nos ajustes do celular ou digite o endereço.' : 'Não consegui abrir a câmera. Digite o endereço que está no cartaz.');
  }
}

// Onde o celular está, mais ou menos (basta para saber qual loja é mais perto). A posição não sai do aparelho
export async function ondeEsta() {
  try { const { coords } = await Lugar.getCurrentPosition({ enableHighAccuracy: false, timeout: 15_000, maximumAge: 300_000 }); return { lat: coords.latitude, lng: coords.longitude }; }
  catch { throw new Error('Não consegui ver onde você está. Escreva o seu endereço ou escolha a loja na lista.'); }
}

// Android: voltar anda uma tela para trás. Na primeira tela, sai do aplicativo
export const ligarVoltar = () => { Aplicativo.addListener('backButton', ({ canGoBack }) => (canGoBack ? history.back() : Aplicativo.exitApp())).catch(() => {}); };
