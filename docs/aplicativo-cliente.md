# Aplicativo do cliente (Android e iPhone)

Um aplicativo só, **Mesa e Chapa**, para todos os restaurantes. O cliente abre o restaurante pelo código do cartaz ou digitando o endereço, e pede pelas mesmas telas do [cardápio online](cardapio-online.md). O aplicativo da equipe é outro: veja [celular-android.md](celular-android.md).

> Situação: monta e abre num Android e num iPhone de mentira, no GitHub. Ainda não foi testado num celular de verdade nem enviado para as lojas.

## O caminho do cliente
```
 Ler o código ──► o dono tem uma loja só?  ──sim──► cardápio
                        │ não
                        ▼
                  Qual loja? ──► indica a mais perto ──► cardápio da loja escolhida
```

## Dono com mais de uma loja
Funciona como franquia: na lista aparece **uma marca só**, e o aplicativo indica a loja.

1. O cliente toca em **Usar a minha localização** ou digita a rua e o número.
2. O aplicativo pergunta a **todas as lojas** ao mesmo tempo. Cada uma responde se está aberta, se entrega ali, a taxa e a distância, com o mapa e os bairros dela.
3. A ordem é: aberta que entrega ali, aberta sem certeza, fechada, não entrega, sem resposta. Entre iguais, a mais perto vem primeiro.
4. O cliente pode escolher outra, e trocar depois pelo botão no alto do cardápio.

| Como procura | O que ele sabe |
|---|---|
| Rua e número | Se entrega, a taxa e a distância. O endereço já vai preenchido no pedido |
| Localização | Só a distância. A posição é aproximada e não sai do celular |

A distância é em linha reta, como na taxa por quilômetro.

**Para uma loja aparecer:** ela precisa estar ligada na matriz ([filiais.md](filiais.md)), ter o **próprio** endereço de cardápio online ligado, o mapa da cidade baixado e o endereço da loja preenchido. A lista muda até 3 minutos depois. Todas as lojas precisam da versão 0.9.5 ou mais nova.

## O que falta
- **Lista de restaurantes dentro do aplicativo** e **avisos com o aplicativo fechado**: dependem de um serviço na internet e das contas do dono. Por enquanto a página do pedido muda sozinha enquanto está aberta.
- Contas nas lojas, chave de assinatura e as páginas da loja (textos, fotos, privacidade).

## Montar
O GitHub monta a cada mudança: **Actions > Aplicativo do cliente > Artifacts**.

| Arquivo | Para que serve |
|---|---|
| `Cardapio-teste.apk` | Instalar num Android para testar |
| `Cardapio-sem-assinatura.aab` | Só mostra que o arquivo da loja monta. A Play Store não aceita |
| `Cardapio-Play-Store.aab` | O que vai para a Play Store. Sai depois de cadastrar a chave |

No computador, com Node 24: `cd aplicativo-cliente`, `npm ci`, `npm run montar`. Depois `npx cap open android` ou, num Mac, `npx cap open ios`.

**Número da versão:** fica em `aplicativo-cliente/package.json`, separado do programa. Precisa subir a cada envio.

**Chave do Android:** é outra, só deste aplicativo, com o nome `mesaechapa` dentro do arquivo. Crie como em [celular-android.md](celular-android.md) e cadastre nos segredos do GitHub como `CARDAPIO_CHAVE_BASE64` e `CARDAPIO_CHAVE_SENHA`. Ela nunca entra no repositório.

**Nome interno:** `br.com.mesaechapa.cardapio`. Depois de publicado, não muda nunca mais.

## Segurança
- Só as telas de dentro do aplicativo rodam. Dos restaurantes vêm apenas dados e fotos, sempre por `https`.
- O restaurante só aceita outro endereço falando com ele se for o do aplicativo, e só na porta dos clientes.
- O celular é reconhecido por um código sorteado, guardado por restaurante, no lugar do cookie.
- Permissões: internet, câmera, lugar aproximado e vibrar (usado pelo leitor de código). O GitHub recusa a montagem se aparecer outra.
- Nada vai para a cópia na nuvem do Android.

## Onde está no código
| Arquivo | O que faz |
|---|---|
| `aplicativo-cliente/telas/inicio.js` | Primeira tela: a lista, o leitor e o endereço |
| `aplicativo-cliente/telas/lojas.js` | Qual loja é a mais perto |
| `aplicativo-cliente/telas/lugar.js` | Guarda os restaurantes e pergunta às lojas. Fica no lugar de `telas/publico/lugar.js` |
| `aplicativo-cliente/telas/celular.js` | Câmera, localização e botão voltar |
| `aplicativo-cliente/montar.js` | Junta essas telas com as de `telas/publico/` |
| `servidor/lojas.js` (`rede`) | A lista de lojas do mesmo dono |
| `servidor/servidor.js` (`atende`) | "Você entrega aqui?" |
| `testes/aplicativo.test.js`, `testes/tela-aplicativo.test.js` | Os testes. Precisam do `npm ci` em `aplicativo-cliente` |
