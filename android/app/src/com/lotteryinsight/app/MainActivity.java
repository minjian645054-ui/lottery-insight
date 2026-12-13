package com.lotteryinsight.app;

import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends Activity {

  /* 站点数据文件；联网时用它覆盖安装包内置的那一份 */
  private static final String REMOTE_DATA =
      "https://minjian645054-ui.github.io/lottery-insight/data/draws.js";

  private static final String UA =
      "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 LotteryInsight/1.1";
  private static final String NOTE =
      "数据源：中国福利彩票官网 cwl.gov.cn、中国体育彩票 webapi.sporttery.cn";

  /* 与 scripts/fetch-data.sh 相同的接口与请求头 */
  private static final String[][] CWL = {
      {"ssq", "https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=ssq&issueCount=120"},
      {"qlc", "https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=qlc&issueCount=120"},
      {"fc3d", "https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=3d&issueCount=120"},
      {"kl8", "https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=kl8&issueCount=120"}
  };
  private static final String[][] SPT = {
      {"dlt", "85"},
      {"pl3", "35"},
      {"pl5", "350133"}
  };

  private static final Pattern GEN =
      Pattern.compile("\"generatedAt\"\\s*:\\s*\"([^\"]+)\"");

  private WebView web;
  private final ExecutorService io = Executors.newSingleThreadExecutor();
  private SharedPreferences prefs;
  private volatile boolean updating = false;
  /* 页面当前展示数据的抓取时间，由 JS 启动时回报 */
  private volatile String currentTs = "";

  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    prefs = getSharedPreferences("lott", MODE_PRIVATE);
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
    web.addJavascriptInterface(new Bridge(), "AndroidBridge");
    web.setWebViewClient(new WebViewClient() {
      @Override
      public void onPageFinished(WebView view, String url) {
        if (url != null && url.startsWith("file:")) checkForNewerData();
      }
    });

    // 整站已打包进 assets，离线也能打开；联网时再补齐最新开奖
    web.loadUrl("file:///android_asset/www/index.html");
  }

  private class Bridge {
    @JavascriptInterface
    public void refresh() {
      refreshFromOfficial();
    }

    /* 数据走 JS 主动拉取，避免把整份数据塞进注入脚本 */
    @JavascriptInterface
    public String snapshot() {
      return prefs.getString("snapshot", null);
    }

    @JavascriptInterface
    public void noteCurrent(String ts) {
      if (ts != null) currentTs = ts;
    }
  }

  /* 启动时：本地缓存与线上文件谁新用谁，比页面当前数据新才替换 */
  private void checkForNewerData() {
    io.execute(new Runnable() {
      @Override
      public void run() {
        String cached = prefs.getString("snapshot", null);
        String remote = fetchRemoteJson();
        String best = cached;
        if (remote != null && (best == null || genOf(remote).compareTo(genOf(best)) > 0)) best = remote;
        if (best != null) applyIfNewer(best);
      }
    });
  }

  /* 「更新数据」：手机直连福彩/体彩官方接口，不受浏览器同源策略限制 */
  private void refreshFromOfficial() {
    if (updating) return;
    updating = true;
    toast("开始从官方接口更新数据，约需 30 秒");
    diagText("正在从官方接口抓取最新开奖…");
    io.execute(new Runnable() {
      @Override
      public void run() {
        try {
          StringBuilder raw = new StringBuilder();
          boolean first = true;
          String[] keys = {"ssq", "qlc", "fc3d", "kl8", "dlt", "pl3", "pl5"};

          for (int i = 0; i < CWL.length; i++) {
            String body = fetch(CWL[i][1], "https://www.cwl.gov.cn/");
            if (!validJson(body)) { fail("福彩 " + CWL[i][0]); return; }
            if (!first) raw.append(',');
            first = false;
            raw.append('"').append(keys[i]).append("\":").append(clean(body));
            progress(i + 1);
            if (i < CWL.length - 1) Thread.sleep(3000);
          }
          Thread.sleep(3000);
          for (int i = 0; i < SPT.length; i++) {
            String url = "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo="
                + SPT[i][1] + "&provinceId=0&pageSize=100&isVerify=1&pageNo=1";
            String body = fetch(url, "https://static.sporttery.cn/");
            if (!validJson(body)) { fail("体彩 " + SPT[i][0]); return; }
            raw.append(',').append('"').append(SPT[i][0]).append("\":").append(clean(body));
            progress(CWL.length + i + 1);
            if (i < SPT.length - 1) Thread.sleep(3000);
          }

          String stamp = new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.CHINA).format(new Date());
          String json = "{\"generatedAt\":\"" + stamp + "\",\"note\":\"" + NOTE
              + "\",\"raw\":{" + raw + "}}";
          prefs.edit().putString("snapshot", json).apply();
          injectApply();
          toast("数据已更新（" + stamp + "）");
        } catch (Exception e) {
          fail(e.getClass().getSimpleName());
        } finally {
          updating = false;
        }
      }
    });
  }

  private void applyIfNewer(String json) {
    String gen = genOf(json);
    if (gen.isEmpty() || gen.compareTo(currentTs) <= 0) return;
    prefs.edit().putString("snapshot", json).apply();
    injectApply();
  }

  /* 小脚本：让页面从原生缓存取数据并重绘 */
  private void injectApply() {
    evaluate("(function(){try{var s=AndroidBridge.snapshot();if(!s)return;"
        + "var d=JSON.parse(s);if(!d||!d.raw)return;"
        + "window.__LOTT_DATA__=d;"
        + "if(window.APP&&window.APP.reload)window.APP.reload();"
        + "}catch(e){}})();");
  }

  private String fetchRemoteJson() {
    String text = fetch(REMOTE_DATA, null);
    if (text == null || !text.startsWith("window.__LOTT_DATA__")) return null;
    int a = text.indexOf('{');
    int b = text.lastIndexOf('}');
    if (a < 0 || b <= a) return null;
    String json = text.substring(a, b + 1);
    // 抓取失败时线上可能是空数据，宁可继续用本地已有的
    if (!json.contains("\"raw\"") || !json.contains("\"ssq\"") || !json.contains("\"pl5\"")) return null;
    return json;
  }

  private static String genOf(String json) {
    Matcher m = GEN.matcher(json);
    return m.find() ? m.group(1) : "";
  }

  private static String clean(String body) {
    return body.replace("\r", "").replace("\n", "").trim();
  }

  private boolean validJson(String body) {
    if (body == null) return false;
    String t = body.trim();
    return t.length() > 100 && t.charAt(0) == '{' && t.charAt(t.length() - 1) == '}';
  }

  private String fetch(String url, String referer) {
    HttpURLConnection c = null;
    try {
      c = (HttpURLConnection) new URL(url).openConnection();
      c.setConnectTimeout(10000);
      c.setReadTimeout(20000);
      c.setRequestProperty("User-Agent", UA);
      if (referer != null) c.setRequestProperty("Referer", referer);
      c.setRequestProperty("Accept", "application/json, text/javascript, */*; q=0.01");
      if (c.getResponseCode() != 200) return null;
      InputStream in = c.getInputStream();
      ByteArrayOutputStream bo = new ByteArrayOutputStream();
      byte[] buf = new byte[8192];
      int n;
      while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
      in.close();
      return bo.toString("UTF-8");
    } catch (Exception e) {
      return null;
    } finally {
      if (c != null) c.disconnect();
    }
  }

  private void progress(final int done) {
    diagText("正在从官方接口抓取最新开奖（" + done + "/7）…");
  }

  private void fail(String what) {
    diagText("更新失败：" + what + " 没抓到完整数据，已保留原来的数据。");
    toast("更新失败，已保留原来的数据");
  }

  private void evaluate(final String script) {
    runOnUiThread(new Runnable() {
      @Override
      public void run() {
        if (web != null) web.evaluateJavascript(script, null);
      }
    });
  }

  private void diagText(final String text) {
    evaluate("(function(){var d=document.getElementById('diag');if(d)d.textContent="
        + jsString(text) + ";})();");
  }

  private static String jsString(String s) {
    return "\"" + s.replace("\\", "\\\\").replace("\"", "\\\"") + "\"";
  }

  private void toast(final String msg) {
    runOnUiThread(new Runnable() {
      @Override
      public void run() {
        Toast.makeText(MainActivity.this, msg, Toast.LENGTH_LONG).show();
      }
    });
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
