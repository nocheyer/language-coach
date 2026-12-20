import AVFoundation
import SwiftUI

@main
struct CoachApp: App {
    @Environment(\.scenePhase) private var scenePhase
    @State private var reloadToken = 0
    @State private var backgroundedAt: Date?

    init() {
        // Episodes keep playing with the screen locked or the app in the background (needs UIBackgroundModes audio
        // and the playback category). WebKit moves the session to play-and-record itself while the mic is live.
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
    }

    var body: some Scene {
        WindowGroup {
            CoachWebView(reloadToken: $reloadToken)
                .ignoresSafeArea()
                .background(Color(red: 245 / 255, green: 238 / 255, blue: 227 / 255))
                .preferredColorScheme(.light)
                .onChange(of: scenePhase) { _, phase in
                    // Back after a long break (a new day): reload so Today shows today's episode and drill.
                    if phase == .background { backgroundedAt = Date() }
                    if phase == .active, let t = backgroundedAt, Date().timeIntervalSince(t) > 30 * 60 { reloadToken += 1 }
                    if phase == .active { backgroundedAt = nil }
                }
        }
    }
}
