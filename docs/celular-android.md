# Aplicativo Android

O aplicativo abre o Mesa e Chapa no celular, no tablet ou no aparelho de venda. Ele não funciona sozinho: o computador do caixa precisa estar ligado, com o programa aberto, no mesmo Wi-Fi. Funciona do Android 7 em diante.

## Instalar

1. No computador do caixa, abra **Ajustes > Celulares**. Aponte a câmera do celular para o código e toque em **Baixar no celular**. O APK vem junto com o programa, não precisa de internet.
2. Abra o arquivo. O Android vai pedir para permitir a instalação: aceite.
3. Volte na página e toque em **Já instalei, abrir agora**: o aplicativo abre já vinculado ao computador. Se preferir, abra o Mesa e Chapa e toque em **Procurar o caixa**. Se não achar, digite o endereço que aparece no computador do caixa.

Para trocar o endereço depois, aperte **voltar** até aparecer a pergunta e toque em **Trocar endereço**.

Se aparecer **Falta uma atualização**, atualize o "Android System WebView" na Play Store. No Android 7, 8 e 9, atualize também o Google Chrome.

## Impressora Bluetooth

1. Pareie a impressora nos ajustes do Android.
2. No Mesa e Chapa, escolha a impressora. No Android 12 ou mais novo, permita "Dispositivos por perto".

Muitos aparelhos com impressora embutida (Sunmi e parecidos) mostram essa impressora como um Bluetooth chamado "InnerPrinter". Nesses, o caminho é o mesmo. **Teste em cada modelo antes de vender:** nem todo aparelho funciona assim. Confira acentos, largura do papel e o corte.

## Maquininhas de cartão

- Maquininhas de operadora (PagBank, Mercado Pago, Stone, Cielo) podem não aceitar aplicativo de fora sem parceria ou homologação. Confirme com a operadora antes de prometer ao cliente.
- O pagamento no cartão **não é integrado**: a pessoa digita o valor na maquininha e depois marca no Mesa e Chapa que foi pago.

## Criar a sua chave de assinatura (uma vez só)

O Android só atualiza um aplicativo se a versão nova tiver a mesma assinatura. Sem a sua chave, o GitHub gera o `Mesa-e-Chapa-teste.apk`, que serve só para testar. Cada APK de teste tem uma assinatura diferente: desinstale o anterior antes de instalar outro.

Faça no seu computador, com o [Java (JDK)](https://adoptium.net) instalado. No PowerShell, em uma pasta **fora** do projeto:

```powershell
keytool -genkeypair -storetype PKCS12 -keystore mesa-e-chapa.p12 -alias mesaechapa -keyalg RSA -keysize 4096 -validity 10000
[Convert]::ToBase64String([IO.File]::ReadAllBytes("$PWD\mesa-e-chapa.p12")) | Set-Clipboard
```

O primeiro comando pede uma senha e cria a chave. O segundo copia a chave como texto. O nome `mesaechapa` precisa ser esse mesmo.

No GitHub, abra **Settings > Secrets and variables > Actions > New repository secret** e crie dois segredos:

| Nome | Valor |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | o texto copiado |
| `ANDROID_KEYSTORE_SENHA` | a senha da chave |

A próxima versão sai como `Mesa-e-Chapa.apk`.

**Guarde o arquivo `.p12` e a senha em dois lugares seguros.** Se perder a chave, não dá mais para atualizar o aplicativo: cada cliente teria que desinstalar e instalar de novo. O GitHub não devolve um segredo guardado. Nunca coloque a chave no projeto nem envie a ninguém.

## Lançar uma versão

O número vem do `package.json`. A mesma tag `v...` que publica o instalador do Windows também anexa o APK na Release.
