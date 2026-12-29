// Testa o papel: as regras de telas/papel.js e o que chega em cada tipo de impressora
const test = require('node:test');
const assert = require('node:assert/strict');
const Papel = require('../telas/papel.js');
const QRCode = require('qrcode');
const { criarServidor } = require('../servidor/servidor');
const { paraEscPos, paraHtml } = require('../servidor/impressao');

const CFG = { nome_restaurante: 'Lancheria Exemplo da Praça', rodape_cupom: 'Obrigado!', logo_papel: '' };
const TIPOS = ['balcao', 'cozinha', 'motoboy'];
const textos = (linhas, largura = 80) => Papel.diagramar(linhas, largura).map((l) => l.x?.trim());
const mudar = (tipo, id, m) => Papel.padrao(tipo).map((x) => (x.id === id ? { ...x, ...m } : x));
// Um logo inventado de cada tamanho: um quadro todo preto
const LOGO = JSON.stringify(Object.fromEntries([['n', 176], ['g', 240], ['e', 304]].map(([k, l]) => [k, { l, a: 16, bits: Buffer.alloc((l / 8) * 16, 255).toString('base64') }])));

test('nenhuma linha passa da largura, em nenhum modelo, papel ou tamanho', () => {
  for (const tipo of TIPOS) for (const qual of ['padrao', 'grande', 'economico']) for (const largura of [80, 58]) {
    const modelo = Papel.pronto(tipo, qual);
    assert.deepEqual(Papel.arrumar(tipo, Papel.guardar(tipo, modelo)), modelo, 'guardar e ler devolve o mesmo modelo');
    for (const t of ['', ...Object.keys(Papel.TAMANHOS)]) for (const l of Papel.diagramar(Papel.montar(modelo.map((x) => (t && x.tipo !== 'linha' && !Papel.ehDesenho(x) ? { ...x, t } : x)), Papel.exemplo(tipo, CFG)), largura)) {
      if (!l.desenho) assert.ok(l.x.length * l.l <= Papel.colunas(largura), `${tipo} ${largura}: ${l.x}`);
    }
  }
  assert.equal(Papel.guardar('balcao', Papel.padrao('balcao')), ''); // igual ao padrão não ocupa lugar
});

test('modelo estragado volta ao padrão, e parte obrigatória não some', () => {
  for (const ruim of ['', '{', 'null', '5', '[1,null,{"id":"__proto__"},{"id":"x"}]']) assert.deepEqual(Papel.arrumar('cozinha', ruim), Papel.padrao('cozinha'));
  const m = Papel.arrumar('cozinha', [{ id: 'itens', on: 0, t: 'constructor', p: 'z', d: 'n' }, { id: 'itens', on: 1 }, { id: 'minhafrase1', on: 1, t: 'g', p: 'c', d: 'n', v: 'Oi' }]);
  const itens = m.find((x) => x.id === 'itens'); assert.equal(itens.on, true); assert.equal(itens.t, 'g'); assert.equal(itens.d, 'n');
  assert.equal(m.filter((x) => x.id === 'itens').length, 1); assert.ok(m.some((x) => x.id === 'recado')); // a parte que faltava voltou
  assert.ok(textos(Papel.montar(m, Papel.exemplo('cozinha', CFG))).includes('Oi'));
});

test('linha tracejada some quando não há nada depois dela', () => {
  const dados = { ...Papel.exemplo('cozinha', CFG), recado: '' }, tracos = (d) => Papel.montar(Papel.padrao('cozinha'), d).filter((l) => l.traco).length;
  assert.equal(tracos(Papel.exemplo('cozinha', CFG)), 2); assert.equal(tracos(dados), 1);
});

test('impressora de rede: tamanho, lugar, fundo preto e desenho dentro do papel', () => {
  const tem = (b, ...bytes) => b.includes(Buffer.from(bytes));
  const cozinha = paraEscPos(Papel.montar(Papel.padrao('cozinha'), Papel.exemplo('cozinha', CFG)), { largura: 80 });
  assert.ok(tem(cozinha, 0x1b, 0x61, 1, 0x1b, 0x45, 1, 0x1d, 0x21, 0x22, 0x1d, 0x42, 0), 'mesa enorme, no centro'); assert.ok(tem(cozinha, 0x1d, 0x21, 0x01, 0x1d, 0x42, 1), 'observação com fundo preto');
  const logo = { ...Papel.exemplo('balcao', { ...CFG, logo_papel: LOGO }) };
  for (const [largura, total] of [[80, 576], [58, 384]]) for (const p of ['e', 'c', 'd']) {
    const b = paraEscPos(Papel.montar(mudar('balcao', 'logo', { on: true, t: 'e', p }), logo), { largura }), i = b.indexOf(Buffer.from([0x1d, 0x76, 0x30, 0]));
    const bytes = b.readUInt16LE(i + 4), alto = b.readUInt16LE(i + 6), linha = b.subarray(i + 8, i + 8 + bytes); assert.equal(alto, 16); assert.ok(bytes * 8 <= total);
    const pretos = [...linha].flatMap((x, k) => [...Array(8).keys()].filter((j) => x & (128 >> j)).map((j) => k * 8 + j));
    assert.equal(pretos.length, 304); assert.equal(pretos[0], { e: 0, c: (total - 304) / 2, d: total - 304 }[p]);
  }
  // Papel guardado na fila por uma versão antiga continua saindo
  assert.ok(paraEscPos([{ t: 'MESA 4', centro: true, negrito: true, grande: true }, { t: 'Total', direita: 'R$ 5,00' }]).includes('MESA 4'));
  assert.ok(!paraHtml([{ t: '<img src=x onerror=alert(1)>' }]).includes('<img'));
});

// Um servidor de teste, com a impressora de mentira que guarda as linhas
async function montar() {
  const s = criarServidor({ arquivoBanco: ':memory:', porta: 0 }); s.impressao.definirImpressora(async () => {});
  const porta = await s.ouvir(); let cookie = '', n = 0;
  const pedir = async (metodo, rota, corpo, esperado = 200) => {
    const r = await fetch(`http://localhost:${porta}/api${rota}`, { method: metodo, headers: { 'Content-Type': 'application/json', cookie }, body: metodo === 'POST' ? JSON.stringify(corpo || {}) : undefined });
    const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; const j = await r.json(); assert.equal(r.status, esperado, `${rota}: ${JSON.stringify(j)}`); return j;
  };
  await pedir('POST', '/instalar', { nome_restaurante: 'Lancheria Exemplo', qtd_mesas: 5, origem_rua: 'Rua do Centro', origem_numero: '10', senha: 'panela azul 11', impressora_caixa: 'Caixa', impressora_cozinha: 'Cozinha', exemplo: true });
  const card = await pedir('GET', '/cardapio');
  return { s, pedir, chave: () => `papel-${String(++n).padStart(6, '0')}`, prod: (x) => card.produtos.find((p) => p.nome === x).id, forma: (x) => card.formas.find((f) => f.nome === x).id,
    papel: (titulo) => { const p = s.banco.um('SELECT * FROM impressoes WHERE titulo LIKE ? ORDER BY id DESC LIMIT 1', titulo); return { ...p, linhas: JSON.parse(p.conteudo) }; } };
}

test('o modelo salvo vale para os três papéis', async () => {
  const m = await montar();
  try {
    await m.pedir('POST', '/caixa/abrir', { valor: 0 });
    const bairro = (await m.pedir('GET', '/bairros')).find((b) => b.nome === 'Bairro Modelo');
    const cli = await m.pedir('POST', '/clientes', { nome: 'Cliente Exemplo', telefone: '51900000000', endereco: { rua: 'Rua de Exemplo', numero: '100', complemento: 'Ap 302', bairro_id: bairro.id, referencia: 'Casa azul' } });
    const entrega = () => m.pedir('POST', '/vendas', { chave: m.chave(), tipo: 'entrega', cliente_id: cli.id, endereco_id: cli.enderecos[0].id, forma_id: m.forma('Dinheiro'), troco_para: 10000, itens: [{ produto_id: m.prod('X-Burger'), qtd: 1 }] });
    m.s.banco.salvarConfig({ endereco_online: 'https://pedidos.exemplo.com.br' });
    let v = await entrega(), p = m.papel('Conta: Entrega%'), t = textos(p.linhas); assert.equal(p.impressora, 'Caixa');
    for (const x of ['Cliente Exemplo', '(51) 90000-0000', 'Rua de Exemplo, 100, Ap', '302', 'Bairro Modelo', 'Ref.: Casa azul', 'COBRAR R$ 36,00 EM DINHEIRO', 'LEVAR TROCO DE R$ 64,00', 'Sem valor fiscal']) assert.ok(t.includes(x), `${x} em ${t.join(' | ')}`);
    assert.ok(t.some((x) => x?.startsWith('ENTREGA'))); const desenhos = p.linhas.filter((l) => l.desenho), [codigo] = desenhos; assert.equal(desenhos.length, 1, 'um código só'); assert.ok(!t.includes('ABRIR O MAPA') && t.includes(`MOTOBOY: LEVAR ENTREGA ${v.id}`)); assert.ok(Papel.larguraMm(codigo) >= 25);
    const lido = QRCode.create(`https://pedidos.exemplo.com.br/#levar-${v.id}`, { errorCorrectionLevel: 'M' }).modules, ponto = Papel.lerBits(codigo.desenho); assert.equal(lido.size, codigo.desenho.l); assert.ok(lido.data.every((x, i) => !!x === !!ponto(i % lido.size, Math.floor(i / lido.size))));
    assert.ok(Papel.desenhoValido(codigo.desenho)); assert.ok(Papel.vezes(codigo) >= 6, 'cada quadradinho com 0,75 mm ou mais');
    // Sem internet, vai o endereço da rede. E o código do mapa some também de um modelo salvo na versão 0.6.0
    m.s.banco.salvarConfig({ endereco_online: '', modelo_motoboy: JSON.stringify([{ id: 'titulo', on: 1, t: 'e', p: 'c', d: 'b' }, { id: 'mapa', on: 1, t: 'e', p: 'c', d: 'n' }, { id: 'codigo', on: 1, t: 'g', p: 'c', d: 'n' }]) });
    const rede = (await m.pedir('GET', '/celulares')).enderecos[0], esperado = QRCode.create(rede ? `${rede}/#levar-${v.id}` : `MC-PEDIDO:${v.id}`, { errorCorrectionLevel: 'M' }).modules, novos = (await m.pedir('GET', `/vendas/${v.id}/nota`)).linhas.filter((l) => l.desenho);
    assert.equal(novos.length, 1); const pt = Papel.lerBits(novos[0].desenho); assert.ok(esperado.data.every((x, i) => !!x === !!pt(i % esperado.size, Math.floor(i / esperado.size)))); m.s.banco.salvarConfig({ modelo_motoboy: '' });
    await m.pedir('POST', `/vendas/${v.id}/pagar`, { chave: m.chave(), forma_id: m.forma('Pix'), recebido: 3600 }); m.s.impressao.conta(m.s.vendas.ler(v.id));
    t = textos(m.papel('Conta: Entrega%').linhas); assert.ok(t.includes('JÁ ESTÁ PAGO')); assert.ok(!t.some((x) => x?.includes('COBRAR')));

    // Muda os três e confere cada um
    const bal = [...Papel.padrao('balcao').reverse(), Papel.minha('minhafrase1', 'Peça pelo telefone')].map((x) => (x.id === 'nome' ? { ...x, on: false } : x));
    await m.pedir('POST', '/ajustes', { modelo_balcao: JSON.stringify(bal), modelo_cozinha: Papel.guardar('cozinha', mudar('cozinha', 'itens', { t: 'n', obsD: 'n' })), modelo_motoboy: Papel.guardar('motoboy', mudar('motoboy', 'codigo', { on: false })) });
    v = await m.pedir('POST', '/vendas', { chave: m.chave(), tipo: 'balcao', itens: [{ produto_id: m.prod('Pudim'), qtd: 2 }] });
    await m.pedir('POST', `/vendas/${v.id}/pagar`, { chave: m.chave(), forma_id: m.forma('Dinheiro'), recebido: 5000 }); m.s.impressao.conta(m.s.vendas.ler(v.id));
    t = textos(m.papel('Conta: Balcão%').linhas); assert.equal(t[0], 'Sem valor fiscal'); assert.equal(t.at(-1), 'Peça pelo telefone'); assert.ok(!t.includes('Lancheria Exemplo')); assert.ok(t.some((x) => /^Troco +R\$ 22,00$/.test(x)));
    assert.equal(m.papel('Cozinha: Balcão%').linhas.find((l) => l.t === '2x Pudim').tam, 'n');
    await entrega(); assert.ok(!m.papel('Conta: Entrega%').linhas.some((l) => l.desenho));

    // Lixo é recusado ou arrumado, e voltar ao padrão deixa vazio
    await m.pedir('POST', '/ajustes', { modelo_balcao: 'lixo' }, 400); await m.pedir('POST', '/ajustes', { logo_papel: '{"n":1}' }, 400); await m.pedir('POST', '/ajustes', { logo_papel: LOGO });
    await m.pedir('POST', '/ajustes', { modelo_balcao: JSON.stringify(Papel.padrao('balcao')) }); assert.equal((await m.pedir('GET', '/ajustes')).config.modelo_balcao, '');
    // Teste impresso com o que está na tela, sem salvar
    assert.equal((await m.pedir('POST', '/modelos/cozinha/teste', { partes: mudar('cozinha', 'setor', { on: false }) })).impressora, 'Cozinha');
    t = textos(m.papel('Teste de impressão').linhas); assert.ok(!t.includes('COZINHA') && t.includes('BALCÃO 12')); assert.equal((await m.pedir('GET', '/ajustes')).config.modelo_cozinha.includes('"id":"setor","on":0'), false);
    await m.pedir('POST', '/modelos/outro/teste', { partes: [] }, 400);
    await m.pedir('POST', '/ajustes', { impressora_caixa: '' }); await m.pedir('POST', '/modelos/balcao/teste', { partes: [] }, 400);
  } finally { await m.s.fechar(); }
});

test('nota na tela: não imprime sozinha, abre a gaveta na hora e imprime quando a pessoa manda', async () => {
  const m = await montar(), titulos = () => m.s.banco.todos('SELECT titulo, conteudo, abrir_gaveta FROM impressoes ORDER BY id');
  try {
    await m.pedir('POST', '/caixa/abrir', { valor: 0 }); await m.pedir('POST', '/ajustes', { abrir_gaveta: '1' });
    const vender = async (extra) => { const v = await m.pedir('POST', '/vendas', { chave: m.chave(), tipo: 'balcao', itens: [{ produto_id: m.prod('Pudim'), qtd: 1 }] }); return m.pedir('POST', `/vendas/${v.id}/pagar`, { chave: m.chave(), forma_id: m.forma('Dinheiro'), recebido: 5000, ...extra }); };
    const v = await vender({ ver_nota: true }); assert.deepEqual(titulos().map((i) => [i.titulo.split(':')[0], i.abrir_gaveta]), [['Cozinha', 0], ['Gaveta de dinheiro', 1]]); assert.equal(titulos()[1].conteudo, '[]');
    const nota = await m.pedir('GET', `/vendas/${v.id}/nota`); assert.equal(nota.largura, 80); assert.ok(textos(nota.linhas).some((x) => /^Troco/.test(x)));
    await m.pedir('POST', `/vendas/${v.id}/imprimir`); const papel = m.papel('Conta:%'); assert.equal(papel.abrir_gaveta, 0); assert.deepEqual(papel.linhas.filter((l) => l.t !== undefined && !/\d\d:\d\d/.test(l.t)), nota.linhas.filter((l) => l.t !== undefined && !/\d\d:\d\d/.test(l.t)));
    await vender({}); assert.equal(m.papel('Conta:%').abrir_gaveta, 1); // sem pedir para ver, imprime direto como antes
  } finally { await m.s.fechar(); }
});
