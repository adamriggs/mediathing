#!/usr/bin/env bash
set -euo pipefail
TV=${MEDIATHING_ADB_TARGET:-192.168.0.140:5555}
case "${1:-}" in
  plex) pkg=com.plexapp.android;; youtube) pkg=com.google.android.youtube.tv;; netflix) pkg=com.netflix.ninja;;
  apple-tv) pkg=com.apple.atve.androidtv.appletv;; prime-video) pkg=com.amazon.amazonvideo.livingroom;; disney-plus) pkg=com.disney.disneyplus;;
  *) echo 'Usage: playback-probe.sh {plex|youtube|netflix|apple-tv|prime-video|disney-plus} {pause|play|back10|forward10}' >&2; exit 2;;
esac
case "${2:-}" in pause|play|back10|forward10) action=$2;; *) echo 'Unknown action' >&2; exit 2;; esac
id=$(python3 -c 'import uuid; print(uuid.uuid4())')
# Atomic publication in private app storage. Never overwrite an outstanding request.
printf '%s %s %s\n' "$id" "$pkg" "$action" | adb -s "$TV" shell -T "run-as org.mediathing.probe sh -c 'umask 077; mkdir -p files; test ! -e files/playback-request.txt || exit 3; cat > files/playback-request.tmp && mv files/playback-request.tmp files/playback-request.txt'"
for i in $(seq 1 12); do
  sleep 1
  receipt=$(adb -s "$TV" shell run-as org.mediathing.probe cat files/playback-receipt.json 2>/dev/null || true)
  if printf '%s' "$receipt" | python3 -c 'import sys,json; d=json.load(sys.stdin); sys.exit(0 if d.get("id")==sys.argv[1] else 1)' "$id" 2>/dev/null; then
    printf '%s\n' "$receipt"
    echo '--- Subsequent observed snapshot ---'
    sleep 4
    adb -s "$TV" shell run-as org.mediathing.probe cat files/latest.json
    exit 0
  fi
done
echo 'No matching receipt. Check TV before any further commands; do not automatically retry.' >&2
exit 1
