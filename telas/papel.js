// =====================================================================
// O PAPEL DA IMPRESSORA
// Este arquivo é usado pelos DOIS lados: o servidor imprime com ele e a tela
// de Ajustes mostra a prévia com ele. Assim a prévia é igual ao papel.
//
//   MODELO  = a lista de partes de um papel, na ordem em que saem.
//   PARTE   = { id, on, t, p, d }   on = aparece ou não
//             t = tamanho (n normal, a alta, g grande, e enorme)
//             p = lugar na linha (e esquerda, c centro, d direita)
//             d = destaque (n nenhum, b negrito, p fundo preto)
//   DADOS   = os textos já prontos de um pedido (veja EXEMPLOS no fim).
//
//   montar(modelo, dados)      -> linhas (o que vai para a fila de impressão)
//   diagramar(linhas, largura) -> linhas já quebradas no tamanho do papel
// =====================================================================
(function () {
  // Largura e altura da letra, em vezes a letra normal
  const TAMANHOS = { n: [1, 1], a: [1, 2], g: [2, 2], e: [3, 3] };
  const NOMES = {
    t: { n: 'Normal', a: 'Alta', g: 'Grande', e: 'Enorme' },
    p: { e: 'Esquerda', c: 'Centro', d: 'Direita' },
    d: { n: 'Sem destaque', b: 'Negrito', p: 'Fundo preto' },
    desenho: { n: 'Pequeno', g: 'Médio', e: 'Grande' },
  };
  const MM = { logo: { n: 22, g: 30, e: 38 }, mapa: { n: 26, g: 32, e: 40 }, codigo: { n: 27, g: 32, e: 40 } }; // largura dos desenhos no papel
  const colunas = (largura) => (Number(largura) === 58 ? 32 : 48); // letras normais que cabem numa linha

  // ---------- As partes de cada papel, na ordem do modelo padrão ----------
  // tipo: texto (padrão), par (nome de um lado e valor do outro), itens, linha, logo, mapa ou codigo
  // fixo = não dá para esconder      quando = explica quando a parte sai
  const parte = (id, nome, t, p, d, mais) => ({ id, nome, tipo: 'texto', on: true, t, p, d, ...mais });
  const linha = (n) => parte('linha' + n, 'Linha tracejada', 'n', 'e', 'n', { tipo: 'linha' });
  const LOGO = parte('logo', 'Logo do restaurante', 'g', 'c', 'n', { tipo: 'logo', on: false });
  const MODELOS = {
    balcao: [
      LOGO,
      parte('nome', 'Nome do restaurante', 'g', 'c', 'b'),
      parte('titulo', 'Mesa, balcão ou retirada', 'a', 'c', 'b', { fixo: true }),
      parte('hora', 'Data e hora', 'n', 'c', 'n'),
      parte('quem', 'Quem atendeu', 'n', 'c', 'n', { on: false }),
      parte('cliente', 'Nome e telefone do cliente', 'a', 'c', 'b', { quando: 'Só sai quando a venda tem cliente' }),
      linha(1),
      parte('itens', 'Itens da venda', 'n', 'e', 'n', { tipo: 'itens', fixo: true, obsT: 'n', obsD: 'n' }),
      linha(2),
      parte('taxas', 'Taxas e descontos', 'n', 'e', 'n', { tipo: 'par', quando: 'Só sai quando houver' }),
      parte('total', 'Total', 'g', 'e', 'b', { tipo: 'par', fixo: true }),
      parte('pago', 'Forma de pagamento', 'n', 'e', 'n', { tipo: 'par', quando: 'Sai depois do pagamento' }),
      parte('troco', 'Troco', 'n', 'e', 'n', { tipo: 'par', quando: 'Só sai quando houver' }),
      parte('falta', 'Quanto falta pagar', 'n', 'e', 'b', { tipo: 'par', fixo: true, quando: 'Só sai quando falta pagar' }),
      linha(3),
      parte('fidelidade', 'Fidelidade: quantos pedidos faltam', 'n', 'c', 'b', { quando: 'Só sai quando a venda tem cliente e há uma campanha ligada' }),
      parte('rodape', 'Frase do fim', 'n', 'c', 'b'),
      parte('fiscal', 'Aviso "Sem valor fiscal"', 'n', 'c', 'n', { fixo: true }),
    ],
    cozinha: [
      parte('setor', 'Nome do setor', 'n', 'c', 'b'),
      parte('titulo', 'Mesa, balcão ou entrega', 'e', 'c', 'b', { fixo: true }),
      parte('hora', 'Hora e quem lançou', 'a', 'c', 'n'),
      parte('cliente', 'Nome do cliente', 'n', 'c', 'n', { on: false, quando: 'Só sai quando a venda tem cliente' }),
      linha(1),
      parte('itens', 'Itens do pedido', 'g', 'e', 'b', { tipo: 'itens', fixo: true, obsT: 'a', obsD: 'p' }),
      linha(2),
      parte('recado', 'Recado para a cozinha', 'a', 'e', 'b', { fixo: true, quando: 'Só sai quando houver' }),
    ],
    motoboy: [
      LOGO,
      parte('nome', 'Nome do restaurante', 'n', 'c', 'b', { on: false }),
      parte('titulo', 'Número da entrega', 'e', 'c', 'b', { fixo: true }),
      parte('hora', 'Data e hora', 'n', 'c', 'n'),
      linha(1),
      parte('cliente', 'Nome do cliente', 'g', 'e', 'b'),
      parte('fone', 'Telefone', 'a', 'e', 'n'),
      parte('endereco', 'Endereço', 'g', 'e', 'b', { fixo: true }),
      parte('bairro', 'Bairro', 'a', 'e', 'b'),
      parte('ref', 'Ponto de referência', 'n', 'e', 'n', { quando: 'Só sai quando houver' }),
      parte('mapa', 'Código que abre o mapa', 'n', 'c', 'n', { tipo: 'mapa', quando: 'O motoboy aponta a câmera do celular' }),
      linha(2),
      parte('itens', 'Itens do pedido', 'n', 'e', 'n', { tipo: 'itens', obsT: 'n', obsD: 'n' }),
      linha(3),
      parte('taxas', 'Taxa de entrega e descontos', 'n', 'e', 'n', { tipo: 'par' }),
      parte('total', 'Total', 'g', 'e', 'b', { tipo: 'par' }),
      parte('pago', 'O que já foi pago', 'n', 'e', 'n', { tipo: 'par', quando: 'Só sai quando já pagou algo' }),
      parte('cobrar', 'Quanto cobrar e como', 'a', 'c', 'p', { fixo: true }),
      parte('troco', 'Troco para levar', 'a', 'c', 'b', { quando: 'Só sai quando precisa de troco' }),
      parte('fidelidade', 'Fidelidade: quantos pedidos faltam', 'n', 'c', 'b', { quando: 'Só sai quando a venda tem cliente e há uma campanha ligada' }),
      parte('rodape', 'Frase do fim', 'n', 'c', 'n', { on: false }),
      parte('codigo', 'Código para o motoboy levar o pedido', 'n', 'c', 'n', { tipo: 'codigo', quando: 'O motoboy lê com o aplicativo dele, em vez de procurar o pedido na lista' }),
      parte('fiscal', 'Aviso "Sem valor fiscal"', 'n', 'c', 'n'),
    ],
  };
  const padrao = (tipo) => MODELOS[tipo].map((x) => ({ ...x }));
  const ehDesenho = (x) => ['logo', 'mapa', 'codigo'].includes(x.tipo);

  // Modelos prontos: partem do padrão e só trocam tamanhos e o que aparece
  function pronto(tipo, qual) {
    const lista = padrao(tipo), comTexto = (x) => !ehDesenho(x) && x.tipo !== 'linha';
    if (qual === 'grande') return lista.map((x) => (comTexto(x) ? { ...x, t: (x.tipo === 'itens' ? { n: 'a', g: 'e' } : { n: 'a', a: 'g', g: 'g', e: 'e' })[x.t], ...(x.obsT && { obsT: { n: 'a', a: 'g' }[x.obsT] }) } : x));
    if (qual === 'economico') return lista.map((x) => ({ ...x, on: x.on && !['setor', 'mapa', 'linha2'].includes(x.id), ...(comTexto(x) && { t: { n: 'n', a: 'n', g: 'a', e: 'g' }[x.t] }), ...(x.obsT && { obsT: 'n' }) }));
    return lista;
  }

  // ---------- Guardar e ler um modelo ----------
  // No banco fica só o que a pessoa pode mudar. Modelo igual ao padrão fica vazio.
  const enxugar = (lista) => JSON.stringify(lista.map((x) => ({ id: x.id, on: x.on ? 1 : 0, t: x.t, p: x.p, d: x.d, ...(x.obsT && { obsT: x.obsT, obsD: x.obsD }), ...(x.meu && x.tipo === 'texto' && { v: x.v }) })));
  const guardar = (tipo, lista) => { const j = enxugar(lista); return j === enxugar(padrao(tipo)) ? '' : j; };
  // Confere tudo: o que vier errado ou faltando volta ao padrão. Uma parte nova, de uma versão futura, entra no lugar dela.
  function arrumar(tipo, salvo) {
    let lista = salvo;
    if (typeof salvo === 'string') { try { lista = JSON.parse(salvo || 'null'); } catch { lista = null; } }
    const base = padrao(tipo);
    if (!Array.isArray(lista)) return base;
    const um = (v, opcoes, senao) => (typeof v === 'string' && Object.hasOwn(opcoes, v) ? v : senao);
    const usados = new Set(), saida = [];
    for (const s of lista.slice(0, 60)) {
      if (!s || typeof s !== 'object' || typeof s.id !== 'string' || usados.has(s.id)) continue;
      let x = base.find((b) => b.id === s.id);
      if (!x && /^minha(frase|linha)\d{1,4}$/.test(s.id)) x = minha(s.id, typeof s.v === 'string' ? s.v.slice(0, 120) : '');
      if (!x) continue;
      usados.add(s.id);
      saida.push({ ...x, on: x.fixo ? true : !!s.on, t: um(s.t, ehDesenho(x) ? NOMES.desenho : TAMANHOS, x.t), p: um(s.p, NOMES.p, x.p), d: um(s.d, NOMES.d, x.d),
        ...(x.obsT && { obsT: um(s.obsT, TAMANHOS, x.obsT), obsD: um(s.obsD, NOMES.d, x.obsD) }) });
    }
    base.forEach((x, i) => {
      if (usados.has(x.id)) return;
      const antes = base.slice(0, i).reverse().find((b) => usados.has(b.id));
      saida.splice(antes ? saida.findIndex((y) => y.id === antes.id) + 1 : 0, 0, x); usados.add(x.id);
    });
    return saida;
  }
  // Frase ou linha acrescentada pela pessoa
  const minha = (id, v = '') => (id.startsWith('minhalinha') ? { ...linha(''), id, meu: true } : parte(id, 'Minha frase', 'n', 'c', 'n', { meu: true, v }));

  // ---------- Do modelo para as linhas ----------
  const estilo = (t, d) => ({ tam: t, ...(d !== 'n' && { negrito: true }), ...(d === 'p' && { fundo: true }) });
  function linhasDaParte(x, dados) {
    if (x.tipo === 'linha') return [{ traco: true }];
    if (ehDesenho(x)) { 
      const desenho = x.tipo === 'logo' ? dados.logo?.[x.t] : dados[x.tipo]; if (!desenho) return [];
      // São dois códigos parecidos no mesmo papel: o título em cima diz para que serve cada um
      const titulo = { mapa: 'ABRIR O MAPA', codigo: `MOTOBOY: LEVAR ${dados.titulo}` }[x.tipo];
      return [...(titulo ? [{ t: titulo, pos: x.p, tam: 'n', negrito: true }] : []), { desenho, mm: MM[x.tipo][x.t], pos: x.p }];
    }
    if (x.tipo === 'itens') {
      return dados.itens.flatMap((i) => [{ t: `${i.qtd}x ${i.nome}`, ...(i.valor && { direita: i.valor }), ...estilo(x.t, x.d) },
        ...(i.detalhes ? [{ t: `${i.valor ? '-' : '>>'} ${i.detalhes}`, ...estilo(x.obsT, x.obsD) }] : [])]);
    }
    const valor = x.meu ? x.v : dados[x.id];
    // Pedido do iFood ou da 99: o número de lá sai logo abaixo do número da loja
    if (x.id === 'titulo' && dados.canal) return [{ t: valor, pos: x.p, ...estilo(x.t, x.d) }, { t: dados.canal, pos: x.p, tam: 'a', negrito: true }];
    return (Array.isArray(valor) ? valor : [valor]).filter((v) => v && v.length !== 0).map((v) => (Array.isArray(v)
      ? { t: v[0], direita: v[1], ...estilo(x.t, x.d) } : { t: v, pos: x.p, ...estilo(x.t, x.d) }));
  }
  // As linhas separadas por parte: a tela usa assim, para saber em que parte a pessoa tocou
  function porParte(modelo, dados) {
    const partes = modelo.filter((x) => x.on).map((x) => ({ x, linhas: linhasDaParte(x, dados) }));
    return partes.filter(({ x }, i) => {
      if (x.tipo !== 'linha' || x.meu) return true;
      // A linha tracejada some quando tudo o que viria depois dela ficou vazio (pedido sem recado, por exemplo)
      const resto = partes.slice(i + 1), fim = resto.findIndex((y) => y.x.tipo === 'linha'), grupo = fim < 0 ? resto : resto.slice(0, fim);
      return !grupo.length || grupo.some((y) => y.linhas.length);
    });
  }
  const montar = (modelo, dados) => porParte(modelo, dados).flatMap((y) => y.linhas);

  // ---------- Das linhas para o papel ----------
  // Quebra o texto em linhas que cabem no papel, sem cortar palavras
  function quebrar(t, n) {
    const saida = []; let atual = '';
    for (let p of String(t).split(/\s+/)) {
      while (p.length > n) { if (atual) { saida.push(atual); atual = ''; } saida.push(p.slice(0, n)); p = p.slice(n); }
      if (atual && (atual + ' ' + p).length > n) { saida.push(atual); atual = p; } else atual = atual ? atual + ' ' + p : p;
    }
    return [...saida, atual];
  }
  // Devolve { x: texto, l, a: largura e altura da letra, pos, negrito, fundo } ou { desenho, mm, pos }
  function diagramar(linhas, largura) {
    const total = colunas(largura);
    return linhas.flatMap((l) => {
      if (l.desenho) return [l];
      if (l.traco) return [{ x: '-'.repeat(total), l: 1, a: 1, pos: 'e' }];
      // "grande" e "centro" são do jeito antigo de escrever as linhas; ainda usados no teste e no cancelamento
      const [larg, alt] = TAMANHOS[l.tam || (l.grande ? 'g' : 'n')], n = Math.floor(total / larg), pos = l.pos || (l.centro ? 'c' : 'e');
      let textos;
      if (l.direita !== undefined) {
        const d = String(l.direita), partes = quebrar(l.t, Math.max(6, n - d.length - 1)), fim = partes.pop();
        // Se o nome e o valor não cabem juntos, o valor desce para a linha de baixo
        textos = fim.length + 1 + d.length <= n ? [...partes, fim.padEnd(n - d.length) + d] : [...quebrar(l.t, n), ...quebrar(d, n).map((x) => x.padStart(n))];
      } else textos = quebrar(l.t, n);
      return textos.map((t) => {
        // No fundo preto, os espaços também são pintados: por isso a linha vai completa
        const x = !l.fundo || l.direita !== undefined ? t : pos === 'c' ? (' '.repeat(Math.floor((n - t.length) / 2)) + t).padEnd(n) : pos === 'd' ? t.padStart(n) : t.padEnd(n);
        return { x, l: larg, a: alt, pos: l.direita !== undefined || l.fundo ? 'e' : pos, negrito: !!l.negrito, fundo: !!l.fundo };
      });
    });
  }

  // ---------- Desenhos (logo e código do mapa) ----------
  // Um desenho é { l, a, bits }: largura, altura e os pontos pretos em base64, uma linha depois da outra
  const lerBits = (d) => { const b = typeof atob === 'function' ? Uint8Array.from(atob(d.bits), (c) => c.charCodeAt(0)) : Buffer.from(d.bits, 'base64'), passo = Math.ceil(d.l / 8); return (x, y) => (b[y * passo + (x >> 3)] >> (7 - (x & 7))) & 1; };
  // O mesmo desenho como caminho de SVG, para a tela e para a impressora do Windows
  function caminho(d) {
    const ponto = lerBits(d); let s = '';
    for (let y = 0; y < d.a; y++) for (let x = 0; x < d.l; x++) if (ponto(x, y)) { const de = x; while (x < d.l && ponto(x, y)) x++; s += `M${de} ${y}h${x - de}v1h${de - x}z`; }
    return s;
  }
  // A impressora só imprime pontos inteiros (8 por milímetro). Devolve quantos pontos cada quadradinho ocupa
  const vezes = (l) => Math.max(1, Math.floor(l.mm * 8 / l.desenho.l));
  const larguraMm = (l) => vezes(l) * l.desenho.l / 8;
  const desenhoValido = (d) => !!d && Number.isInteger(d.l) && Number.isInteger(d.a) && d.l > 0 && d.l <= 384 && d.a > 0 && d.a <= 400 && typeof d.bits === 'string' && /^[A-Za-z0-9+/]+=*$/.test(d.bits) && d.bits.length === Math.ceil(Math.ceil(d.l / 8) * d.a / 3) * 4;

  // Tamanhos de uma linha pronta, em milímetros. A letra "alta" é a normal esticada só para cima, como a impressora faz
  const medidas = (l, largura) => ({ alto: l.a === 1 ? 3.75 : l.a * 3 + 0.3, letra: ((Number(largura) === 58 ? 46 : 70) / colunas(largura)) * l.l / 0.6001, linha: 3 * l.l, estica: l.a / l.l });

  // Quanto papel gasta, em centímetros (a linha normal tem 3,75 mm), já com a sobra do corte
  const centimetros = (prontas) => Math.round((prontas.reduce((s, x) => s + (x.desenho ? larguraMm(x) * x.desenho.a / x.desenho.l + 2 : medidas(x, 80).alto), 0) + 18) / 10);

  // ---------- Pedido inventado, para a prévia e para o teste ----------
  const ITENS = [['1', 'X-Burger', '', 'R$ 28,00'], ['1', 'X-Burger', 'Sem cebola, Sem ervilha', 'R$ 28,00'], ['1', 'Batata frita', '', 'R$ 22,00'], ['2', 'Refrigerante lata', 'Sem gelo', 'R$ 14,00']]
    .map(([qtd, nome, detalhes, valor]) => ({ qtd, nome, detalhes, valor }));
  const EXEMPLOS = {
    balcao: { titulo: 'Balcão 12', hora: '28/12/2026 20:15', quem: 'Atendente: Ana', itens: ITENS, taxas: [['Desconto', '-R$ 2,00']], total: [['TOTAL', 'R$ 90,00']], pago: [['Pago: Dinheiro', 'R$ 100,00']], troco: [['Troco', 'R$ 10,00']], fidelidade: ['Você já fez 3 de 5 pedidos', '[X][X][X][ ][ ]', 'Faltam 2 para ganhar R$ 10,00 de desconto'], fiscal: 'Sem valor fiscal' },
    cozinha: { setor: 'COZINHA', titulo: 'BALCÃO 12', hora: '20:15 - Ana', cliente: 'Cliente Exemplo', itens: ITENS.slice(0, 3).map(({ valor, ...i }) => i), recado: 'RECADO: batata bem crocante' },
    motoboy: { titulo: 'ENTREGA 27', hora: '28/12/2026 20:15', cliente: 'Cliente Exemplo', fone: '(51) 90000-0000', endereco: 'Rua Exemplo, 123, Ap 302', bairro: 'Bairro Centro', ref: 'Ref.: portão verde, ao lado da padaria',
      mapa: { l: 33, a: 33, bits: '/kQZv4CC3YoggLpyh66AutRKLoC6Kr8ugIKhAKCA/qqqv4AAC56AAPvsQlUA2UKVI4C+3W5NAGFxJuoAvtXK3ACYKtUhgOrFrGkAkUuOCgDuzHvZAHBE1yWAbt2ITQCIk4VCABNbE5kA1GidpYCaxWB9AIATJi4Aij7L/IAAkJiOgP7rja0AgluFjoC6h0D9ALr1uV4Auq+rNQCCoB4OAP6GeeUA' }, itens: ITENS, taxas: [['Entrega (Centro)', 'R$ 9,00']], total: [['TOTAL', 'R$ 101,00']], codigo: { l: 21, a: 21, bits: '/tv4gmoIuhLoutLouurogrII/qv4ANgAi5fIpPhQf7HolUHols1gAO7A/sjAglnouteIujm4ulNAgkao/q74' }, fidelidade: ['Você já fez 3 de 5 pedidos', '[X][X][X][ ][ ]', 'Faltam 2 para ganhar R$ 10,00 de desconto'], cobrar: 'COBRAR R$ 101,00 EM DINHEIRO', troco: 'LEVAR TROCO DE R$ 19,00', fiscal: 'Sem valor fiscal' },
  };
  const exemplo = (tipo, cfg) => ({ ...EXEMPLOS[tipo], nome: cfg.nome_restaurante, rodape: cfg.rodape_cupom, logo: lerLogo(cfg.logo_papel, tipo) });
  // O logo é guardado já em preto e branco, num desenho para cada tamanho: { n, g, e }
  function lerLogo(texto) { try { return JSON.parse(texto || 'null'); } catch { return null; } }

  const Papel = { TAMANHOS, NOMES, MM, padrao, pronto, guardar, arrumar, minha, ehDesenho, porParte, montar, medidas, diagramar, colunas, caminho, lerBits, vezes, larguraMm, desenhoValido, centimetros, exemplo, lerLogo };
  // No servidor é um módulo comum; na tela fica em window.Papel
  if (typeof module === 'object' && module.exports) module.exports = Papel; else globalThis.Papel = Papel;
}());
