package cz.roadatlas.gps;

import android.Manifest;
import android.app.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.*;
import android.os.*;
import java.io.File;
import java.io.IOException;

public final class TrackService extends Service implements LocationListener {
    public static final String START="cz.roadatlas.gps.START",STOP="cz.roadatlas.gps.STOP",STATE="cz.roadatlas.gps.STATE";
    public static volatile boolean running=false;
    public static volatile int count=0;
    public static volatile String status="Připraveno";
    private static final String CHANNEL="roadatlas_gps";
    private LocationManager manager;
    private File file;
    private Location previous;
    private boolean registered=false;
    @Override public IBinder onBind(Intent intent){return null;}
    @Override public void onCreate(){super.onCreate();manager=(LocationManager)getSystemService(LOCATION_SERVICE);}
    private void update(String text) {status=text;sendBroadcast(new Intent(STATE).setPackage(getPackageName()));}
    private Notification notification(){
        NotificationManager nm=getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL,"GPS záznam RoadAtlas",NotificationManager.IMPORTANCE_LOW));
        PendingIntent open=PendingIntent.getActivity(this,0,new Intent(this,MainActivity.class),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        PendingIntent stop=PendingIntent.getService(this,1,new Intent(this,TrackService.class).setAction(STOP),PendingIntent.FLAG_IMMUTABLE|PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Builder(this,CHANNEL).setSmallIcon(R.drawable.ic_gps).setContentTitle("RoadAtlas zaznamenává GPS")
                .setContentText("Trasa zůstává v telefonu. Klepněte pro ovládání.").setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true)
                .addAction(new Notification.Action.Builder(R.drawable.ic_gps,"Ukončit",stop).build()).build();
    }
    @Override public int onStartCommand(Intent intent,int flags,int startId){
        if(intent==null||STOP.equals(intent.getAction())){finish("Záznam ukončen. GPX lze exportovat.");return START_NOT_STICKY;}
        if(running)return START_NOT_STICKY;
        if(!START.equals(intent.getAction())||checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION)!=PackageManager.PERMISSION_GRANTED){finish("Povolte přesnou GPS polohu.");return START_NOT_STICKY;}
        try {
            if(Build.VERSION.SDK_INT>=29)startForeground(27,notification(),ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            else startForeground(27,notification());
            if(!manager.isProviderEnabled(LocationManager.GPS_PROVIDER)){finish("Zapněte GPS v telefonu.");return START_NOT_STICKY;}
            file=TrackFile.create(new File(getFilesDir(),"tracks"));count=0;previous=null;running=true;
            manager.requestLocationUpdates(LocationManager.GPS_PROVIDER,5000L,8f,this,Looper.getMainLooper());registered=true;
            update("Záznam běží – čekám na GPS.");
        }catch(Exception e){finish("Záznam se nepodařilo spustit: "+e.getClass().getSimpleName());}
        // Never start tracking invisibly after process termination or reboot.
        return START_NOT_STICKY;
    }
    @Override public void onLocationChanged(Location location){
        if(!running||file==null||!location.hasAccuracy())return;
        long time=location.getTime();boolean gap=previous==null||time-previous.getTime()>120000;
        TrackFile.Point p=new TrackFile.Point(location.getLatitude(),location.getLongitude(),time,location.getAccuracy(),gap);
        if(!TrackFile.valid(p,System.currentTimeMillis())||previous!=null&&time<=previous.getTime())return;
        // Early, very inaccurate positions are ignored; no line over lost signal.
        if(previous!=null&&!gap&&previous.distanceTo(location)<3&&time-previous.getTime()<30000)return;
        try{TrackFile.append(file,p);previous=new Location(location);count++;update("GPS běží • "+count+" bodů • ±"+Math.round(location.getAccuracy())+" m");}
        catch(IOException e){finish("Úložiště není dostupné. Záznam ukončen; dřívější body zůstaly uložené.");}
    }
    @Override public void onProviderDisabled(String provider){previous=null;update("GPS není dostupná. Čekám na nový signál.");}
    @Override public void onProviderEnabled(String provider){previous=null;update("Čekám na nový GPS bod.");}
    @Override public void onStatusChanged(String provider,int s,Bundle b){}
    private void finish(String message){if(registered){manager.removeUpdates(this);registered=false;}running=false;update(message);stopForeground(STOP_FOREGROUND_REMOVE);stopSelf();}
    @Override public void onDestroy(){if(registered)manager.removeUpdates(this);registered=false;running=false;sendBroadcast(new Intent(STATE).setPackage(getPackageName()));super.onDestroy();}
}
