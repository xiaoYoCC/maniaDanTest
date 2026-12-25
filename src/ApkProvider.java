package t.maniadan;
import android.content.*;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.*;
public class ApkProvider extends ContentProvider {
  public boolean onCreate(){ return true; }
  public ParcelFileDescriptor openFile(Uri u,String m) throws FileNotFoundException {
    return ParcelFileDescriptor.open(new File(getContext().getCacheDir(),"update.apk"),ParcelFileDescriptor.MODE_READ_ONLY);
  }
  public String getType(Uri u){ return "application/vnd.android.package-archive"; }
  public Cursor query(Uri u,String[] p,String s,String[] a,String o){ return null; }
  public Uri insert(Uri u,ContentValues v){ return null; }
  public int delete(Uri u,String s,String[] a){ return 0; }
  public int update(Uri u,ContentValues v,String s,String[] a){ return 0; }
}
