package cz.roadatlas.gps;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Plain append-only records, one GPS fix per fsynced line. GPX is produced only on export. */
public final class TrackFile {
    public record Point(double lat, double lng, long time, double accuracy, boolean gap) {}
    public static boolean valid(Point p, long now) {
        return Double.isFinite(p.lat()) && Math.abs(p.lat())<=90 && Double.isFinite(p.lng()) && Math.abs(p.lng())<=180 && Double.isFinite(p.accuracy()) && p.accuracy()>=0 && p.accuracy()<=100 && p.time()<=now+10000 && p.time()>=now-120000;
    }
    public static File create(File dir) throws IOException {
        if(!dir.isDirectory()&&!dir.mkdirs()) throw new IOException("Nelze vytvořit úložiště.");
        File f=new File(dir,"track-"+System.currentTimeMillis()+"-"+UUID.randomUUID()+".csv");
        if(!f.createNewFile()) throw new IOException("Záznam nelze vytvořit.");return f;
    }
    public static synchronized void append(File f,Point p) throws IOException {
        try(FileOutputStream s=new FileOutputStream(f,true)) {
            String line=String.format(Locale.ROOT,"%.7f,%.7f,%d,%.1f,%s\n",p.lat(),p.lng(),p.time(),p.accuracy(),p.gap());
            s.write(line.getBytes(StandardCharsets.UTF_8));s.getFD().sync();
        }
    }
    public static List<Point> read(File f) throws IOException {
        List<Point> points=new ArrayList<>();
        try(BufferedReader r=new BufferedReader(new InputStreamReader(new FileInputStream(f),StandardCharsets.UTF_8))) {
            for(String line;(line=r.readLine())!=null;) {
                try {String[] a=line.split(",");if(a.length!=5)continue;
                    double lat=Double.parseDouble(a[0]),lng=Double.parseDouble(a[1]),acc=Double.parseDouble(a[3]);long at=Long.parseLong(a[2]);
                    if(!Double.isFinite(lat)||!Double.isFinite(lng)||Math.abs(lat)>90||Math.abs(lng)>180||!Double.isFinite(acc)||acc<0||at<=0)continue;
                    points.add(new Point(lat,lng,at,acc,Boolean.parseBoolean(a[4])));
                }catch(RuntimeException ignored){/* Recover through an incomplete final record. */}
            }
        }return points;
    }
    public static synchronized void export(File f,OutputStream dest) throws IOException {
        try(Writer w=new OutputStreamWriter(dest,StandardCharsets.UTF_8)) {
            w.write("<?xml version=\"1.0\" encoding=\"UTF-8\"?><gpx version=\"1.1\" creator=\"RoadAtlas GPS Android\" xmlns=\"http://www.topografix.com/GPX/1/1\"><trk><name>RoadAtlas GPS</name>");
            boolean segment=false;long last=0;
            for(Point p:read(f)) {if(!segment||p.gap()||p.time()-last>120000){if(segment)w.write("</trkseg>");w.write("<trkseg>");segment=true;}
                w.write(String.format(Locale.ROOT,"<trkpt lat=\"%.7f\" lon=\"%.7f\"><time>%s</time></trkpt>",p.lat(),p.lng(),Instant.ofEpochMilli(p.time())));last=p.time();}
            if(segment)w.write("</trkseg>");w.write("</trk></gpx>");
        }
    }
    private TrackFile() {}
}
