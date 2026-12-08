import AVFoundation
import SwiftUI

/// Brodi para iPhone: la interfaz es la misma web (brodiapp.github.io) dentro de la app;
/// lo nativo es lo que la web no puede hacer: GPS con la pantalla bloqueada, audio aunque el móvil
/// esté en silencio y, más adelante, notificaciones y Live Activities.
@main
struct BrodiApp: App {
    @Environment(\.scenePhase) private var phase

    init() {
        /* los mensajes de voz suenan aunque el iPhone esté en silencio, mezclados con tu música */
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.mixWithOthers, .duckOthers])
    }

    var body: some Scene {
        WindowGroup {
            WebView()
                .ignoresSafeArea()
                .background(Color(red: 0.12, green: 0.118, blue: 0.114))
        }
        .onChange(of: phase) { _, p in
            Tracker.shared.setActive(p == .active)
        }
    }
}
