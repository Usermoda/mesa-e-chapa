// =====================================================================
// FIREWALL
// O Windows bloqueia quem tenta entrar no computador pela rede. Aqui
// pedimos licença para os celulares, só nas nossas portas (a do
// sistema e a seguinte, do cardápio online) e só em rede
// "Privada". O Windows mostra a pergunta "Deseja permitir?" ao usuário.
// =====================================================================
const { powershell, codificar } = require('./powershell');
const { Aviso } = require('../servidor/util');

// Se alguém clicou em "Cancelar" na primeira pergunta do Windows, ele criou um
// bloqueio com o nome do programa. Apagamos os antigos e criamos o certo.
function comandoRegra(porta) {
  if (!Number.isInteger(porta) || porta < 1 || porta > 65_534) throw new Error('Porta inválida.');
  return `$ErrorActionPreference='Stop'
Get-NetFirewallRule -DisplayName 'Mesa e Chapa*' -ErrorAction SilentlyContinue | Remove-NetFirewallRule
New-NetFirewallRule -DisplayName 'Mesa e Chapa (celulares)' -Direction Inbound -Action Allow -Protocol TCP -LocalPort ${porta},${porta + 1} -Profile Private`;
}

async function liberarFirewall(porta) {
  if (process.platform !== 'win32') throw new Aviso('Só funciona no Windows.');
  // RunAs = "Executar como administrador"
  const comando = `$p = Start-Process -FilePath "$PSHOME\\powershell.exe" -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList '-NoProfile','-NonInteractive','-EncodedCommand','${codificar(comandoRegra(porta))}'
if ($p.ExitCode -ne 0) { exit 3 }`;
  try { await powershell(comando, { limite: 120_000 }); } catch (e) {
    console.error('Firewall:', e.message);
    throw new Aviso(e.codigo === 3 ? 'O Windows não aceitou a mudança. Peça ajuda a quem cuida do computador.' : 'Nada foi mudado. Tente de novo e responda "Sim" quando o Windows perguntar.');
  }
  // A regra só vale em rede Privada. Se a rede está como Pública, avisamos.
  const redes = await powershell("(Get-NetConnectionProfile).NetworkCategory -join ','").catch(() => '');
  if (redes && !/Private|Domain/.test(redes)) throw new Aviso('Falta um passo: o Windows trata esta rede como Pública. Abra Configurações, Rede e Internet, clique na sua rede e marque Rede privada.');
}

module.exports = { liberarFirewall, comandoRegra };
