package cz.roadatlas.gps;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.*;
import android.view.View;
import android.widget.*;
import java.io.*;
import java.text.SimpleDateFormat;
import java.util.*;

public final class MainActivity extends Activity {
    private TextView status;
    private Button start,stop,exportButton;
    private Spinner tracks;
    private File[] files=new File[0];
    private File exportFile;
    private final BroadcastReceiver receiver=new BroadcastReceiver(){@Override public void onReceive(Context c,Intent i){refresh();}};
    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private TextView text(String value,int sp,int color){TextView v=new TextView(this);v.setText(value);v.setTextSize(sp);v.setTextColor(color);return v;}
    private Button button(String name){Button b=new Button(this);b.setText(name);b.setAllCaps(false);b.setMinHeight(dp(52));return b;}
    @Override public void onCreate(Bundle b){super.onCreate(b);
        if(b!=null&&b.getString("exportPath")!=null)exportFile=new File(b.getString("exportPath"));
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(dp(20),dp(26),dp(20),dp(20));root.setBackgroundColor(Color.rgb(240,246,242));
        // Respect system insets, including Android 15 edge-to-edge.
        root.setOnApplyWindowInsetsListener((v,i)->{v.setPadding(dp(20)+i.getSystemWindowInsetLeft(),dp(26)+i.getSystemWindowInsetTop(),dp(20)+i.getSystemWindowInsetRight(),dp(20)+i.getSystemWindowInsetBottom());return i;});
        ScrollView scroll=new ScrollView(this);scroll.addView(root);setContentView(scroll);
        TextView title=text("RoadAtlas GPS",30,0xff134e42);title.setTypeface(null,1);root.addView(title);
        root.addView(text("Offline záznam trasy pro Android",16,0xff48645a));
        status=text("Připraveno",19,0xff134e42);status.setPadding(0,dp(22),0,dp(16));root.addView(status);
        start=button("Zahájit GPS záznam");root.addView(start);start.setOnClickListener(v->requestStart());
        stop=button("Ukončit záznam");root.addView(stop);stop.setOnClickListener(v->{startService(new Intent(this,TrackService.class).setAction(TrackService.STOP));refresh();});
        TextView note=text("Při spuštění povolte přesnou polohu a oznámení. Poté můžete přepnout do navigace nebo zamknout telefon. Internet není potřeba. Při vynuceném ukončení nebo restartu se záznam nepokračuje automaticky.",16,0xff48645a);note.setPadding(0,dp(16),0,dp(20));root.addView(note);
        root.addView(text("Uložené trasy",22,0xff134e42));tracks=new Spinner(this);tracks.setMinimumHeight(dp(52));root.addView(tracks);
        exportButton=button("Exportovat GPX do Souborů");root.addView(exportButton);exportButton.setOnClickListener(v->export());
        TextView privacy=text("Soubory jsou v interním úložišti aplikace. Nic se neodesílá na internet. GPX potom importujte do vybraného výletu v RoadAtlasu. Odebrání aplikace odstraní místní záznamy, proto si GPX zálohujte.",15,0xff48645a);privacy.setPadding(0,dp(18),0,0);root.addView(privacy);
        refresh();
    }
    @Override protected void onStart(){super.onStart();if(Build.VERSION.SDK_INT>=33)registerReceiver(receiver,new IntentFilter(TrackService.STATE),Context.RECEIVER_NOT_EXPORTED);else registerReceiver(receiver,new IntentFilter(TrackService.STATE));refresh();}
    @Override protected void onStop(){unregisterReceiver(receiver);super.onStop();}
    @Override protected void onSaveInstanceState(Bundle out){super.onSaveInstanceState(out);if(exportFile!=null)out.putString("exportPath",exportFile.getAbsolutePath());}
    private void requestStart(){
        if(TrackService.running)return;
        if(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,Manifest.permission.ACCESS_COARSE_LOCATION},21);return;}
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},22);return;}
        begin();
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){super.onRequestPermissionsResult(code,permissions,results);if(code==21){if(checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)==PackageManager.PERMISSION_GRANTED)requestStart();else status.setText("Bez přesné polohy nelze zahájit GPS záznam.");}else if(code==22){if(Build.VERSION.SDK_INT<33||checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)begin();else status.setText("Povolte oznámení, aby byl běžící záznam vždy viditelný.");}}
    private void begin(){try{startForegroundService(new Intent(this,TrackService.class).setAction(TrackService.START));status.setText("Spouštím GPS…");start.setEnabled(false);}catch(RuntimeException e){status.setText("Záznam spusťte z otevřené aplikace.");}}
    private void refresh(){status.setText(TrackService.status);start.setEnabled(!TrackService.running);stop.setEnabled(TrackService.running);
        File[] list=new File(getFilesDir(),"tracks").listFiles((dir,name)->name.endsWith(".csv"));if(list==null)list=new File[0];Arrays.sort(list,Comparator.comparingLong(File::lastModified).reversed());
        String selected=tracks.getSelectedItemPosition()>=0&&tracks.getSelectedItemPosition()<files.length?files[tracks.getSelectedItemPosition()].getName():null;
        files=list;String[] names=new String[list.length];SimpleDateFormat fmt=new SimpleDateFormat("dd.MM.yyyy HH:mm",Locale.getDefault());int index=0;
        for(int i=0;i<list.length;i++){names[i]="Trasa " + fmt.format(new Date(list[i].lastModified())) + " • " + list[i].length() + " B";if(list[i].getName().equals(selected))index=i;}
        ArrayAdapter<String> adapter=new ArrayAdapter<>(this,android.R.layout.simple_spinner_dropdown_item,names);tracks.setAdapter(adapter);if(list.length>0)tracks.setSelection(index);exportButton.setEnabled(list.length>0&&!TrackService.running);
    }
    private void export(){int index=tracks.getSelectedItemPosition();if(index<0||index>=files.length||TrackService.running)return;exportFile=files[index];Intent intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/gpx+xml").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,exportFile.getName().replace(".csv",".gpx"));startActivityForResult(intent,31);}
    @Override protected void onActivityResult(int request,int result,Intent data){super.onActivityResult(request,result,data);if(request!=31||result!=RESULT_OK||data==null||data.getData()==null||exportFile==null)return;Uri uri=data.getData();File src=exportFile;exportFile=null;
        new Thread(()->{try(OutputStream out=getContentResolver().openOutputStream(uri)){if(out==null)throw new IOException();TrackFile.export(src,out);runOnUiThread(()->status.setText("GPX uložen. Importujte ho do RoadAtlasu."));}catch(Exception e){runOnUiThread(()->status.setText("Export selhal. Zkuste jiné umístění."));}}).start();}
}
