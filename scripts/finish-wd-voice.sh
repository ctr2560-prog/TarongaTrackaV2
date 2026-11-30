#!/usr/bin/env bash
# finish-wd-voice.sh — turn the takes from the recorder page into the clips the app plays.
#
#   1. npm run dev
#   2. open http://localhost:5173/wd-recorder   and record all 22
#   3. bash scripts/finish-wd-voice.sh
#
# The page saves raw browser recordings (.webm) to tools/wd-recorder/takes/. This trims the
# silence off each end, evens out the loudness so a softly-read line is not half the volume of
# the next, and writes public/voice/{key}.m4a — the names and format the app expects.
#
# ⚠️ ALL 22 OR NOTHING. public/voice is only touched once every clip is present and converted,
#    so a half-finished session cannot leave the app with some real lines and some synthetic.
set -euo pipefail

TAKES="tools/wd-recorder/takes"
OUT="public/voice"
FF="$(command -v ffmpeg || echo /opt/homebrew/bin/ffmpeg)"
[ -x "$FF" ] || { echo "ffmpeg not found. brew install ffmpeg"; exit 1; }

# ⚠️ The keys come from the app's own data, never a list kept here — a second copy drifts the
#    first time a line changes. Pass a pack: wd (Wildest Dreams) or chrome (the app voice).
# ⚠️⚠️ vite-node, NOT node. The app's modules import without file extensions, which Vite
#    resolves and bare node does not. With `node` this printed nothing, and under `set -u` an
#    empty array aborts the script with NO message at all — it just exited 1 in silence.
PACK="${PACK:-${2:-chrome}}"
KEYLIST="$(npx --no-install vite-node scripts/voice-keys.mjs "$PACK" 2>/dev/null | tr -d '\r')"
[ -n "$KEYLIST" ] || { echo "Could not read the '$PACK' key list from the app data."; exit 1; }
KEYS=()
while IFS= read -r k; do [ -n "$k" ] && KEYS+=("$k"); done <<< "$KEYLIST"
[ ${#KEYS[@]} -gt 0 ] || { echo "No keys in the '$PACK' pack."; exit 1; }

missing=()
for k in "${KEYS[@]}"; do [ -s "$TAKES/$k.webm" ] || missing+=("$k"); done
if [ ${#missing[@]} -gt 0 ]; then
  echo "✗ ${#missing[@]} of ${#KEYS[@]} still to record:"
  printf '    %s\n' "${missing[@]}"
  echo "  Open http://localhost:5173/wd-recorder?pack=$PACK and finish those, then run this again."
  exit 1
fi

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
echo "Converting ${#KEYS[@]} takes from the '$PACK' pack…"
for k in "${KEYS[@]}"; do
  # silenceremove top and tail, then loudnorm. Mono 48kHz 48kbps AAC: speech, heard on a phone
  # speaker outdoors. ⚠️ `-ar` is pinned because the browser records at whatever the microphone
  # runs at — a 96kHz interface produced 96kHz clips, which is pointless for speech and makes
  # the shipped files depend on whose hardware recorded them.
  "$FF" -hide_banner -loglevel error -i "$TAKES/$k.webm" \
    -af "silenceremove=start_periods=1:start_silence=0.08:start_threshold=-45dB:detection=peak,areverse,silenceremove=start_periods=1:start_silence=0.08:start_threshold=-45dB:detection=peak,areverse,loudnorm=I=-16:TP=-1.5:LRA=11" \
    -ar 48000 -ac 1 -c:a aac -b:a 48k "$TMP/$k.m4a"
  [ -s "$TMP/$k.m4a" ] || { echo "✗ $k produced an empty file — re-record it."; exit 1; }
done

mkdir -p "$OUT"
mv "$TMP"/*.m4a "$OUT"/
echo
echo "Wrote ${#KEYS[@]} clips to $OUT:"
for k in "${KEYS[@]}"; do
  d=$({ "$FF" -i "$OUT/$k.m4a" -hide_banner 2>&1 || true; } | awk -F'[:,]' '/Duration/{printf "%.2f", ($2*3600)+($3*60)+$4; exit}')
  flag=""
  if awk "BEGIN{exit !($d < 0.20 || $d > 4.0)}"; then flag="   ← check this one"; fi
  printf '  %-20s %5ss%s\n' "$k.m4a" "$d" "$flag"
done
echo
echo "Listen back in the app, then commit public/voice."
