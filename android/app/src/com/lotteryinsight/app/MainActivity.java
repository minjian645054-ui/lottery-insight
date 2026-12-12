package com.lotteryinsight.app;

import android.app.Activity;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {

  /* 站点数据文件；联网时用它覆盖安装包内置的那一份 */
  private static final String REMOTE_DATA =
      "https://minjian645054-ui.github.io/lottery-insight/data/draws.js";

  private WebView web;
  private final ExecutorService io = Executors.newSingleThreadExecutor();

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    web = new WebView(this);
    setContentView(web);

    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setDatabaseEnabled(true);
    s.setAllowFileAccess(true);
    s.setAllowFileAccessFromFileURLs(true);
    s.setAllowUniversalAccessFromFileURLs(true);
    s.setCacheMode(WebSettings.LOAD_DEFAULT);

    web.setBackgroundColor(0xFF12141A);
    web.setWebViewClient(new WebViewClient() {
      @Override
      public void onPageFinished(WebView view, String url) {
        if (url != null && url.startsWith("file:")) pullLatestData();
      }
    });

    // 整站已打包进 assets，离线也能打开；联网时再补齐最新开奖
    web.loadUrl("file:///android_asset/www/index.html");
  }

  private void pullLatestData() {
    io.execute(new Runnable() {
      @Override
      public void run() {
        final String script = buildScript();
        if (script == null) return;
        runOnUiThread(new Runnable() {
          @Override
          public void run() {
            if (web != null) web.evaluateJavascript(script, null);
          }
        });
      }
    });
  }

  /* 拉到完整数据才替换；只有比内置数据更新时才重绘 */
  private String buildScript() {
    HttpURLConnection c = null;
    try {
      c = (HttpURLConnection) new URL(REMOTE_DATA).openConnection();
      c.setConnectTimeout(8000);
      c.setReadTimeout(20000);
      c.setRequestProperty("User-Agent", "LotteryInsight-Android/1.0");
      if (c.getResponseCode() != 200) return null;

      InputStream in = c.getInputStream();
      ByteArrayOutputStream bo = new ByteArrayOutputStream();
      byte[] buf = new byte[8192];
      int n;
      while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
      in.close();

      String text = bo.toString("UTF-8");
      if (!text.startsWith("window.__LOTT_DATA__")) return null;
      int a = text.indexOf('{');
      int b = text.lastIndexOf('}');
      if (a < 0 || b <= a) return null;
      String json = text.substring(a, b + 1);
      // 抓取失败时线上可能是空数据，宁可继续用内置的
      if (!json.contains("\"raw\"") || !json.contains("\"ssq\"") || !json.contains("\"pl5\"")) return null;

      return "(function(){try{var d=" + json + ";if(!d||!d.raw)return;"
          + "var old=(window.__LOTT_DATA__&&window.__LOTT_DATA__.generatedAt)||'';"
          + "if((d.generatedAt||'')>old){window.__LOTT_DATA__=d;"
          + "if(window.APP&&window.APP.reload)window.APP.reload();}"
          + "}catch(e){}})();";
    } catch (Exception e) {
      return null;
    } finally {
      if (c != null) c.disconnect();
    }
  }

  @Override
  public boolean onKeyDown(int keyCode, KeyEvent event) {
    if (keyCode == KeyEvent.KEYCODE_BACK && web != null && web.canGoBack()) {
      web.goBack();
      return true;
    }
    return super.onKeyDown(keyCode, event);
  }

  @Override
  protected void onDestroy() {
    io.shutdownNow();
    if (web != null) {
      web.destroy();
      web = null;
    }
    super.onDestroy();
  }
}
