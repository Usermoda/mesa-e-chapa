// =====================================================================
// TAXA DE ENTREGA: quanto custa levar até um endereço
// Cada bairro cobra de um destes jeitos:
//   1. taxa fixa: o valor do bairro (é o normal);
//   2. por quilometragem (por_km = 1): mede do restaurante até o endereço e olha as faixas dos Ajustes.
// A distância é EM LINHA RETA e a conta é feita aqui, com o mapa baixado: o endereço do cliente não sai do computador.
// Se não der para medir (sem mapa, ou endereço que não existe nele), vale a taxa fixa do bairro. A venda nunca trava.
// =====================================================================
const { exigir, inteiro } = require('./util');
const { distancia } = require('./mapa');

// Faixas, como ficam guardadas em config.taxa_km:
//   {"faixas":[[3,500],[5.5,800]],"alem":1200}  =  até 3 km R$ 5,00; até 5,5 km R$ 8,00; mais longe, R$ 12,00
function conferirFaixas(texto) {
  if (!texto) return '';
  let d; try { d = JSON.parse(texto); } catch { /* cai no aviso de baixo */ }
  exigir(d && Array.isArray(d.faixas) && d.faixas.length > 0 && d.faixas.length <= 20 && d.faixas.every(Array.isArray), 'Coloque pelo menos uma faixa de km.');
  let antes = 0;
  const faixas = d.faixas.map(([ate, valor]) => {
    exigir(typeof ate === 'number' && ate > 0 && ate <= 200, 'Cada faixa precisa de uma distância, de 0,1 a 200 km.');
    const km = Math.round(ate * 10) / 10; exigir(km > antes, 'Cada faixa precisa ir mais longe que a anterior.'); antes = km;
    return [km, inteiro(valor, 'taxa da faixa', 0, 10_000_000)];
  });
  return JSON.stringify({ faixas, alem: inteiro(d.alem, 'taxa para mais longe', 0, 10_000_000) });
}

function criarTaxas(banco, mapa) {
  // A cidade do restaurante ('Canoas - RS') e o lugar dele no mapa (null = não achou)
  const principal = () => { const c = banco.config(); return c.mapa_cidade ? `${c.mapa_cidade} - ${c.mapa_uf}` : ''; };
  const restaurante = (c = banco.config()) => (c.origem_rua ? mapa.localizar({ rua: c.origem_rua, numero: c.origem_numero, bairro: c.origem_bairro, cidade: principal() }) : null);
  const emKm = (a, b) => Math.round(distancia(a, b) * 10) / 10;

  // bairro = { nome, cidade, taxa, por_km }. Devolve { taxa, por_km, km, precisao }
  //   km = null: não deu para medir, valeu a taxa do bairro.   precisao = 'numero', 'rua' ou 'bairro' (só o meio do bairro)
  function calcular({ rua, numero }, bairro) {
    const fixa = { taxa: bairro.taxa, por_km: bairro.por_km, km: null, precisao: '' };
    if (!bairro.por_km) return fixa;
    const cfg = banco.config(), regra = cfg.taxa_km && JSON.parse(cfg.taxa_km), inicio = regra && restaurante(cfg);
    const lugar = inicio && inicio.precisao !== 'bairro' && mapa.localizar({ rua, numero, bairro: bairro.nome, cidade: bairro.cidade || principal() });
    if (!lugar) return fixa;
    const km = emKm(inicio, lugar), faixa = regra.faixas.find(([ate]) => km <= ate);
    return { taxa: faixa ? faixa[1] : regra.alem, por_km: 1, km, precisao: lugar.precisao };
  }
  return { principal, restaurante, emKm, calcular };
}

module.exports = { criarTaxas, conferirFaixas };
