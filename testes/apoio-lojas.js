// Restaurantes de teste com mapa e cardápio online ligado: um sozinho (loja) ou dois do mesmo dono (franquia)
const { criarServidor } = require('../servidor/servidor');
const { ibgeFalso, CIDADE } = require('./ibge-falso');
const { SEMPRE } = require('./apoio-online');

const SENHA = 'panela azul 11';
const comEndereco = (codigo, url) => { const [, chave] = JSON.parse(Buffer.from(codigo.slice(5), 'base64url')); return 'MCF1.' + Buffer.from(JSON.stringify([url, chave])).toString('base64url'); };

// Um restaurante com o mapa da cidade inventada e o cardápio online ligado
async function loja(t, { rua, casa, bairros, ...dados }) {
  const s = criarServidor({ arquivoBanco: ':memory:', porta: 0, sistema: { mapa: { buscar: ibgeFalso() } } }); s.impressao.definirImpressora(async () => {}); s.integracoes.informar = async () => {};
  const url = `http://localhost:${await s.ouvir()}`; t.after(() => s.fechar()); let cookie = '';
  const api = async (metodo, rota, corpo) => {
    const r = await fetch(url + '/api' + rota, { method: metodo, headers: { cookie, ...(metodo === 'POST' ? { 'Content-Type': 'application/json' } : {}) }, body: metodo === 'POST' ? JSON.stringify(corpo || {}) : undefined });
    const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0]; const j = await r.json(); if (!r.ok) throw new Error(`${rota}: ${j.erro}`); return j;
  };
  await api('POST', '/instalar', { nome_restaurante: 'Lancheria Exemplo', qtd_mesas: 5, origem_rua: rua, origem_numero: '10', loja_cidade: 'Cidade de Teste', loja_uf: 'RS', senha: SENHA, exemplo: true, ...dados });
  await api('POST', '/mapa/baixar', { uf: 'RS', codigo: CIDADE }); while (!(await api('GET', '/mapa')).mapa) await new Promise((ok) => setTimeout(ok, 20));
  for (const b of await api('GET', '/bairros')) await api('DELETE', `/cadastro/bairros/${b.id}`);
  for (const [nome, taxa] of bairros) await api('POST', '/cadastro/bairros', { nome, taxa });
  await api('POST', '/ajustes', { online_horarios: SEMPRE, online_ligado: '1', origem_rua: rua, origem_numero: '10' }); s.banco.salvarConfig({ online_endereco: casa });
  return { s, api, url, publico: `http://localhost:${s.publico.porta()}` };
}
async function franquia(t) {
  const centro = await loja(t, { rua: 'Rua do Centro', casa: 'https://centro.exemplo.com', tipo_loja: 'matriz', nome_loja: 'Centro', bairros: [['Centro Histórico', 500], ['Jardim Teste', 900]] });
  const jardim = await loja(t, { rua: 'Avenida Sete de Setembro', casa: 'https://jardim.exemplo.com', tipo_loja: 'filial', nome_loja: 'x', bairros: [['Jardim Teste', 300]] });
  const { codigo } = await centro.api('POST', '/lojas', { nome: 'Jardim', cardapio: false });
  await jardim.api('POST', '/matriz', { codigo: comEndereco(codigo, centro.url) });
  return { centro, jardim };
}
module.exports = { loja, franquia };
