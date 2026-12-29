package br.com.mesaechapa.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.pm.PackageManager;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;

/**
 * Janela da câmera. É uma página que vem dentro do próprio aplicativo (pasta assets), separada da tela do restaurante:
 * o navegador interno só libera a câmera em endereço https, e na rede do restaurante o endereço é http.
 * Nada sai do aparelho: a página não acessa a internet, e a imagem não é guardada.
 */
final class Camera {
    static final int PEDIDO_CAMERA = 2;
    private static final String ORIGEM = "https://leitor.mesaechapa.invalid"; // não existe na internet: tudo é respondido aqui

    interface Ouvinte { void leu(String texto); void pronto(); void falhou(String motivo); }

    private final Activity tela;
    private final Ouvinte ouvinte;
    private final WebView visao;
    private boolean aberta = true;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    Camera(Activity tela, Ouvinte ouvinte) {
        this.tela = tela;
        this.ouvinte = ouvinte;
        visao = new WebView(tela);
        visao.getSettings().setJavaScriptEnabled(true);
        visao.getSettings().setAllowFileAccess(false);
        visao.getSettings().setAllowContentAccess(false);
        visao.getSettings().setMediaPlaybackRequiresUserGesture(false);
        visao.setBackgroundColor(0xFF000000);
        visao.addJavascriptInterface(new Ponte(), "Leitor");
        visao.setWebViewClient(new Arquivos());
        visao.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onPermissionRequest(PermissionRequest pedido) {
                boolean so = pedido.getResources().length == 1 && PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(pedido.getResources()[0]);
                if (so && pedido.getOrigin().toString().startsWith(ORIGEM)) pedido.grant(pedido.getResources()); else pedido.deny();
            }
        });
    }

    View visao() { return visao; }

    void abrir() {
        if (tela.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) carregar();
        else tela.requestPermissions(new String[] { Manifest.permission.CAMERA }, PEDIDO_CAMERA);
    }

    void permissaoRespondida() {
        if (tela.checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) carregar();
        else ouvinte.falhou("O aplicativo não tem permissão para usar a câmera. Libere em Configurações do Android, Aplicativos.");
    }

    /** O aplicativo ficou escondido e voltou: o Android pode ter desligado a câmera, então começa de novo. */
    void voltou() { if (visao.getUrl() != null) carregar(); }

    void mostrar(String texto, boolean certo) {
        visao.evaluateJavascript("window.mostrar && mostrar(" + JSONObject.quote(texto) + "," + certo + ")", null);
    }

    void fechar() { aberta = false; visao.destroy(); }

    private void carregar() { if (aberta) visao.loadUrl(ORIGEM + "/leitor.html"); }

    private final class Ponte {
        @JavascriptInterface public void leu(String texto) { tela.runOnUiThread(() -> { if (aberta) ouvinte.leu(texto); }); }
        @JavascriptInterface public void pronto() { tela.runOnUiThread(() -> { if (aberta) ouvinte.pronto(); }); }
        @JavascriptInterface public void falhou() { tela.runOnUiThread(() -> { if (aberta) ouvinte.falhou("Não consegui abrir a câmera. Digite o número do pedido."); }); }
    }

    /** Só entrega os arquivos do leitor. Qualquer outro endereço responde vazio. */
    private final class Arquivos extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest pedido) { return true; }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest pedido) {
            String nome = Regras.arquivoDoLeitor(pedido.getUrl().toString(), ORIGEM);
            if (nome != null) {
                try { return new WebResourceResponse(Copia.tipo(nome), "utf-8", tela.getAssets().open(nome)); } catch (IOException e) { /* responde vazio */ }
            }
            return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
        }
    }
}
