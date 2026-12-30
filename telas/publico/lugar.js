// =====================================================================
// DE QUAL RESTAURANTE É O CARDÁPIO
// Na página da internet não há dúvida: é o do próprio endereço, e tudo aqui não muda nada.
// O aplicativo das lojas usa as mesmas telas, mas troca este arquivo por outro, que
// guarda qual restaurante o cliente escolheu: aplicativo-cliente/telas/lugar.js
// =====================================================================
export const noApp = false;
export const endereco = (caminho) => caminho;  // para onde vai cada pergunta
export const chaveDe = (chave) => chave;       // nome do que fica guardado no celular
export const cabecalhos = () => ({});          // como o restaurante reconhece este celular (aqui, por cookie)
export const receber = (resposta) => resposta; // passa por aqui tudo o que o restaurante responde
export const limpar = () => { localStorage.clear(); sessionStorage.clear(); };
export const trocar = () => {};
export const nomeDaLoja = () => '';            // só no aplicativo: qual das lojas do mesmo dono está aberta
