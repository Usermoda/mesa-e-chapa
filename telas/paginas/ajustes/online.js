// AJUSTES > CARDÁPIO ONLINE: a página onde o cliente faz o pedido de casa
import { html, useState, useDados, api, recado, centavos, paraCampo, Acao, Campo, CampoFormato, CampoDinheiro, Confirmar, Espera } from '/base.js';
import { Icone } from '/icones.js';
import { AvisoNesteAparelho } from '/pedido-novo.js';
import { Parte, Salvar, Liga, apiSemPressa } from '/paginas/ajustes/comum.js';
import { Divulgar, CardapioPdf } from '/paginas/ajustes/divulgar.js';

const ESTILO = `
.on-fio { width: 100%; border: 0; border-top: 1px solid var(--fio); margin: .3rem 0; }
.on-dia { display: grid; grid-template-columns: 6.6rem minmax(0, 1fr); gap: .3rem .6rem; align-items: center; border-top: 1px solid var(--fio); padding: .55rem 0; } .on-dia:first-of-type { border-top: 0; }
.on-abre { display: flex; align-items: center; gap: .55rem; font-weight: 650; min-height: 2.75rem; cursor: pointer; } .on-abre input { width: 1.4rem; height: 1.4rem; margin: 0; accent-color: var(--cor); flex: none; }
.on-horas { display: flex; flex-direction: column; gap: .4rem; min-width: 0; } .on-hora { display: flex; align-items: center; gap: .35rem; } .on-hora input { font: inherit; min-height: 2.75rem; width: 5rem; min-width: 0; flex: 0 1 5rem; text-align: center; padding: .3rem .3rem; border: 1.5px solid var(--campo); border-radius: 10px; background: #FFF; color: var(--texto); } .on-hora .botao { width: 2.6rem; min-height: 2.6rem; padding: 0; flex: none; }
@media (max-width: 430px) { .on-dia { grid-template-columns: minmax(0, 1fr); } }`;

// O que falta no cadastro da loja e o cliente precisa ver no fim do cardápio
const faltaDaLoja = (c) => [['CNPJ', c.cnpj], ['razão social', c.razao_social], ['endereço', c.origem_rua && c.origem_numero && c.loja_cidade], ['telefone', c.loja_telefone]].filter(([, v]) => !v).map(([n]) => n);

export function CardapioOnline({ a }) {
  const falta = faltaDaLoja(a.cfg);
  const { dados, erro, recarregar } = useDados('/cardapio-online');
  const salvo = paraCampo(Number(a.cfg.online_minimo));
  const converter = { online_minimo: (t) => { const c = t.trim() ? centavos(t) : 0; if (c === null) throw new Error('Pedido mínimo: digite um valor, como 20,00.'); return c; } };
  const texto = (k) => ({ valor: a.valor(k), mudar: (v) => a.mudar(k, v) });
  if (!dados) return html`<${Parte} a=${a}><${Espera} erro=${erro} /><//>`;
  return html`<${Parte} a=${a} pe=${html`<${Salvar} a=${a} converter=${converter} />`}><style>${ESTILO}</style>
    ${dados.problema && html`<p class="aviso erro" role="alert">${dados.problema}</p>`}
    <div class="aj-blocos">
      <div class="cartao coluna aj-ligas"><h3>Receber pedidos pela internet</h3>
        <${Liga} a=${a} chave="online_ligado" nome="Cardápio online ligado" ajuda="O cliente escolhe, pede de casa e paga na entrega." />
        <${Liga} a=${a} chave="online_aceitar" nome="Aceitar sozinho" ajuda="Sim: a comanda sai na cozinha na hora. Não: aparece um aviso na tela para alguém aceitar." />
        <${Liga} a=${a} chave="online_buscar" nome="Deixar o cliente buscar" ajuda="Ele pede pela internet e busca no restaurante, sem taxa." />
        <${Liga} a=${a} chave="online_som" nome="Tocar um som quando chega pedido" ajuda="Toca até alguém responder. Vale também para o iFood e a 99Food." />
        <${AvisoNesteAparelho} /></div>
      <${Endereco} a=${a} dados=${dados} recarregar=${recarregar} />
      <${Divulgar} a=${a} dados=${dados} copiar=${copiar} />
      <${CardapioPdf} nome=${a.cfg.nome_restaurante} />
      <${Horario} a=${a} />
      <div class="cartao coluna"><h3>O que o cliente vê</h3>
        <div class="aj-dois"><${Campo} nome="Entrega em (minutos)" placeholder="40 a 60" maxlength="12" ...${texto('online_prazo')} /><${Campo} nome="Para buscar em (minutos)" placeholder="20 a 30" maxlength="12" ...${texto('online_prazo_buscar')} /></div>
        <${CampoDinheiro} nome="Pedido mínimo para entregar (R$)" ajuda="Sem contar a taxa. Coloque 0 para não ter mínimo." valor=${a.valor('online_minimo', salvo)} mudar=${(v) => a.mudar('online_minimo', v, salvo)} />
        <${CampoFormato} formato="telefone" nome="WhatsApp do restaurante" ajuda="O cliente toca e fala com você. Pode deixar vazio." ...${texto('online_whatsapp')} />
        <p class="suave">Os bairros e as taxas são os de Ajustes > Bairros e taxas. Para esconder um produto ou escrever a descrição dele, vá em Ajustes > Cardápio.</p>
        <p class="suave">O CNPJ, o endereço e o telefone da loja aparecem no fim do cardápio, porque a lei pede em venda pela internet.</p>
        ${falta.length > 0 && html`<p class="aviso">Falta preencher: ${falta.join(', ')}. Vá em <a href="#ajustes/loja">Ajustes > Cadastro da loja</a>.</p>`}</div>
    </div><//>`;
}

// ---------- Horário da semana ----------
const DIAS = [[1, 'Segunda'], [2, 'Terça'], [3, 'Quarta'], [4, 'Quinta'], [5, 'Sexta'], [6, 'Sábado'], [0, 'Domingo']]; // [número do dia, nome]
// A pessoa digita 1830 e aparece 18:30. Escrevemos no campo na hora para o texto não ficar diferente do guardado
const comPontos = (e) => { const n = e.target.value.replace(/\D/g, '').slice(0, 4), t = n.length > 2 ? `${n.slice(0, 2)}:${n.slice(2)}` : n; e.target.value = t; return t; };
function Horario({ a }) {
  let semana; try { semana = JSON.parse(a.valor('online_horarios')); } catch { semana = [[], [], [], [], [], [], []]; } // vazio = ainda não preencheu
  const por = (dia, lista) => a.mudar('online_horarios', JSON.stringify(semana.map((x, d) => (d === dia ? lista : x))));
  const hora = (dia, i, k, v) => por(dia, semana[dia].map((p, j) => (j === i ? p.map((h, n) => (n === k ? v : h)) : p)));
  const primeiro = DIAS.find(([d]) => semana[d].length), modelo = primeiro ? semana[primeiro[0]] : [['18:00', '23:00']];
  return html`<div class="cartao"><h3>Horário de atendimento</h3><p class="suave">Fora dele o cliente vê o cardápio, mas não consegue pedir.</p>
    ${DIAS.map(([d, nome]) => html`<div key=${d} class="on-dia" role="group" aria-label=${nome}>
      <label class="on-abre"><input type="checkbox" checked=${semana[d].length > 0} onChange=${(e) => por(d, e.target.checked ? modelo : [])} />${nome}</label>
      <div class="on-horas">${!semana[d].length ? html`<span class="suave">Fechado</span>` : semana[d].map((p, i) => html`<div key=${i} class="on-hora">
        <input type="text" inputmode="numeric" maxlength="5" placeholder="18:00" autocomplete="off" aria-label=${`${nome}, abre`} value=${p[0]} onInput=${(e) => hora(d, i, 0, comPontos(e))} />às<input type="text" inputmode="numeric" maxlength="5" placeholder="18:00" autocomplete="off" aria-label=${`${nome}, fecha`} value=${p[1]} onInput=${(e) => hora(d, i, 1, comPontos(e))} />
        ${i ? html`<button type="button" class="botao claro" aria-label=${`Tirar o segundo horário de ${nome}`} onClick=${() => por(d, [semana[d][0]])}><${Icone} nome="lixo" t="1" /></button>`
          : semana[d].length < 2 && html`<button type="button" class="botao claro" aria-label=${`Mais um horário em ${nome}`} title="Mais um horário no mesmo dia" onClick=${() => por(d, [p, ['', '']])}><${Icone} nome="mais" t="1" /></button>`}</div>`)}</div></div>`)}
    <button type="button" class="botao claro largo" style="margin-top:.6rem" onClick=${() => a.mudar('online_horarios', JSON.stringify(semana.map(() => modelo)))}>${primeiro ? `Usar o horário de ${primeiro[1].toLowerCase()} todos os dias` : 'Abrir todos os dias das 18:00 às 23:00'}</button></div>`;
}

const copiar = async (t) => { try { await navigator.clipboard.writeText(t); recado('Copiado'); } catch { recado('Não consegui copiar. Selecione o texto e copie.', true); } };

// ---------- Endereço que o cliente abre ----------
// O servidor só aceita depois de provar que o endereço chega no cardápio online, e não nas telas internas
function Endereco({ a, dados, recarregar }) {
  const [endereco, mudar] = useState(''), [erro, porErro] = useState(''), [pergunta, perguntar] = useState(false), [reserva, mostrar] = useState('');
  const ligar = async () => { porErro(''); try { await api('/cardapio-online/endereco', { endereco }); await recarregar(); mudar(''); recado('Pronto. O cardápio já abre pela internet.'); } catch (e) { porErro(e.message); } };
  const admin = a.eu.papel === 'admin';
  return html`<div class="cartao coluna"><h3>Endereço para os clientes</h3>
    <p><b>Pela internet.</b> É o que você divulga: abre em qualquer lugar.</p>
    ${dados.endereco ? html`<div class="linha quebra" style="gap:1rem;align-items:flex-start"><img src=${dados.qr} alt="Código do cardápio online" style="width:min(100%,9rem);border:1px solid var(--fio);border-radius:var(--raio)" />
        <div class="cresce coluna" style="flex-basis:12rem;gap:.6rem"><div class="forte" style="overflow-wrap:anywhere">${dados.endereco}</div>
          <button type="button" class="botao claro" onClick=${() => copiar(dados.endereco)}><${Icone} nome="copia" t="1.05" />Copiar o endereço</button></div></div>
        ${admin && html`<details><summary class="aj-resumo">Quando o computador está desligado</summary><div class="coluna" style="padding-top:.5rem"><p>Quem abre pela primeira vez vê um erro do Cloudflare. Para mostrar o seu horário no lugar do erro, cole este código num Worker da sua conta do Cloudflare. Se mudar o horário, cole de novo.</p>
          <${Acao} classe="claro" fazer=${async () => mostrar((await api('/cardapio-online/reserva')).codigo)}>Mostrar o código<//>${reserva && html`<label class="campo">Código da página reserva<textarea readonly rows="5" style="font-family:monospace;font-size:.8rem" value=${reserva}></textarea></label><button type="button" class="botao claro" onClick=${() => copiar(reserva)}>Copiar o código</button>`}</div></details>
          <button type="button" class="botao claro" onClick=${() => perguntar(true)}>Desligar o endereço</button>`}`
      : admin ? html`<p>No túnel do Cloudflare deste computador, crie outro endereço e aponte para:</p><p class="forte" style="overflow-wrap:anywhere">http://localhost:${dados.porta}</p>
        <${Campo} nome="Endereço criado" placeholder="https://cardapio.seurestaurante.com.br" valor=${endereco} mudar=${mudar} inputmode="url" autocomplete="off" autocapitalize="none" spellcheck=${false} maxlength="200" />
        ${erro && html`<p class="aviso erro" role="alert">${erro}</p>`}<${Acao} disabled=${!endereco.trim()} fazer=${ligar}>Testar e ligar<//>`
      : html`<p>Ainda não há endereço. Peça ao Admin para ligar.</p>`}
    <hr class="on-fio" /><p><b>Pelo Wi-Fi do restaurante.</b> Serve para testar no celular e para quem está na loja. Fora daqui não abre.</p>
    ${!dados.rede.length ? html`<p class="aviso">Este computador está sem rede. Ligue no Wi-Fi ou no cabo e abra esta tela de novo.</p>` : html`<p class="forte" style="overflow-wrap:anywhere">${dados.rede[0]}</p>
      <details><summary class="aj-resumo">Abrir no celular</summary><div class="coluna" style="padding-top:.5rem"><img src=${dados.qr_rede} alt="Código para abrir pelo Wi-Fi" style="width:min(100%,9rem);border:1px solid var(--fio);border-radius:var(--raio)" /><p>Ligue o celular no mesmo Wi-Fi e aponte a câmera.</p>
        ${dados.rede.length > 1 && html`<p class="suave" style="overflow-wrap:anywhere">Não abriu? Tente ${dados.rede.slice(1).join(' ou ')}</p>`}
        ${admin && html`<p>Se ainda não abrir, o Windows pode estar bloqueando. Toque no botão e responda <b>Sim</b> na janela que aparece no computador.</p><${Acao} classe="claro" fazer=${async () => { await apiSemPressa('/celulares/liberar', {}); recado('Liberado. Tente abrir no celular.'); }}>Liberar no Windows<//>`}</div></details>`}
    ${pergunta && html`<${Confirmar} titulo="Desligar o endereço?" texto="Os clientes deixam de abrir o cardápio agora. Os pedidos que já chegaram continuam em Entregas." botao="Desligar" fechar=${() => perguntar(false)} fazer=${async () => { await api('/cardapio-online/endereco', null, 'DELETE'); await recarregar(); recado('Desligado'); }} />`}</div>`;
}
