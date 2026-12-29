// =====================================================================
// IMPRIMIR NO PRÓPRIO APARELHO ANDROID
// O aplicativo Android cria "window.ImpressoraAndroid", que conversa com a
// impressora Bluetooth. No computador isso não existe e nada aparece aqui.
// =====================================================================
import { html, useState, api, Acao } from '/base.js';
import { Icone } from '/icones.js';

const ponte = () => window.ImpressoraAndroid;

export function BotaoImprimirAqui({ vendaId }) {
  const [aviso, mudarAviso] = useState(null); // { texto, erro }
  const [escolher, mudarEscolher] = useState(false);
  if (!ponte()) return null;

  const imprimir = async () => {
    mudarAviso(null);
    try {
      if (!ponte().escolhida()) { mudarEscolher(true); return; }
      const { dados } = await api(`/vendas/${vendaId}/cupom?largura=58`);
      const erro = ponte().imprimir(dados); // devolve '' quando deu certo
      mudarAviso(erro ? { texto: erro, erro: true } : { texto: 'Papel enviado para a impressora.' });
      if (erro) mudarEscolher(true);
    } catch (e) { mudarAviso({ texto: e.message || 'Não deu para imprimir.', erro: true }); }
  };
  return html`<div class="coluna">
    <${Acao} classe="claro largo" fazer=${imprimir}><${Icone} nome="impressora" t="1.15" />Imprimir neste aparelho<//>
    ${aviso && html`<p class=${'aviso' + (aviso.erro ? ' erro' : '')} role=${aviso.erro ? 'alert' : 'status'}>${aviso.texto}</p>`}
    ${escolher && html`<${ConfigurarImpressoraAqui} />`}
  </div>`;
}

// Lista as impressoras Bluetooth já pareadas com o aparelho
function lerImpressoras() {
  try { return { lista: JSON.parse(ponte().listar()) || [], atual: ponte().escolhida() || '', erro: '' }; }
  catch { return { lista: [], atual: '', erro: 'Não deu para procurar. Ligue o Bluetooth do aparelho e tente de novo.' }; }
}
export function ConfigurarImpressoraAqui() {
  const [dados, mudar] = useState(() => ponte() && lerImpressoras());
  if (!ponte()) return null;
  return html`<section class="cartao coluna" aria-label="Impressora deste aparelho">
    <h2 class="linha" style="gap:.5rem"><${Icone} nome="impressora" />Impressora deste aparelho</h2>
    ${dados.erro ? html`<p class="aviso erro" role="alert">${dados.erro}</p>`
      : !dados.lista.length ? html`<p>Nenhuma impressora encontrada. Conecte a impressora no Bluetooth do aparelho e toque em Procurar.</p>`
        : html`<p class="suave">Toque na impressora que você usa.</p>`}
    ${dados.lista.map((i) => html`<button type="button" class="escolha" key=${i.endereco} aria-pressed=${i.endereco === dados.atual}
      onClick=${() => { ponte().escolher(i.endereco); mudar(lerImpressoras()); }}>${i.nome || i.endereco}${i.endereco === dados.atual ? ' (em uso)' : ''}</button>`)}
    <button type="button" class="botao claro" onClick=${() => mudar(lerImpressoras())}><${Icone} nome="busca" t="1.15" />Procurar</button>
  </section>`;
}
