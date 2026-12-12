#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$PWD"
SDK="${ANDROID_SDK_ROOT:-${ANDROID_HOME:-$HOME/Library/Android/sdk}}"
JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export JAVA_HOME
export PATH="$JAVA_HOME/bin:$PATH"
if [[ ! -x "$JAVA_HOME/bin/javac" ]]; then echo "Missing JDK: $JAVA_HOME" >&2; exit 1; fi
# Select the newest installed stable numeric platform and build-tools release.
choose() { python3 - "$1" "$2" <<'PY'
import os, re, sys
folder, prefix = sys.argv[1:]
try: names = os.listdir(folder)
except OSError: names = []
pattern = re.compile(re.escape(prefix) + r'(\d+(?:\.\d+)*)$')
valid = []
for n in names:
    m = pattern.fullmatch(n)
    if m and os.path.isdir(os.path.join(folder,n)):
        valid.append((tuple(map(int, m.group(1).split('.'))), n))
if not valid: sys.exit('No installed stable SDK component in ' + folder)
print(os.path.join(folder, max(valid)[1]))
PY
}
PLATFORM="${MEDIATHING_ANDROID_PLATFORM:-$(choose "$SDK/platforms" android-)}"
TOOLS="${MEDIATHING_ANDROID_BUILD_TOOLS:-$(choose "$SDK/build-tools" '')}"
for f in "$PLATFORM/android.jar" "$TOOLS/aapt2" "$TOOLS/d8" "$TOOLS/zipalign" "$TOOLS/apksigner"; do
  [[ -f "$f" ]] || { echo "Missing SDK component: $f" >&2; exit 1; }
done
printf 'Using SDK platform: %s\nBuild tools: %s\n' "$PLATFORM" "$TOOLS"
OUT="$ROOT/build"
mkdir -p "$OUT"
WORK=$(mktemp -d "$OUT/work.XXXXXX")
trap 'rm -rf "$WORK"' EXIT
mkdir "$WORK/classes" "$WORK/dex"
"$JAVA_HOME/bin/javac" --release 8 -classpath "$PLATFORM/android.jar" -d "$WORK/classes" src/org/mediathing/probe/*.java
(cd "$WORK/classes" && jar cf "$WORK/classes.jar" .)
"$TOOLS/d8" --lib "$PLATFORM/android.jar" --min-api 26 --output "$WORK/dex" "$WORK/classes.jar"
"$TOOLS/aapt2" link -I "$PLATFORM/android.jar" --manifest AndroidManifest.xml -o "$WORK/unsigned.apk"
(cd "$WORK/dex" && zip -q "$WORK/unsigned.apk" classes*.dex)
"$TOOLS/zipalign" -f 4 "$WORK/unsigned.apk" "$WORK/aligned.apk"
KEY="$HOME/.android/mediathing-probe-debug.keystore"
umask 077
mkdir -p "$(dirname "$KEY")"
if [[ ! -f "$KEY" ]]; then
  "$JAVA_HOME/bin/keytool" -genkeypair -keystore "$KEY" -storepass android -keypass android -alias mediathing-probe -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=MediaThing Local Debug,O=Development,C=US'
fi
"$TOOLS/apksigner" sign --ks "$KEY" --ks-key-alias mediathing-probe --ks-pass pass:android --key-pass pass:android --out "$WORK/signed.apk" "$WORK/aligned.apk"
"$TOOLS/apksigner" verify "$WORK/signed.apk"
cp "$WORK/signed.apk" "$OUT/mediathing-probe.apk"
echo "Built $OUT/mediathing-probe.apk (local debug build only)"
