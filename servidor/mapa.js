// =====================================================================
// MAPA: descobre onde fica um endereço SEM mandar o endereço para ninguém.
//
// O IBGE publica, de graça, a posição de cada endereço do Brasil (cadastro
// CNEFE, do Censo 2022). Baixamos uma vez o arquivo da cidade e guardamos em
// "mapa.db", ao lado do banco. Depois disso tudo é consultado aqui mesmo.
//
// Rua nova (depois de 2022) pode não existir no arquivo. Aí tentamos o número
// mais perto, depois o bairro. Se nada servir, devolvemos null e a entrega
// segue normal, só que sem posição.
// =====================================================================
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');
const { Aviso, exigir } = require('./util');

const BASE = 'https://ftp.ibge.gov.br/Cadastro_Nacional_de_Enderecos_para_Fins_Estatisticos/Censo_Demografico_2022/Arquivos_CNEFE/CSV/Municipio/';
// Nome do arquivo de uma cidade: "4314902_PORTO_ALEGRE". Alguns têm acento, como "4317509_SANTO_ÂNGELO"
const CODIGO = /^\d{7}_\p{Lu}[\p{Lu}0-9_'-]*$/u;
// Número de cada estado no IBGE. A pasta do Rio Grande do Sul, por exemplo, é "43_RS"
const ESTADOS = { RO: 11, AC: 12, AM: 13, RR: 14, PA: 15, AP: 16, TO: 17, MA: 21, PI: 22, CE: 23, RN: 24, PB: 25, PE: 26, AL: 27, SE: 28, BA: 29, MG: 31, ES: 32, RJ: 33, SP: 35, PR: 41, SC: 42, RS: 43, MS: 50, MT: 51, GO: 52, DF: 53 };

// ---------- Deixar os nomes de rua iguais ----------
// "R. Dr. Flores da Cunha" e "RUA DOUTOR FLORES DA CUNHA" viram a mesma coisa.
const ABREVIADOS = { R: 'RUA', AV: 'AVENIDA', AVE: 'AVENIDA', TV: 'TRAVESSA', TRAV: 'TRAVESSA', EST: 'ESTRADA', ESTR: 'ESTRADA', ROD: 'RODOVIA', AL: 'ALAMEDA', PC: 'PRACA', PCA: 'PRACA', PRC: 'PRACA', LGO: 'LARGO', BC: 'BECO', VL: 'VILA', JD: 'JARDIM', PQ: 'PARQUE',
  DR: 'DOUTOR', DRA: 'DOUTORA', PROF: 'PROFESSOR', PROFA: 'PROFESSORA', GEN: 'GENERAL', GAL: 'GENERAL', CEL: 'CORONEL', CAP: 'CAPITAO', TEN: 'TENENTE', SGT: 'SARGENTO', MAL: 'MARECHAL', MAJ: 'MAJOR', ALM: 'ALMIRANTE', BRIG: 'BRIGADEIRO', DES: 'DESEMBARGADOR', PRES: 'PRESIDENTE', GOV: 'GOVERNADOR', SEN: 'SENADOR', DEP: 'DEPUTADO', VER: 'VEREADOR', PREF: 'PREFEITO', ENG: 'ENGENHEIRO', PE: 'PADRE', STO: 'SANTO', STA: 'SANTA', D: 'DOM', UM: 'PRIMEIRO' };
const TIPOS = new Set(['RUA', 'AVENIDA', 'TRAVESSA', 'ESTRADA', 'RODOVIA', 'ALAMEDA', 'PRACA', 'LARGO', 'BECO', 'ACESSO', 'SERVIDAO', 'VIA', 'VIELA', 'CAMINHO', 'PASSAGEM', 'LADEIRA', 'QUADRA']);
const TITULOS = new Set(['DOUTOR', 'DOUTORA', 'PROFESSOR', 'PROFESSORA', 'GENERAL', 'CORONEL', 'CAPITAO', 'TENENTE', 'SARGENTO', 'MARECHAL', 'MAJOR', 'ALMIRANTE', 'BRIGADEIRO', 'DESEMBARGADOR', 'PRESIDENTE', 'GOVERNADOR', 'SENADOR', 'DEPUTADO', 'VEREADOR', 'PREFEITO', 'ENGENHEIRO', 'PADRE', 'DOM', 'DONA', 'BARAO', 'VISCONDE', 'CONDE', 'DUQUE']);
const LIGACOES = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E']);
const NUMEROS = ['', 'PRIMEIRO', 'DOIS', 'TRES', 'QUATRO', 'CINCO', 'SEIS', 'SETE', 'OITO', 'NOVE', 'DEZ', 'ONZE', 'DOZE', 'TREZE', 'QUATORZE', 'QUINZE', 'DEZESSEIS', 'DEZESSETE', 'DEZOITO', 'DEZENOVE', 'VINTE'];
const porExtenso = (n) => (n <= 20 ? NUMEROS[n] : n < 30 ? `VINTE ${NUMEROS[n - 20]}` : n === 30 ? 'TRINTA' : n === 31 ? 'TRINTA PRIMEIRO' : String(n));

function palavras(t) {
  const limpo = String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/(\d)[ºª°]/g, '$1').replace(/['’]/g, '').replace(/[^A-Z0-9]+/g, ' ').trim();
  if (!limpo) return [];
  return limpo.split(' ').map((p) => (/^\d{1,2}$/.test(p) && Number(p) > 0 ? porExtenso(Number(p)) : ABREVIADOS[p] || p)).filter((p, i, todas) => !LIGACOES.has(p) || i === todas.length - 1); // "Rua E" continua sendo Rua E
}
// completa = com tipo e título; curta = só o nome ("FLORES CUNHA")
function nomeDeRua(t) {
  const p = palavras(t), completa = p.join(' ');
  let i = 0;
  if (p.length > 1 && TIPOS.has(p[0])) i = 1;
  while (i < p.length - 1 && TITULOS.has(p[i])) i++;
  return { completa, curta: p.slice(i).join(' ') };
}
const nomeDeBairro = (t) => palavras(t).join(' ').replace(/^BAIRRO (?=\S)/, ''); // "BAIRRO FATIMA" e "FATIMA" são o mesmo

// ---------- Nomes para mostrar ----------
// O IBGE escreve tudo em maiúsculas e sem acento: "JARDIM SAO JOAO" vira "Jardim São João".
// Aqui ficam só as palavras mais comuns. As outras saem sem acento, e a pessoa pode corrigir o nome.
const COM_ACENTO = Object.fromEntries(`São João José Antônio Conceição Assunção Glória Vitória Petrópolis Teresópolis Higienópolis Florianópolis Humaitá Fátima Luís Luíza Protásio Mário Márcio Belém Hípica Botânico Chácara Chácaras Graças Estância Independência Aliança Esperança Bárbara Ângelo Ângela Missões Sepé União Rincão Praça Três Indígena Espírito Náutico América Américo Área Água Águas Olímpico Olímpica Inácio Sebastião Simão Cristóvão Estação Fundação Associação Operária Operário Agrícola República Pátria Pátio Colônia Açores Açude Avanço Alcebíades Cônego Dário Eugênio Fábio Flávio Getúlio Gonçalves Hortênsia Itália Itororó Ivaí Lídia Lúcia Lúcio Marçal Marcílio Maurício Mauá Mônica Nações Nazaré Otávio Paraíso Paraná Pôr Próspero Quarteirão Residência Sabará Sagrada Santíssimo Tamandaré Taquaruçu Timóteo Tupã Valéria Vergínia Virgínia Álvaro Érico Veríssimo Júlio Júlia Félix Cândido Cândida Aparício Hípico Itapoã Sítio Capitão Funcionários Industriários Bancários Ferroviários Comerciários Farroupilha Guaíba Ilhéus Maranhão Ceará Piauí Goiás Brasília Amapá Rondônia Roraima Avaí Bagé Gravataí Jacuí Ijuí Uruguaiana Imigração Coração Ascensão Ressurreição Consolação Purificação Anunciação Cafundó Morumbi Tatuapé Paranaguá Curuçá Iguaçu Jaraguá Mooca Vilão Básico Básica Acácia Acácias Orquídeas Hortênsias Magnólia Pérola Rubi Atlântico Atlântica Pacífico Horizonte Mirante Alto Médio Média Cônsul Barão Edifício Rodoviária Lajeado Arquipélago Camaquã Fumaça Chapéu Guarujá Carumbé Cecília Cecílio Lindóia Hércules Niterói Fé Família Sabiá Venâncio Ibirapuera Tarumã Jacarandá Ipê Ipês Guarani Paulínia Jundiaí Tatuí Itajaí Camboriú Criciúma Chapecó Joaçaba Maringá Cuiabá Macapá Maceió Divinéia Histórico Histórica Comércio Militar Universitário Universitária Ferroviário Ferroviária Portuária Rodoviário Hipódromo Autódromo Estádio Indústria Indústrias Palácio Trópico Trópicos`.split(' ').map((p) => [p.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase(), p]));
const bonitoNome = (t) => t.trim().split(/\s+/).map((p, i) => {
  if (i && /^(DE|DA|DO|DAS|DOS|E)$/.test(p)) return p.toLowerCase();
  if (/^[IVX]+$/.test(p) && p !== 'I' || /\d/.test(p)) return p; // "Dique II", "BR 116"
  return COM_ACENTO[p] || p[0] + p.slice(1).toLowerCase();
}).join(' ');
// Coisas que o cadastro guarda no lugar do bairro, mas não são bairro
const NAO_BAIRRO = /^(RUA|AVENIDA|TRAVESSA|BECO|ESTRADA|RODOVIA|CONDOMINIO|RESIDENCIAL|COMUNIDADE|ALDEIA|QUILOMBO|ASILO|SEM DENOMINACAO|URBANA|[A-Z]{2,3} ?\d)/;

// Quantas letras é preciso trocar para um nome virar o outro (para na hora se passar do máximo)
function diferenca(a, b, maximo) {
  if (Math.abs(a.length - b.length) > maximo) return maximo + 1;
  let antes = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const linha = [i]; let menor = i;
    for (let j = 1; j <= b.length; j++) { linha[j] = Math.min(antes[j] + 1, linha[j - 1] + 1, antes[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (linha[j] < menor) menor = linha[j]; }
    if (menor > maximo) return maximo + 1;
    antes = linha;
  }
  return antes[b.length];
}

// Distância em linha reta entre dois pontos, em km (fórmula de haversine)
function distancia(a, b) {
  const rad = (g) => g * Math.PI / 180, dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(x)));
}

// Rota: do restaurante vai ao endereço mais perto; dele, ao mais perto seguinte; e assim por diante.
// Quem não tem posição fica no fim, na ordem em que chegou.
function ordenarRota(inicio, paradas) {
  const semPosicao = paradas.filter((p) => !p.posicao), faltam = paradas.filter((p) => p.posicao), rota = [];
  let aqui = inicio;
  while (faltam.length) {
    let melhor = 0;
    if (aqui) for (let i = 1; i < faltam.length; i++) if (distancia(aqui, faltam[i].posicao) < distancia(aqui, faltam[melhor].posicao)) melhor = i;
    const [p] = faltam.splice(melhor, 1);
    rota.push(p); aqui = p.posicao;
  }
  return [...rota, ...semPosicao];
}

// ---------- Ler o arquivo .zip do IBGE, um pedaço por vez ----------
function abrirZip(arquivo) {
  const fd = fs.openSync(arquivo, 'r');
  try {
    const tamanho = fs.fstatSync(fd).size, fim = Buffer.alloc(Math.min(tamanho, 66_000));
    fs.readSync(fd, fim, 0, fim.length, tamanho - fim.length);
    const e = fim.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6])); // marca do índice do zip
    exigir(e >= 0, 'O arquivo do mapa veio com defeito. Baixe de novo.');
    const qtd = fim.readUInt16LE(e + 10), indice = Buffer.alloc(fim.readUInt32LE(e + 12));
    fs.readSync(fd, indice, 0, indice.length, fim.readUInt32LE(e + 16));
    for (let i = 0, p = 0; i < qtd; i++) {
      const nome = indice.toString('utf8', p + 46, p + 46 + indice.readUInt16LE(p + 28));
      if (/\.csv$/i.test(nome)) {
        const metodo = indice.readUInt16LE(p + 10), comprimido = indice.readUInt32LE(p + 20), lugar = indice.readUInt32LE(p + 42), cab = Buffer.alloc(30);
        fs.readSync(fd, cab, 0, 30, lugar);
        const inicio = lugar + 30 + cab.readUInt16LE(26) + cab.readUInt16LE(28);
        const cru = fs.createReadStream(arquivo, { start: inicio, end: inicio + comprimido - 1 });
        if (metodo === 0) return { cru, dados: cru, comprimido };
        const dados = zlib.createInflateRaw(); cru.on('error', (x) => dados.destroy(x)); cru.pipe(dados);
        return { cru, dados, comprimido };
      }
      p += 46 + indice.readUInt16LE(p + 28) + indice.readUInt16LE(p + 30) + indice.readUInt16LE(p + 32);
    }
    throw new Aviso('O arquivo do mapa não tem endereços. Tente outra cidade.');
  } finally { fs.closeSync(fd); }
}

function criarMapa(arquivo, { buscar = fetch, base = BASE } = {}) {
  const memoria = arquivo === ':memory:';
  let db = null, ruasCurtas = null, andamento = null, erro = '', parado = false;
  const abrir = () => { db = new DatabaseSync(arquivo); ruasCurtas = null; };
  try { if (!memoria && fs.existsSync(arquivo)) { abrir(); info(); } } catch (e) { console.error('Mapa:', e.message); try { db?.close(); } catch { /* já estava fechado */ } db = null; }
  function info() { return db ? Object.fromEntries(db.prepare('SELECT chave, valor FROM info').all().map((l) => [l.chave, l.valor])) : null; }

  const pasta = (uf) => { exigir(Object.hasOwn(ESTADOS, uf), 'Escolha o estado.'); return `${base}${ESTADOS[uf]}_${uf}/`; };
  const pedir = async (url, ms) => {
    let r; try { r = await buscar(url, { signal: AbortSignal.timeout(ms) }); } catch { throw new Aviso('Não consegui falar com o site do IBGE. Confira a internet e tente de novo.', 502); }
    exigir(r.ok, `O site do IBGE respondeu com erro ${r.status}. Tente mais tarde.`, 502); return r;
  };
  const bonito = (codigo) => codigo.slice(8).replace(/_/g, ' ').toLowerCase().replace(/(^|\s)(\S)/g, (m) => m.toUpperCase()).replace(/ (De|Da|Do|Das|Dos|E) /g, (m) => m.toLowerCase());

  // As cidades de um estado saem da própria lista de arquivos do IBGE
  async function cidades(uf) {
    const pagina = await (await pedir(pasta(uf), 30_000)).text();
    const codigos = [...pagina.matchAll(/href="([^"?]+)\.zip"/gi)].map((m) => decodeURIComponent(m[1].split('/').pop())).filter((c) => CODIGO.test(c));
    exigir(codigos.length, 'O site do IBGE mudou e não consegui ler a lista de cidades.', 502);
    return [...new Set(codigos)].map((codigo) => ({ codigo, nome: bonito(codigo) })).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  // Começa a baixar e volta na hora. A tela acompanha por situacao()
  function baixar(uf, codigo) {
    const url = pasta(uf);
    exigir(typeof codigo === 'string' && CODIGO.test(codigo) && codigo.startsWith(String(ESTADOS[uf])), 'Escolha a cidade.');
    exigir(!andamento, 'O mapa já está sendo baixado.', 409);
    andamento = { pct: 0 }; erro = '';
    const pronto = trazer(url + encodeURIComponent(codigo) + '.zip', uf, codigo)
      .catch((e) => { if (!parado) { erro = e instanceof Aviso ? e.message : 'Não consegui preparar o mapa. Tente de novo.'; if (!(e instanceof Aviso)) console.error('Mapa:', e); } })
      .finally(() => { andamento = null; });
    return { cidade: bonito(codigo), pronto };
  }

  async function trazer(url, uf, codigo) {
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'mapa-')), zip = path.join(temp, 'cidade.zip'), novo = memoria ? ':memory:' : arquivo + '.novo';
    let pronto = null;
    try {
      const r = await pedir(url, 30 * 60_000), total = Number(r.headers.get('content-length')) || 0, saida = fs.createWriteStream(zip);
      let veio = 0;
      try {
        for await (const parte of r.body) { exigir(!parado, 'Interrompido.'); veio += parte.length; if (total) andamento.pct = Math.round(veio / total * 50); if (!saida.write(parte)) await new Promise((ok) => saida.once('drain', ok)); }
      } catch (e) { throw e instanceof Aviso || e.code === 'ENOSPC' ? e : new Aviso('A internet caiu no meio do caminho. Tente de novo.', 502); } finally { await new Promise((ok) => saida.end(ok)); }
      if (!memoria) fs.rmSync(novo, { force: true });
      pronto = await montar(zip, novo, { uf, codigo, cidade: bonito(codigo) });
      db?.close(); db = null;
      if (memoria) { db = pronto; ruasCurtas = null; } else { pronto.close(); fs.renameSync(novo, arquivo); abrir(); }
      pronto = null;
    } finally {
      try { pronto?.close(); } catch { /* já fechado */ }
      if (!memoria) fs.rmSync(novo, { force: true });
      fs.rmSync(temp, { recursive: true, force: true });
    }
  }

  // Lê linha por linha e junta os apartamentos do mesmo número num ponto só.
  // Entre um pedaço e outro o servidor continua atendendo o restaurante.
  async function montar(zip, destino, dadosInfo) {
    const n = new DatabaseSync(destino);
    try {
      n.exec(`PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
        CREATE TABLE info (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
        CREATE TABLE ruas (id INTEGER PRIMARY KEY, completa TEXT NOT NULL, curta TEXT NOT NULL, bairro TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, n INTEGER NOT NULL, nome TEXT NOT NULL);
        CREATE TABLE bairros (chave TEXT PRIMARY KEY, nome TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, n INTEGER NOT NULL, ruas INTEGER NOT NULL);
        CREATE TABLE pontos (rua_id INTEGER NOT NULL, numero INTEGER NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (rua_id, numero)) WITHOUT ROWID;`);
      const gravar = n.prepare('INSERT INTO pontos VALUES (?,?,?,?,1) ON CONFLICT DO UPDATE SET lat = lat + excluded.lat, lng = lng + excluded.lng, n = n + 1');
      const ruas = new Map(), { cru, dados, comprimido } = abrirZip(zip);
      let resto = '', col = null, quantos = 0;
      const linha = (texto) => {
        const c = texto.split(';').map((x) => x.replace(/^\uFEFF?"?|"?\r?$/g, ''));
        if (!col) {
          col = Object.fromEntries(c.map((nome, i) => [nome.trim().toUpperCase(), i]));
          exigir(['NOM_SEGLOGR', 'NUM_ENDERECO', 'DSC_LOCALIDADE', 'LATITUDE', 'LONGITUDE'].every((k) => col[k] !== undefined), 'O arquivo do IBGE mudou de formato. Avise o suporte.');
          return;
        }
        if (Number(c[col.NV_GEO_COORD]) >= 5) return; // posição da região inteira, não do endereço
        const lat = parseFloat((c[col.LATITUDE] || '').replace(',', '.')), lng = parseFloat((c[col.LONGITUDE] || '').replace(',', '.'));
        if (!(lat > -35 && lat < 6 && lng > -75 && lng < -28)) return; // fora do Brasil: linha estragada
        const nome = [c[col.NOM_TIPO_SEGLOGR], c[col.NOM_TITULO_SEGLOGR], c[col.NOM_SEGLOGR]].filter(Boolean).join(' '), chave = nome + ';' + c[col.DSC_LOCALIDADE];
        let rua = ruas.get(chave);
        if (!rua) { rua = { id: ruas.size + 1, nome, escrito: (c[col.DSC_LOCALIDADE] || '').trim(), ...nomeDeRua(nome), bairro: nomeDeBairro(c[col.DSC_LOCALIDADE]), lat: 0, lng: 0, n: 0 }; ruas.set(chave, rua); }
        rua.lat += lat; rua.lng += lng; rua.n++; quantos++;
        const numero = parseInt(c[col.NUM_ENDERECO], 10);
        if (numero > 0) gravar.run(rua.id, numero, lat, lng);
      };
      const decodificar = new TextDecoder('utf-8');
      for await (const parte of dados) {
        exigir(!parado, 'Interrompido.');
        const linhas = (resto + decodificar.decode(parte, { stream: true })).split('\n'); resto = linhas.pop();
        n.exec('BEGIN'); for (const l of linhas) if (l) linha(l); n.exec('COMMIT');
        if (andamento) andamento.pct = 50 + Math.min(49, Math.round(cru.bytesRead / comprimido * 49));
        await new Promise((ok) => setImmediate(ok));
      }
      if (resto) linha(resto);
      exigir(quantos, 'O arquivo do mapa não tem endereços. Tente outra cidade.');
      n.exec('BEGIN');
      const porRua = n.prepare('INSERT INTO ruas VALUES (?,?,?,?,?,?,?,?)'), bairros = new Map();
      for (const r of ruas.values()) {
        porRua.run(r.id, r.completa, r.curta, r.bairro, r.lat / r.n, r.lng / r.n, r.n, bonitoNome(r.nome));
        if (!r.bairro) continue;
        const b = bairros.get(r.bairro) || { lat: 0, lng: 0, n: 0, ruas: new Set(), escritas: {} }; bairros.set(r.bairro, b);
        const escrito = r.escrito.replace(/^BAIRRO (?=\S)/, '');
        b.lat += r.lat; b.lng += r.lng; b.n += r.n; b.ruas.add(r.completa); b.escritas[escrito] = (b.escritas[escrito] || 0) + r.n;
      }
      const porBairro = n.prepare('INSERT INTO bairros VALUES (?,?,?,?,?,?)');
      for (const [chave, b] of bairros) porBairro.run(chave, bonitoNome(Object.entries(b.escritas).sort((x, y) => y[1] - x[1])[0][0]), b.lat / b.n, b.lng / b.n, b.n, b.ruas.size);
      const porInfo = n.prepare('INSERT INTO info VALUES (?,?)');
      for (const [k, v] of Object.entries({ ...dadosInfo, enderecos: quantos, formato: 2 })) porInfo.run(k, String(v));
      n.exec('UPDATE pontos SET lat = lat / n, lng = lng / n; CREATE INDEX rua_completa ON ruas (completa); CREATE INDEX rua_curta ON ruas (curta); COMMIT');
      return n;
    } catch (e) { n.close(); throw e; }
  }

  // ---------- Achar um endereço ----------
  // Devolve { lat, lng, precisao }: 'numero' (certeiro), 'rua' (perto) ou 'bairro' (só a região). null = não achou.
  function localizar({ rua, numero, bairro }) {
    if (!db) return null;
    const { completa, curta } = nomeDeRua(rua), nBairro = nomeDeBairro(bairro), num = parseInt(numero, 10) || 0;
    const media = (sql, ...p) => { const m = db.prepare(`SELECT SUM(lat * n) / SUM(n) AS lat, SUM(lng * n) / SUM(n) AS lng, SUM(n) AS n FROM ruas WHERE ${sql}`).get(...p); return m?.n ? { lat: m.lat, lng: m.lng } : null; };
    // "CENTRO" também serve para "CENTRO HISTORICO"
    const centro = nBairro ? media('bairro = ?', nBairro) || media("bairro LIKE ? || ' %'", nBairro) : null;
    let candidatas = [];
    if (completa) {
      candidatas = db.prepare('SELECT * FROM ruas WHERE completa = ?').all(completa);
      if (!candidatas.length) candidatas = db.prepare('SELECT * FROM ruas WHERE curta = ?').all(curta);
      if (!candidatas.length && curta.length >= 6) { // erro de digitação: aceita 1 letra trocada, ou 2 em nome comprido
        ruasCurtas ||= db.prepare('SELECT DISTINCT curta FROM ruas').all().map((l) => l.curta);
        const maximo = curta.length >= 12 ? 2 : 1; let melhor = null, menor = maximo + 1;
        for (const x of ruasCurtas) { const d = diferenca(curta, x, maximo); if (d < menor) { menor = d; melhor = x; } }
        if (melhor) candidatas = db.prepare('SELECT * FROM ruas WHERE curta = ?').all(melhor);
      }
    }
    // A mesma rua aparece uma vez por bairro que ela atravessa. Ganha a que está perto do bairro e tem o número.
    const perto = db.prepare('SELECT lat, lng, numero FROM pontos WHERE rua_id = ? ORDER BY ABS(numero - ?) LIMIT 1');
    const opcoes = candidatas.map((r) => {
      const p = num ? perto.get(r.id, num) : null, longe = p ? Math.abs(p.numero - num) : 1000;
      const lugar = p && longe <= 200 ? p : r;
      return { lat: lugar.lat, lng: lugar.lng, precisao: longe === 0 ? 'numero' : 'rua', nota: (centro ? distancia(centro, lugar) : 0) + Math.min(longe, 1000) / 200 };
    }).sort((a, b) => a.nota - b.nota);
    const [a] = opcoes;
    // Sem o bairro, duas ruas iguais em lugares diferentes: melhor não chutar
    const duvida = a && !centro && opcoes.some((o) => o.nota - a.nota < 0.2 && distancia(a, o) > 2);
    if (a && !duvida && !(centro && distancia(centro, a) > 8)) return { lat: a.lat, lng: a.lng, precisao: a.precisao };
    return centro ? { ...centro, precisao: 'bairro' } : null;
  }

  // ---------- Bairros e ruas da cidade ----------
  // Mapa baixado antes da versão 0.6 não tem os nomes: precisa baixar de novo
  const temNomes = () => info()?.formato === '2';
  // comum = false: nome com poucos endereços, ou que não parece um bairro
  function bairros() {
    if (!temNomes()) return null;
    const { cidade, enderecos } = info(), minimo = Math.max(1, Math.min(30, Number(enderecos) / 1000));
    return db.prepare('SELECT chave, nome, lat, lng, n, ruas FROM bairros').all().map(({ n, ...b }) => ({ ...b, enderecos: n, comum: n >= minimo && b.chave !== nomeDeBairro(cidade) && (!NAO_BAIRRO.test(b.chave) || n > 500) }))
      .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
  }
  // Ruas de um bairro, ou as ruas de qualquer bairro que têm aquele texto no nome
  function ruas({ bairro = '', texto = '' }) {
    if (!temNomes()) return [];
    const sql = 'SELECT DISTINCT r.nome, b.nome AS bairro, b.chave FROM ruas r JOIN bairros b ON b.chave = r.bairro WHERE';
    if (bairro) return db.prepare(`${sql} b.chave = ? ORDER BY r.nome`).all(nomeDeBairro(bairro));
    const procura = nomeDeRua(texto), t = procura.curta || procura.completa;
    return t.length < 2 ? [] : db.prepare(`${sql} instr(r.completa, ?) > 0 ORDER BY instr(r.curta, ?) <> 1, r.nome LIMIT 60`).all(t, t);
  }

  return { cidades, baixar, localizar, bairros, ruas, temNomes, estados: Object.keys(ESTADOS).sort(),
    situacao: () => ({ mapa: info(), baixando: andamento ? andamento.pct : null, erro }),
    fechar: () => { parado = true; try { db?.close(); } catch { /* já fechado */ } db = null; } };
}

module.exports = { criarMapa, ordenarRota, distancia, nomeDeRua, nomeDeBairro, bonitoNome };
