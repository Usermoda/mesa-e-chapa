// Um "site do IBGE" de mentira, com uma cidade inventada. Os testes nunca usam a internet.
// O arquivo tem o mesmo formato do verdadeiro: zip com um CSV separado por ponto e vírgula.
const zlib = require('node:zlib');
const CIDADE = '4399999_CIDADE_DE_TESTE';
const CABECALHO = 'COD_UNICO_ENDERECO;COD_UF;COD_MUNICIPIO;CEP;DSC_LOCALIDADE;NOM_TIPO_SEGLOGR;NOM_TITULO_SEGLOGR;NOM_SEGLOGR;NUM_ENDERECO;DSC_MODIFICADOR;LATITUDE;LONGITUDE;NV_GEO_COORD';
const linhas = [];
const por = (bairro, tipo, titulo, nome, numero, lat, lng, nivel = 1) => linhas.push(`${linhas.length + 1};43;4399999;90000000;${bairro};${tipo};${titulo};${nome};${numero};;${lat};${lng};${nivel}`);
for (let n = 10; n <= 200; n += 10) {
  por('CENTRO HISTORICO', 'RUA', '', 'DO CENTRO', n, -30 + n / 1e5, -51);
  por('CENTRO HISTORICO', 'RUA', 'DOUTOR', 'FLORES DA CUNHA', n, -30.01, -51 + n / 1e5);
  por('JARDIM TESTE', 'AVENIDA', '', 'SETE DE SETEMBRO', n, -30.05, -51 + n / 1e5);
  por('LONGE', 'RUA', '', 'A', n, -30.09, -51 + n / 1e5); por('CENTRO HISTORICO', 'RUA', '', 'A', n, -30.002, -51 + n / 1e5);
}
por('CENTRO HISTORICO', 'RUA', 'DOUTOR', 'FLORES DA CUNHA', 100, -30.01, -50.999); // apartamento no mesmo número
por('CENTRO HISTORICO', 'RUA', '', 'DO SETOR', 1, -31, -52, 6);                    // posição da região: deve ser ignorada
const csv = Buffer.from([CABECALHO, ...linhas].join('\r\n') + '\r\n');

function zip(nome, dados) {
  const n = Buffer.from(nome), c = zlib.deflateRawSync(dados), local = Buffer.alloc(30), indice = Buffer.alloc(46), fim = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(n.length, 26);
  indice.writeUInt32LE(0x02014b50, 0); indice.writeUInt16LE(8, 10); indice.writeUInt32LE(c.length, 20); indice.writeUInt32LE(dados.length, 24); indice.writeUInt16LE(n.length, 28);
  fim.writeUInt32LE(0x06054b50, 0); fim.writeUInt16LE(1, 8); fim.writeUInt16LE(1, 10); fim.writeUInt32LE(46 + n.length, 12); fim.writeUInt32LE(30 + n.length + c.length, 16);
  return Buffer.concat([local, n, c, indice, n, fim]);
}
const arquivo = zip(CIDADE + '.csv', csv);
// Outra cidade, ao lado: também tem um Centro, e uma rua com o mesmo nome
const VIZINHA = '4388888_VIZINHA'; linhas.length = 0;
for (let n = 10; n <= 200; n += 10) { por('CENTRO', 'RUA', '', 'DO CENTRO', n + 1000, -30.2, -51 + n / 1e5); por('CENTRO', 'AVENIDA', '', 'SO DA VIZINHA', n, -30.21, -51 + n / 1e5); por('JARDIM TESTE', 'RUA', '', 'DAS PALMEIRAS', n, -30.25, -51 + n / 1e5); }
const daVizinha = zip(VIZINHA + '.csv', Buffer.from([CABECALHO, ...linhas].join('\r\n') + '\r\n'));
// chamadas = lista onde ficam os endereços pedidos; falhar() = true simula a internet fora
const ibgeFalso = ({ chamadas = [], falhar = () => false } = {}) => async (url) => {
  chamadas.push(url); if (falhar()) throw new Error('sem internet');
  if (url.endsWith('/43_RS/')) return new Response(`<a href="?C=N;O=D">Name</a> <a href="${CIDADE}.zip">${CIDADE.slice(0, 15)}..&gt;</a> <a href="${VIZINHA}.zip">x</a> <a href="4300001_SANTA_BARBARA_D%27OESTE.zip">x</a> <a href="4317509_SANTO_%c3%82NGELO.zip">x</a>`);
  if (url.endsWith(`/43_RS/${VIZINHA}.zip`)) return new Response(daVizinha);
  if (url.endsWith(`/43_RS/${CIDADE}.zip`)) return new Response(arquivo, { headers: { 'content-length': String(arquivo.length) } });
  return new Response('', { status: 404 });
};
module.exports = { ibgeFalso, CIDADE, VIZINHA };
