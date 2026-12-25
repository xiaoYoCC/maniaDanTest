package t.maniadan;
import android.app.*;
import android.content.Intent;
import android.graphics.PixelFormat;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.view.*;
import android.webkit.*;
import java.io.*;
import org.json.*;
import rikka.shizuku.Shizuku;
public class OverlayService extends Service {
  static final String D="/sdcard/Android/data/sh.ppy.osulazer/files";
  static final String LOOP="cd "+D+"/logs||exit 1;p=;q=;while :;do f=$(ls -t *.runtime.log|head -n 1);n=$(ls -t *.network.log 2>/dev/null|head -n 1);l=$(tail -n 400 \"$f\"|grep -F 'Game-wide working beatmap updated to '|tail -n 1|sed 's/.*updated to //');[ -n \"$l\" ]&&[ \"$l\" != \"$p\" ]&&{ printf 'B\\t%s\\n' \"$l\";p=$l;};m=$(tail -n 400 \"$f\" \"$n\" 2>/dev/null|grep -iE '\"acronym\"|mods(\\[\\]|%5B%5D)?='|tail -n 1);[ -n \"$m\" ]&&[ \"$m\" != \"$q\" ]&&{ printf 'M\\t%s\\n' \"$m\";q=$m;};sleep 0.5;done";
  static final String META="grep -H -E '^(Mode|Title|TitleUnicode|Artist|ArtistUnicode|Creator|Version) *:' /dev/null";
  static String scan(boolean inc){
    return "S=/data/local/tmp/maniadan.stamp;touch $S.new;O=;"+(inc?"[ -f $S ]&&O=\"-newer $S\";":"")
    +"find "+D+"/files -type f -size -8192k $O 2>/dev/null | xargs -n 100 head -c 20 /dev/null 2>/dev/null;mv $S.new $S";
  }
  static String meta(String heads) throws Exception {
    StringBuilder out=new StringBuilder(), batch=new StringBuilder();
    for(String c:heads.split("==> ")){
      int i=c.indexOf(" <==");
      if(i<0||!c.substring(i).contains("osu file")) continue;
      batch.append(' ').append(c,0,i);
      if(batch.length()>40000){ out.append(read(META+batch)); batch.setLength(0); }
    }
    if(batch.length()>0) out.append(read(META+batch));
    return out.toString();
  }
  void save(String t,boolean append) throws IOException {
    try(FileOutputStream f=new FileOutputStream(new File(getFilesDir(),"index2.txt"),append)){ f.write(t.getBytes("UTF-8")); }
  }
  void deep(String name,int next){
    int i=name.indexOf(") [")+3; if(i<3) i=name.lastIndexOf(" [")+2;
    if(i<2||!name.endsWith("]")){ say("找不到譜面",name); return; }
    String ver=name.substring(i,name.length()-1).replace("'","'\\''");
    String head=name.substring(0,i-2), ttl=head;
    int dash=head.indexOf(" - "); if(dash>=0) ttl=head.substring(dash+3);
    int paren=ttl.lastIndexOf(" ("); if(paren>0) ttl=ttl.substring(0,paren);
    final String title=ttl.trim().replace("'","'\\''");
    new Thread(()->{ try{
      String F="find "+D+"/files -type f -size -32768k 2>/dev/null | xargs -n 100 grep -lF ";
      String hits=read("{ "+F+"'Version:"+ver+"' 2>/dev/null; "+F+"'Version: "+ver+"' 2>/dev/null; "+F+"'Title:"+title+"' 2>/dev/null; "+F+"'Title: "+title+"' 2>/dev/null; "+F+"'TitleUnicode:"+title+"' 2>/dev/null; } | sort -u | head -n 300");
      diag("deep hits="+(hits.trim().isEmpty()?0:hits.trim().split("\n").length)+" "+name);
      String t=hits.trim().isEmpty()?"":read(META+" "+hits.replace('\n',' '));
      diag("realm "+read("ls -l "+D+"/*.realm 2>/dev/null; find "+D+"/files -type f | wc -l; grep -a -o -E '.{0,60}"+title+".{0,60}' "+D+"/client.realm 2>/dev/null | head -n 5"));
      diag("deep meta "+t.replaceAll("(?m)^.*:(Title|Version|Creator|Mode):","$1:").substring(0,Math.min(1500,t.length())));
      save(t,true); index(t); ui.post(()->{ if(name.equals(current)) update(next); });
    }catch(Exception e){ say("搜尋失敗",String.valueOf(e)); } }).start();
  }
  final Handler ui=new Handler(Looper.getMainLooper());
  WindowManager wm; WindowManager.LayoutParams lp; WebView web; Process loop;
  String current; boolean started, scanning, dead; Runnable pending;
  public IBinder onBind(Intent i){ return null; }
  public void onCreate(){
    super.onCreate();
    getSystemService(NotificationManager.class).createNotificationChannel(new NotificationChannel("c","監控",NotificationManager.IMPORTANCE_LOW));
    startForeground(1,new Notification.Builder(this,"c").setSmallIcon(android.R.drawable.ic_menu_view).setContentTitle("mania 段位監控中").build());
    float den=getResources().getDisplayMetrics().density;
    wm=(WindowManager)getSystemService(WINDOW_SERVICE);
    lp=new WindowManager.LayoutParams((int)(260*den),(int)(110*den),WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,PixelFormat.TRANSLUCENT);
    lp.gravity=Gravity.TOP|Gravity.LEFT; lp.x=getSharedPreferences("p",0).getInt("x",20); lp.y=getSharedPreferences("p",0).getInt("y",20);
    web=new WebView(this); web.getSettings().setJavaScriptEnabled(true); web.setBackgroundColor(0);
    web.addJavascriptInterface(new Object(){
      @JavascriptInterface public void note(String s){ android.content.SharedPreferences p=getSharedPreferences("p",0); String o=s+"\n"+p.getString("diag",""); p.edit().putString("diag",o.length()>6000?o.substring(0,6000):o).apply(); }
      @JavascriptInterface public void resize(int h,int w){ ui.post(()->{ if(dead)return; lp.height=(int)(h*den)+2; lp.width=(int)(w*den)+2; wm.updateViewLayout(web,lp); }); }
    },"A");
    web.setOnTouchListener(new View.OnTouchListener(){
      float sx,sy; int ox,oy; boolean moved;
      public boolean onTouch(View v,MotionEvent e){
        float dx=e.getRawX()-sx, dy=e.getRawY()-sy;
        if(e.getAction()==MotionEvent.ACTION_DOWN){ sx=e.getRawX(); sy=e.getRawY(); ox=lp.x; oy=lp.y; moved=false; }
        else if(e.getAction()==MotionEvent.ACTION_MOVE){ if(Math.abs(dx)+Math.abs(dy)>24) moved=true; if(moved){ lp.x=ox+(int)dx; lp.y=oy+(int)dy; wm.updateViewLayout(v,lp); } }
        else if(e.getAction()==MotionEvent.ACTION_UP){ if(moved) getSharedPreferences("p",0).edit().putInt("x",lp.x).putInt("y",lp.y).apply(); else js("tap()"); }
        return true;
      }
    });
    web.setWebViewClient(new WebViewClient(){ public void onPageFinished(WebView v,String u){ if(!started){ started=true; js("setCfg("+getSharedPreferences("p",0).getString("cfg","{}")+")"); watch(); } } });
    wm.addView(web,lp);
    web.loadUrl("file:///android_asset/o.html");
  }
  void js(String s){ if(!dead) web.evaluateJavascript(s,null); }
  void say(String a,String b){ ui.post(()->js("msg("+JSONObject.quote(a)+","+JSONObject.quote(b)+")")); }
  void diag(String s){ android.content.SharedPreferences p=getSharedPreferences("p",0); String o=s+"\n"+p.getString("diag",""); p.edit().putString("diag",o.length()>6000?o.substring(0,6000):o).apply(); }
  static Process sh(String c) throws Exception {
    java.lang.reflect.Method m=Shizuku.class.getDeclaredMethod("newProcess",String[].class,String[].class,String.class);
    m.setAccessible(true);
    return (Process)m.invoke(null,new String[]{"sh","-c",c},null,null);
  }
  static String slurp(InputStream in) throws IOException {
    ByteArrayOutputStream o=new ByteArrayOutputStream(); byte[] b=new byte[65536];
    for(int n;(n=in.read(b))>0;) o.write(b,0,n);
    in.close(); return o.toString("UTF-8");
  }
  static String read(String c) throws Exception { Process p=sh(c); String s=slurp(p.getInputStream()); p.waitFor(); return s; }
  void index(String t){ ui.post(()->{ int i=0; while(i<t.length()){ int j=Math.min(t.length(),i+60000); if(j<t.length()){ int k=t.lastIndexOf('\n',j); if(k>i) j=k+1; } js("setIndex("+JSONObject.quote(t.substring(i,j))+")"); i=j; } }); }
  void rescan(boolean inc,Runnable then){
    if(scanning){ if(then!=null) pending=then; return; } scanning=true;
    new Thread(()->{ try{
      String t=meta(read(scan(inc))); diag("rescan inc="+inc+" metaLen="+t.length());
      if(t.contains("Version:")) save(t,inc);
      index(t); ui.post(()->{ scanning=false; if(then!=null) then.run(); Runnable q=pending; pending=null; if(q!=null) rescan(true,q); });
    }catch(Exception e){ scanning=false; say("掃描失敗",String.valueOf(e)); } }).start();
  }
  void watch(){
    File f=new File(getFilesDir(),"index2.txt"); boolean cached=false;
    if(f.length()>0){ try{ index(slurp(new FileInputStream(f))); cached=true; }catch(Exception e){} }
    if(cached){ ui.post(()->js("ready()")); listen(); rescan(false,null); }
    else { say("首次建立索引中…","只需要做一次"); rescan(false,()->{ ui.post(()->js("ready()")); listen(); }); }
  }
  final long startedAt=System.currentTimeMillis();
  void rateLine(String l){
    // log timestamps are UTC; ignore mod lines from before this service started
    try{ java.text.SimpleDateFormat f=new java.text.SimpleDateFormat("yyyy-MM-dd HH:mm:ss");
      f.setTimeZone(java.util.TimeZone.getTimeZone("UTC"));
      if(f.parse(l.substring(0,19)).getTime()<startedAt-5000) return;
    }catch(Exception e){ return; }
    double rate=-1;
    java.util.regex.Matcher a=java.util.regex.Pattern.compile("\"acronym\"\\s*:\\s*\"(DT|NC|HT|DC)\"").matcher(l);
    java.util.regex.Matcher q=java.util.regex.Pattern.compile("mods(\\[\\]|%5B%5D)?=([A-Za-z,]+)").matcher(l);
    StringBuilder mb=new StringBuilder(); while(q.find()) mb.append(',').append(q.group(2).toUpperCase());
    if(a.find()) rate=(a.group(1).equals("DT")||a.group(1).equals("NC"))?1.5:0.75;
    else if(mb.length()>0){ String ms=mb+",";
      rate=(ms.contains(",DT,")||ms.contains(",NC,"))?1.5:(ms.contains(",HT,")||ms.contains(",DC,"))?0.75:1; }
    else if(l.contains("\"acronym\"")) rate=1;
    if(rate<0) return;
    java.util.regex.Matcher s=java.util.regex.Pattern.compile("\"speed_change\"\\s*:\\s*([0-9.]+)").matcher(l);
    if(s.find()) rate=Double.parseDouble(s.group(1));
    double rr=rate; ui.post(()->js("setRate("+rr+")"));
  }
  void listen(){ new Thread(()->{ try{
    loop=sh(LOOP);
    BufferedReader r=new BufferedReader(new InputStreamReader(loop.getInputStream(),"UTF-8"));
    for(String l;(l=r.readLine())!=null;){
      if(l.startsWith("M\t")) rateLine(l.substring(2));
      else { String n=(l.startsWith("B\t")?l.substring(2):l).trim(); ui.post(()->{ current=n; update(0); }); }
    }
    if(!dead) say("監控中斷","請確認 Shizuku 與 osu! 紀錄檔");
  }catch(Exception e){ say("錯誤",String.valueOf(e)); } }).start(); }
  void update(int stage){
    if(dead||current==null) return;
    String name=current;
    web.evaluateJavascript("find("+JSONObject.quote(name)+")",v->{
      String path;
      try{ path=String.valueOf(new JSONTokener(v).nextValue()); }catch(Exception e){ path=""; }
      if(path.equals("-")){ say("不是 mania 譜面",name); return; }
      if(path.isEmpty()||path.equals("null")){
        if(stage==0){ say("深度搜尋中…",name); deep(name,1); }
        else if(stage==1){ say("更新索引中",name); rescan(false,()->update(2)); }
        else { diag("notfound "+name); say("找不到譜面",name); }
        return;
      }
      String file=path;
      new Thread(()->{ try{
        String osu=read("cat '"+file+"'");
        ui.post(()->{ if(name.equals(current)) js("show("+JSONObject.quote(osu)+")"); });
      }catch(Exception e){ say("讀取失敗",String.valueOf(e)); } }).start();
    });
  }
  public void onDestroy(){ dead=true; if(loop!=null) loop.destroy(); wm.removeView(web); web.destroy(); super.onDestroy(); }
}
