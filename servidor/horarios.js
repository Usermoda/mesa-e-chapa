// =====================================================================
// HORÁRIO DE ATENDIMENTO do cardápio online
// A semana é uma lista de 7 dias (0 = domingo, como no JavaScript). Cada dia
// tem zero, um ou dois períodos:   [['11:00', '14:00'], ['18:00', '00:30']]
// Quando o fim é menor que o começo, o período termina no dia seguinte.
// =====================================================================
const { exigir } = require('./util');

const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

// Lê o texto guardado no banco. Texto vazio ou estragado vira uma semana toda fechada
function lerSemana(texto) {
  try { const s = JSON.parse(texto); if (Array.isArray(s) && s.length === 7 && s.every(Array.isArray)) return s; } catch { /* semana fechada */ }
  return Array.from({ length: 7 }, () => []);
}

// Confere o que veio da tela de ajustes e devolve o texto para guardar
function conferirSemana(texto) {
  let s; try { s = JSON.parse(texto); } catch { /* cai no aviso */ }
  exigir(Array.isArray(s) && s.length === 7, 'Horário inválido.');
  s.forEach((dia, d) => {
    exigir(Array.isArray(dia) && dia.length <= 2, 'Use no máximo dois horários por dia.');
    for (const p of dia) exigir(Array.isArray(p) && p.length === 2 && p.every((h) => HORA.test(h)), `Preencha o horário de ${DIAS[d]} assim: 18:00.`);
    if (dia.length === 2) exigir(dia[0][0] < dia[0][1] && dia[0][1] <= dia[1][0], `Os dois horários de ${DIAS[d]} estão trocados ou se cruzam.`);
  });
  return JSON.stringify(s.map((dia) => dia.map(([a, b]) => [a, b])));
}

// Está aberto neste momento? Até que horas? Se está fechado, quando abre?
//   { aberto: true, fim: Date, fecha: '23:00' }     { aberto: false, abre: 'amanhã às 18:00' }
function situacao(semana, agora = new Date()) {
  const noDia = (soma, hora) => { const [h, m] = hora.split(':').map(Number); return new Date(agora.getFullYear(), agora.getMonth(), agora.getDate() + soma, h, m); };
  // Começa em ontem, porque o período de ontem pode ter passado da meia-noite
  for (let soma = -1; soma <= 7; soma++) {
    const dia = (agora.getDay() + soma + 7) % 7;
    for (const [a, b] of semana[dia]) {
      const inicio = noDia(soma, a), fim = noDia(b <= a ? soma + 1 : soma, b);
      if (agora >= inicio && agora < fim) return { aberto: true, fim, fecha: b };
      if (inicio > agora) return { aberto: false, abre: `${soma === 0 ? 'hoje' : soma === 1 ? 'amanhã' : DIAS[dia]} às ${a}` };
    }
  }
  return { aberto: false, abre: '' };
}

// Para mostrar na página, juntando os dias iguais:  [{ dias: 'Terça a quinta', horas: '18:00 às 23:00' }]
function resumo(semana) {
  const horas = (d) => semana[d].map(([a, b]) => (a === b ? 'O dia todo' : `${a} às ${b}`)).join(' e ') || 'Fechado', grupos = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) { // começa na segunda
    const ultimo = grupos.at(-1);
    if (ultimo && ultimo.horas === horas(d)) ultimo.lista.push(d); else grupos.push({ horas: horas(d), lista: [d] });
  }
  const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);
  return grupos.map(({ horas: h, lista: l }) => ({ horas: h, dias: l.length === 7 ? 'Todos os dias' : maiuscula(DIAS[l[0]]) + (l.length > 1 ? `${l.length === 2 ? ' e' : ' a'} ${DIAS[l.at(-1)]}` : '') }));
}

module.exports = { lerSemana, conferirSemana, situacao, resumo, DIAS };
