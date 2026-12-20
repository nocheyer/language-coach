# Optional: the coach as an iPhone app

You don't need this. The web app already works on a phone: open your site in Safari and use Share > Add to Home
Screen. This folder is a small SwiftUI shell around the same site for people who want a real app icon and a few things
a home-screen web app can't do as well:

- **Stays signed in.** The site's own login; its session cookie lives in the app's website data store.
- **Calls with your partner and voice memos.** iOS asks for the microphone once for the app, and the site gets it
  without a second web prompt each time.
- **Episodes keep playing with the screen locked** (background audio).
- Pull to refresh, reloads after 30+ minutes in the background so Today is today, and links off the site open in Safari.

The app loads whatever site you put in `COACH_HOST`. It has no code of its own beyond that.

## What you need

- A Mac with Xcode (free from the App Store).
- To put it on your own iPhone from Xcode: a free Apple ID works, but apps installed that way stop opening after
  7 days until you install again.
- To install through **TestFlight** (lasts 90 days per build, easy to share with a partner or family): a paid
  **Apple Developer Program** membership, because TestFlight runs through App Store Connect.

## Run it on your iPhone from Xcode

1. `cd ios && make config`, then edit `Config.xcconfig`: your team id (Xcode > Settings > Accounts shows it), a
   bundle id you own such as `com.yourname.languagecoach`, and `COACH_HOST` (your site without `https://`).
2. `make open`, plug in your iPhone, pick it as the run destination, and press Run.

## Ship to TestFlight (paid developer account)

1. Copy `asc.env.example` to `asc.env` and fill it in. Put your App Store Connect API key file
   (`AuthKey_XXXXXXXXXX.p8`) in `ios/.keys/`. Both are gitignored. Never commit them.
2. One time, by hand (Apple's API can't do this step): App Store Connect > Apps > + > New App. Platform iOS, any
   unused name (TestFlight-only apps are never public), your bundle id, SKU `languagecoach`.
3. Then:

```
make testflight    # archive, sign with the API key, upload, wait for processing
make asc-status    # bundle id, app record, builds, internal group
make build         # compile-only check, no signing
```

`TESTER_EMAILS` in `asc.env` are added to the internal TestFlight group. Each must be a user on your App Store
Connect team. Open TestFlight on the iPhone and tap Install.
