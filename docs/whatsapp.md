# WhatsApp: ofertas com dia e hora marcados

Fica em **Ajustes > WhatsApp** (gestor e Admin), no computador principal. Não precisa instalar mais nada.

## Como funciona

- `electron/whatsapp.js` abre o WhatsApp Web numa janela escondida e põe nela a **WA-JS**, a peça do [WPPConnect](https://github.com/wppconnect-team/wa-js) que roda dentro da página. O Chromium é o do próprio programa.
- `servidor/whatsapp.js` decide o que mandar, para quem e quando. Tudo fica no banco do programa: `zap_envios` (o que foi marcado) e `zap_mensagens` (o que aconteceu com cada cliente).
- A ligação com o celular fica na pasta de dados do programa e não vai na cópia de segurança. Num computador novo, é preciso ler o código de novo.

## Riscos

Não é a ferramenta oficial da Meta. As [regras do WhatsApp](https://www.whatsapp.com/legal/messaging-guidelines) citam programa não oficial e envio em massa como motivo de suspensão. As regras abaixo diminuem o incômodo para o cliente, mas **não garantem** que o número não será bloqueado. Por isso a tela pede um número só para as ofertas.

O WhatsApp também muda a página de tempos em tempos. Se o código não aparecer mais, atualize a `@wppconnect/wa-js` no `package.json` e publique uma versão.

## Regras dos envios

| Regra | Valor |
|---|---|
| Quem recebe | Só cliente com **ofertas** autorizadas, conferido de novo na hora de mandar |
| Por cliente | No máximo uma oferta por dia |
| Horário | Marca entre 08:00 e 20:00; a fila anda até as 21:00 |
| Ritmo | Uma mensagem a cada 30 segundos, até 200 por dia |
| Computador desligado na hora | Sai se voltar em até 3 horas; depois não sai, e a tela avisa |
| Resposta NÃO, parar, pare ou sair | Em até 7 dias depois da oferta, tira o cliente da lista |
| Três erros seguidos | O envio para sozinho |
| Dúvida se a mensagem saiu | Não manda de novo |

## Dados pessoais

Da conversa, só saem da página do WhatsApp as respostas de até 20 letras, para reconhecer o NÃO, e elas não são guardadas. O histórico dos envios é apagado depois de 90 dias, e some junto quando o cliente é apagado.

## Testar

`testes/whatsapp.test.js` confere as regras e a tela. `testes/whatsapp-programa.test.js` abre o programa com uma página de mentira (`WHATSAPP_TESTE`, que só vale fora da instalação) e confere que a WA-JS entra na página. Nenhum dos dois prova que o WhatsApp de verdade aceita: isso se confere com um número real.
