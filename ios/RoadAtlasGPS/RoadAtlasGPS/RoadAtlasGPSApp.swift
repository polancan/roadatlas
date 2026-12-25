import SwiftUI
import CoreLocation
import Foundation

struct GPSPoint: Codable {
    let lat: Double
    let lon: Double
    let time: Date
    let accuracy: Double
    let newSegment: Bool
    var coordinate: CLLocationCoordinate2D { .init(latitude: lat, longitude: lon) }
}
struct Recording: Codable, Identifiable {
    let id: UUID
    let name: String
    let started: Date
    var finished: Date?
    var count: Int
    var km: Double
}
enum TrackerFailure: LocalizedError {
    case storage, empty, tooLarge
    var errorDescription: String? {
        switch self {
        case .storage: return "Záznam nelze bezpečně uložit. Zkontrolujte místo v telefonu."
        case .empty: return "Nejsou zaznamenány použitelné GPS body."
        case .tooLarge: return "Záznam dosáhl limitu. Uložte GPX a začněte další část cesty."
        }
    }
}

/// Append-only JSON lines in Application Support survive a process interruption.
/// The protection class permits writes when the screen is locked, after the
/// first unlock following reboot. Nothing is transmitted over the network.
final class RecordingStore {
    let root: URL
    private let fm = FileManager.default
    let encoder = JSONEncoder(), decoder = JSONDecoder()
    init() throws {
        root = try fm.url(for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true).appendingPathComponent("RoadAtlasGPS", isDirectory: true)
        try fm.createDirectory(at: root, withIntermediateDirectories: true, attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
        var directory = root
        var values = URLResourceValues()
        values.isExcludedFromBackup = true // private location files stay on this device
        try directory.setResourceValues(values)
    }
    func metadata(_ id: UUID) -> URL { root.appendingPathComponent(id.uuidString + ".json") }
    func pointsURL(_ id: UUID) -> URL { root.appendingPathComponent(id.uuidString + ".jsonl") }
    func write(_ value: Recording) throws {
        try encoder.encode(value).write(to: metadata(value.id), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
    func list() throws -> [Recording] {
        try fm.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)
            .filter { $0.pathExtension == "json" }
            .compactMap { try? decoder.decode(Recording.self, from: Data(contentsOf: $0)) }
            .sorted { $0.started > $1.started }
    }
    func append(_ point: GPSPoint, id: UUID) throws {
        let url = pointsURL(id)
        if !fm.fileExists(atPath: url.path) {
            guard fm.createFile(atPath: url.path, contents: nil, attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication]) else { throw TrackerFailure.storage }
        }
        let h = try FileHandle(forWritingTo: url)
        defer { try? h.close() }
        try h.seekToEnd()
        var bytes = try encoder.encode(point)
        bytes.append(0x0A)
        try h.write(contentsOf: bytes)
        try h.synchronize()
    }
    func points(_ id: UUID) throws -> [GPSPoint] {
        let url = pointsURL(id)
        guard fm.fileExists(atPath: url.path) else { return [] }
        // A partially written last line following an interruption is skipped.
        return try Data(contentsOf: url).split(separator: 0x0A).compactMap { try? decoder.decode(GPSPoint.self, from: Data($0)) }
    }
    func recover(_ recording: Recording) throws -> Recording {
        let points = try points(recording.id)
        var v = recording
        v.count = points.count; v.km = 0
        for i in points.indices where i > 0 && !points[i].newSegment {
            let a = points[i-1], b = points[i]
            v.km += CLLocation(latitude: a.lat, longitude: a.lon).distance(from: CLLocation(latitude: b.lat, longitude: b.lon)) / 1000
        }
        return v
    }
    func delete(_ value: Recording) throws {
        for url in [metadata(value.id), pointsURL(value.id), root.appendingPathComponent(value.id.uuidString + ".gpx")] where fm.fileExists(atPath: url.path) { try fm.removeItem(at: url) }
    }
    private func escape(_ value: String) -> String {
        value.replacingOccurrences(of: "&", with: "&amp;").replacingOccurrences(of: "<", with: "&lt;").replacingOccurrences(of: ">", with: "&gt;").replacingOccurrences(of: "\"", with: "&quot;").replacingOccurrences(of: "'", with: "&apos;")
    }
    func export(_ value: Recording) throws -> URL {
        let points = try points(value.id)
        guard points.count >= 2 else { throw TrackerFailure.empty }
        let iso = ISO8601DateFormatter()
        var text = "<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<gpx version=\"1.1\" creator=\"RoadAtlas GPS\" xmlns=\"http://www.topografix.com/GPX/1/1\"><trk><name>\(escape(value.name))</name>"
        var open = false
        for p in points {
            if p.newSegment || !open { if open { text += "</trkseg>" }; text += "<trkseg>"; open = true }
            text += "<trkpt lat=\"\(p.lat)\" lon=\"\(p.lon)\"><time>\(iso.string(from: p.time))</time></trkpt>\n"
        }
        if open { text += "</trkseg>" }
        text += "</trk></gpx>"
        let url = root.appendingPathComponent(value.id.uuidString + ".gpx")
        try Data(text.utf8).write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        return url
    }
}
@MainActor
final class Tracker: NSObject, ObservableObject, CLLocationManagerDelegate {
    private let manager = CLLocationManager()
    private var store: RecordingStore?
    private var last: GPSPoint?
    private var boundary = true
    private var requestedName: String?
    @Published var active: Recording?
    @Published var isRecording = false
    @Published var status = "Připraveno"
    @Published var records: [Recording] = []
    @Published var exportURL: URL?
    @Published var accuracy: Double?
    @Published var precise = true
    private var lastSavedAt: Date?
    override init() {
        super.init()
        manager.delegate = self
        manager.activityType = .automotiveNavigation
        manager.desiredAccuracy = kCLLocationAccuracyBest
        manager.distanceFilter = 12
        manager.pausesLocationUpdatesAutomatically = false
        manager.showsBackgroundLocationIndicator = true
        do {
            store = try RecordingStore()
            try reload()
            if let unfinished = records.first(where: { $0.finished == nil }) {
                active = unfinished
                status = "Nalezen přerušený záznam. Pokračujte ručně nebo jej dokončete."
                last = try store?.points(unfinished.id).last
            }
        } catch { status = error.localizedDescription }
    }
    func reload() throws {
        guard let store else { throw TrackerFailure.storage }
        records = try store.list().map { try store.recover($0) }
    }
    func start(_ name: String) {
        guard store != nil, active == nil else { return }
        let title = name.trimmingCharacters(in: .whitespacesAndNewlines)
        requestedName = title.isEmpty ? "Cesta \(Date.now.formatted(date: .abbreviated, time: .shortened))" : String(title.prefix(120))
        requestOrBegin()
    }
    private func requestOrBegin() {
        switch manager.authorizationStatus {
        case .notDetermined: manager.requestWhenInUseAuthorization(); status = "Povolte polohu při používání aplikace."
        case .authorizedWhenInUse, .authorizedAlways:
            if active == nil, let name = requestedName {
                let r = Recording(id: UUID(), name: name, started: Date(), finished: nil, count: 0, km: 0)
                do { guard let store else { throw TrackerFailure.storage }; try store.write(r); active = r; last = nil; exportURL = nil } catch { status = error.localizedDescription; return }
            }
            guard active != nil else { return }
            requestedName = nil
            precise = manager.accuracyAuthorization == .fullAccuracy
            guard precise else { status = "Zapněte Přesnou polohu v Nastavení iOS a poté zvolte Pokračovat."; return }
            boundary = true; isRecording = true; lastSavedAt = nil
            // UIBackgroundModes=location is declared in Info.plist. Begin only
            // after the user's explicit foreground action, then iOS can deliver
            // locations during navigation in a different app or screen lock.
            manager.allowsBackgroundLocationUpdates = true
            manager.startUpdatingLocation()
            status = "Záznam běží – můžete přepnout do navigace nebo zamknout telefon."
        case .denied, .restricted: requestedName = nil; status = "Přístup k poloze je zakázán. Povolte jej v Nastavení."
        @unknown default: status = "Poloha není dostupná."
        }
    }
    func resume() { guard active != nil, !isRecording else { return }; requestOrBegin() }
    func pause() {
        guard isRecording else { return }
        manager.stopUpdatingLocation(); manager.allowsBackgroundLocationUpdates = false
        isRecording = false; boundary = true
        status = "Pozastaveno. Při pokračování začne nový úsek, mezera se nezapočítá."
        if let active { do { try store?.write(active) } catch { status = error.localizedDescription } }
    }
    func finish() {
        guard var value = active else { return }
        pause()
        value.finished = Date()
        do { guard let store else { throw TrackerFailure.storage }; try store.write(value); active = nil; last = nil; reload(); status = "Trasa bezpečně uložena. Exportujte GPX pro RoadAtlas." }
        catch { status = error.localizedDescription }
    }
    func prepareExport(_ r: Recording) {
        do { guard let store else { throw TrackerFailure.storage }; exportURL = try store.export(r); status = "GPX připraven k uložení do Souborů." }
        catch { exportURL = nil; status = error.localizedDescription }
    }
    func remove(_ r: Recording) {
        guard active?.id != r.id else { return }
        do { try store?.delete(r); exportURL = nil; try reload(); status = "Místní záznam odstraněn." } catch { status = error.localizedDescription }
    }
    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        precise = manager.accuracyAuthorization == .fullAccuracy
        if isRecording && (manager.authorizationStatus == .denied || manager.authorizationStatus == .restricted || !precise) { pause(); status = "Oprávnění nebo přesná poloha byly vypnuty. Záznam pozastaven." }
        else if requestedName != nil && manager.authorizationStatus != .notDetermined { requestOrBegin() }
    }
    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        status = "GPS dočasně nedostupná: \(error.localizedDescription)"
        boundary = true
    }
    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard isRecording, var r = active, let store else { return }
        for location in locations.sorted(by: { $0.timestamp < $1.timestamp }) {
            guard CLLocationCoordinate2DIsValid(location.coordinate), location.horizontalAccuracy >= 0, location.horizontalAccuracy <= 70,
                  Date().timeIntervalSince(location.timestamp) < 120, location.timestamp >= r.started else { continue }
            accuracy = location.horizontalAccuracy
            if let last, location.timestamp <= last.time { continue }
            let delta = last.map { location.timestamp.timeIntervalSince($0.time) } ?? 0
            let distance = last.map { location.distance(from: CLLocation(latitude: $0.lat, longitude: $0.lon)) } ?? 0
            // Do not connect a long outage or an implausible GPS spike with a straight line.
            let newSegment = boundary || last == nil || delta > 120 || (delta > 0 && distance / delta > 100)
            if !newSegment && delta < 3 { continue }
            if !newSegment && distance < 8 && delta < 60 { continue }
            if r.count >= 90000 { active = r; pause(); status = TrackerFailure.tooLarge.localizedDescription; return }
            let point = GPSPoint(lat: location.coordinate.latitude, lon: location.coordinate.longitude, time: location.timestamp, accuracy: location.horizontalAccuracy, newSegment: newSegment)
            do {
                try store.append(point, id: r.id)
                r.count += 1
                if !newSegment { r.km += distance / 1000 }
                active = r; last = point; boundary = false
                if lastSavedAt == nil || Date().timeIntervalSince(lastSavedAt!) >= 15 {
                    try store.write(r); lastSavedAt = Date()
                }
                status = "Záznam běží · \(r.count) GPS bodů"
            } catch {
                active = r; pause(); status = "Záznam pozastaven: \(error.localizedDescription)"; return
            }
        }
    }
}

struct ContentView: View {
    @StateObject private var tracker = Tracker()
    @State private var name = ""
    @State private var recordToDelete: Recording?
    @State private var confirmDelete = false
    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    VStack(alignment: .leading, spacing: 10) {
                        Label(tracker.isRecording ? "ZÁZNAM AKTIVNÍ" : "GPS ZÁZNAMNÍK", systemImage: tracker.isRecording ? "location.fill" : "location")
                            .font(.caption.bold()).foregroundStyle(tracker.isRecording ? .green : .secondary)
                        Text(tracker.status).font(.subheadline)
                        if let r = tracker.active {
                            Text(r.name).font(.title2.bold())
                            HStack(alignment: .top, spacing: 24) {
                                VStack(alignment: .leading) { Text(r.km.formatted(.number.precision(.fractionLength(1))) + " km").font(.title.bold()); Text("Zaznamenáno").font(.caption).foregroundStyle(.secondary) }
                                VStack(alignment: .leading) { Text("\(r.count)").font(.title.bold()); Text("GPS bodů").font(.caption).foregroundStyle(.secondary) }
                            }
                            if let accuracy = tracker.accuracy { Text("Přesnost přibližně \(Int(accuracy)) m").font(.caption).foregroundStyle(.secondary) }
                            HStack {
                                Button(tracker.isRecording ? "Pozastavit" : "Pokračovat") { tracker.isRecording ? tracker.pause() : tracker.resume() }.buttonStyle(.borderedProminent)
                                Button("Dokončit") { tracker.finish() }.buttonStyle(.bordered)
                            }
                        } else {
                            TextField("Název výletu", text: $name).textFieldStyle(.roundedBorder)
                            Button { tracker.start(name) } label: { Label("Spustit GPS záznam", systemImage: "play.fill").frame(maxWidth: .infinity) }.buttonStyle(.borderedProminent)
                        }
                        Text("Spusťte záznam před otevřením Apple Maps, Google Maps nebo Waze. iOS ukazuje aktivní použití polohy. GPS funguje bez datového připojení. Ukončete záznam po cestě.").font(.subheadline).foregroundStyle(.secondary)
                        Link("Otevřít Apple Maps", destination: URL(string: "maps://")!).font(.subheadline)
                    }.padding(16).background(.thinMaterial, in: RoundedRectangle(cornerRadius: 16))
                    if let url = tracker.exportURL {
                        ShareLink(item: url) { Label("Sdílet / uložit GPX do Souborů", systemImage: "square.and.arrow.up").frame(maxWidth: .infinity) }.buttonStyle(.borderedProminent)
                    }
                    Text("Uložené trasy").font(.headline)
                    ForEach(tracker.records.filter { $0.id != tracker.active?.id }) { r in
                        VStack(alignment: .leading, spacing: 8) {
                            Text(r.name).font(.headline)
                            Text("\(r.started.formatted(date: .abbreviated, time: .shortened)) · \(r.km.formatted(.number.precision(.fractionLength(1)))) km · \(r.count) bodů").font(.caption).foregroundStyle(.secondary)
                            HStack {
                                Button { tracker.prepareExport(r) } label: { Label("Připravit GPX", systemImage: "doc") }.buttonStyle(.bordered)
                                Button(role: .destructive) { recordToDelete = r; confirmDelete = true } label: { Image(systemName: "trash") }.buttonStyle(.bordered)
                            }
                        }.frame(maxWidth: .infinity, alignment: .leading).padding(14).background(.thinMaterial, in: RoundedRectangle(cornerRadius: 12))
                    }
                    Text("Všechny polohy se ukládají jen lokálně. Pro přenos do RoadAtlasu exportujte GPX a importujte jej v Cestovních nástrojích nebo offline deníku. Vynucené ukončení aplikace, vypnutí polohy či ztráta GPS mohou vytvořit mezery.").font(.caption).foregroundStyle(.secondary)
                }.padding(16)
            }.navigationTitle("RoadAtlas GPS")
            .confirmationDialog("Trvale odstranit místní GPS záznam?", isPresented: $confirmDelete, titleVisibility: .visible) { Button("Odstranit", role: .destructive) { if let r = recordToDelete { tracker.remove(r) }; recordToDelete = nil }; Button("Zrušit", role: .cancel) {} }
        }.tint(Color(red: 0.11, green: 0.47, blue: 0.39))
    }
}
@main
struct RoadAtlasGPSApp: App {
    var body: some Scene { WindowGroup { ContentView() } }
}
