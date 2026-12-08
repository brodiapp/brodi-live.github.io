import SwiftUI
import WebKit

/// La web de Brodi dentro de la app, con un puente (`brodi`) para el GPS nativo.
struct WebView: UIViewRepresentable {
    static let home = URL(string: "https://brodiapp.github.io/?app=ios")!

    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.allowsInlineMediaPlayback = true
        cfg.mediaTypesRequiringUserActionForPlayback = [] // los mensajes suenan solos
        cfg.userContentController.add(context.coordinator, name: "brodi")
        cfg.websiteDataStore = .default()
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.isOpaque = false
        wv.backgroundColor = .clear
        wv.scrollView.contentInsetAdjustmentBehavior = .never
        wv.allowsBackForwardNavigationGestures = false
        wv.uiDelegate = context.coordinator
        wv.navigationDelegate = context.coordinator
        Tracker.shared.web = wv
        wv.load(URLRequest(url: Self.home))
        return wv
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKScriptMessageHandler, WKUIDelegate, WKNavigationDelegate {
        func userContentController(_ uc: WKUserContentController, didReceive message: WKScriptMessage) {
            guard let body = message.body as? [String: Any], let t = body["t"] as? String else { return }
            switch t {
            case "gps": Tracker.shared.setGPS(body["on"] as? Bool ?? false)
            case "pos": Tracker.shared.onePosition()
            case "state": Tracker.shared.setState(body["run"] as? [String: Any], background: body["bg"] as? Bool ?? false)
            default: break
            }
        }

        /* micrófono para las notas de voz, solo para la propia web */
        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                     initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                     decisionHandler: @escaping (WKPermissionDecision) -> Void) {
            decisionHandler(origin.host == "brodiapp.github.io" ? .grant : .deny)
        }

        /* enlaces de fuera (Strava, fuentes oficiales…) en Safari */
        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            if let url = action.request.url, let host = url.host,
               host != "brodiapp.github.io", action.navigationType == .linkActivated || action.targetFrame == nil {
                UIApplication.shared.open(url)
                return decisionHandler(.cancel)
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url { UIApplication.shared.open(url) }
            return nil
        }
    }
}
