import Foundation

/// Geometría del recorrido: misma lógica que src/lib/geo.js (hav, prep, snap), portada 1:1.
enum Geo {
    static let rad = Double.pi / 180

    static func hav(_ a: (Double, Double), _ b: (Double, Double)) -> Double {
        let dl = (b.0 - a.0) * rad, dn = (b.1 - a.1) * rad
        let h = pow(sin(dl / 2), 2) + cos(a.0 * rad) * cos(b.0 * rad) * pow(sin(dn / 2), 2)
        return 12_742_000 * asin(sqrt(h))
    }
}

struct Course {
    let pts: [(Double, Double)]
    let cum: [Double]
    let len: Double
    private let kx: Double
    private let xy: [(Double, Double)]

    /// Igual que prep(): longitud acumulada, ajustada a la distancia oficial si difiere menos de un 4 %.
    init?(pts raw: [[Double]], target: Double) {
        guard raw.count > 1 else { return nil }
        pts = raw.map { ($0[0], $0[1]) }
        var c: [Double] = [0]
        for i in 1..<pts.count { c.append(c[i - 1] + Geo.hav(pts[i - 1], pts[i])) }
        let total = c.last ?? 1
        let k = target > 0 && abs(target / total - 1) < 0.04 ? target / total : 1
        cum = c.map { $0 * k }
        len = cum.last ?? 0
        kx = cos(pts[0].0 * Geo.rad) * 111_320
        let p0 = pts[0], kxv = kx
        xy = pts.map { (($0.1 - p0.1) * kxv, ($0.0 - p0.0) * 110_540) }
    }

    /// Punto del recorrido más cercano dentro de [from, to] metros: distancia recorrida y separación.
    func snap(_ la: Double, _ lo: Double, from: Double = 0, to: Double = .infinity) -> (d: Double, off: Double) {
        let p = ((lo - pts[0].1) * kx, (la - pts[0].0) * 110_540)
        var best = Double.infinity, bd = from
        for i in 1..<xy.count {
            if cum[i] < from || cum[i - 1] > to { continue }
            let a = xy[i - 1], b = xy[i]
            let vx = b.0 - a.0, vy = b.1 - a.1
            let L = max(vx * vx + vy * vy, 1e-9)
            let f = min(max(((p.0 - a.0) * vx + (p.1 - a.1) * vy) / L, 0), 1)
            let qx = a.0 + vx * f - p.0, qy = a.1 + vy * f - p.1
            let dd = qx * qx + qy * qy
            if dd < best {
                best = dd
                bd = cum[i - 1] + (cum[i] - cum[i - 1]) * f
            }
        }
        return (min(max(bd, from), min(to, len)), sqrt(best))
    }
}
