// AJUSTES > RESTAURANTE: nome, logo, cor, letra e o que o restaurante usa
import { html, useRef, recado, Campo } from '/base.js';
import { Salvar, Liga } from '/paginas/ajustes/comum.js';

const CORES = [['Verde', '#0B6B45'], ['Vermelho', '#A3201D'], ['Azul', '#123E7C'], ['Laranja escuro', '#A34A00'], ['Roxo', '#5B2A86'], ['Preto', '#17211C']];
const LETRAS = [['normal', 'Normal', 18], ['grande', 'Grande', 20], ['enorme', 'Enorme', 23]];

// Letra branca ou escura em cima da cor, a que der para ler melhor (mesma conta do app.js)
function sobreCor(cor) {
  const l = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.055 ? '#FFFFFF' : '#17211C';
}

// Diminui a imagem até caber em 500 KB
async function reduzir(arquivo) {
  if (!['image/png', 'image/jpeg'].includes(arquivo.type)) throw new Error('Escolha uma imagem PNG ou JPG.');
  const endereco = URL.createObjectURL(arquivo), foto = new Image();
  try { foto.src = endereco; await foto.decode(); } catch { throw new Error('Não consegui abrir esta imagem. Tente outra.'); } finally { URL.revokeObjectURL(endereco); }
  for (let lado = 600; lado >= 100; lado -= 100) {
    const escala = Math.min(1, lado / Math.max(foto.width, foto.height)), quadro = document.createElement('canvas');
    quadro.width = Math.max(1, Math.round(foto.width * escala)); quadro.height = Math.max(1, Math.round(foto.height * escala));
    quadro.getContext('2d').drawImage(foto, 0, 0, quadro.width, quadro.height);
    const texto = quadro.toDataURL(arquivo.type, 0.85);
    if (texto.length * 0.75 < 500_000) return texto; // em base64 o texto é maior que a imagem
  }
  throw new Error('Esta imagem é grande demais. Tente outra.');
}

export function Restaurante({ a }) {
  const { valor, mudar } = a, arquivo = useRef();
  const campo = (k) => ({ valor: valor(k), mudar: (v) => mudar(k, v) });
  const cor = valor('cor'), logo = valor('logo');
  const escolherLogo = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { mudar('logo', await reduzir(f)); } catch (x) { recado(x.message, true); } };

  return html`<h2>Deixe com a cara do seu restaurante</h2>
    <div class="aj-dois">
      <${Campo} nome="Nome do restaurante" ajuda="Aparece no topo da tela e no cupom." maxlength="80" ...${campo('nome_restaurante')} />
      <${Campo} nome="Nome do programa" ajuda="Aparece no ícone do celular." maxlength="40" ...${campo('nome_programa')} />
      <${Campo} nome="Quantas mesas?" inputmode="numeric" maxlength="3" ...${campo('qtd_mesas')} />
      <${Campo} nome="Como chamar a mesa" ajuda="Exemplo: Mesa, Comanda ou Ficha." maxlength="20" ...${campo('palavra_mesa')} />
    </div>

    <h3>Logo</h3>
    <div class="linha quebra">
      ${logo ? html`<img src=${logo} alt="Logo do restaurante" style="height:5rem;max-width:12rem;object-fit:contain" />` : html`<span class="suave">Nenhuma imagem escolhida.</span>`}
      <input ref=${arquivo} type="file" accept="image/png,image/jpeg" hidden aria-label="Imagem do logo" onChange=${escolherLogo} />
      <button type="button" class="botao claro" onClick=${() => arquivo.current.click()}>${logo ? 'Trocar imagem' : 'Escolher imagem'}</button>
      ${logo && html`<button type="button" class="botao perigo" onClick=${() => mudar('logo', '')}>Tirar</button>`}
    </div>

    <h3>Cor principal</h3>
    <div class="linha quebra">
      ${CORES.map(([nome, c]) => html`<button type="button" aria-label=${nome} title=${nome} aria-pressed=${c === cor.toUpperCase()} onClick=${() => mudar('cor', c)}
        style=${`width:3.6rem;height:3rem;border:0;border-radius:var(--raio);cursor:pointer;background:${c};box-shadow:${c === cor.toUpperCase() ? '0 0 0 3px #FFF,0 0 0 7px var(--texto)' : 'none'}`}></button>`)}
      <label class="linha forte">Outra cor<input type="color" value=${cor} onInput=${(e) => mudar('cor', e.target.value.toUpperCase())} style="width:4rem;height:3rem;padding:.2rem;border:2px solid #6B7A72;border-radius:var(--raio);background:#FFF" /></label>
      <span class="botao" style=${`background:${cor};border-color:${cor};color:${sobreCor(cor)};cursor:default`}>Assim fica o botão</span>
    </div>

    <h3>Tamanho da letra</h3>
    <div class="linha quebra">${LETRAS.map(([v, nome, px]) => html`<button type="button" class="escolha" style=${`font-size:${px}px`} aria-pressed=${valor('letra') === v} onClick=${() => mudar('letra', v)}>${nome}</button>`)}</div>

    <h3>O que o restaurante usa</h3>
    <${Liga} a=${a} chave="usa_mesas" nome="Atender em mesas" ajuda="O garçom lança pelo celular." />
    <${Liga} a=${a} chave="usa_balcao" nome="Vender no balcão" ajuda="Venda rápida, paga na hora." />
    <${Liga} a=${a} chave="usa_delivery" nome="Fazer delivery" ajuda="Entrega e retirada." />
    <${Campo} nome="Mensagem no fim do cupom" maxlength="200" ...${campo('rodape_cupom')} />
    <${Salvar} a=${a} />`;
}
