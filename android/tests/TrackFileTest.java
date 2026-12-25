import cz.roadatlas.gps.TrackFile;
import java.io.*;
import java.nio.file.Files;
import java.nio.charset.StandardCharsets;
import javax.xml.parsers.DocumentBuilderFactory;
public class TrackFileTest {
 public static void main(String[] args)throws Exception{
  File dir=Files.createTempDirectory("roadatlas-android-test").toFile();File f=TrackFile.create(dir);long now=System.currentTimeMillis();
  var first=new TrackFile.Point(50,15,now-10000,7,true);if(!TrackFile.valid(first,now))throw new AssertionError();
  if(TrackFile.valid(new TrackFile.Point(95,15,now,5,true),now))throw new AssertionError();
  TrackFile.append(f,first);TrackFile.append(f,new TrackFile.Point(50.01,15.01,now,8,false));TrackFile.append(f,new TrackFile.Point(50.2,15.2,now+180000,8,true));
  try(var out=new FileOutputStream(f,true)){out.write("50,15,broken".getBytes(StandardCharsets.UTF_8));}
  if(TrackFile.read(f).size()!=3)throw new AssertionError("Recovery failed");
  ByteArrayOutputStream gpx=new ByteArrayOutputStream();TrackFile.export(f,gpx);
  var xml=DocumentBuilderFactory.newInstance().newDocumentBuilder().parse(new ByteArrayInputStream(gpx.toByteArray()));
  if(xml.getElementsByTagName("trkpt").getLength()!=3||xml.getElementsByTagName("trkseg").getLength()!=2)throw new AssertionError("Invalid GPX");
  f.delete();dir.delete();System.out.println("Android GPS file recovery and GPX segments passed.");
 }
}
