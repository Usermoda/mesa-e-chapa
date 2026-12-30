// AJUSTES > WHATSAPP: conecta o número do restaurante e marca as ofertas (regras em servidor/whatsapp.js)
import { html, useState, useDados, api, recado, hoje, dataHora, Acao, Campo, CampoFormato, SimNao, Janela, Confirmar, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { Parte, Novo, Mudar, apiSemPressa } from '/paginas/ajustes/comum.js';

const DIAS = [[1, 'Seg'], [2, 'Ter'], [3, 'Qua'], [4, 'Qui'], [5, 'Sex'], [6, 'Sáb'], [0, 'Dom']];
const EXEMPLO = 'Oi, {nome}! Hoje tem lanche quentinho esperando por você. Veja o cardápio e peça por aqui.';
const quando = (e) => `${e.dia ? e.dia.split('-').reverse().join('/') : e.semana.length === 7 ? 'Todos os dias' : DIAS.filter(([d]) => e.semana.includes(d)).map(([, n]) => n).join(', ')} às ${e.hora}`;
const plural = (n, um, mais) => `${n} ${n === 1 ? um : mais}`;

export function WhatsApp({ a }) {
  const { dados, erro } = useDados('/whatsapp'), [aberto, abrir] = useState(null);
  if (!dados) return html`<${Parte} a=${a}><${Espera} erro=${erro} /><//>`;
  return html`<${Parte} a=${a} botao=${dados.situacao === 'conectado' && html`<${Novo} abrir=${() => abrir({})}>Novo envio<//>`}><div class="aj-blocos">
      <${Conexao} d=${dados} />
      <div class="cartao coluna"><h3>Envios marcados</h3>
        <p>${dados.aceitam ? html`<b>${plural(dados.aceitam, 'cliente autorizou', 'clientes autorizaram')}</b> receber ofertas.` : 'Nenhum cliente autorizou receber ofertas ainda.'} Só eles recebem. Quem responde NÃO sai da lista sozinho.</p>
        ${!dados.aceitam && html`<p class="suave">O cliente autoriza no cardápio online, ou você marca no cadastro dele, em Clientes, depois de perguntar.</p>`}
        ${dados.envios.map((e) => html`<${Envio} key=${e.id} e=${e} abrir=${() => abrir(e)} />`)}
        ${dados.envios.length > 0 ? html`<p class="suave">Hoje: ${dados.enviadas} de ${dados.limite} mensagens. Sai uma a cada 30 segundos, até as 21:00.</p>` : dados.situacao === 'conectado' && html`<p class="suave">Toque em <b>Novo envio</b> para marcar o primeiro.</p>`}</div>
    </div>${aberto && html`<${FichaEnvio} e=${aberto.id ? aberto : null} d=${dados} fechar=${() => abrir(null)} />`}<//>`;
}

// ---------- O número do restaurante ----------
const PARADO = { abrindo: 'Abrindo o WhatsApp. Pode levar um minuto.', sem_internet: 'Sem internet neste computador. Tento de novo sozinho.', parado: 'O WhatsApp não respondeu. Tento de novo sozinho. Se continuar assim, atualize o programa em Ajustes.' };
function Conexao({ d }) {
  const [li, marcar] = useState(false), [saindo, sair] = useState(false);
  const desligar = html`<button type="button" class="botao claro" onClick=${() => sair(true)}>${d.situacao === 'conectado' ? 'Desconectar' : 'Cancelar'}</button>`;
  return html`<div class="cartao coluna"><h3>Número do restaurante</h3>
    ${!d.disponivel ? html`<p>O WhatsApp só funciona com o programa instalado no computador principal.</p>`
      : d.situacao === 'desligado' ? html`<p>O programa manda as ofertas pelo WhatsApp do restaurante, como se fosse o WhatsApp Web.</p>
        <div class="aviso"><b>Antes de ligar:</b> esta não é a ferramenta oficial do WhatsApp. Ele pode bloquear o número sem avisar. Use um número só para as ofertas, e não o que recebe os pedidos.</div>
        <label class="linha" style="gap:.7rem;cursor:pointer;min-height:2.75rem"><input type="checkbox" style="width:1.4rem;height:1.4rem;flex:none" checked=${li} onChange=${(e) => marcar(e.target.checked)} /><span>Entendi que o número pode ser bloqueado</span></label>
        <${Acao} classe="grande" disabled=${!li} fazer=${() => api('/whatsapp/ligar', { ciente: true })}><${Icone} nome="celular" t="1.1" />Conectar o WhatsApp<//>`
      : d.situacao === 'codigo' ? html`<ol style="margin:0;padding-left:1.4rem;display:grid;gap:.4rem"><li>No celular do restaurante, abra o <b>WhatsApp</b>.</li><li>Toque em <b>Aparelhos conectados</b> e em <b>Conectar um aparelho</b>.</li><li>Aponte a câmera para este código.</li></ol>
        <img src=${d.qr} alt="Código para conectar o WhatsApp" style="width:min(100%,18rem);align-self:center" /><p class="suave">O código muda sozinho depois de alguns segundos.</p>${desligar}`
      : d.situacao === 'conectado' ? html`<p><span class="etiqueta verde">Conectado</span> ${d.numero && html`<b>${d.numero.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, '($1) $2-$3')}</b>`}</p><p class="suave">Deixe o programa aberto e o celular com internet. Se ficar uns 14 dias sem abrir o WhatsApp no celular, ele desconecta.</p>${desligar}`
      : html`<p role="status">${PARADO[d.situacao]}</p>${desligar}`}
    ${saindo && html`<${Confirmar} titulo="Desconectar o WhatsApp?" texto="Os envios marcados ficam guardados, mas não saem até você conectar de novo." botao="Desconectar" fechar=${() => sair(false)} fazer=${async () => { await apiSemPressa('/whatsapp/sair', {}); recado('WhatsApp desconectado'); }} />`}</div>`;
}

// ---------- Um envio da lista ----------
function Envio({ e, abrir }) {
  const [apagando, apagar] = useState(false), u = e.ultima, mudar = (situacao) => api(`/whatsapp/envios/${e.id}/situacao`, { situacao });
  return html`<div role="group" aria-label=${e.nome} class="coluna" style="gap:.4rem;border-top:1px solid var(--fio);padding-top:.8rem">
    <div class="linha entre quebra"><b>${e.nome}</b><span class=${'etiqueta ' + (e.situacao === 'ligado' ? 'verde' : '')}>${{ ligado: 'Ligado', pausado: 'Pausado', terminado: 'Terminou' }[e.situacao]}</span></div>
    <div class="suave">${quando(e)}${e.com_pdf ? ', com o cardápio em PDF' : ''}</div>
    ${u && html`<div class="suave">${dataHora(u.em)}: ${plural(u.enviadas, 'enviada', 'enviadas')}${u.esperando ? `, ${u.esperando} esperando` : ''}${u.erros ? `, ${plural(u.erros, 'não saiu', 'não saíram')}` : ''}</div>`}
    ${e.aviso && html`<p class="aviso">${e.aviso}</p>`}
    <div class="linha quebra"><${Mudar} nome=${e.nome} abrir=${abrir} />${e.situacao !== 'terminado' && html`<${Acao} classe="claro" fazer=${() => mudar(e.situacao === 'ligado' ? 'pausado' : 'ligado')}>${e.situacao === 'ligado' ? 'Pausar' : 'Ligar'}<//>`}
      <button type="button" class="botao claro" aria-label=${'Apagar ' + e.nome} onClick=${() => apagar(true)}><${Icone} nome="lixo" t="1.05" /></button></div>
    ${apagando && html`<${Confirmar} titulo=${`Apagar ${e.nome}?`} texto="Quem ainda não recebeu não vai mais receber." botao="Apagar" fechar=${() => apagar(false)} fazer=${async () => { await mudar('apagado'); recado('Envio apagado'); }} />`}</div>`;
}

function FichaEnvio({ e, d, fechar }) {
  const [f, por] = useState(e ? { ...e, com_pdf: !!e.com_pdf, repete: !e.dia } : { nome: '', texto: EXEMPLO, com_pdf: true, hora: '18:00', repete: false, dia: hoje(), semana: [5] });
  const [erro, porErro] = useState(''), [fone, porFone] = useState(''), m = (k) => (v) => por((x) => ({ ...x, [k]: v }));
  const tentar = async (fazer) => { porErro(''); try { await fazer(); } catch (x) { porErro(x.message); } };
  const salvar = () => tentar(async () => { await api('/whatsapp/envios' + (e ? '/' + e.id : ''), { nome: f.nome, texto: f.texto, com_pdf: f.com_pdf, hora: f.hora, dia: f.repete ? '' : f.dia, semana: f.repete ? f.semana : [] }); recado('Envio marcado'); fechar(); });
  return html`<${Janela} titulo=${e ? 'Mudar envio' : 'Novo envio'} fechar=${fechar} pe=${html`${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} classe="grande largo" fazer=${salvar}>${`Marcar para ${plural(d.aceitam, 'cliente', 'clientes')}`}<//>`}>
    <${Campo} nome="Nome do envio" ajuda="Só você vê. Exemplo: Sexta do X-Burger." valor=${f.nome} mudar=${m('nome')} maxlength="60" autocomplete="off" />
    <label class="campo">Mensagem<textarea rows="4" maxlength="700" value=${f.texto} onInput=${(x) => m('texto')(x.target.value)}></textarea><small>Onde estiver {nome}, entra o primeiro nome do cliente. No fim vai sempre: “${d.rodape}”</small></label>
    <${SimNao} nome="Mandar o cardápio em PDF?" ajuda="Vai com o que estiver disponível na hora do envio." valor=${f.com_pdf} mudar=${m('com_pdf')} />
    <${SimNao} nome="Repetir toda semana?" valor=${f.repete} mudar=${m('repete')} />
    ${f.repete ? html`<div class="linha quebra" role="group" aria-label="Dias da semana" style="gap:.4rem">${DIAS.map(([n, nome]) => html`<button key=${n} type="button" class="escolha" aria-pressed=${f.semana.includes(n)} onClick=${() => m('semana')(f.semana.includes(n) ? f.semana.filter((x) => x !== n) : [...f.semana, n])}>${nome}</button>`)}</div>`
      : html`<${Campo} nome="Dia" type="date" min=${hoje()} valor=${f.dia} mudar=${m('dia')} />`}
    <${Campo} nome="Horário" type="time" min="08:00" max="20:00" ajuda="Entre 08:00 e 20:00." valor=${f.hora} mudar=${m('hora')} />
    <details><summary class="aj-resumo">Testar no meu celular</summary><div class="coluna"><${CampoFormato} formato="telefone" nome="Seu WhatsApp" valor=${fone} mudar=${porFone} />
      <${Acao} classe="claro" fazer=${() => tentar(async () => { await apiSemPressa('/whatsapp/teste', { telefone: fone, texto: f.texto, com_pdf: f.com_pdf }); recado('Teste enviado'); })}>Enviar um teste<//></div></details><//>`;
}
