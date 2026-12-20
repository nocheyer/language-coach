# make testflight  archive, sign with the App Store Connect API key, upload to TestFlight (internal), wait for processing
# make asc-status  key, bundle id, app record, latest builds, internal group
# make asc-setup   register bundle id, create the internal group, add TESTER_EMAILS (needs the app record)
# make config      create Config.xcconfig from Config.xcconfig.example (then edit it)
# make build       compile-only check for the simulator (no signing)
# make open        open the project in Xcode
.PHONY: testflight asc-status asc-setup config build open
testflight:
	./scripts/testflight.sh
asc-status:
	./scripts/asc.py status
asc-setup:
	./scripts/asc.py setup
config:
	@[ -f Config.xcconfig ] || cp Config.xcconfig.example Config.xcconfig
build: config
	xcodebuild -project Coach.xcodeproj -scheme Coach -configuration Debug -destination "generic/platform=iOS Simulator" -derivedDataPath build/dd CODE_SIGNING_ALLOWED=NO build | grep -E "error:|warning:|BUILD (SUCCEEDED|FAILED)"
open: config
	open Coach.xcodeproj
