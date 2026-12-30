// =====================================================================
// TIRA AS FOTOS DO MANUAL, com as telas de verdade e dados inventados.
//   npm run manual              tira todas
//   npm run manual -- receber   tira só as que têm esse nome
// Cada foto diz como chegar na tela (preparar) e onde vão os números
// 1, 2, 3 (marcas), na mesma ordem dos passos em telas/manual/assuntos.js.
// =====================================================================
const fs = require('node:fs');
const path = require('node:path');
const DADOS = require('./dados-exemplo'); // antes do apoio: acerta o relógio
const { abrir } = require('../testes/apoio');
const PASTA = path.join(__dirname, '..', 'telas', 'manual', 'fotos');

const botao = (p, nome) => p.getByRole('button', { name: nome, exact: true }).first();
const comeca = (p, nome) => p.getByRole('button', { name: new RegExp('^' + nome) }).first(); // nome que começa assim
const ir = async (p, tela) => { await p.evaluate((t) => { location.hash = t; }, tela); await p.waitForTimeout(400); };
const produto = (p, nome) => comeca(p, `Colocar ${nome},`);
// Produto com opções abre uma janela: confirma sem escolher nada
const pedir = async (p, ...nomes) => { for (const n of nomes) { await produto(p, n).click(); await comeca(p, 'Colocar no pedido').click(); await p.locator('dialog').waitFor({ state: 'detached' }); } };
const vender = async (p) => { await ir(p, 'caixa'); await pedir(p, 'X-Burger', 'Batata frita'); };
const abrirReceber = async (p) => { await vender(p); await botao(p, 'Receber').click(); await botao(p, 'Dinheiro').waitFor(); };

const FOTOS = {
  abrir: { movimento: false, preparar: async (p) => { await ir(p, 'fechar'); await p.getByLabel('Quanto dinheiro').fill('150,00'); }, marcas: (p) => [p.getByLabel('Quanto dinheiro'), botao(p, 'Abrir o caixa')] },
  vender: { preparar: vender, marcas: (p) => [produto(p, 'X-Burger'), p.getByLabel('Procurar no cardápio'), botao(p, 'Personalizar X-Burger'), botao(p, 'Receber'), botao(p, 'Enviar para a cozinha')] },
  opcoes: { preparar: async (p) => { await ir(p, 'caixa'); await produto(p, 'X-Burger').click(); await p.locator('dialog').getByText('Sem cebola').click(); }, marcas: (p) => [p.locator('dialog').getByRole('button', { name: /Colocar mais um/ }).first(), p.locator('dialog .escolha').filter({ hasText: 'Sem cebola' }), comeca(p, 'Colocar no pedido')] },
  receber: { preparar: async (p) => { await abrirReceber(p); await botao(p, 'Dinheiro').click(); await p.getByLabel('Quanto o cliente entregou').fill('100,00'); }, marcas: (p) => [botao(p, 'Dinheiro'), p.getByLabel('Quanto o cliente entregou'), p.locator('.receber-troco'), p.locator('dialog .janela-pe .botao').first()] },
  nota: { preparar: async (p) => { await abrirReceber(p); await botao(p, 'Pix').click(); await comeca(p, 'Receber R').click(); await p.getByText('Pagamento recebido!').waitFor(); await p.waitForTimeout(500); }, marcas: (p) => [p.locator('dialog .mi-papel'), botao(p, 'Imprimir'), botao(p, 'Não imprimir')] },
  dividir: { preparar: async (p) => { await abrirReceber(p); await botao(p, 'Dividir a conta').click(); await botao(p, 'Pix').click(); }, marcas: (p) => [botao(p, 'Por pessoas'), botao(p, 'Colocar mais um pessoa'), p.locator('dialog .janela-pe .botao').first()] },
  mesas: { preparar: (p) => ir(p, 'mesas'), marcas: (p) => [1, 4, 7].map((n) => p.locator('.garcom-mesa').nth(n - 1)) },
  'mesa-pedido': { preparar: async (p) => { await ir(p, 'mesas/2/cardapio'); await pedir(p, 'X-Salada', 'X-Bacon'); }, marcas: (p) => [produto(p, 'X-Salada'), p.getByRole('group', { name: 'X-Salada' }), botao(p, 'Enviar para a cozinha')] },
  juntar: { preparar: async (p) => { await ir(p, 'mesas/4'); await comeca(p, 'Trocar ou juntar').click(); await botao(p, 'Juntar mesas').click(); await comeca(p, 'Mesa 5,').click(); }, marcas: (p) => [botao(p, 'Trocar de mesa'), botao(p, 'Juntar mesas'), comeca(p, 'Mesa 5,'), botao(p, 'Juntar com 5')] },
  'mesa-conta': { preparar: (p) => ir(p, 'mesas/4'), marcas: (p) => [botao(p, 'Pedir a conta'), botao(p, 'Trocar ou juntar'), botao(p, 'Fazer mais um pedido')] },
  'delivery-cliente': { preparar: (p) => ir(p, 'delivery'), marcas: (p) => [p.getByLabel('Procurar cliente'), comeca(p, 'Cliente Exemplo'), botao(p, 'Cliente novo')] },
  'delivery-pedido': { preparar: async (p) => { await ir(p, 'delivery'); await comeca(p, 'Cliente Exemplo').click(); await pedir(p, 'X-Bacon'); await botao(p, 'Pix').click(); }, marcas: (p) => [produto(p, 'X-Bacon'), botao(p, 'Pix'), p.locator('.delivery-total'), botao(p, 'Enviar para a cozinha')] },
  cozinha: { dados: 'cozinha', preparar: (p) => ir(p, 'cozinha'), marcas: (p) => [p.locator('.cz-coluna h2').first(), botao(p, 'Começar'), botao(p, 'Pronto'), botao(p, 'Já levaram')] },
  entregas: { dados: 'entregas', preparar: (p) => ir(p, 'entregas'), marcas: (p) => [p.locator('.entregas-coluna h2').nth(1), botao(p, 'Saiu para entrega'), p.locator('.entregas-coluna h2').nth(2), p.locator('.entregas-coluna h2').nth(3)] },
  acertar: { dados: 'acertar', preparar: (p) => ir(p, 'entregas'), marcas: (p) => [p.getByText('Falta receber').first(), botao(p, 'Receber do motoboy')] },
  'online-novo': { dados: 'online', preparar: (p) => ir(p, 'entregas'), marcas: (p) => [p.locator('.entregas-coluna h2').first(), botao(p, 'Aceitar pedido'), p.getByRole('link', { name: 'WhatsApp' }).first(), botao(p, 'Recusar')] },
  'online-ajustes': { altura: 1000, preparar: async (p) => { await ir(p, 'ajustes/online'); await comeca(p, 'Abrir todos os dias').click(); await p.getByRole('heading', { name: 'Horário de atendimento' }).evaluate((e) => e.parentElement.scrollIntoView()); }, marcas: (p) => [p.getByRole('heading', { name: 'Horário de atendimento' }), p.getByRole('heading', { name: 'O que o cliente vê' }), botao(p, 'Salvar')] },
  'online-endereco': { altura: 900, preparar: async (p) => { await ir(p, 'ajustes/online'); await p.getByLabel('Endereço criado').fill('https://cardapio.seurestaurante.com.br'); await p.getByText(/^http:\/\/localhost/).first().evaluate((e) => { e.textContent = 'http://localhost:8091'; }); await botao(p, 'Testar e ligar').scrollIntoViewIfNeeded(); }, marcas: (p) => [p.getByText(/^http:\/\/localhost/).first(), p.getByLabel('Endereço criado'), botao(p, 'Testar e ligar')] },
  'fid-campanha': { altura: 900, preparar: async (p) => { await ir(p, 'fidelidade'); await comeca(p, 'Criar a primeira campanha').click(); await p.getByLabel('Quantos pedidos').fill('5'); await p.getByLabel('Quanto de desconto?').fill('10,00'); await p.getByLabel('Pedido mínimo para contar').fill('40,00'); }, marcas: (p) => [p.getByLabel('Quantos pedidos'), botao(p, 'Desconto em reais'), p.getByLabel('Quanto de desconto?'), comeca(p, 'Começar a campanha')] },
  'fid-cupons': { dados: 'cupons', preparar: async (p) => { await ir(p, 'fidelidade'); await botao(p, 'Cupons').click(); }, marcas: (p) => [botao(p, 'Cupons'), botao(p, 'Novo cupom'), p.getByRole('button', { name: /^Mudar o cupom/ }).first()] },
  clientes: { preparar: async (p) => { await ir(p, 'clientes'); await comeca(p, 'Cliente Exemplo').click(); await p.waitForTimeout(300); }, marcas: (p) => [p.getByLabel('Procurar cliente'), comeca(p, 'Cliente Exemplo'), p.locator('.clientes-ficha .campo input').first()] },
  fechar: { preparar: async (p) => { await ir(p, 'fechar'); await p.getByLabel('Quanto tem na gaveta').fill('200,00'); }, marcas: (p) => [p.getByLabel('Quanto tem na gaveta'), botao(p, 'Fechar o caixa'), botao(p, 'Retirar dinheiro'), botao(p, 'Colocar dinheiro')] },
  celulares: { preparar: (p) => ir(p, 'ajustes/celulares'), marcas: (p) => [p.locator('.aj-corpo svg:not(.icone), .aj-corpo img').first(), p.getByText(/^http.*baixar/).first()] },
  'motoboy-lista': { papel: 'motoboy', dados: 'rota', preparar: async (p) => { await p.getByRole('checkbox').first().click(); }, marcas: (p) => [p.getByRole('checkbox').first(), botao(p, 'Escanear comandas'), comeca(p, 'Sair com')] },
  'motoboy-rota': { papel: 'motoboy', dados: 'rota', preparar: async (p) => { await p.getByRole('checkbox').first().click(); await comeca(p, 'Sair com').click(); await botao(p, 'Peguei tudo, sair').click(); await p.waitForTimeout(500); }, marcas: (p) => [p.getByRole('link', { name: /Google Maps/ }).first(), botao(p, 'Cheguei'), botao(p, 'Não deu')] },
  cardapio: { preparar: (p) => ir(p, 'ajustes/cardapio'), marcas: (p) => [botao(p, 'Produtos'), botao(p, 'Novo produto'), p.getByRole('button', { name: /^Mudar/ }).first()] },
  estoque: { preparar: (p) => ir(p, 'estoque'), marcas: (p) => ['Chegou', 'Perdi', 'Contei'].map((t) => p.locator('.est-botoes button').filter({ hasText: t }).first()) },
  custo: { preparar: async (p) => { await ir(p, 'estoque'); await p.locator('.est-botoes button').filter({ hasText: 'Chegou' }).first().click(); await p.getByLabel('Quantos chegaram?').fill('24'); await p.getByLabel('Quanto custou?').fill('72,00'); }, marcas: (p) => [p.getByLabel('Quanto custou?'), botao(p, 'Por tudo')] },
  'relatorio-estoque': { dados: 'custos', preparar: async (p) => { await ir(p, 'relatorios'); await p.locator('.tela-topo').getByRole('button', { name: 'Estoque', exact: true }).click(); await p.getByText('Quanto sobrou por produto').waitFor(); }, marcas: (p) => [p.locator('.tela-topo').getByRole('button', { name: 'Estoque', exact: true }), p.getByText('Sobrou nas vendas').first(), p.locator('.rel-numeros .cartao', { hasText: 'Compras' })] },
  relatorios: { preparar: (p) => ir(p, 'relatorios'), marcas: (p) => [botao(p, 'Escolher datas'), p.getByText('Total vendido').first(), botao(p, 'Baixar planilha')] },
  filial: { dados: 'lojas', preparar: (p) => ir(p, 'ajustes/lojas'), marcas: (p) => [comeca(p, 'É a matriz'), botao(p, 'Nova filial'), botao(p, 'Gerar outro código')] },
  lojas: { dados: 'lojas', preparar: (p) => ir(p, 'lojas'), marcas: (p) => [botao(p, 'Hoje'), p.getByText(/^Todas as lojas/).first(), botao(p, 'Ver Praia')] },
  computadores: { preparar: async (p) => { await ir(p, 'ajustes/computadores'); await p.getByText('Se ele não achar').evaluate((e) => { e.nextElementSibling.textContent = '192.168.0.10:8090'; }).catch(() => {}); }, marcas: (p) => [comeca(p, 'Vendas e gerência'), comeca(p, 'Só retaguarda'), p.getByRole('heading', { name: 'Colocar outro computador' })] },
  usuarios: { preparar: (p) => ir(p, 'ajustes/usuarios'), marcas: (p) => [botao(p, 'Novo usuário')] },
  bairros: { preparar: async (p) => { await ir(p, 'ajustes/bairros'); await p.getByLabel('Taxa de Centro').fill('6,00'); }, marcas: (p) => [botao(p, 'Trazer da cidade'), botao(p, 'Novo bairro'), p.getByLabel('Taxa de Centro'), botao(p, 'Salvar 1 taxa')] },
  impressoras: { preparar: (p) => ir(p, 'ajustes/impressoras'), marcas: (p) => [p.getByRole('button', { name: /^Mudar/ }).first(), comeca(p, 'Imprimir um teste')] },
  atalhos: { preparar: async (p) => { await ir(p, 'caixa'); }, marcas: (p) => [p.locator('.lado nav button').first(), botao(p, 'Atalhos')] },
  modelos: { preparar: (p) => ir(p, 'ajustes/modelos'), marcas: (p) => [botao(p, 'Balcão'), p.getByRole('switch').first(), p.locator('.mi-mostra .mi-pedaco').first()] },
  // Só o programa instalado mostra o botão de escolher a pasta: aqui fingimos que é ele
  copia: { sistema: { escolherPasta: async () => null }, preparar: (p) => ir(p, 'ajustes/copia'), marcas: (p) => [botao(p, 'Escolher a pasta')] },
};

// Desenha os números por cima da tela. "popover" fica acima até de uma janela aberta.
async function numerar(p, marcas) {
  const caixas = [];
  for (const [i, m] of marcas.entries()) { await m.waitFor({ timeout: 5000 }).catch(() => { throw new Error(`não achei o lugar do número ${i + 1}`); }); caixas.push(await m.boundingBox()); }
  await p.evaluate((lista) => {
    const d = document.createElement('div'); d.popover = 'manual'; d.id = 'numeros';
    d.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;margin:0;padding:0;border:0;background:none;overflow:hidden;pointer-events:none';
    lista.forEach((c, i) => {
      const borda = document.createElement('div'), n = document.createElement('div');
      borda.style.cssText = `position:absolute;left:${c.x - 4}px;top:${c.y - 4}px;width:${c.width + 8}px;height:${c.height + 8}px;border:3px solid #E08A00;border-radius:14px`;
      n.style.cssText = `position:absolute;left:${Math.max(2, c.x - 27)}px;top:${Math.max(2, c.y - 25)}px;width:34px;height:34px;border-radius:50%;background:#FFC95C;border:2.5px solid #17211C;color:#17211C;font:800 19px/29px Figtree,sans-serif;text-align:center`;
      n.textContent = i + 1; d.append(borda, n);
    });
    document.body.append(d); d.showPopover();
  }, caixas);
}

async function tirar(nome) {
  const f = FOTOS[nome], celular = f.papel === 'motoboy';
  const a = await abrir({ papel: f.papel || 'admin', largura: celular ? 390 : 1240, altura: f.altura || (celular ? 760 : 720), movimento: f.movimento, sistema: f.sistema });
  try {
    const p = a.pagina; p.setDefaultTimeout(6000); await p.waitForTimeout(500);
    if (f.dados) { await DADOS[f.dados](a); await p.reload(); await p.waitForTimeout(500); }
    await f.preparar(p, a); await p.waitForTimeout(300);
    await numerar(p, f.marcas(p));
    const png = await p.screenshot({ animations: 'disabled' });
    // O navegador converte para WEBP, que pesa bem menos
    const webp = await p.evaluate(async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL('image/webp', 0.86).split(',')[1]; }, png.toString('base64'));
    fs.writeFileSync(path.join(PASTA, nome + '.webp'), Buffer.from(webp, 'base64'));
  } finally { await a.fechar(); }
}

// O manual em PDF, para baixar e imprimir: os mesmos textos e fotos da tela, um assunto por página
async function fazerPdf() {
  const a = await abrir({ papel: null, movimento: false });
  try {
    await a.pagina.goto(a.url + '/baixar.html');
    await a.pagina.evaluate(async () => {
      const m = await import('/manual/assuntos.js'), ASSUNTOS = m.ASSUNTOS.filter((x) => x.id !== 'video'), GRUPOS = m.GRUPOS.filter((g) => ASSUNTOS.some((x) => x.grupo === g)); // papel não passa vídeo
      const negrito = (t) => t.split('**').map((x, i) => (i % 2 ? `<b>${x}</b>` : x)).join('');
      const parte = (p) => `<section class="${p.celular ? 'celular' : ''}"><h2>${p.titulo}</h2>${p.foto ? `<img src="/manual/fotos/${p.foto}.webp">` : ''}${p.teclas ? `<table>${p.teclas.map(([t, faz]) => `<tr><th>${t}</th><td>${faz}</td></tr>`).join('')}</table>` : `<ol>${p.passos.map((t) => `<li>${negrito(t)}</li>`).join('')}</ol>`}${p.dica ? `<p class="dica"><b>Dica:</b> ${negrito(p.dica)}</p>` : ''}</section>`;
      document.head.innerHTML = `<title>Manual do Mesa e Chapa</title><style>
        @font-face { font-family: Figtree; font-weight: 300 900; src: url(/lib/figtree.woff2) format('woff2'); }
        body { font: 12.5pt/1.45 Figtree, sans-serif; color: #16201B; margin: 0; } h1 { font-size: 24pt; margin: 0 0 2mm; color: #0A4A31; } h2 { font-size: 15pt; margin: 6mm 0 3mm; }
        article { break-before: page; } section { break-inside: avoid; } img { width: 100%; border: 1px solid #C6D0CA; border-radius: 3mm; } .celular img { width: 62mm; float: right; margin-left: 6mm; } .celular { display: flow-root; }
        ol { padding: 0; margin: 4mm 0; list-style: none; counter-reset: n; } li { counter-increment: n; padding-left: 10mm; position: relative; margin-bottom: 2.5mm; } li::before { content: counter(n); position: absolute; left: 0; width: 6.5mm; height: 6.5mm; border-radius: 50%; background: #FFC95C; font-weight: 800; text-align: center; line-height: 6.5mm; font-size: 11pt; }
        th { text-align: left; white-space: nowrap; padding: 1.5mm 8mm 1.5mm 0; } td { padding: 1.5mm 0; }
        .dica { background: #E3F1EA; border-radius: 2mm; padding: 3mm 4mm; margin: 0; } .capa h1 { font-size: 34pt; margin-top: 20mm; } .capa h3 { margin: 5mm 0 1mm; color: #55625B; } .capa li::before { content: none; } .capa li { padding: 0; margin: 0 0 1mm; } .capa a { color: inherit; text-decoration: none; }</style>`;
      document.body.innerHTML = `<div class="capa"><h1>Mesa e Chapa</h1><p style="font-size:16pt">Manual de uso</p>${GRUPOS.map((g) => `<h3>${g}</h3><ol>${ASSUNTOS.filter((x) => x.grupo === g).map((x) => `<li><a href="#${x.id}">${x.nome}</a></li>`).join('')}</ol>`).join('')}</div>`
        + ASSUNTOS.map((x) => `<article id="${x.id}"><h1>${x.nome}</h1><p>${x.resumo}</p>${x.partes.map(parte).join('')}</article>`).join('');
      // O PDF guarda WEBP sem compactar: em JPEG o arquivo fica bem menor
      for (const i of document.images) { await i.decode(); const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; c.getContext('2d').drawImage(i, 0, 0); i.src = c.toDataURL('image/jpeg', 0.85); await i.decode(); }
      await document.fonts.ready;
    });
    await a.pagina.pdf({ path: path.join(PASTA, '..', 'manual.pdf'), format: 'A4', printBackground: true, margin: { top: '14mm', bottom: '16mm', left: '15mm', right: '15mm' }, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font-size:8pt;width:100%;text-align:center;color:#55625B">Mesa e Chapa, página <span class="pageNumber"></span></div>' });
  } finally { await a.fechar(); }
}

async function principal(pedidas) {
  const lista = pedidas.length ? pedidas : Object.keys(FOTOS); let erros = 0;
  fs.mkdirSync(PASTA, { recursive: true });
  const fila = [...lista];
  await Promise.all([1, 2, 3, 4].map(async () => { while (fila.length) { const n = fila.shift(); try { await tirar(n); console.log('ok  ', n); } catch (e) { erros++; console.log('ERRO', n, e.message.split('\n')[0]); } } }));
  if (!erros) { await fazerPdf(); console.log('ok   manual.pdf'); }
  process.exitCode = erros ? 1 : 0;
}
module.exports = { FOTOS };
if (require.main === module) principal(process.argv.slice(2));
