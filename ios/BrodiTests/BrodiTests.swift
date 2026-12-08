import CryptoKit
import XCTest
@testable import Brodi

final class BrodiTests: XCTestCase {
    /// El formato cifrado debe ser el de la web: iv de 12 bytes y ct = cifrado + etiqueta de 16 bytes.
    func testSealMatchesWebFormat() throws {
        let key = SymmetricKey(size: .bits256)
        let box = try XCTUnwrap(Tracker.seal(key, "{\"d\":1200,\"r\":7}"))
        let iv = try XCTUnwrap(Data(base64Encoded: box["iv"]!)), ct = try XCTUnwrap(Data(base64Encoded: box["ct"]!))
        XCTAssertEqual(iv.count, 12)
        let sealed = try AES.GCM.SealedBox(nonce: AES.GCM.Nonce(data: iv), ciphertext: ct.dropLast(16), tag: ct.suffix(16))
        XCTAssertEqual(String(data: try AES.GCM.open(sealed, using: key), encoding: .utf8), "{\"d\":1200,\"r\":7}")
    }

    /// Proyección sobre el recorrido, como snap() en src/lib/geo.js.
    func testSnapAlongStraightCourse() throws {
        let pts = (0...100).map { [41.0, 2.0 + Double($0) * 0.001] }
        let c = try XCTUnwrap(Course(pts: pts, target: 0))
        XCTAssertEqual(c.len, Geo.hav((41, 2), (41, 2.1)), accuracy: 1)
        let s = c.snap(41.0002, 2.05)
        XCTAssertEqual(s.d, c.len / 2, accuracy: 5)
        XCTAssertEqual(s.off, 22, accuracy: 2)
    }
}
