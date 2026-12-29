// =====================================================================
// TELEFONE, CPF, CNPJ E OUTROS NÚMEROS COM FORMATO CERTO
// Este arquivo é usado pelos DOIS lados: a tela formata enquanto a pessoa
// digita, e o servidor confere de novo antes de gravar. A regra é uma só.
//
//   limpar(tipo, texto)    "+55 (51) 90000-0000" vira "51900000000"
//   mascara(tipo, limpo)   "51900000000" vira "(51) 90000-0000", mesmo pela metade
//   problema(tipo, texto)  o que está errado, em português. '' = está certo, ou vazio
//   digitar(...)           o que fica no campo a cada tecla (usado pelo CampoFormato, em base.js)
//   mesmos(telefone)       os jeitos em que o mesmo telefone pode estar gravado
// =====================================================================
(function () {
  const DDDS = new Set('11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99'.split(' '));
  const numeros = (t) => String(t ?? '').replace(/\D/g, '');
  // Depois do DDD, telefone fixo começa com 2, 3, 4 ou 5 e tem 8 números. Celular começa com 9 e tem 9 números
  const fixo = (n) => /^..[2-5]/.test(n);
  // Põe cada número no lugar do "0" do molde
  const encaixar = (molde, n) => { let i = 0, s = ''; for (const c of molde) { if (i >= n.length) break; s += c === '0' ? n[i++] : c; } return s; };
  // O número que confere os outros, no CPF e no CNPJ. No CNPJ novo pode haver letras: A vale 17, B vale 18...
  const conferidor = (n, pesos) => { const r = pesos.reduce((s, p, i) => s + (n.charCodeAt(i) - 48) * p, 0) % 11; return r < 2 ? 0 : 11 - r; };
  const confere = (n, a, b) => conferidor(n, a) === Number(n[a.length]) && conferidor(n, b) === Number(n[b.length]);
  const tamanho = (nome, n, total) => (n.length > total ? `O ${nome} tem números a mais` : total - n.length === 1 ? `Falta 1 número no ${nome}` : `Faltam ${total - n.length} números no ${nome}`);

  const TIPOS = {
    telefone: {
      so: numeros, limite: (n) => (fixo(n) ? 10 : 11),
      limpar: (t) => { const n = numeros(t).replace(/^0+/, ''); return n.length >= 12 && n.startsWith('55') ? n.slice(2) : n; },
      mascara: (n) => encaixar(fixo(n) ? '(00) 0000-0000' : '(00) 00000-0000', n),
      problema: (n) => {
        if (n.length >= 2 && !DDDS.has(n.slice(0, 2))) return 'Este DDD não existe';
        if (n.length > 2 && !/^..[2-59]/.test(n)) return 'O celular começa com 9, depois do DDD';
        const total = fixo(n) ? 10 : 11; return n.length === total ? '' : tamanho('telefone', n, total);
      },
    },
    cpf: {
      so: numeros, limite: () => 11, limpar: numeros, mascara: (n) => encaixar('000.000.000-00', n),
      problema: (n) => (n.length !== 11 ? tamanho('CPF', n, 11) : /^(\d)\1+$/.test(n) || !confere(n, [10, 9, 8, 7, 6, 5, 4, 3, 2], [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) ? 'CPF inválido' : ''),
    },
    // Desde julho de 2026, CNPJ novo pode ter letras. Os dois últimos são sempre números
    cnpj: {
      so: (t) => String(t ?? '').toUpperCase().replace(/[^0-9A-Z]/g, ''), limite: () => 14,
      limpar: (t) => { const n = TIPOS.cnpj.so(t); return n.slice(0, 12) + n.slice(12).replace(/\D/g, ''); },
      mascara: (n) => encaixar('00.000.000/0000-00', n),
      problema: (n) => (n.length !== 14 ? tamanho('CNPJ', n, 14) : /^(.)\1+$/.test(n) || !confere(n, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2], [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]) ? 'CNPJ inválido' : ''),
    },
    cep: { so: numeros, limite: () => 8, limpar: numeros, mascara: (n) => encaixar('00000-000', n), problema: (n) => (n.length === 8 ? '' : tamanho('CEP', n, 8)) },
    ibge: { so: numeros, limite: () => 7, limpar: numeros, mascara: (n) => n, problema: (n) => (n.length === 7 ? '' : tamanho('código', n, 7)) },
  };

  const limpar = (tipo, t) => TIPOS[tipo].limpar(t);
  const mascara = (tipo, n) => TIPOS[tipo].mascara(n);
  const problema = (tipo, t) => { const n = limpar(tipo, t); return n ? TIPOS[tipo].problema(n) : TIPOS[tipo].so(t) ? 'Confira o número' : ''; };

  // A pessoa mexeu no campo. texto = como ficou, antes = como estava, cursor = onde ela está escrevendo.
  // Devolve o texto já no formato e onde o cursor deve ficar.
  function digitar(tipo, texto, antes = '', cursor = texto.length) {
    const f = TIPOS[tipo], cru = f.so(texto), eram = f.so(antes);
    let n = cru, passou = f.so(texto.slice(0, cursor)).length; // quantos números há antes do cursor
    // Está começando a escrever "+55": espera, e depois tira
    if (tipo === 'telefone' && /^\s*\+/.test(texto)) {
      if ('55'.startsWith(cru)) return { texto: '+' + cru, cursor: 1 + passou };
      if (cru.startsWith('55')) { n = cru.slice(2); passou -= 2; }
    } else if (tipo === 'telefone' && cru.startsWith('0')) { n = cru.replace(/^0+/, ''); passou -= cru.length - n.length; }
    if (n.length > f.limite(n)) {
      // O campo já estava cheio e veio mais um número: não entra
      if (eram.length >= f.limite(eram) && cru.length === eram.length + 1) { n = eram; passou -= 1; }
      else { const inteiro = f.limpar(texto); passou -= n.length - inteiro.length; n = inteiro.slice(0, f.limite(inteiro)); }
    } else if (tipo === 'cnpj') n = f.limpar(n);
    const pronto = f.mascara(n);
    passou = Math.max(0, Math.min(passou, n.length));
    if (passou === n.length) return { texto: pronto, cursor: pronto.length };
    let lugar = 0; for (let faltam = passou; faltam > 0; lugar++) if (f.so(pronto[lugar])) faltam--;
    return { texto: pronto, cursor: lugar };
  }

  // Cadastro antigo pode ter o 55 na frente, ou o celular ainda sem o 9
  function mesmos(n) {
    const sem9 = /^..9[6-9]\d{7}$/.test(n) ? [n.slice(0, 2) + n.slice(3)] : [];
    return [n, ...sem9].flatMap((x) => [x, '55' + x]);
  }

  const Formatos = { limpar, mascara, problema, digitar, mesmos };
  // No servidor é um módulo comum; na tela fica em window.Formatos
  if (typeof module === 'object' && module.exports) module.exports = Formatos; else globalThis.Formatos = Formatos;
}());
