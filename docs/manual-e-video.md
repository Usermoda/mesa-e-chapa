# Manual e vídeo

O manual aparece no menu ao lado (tecla **F12**) e pode ser baixado em PDF, junto com o vídeo. Cada pessoa vê os assuntos do que ela pode fazer.

| Arquivo | O que é |
|---|---|
| `telas/manual/assuntos.js` | Os textos. As regras para escrever estão no começo |
| `telas/paginas/manual.js` | A tela |
| `telas/manual/fotos/`, `manual.pdf`, `video.mp4` | Gerados. Não edite à mão |
| `build/manual.js` | Tira as fotos, com os números 1, 2, 3, e monta o PDF |
| `build/video/` | Cenas, narração e gravação do vídeo |
| `build/dados-exemplo.js` | Dados inventados das fotos e do vídeo |

## Mudou uma tela?
1. Acerte o texto em `assuntos.js`. O teste `tela-manual.test.js` avisa se um botão citado não existe mais.
2. Rode `npm run manual`. Precisa do Chrome.

## Refazer o vídeo
Precisa do Chrome, do [ffmpeg](https://ffmpeg.org) e do Python com `pip install kokoro-onnx soundfile`. Baixe `kokoro-v1.0.onnx` e `voices-v1.0.bin` na [página do kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0).

```
node build/video/gravar.js falas falas.json
mkdir audios
python build/video/narrar.py falas.json audios kokoro-v1.0.onnx voices-v1.0.bin
node build/video/gravar.js gravar audios telas/manual/video.mp4
```

As falas e o que acontece em cada cena estão em `build/video/cenas.js`. Para refazer só a cena 3, acrescente `3` no fim do último comando.
