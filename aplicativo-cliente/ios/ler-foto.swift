// Escreve o texto que aparece numa foto. O GitHub usa para conferir se o aplicativo abriu na tela certa.
// Uso: swift ler-foto.swift foto.png
import Foundation
import Vision

let pedido = VNRecognizeTextRequest()
pedido.recognitionLanguages = ["pt-BR"]
try VNImageRequestHandler(url: URL(fileURLWithPath: CommandLine.arguments[1])).perform([pedido])
for linha in pedido.results ?? [] { print(linha.topCandidates(1).first?.string ?? "") }
