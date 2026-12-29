# Transforma as falas do vídeo em áudio, com a voz feminina "pf_dora" do Kokoro (licença Apache 2.0).
#   python build/video/narrar.py falas.json pasta_dos_audios kokoro-v1.0.onnx voices-v1.0.bin
# falas.json é uma lista de textos. Sai um arquivo 00.wav, 01.wav... para cada um.
import json
import sys
import soundfile
from kokoro_onnx import Kokoro

falas, pasta, modelo, vozes = sys.argv[1:5]
voz = Kokoro(modelo, vozes)
with open(falas, encoding="utf-8") as arquivo:
    for i, texto in enumerate(json.load(arquivo)):
        som, taxa = voz.create(texto, voice="pf_dora", speed=0.88, lang="pt-br")
        soundfile.write(f"{pasta}/{i:02d}.wav", som, taxa)
        print(f"{i:02d} {len(som) / taxa:.1f}s", flush=True)
