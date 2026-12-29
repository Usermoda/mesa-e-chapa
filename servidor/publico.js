// =====================================================================
// SERVIDOR DOS CLIENTES (cardápio online)
// É separado do servidor principal de propósito. Aqui só existem as páginas do
// cliente: caixa, relatórios, ajustes e entrada com senha NÃO existem nesta porta,
// então um endereço divulgado no Instagram não leva ninguém para dentro do sistema.
// Os clientes chegam pelo túnel do Cloudflare ou pelo Wi-Fi do restaurante.
// =====================================================================
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Aviso, exigir, lerCorpo } = require('./util');
const { daInternet, nesteComputador } = require('./acesso');

const TELAS = path.join(__dirname, '..', 'telas');
const TIPOS = { '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.webp': 'image/webp', '.html': 'text/html; charset=utf-8', '.webmanifest': 'application/manifest+json' };
// A lista do que pode sair. Arquivo que não está aqui não existe para o cliente.
const LIBERADOS = new Set(['/base.js', '/formatos.js', '/base.css', '/icones.js', '/comida.js', '/lib/preact.js', '/lib/figtree.woff2']);
const PASTAS = /^\/(?:publico|icones)\/[a-z0-9-]+\.(?:js|css|png|webp)$/i;
// O aplicativo das lojas (aplicativo-cliente) leva as telas dentro dele: o pedido chega de outro "site", que é o próprio celular.
// Estes são os nomes que o Android e o iPhone dão a ele. Só eles podem perguntar de fora.
const APPS = new Set(['https://localhost', 'capacitor://localhost']);
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function criarPublico({ banco, online, avisar, prova, ruaNosBairros, atende, rede }) {
  // Quem é o visitante: pelo túnel, o endereço de internet que o Cloudflare informa; pelo Wi-Fi, o do próprio aparelho.
  // O que vem do Wi-Fi não pode dizer que é do Cloudflare: senão alguém trocaria de endereço para fugir dos limites.
  const ipDe = (req) => (nesteComputador(req) ? String(req.headers['cf-connecting-ip'] || '').slice(0, 45) : req.socket.remoteAddress);
  const doApp = (req) => APPS.has(req.headers.origin);
  // O código que reconhece o celular: a página manda por cookie; o aplicativo, que não tem cookie, por um cabeçalho
  const lerCodigo = (req) => (doApp(req) ? /^([\w-]{43})$/.exec(req.headers['x-aparelho'] || '') : /(?:^|;\s*)aparelho=([\w-]{43})(?:;|$)/.exec(req.headers.cookie || ''))?.[1];
  const porCookie = (req, res, token, dias = 365) => res.setHeader('Set-Cookie', `aparelho=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${dias * 86400}${daInternet(req) ? '; Secure' : ''}`);

  // [método, endereço, função]. ":c" é o código sorteado do pedido
  const ROTAS = [
    ['GET', '/api/loja', () => ({ ...online.loja(), rede: rede() })],
    ['GET', '/api/logo', ({ res }) => {
      const m = /^data:(image\/[a-z]+);base64,(.+)$/.exec(banco.config().logo); exigir(m, 'Não encontrado.', 404);
      res.writeHead(200, { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=604800' }); res.end(Buffer.from(m[2], 'base64'));
    }],
    ['GET', '/api/produtos/:n/foto', ({ p, res }) => {
      const f = online.visivel(Number(p[0])) && banco.um('SELECT tipo, imagem FROM produto_fotos WHERE produto_id = ?', Number(p[0])); exigir(f, 'Não encontrado.', 404);
      res.writeHead(200, { 'Content-Type': f.tipo, 'Cache-Control': 'public, max-age=604800' }); res.end(f.imagem);
    }],
    ['POST', '/api/cupom', ({ req, corpo }) => { online.contar('cupom:' + ipDe(req), 90, 3_600_000, 'Muitas tentativas. Espere um pouco para tentar outro cupom.'); return online.verCupom(corpo, { aparelho: online.aparelho(lerCodigo(req)) }); }],
    ['POST', '/api/premios', ({ req, corpo }) => online.premios(corpo.telefone, online.aparelho(lerCodigo(req)))],
    // Digitou a rua: em que bairro ela fica? Vai por POST para o endereço da pessoa não ficar escrito em registros de acesso
    ['POST', '/api/rua', ({ req, corpo }) => {
      const cheio = 'Muitas buscas seguidas. Escolha o bairro na lista.'; online.contar('rua:' + ipDe(req), 90, 60_000, cheio); online.contar('ruas', 300, 60_000, cheio);
      const { certo, opcoes } = ruaNosBairros(corpo);
      return { certo, opcoes: opcoes.map(({ id, rua, rotulo, taxa }) => ({ bairro_id: id, rua, rotulo, taxa })) }; // sem bairro_id = não entregamos lá
    }],
    // Bairro que cobra pela distância: a página pergunta a taxa do endereço. Só o valor sai daqui
    ['POST', '/api/taxa', ({ req, corpo }) => {
      const cheio = 'Muitas buscas seguidas. Espere um pouco e tente de novo.'; online.contar('taxa:' + ipDe(req), 90, 60_000, cheio); online.contar('taxas', 300, 60_000, cheio);
      return { taxa: online.entrega(corpo).taxa };
    }],
    // Aplicativo, restaurante com mais de uma loja: esta está aberta? Entrega no endereço? Sem endereço, só diz se está aberta
    ['POST', '/api/atende', ({ req, corpo }) => {
      const cheio = 'Muitas buscas seguidas. Espere um pouco e tente de novo.'; online.contar('atende:' + ipDe(req), 60, 60_000, cheio); online.contar('atendem', 300, 60_000, cheio);
      const { aberto, pausado, abre, fecha, prazo } = online.loja();
      return { aberto, pausado, abre, fecha, prazo, ...(String(corpo.rua || '').trim() ? atende(corpo) : {}) };
    }],
    ['POST', '/api/pedidos', ({ req, res, corpo }) => {
      const r = online.fazer(corpo, { aparelho: online.aparelho(lerCodigo(req)), ip: ipDe(req) });
      if (r.aparelho && !doApp(req)) porCookie(req, res, r.aparelho);
      avisar(); return { ...online.acompanhar(r.codigo), ...(r.aparelho && doApp(req) ? { aparelho: r.aparelho } : {}) };
    }],
    ['GET', '/api/pedidos/:c', ({ p }) => online.acompanhar(p[0])],
    ['POST', '/api/pedidos/:c/desistir', ({ p }) => { const r = online.desistir(p[0]); avisar(); return r; }],
    // O cliente quer receber no celular os avisos deste pedido
    ['POST', '/api/pedidos/:c/avisar', ({ req, p, corpo }) => { online.contar('avisar:' + ipDe(req), 60, 3_600_000, 'Muitas tentativas. Espere um pouco.'); return online.pedirAvisos(p[0], corpo); }],
    ['POST', '/api/esquecer', ({ req, res }) => {
      const id = online.aparelho(lerCodigo(req)), r = id ? online.esquecer(id) : { ok: true, ficou: false };
      if (!doApp(req)) porCookie(req, res, '', 0); if (id) avisar(); return r;
    }],
  ].map(([metodo, rota, fn]) => ({ metodo, fn, re: new RegExp('^' + rota.replace(':n', '(\\d{1,12})').replace(':c', '([\\w-]{22})') + '$') }));

  function arquivo(req, res, caminho, tipo) {
    const alvo = path.join(TELAS, caminho);
    let s; try { s = fs.statSync(alvo); } catch { throw new Aviso('Não encontrado.', 404); }
    // Etiqueta do arquivo: se o celular já tem a mesma, respondemos "não mudou" e ele não baixa de novo
    const etiqueta = `"${s.size.toString(36)}-${Math.round(s.mtimeMs).toString(36)}"`;
    const cab = { 'Content-Type': tipo || TIPOS[path.extname(alvo)], ETag: etiqueta, 'Cache-Control': 'no-cache' };
    if (req.headers['if-none-match'] === etiqueta) { res.writeHead(304, cab); return res.end(); }
    res.writeHead(200, cab); res.end(fs.readFileSync(alvo));
  }

  // A página já sai com o nome do restaurante, para aparecer certo ao mandar o endereço no WhatsApp
  function pagina(res) {
    const c = banco.config(), troca = { nome: c.nome_restaurante, cor: c.cor, icone: c.online_icone_de, imagem: c.logo && c.online_endereco ? `<meta property="og:image" content="${esc(c.online_endereco)}/api/logo">` : '' };
    const texto = fs.readFileSync(path.join(TELAS, 'publico', 'index.html'), 'utf8').replace(/\{\{(nome|cor|icone)\}\}/g, (_, k) => esc(troca[k])).replace('{{imagem}}', () => troca.imagem);
    res.writeHead(200, { 'Content-Type': TIPOS['.html'], 'Cache-Control': 'no-cache' }); res.end(texto);
  }

  // "Ficha" que o celular lê ao colocar a página na tela de início. No iPhone, só assim ela pode receber avisos.
  // O atalho do iPhone não enxerga o que o Safari guardou: por isso ele já abre no pedido que a pessoa estava vendo.
  function ficha(res, codigo) {
    const c = banco.config(), pedido = /^[\w-]{22}$/.test(codigo || '') ? '?pedido=' + codigo : '';
    res.writeHead(200, { 'Content-Type': TIPOS['.webmanifest'], 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify({ id: '/', name: c.nome_restaurante, short_name: c.nome_restaurante, lang: 'pt-BR', start_url: '/' + pedido, scope: '/', display: 'standalone', background_color: '#FFFFFF', theme_color: c.cor,
      icons: [{ src: '/icone.png?v=' + c.online_icone_de, sizes: tamanho(c.online_icone), type: 'image/png' }, { src: '/icone-mascara.png?v=' + c.online_icone_de, sizes: tamanho(c.online_icone_mascara), type: 'image/png', purpose: 'maskable' }] }));
  }
  // Largura e altura ficam sempre no mesmo lugar de um PNG. Sem ícone próprio, vai o do programa, de 512
  const tamanho = (png) => { if (!png) return '512x512'; const b = Buffer.from(png.slice(0, 64), 'base64'); return `${b.readUInt32BE(16)}x${b.readUInt32BE(20)}`; };

  // O ícone do restaurante, que a tela do gestor desenhou (telas/icone-online.js). Enquanto não existe, vai o do programa
  function icone(req, res, mascara) {
    const png = banco.config()[mascara ? 'online_icone_mascara' : 'online_icone'];
    if (!png) return arquivo(req, res, mascara ? '/icones/mascara.png' : '/icones/512.png');
    res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' }); res.end(Buffer.from(png, 'base64'));
  }

  const servidor = http.createServer(async (req, res) => {
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer');
    if (doApp(req)) { res.setHeader('Access-Control-Allow-Origin', req.headers.origin); res.setHeader('Vary', 'Origin'); }
    const responder = (status, dados) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(dados)); };
    try {
      const url = new URL('http://local' + (req.url.startsWith('/') ? req.url : '/')), metodo = req.method === 'HEAD' ? 'GET' : req.method, caminho = url.pathname;
      if (caminho === '/api/prova' && metodo === 'GET') return responder(200, { prova });
      if (!nesteComputador(req)) {
        exigir(!req.headers['cf-connecting-ip'], `O túnel precisa ficar neste computador e apontar para http://localhost:${servidor.address().port}.`, 403);
        online.contar('visita:' + ipDe(req), 600, 60_000, 'Muitos acessos seguidos. Espere um minuto.');
      } else if (daInternet(req)) {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000');
        exigir(banco.config().online_endereco, 'O cardápio online está desligado.', 403);
        online.contar('visita:' + ipDe(req), 600, 60_000, 'Muitos acessos seguidos. Espere um minuto.');
      }
      // Antes de mandar um pedido, o celular pergunta se o aplicativo pode
      if (req.method === 'OPTIONS' && doApp(req)) { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST', 'Access-Control-Allow-Headers': 'Content-Type, X-Aparelho', 'Access-Control-Max-Age': '86400' }); return res.end(); }
      if (!caminho.startsWith('/api/')) {
        exigir(metodo === 'GET', 'Não permitido.', 405);
        if (caminho === '/') return pagina(res);
        if (caminho === '/cardapio.webmanifest') return ficha(res, url.searchParams.get('pedido'));
        // Os dois últimos nomes são os que o iPhone procura sozinho
        if (['/icone.png', '/icone-mascara.png', '/apple-touch-icon.png', '/apple-touch-icon-precomposed.png'].includes(caminho)) return icone(req, res, caminho === '/icone-mascara.png');
        if (caminho === '/sw.js') return arquivo(req, res, '/publico/sw.js');
        exigir(LIBERADOS.has(caminho) || PASTAS.test(caminho), 'Não encontrado.', 404);
        return arquivo(req, res, caminho);
      }
      for (const r of ROTAS) {
        const m = r.metodo === metodo && r.re.exec(caminho); if (!m) continue;
        // Só aceitamos JSON: impede que outro site mande formulários escondidos
        if (metodo === 'POST') exigir((req.headers['content-type'] || '').startsWith('application/json'), 'Formato inválido.', 415);
        const corpo = metodo === 'POST' ? await lerCorpo(req, 60_000) : {};
        const dados = r.fn({ req, res, corpo, p: m.slice(1) });
        if (!res.writableEnded) responder(200, dados);
        return;
      }
      throw new Aviso('Não encontrado.', 404);
    } catch (e) {
      if (!(e instanceof Aviso)) console.error('Cardápio online:', e);
      if (!res.headersSent) responder(e instanceof Aviso ? e.status : 500, { erro: e instanceof Aviso ? e.message : 'Algo deu errado. Tente de novo.' });
    }
  });
  servidor.headersTimeout = 15_000; servidor.requestTimeout = 30_000;

  let problema = 'O cardápio online ainda não ligou.';
  return {
    servidor, porta: () => servidor.address()?.port || 0, problema: () => problema,
    // Se a porta estiver ocupada por outro programa, o restaurante continua funcionando: só o cardápio online fica parado
    ouvir: (porta) => new Promise((ok) => {
      servidor.once('error', (e) => { problema = e.code === 'EADDRINUSE' ? `Outro programa está usando a porta ${porta}. Reinicie o computador.` : e.message; console.error('Cardápio online:', e.message); ok(0); });
      servidor.listen(porta, '0.0.0.0', () => { problema = ''; ok(servidor.address().port); });
    }),
    fechar: () => new Promise((ok) => { if (!servidor.listening) return ok(); servidor.close(() => ok()); servidor.closeAllConnections(); }),
  };
}

module.exports = { criarPublico };
