// AJUSTES > MATRIZ E FILIAIS (só o Admin): diz o que esta loja é e liga uma na outra
import { html, useState, useDados, api, recado, dataHora, Acao, Campo, SimNao, Janela, Confirmar, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { Parte, Salvar, Novo, Mudar } from '/paginas/ajustes/comum.js';

const TIPOS = [['unica', 'É a única loja', 'Nada muda. O programa funciona só aqui.'], ['matriz', 'É a matriz', 'Vê as vendas e o estoque de todas as lojas.'], ['filial', 'É uma filial', 'Trabalha sozinha e manda os totais para a matriz.']];

export function MatrizEFiliais({ a }) {
  const { dados, erro, recarregar } = useDados('/lojas/ligacao'), tipo = a.valor('tipo_loja'), salvo = a.cfg.tipo_loja;
  const [aberta, abrir] = useState(null), [codigo, mostrar] = useState(null);
  return html`<${Parte} a=${a} pe=${html`<${Salvar} a=${a} />`} botao=${salvo === 'matriz' && html`<${Novo} abrir=${() => abrir('nova')}>Nova filial<//>`}><div class="aj-blocos">
    <div class="cartao coluna"><h3>O que é esta loja?</h3>
      ${TIPOS.map(([v, nome, ajuda]) => html`<button key=${v} type="button" class="escolha" style="display:block;text-align:left;padding:.8rem 1rem" aria-pressed=${tipo === v} onClick=${() => a.mudar('tipo_loja', v)}>${nome}<small class="suave" style="display:block;font-weight:450">${ajuda}</small></button>`)}
      ${salvo === 'filial' && tipo !== 'filial' && dados?.matriz.ligada && html`<p class="aviso">Ao salvar, esta loja se desliga da matriz. As vendas e o cardápio continuam aqui.</p>`}
      ${tipo !== 'unica' && html`<${Campo} nome="Nome desta loja" ajuda="Para saber qual é qual. Exemplo: Centro." maxlength="60" valor=${a.valor('nome_loja')} mudar=${(v) => a.mudar('nome_loja', v)} />`}
      ${tipo !== salvo && html`<p class="aviso">Toque em Salvar para continuar.</p>`}</div>
    ${!dados ? html`<${Espera} erro=${erro} />` : salvo === 'matriz' ? html`<${Filiais} dados=${dados} abrir=${abrir} mostrar=${mostrar} recarregar=${recarregar} />` : salvo === 'filial' && html`<${DaFilial} m=${dados.matriz} pronto=${async () => { await a.recarregar(); await a.recarregarTudo(); await recarregar(); }} />`}
    ${tipo !== 'unica' && html`<div class="cartao coluna"><h3>O que uma loja vê da outra</h3><ul style="margin:0;padding-left:1.3rem;display:grid;gap:.4rem"><li>O gestor e o Admin da <b>matriz</b> veem as vendas e o estoque de todas.</li><li>Quem é da <b>filial</b> vê só a própria loja.</li><li>O cadastro de clientes fica em cada loja e não é enviado.</li><li>Sem internet, cada loja continua vendendo. Os números chegam quando ela voltar.</li></ul></div>`}
  </div>
  ${aberta && html`<${FichaFilial} l=${aberta === 'nova' ? null : aberta} fechar=${() => abrir(null)} pronto=${async (r) => { await recarregar(); abrir(null); if (r.codigo) mostrar(r); }} />`}
  ${codigo && html`<${Codigo} c=${codigo} fechar=${() => mostrar(null)} />`}<//>`;
}

// ---------- Na matriz ----------
function Filiais({ dados, abrir, mostrar, recarregar }) {
  const [trocando, trocar] = useState(null);
  return html`<div class="cartao coluna"><h3>Filiais</h3>
    ${!dados.internet && html`<p class="aviso">Para ligar lojas em lugares diferentes, primeiro ligue <b>Usar pela internet</b> em Ajustes, Celulares. Só a matriz precisa disso.</p>`}
    ${!dados.lojas.length && html`<p>Toque em <b>Nova filial</b>. O programa cria um código para você colar no computador principal da filial.</p>`}
    ${dados.lojas.map((l) => html`<div key=${l.id} role="group" aria-label=${l.nome} class="coluna" style="gap:.4rem;border-bottom:1px solid var(--fio);padding-bottom:.8rem">
      <div><b>${l.nome}</b><div class="suave">${l.visto_em ? `Última notícia: ${dataHora(l.visto_em)}` : 'Falta colar o código na filial'}</div><div class="suave">${l.cardapio ? `Usa o cardápio da matriz${l.preco_proprio ? ', com preços próprios' : ''}` : 'Tem cardápio próprio'}</div></div>
      <div class="linha quebra"><${Mudar} nome=${l.nome} abrir=${() => abrir(l)} /><button type="button" class="botao claro" onClick=${() => trocar(l)}>Gerar outro código</button></div></div>`)}
    ${trocando && html`<${Confirmar} titulo="Gerar outro código?" texto=${`O código antigo de ${trocando.nome} para de valer agora. Ela só volta a mandar os números quando você colar o novo.`} botao="Gerar outro código" fechar=${() => trocar(null)} fazer=${async () => { const r = await api(`/lojas/${trocando.id}/codigo`, {}); await recarregar(); mostrar(r); }} />`}</div>`;
}

function FichaFilial({ l, fechar, pronto }) {
  const [f, mudar] = useState(l ? { nome: l.nome, cardapio: !!l.cardapio, preco_proprio: !!l.preco_proprio } : { nome: '', cardapio: true, preco_proprio: false }), [erro, porErro] = useState(''), [tirando, tirar] = useState(false);
  const m = (k) => (v) => mudar((x) => ({ ...x, [k]: v }));
  const salvar = async () => { porErro(''); try { const r = await api('/lojas' + (l ? '/' + l.id : ''), f); recado('Salvo'); await pronto(r); } catch (e) { porErro(e.message); } };
  return html`<${Janela} titulo=${l ? 'Mudar filial' : 'Nova filial'} fechar=${fechar} pe=${html`${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}
      <div class="linha aj-janela-pe">${l && html`<button type="button" class="botao perigo grande" onClick=${() => tirar(true)}><${Icone} nome="lixo" t="1.1" />Tirar</button>`}<${Acao} classe="grande cresce" fazer=${salvar}>${l ? 'Salvar' : 'Criar o código'}<//></div>`}>
    <${Campo} nome="Nome da filial" placeholder="Loja da praia" valor=${f.nome} mudar=${m('nome')} maxlength="60" autocomplete="off" />
    <${SimNao} nome="Usar o cardápio da matriz?" ajuda="Produtos, categorias, opções e fotos mudam aqui e chegam lá sozinhos. O estoque é de cada loja." valor=${f.cardapio} mudar=${m('cardapio')} />
    ${f.cardapio && html`<${SimNao} nome="A filial pode ter preços próprios?" ajuda="Não: o preço é o mesmo da matriz." valor=${f.preco_proprio} mudar=${m('preco_proprio')} />`}
    ${tirando && html`<${Confirmar} titulo=${`Tirar ${l.nome}?`} texto="Ela sai da tela Lojas e para de mandar os números. Nada é apagado no computador da filial." botao="Tirar" fechar=${() => tirar(false)} fazer=${async () => { await api('/lojas/' + l.id, null, 'DELETE'); recado('Filial tirada'); await pronto({}); }} />`}<//>`;
}

function Codigo({ c, fechar }) {
  const copiar = async () => {
    try { await navigator.clipboard.writeText(c.codigo); } catch { // pelo Wi-Fi (sem https) o navegador só deixa copiar deste jeito antigo
      const campo = document.querySelector('.lojas-codigo'); campo.focus(); campo.select(); if (!document.execCommand('copy')) throw new Error('Não consegui copiar. Selecione o código e copie.');
    }
    recado('Código copiado');
  };
  return html`<${Janela} titulo="Código da filial" fechar=${fechar} pe=${html`<${Acao} classe="grande largo" fazer=${copiar}><${Icone} nome="copia" t="1.15" />Copiar o código<//>`}>
    <ol style="margin:0;padding-left:1.4rem;display:grid;gap:.5rem"><li>Copie o código e mande só para quem cuida da filial.</li><li>No computador principal da filial, abra <b>Ajustes</b>, <b>Matriz e filiais</b>, escolha <b>É uma filial</b> e salve.</li><li>Cole o código e toque em <b>Ligar na matriz</b>.</li></ol>
    <label class="campo">Código<textarea class="lojas-codigo" readonly rows="4" style="word-break:break-all;font-family:monospace">${c.codigo}</textarea></label>
    <p class="aviso">Ele aparece só agora e funciona como uma senha. Se perder, gere outro.</p>
    ${!c.internet && html`<p class="aviso">O uso pela internet está desligado. Este código só funciona se a filial estiver na mesma rede deste computador.</p>`}<//>`;
}

// ---------- Na filial ----------
function DaFilial({ m, pronto }) {
  const [codigo, mudar] = useState(''), [erro, porErro] = useState(''), [saindo, sair] = useState(false);
  const ligar = async () => { porErro(''); try { await api('/matriz', { codigo }); mudar(''); await pronto(); recado('Ligada na matriz'); } catch (e) { porErro(e.message); } };
  if (!m.ligada) return html`<div class="cartao coluna"><h3>Ligar na matriz</h3><p>Na matriz, o Admin abre <b>Matriz e filiais</b> e cria esta filial. Cole aqui o código que aparecer lá.</p>
    <label class="campo">Código da matriz<textarea rows="4" value=${codigo} onInput=${(e) => mudar(e.target.value)} autocomplete="off" spellcheck=${false} style="word-break:break-all;font-family:monospace"></textarea></label>
    ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} disabled=${!codigo.trim()} fazer=${ligar}>Ligar na matriz<//></div>`;
  return html`<div class="cartao coluna"><h3>Ligada na matriz</h3><p><span class=${'etiqueta ' + (m.erro ? 'amarela' : 'verde')}>${m.erro ? 'Tentando de novo' : 'Ligada'}</span> <b>${m.nome}</b></p>
    ${m.erro ? html`<p class="aviso erro">${m.erro}</p>` : html`<p class="suave">Último envio: ${m.em ? dataHora(m.em) : 'em instantes'}. O programa manda sozinho a cada 3 minutos.</p>`}
    ${m.cardapio && html`<p>O cardápio vem da matriz. ${m.preco_proprio ? 'Os preços são desta loja.' : 'Os preços são os da matriz.'}</p>`}
    <div class="linha quebra"><${Acao} classe="claro" fazer=${async () => { const r = await api('/matriz/agora', {}); await pronto(); if (r.erro) throw new Error(r.erro); recado('Enviado'); }}>Enviar agora<//><button type="button" class="botao claro" onClick=${() => sair(true)}>Desligar da matriz</button></div>
    ${saindo && html`<${Confirmar} titulo="Desligar da matriz?" texto="A matriz para de ver as vendas desta loja. O cardápio continua aqui e você passa a mudar tudo nele." botao="Desligar" fechar=${() => sair(false)} fazer=${async () => { await api('/matriz', null, 'DELETE'); await pronto(); recado('Desligada'); }} />`}</div>`;
}
