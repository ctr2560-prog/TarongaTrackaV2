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

# The filter chain, with the limiter value left open for the retry loop below.
#
# ⚠⚠ start_duration IS WHAT REMOVES THE KEYBOARD AND MOUSE CLICKS, AND IT IS THE WHOLE TRICK.
#    Without it, silenceremove stops trimming at the FIRST sample above the threshold — and the
#    click of the spacebar starting the take is far above it. Measured on animal-kangaroo: the
#    shipped clip was 1.77s of which the first 1.08s was a click at 0.05s followed by room tone,
#    and the student heard every bit of it before the word. start_duration=0.10 says "non-silence
#    only counts as the start once it has lasted 0.10s", so a few-millisecond click is stepped
#    over and trimming continues to the actual speech. Same clip now: 0.72s, all of it the word.
#    🚫 Do not lower start_duration to "trim less aggressively"; that is what lets clicks back in.
#
# ⚠️ The two afades are 20ms each and are belt-and-braces: a cut that lands mid-waveform is a
#    click of its own, however clean the trim was.
# ⚠️ highpass at 85Hz removes handling rumble and desk thumps that make speech sound boxy.
#    highshelf +3dB at 3kHz lifts consonants, which is what carries on a phone speaker outdoors.
# ⚠️ THE 11kHz CEILING IS IN THE SOURCE AND CANNOT BE FIXED HERE. The browser's MediaRecorder
#    already band-limits the take, so no amount of re-encoding recovers anything above it —
#    confirmed on a spectrogram of the raw .webm. What the bitrate rise buys is the removal of
#    codec grain below that, not more bandwidth.
#
# ⚠⚠ THE HEAD AND THE TAIL NEED DIFFERENT RULES, AND USING ONE FOR BOTH CUTS WORDS OFF THE
#    END. The head can be brutal: the click is separated from the first word by room tone, so
#    start_duration=0.10 steps over it safely. Applying that same 0.10 to the tail ATE SPEECH -
#    wd-offline came out at 2.95s for a twelve-word line, 4.07 words/sec against a corpus norm
#    of ~3.5, and the gentler tail below restores it to 3.90s and 3.08 w/s. A final consonant
#    is shorter than 0.10s and vanishes under the head's rule; a click is shorter still, which
#    is why the tail uses 0.03s and leans on the fade instead.
#    🚫 Do not collapse HEAD and TAIL back into one variable.
HEAD="silenceremove=start_periods=1:start_duration=0.10:start_silence=0.15:start_threshold=-40dB:detection=peak"
TAIL="silenceremove=start_periods=1:start_duration=0.03:start_silence=0.15:start_threshold=-45dB:detection=peak"
CHAIN="highpass=f=85,$HEAD,areverse,$TAIL,afade=t=in:st=0:d=0.02,areverse,afade=t=in:st=0:d=0.02,highshelf=f=3000:g=3,loudnorm=I=-16:TP=-1.5:LRA=11,alimiter=level=disabled:limit="

TMP="$(mktemp -d)"; trap 'rm -rf "$TMP"' EXIT
echo "Converting ${#KEYS[@]} takes from the '$PACK' pack…"
for k in "${KEYS[@]}"; do
  # silenceremove top and tail, then loudnorm, then a brickwall limiter. Mono 48kHz 48kbps AAC:
  # speech, heard on a phone speaker outdoors. ⚠️ `-ar` is pinned because the browser records at
  # whatever the microphone runs at — a 96kHz interface produced 96kHz clips, which is pointless
  # for speech and makes the shipped files depend on whose hardware recorded them.
  #
  # ⚠⚠ THE alimiter IS NOT OPTIONAL, AND loudnorm's TP=-1.5 DOES NOT REPLACE IT. Run in a single
  #    pass, loudnorm's true-peak limiter is an estimate and it overshoots. Measured on a real
  #    session: 4 of 39 clips decoded ABOVE full scale — wd-welcome at +2.8 dBFS, wd-making +2.0,
  #    wd-nofilm +1.3, wd-offline +1.1 — which is audible distortion on a phone speaker. The
  #    files do not look clipped (astats flat factor 0), so this is invisible unless you measure
  #    the decoded peak. limit=0.708 is about -3 dBFS, and the headroom is NOT generosity:
  #    AAC at 48kbps reconstructs peaks above what it was fed, so a -2 dBFS limit still let
  #    three clips decode over full scale. -3 dBFS lands every one of the 39 between -0.7 and
  #    -6 dBFS, and costs about 0.3 dB of mean loudness on the loudest lines.
  #    🚫 Do not remove it on the grounds that loudnorm already has TP.
  # ⚠⚠ ENCODE, THEN MEASURE THE DECODED PEAK, THEN TIGHTEN IF IT OVERSHOT. A fixed limiter
  #    value cannot hold this: AAC at 48kbps reconstructs peaks ABOVE what it was fed, and how
  #    far depends on the clip. Measured on a real session at limit=0.708 (-3 dBFS), 38 of 39
  #    landed under full scale and word-happy decoded at +0.97 dBFS - a short, quietly read take
  #    that loudnorm boosts hard, overshooting by nearly 5 dB. 🚫 Do not replace this loop with
  #    a single magic number; the next quiet one-word take will break it again.
  lim=0.708
  for attempt in 1 2 3 4; do
    "$FF" -hide_banner -loglevel error -y -i "$TAKES/$k.webm" \
      -af "$CHAIN$lim" -ar 48000 -ac 1 -c:a aac -b:a 96k "$TMP/$k.m4a"
    [ -s "$TMP/$k.m4a" ] || { echo "✗ $k produced an empty file — re-record it."; exit 1; }
    peak=$({ "$FF" -i "$TMP/$k.m4a" -af astats=metadata=1 -f null - 2>&1 || true; } \
            | awk -F': ' '/Peak level dB/{print $2; exit}')
    awk "BEGIN{exit !($peak > -0.5)}" || break
    lim=$(awk "BEGIN{printf \"%.3f\", $lim * 0.794}")      # another 2 dB of headroom
    [ "$attempt" -lt 4 ] || { echo "✗ $k still peaks at $peak dBFS after four passes."; exit 1; }
  done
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
