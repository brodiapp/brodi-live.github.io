import CoreLocation
import CryptoKit
import Foundation
import WebKit

/// Un punto de la carrera, igual que en la web: t (s desde la salida), d (m), posición opcional.
struct Ping: Codable {
    var t: Double
    var d: Double
    var la: Double?
    var lo: Double?
    var al: Double?
    var b: Int?
}

/// Lo que la web le pasa a la app para seguir sola en segundo plano (ver src/services/native.js).
struct RunState: Codable {
    var sb: String
    var key: String
    var access: String?
    var refresh: String?
    var entry: String
    var aes: String
    var r: Int
    var start: Double
    var paused: Bool
    var pre: Bool
    var seq: Int
    var sent: Int
    var last: Ping
    var free: Bool
    var len: Double
    var pts: [[Double]]?
    var target: Double
    var tail: [Ping]?
}

/// GPS nativo. En primer plano manda cada posición a la web; en segundo plano calcula los puntos
/// (misma lógica que recorder.js), los cifra (AES-GCM, como lib/crypto.js) y los sube a Supabase.
final class Tracker: NSObject, CLLocationManagerDelegate {
    static let shared = Tracker()
    weak var web: WKWebView?

    private let lm = CLLocationManager()
    private var gpsOn = false
    private var active = true
    private var wantsPos = false

    private var run: RunState?
    private var bgReady = false
    private var course: Course?
    private var created: [Ping] = []          // puntos hechos en segundo plano, para devolverlos a la web
    private var queue: [(seq: Int, p: Ping)] = [] // pendientes de subir
    private var lastUpload = Date.distantPast
    private var uploading = false
    private var session: (access: String, refresh: String)?
    private var finished = false
    private var raw: [CLLocation] = []        // posiciones recibidas antes de tener el estado

    static let interval = 10.0 // INTV de la web

    override init() {
        super.init()
        lm.delegate = self
        lm.desiredAccuracy = kCLLocationAccuracyBest
        lm.distanceFilter = kCLDistanceFilterNone
        lm.activityType = .fitness
        lm.pausesLocationUpdatesAutomatically = false
    }

    // MARK: puente con la web

    func setGPS(_ on: Bool) {
        gpsOn = on
        if on {
            lm.requestWhenInUseAuthorization()
            lm.allowsBackgroundLocationUpdates = true
            lm.showsBackgroundLocationIndicator = true
            lm.startUpdatingLocation()
        } else if !wantsPos {
            lm.allowsBackgroundLocationUpdates = false
            lm.stopUpdatingLocation()
            run = nil
        }
    }

    func onePosition() {
        wantsPos = true
        lm.requestWhenInUseAuthorization()
        lm.startUpdatingLocation()
    }

    func setState(_ dict: [String: Any]?, background: Bool) {
        guard let dict, let data = try? JSONSerialization.data(withJSONObject: dict),
              let s = try? JSONDecoder().decode(RunState.self, from: data) else {
            if dict == nil { run = nil }
            return
        }
        /* en segundo plano solo vale el estado que la web manda justo al irse (bg) */
        if !active && bgReady { return }
        run = s
        finished = false
        course = s.free ? nil : Course(pts: s.pts ?? [], target: s.target)
        if let a = s.access, let r = s.refresh { session = (a, r) }
        if background {
            bgReady = true
            queue = (s.tail ?? []).enumerated().map { (s.sent + $0.offset, $0.element) }
            for l in raw { handle(l) }
            raw = []
        }
    }

    func setActive(_ on: Bool) {
        if on == active { return }
        active = on
        if on {
            flush(force: true)
            let out: [String: Any] = [
                "run": run?.r ?? 0,
                "pings": created.map { p -> [String: Any] in
                    var o: [String: Any] = ["t": p.t, "d": p.d]
                    if let la = p.la, let lo = p.lo { o["la"] = la; o["lo"] = lo }
                    if let al = p.al { o["al"] = al }
                    if p.b != nil { o["b"] = 1 }
                    return o
                },
                "sent": run?.sent ?? 0,
                "session": session.map { ["access": $0.access, "refresh": $0.refresh] } ?? NSNull(),
            ]
            created = []
            bgReady = false
            raw = []
            js("window.__brodiResume && window.__brodiResume(\(json(out)))")
        } else {
            /* sin estado de la web en 5 s, sigue con el último que tenga */
            DispatchQueue.main.asyncAfter(deadline: .now() + 5) { [weak self] in
                guard let self, !self.active, !self.bgReady, self.run != nil else { return }
                self.bgReady = true
                for l in self.raw { self.handle(l) }
                self.raw = []
            }
        }
    }

    // MARK: GPS

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        for l in locations where l.horizontalAccuracy >= 0 {
            if wantsPos {
                wantsPos = false
                js("window.__brodiPos && window.__brodiPos(\(json(fix(l))))")
                if !gpsOn { lm.stopUpdatingLocation() }
            }
            guard gpsOn else { continue }
            if active {
                js("window.__brodiFix && window.__brodiFix(\(json(fix(l))))")
            } else if bgReady {
                handle(l)
            } else {
                raw.append(l)
            }
        }
    }

    private func fix(_ l: CLLocation) -> [String: Any] {
        var o: [String: Any] = [
            "la": l.coordinate.latitude, "lo": l.coordinate.longitude,
            "acc": l.horizontalAccuracy, "sp": l.speed, "ts": l.timestamp.timeIntervalSince1970 * 1000,
        ]
        if l.verticalAccuracy > 0 && l.verticalAccuracy < 40 { o["al"] = l.altitude.rounded() }
        return o
    }

    // MARK: puntos en segundo plano (port de onFix en recorder.js)

    private func handle(_ l: CLLocation) {
        guard var s = run, !s.paused, !s.pre, !finished, l.horizontalAccuracy <= 120 else { return }
        let t = (l.timestamp.timeIntervalSince1970 * 1000 - s.start) / 1000
        let la = l.coordinate.latitude, lo = l.coordinate.longitude, acc = l.horizontalAccuracy
        let al: Double? = l.verticalAccuracy > 0 && l.verticalAccuracy < 40 ? l.altitude.rounded() : nil
        let last = created.last ?? s.tail?.last ?? s.last

        if s.free {
            guard let pla = last.la, let plo = last.lo else {
                add(Ping(t: max(t, last.t + 0.1), d: last.d, la: la, lo: lo, al: al, b: 1), &s)
                return
            }
            let dist = Geo.hav((pla, plo), (la, lo)), dt = t - last.t
            if dt < 0.9 || dist > dt * 10 + 40 { return }
            let moved = acc <= 20 ? dist >= max(3, acc * 0.25) : acc <= 50 ? dist >= acc * 0.6 : dist >= acc
            if moved || (dt >= 20 && dist >= max(8, acc * 0.5)) {
                add(Ping(t: t, d: last.d + dist, la: la, lo: lo, al: al), &s)
            } else if dt >= 30 {
                add(Ping(t: t, d: last.d, la: pla, lo: plo, al: al), &s)
            }
            return
        }

        guard let c = course else { return }
        let tol = max(60, acc * 1.5)
        var sn = c.snap(la, lo, from: max(0, last.d - 60), to: last.d + max(0, t - last.t) * 8 + 150)
        if sn.off > tol {
            let g = c.snap(la, lo)
            if g.off <= tol && g.d > last.d && t - last.t > 90 { sn = g } else { return }
        }
        let d = max(last.d, sn.d)
        if d >= c.len - 25 && last.d < c.len {
            let v = t - last.t > 1 && d > last.d ? (d - last.d) / (t - last.t) : 3
            add(Ping(t: min(t, last.t + (c.len - last.d) / max(1.5, v)), d: c.len), &s)
            finished = true
            flush(force: true)
            return
        }
        if t - last.t >= Self.interval { add(Ping(t: t, d: d), &s) }
    }

    private func add(_ p: Ping, _ s: inout RunState) {
        created.append(p)
        queue.append((s.seq, p))
        s.seq += 1
        run = s
        flush(force: false)
    }

    // MARK: subida cifrada

    private func flush(force: Bool) {
        guard !uploading, let s = run, !queue.isEmpty else { return }
        if !force && queue.count < 5 && Date().timeIntervalSince(lastUpload) < 30 { return }
        guard let keyData = Data(base64Encoded: s.aes) else { return }
        let key = SymmetricKey(data: keyData)
        let batch = queue
        var rows: [[String: Any]] = []
        for (seq, p) in batch {
            var o: [String: Any] = ["d": Int(p.d.rounded()), "r": s.r]
            if let la = p.la, let lo = p.lo { o["la"] = (la * 1e5).rounded() / 1e5; o["lo"] = (lo * 1e5).rounded() / 1e5 }
            if let al = p.al { o["al"] = al }
            if p.b != nil { o["b"] = 1 }
            guard let box = Self.seal(key, json(o)) else { return }
            rows.append(["entry_id": s.entry, "seq": seq, "t_s": p.t, "box": box])
        }
        uploading = true
        lastUpload = Date()
        post(rows, retry: true) { [weak self] ok in
            guard let self else { return }
            self.uploading = false
            guard ok, var st = self.run else { return }
            self.queue.removeFirst(min(batch.count, self.queue.count))
            st.sent = max(st.sent, (batch.last?.seq ?? -1) + 1)
            self.run = st
            if !self.queue.isEmpty { self.flush(force: force) }
        }
    }

    /// AES-GCM con IV de 12 bytes; ct = cifrado + etiqueta (como WebCrypto). Devuelve { iv, ct } en base64.
    static func seal(_ key: SymmetricKey, _ text: String) -> [String: String]? {
        guard let box = try? AES.GCM.seal(Data(text.utf8), using: key) else { return nil }
        return ["iv": Data(box.nonce).base64EncodedString(), "ct": (box.ciphertext + box.tag).base64EncodedString()]
    }

    private func post(_ rows: [[String: Any]], retry: Bool, done: @escaping (Bool) -> Void) {
        guard let s = run, let url = URL(string: s.sb + "/rest/v1/pings"), let ses = session,
              let body = try? JSONSerialization.data(withJSONObject: rows) else { return done(false) }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.httpBody = body
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(s.key, forHTTPHeaderField: "apikey")
        req.setValue("Bearer " + ses.access, forHTTPHeaderField: "Authorization")
        req.setValue("resolution=merge-duplicates,return=minimal", forHTTPHeaderField: "Prefer")
        URLSession.shared.dataTask(with: req) { [weak self] _, resp, _ in
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            DispatchQueue.main.async {
                if code == 401 && retry {
                    self?.refreshSession { ok in ok ? self?.post(rows, retry: false, done: done) : done(false) }
                } else {
                    done((200..<300).contains(code))
                }
            }
        }.resume()
    }

    /// Renueva la sesión de Supabase; la nueva se devuelve a la web al volver a primer plano.
    private func refreshSession(_ done: @escaping (Bool) -> Void) {
        guard let s = run, let ses = session,
              let url = URL(string: s.sb + "/auth/v1/token?grant_type=refresh_token") else { return done(false) }
        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["refresh_token": ses.refresh])
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue(s.key, forHTTPHeaderField: "apikey")
        URLSession.shared.dataTask(with: req) { [weak self] data, _, _ in
            DispatchQueue.main.async {
                guard let data, let o = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                      let a = o["access_token"] as? String, let r = o["refresh_token"] as? String else { return done(false) }
                self?.session = (a, r)
                done(true)
            }
        }.resume()
    }

    // MARK: utilidades

    private func js(_ code: String) {
        DispatchQueue.main.async { [weak self] in self?.web?.evaluateJavaScript(code, completionHandler: nil) }
    }
}

func json(_ o: Any) -> String {
    guard let d = try? JSONSerialization.data(withJSONObject: o), let s = String(data: d, encoding: .utf8) else { return "null" }
    return s
}
