// =====================================================================
// CARDÁPIO EM PDF: o cardápio de agora, para mandar no WhatsApp
// Este arquivo só escreve a folha em HTML. Quem transforma em PDF é o
// Electron (electron/pdf.js), que passa a função "pdf" para o servidor.
// Entra o mesmo que o cliente vê no cardápio online: o que está em falta,
// escondido ou sem estoque fica de fora.
// =====================================================================
const { reais } = require('./util');

// Letra branca ou escura em cima da cor do restaurante: a que der para ler melhor. É a mesma conta de telas/base.js
function sobreCor(cor) {
  const l = [1, 3, 5].map((i) => parseInt(cor.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.055 ? '#FFFFFF' : '#17211C';
}

const FOLHA = { largura: 108, altura: 192 }; // em milímetros. Tem o formato da tela do celular, para ler sem dar zoom
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const telefone = (n) => String(n || '').replace(/^(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3');
const dataUrl = (tipo, bytes) => `data:${tipo};base64,${Buffer.from(bytes).toString('base64')}`;

const estilo = (cor, letra) => `
  @font-face { font-family: Figtree; font-weight: 300 900; src: url(${letra}) format('woff2'); }
  @page { size: ${FOLHA.largura}mm ${FOLHA.altura}mm; margin: 7mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 12pt/1.3 Figtree, sans-serif; color: #17211C; overflow-wrap: anywhere; -webkit-print-color-adjust: exact; }
  header { background: ${cor}; color: ${sobreCor(cor)}; border-radius: 4mm; padding: 5mm; display: flex; align-items: center; gap: 4mm; }
  header img { width: 18mm; height: 18mm; object-fit: contain; background: #FFF; border-radius: 3mm; flex: none; }
  h1 { font-size: 20pt; line-height: 1.1; margin: 0; } header p { margin: 1mm 0 0; }
  h2 { font-size: 16pt; margin: 6mm 0 1mm; padding-bottom: 1mm; border-bottom: .7mm solid ${cor}; break-after: avoid; }
  .produto { display: flex; gap: 3mm; padding: 2.5mm 0; border-bottom: .2mm solid #D5DCD8; break-inside: avoid; }
  .produto > div { flex: 1; min-width: 0; } .produto img { width: 19mm; height: 19mm; object-fit: cover; border-radius: 2.5mm; flex: none; }
  .nome { display: flex; justify-content: space-between; gap: 3mm; font-weight: 700; } .nome span:last-child { white-space: nowrap; }
  small { display: block; font-size: 10pt; color: #4A5750; } .extras { margin: 2mm 0 0; break-inside: avoid; }
  footer { margin-top: 7mm; padding: 4mm; border: .4mm solid ${cor}; border-radius: 4mm; break-inside: avoid; } footer p { margin: 0 0 1.5mm; } footer p:last-child { margin: 0; } a { color: inherit; font-weight: 700; }`;

// loja = o que o cardápio online mostra (pedidos-online.js); fotos = { id do produto: { tipo, imagem } }
function montarCardapio({ loja, logo, fotos, letra, endereco, quando }) {
  // Só as opções que custam a mais. "Sem cebola" não interessa para quem está escolhendo
  const extras = (lista) => (lista.length ? `<small class="extras"><b>Adicionais:</b> ${lista.map((o) => `${esc(o.nome)} + ${reais(o.preco)}`).join('; ')}</small>` : '');
  const produto = (p) => `<div class="produto"><div><div class="nome"><span>${esc(p.nome)}</span><span>${reais(p.preco)}</span></div>${p.descricao ? `<small>${esc(p.descricao)}</small>` : ''}${extras(loja.opcoes.filter((o) => o.preco && o.produto_id === p.id))}</div>${fotos[p.id] ? `<img class="foto" src="${dataUrl(fotos[p.id].tipo, fotos[p.id].imagem)}">` : ''}</div>`;
  const partes = loja.categorias.map((c) => ({ ...c, produtos: loja.produtos.filter((p) => p.categoria_id === c.id) })).filter((c) => c.produtos.length);
  const pedir = [
    endereco && `<p>Peça pelo celular: <a href="${esc(endereco)}">${esc(endereco.replace('https://', ''))}</a></p>`,
    loja.whatsapp && `<p>WhatsApp: <a href="https://wa.me/55${esc(loja.whatsapp)}">${esc(telefone(loja.whatsapp))}</a></p>`,
    ...(loja.horarios.some((h) => h.horas !== 'Fechado') ? loja.horarios.map((h) => `<p>${esc(h.dias)}: ${esc(h.horas)}</p>`) : []),
  ].filter(Boolean).join('');
  return `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>Cardápio ${esc(loja.nome)}</title><style>${estilo(loja.cor, dataUrl('font/woff2', letra))}</style><body>
    <header>${logo ? `<img src="${esc(logo)}">` : ''}<div><h1>${esc(loja.nome)}</h1><p>Cardápio de ${quando}</p></div></header>
    ${partes.map((c) => `<section><h2>${esc(c.nome)}</h2>${c.produtos.map(produto).join('')}${extras(loja.opcoes.filter((o) => o.preco && !o.produto_id && o.categoria_id === c.id))}</section>`).join('')}
    <footer>${pedir}<p><small>Preços e produtos de ${quando}. Podem mudar sem aviso.</small></p></footer></body></html>`;
}

module.exports = { montarCardapio, FOLHA };
