package br.com.mesaechapa.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.res.ColorStateList;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Única tela do aplicativo: mostra o sistema do restaurante, ou ajuda a achar o caixa. */
public final class TelaPrincipal extends Activity {
    private static final int VERDE = Color.rgb(11, 107, 69);
    /** As mesmas proteções que o servidor manda (servidor.js), para a tela que vem da cópia. */
    private static final String PROTECAO = "default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
    private static final int TINTA = Color.rgb(28, 33, 30);

    private final ExecutorService fundo = Executors.newCachedThreadPool();
    private SharedPreferences memoria;
    private Impressora impressora;
    private Copia copia;          // arquivos da tela guardados para o motoboy usar na rua
    private volatile boolean usandoCopia; // sem o caixa por perto: a tela vem da cópia
    private FrameLayout raiz;
    private WebView web;          // null quando estamos em uma tela nativa
    private Camera camera;        // janela que lê o código das comandas; null quando está fechada
    private String levar = "";    // número do pedido, quando o motoboy abriu pelo código da comanda
    private int tentativa;        // muda a cada tela: resposta atrasada de uma tela antiga é ignorada
    private boolean voltarAoInicio; // na troca de endereço, voltar cancela e reabre o endereço salvo
    private ConnectivityManager redes;
    private volatile Network wifi; // o Wi-Fi em uso, se houver
    private volatile boolean online; // true = ligado ao endereço da internet (túnel), e não à rede local
    private ConnectivityManager.NetworkCallback vigiaWifi;

    // ---------- Vida do aplicativo ----------

    @Override
    protected void onCreate(Bundle salvo) {
        super.onCreate(salvo);
        memoria = getSharedPreferences("aplicativo", MODE_PRIVATE);
        impressora = new Impressora(this, memoria);
        copia = new Copia(new File(getFilesDir(), "tela"));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        raiz = new FrameLayout(this);
        raiz.setBackgroundColor(VERDE);
        setContentView(raiz);
        if (Build.VERSION.SDK_INT >= 30) {
            // No Android novo o app ocupa a tela toda: afastamos o conteúdo das barras e do teclado
            getWindow().setDecorFitsSystemWindows(false);
            raiz.setOnApplyWindowInsetsListener((v, medidas) -> {
                Insets i = medidas.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::voltar); // 0 = prioridade normal
        }
        usarWifi();

        int versao = versaoNavegador();
        if (versao < Regras.CHROME_MINIMO) mostrarNavegadorAntigo(versao);
        else if (salvo != null || !vincular(getIntent())) comecar();
    }

    @Override
    protected void onNewIntent(Intent pedido) { // o aplicativo já estava aberto
        super.onNewIntent(pedido);
        vincular(pedido);
    }

    /** Veio do botão "Já instalei, abrir agora"? Então liga este aparelho ao computador indicado. */
    private boolean vincular(Intent pedido) {
        Uri link = pedido == null ? null : pedido.getData();
        if (link == null || !link.isHierarchical()) return false;
        String atual = Regras.normalizar(memoria.getString("origem", ""));
        levar = Regras.pedido(link.getQueryParameter("levar"));
        if (!levar.isEmpty() && atual != null) { // já está ligado ao restaurante: fica no mesmo endereço e só marca o pedido
            if (web == null) { conectar(atual); return true; }
            web.evaluateJavascript("location.replace('#levar-" + levar + "')", null);
            levar = "";
            return true;
        }
        String nova = Regras.normalizar(link.getQueryParameter("endereco"));
        if (nova == null) return false; // só aceita endereço da rede do restaurante ou https
        if (nova.equals(atual) && web != null) return true; // já está aberto nele
        // Endereço da internet pergunta sempre: um site qualquer também consegue abrir este link
        if (nova.equals(atual) || (atual == null && !Regras.pelaInternet(nova))) { conectar(nova); return true; }
        // Já usa outro computador: pergunta antes, para nenhum site trocar o endereço escondido
        if (web == null) comecar();
        new AlertDialog.Builder(this)
                .setMessage((atual == null ? "Quer ligar este aplicativo a " : "Este aplicativo já está ligado a outro endereço. Quer trocar para ") + Regras.semProtocolo(nova) + "?\n\nSó aceite se for o endereço do seu restaurante.")
                .setPositiveButton(atual == null ? "Ligar" : "Trocar", (d, q) -> conectar(nova))
                .setNegativeButton("Deixar como está", null)
                .show();
        return true;
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        if (camera != null) camera.voltou();
    }

    @Override
    protected void onPause() {
        if (web != null) {
            web.onPause();
            CookieManager.getInstance().flush(); // guarda quem está usando, para não pedir a senha de novo
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        tentativa++;
        if (vigiaWifi != null) redes.unregisterNetworkCallback(vigiaWifi);
        impressora.encerrar();
        fecharWeb();
        fundo.shutdownNow();
        super.onDestroy();
    }

    @Override
    public void onRequestPermissionsResult(int pedido, String[] permissoes, int[] respostas) {
        super.onRequestPermissionsResult(pedido, permissoes, respostas);
        if (pedido == Impressora.PEDIDO_BLUETOOTH) impressora.permissaoRespondida();
        if (pedido == Camera.PEDIDO_CAMERA && camera != null) camera.permissaoRespondida();
    }

    // Botão voltar até o Android 12. Do 13 em diante vale o registro feito em onCreate.
    @SuppressLint("GestureBackNavigation")
    @Override
    public void onBackPressed() { voltar(); }

    private void voltar() {
        if (camera != null) { fecharCamera(true); return; }
        if (web == null) { if (voltarAoInicio) comecar(); else finish(); return; }
        if (web.canGoBack()) { web.goBack(); return; }
        new AlertDialog.Builder(this)
                .setMessage("Quer sair do Mesa e Chapa?")
                .setPositiveButton("Sair", (d, q) -> finish())
                .setNegativeButton("Ficar", null)
                .setNeutralButton("Trocar endereço", (d, q) -> mostrarProcura(""))
                .show();
    }

    /**
     * Se o Wi-Fi do restaurante estiver sem internet, o Android manda tudo pelo chip e o caixa some.
     * Aqui pedimos para este aplicativo usar sempre o Wi-Fi.
     */
    private void usarWifi() {
        redes = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
        if (redes == null) return;
        vigiaWifi = new ConnectivityManager.NetworkCallback() {
            @Override public void onAvailable(Network rede) { wifi = rede; escolherRede(); }
            @Override public void onLost(Network rede) {
                if (rede.equals(wifi)) wifi = null;
                escolherRede();
            }
        };
        redes.registerNetworkCallback(new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI).build(), vigiaWifi);
    }

    /** Pela rede do restaurante, só o Wi-Fi serve. Pela internet, o Android escolhe a melhor (Wi-Fi ou chip). */
    private void escolherRede() {
        if (redes != null) redes.bindProcessToNetwork(online ? null : wifi);
    }

    // ---------- Conectar ----------

    private void comecar() {
        String origem = Regras.normalizar(memoria.getString("origem", ""));
        if (origem == null) mostrarProcura(""); else conectar(origem);
    }

    private void conectar(String origem) {
        online = Regras.pelaInternet(origem);
        escolherRede();
        LinearLayout tela = novaTela();
        titulo(tela, "Conectando ao caixa...");
        tela.addView(new ProgressBar(this));
        int minha = tentativa;
        fundo.execute(() -> {
            // Duas chances: ao ligar o aparelho, o Wi-Fi pode demorar um pouco
            // Com uma rota guardada, uma chance curta basta: na rua o caixa não vai responder mesmo
            boolean temRota = copia.existe();
            Buscador.Caixa caixa = Buscador.perguntar(origem, temRota ? 2500 : 4000, 6000);
            if (caixa == null && !temRota) {
                try { Thread.sleep(1500); } catch (InterruptedException e) { return; }
                caixa = Buscador.perguntar(origem, 4000, 6000);
            }
            boolean achou = caixa != null;
            runOnUiThread(() -> {
                if (minha != tentativa) return;
                if (!achou && !temRota) { mostrarFalha(origem); return; }
                usandoCopia = !achou;
                memoria.edit().putString("origem", origem).apply();
                abrirSistema(origem);
            });
        });
    }

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    private void abrirSistema(String origem) {
        novaTela();
        raiz.removeAllViews();
        try {
            web = new WebView(this);
        } catch (RuntimeException e) { // acontece enquanto o Android atualiza o navegador interno
            mostrarNavegadorAntigo(0);
            return;
        }
        WebSettings ajustes = web.getSettings();
        ajustes.setJavaScriptEnabled(true);
        ajustes.setDomStorageEnabled(true);
        ajustes.setAllowFileAccess(false);
        ajustes.setAllowContentAccess(false);
        ajustes.setGeolocationEnabled(false);
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new Porteiro(origem));
        web.addJavascriptInterface(impressora, "ImpressoraAndroid");
        web.addJavascriptInterface(new Telas(origem), "TelasAndroid");
        web.addJavascriptInterface(new PonteCamera(), "CameraAndroid");
        raiz.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        impressora.liberada = true; // o Porteiro só deixa abrir páginas desta origem
        web.loadUrl(origem + "/" + (levar.isEmpty() ? "" : "#levar-" + levar));
        levar = "";
    }

    private void fecharWeb() {
        fecharCamera(false);
        impressora.liberada = false;
        if (web == null) return;
        raiz.removeView(web);
        web.destroy();
        web = null;
    }

    /** O que a tela do motoboy pede ao aplicativo. O Porteiro só deixa abrir páginas do restaurante, então só elas chegam aqui. */
    private final class Telas {
        private final String origem;
        Telas(String origem) { this.origem = origem; }

        /** Recebe a lista de arquivos da tela e guarda todos. A página espera a resposta. */
        @JavascriptInterface
        public boolean guardar(String lista) {
            if (usandoCopia) return copia.existe();
            try {
                JSONArray j = new JSONArray(lista);
                if (j.length() > 200) return false;
                List<String> caminhos = new ArrayList<>();
                for (int i = 0; i < j.length(); i++) caminhos.add(j.getString(i));
                return copia.guardar(origem, caminhos);
            } catch (JSONException e) {
                return false;
            }
        }

        /** Acabaram as entregas: apaga a cópia e, se era ela que estava na tela, volta a abrir direto do caixa. */
        @JavascriptInterface
        public void soltar() {
            copia.apagar();
            runOnUiThread(() -> { if (usandoCopia && web != null) conectar(origem); });
        }
    }

    // ---------- Câmera, para ler o código das comandas ----------

    /** O que a tela do motoboy pede sobre a câmera. As respostas voltam para ela como eventos: codigo, camera-erro e camera-fechou. */
    private final class PonteCamera {
        @JavascriptInterface
        public void abrir() {
            runOnUiThread(() -> {
                if (web == null || camera != null) return;
                camera = new Camera(TelaPrincipal.this, new Camera.Ouvinte() {
                    @Override public void leu(String texto) { contar("codigo", texto); }
                    @Override public void pronto() { fecharCamera(true); }
                    @Override public void falhou(String motivo) { fecharCamera(false); contar("camera-erro", motivo); }
                });
                raiz.addView(camera.visao(), new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
                camera.abrir();
            });
        }

        @JavascriptInterface
        public void mostrar(String texto, boolean certo) { runOnUiThread(() -> { if (camera != null) camera.mostrar(texto, certo); }); }

        @JavascriptInterface
        public void fechar() { runOnUiThread(() -> fecharCamera(false)); }
    }

    private void contar(String evento, String detalhe) {
        if (web != null) web.evaluateJavascript("window.dispatchEvent(new CustomEvent(" + JSONObject.quote(evento) + ",{detail:" + JSONObject.quote(detalhe) + "}))", null);
    }

    private void fecharCamera(boolean avisar) {
        if (camera == null) return;
        Camera antiga = camera;
        camera = null;
        raiz.removeView(antiga.visao());
        antiga.fechar();
        if (avisar) contar("camera-fechou", "");
    }

    /** Não deixa a página sair do servidor do restaurante. */
    private final class Porteiro extends WebViewClient {
        private final String origem;
        Porteiro(String origem) { this.origem = origem; }

        @Override
        public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest pedido) {
            String url = pedido.getUrl().toString();
            if (Regras.mesmaOrigem(url, origem)) return false;
            if (pedido.isForMainFrame() && pedido.hasGesture() && Regras.abreFora(url)) abrirFora(url);
            return true; // true = não abre aqui dentro
        }

        // Vale também para imagens, scripts e quadros: nada de fora entra
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest pedido) {
            String url = pedido.getUrl().toString();
            if (usandoCopia && Regras.mesmaOrigem(url, origem) && "GET".equals(pedido.getMethod())) {
                String caminho = pedido.getUrl().getPath();
                InputStream arquivo = copia.abrir(caminho);
                if (arquivo != null) {
                    return new WebResourceResponse(Copia.tipo(Copia.nome(caminho)), "utf-8", 200, "OK", Collections.singletonMap("Content-Security-Policy", PROTECAO), arquivo);
                }
            }
            if (Regras.mesmaOrigem(url, origem) || url.startsWith("data:") || url.startsWith("blob:" + origem + "/")) return null;
            return new WebResourceResponse("text/plain", "utf-8", new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public void onPageStarted(WebView v, String url, Bitmap icone) {
            if (v != web) return;
            impressora.liberada = Regras.mesmaOrigem(url, origem);
            if (!impressora.liberada) v.stopLoading();
        }

        @Override
        public void onReceivedError(WebView v, WebResourceRequest pedido, WebResourceError erro) {
            if (v == web && pedido.isForMainFrame()) v.post(() -> { if (v == web) mostrarFalha(origem); });
        }

        // O Android às vezes fecha a página por falta de memória. Sem isto o aplicativo inteiro cairia.
        @Override
        public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail detalhe) {
            if (v == web) conectar(origem);
            return true;
        }
    }

    // ---------- Telas nativas ----------

    private void mostrarProcura(String digitado) {
        online = false; // procurar é sempre na rede do restaurante
        escolherRede();
        LinearLayout tela = novaTela();
        voltarAoInicio = memoria.contains("origem");
        titulo(tela, "Vamos achar o caixa");
        texto(tela, "Deixe o computador do caixa ligado e este aparelho no mesmo Wi-Fi.");
        botao(tela, "Procurar o caixa", true, this::procurar);
        texto(tela, "Ou digite o endereço que aparece no computador do caixa:");
        EditText campo = new EditText(this);
        campo.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        campo.setImeOptions(EditorInfo.IME_ACTION_GO | EditorInfo.IME_FLAG_NO_EXTRACT_UI);
        campo.setHint("192.168.0.10");
        campo.setContentDescription("Endereço do caixa");
        campo.setText(digitado);
        campo.setTextSize(24);
        campo.setTextColor(TINTA);
        campo.setMinHeight(dp(64));
        tela.addView(campo, medida(8));
        TextView aviso = texto(tela, "");
        aviso.setTextColor(Color.rgb(176, 32, 32));
        aviso.setVisibility(View.GONE);
        Runnable enviar = () -> {
            String origem = Regras.normalizar(campo.getText().toString());
            if (origem != null) { conectar(origem); return; }
            aviso.setText("Endereço errado. Ele é parecido com 192.168.0.10.");
            aviso.setVisibility(View.VISIBLE);
        };
        campo.setOnEditorActionListener((v, acao, tecla) -> { enviar.run(); return true; });
        botao(tela, "Conectar", false, enviar);
    }

    private void procurar() {
        LinearLayout tela = novaTela();
        titulo(tela, "Procurando o caixa...");
        texto(tela, "Pode levar alguns segundos.");
        tela.addView(new ProgressBar(this));
        int minha = tentativa;
        fundo.execute(() -> {
            List<Buscador.Caixa> achados = Buscador.procurar();
            runOnUiThread(() -> {
                if (minha != tentativa) return;
                if (achados.size() == 1) conectar(achados.get(0).origem); else mostrarAchados(achados);
            });
        });
    }

    private void mostrarAchados(List<Buscador.Caixa> achados) {
        LinearLayout tela = novaTela();
        if (achados.isEmpty()) {
            titulo(tela, "Não achamos o caixa");
            texto(tela, "Veja se o computador do caixa está ligado, com o programa aberto, e se este aparelho está no mesmo Wi-Fi.");
            botao(tela, "Procurar de novo", true, this::procurar);
        } else {
            titulo(tela, "Qual é o seu restaurante?");
            for (Buscador.Caixa c : achados) {
                String endereco = Regras.semProtocolo(c.origem);
                botao(tela, c.nome.isEmpty() ? endereco : c.nome + "\n" + endereco, true, () -> conectar(c.origem));
            }
        }
        botao(tela, "Digitar o endereço", false, () -> mostrarProcura(""));
    }

    private void mostrarFalha(String origem) {
        LinearLayout tela = novaTela();
        titulo(tela, "Não deu para falar com o caixa");
        texto(tela, "1. O computador do caixa está ligado?\n2. O programa está aberto nele?\n3. Este aparelho está no Wi-Fi do restaurante?");
        botao(tela, "Tentar de novo", true, () -> conectar(origem));
        botao(tela, "Trocar endereço", false, () -> mostrarProcura(Regras.pelaInternet(origem) ? origem : Regras.semProtocolo(origem)));
    }

    private void mostrarNavegadorAntigo(int versao) {
        LinearLayout tela = novaTela();
        titulo(tela, "Falta uma atualização");
        texto(tela, "Atualize o \"Android System WebView\" na Play Store. No Android 7, 8 e 9, atualize também o Google Chrome. Depois, feche e abra este aplicativo."
                + (versao > 0 ? "\n\nVersão deste aparelho: " + versao + ". Precisa da " + Regras.CHROME_MINIMO + " ou mais nova." : ""));
        botao(tela, "Atualizar agora", true, this::abrirLoja);
        if (versao > 0) botao(tela, "Continuar assim mesmo", false, this::comecar);
    }

    /** Mapa ou telefone: abre no aplicativo que a pessoa usa. */
    private void abrirFora(String url) {
        try {
            startActivity(new Intent(url.startsWith("tel:") ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, Uri.parse(url)));
        } catch (ActivityNotFoundException e) {
            avisar(url.startsWith("tel:") ? "Este aparelho não faz ligações." : "Instale o Google Maps ou o Waze neste celular.");
        }
    }

    private void abrirLoja() {
        String pacote = Build.VERSION.SDK_INT < 29 ? "com.android.chrome" : "com.google.android.webview";
        if (Build.VERSION.SDK_INT >= 26) {
            PackageInfo atual = WebView.getCurrentWebViewPackage();
            if (atual != null) pacote = atual.packageName;
        }
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=" + pacote)));
        } catch (ActivityNotFoundException e) {
            avisar("Este aparelho não tem Play Store. Peça a atualização a quem vendeu o aparelho.");
        }
    }

    private int versaoNavegador() {
        try {
            return Regras.versaoChrome(WebSettings.getDefaultUserAgent(this));
        } catch (RuntimeException e) { // aparelho sem navegador interno
            return 0;
        }
    }

    // ---------- Peças das telas nativas ----------

    /** Limpa tudo e devolve uma coluna branca vazia, que rola se não couber. */
    private LinearLayout novaTela() {
        tentativa++;
        voltarAoInicio = false;
        InputMethodManager teclado = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
        if (teclado != null) teclado.hideSoftInputFromWindow(raiz.getWindowToken(), 0);
        fecharWeb();
        raiz.removeAllViews();
        ScrollView rolagem = new ScrollView(this);
        rolagem.setBackgroundColor(Color.WHITE);
        rolagem.setFillViewport(true);
        LinearLayout coluna = new LinearLayout(this);
        coluna.setOrientation(LinearLayout.VERTICAL);
        coluna.setGravity(Gravity.CENTER_VERTICAL);
        coluna.setPadding(dp(24), dp(24), dp(24), dp(24));
        rolagem.addView(coluna);
        raiz.addView(rolagem);
        return coluna;
    }

    private void titulo(LinearLayout tela, String s) {
        TextView t = texto(tela, s);
        t.setTextSize(30);
        t.setTypeface(Typeface.DEFAULT_BOLD);
    }

    private TextView texto(LinearLayout tela, String s) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(20);
        t.setTextColor(TINTA);
        tela.addView(t, medida(16));
        return t;
    }

    private void botao(LinearLayout tela, String s, boolean principal, Runnable acao) {
        Button b = new Button(this);
        b.setText(s);
        b.setAllCaps(false);
        b.setTextSize(22);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setTextColor(principal ? Color.WHITE : VERDE);
        b.setMinHeight(dp(68));
        b.setStateListAnimator(null);
        GradientDrawable forma = new GradientDrawable();
        forma.setCornerRadius(dp(14));
        forma.setColor(principal ? VERDE : Color.WHITE);
        forma.setStroke(dp(2), VERDE);
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(Color.argb(60, 0, 0, 0)), forma, null));
        b.setOnClickListener(v -> acao.run());
        tela.addView(b, medida(16));
    }

    private LinearLayout.LayoutParams medida(int embaixo) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.bottomMargin = dp(embaixo);
        return p;
    }

    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }

    void avisar(String s) { runOnUiThread(() -> Toast.makeText(this, s, Toast.LENGTH_LONG).show()); }
}
