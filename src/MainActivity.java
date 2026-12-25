package t.maniadan;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.File;
import rikka.shizuku.Shizuku;
public class MainActivity extends Activity {
  void toast(String s){ runOnUiThread(()->Toast.makeText(this,s,Toast.LENGTH_LONG).show()); }
  boolean ready(){
    if(!Shizuku.pingBinder()){ toast("請先啟動 Shizuku"); return false; }
    if(Shizuku.checkSelfPermission()==PackageManager.PERMISSION_GRANTED) return true;
    Shizuku.requestPermission(1); return false;
  }
  protected void onCreate(Bundle b){
    super.onCreate(b);
    WebView w=new WebView(this); w.getSettings().setJavaScriptEnabled(true); w.addJavascriptInterface(new Bridge(),"A"); setContentView(w); w.loadUrl("file:///android_asset/s.html");
  }
  class Bridge {
    @JavascriptInterface public void perm(){ startActivity(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,Uri.parse("package:"+getPackageName()))); }
    @JavascriptInterface public void shizuku(){ if(ready()) toast("已授權"); }
    @JavascriptInterface public String load(){ return getSharedPreferences("p",0).getString("cfg","{}"); }
    @JavascriptInterface public void start(String cfg){
      runOnUiThread(()->{
        if(!Settings.canDrawOverlays(MainActivity.this)){ toast("先完成步驟 1"); return; }
        if(!ready()) return;
        getSharedPreferences("p",0).edit().putString("cfg",cfg).apply();
        Intent s=new Intent(MainActivity.this,OverlayService.class); stopService(s); startForegroundService(s);
      });
    }
    @JavascriptInterface public void apply(String cfg){ getSharedPreferences("p",0).edit().putString("cfg",cfg).apply(); OverlayService o=OverlayService.inst; if(o!=null&&!o.dead) o.ui.post(()->o.js("setCfg("+cfg+")")); }
    @JavascriptInterface public void diag(){
      if(!ready()) return;
      String s=getSharedPreferences("p",0).getString("diag","");
      try{ s+="\n--- log ---\n"+OverlayService.read("cd "+OverlayService.D+"/logs;tail -n 60 $(ls -t *.runtime.log|head -n 1);echo ---network---;tail -n 40 $(ls -t *.network.log|head -n 1);echo ---files---;cd ..;ls;echo ---ini---;grep -iH mod *.ini 2>/dev/null|head -n 40;echo ---realm-mods---;grep -a -o acronym[^}]* client.realm 2>/dev/null|sort|uniq -c|sort -rn|head -n 30;echo ---realm-dt---;grep -a -o ..DT.. client.realm 2>/dev/null|sort|uniq -c|sort -rn|head -n 20"); }catch(Exception e){ s+=e; }
      String t=s;
      runOnUiThread(()->{ ((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(android.content.ClipData.newPlainText("diag",t)); toast("已複製"); });
    }
    @JavascriptInterface public String version(){ try{ return getPackageManager().getPackageInfo(getPackageName(),0).versionName; }catch(Exception e){ return "?"; } }
    @JavascriptInterface public void checkUpdate(){
      new Thread(()->{ try{
        java.net.HttpURLConnection c=(java.net.HttpURLConnection)new java.net.URL("https://api.github.com/repos/xiaoYoCC/maniaDanTest/releases/latest").openConnection();
        c.setRequestProperty("User-Agent","maniadan"); c.setConnectTimeout(8000); c.setReadTimeout(8000);
        StringBuilder sb=new StringBuilder(); java.io.BufferedReader r=new java.io.BufferedReader(new java.io.InputStreamReader(c.getInputStream(),"UTF-8"));
        for(String l;(l=r.readLine())!=null;) sb.append(l);
        org.json.JSONObject j=new org.json.JSONObject(sb.toString());
        String tag=j.getString("tag_name"), url=j.getString("html_url");
        String cur="v"+version();
        if(tag.equals(cur)){ toast("已是最新版 "+tag); return; }
        String apk=null; org.json.JSONArray a=j.getJSONArray("assets");
        for(int i=0;i<a.length();i++){ org.json.JSONObject x=a.getJSONObject(i); if(x.getString("name").endsWith(".apk")) apk=x.getString("browser_download_url"); }
        final String fapk=apk;
        runOnUiThread(()->new android.app.AlertDialog.Builder(MainActivity.this)
          .setTitle("有新版本 "+tag).setMessage("目前版本 "+cur+"，要下載更新嗎？")
          .setPositiveButton("下載並安裝", (d,w)->{ if(fapk!=null){ toast("下載中…");
            new Thread(()->{ try{
              java.net.HttpURLConnection cc=(java.net.HttpURLConnection)new java.net.URL(fapk).openConnection();
              cc.setRequestProperty("User-Agent","maniadan"); cc.setInstanceFollowRedirects(true);
              java.io.InputStream in=cc.getInputStream();
              java.io.FileOutputStream out=new java.io.FileOutputStream(new java.io.File(getCacheDir(),"update.apk"));
              byte[] buf=new byte[65536]; int n; while((n=in.read(buf))>0) out.write(buf,0,n);
              out.close(); in.close();
              runOnUiThread(()->{ if(!getPackageManager().canRequestPackageInstalls()){ toast("請先允許安裝未知應用程式"); startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+getPackageName()))); return; } toast("下載完成，開啟安裝…"); Uri uri=Uri.parse("content://t.maniadan.apk/update.apk");
                Intent it=new Intent(Intent.ACTION_VIEW).setDataAndType(uri,"application/vnd.android.package-archive")
                  .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(it); });
            }catch(Exception e){ toast("下載失敗"); } }).start(); } })
          .setNeutralButton("開啟 GitHub", (d,w)->startActivity(new Intent(Intent.ACTION_VIEW,Uri.parse(url))))
          .setNegativeButton("稍後", null).show());
      }catch(Exception e){ toast("檢查更新失敗"); } }).start();
    }
    @JavascriptInterface public void resetPos(){ getSharedPreferences("p",0).edit().putInt("x",20).putInt("y",20).apply(); toast("位置已重置，重新開始後生效"); }
    @JavascriptInterface public void stop(){ stopService(new Intent(MainActivity.this,OverlayService.class)); }
    @JavascriptInterface public void clear(){ new File(getFilesDir(),"index2.txt").delete(); toast("已清除"); }
  }
}
