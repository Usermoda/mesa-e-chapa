package br.com.mesaechapa.app;

import android.Manifest;
import android.bluetooth.BluetoothAdapter;
import android.bluetooth.BluetoothClass;
import android.bluetooth.BluetoothDevice;
import android.bluetooth.BluetoothManager;
import android.bluetooth.BluetoothSocket;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.OutputStream;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * Ponte entre a página e a impressora Bluetooth. Na página ela se chama "ImpressoraAndroid".
 * O Android chama estes métodos fora da thread da tela, então aqui pode esperar. A página, porém,
 * fica parada até a resposta: por isso todo passo tem tempo limite.
 */
final class Impressora {
    static final int PEDIDO_BLUETOOTH = 1;
    private static final UUID SERIAL = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB");
    private static final int TAMANHO_MAXIMO = 1024 * 1024;

    private final TelaPrincipal tela;
    private final SharedPreferences memoria;
    private final ScheduledExecutorService relogio = Executors.newSingleThreadScheduledExecutor();
    private volatile CountDownLatch esperandoPermissao;
    /** Só fica verdadeiro enquanto a página aberta é a do servidor salvo. */
    volatile boolean liberada;

    Impressora(TelaPrincipal tela, SharedPreferences memoria) {
        this.tela = tela;
        this.memoria = memoria;
    }

    /** Impressoras já pareadas nos ajustes do Android: [{"nome":"...","endereco":"..."}] */
    @JavascriptInterface
    public String listar() {
        JSONArray lista = new JSONArray();
        if (!liberada) return "[]";
        String erro = preparar();
        if (!erro.isEmpty()) { tela.avisar(erro); return "[]"; }
        try {
            for (BluetoothDevice d : adaptador().getBondedDevices()) {
                if (outroTipo(d)) continue;
                String nome = d.getName();
                lista.put(new JSONObject().put("nome", nome == null ? "Impressora sem nome" : nome).put("endereco", d.getAddress()));
            }
        } catch (SecurityException | JSONException e) {
            return "[]";
        }
        return lista.toString();
    }

    /** Guarda a impressora deste aparelho. Texto vazio = nenhuma. */
    @JavascriptInterface
    public String escolher(String endereco) {
        if (!liberada) return "Página não autorizada.";
        String e = endereco == null ? "" : endereco;
        if (!e.isEmpty() && !BluetoothAdapter.checkBluetoothAddress(e)) return "Impressora inválida.";
        memoria.edit().putString("impressora", e).apply();
        return "";
    }

    /** Endereço da impressora guardada, ou vazio. */
    @JavascriptInterface
    public String escolhida() {
        return liberada ? memoria.getString("impressora", "") : "";
    }

    /** Recebe os comandos ESC/POS em base64. Devolve vazio se deu certo, ou o que houve de errado. */
    @JavascriptInterface
    public synchronized String imprimir(String base64) {
        if (!liberada) return "Página não autorizada.";
        String endereco = memoria.getString("impressora", "");
        if (endereco.isEmpty()) return "Escolha a impressora deste aparelho.";
        byte[] dados;
        try {
            dados = Base64.decode(base64 == null ? "" : base64, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            return "O papel veio com defeito. Tente de novo.";
        }
        if (dados.length == 0 || dados.length > TAMANHO_MAXIMO) return "O papel veio vazio ou grande demais.";
        String erro = preparar();
        return erro.isEmpty() ? enviar(endereco, dados) : erro;
    }

    private String enviar(String endereco, byte[] dados) {
        boolean conectou = false;
        ScheduledFuture<?> limite = null;
        try {
            BluetoothDevice aparelho = adaptador().getRemoteDevice(endereco);
            if (aparelho.getBondState() != BluetoothDevice.BOND_BONDED) return "Esta impressora não está mais pareada. Escolha de novo.";
            BluetoothSocket s = aparelho.createRfcommSocketToServiceRecord(SERIAL);
            try {
                // Fechar a conexão por fora é o jeito de interromper uma espera longa demais
                limite = relogio.schedule(() -> fechar(s), 10, TimeUnit.SECONDS);
                s.connect();
                conectou = true;
                limite.cancel(false);
                limite = relogio.schedule(() -> fechar(s), 10 + dados.length / 4000, TimeUnit.SECONDS);
                OutputStream saida = s.getOutputStream();
                for (int i = 0; i < dados.length; i += 1024) saida.write(dados, i, Math.min(1024, dados.length - i));
                saida.flush();
                // Impressoras baratas perdem o fim do papel se a conexão fechar logo
                Thread.sleep(Math.min(400 + dados.length / 10, 3000));
                return limite.cancel(false) ? "" : "A impressão parou no meio. Confira o papel.";
            } finally {
                fechar(s);
            }
        } catch (IOException e) {
            return conectou ? "A impressão parou no meio. Confira o papel." : "A impressora não respondeu. Veja se ela está ligada e perto.";
        } catch (SecurityException e) {
            return "Permita o uso do Bluetooth para imprimir.";
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return "A impressão parou no meio. Confira o papel.";
        } catch (RuntimeException e) {
            return "Não deu para imprimir. Escolha a impressora de novo.";
        } finally {
            if (limite != null) limite.cancel(false);
        }
    }

    private static void fechar(BluetoothSocket s) {
        try { s.close(); } catch (IOException e) { /* já estava fechada */ }
    }

    private BluetoothAdapter adaptador() {
        BluetoothManager m = (BluetoothManager) tela.getSystemService(Context.BLUETOOTH_SERVICE);
        return m == null ? null : m.getAdapter();
    }

    /** Confere permissão e Bluetooth ligado. Devolve vazio se está tudo certo. */
    private String preparar() {
        if (Build.VERSION.SDK_INT >= 31 && !permitido()) {
            CountDownLatch espera = new CountDownLatch(1);
            esperandoPermissao = espera;
            tela.runOnUiThread(() -> tela.requestPermissions(new String[] { Manifest.permission.BLUETOOTH_CONNECT }, PEDIDO_BLUETOOTH));
            try {
                espera.await(30, TimeUnit.SECONDS);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            if (!permitido()) return "Permita \"Dispositivos por perto\" nos ajustes do Android para usar a impressora.";
        }
        BluetoothAdapter a = adaptador();
        if (a == null) return "Este aparelho não tem Bluetooth.";
        return a.isEnabled() ? "" : "Ligue o Bluetooth do aparelho.";
    }

    private boolean permitido() {
        return tela.checkSelfPermission(Manifest.permission.BLUETOOTH_CONNECT) == PackageManager.PERMISSION_GRANTED;
    }

    /** A tela avisa aqui quando a pessoa responde ao pedido de permissão. */
    void permissaoRespondida() {
        CountDownLatch espera = esperandoPermissao;
        if (espera != null) espera.countDown();
    }

    /** Fones, celulares, computadores e relógios pareados não são impressora. */
    private static boolean outroTipo(BluetoothDevice d) {
        BluetoothClass c = d.getBluetoothClass();
        if (c == null) return false;
        int tipo = c.getMajorDeviceClass();
        return tipo == BluetoothClass.Device.Major.AUDIO_VIDEO || tipo == BluetoothClass.Device.Major.PHONE
                || tipo == BluetoothClass.Device.Major.COMPUTER || tipo == BluetoothClass.Device.Major.WEARABLE;
    }

    void encerrar() {
        liberada = false;
        permissaoRespondida();
        relogio.shutdown();
    }
}
