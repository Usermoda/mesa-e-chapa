// AJUSTES > CARDÁPIO: a foto do produto (escolher, diminuir e mostrar a prévia)
import { html, useRef, recado } from '/base.js';
import { Icone } from '/icones.js';
import { Foto } from '/comida.js';
import { abrirImagem } from '/paginas/ajustes/comum.js';

// Corta o meio da foto no formato 4 por 3 e diminui até ficar com menos de 250 KB.
// Devolve a imagem em texto (data:image/jpeg...), pronta para mostrar e para enviar.
async function prepararFoto(arquivo) {
  const imagem = await abrirImagem(arquivo, ['image/jpeg', 'image/png', 'image/webp'], 'Escolha uma foto JPG, PNG ou WEBP.');
  const largura = Math.min(imagem.width, imagem.height * 4 / 3), altura = largura * 3 / 4; // o pedaço que vai ser usado
  const quadro = document.createElement('canvas');
  quadro.width = Math.max(1, Math.round(Math.min(640, largura))); quadro.height = Math.max(1, Math.round(quadro.width * 3 / 4));
  const pincel = quadro.getContext('2d');
  pincel.fillStyle = '#FFFFFF'; pincel.fillRect(0, 0, quadro.width, quadro.height); // fundo branco para foto transparente
  pincel.drawImage(imagem, (imagem.width - largura) / 2, (imagem.height - altura) / 2, largura, altura, 0, 0, quadro.width, quadro.height);
  for (const qualidade of [0.82, 0.7, 0.55, 0.4, 0.25]) {
    const texto = quadro.toDataURL('image/jpeg', qualidade);
    if (texto.length * 0.75 < 250_000) return texto; // em base64 o texto é maior que a imagem
  }
  throw new Error('Esta foto é grande demais. Tente outra.');
}

// imagem: null = não mexeu na foto; '' = tirou a foto; texto = foto nova.  Só vai para o banco ao tocar em Salvar.
export function CampoFoto({ produto, categoria, imagem, mudar }) {
  const arquivo = useRef(), tem = imagem === null ? !!produto.foto : !!imagem;
  const escolher = async (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; try { mudar(await prepararFoto(f)); } catch (x) { recado(x.message, true); } };
  return html`<div class="linha quebra" role="group" aria-label="Foto do produto">
    <div class="foto-caixa" style="width:9rem;height:6.75rem">${imagem ? html`<img class="foto" src=${imagem} alt="Prévia da foto nova" />` : html`<${Foto} produto=${imagem === '' ? { ...produto, foto: '' } : produto} categoria=${categoria} />`}</div>
    <div class="coluna cresce" style="flex-basis:10rem;gap:.5rem">
      ${window.ImpressoraAndroid ? html`<p class="suave">Para colocar uma foto, abra o sistema no computador ou no navegador do celular.</p>` : html`
        <input ref=${arquivo} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Arquivo da foto" onChange=${escolher} />
        <button type="button" class="botao claro" onClick=${() => arquivo.current.click()}><${Icone} nome="camera" t="1.15" />${tem ? 'Trocar foto' : 'Escolher foto'}</button>`}
      ${tem && html`<button type="button" class="botao perigo" onClick=${() => mudar(produto.foto ? '' : null)}><${Icone} nome="lixo" t="1.1" />Remover foto</button>`}
    </div></div>`;
}
