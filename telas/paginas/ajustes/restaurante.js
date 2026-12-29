// AJUSTES > RESTAURANTE: nome, logo, cor, letra e o que o restaurante usa
import { html, useRef, recado, Campo } from '/base.js';
import { Icone } from '/icones.js';
import { Parte, Salvar, Liga, abrirImagem, logoParaPapel } from '/paginas/ajustes/comum.js';

const CORES = [['Verde', '#0B6B45'], ['Vermelho', '#A3201D'], ['Azul', '#123E7C'], ['Laranja escuro', '#A34A00'], ['Roxo', '#5B2A86'], ['Preto', '#17211C']];
const LETRAS = [['normal', 'Normal', 17], ['grande', 'Grande', 19], ['enorme', 'Enorme', 22]];

// Letra branca ou escura em cima da cor, a que der para ler melhor (mesma conta do app.js)
function sobreCor(cor) {
  const l = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.055 ? '#FFFFFF' : '#17211C';
}

// Diminui a imagem até caber em 500 KB
async function reduzir(arquivo) {
  const foto = await abrirImagem(arquivo, ['image/png', 'image/jpeg'], 'Escolha uma imagem PNG ou JPG.');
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
  const escolherLogo = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { const imagem = await reduzir(f), papel = await logoParaPapel(imagem); mudar('logo', imagem); mudar('logo_papel', papel); } catch (x) { recado(x.message, true); } };

  return html`<${Parte} a=${a} pe=${html`<${Salvar} a=${a} />`}><div class="aj-blocos">
    <div class="cartao coluna"><h3>Nome e mesas</h3>
      <${Campo} nome="Nome do restaurante" ajuda="Aparece no menu e no cupom." maxlength="80" ...${campo('nome_restaurante')} />
      <${Campo} nome="Nome do programa" ajuda="Aparece no ícone do celular." maxlength="40" ...${campo('nome_programa')} />
      <div class="aj-dois"><${Campo} nome="Quantas mesas?" inputmode="numeric" maxlength="3" ...${campo('qtd_mesas')} />
        <${Campo} nome="Como chamar a mesa" placeholder="Mesa, Comanda, Ficha" maxlength="20" ...${campo('palavra_mesa')} /></div>
      <${Campo} nome="Mensagem no fim do cupom" maxlength="200" ...${campo('rodape_cupom')} /></div>

    <div class="cartao coluna"><h3>Aparência</h3>
      <div class="linha quebra" role="group" aria-label="Logo">
        <span class="aj-simbolo" style="width:5rem;height:5rem;overflow:hidden">${logo ? html`<img src=${logo} alt="Logo do restaurante" style="width:100%;height:100%;object-fit:contain;background:#FFF" />` : html`<${Icone} nome="loja" t="2" />`}</span>
        ${window.ImpressoraAndroid ? html`<p class="suave cresce">Para colocar o logo, abra o sistema no computador ou no navegador do celular.</p>` : html`
          <input ref=${arquivo} type="file" accept="image/png,image/jpeg" hidden aria-label="Imagem do logo" onChange=${escolherLogo} />
          <button type="button" class="botao claro" onClick=${() => arquivo.current.click()}><${Icone} nome="camera" t="1.15" />${logo ? 'Trocar logo' : 'Escolher logo'}</button>`}
        ${logo && html`<button type="button" class="botao perigo" onClick=${() => { mudar('logo', ''); mudar('logo_papel', ''); }}><${Icone} nome="lixo" t="1.1" />Tirar</button>`}</div>
      <div class="coluna" style="gap:.6rem" role="group" aria-label="Cor principal"><span class="forte">Cor principal</span>
        <div class="linha quebra" style="gap:.9rem;padding:.2rem .3rem">
          ${CORES.map(([nome, c]) => html`<button type="button" aria-label=${nome} title=${nome} aria-pressed=${c === cor.toUpperCase()} onClick=${() => mudar('cor', c)}
            style=${`width:2.8rem;height:2.8rem;border:0;border-radius:50%;cursor:pointer;background:${c};box-shadow:${c === cor.toUpperCase() ? `0 0 0 3px #FFF,0 0 0 6px ${c}` : 'none'}`}></button>`)}</div>
        <div class="linha quebra"><label class="linha" style="font-weight:650;gap:.5rem">Outra cor<input type="color" value=${cor} onInput=${(e) => mudar('cor', e.target.value.toUpperCase())} style="width:3.6rem;height:2.8rem;padding:.2rem;border:1.5px solid var(--campo);border-radius:var(--raio);background:#FFF" /></label>
          <span class="botao" style=${`background:${cor};border-color:${cor};color:${sobreCor(cor)};cursor:default`}>Assim fica o botão</span></div></div>
      <div class="coluna" style="gap:.5rem" role="group" aria-label="Tamanho da letra"><span class="forte">Tamanho da letra</span>
        <div class="linha quebra" style="gap:.5rem">${LETRAS.map(([v, nome, px]) => html`<button type="button" class="escolha" style=${`font-size:${px}px`} aria-pressed=${valor('letra') === v} onClick=${() => mudar('letra', v)}>${nome}</button>`)}</div></div></div>

    <div class="cartao coluna aj-ligas"><h3>O que o restaurante usa</h3>
      <${Liga} a=${a} chave="usa_balcao" nome="Vender na tela Caixa" ajuda="Venda rápida, paga na hora. Mostra a parte Vender." />
      <${Liga} a=${a} chave="usa_mesas" nome="Atender em mesas" ajuda="O garçom lança pelo celular." />
      <${Liga} a=${a} chave="usa_delivery" nome="Fazer delivery" ajuda="Entrega e retirada." /></div>
  </div><//>`;
}
