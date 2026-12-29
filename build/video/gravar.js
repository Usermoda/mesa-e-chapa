// =====================================================================
// GRAVA O VÍDEO DO PROGRAMA, com as telas de verdade e dados inventados.
//   node build/video/gravar.js falas falas.json            1. separa as falas
//   python build/video/narrar.py falas.json audios ...     2. cria os áudios
//   node build/video/gravar.js gravar audios saida.mp4     3. grava e monta (precisa do ffmpeg)
// Para refazer só algumas cenas: acrescente os números no fim (as outras vêm da última vez).
//
// Não é uma filmagem: cada quadro é uma foto da tela. Por isso não treme nem perde quadro.
// =====================================================================
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const rodar = promisify(require('node:child_process').execFile);
const { abrir } = require('../../testes/apoio');
const CENAS = require('./cenas');
const QPS = 25, PC = { width: 1280, height: 720 }, CEL = { width: 390, height: 720 }, ESCALA = 1.25; // a tela ocupa 1600x900 do vídeo de 1920x1080
const TRABALHO = path.join(os.tmpdir(), 'video-mesa-e-chapa');
const ffmpeg = (...a) => rodar('ffmpeg', ['-loglevel', 'error', '-y', ...a], { maxBuffer: 1e8 });
const espera = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Dados a mais para algumas telas não ficarem vazias
const EXTRA = {
  async pedidos(a, quantos) {
    const { produtos, formas } = await a.admin('GET', '/cardapio'), bairros = await a.admin('GET', '/bairros'), id = (n) => produtos.find((x) => x.nome === n).id, feitos = [];
    const nomes = [['Ana Exemplo', 'Rua das Flores', '45', 'X-Salada'], ['Bruno Exemplo', 'Rua do Campo', '210', 'Frango grelhado'], ['Carla Exemplo', 'Rua do Sol', '88', 'X-Burger']];
    for (const [i, [nome, rua, numero, item]] of nomes.slice(0, quantos).entries()) {
      const c = await a.admin('POST', '/clientes', { nome, telefone: `5190000001${i}`, endereco: { rua, numero, bairro_id: bairros[i % bairros.length].id } });
      feitos.push(await a.admin('POST', '/vendas', { chave: `video-pedido-${i}`, tipo: 'entrega', cliente_id: c.id, endereco_id: c.enderecos[0].id, forma_id: formas[1].id, itens: [{ produto_id: id(item), qtd: 1 }, { produto_id: id('Suco natural'), qtd: 1 }] }));
    }
    return { feitos, formas };
  },
  async entregas(a) { const { feitos, formas } = await EXTRA.pedidos(a, 3); await a.admin('POST', `/entregas/${feitos[0].id}`, { para: 'rua' }); await a.admin('POST', `/vendas/${feitos[1].id}/pagar`, { chave: 'video-pago-1', forma_id: formas[1].id, recebido: feitos[1].falta }); for (const para of ['rua', 'entregue']) await a.admin('POST', `/entregas/${feitos[1].id}`, { para }); },
  async rota(a) { await EXTRA.pedidos(a, 2); },
  async vendas(a) {
    const { produtos, formas } = await a.admin('GET', '/cardapio'), id = (n) => produtos.find((x) => x.nome === n).id;
    for (const [i, [nome, qtd, forma]] of [['X-Burger', 6, 0], ['X-Bacon', 4, 1], ['Batata frita', 5, 2], ['Suco natural', 7, 1], ['À la minuta', 3, 3], ['X-Salada', 2, 0]].entries()) {
      const v = await a.admin('POST', '/vendas', { chave: `video-venda-${i}`, tipo: 'balcao', itens: [{ produto_id: id(nome), qtd }] }); await a.admin('POST', `/vendas/${v.id}/pagar`, { chave: `video-paga-${i}`, forma_id: formas[forma].id, recebido: v.falta });
    }
  },
};

const duracao = async (arquivo) => Number((await rodar('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arquivo])).stdout);

// Fundo do vídeo: moldura, legenda e, no celular, o título ao lado
function fundo(cena) {
  const estilo = `@font-face{font-family:Figtree;font-weight:300 900;src:url(/lib/figtree.woff2)}*{box-sizing:border-box}body{margin:0;width:1920px;height:1080px;overflow:hidden;background:#12201A;color:#FFF;font-family:Figtree;position:relative}
    .fala{position:absolute;left:160px;right:160px;top:944px;height:120px;display:grid;place-items:center;text-align:center;font-size:35px;line-height:1.25;font-weight:600;text-wrap:balance}.meio{height:944px;display:grid;place-items:center;align-content:center;gap:34px}h1{font-size:120px;margin:0;font-weight:800;letter-spacing:-.03em}h2{position:absolute;left:180px;top:380px;width:480px;font-size:64px;line-height:1.1;margin:0;font-weight:780}.meio p{font-size:44px;margin:0;color:#FFC95C;font-weight:650}`;
  const meio = cena.cartao ? `<div class="meio"><img src="/icones/512.png" width="220" height="220" style="border-radius:48px"><h1>Mesa e Chapa</h1><p>${cena.cartao === 'fim' ? 'O manual completo está dentro do programa' : 'Caixa, mesas, delivery e motoboy'}</p></div>` : cena.celular ? `<h2>${cena.celular}</h2>` : '';
  return [estilo, `${meio}<div class="fala"><span>${cena.fala}</span></div>`];
}

async function gravarCena(i, audio) {
  const cena = CENAS[i], pasta = path.join(TRABALHO, String(i).padStart(2, '0')); fs.rmSync(pasta, { recursive: true, force: true }); fs.mkdirSync(pasta, { recursive: true });
  const fala = await duracao(audio), tamanho = cena.celular ? CEL : PC;
  const a = await abrir({ papel: cena.cartao ? null : cena.papel || 'admin', movimento: cena.movimento !== false && !cena.cartao });
  try {
    // ---------- Fundo com a legenda ----------
    const f = await a.pagina.context().newPage(); await f.setViewportSize({ width: 1920, height: 1080 }); await f.goto(a.url + '/baixar.html');
    await f.evaluate(async ([estilo, corpo]) => { document.head.innerHTML = `<style>${estilo}</style>`; document.body.innerHTML = corpo; await document.fonts.load('600 35px Figtree'); await document.fonts.ready; await Promise.all([...document.images].map((x) => x.decode())); }, fundo(cena));
    await f.screenshot({ path: path.join(pasta, 'fundo.png') }); await f.close();
    const total = 0.35 + fala + 0.55, saida = path.join(TRABALHO, `cena-${String(i).padStart(2, '0')}.mp4`), codec = ['-r', String(QPS), '-c:v', 'libx264', '-crf', '20', '-preset', 'medium', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '1'];
    const som = ['-itsoffset', '0.35', '-i', audio];
    if (cena.cartao) { await ffmpeg('-loop', '1', '-framerate', String(QPS), '-i', path.join(pasta, 'fundo.png'), ...som, '-t', String(total), '-map', '0:v', '-map', '1:a', '-af', 'apad', ...codec, saida); return total; }

    // ---------- A tela, quadro a quadro ----------
    if (cena.movimentoExtra) await EXTRA[cena.movimentoExtra](a);
    const contexto = await a.pagina.context().browser().newContext({ viewport: tamanho, deviceScaleFactor: ESCALA, locale: 'pt-BR', storageState: await a.pagina.context().storageState(), reducedMotion: 'reduce' });
    const p = await contexto.newPage(); p.setDefaultTimeout(8000); await p.goto(a.url); await p.waitForTimeout(700);
    await cena.preparar(p, a); await p.waitForTimeout(300);
    let x = tamanho.width * 0.55, y = tamanho.height * 0.6, tempo = 0, n = 0; const quadros = [];
    // A setinha fica numa camada por cima de tudo, até das janelas
    const seta = (toque = 0) => p.evaluate(([x, y, toque]) => {
      let d = document.getElementById('seta');
      if (!d) { d = document.createElement('div'); d.id = 'seta'; d.popover = 'manual'; d.style.cssText = 'position:fixed;inset:auto;margin:0;padding:0;border:0;background:none;overflow:visible;pointer-events:none;width:0;height:0'; d.innerHTML = '<i style="position:absolute;width:52px;height:52px;left:-26px;top:-26px;border-radius:50%;background:#FFC95C"></i><svg width="30" height="38" viewBox="0 0 30 38" style="position:absolute;left:-3px;top:-2px"><path d="M3 2v27l7-6 5 12 5-2-5-12h9z" fill="#17211C" stroke="#FFF" stroke-width="2.5" stroke-linejoin="round"/></svg>'; document.body.append(d); }
      const janelas = document.querySelectorAll('dialog[open], [popover]:popover-open:not(#seta)').length; if (!d.matches(':popover-open') || d.dataset.n !== String(janelas)) { if (d.matches(':popover-open')) d.hidePopover(); d.showPopover(); d.dataset.n = janelas; }
      d.style.left = x + 'px'; d.style.top = y + 'px'; d.firstChild.style.opacity = toque ? 0.75 : 0; d.firstChild.style.transform = `scale(${0.5 + toque * 0.7})`;
    }, [x, y, toque]);
    const foto = async (dura = 1 / QPS, toque = 0) => { await seta(toque); const arq = path.join(pasta, String(n++).padStart(4, '0') + '.jpg'); await p.screenshot({ path: arq, type: 'jpeg', quality: 93 }); quadros.push([arq, dura]); tempo += dura; };
    const parar = (s) => { if (s <= 0) return; const q = Math.max(1, Math.round(s * QPS)) / QPS; quadros.at(-1)[1] += q; tempo += q; };
    const c = {
      ate: async (parte) => parar(0.35 + fala * parte - tempo),
      mover: async (alvo) => {
        await alvo.waitFor(); await alvo.scrollIntoViewIfNeeded(); const b = await alvo.boundingBox(), dx = b.x + Math.min(b.width * 0.6, 160), dy = b.y + b.height * 0.6, x0 = x, y0 = y, passos = Math.max(8, Math.min(18, Math.round(Math.hypot(dx - x0, dy - y0) / 40)));
        for (let k = 1; k <= passos; k++) { const t = k / passos, s = t * t * (3 - 2 * t); x = x0 + (dx - x0) * s; y = y0 + (dy - y0) * s; await foto(); }
        await p.mouse.move(x, y);
      },
      clicar: async (alvo) => { await c.mover(alvo); for (const t of [0.4, 0.8, 1]) await foto(undefined, t); await alvo.click(); await espera(250); for (const t of [0.6, 0.2]) await foto(undefined, t); await foto(); },
      digitar: async (alvo, texto) => { await c.clicar(alvo); await alvo.fill(''); for (let k = 1; k <= texto.length; k++) { await alvo.fill(texto.slice(0, k)); if (k === texto.length) await espera(350); await foto(3 / QPS); } },
    };
    await foto(); await cena.fazer(c, p, a); await espera(250); await foto(); parar(total - tempo);
    const lista = path.join(pasta, 'quadros.txt'); fs.writeFileSync(lista, quadros.map(([q, d]) => `file '${q}'\nduration ${d.toFixed(3)}`).join('\n') + `\nfile '${quadros.at(-1)[0]}'\n`);
    const [l, h] = [tamanho.width * ESCALA, tamanho.height * ESCALA].map((v) => Math.floor(v / 2) * 2), esquerda = cena.celular ? 870 : 160;
    await ffmpeg('-loop', '1', '-framerate', String(QPS), '-i', path.join(pasta, 'fundo.png'), '-f', 'concat', '-safe', '0', '-i', lista, ...som, '-filter_complex', `[1:v]fps=${QPS},scale=${l}:${h}[t];[0:v][t]overlay=${esquerda}:28[v]`, '-map', '[v]', '-map', '2:a', '-af', 'apad', '-t', String(Math.max(total, tempo)), ...codec, saida);
    return Math.max(total, tempo);
  } finally { await a.fechar(); }
}

async function gravar(audios, saida, pedidas) {
  fs.mkdirSync(TRABALHO, { recursive: true });
  const fila = pedidas.length ? pedidas.map(Number) : CENAS.map((_, i) => i); let erros = 0;
  await Promise.all([1, 2, 3, 4].map(async () => { while (fila.length) { const i = fila.shift(); try { console.log('ok  ', i, (await gravarCena(i, path.join(audios, String(i).padStart(2, '0') + '.wav'))).toFixed(1) + 's'); } catch (e) { erros++; console.log('ERRO', i, e.message.slice(0, 400)); } } }));
  if (erros) { process.exitCode = 1; return; }
  const lista = path.join(TRABALHO, 'cenas.txt'); fs.writeFileSync(lista, CENAS.map((_, i) => `file '${path.join(TRABALHO, `cena-${String(i).padStart(2, '0')}.mp4`)}'`).join('\n'));
  await ffmpeg('-f', 'concat', '-safe', '0', '-i', lista, '-c', 'copy', '-movflags', '+faststart', saida);
  console.log(saida, (await duracao(saida)).toFixed(1) + 's', (fs.statSync(saida).size / 1e6).toFixed(1) + ' MB');
}

const [, , acao, ...resto] = process.argv;
if (acao === 'falas') fs.writeFileSync(resto[0], JSON.stringify(CENAS.map((c) => c.lido || c.fala)));
else if (acao === 'gravar') gravar(resto[0], resto[1], resto.slice(2));
else console.log('Veja as instruções no começo deste arquivo.');
