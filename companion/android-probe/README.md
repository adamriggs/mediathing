# MediaThing Android media-session probe

Development-only, offline Android 8+ (target API 32 for the Android 12 test TV). No network permission, dependencies, playback controls, or notification content collection. Explicitly grant notification listener access in Android settings; only six previously verified streaming packages are included. The listener replaces a single private JSON file every three seconds while connected. The file is not a history; its timestamp can be stale if Android suspends or kills the process. `interactive` means Android reports the device interactive, not guaranteed physical screen state. All position and metadata fields are reported by the app and may be missing or wrong. Do not treat session ordering as proof of foreground app. Revoke access and uninstall when the test is finished.

Build from this directory with `bash build.sh` after Android Studio has installed an SDK platform and build tools. The script uses Studio's JDK by default, or JAVA_HOME if set. No Gradle project or dependency downloads. This debug APK is not intended for release. Signing key resides outside the repo in ~/.android/mediathing-probe-debug.keystore; don't commit it. Build script does not install anything automatically.

Install: `adb -s 192.168.0.140:5555 install -r build/mediathing-probe.apk`

Open: `adb -s 192.168.0.140:5555 shell am start -n org.mediathing.probe/.MainActivity`

Grant MediaThing Probe access manually. Leave Google TV's own access unchanged. Return to a streaming app and play something. Read the newest sample:

`adb -s 192.168.0.140:5555 shell run-as org.mediathing.probe cat files/latest.json`

If file missing, check permission and listener startup; don't use privileged grants as a substitute for testing normal user authorization. If TV asleep, the sample may not update. Check timestamp. End test: revoke access in Settings, uninstall with `adb -s 192.168.0.140:5555 uninstall org.mediathing.probe`, then disable USB debugging when no further diagnostics are needed.
