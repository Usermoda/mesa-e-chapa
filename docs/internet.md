# Usar pela internet

O programa continua no computador do restaurante. O **túnel do Cloudflare** cria um endereço `https://` que chega nele, sem abrir portas no roteador. Se a internet cair, o Wi-Fi do restaurante continua funcionando.

## O que precisa
- Uma conta do Cloudflare e um domínio próprio cadastrado nela.
- O computador do restaurante ligado, com internet. Se a rede tiver bloqueios, ela precisa deixar sair a porta 7844.

## Criar o túnel (uma vez por restaurante)
Os nomes dos botões seguem a [página do Cloudflare](https://developers.cloudflare.com/tunnel/get-started/), consultada em 28/12/2026.

1. No painel do Cloudflare, abra **Networking > Tunnels** e toque em **Create Tunnel**. Dê um nome, como o do restaurante.
2. Escolha **Windows**. No computador do restaurante, instale o `cloudflared` e rode, no Prompt de Comando **como administrador**, o comando que a página mostra. Ele tem uma chave secreta: não mande para ninguém nem guarde em lugar aberto.
3. Abra o túnel e, em **Routes**, toque em **Add route > Published application**.
4. Em **Hostname**, escolha o endereço, como `pedidos.seurestaurante.com.br`. Em **Service URL**, coloque `http://localhost:8090`.

## Ligar no programa
Em **Ajustes > Celulares > Usar pela internet**, o Admin digita o endereço e toca em **Testar e ligar**. O programa só aceita depois de confirmar que o endereço chega neste computador. A partir daí aparecem dois códigos:

| Código | Para quem |
|---|---|
| Pela internet | Motoboy e quem acompanha de fora |
| Pelo Wi-Fi do restaurante | Garçons e caixa. Funciona sem internet |

Um celular que já usa o Wi-Fi não muda sozinho: aponte a câmera para o código novo. O aplicativo Android precisa ser baixado de novo, porque o antigo só aceita endereço da rede local.

## Cardápio para os clientes
Usa o mesmo túnel, com **outro** endereço, que aponta para `http://localhost:8091`. Veja [cardapio-online.md](cardapio-online.md).

## Segurança
- Enquanto está desligado, o programa recusa tudo o que chega pelo túnel.
- Pela internet só entra quem já criou a própria senha. O primeiro acesso é sempre no Wi-Fi.
- Erros de senha na internet contam separado dos do restaurante: alguém de fora não consegue travar o login de quem está trabalhando.
- Pela internet não dá para fazer a primeira configuração, instalar atualização nem desligar o acesso online.
- Não ligue o cache "Cache Everything" nem o Cloudflare Access nesse endereço: o primeiro pode mostrar tela velha e o segundo bloqueia o aplicativo.

## Mais de uma loja
Só a matriz precisa do túnel: as filiais chamam a matriz por ele. Veja [filiais.md](filiais.md).
