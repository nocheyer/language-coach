import SwiftUI
import WebKit

/// The language coach site (Today, Talk, Phrases, Feedback, Lessons) full screen. The site handles sign-in itself and
/// its session cookie lives in the default website data store, so it survives relaunches.
struct CoachWebView: UIViewRepresentable {
    @Binding var reloadToken: Int

    /// Your deployed site, from COACH_HOST in Config.xcconfig (for example your-app.vercel.app, no https://).
    static var home: URL {
        guard let host = (Bundle.main.object(forInfoDictionaryKey: "CoachHost") as? String)?
            .trimmingCharacters(in: .whitespaces), !host.isEmpty, host != "your-app.vercel.app",
              let url = URL(string: "https://\(host)/") else {
            fatalError("Set COACH_HOST in ios/Config.xcconfig to your deployed site, e.g. your-app.vercel.app")
        }
        return url
    }

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true                 // episode audio and the partner's voice play in the page
        config.mediaTypesRequiringUserActionForPlayback = []    // the drill's "listen" and the partner start without a second tap
        config.allowsAirPlayForMediaPlayback = true
        config.applicationNameForUserAgent = "CoachApp"
        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.allowsBackForwardNavigationGestures = true
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false
        web.backgroundColor = UIColor(red: 245 / 255, green: 238 / 255, blue: 227 / 255, alpha: 1)
        web.scrollView.backgroundColor = web.backgroundColor
        let refresh = UIRefreshControl()
        refresh.tintColor = UIColor(red: 107 / 255, green: 93 / 255, blue: 82 / 255, alpha: 1)
        refresh.addTarget(context.coordinator, action: #selector(Coordinator.pulled(_:)), for: .valueChanged)
        web.scrollView.refreshControl = refresh
        context.coordinator.web = web
        web.load(URLRequest(url: Self.home))
        return web
    }

    func updateUIView(_ web: WKWebView, context: Context) {
        if context.coordinator.lastReload != reloadToken {
            context.coordinator.lastReload = reloadToken
            if web.url?.host == Self.home.host { web.reload() } else { web.load(URLRequest(url: Self.home)) }
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        var parent: CoachWebView
        weak var web: WKWebView?
        var lastReload = 0

        init(_ p: CoachWebView) { parent = p; lastReload = p.reloadToken }

        @objc func pulled(_ rc: UIRefreshControl) {
            if web?.url?.host == CoachWebView.home.host { web?.reload() } else { web?.load(URLRequest(url: CoachWebView.home)) }
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.8) { rc.endRefreshing() }
        }

        // The voice partner and voice memos use the microphone. iOS asks once for the app (Info.plist text); after
        // that the site gets it without a second web prompt each time.
        func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                     initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                     decisionHandler: @escaping @MainActor (WKPermissionDecision) -> Void) {
            decisionHandler(origin.host == CoachWebView.home.host ? .grant : .prompt)
        }

        func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { return decisionHandler(.allow) }
            // Links off the coach site (and mailto/tel) open outside the app.
            let web = ["http", "https"].contains(url.scheme ?? "")
            if !web, !["about", "blob", "data"].contains(url.scheme ?? "") {
                decisionHandler(.cancel)
                UIApplication.shared.open(url)
                return
            }
            if web, let host = url.host, host != CoachWebView.home.host, action.targetFrame?.isMainFrame ?? true {
                decisionHandler(.cancel)
                UIApplication.shared.open(url)
                return
            }
            decisionHandler(.allow)
        }

        // target="_blank" / window.open: same rule, never a blank new web view.
        func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url {
                if url.host == CoachWebView.home.host { webView.load(action.request) } else { UIApplication.shared.open(url) }
            }
            return nil
        }

        func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                     completionHandler: @escaping @MainActor () -> Void) {
            present(UIAlertController(title: nil, message: message, preferredStyle: .alert), ok: { completionHandler() })
        }

        func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo,
                     completionHandler: @escaping @MainActor (Bool) -> Void) {
            present(UIAlertController(title: nil, message: message, preferredStyle: .alert), ok: { completionHandler(true) }, cancel: { completionHandler(false) })
        }

        private func present(_ a: UIAlertController, ok: @escaping () -> Void, cancel: (() -> Void)? = nil) {
            if let cancel { a.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in cancel() }) }
            a.addAction(UIAlertAction(title: "OK", style: .default) { _ in ok() })
            guard let root = web?.window?.rootViewController else { ok(); return }
            var top = root
            while let p = top.presentedViewController { top = p }
            top.present(a, animated: true)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            showOffline(webView, error)
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            showOffline(webView, error)
        }

        // A page that crashed in the background (memory pressure) comes back instead of staying blank.
        func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
            webView.load(URLRequest(url: CoachWebView.home))
        }

        private func showOffline(_ web: WKWebView, _ error: Error) {
            let code = (error as NSError).code
            guard code != NSURLErrorCancelled, code != 102 /* frame load interrupted: a download or handed-off link */ else { return }
            let html = """
            <meta name=viewport content="width=device-width,initial-scale=1">
            <body style="font:17px -apple-system;color:#6B5D52;text-align:center;padding:40vh 24px 0;background:#F5EEE3">
            Can't reach your coach right now.<br><br>Pull down to try again.</body>
            """
            web.loadHTMLString(html, baseURL: nil)
        }
    }
}
