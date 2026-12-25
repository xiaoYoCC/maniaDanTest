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
    @JavascriptInterface public void diag(){
      if(!ready()) return;
      String s=getSharedPreferences("p",0).getString("diag","");
      try{ s+="\n--- log ---\n"+OverlayService.read("cd "+OverlayService.D+"/logs;tail -n 60 $(ls -t *.runtime.log|head -n 1);echo ---network---;tail -n 40 $(ls -t *.network.log|head -n 1);echo ---files---;cd ..;ls;echo ---ini---;grep -iH mod *.ini 2>/dev/null|head -n 40;echo ---realm-mods---;grep -a -o acronym[^}]* client.realm 2>/dev/null|sort|uniq -c|sort -rn|head -n 30;echo ---realm-dt---;grep -a -o ..DT.. client.realm 2>/dev/null|sort|uniq -c|sort -rn|head -n 20"); }catch(Exception e){ s+=e; }
      String t=s;
      runOnUiThread(()->{ ((android.content.ClipboardManager)getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(android.content.ClipData.newPlainText("diag",t)); toast("已複製"); });
    }
    @JavascriptInterface public void stop(){ stopService(new Intent(MainActivity.this,OverlayService.class)); }
    @JavascriptInterface public void clear(){ new File(getFilesDir(),"index2.txt").delete(); toast("已清除"); }
  }
}
