// Liga só o servidor, sem o Electron. Útil para programar e testar:  npm run servidor
const path = require('node:path');
const { criarServidor } = require('./servidor');
criarServidor({ arquivoBanco: process.env.BANCO || path.join(__dirname, '..', 'dados', 'restaurante.db'), porta: Number(process.env.PORTA || 8090) })
  .ouvir().then((p) => console.log(`Abra no navegador: http://localhost:${p}`));
