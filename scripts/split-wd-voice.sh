#!/usr/bin/env bash
# split-wd-voice.sh — turn ONE recording of all 22 Wildest Dreams lines into the 22 clips.
#
# Record yourself reading scripts/wd-voice-script.txt straight through, in order, leaving a
# clear pause (about a second of silence) between each line. Then:
#
#     bash scripts/split-wd-voice.sh ~/Desktop/wd-voice.m4a
#
# It splits on the pauses, checks it found exactly 22 pieces, evens out the loudness and
# writes public/voice/{key}.m4a with the names the app expects. Nothing is overwritten until
# all 22 are confirmed, so a bad take cannot half-replace the set.
#
# ⚠️ ORDER IS EVERYTHING. The pieces are matched to keys by position, so a line read out of
#    order, skipped, or said twice puts every clip after it under the wrong name. The summary
#    at the end prints each key with its line and duration — read it before trusting the set.
#
# If it finds the wrong number of pieces, the usual causes are a pause under a second, a noisy
# room, or a cough between lines. Raise NOISE (quieter room) or GAP (longer pauses) and re-run:
#     NOISE=-40dB GAP=0.8 bash scripts/split-wd-voice.sh <file>
set -euo pipefail

SRC="${1:-}"
[ -n "$SRC" ] && [ -f "$SRC" ] || { echo "usage: bash scripts/split-wd-voice.sh <recording>"; exit 1; }

FF="$(command -v ffmpeg || echo /opt/homebrew/bin/ffmpeg)"
[ -x "$FF" ] || { echo "ffmpeg not found. brew install ffmpeg"; exit 1; }

NOISE="${NOISE:--35dB}"    # anything quieter than this counts as silence
GAP="${GAP:-0.6}"          # a silence this long or longer is treated as a break
PAD="${PAD:-0.12}"         # kept either side of each line so nothing is clipped off
OUT="public/voice"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# The keys, in the order they are read. Must match `voice:` in modes/wildest-dreams/content.js.
KEYS=(animal-koala animal-kangaroo animal-giraffe animal-chimpanzee animal-lion animal-gorilla
      animal-rhino animal-tiger
      focus-like focus-see focus-hear focus-notice focus-feel focus-other
      word-happy word-excited word-wow word-look word-fav word-amazing word-calm word-funny)
LINES=("Koala" "Kangaroo" "Giraffe" "Chimpanzee" "Lion" "Gorilla" "Rhino" "Tiger"
       "What I like" "What I see" "What I hear" "What I notice" "How I feel" "Something else"
       "Happy" "Excited" "Wow" "Look at that" "My favourite" "Amazing" "Calm" "Funny")

echo "Reading $SRC …"
DUR=$({ "$FF" -i "$SRC" -hide_banner 2>&1 || true; } | awk -F'[:,]' '/Duration/{print ($2*3600)+($3*60)+$4; exit}')
echo "  length ${DUR}s · silence over ${GAP}s below ${NOISE} is a break"

"$FF" -hide_banner -nostats -i "$SRC" -af "silencedetect=noise=${NOISE}:d=${GAP}" -f null - 2>"$TMP/log" || true

# Turn the silences into speech segments: a segment runs from the end of one silence to the
# start of the next.
python3 - "$TMP/log" "$DUR" "$PAD" > "$TMP/segments" <<'PY'
import re, sys
log, dur, pad = open(sys.argv[1]).read(), float(sys.argv[2]), float(sys.argv[3])
starts = [float(x) for x in re.findall(r'silence_start: *(-?[\d.]+)', log)]
ends    = [float(x) for x in re.findall(r'silence_end: *(-?[\d.]+)', log)]
bounds = []
cur = 0.0 if (not ends or (starts and starts[0] <= 0.05)) else 0.0
if ends and (not starts or ends[0] < starts[0]):
    cur = ends.pop(0)          # the file opens with silence
for i, st in enumerate(starts):
    if st > cur + 0.05: bounds.append((cur, st))
    cur = ends[i] if i < len(ends) else dur
if cur < dur - 0.05: bounds.append((cur, dur))
for a, b in bounds:
    print(f"{max(0.0, a-pad):.3f} {max(0.05, (b-a)+2*pad):.3f}")
PY

N=$(wc -l < "$TMP/segments" | tr -d ' ')
echo "  found $N pieces"
if [ "$N" -ne "${#KEYS[@]}" ]; then
  echo
  echo "✗ Expected ${#KEYS[@]} lines but found $N."
  echo "  Nothing has been written. Try:  NOISE=-40dB GAP=0.8 bash $0 \"$SRC\""
  echo "  (and check you read every line once, in order)"
  exit 1
fi

mkdir -p "$TMP/out"
i=0
while read -r ss t; do
  k="${KEYS[$i]}"
  # ⚠️ loudnorm so a line read softly is not half the volume of the next one. Mono 48k AAC,
  #    matching what the placeholder clips used — these play on a phone speaker outdoors.
  "$FF" -hide_banner -loglevel error -ss "$ss" -t "$t" -i "$SRC" \
        -af "loudnorm=I=-16:TP=-1.5:LRA=11" -ac 1 -c:a aac -b:a 48k "$TMP/out/$k.m4a"
  i=$((i+1))
done < "$TMP/segments"

mkdir -p "$OUT"
mv "$TMP"/out/*.m4a "$OUT"/
echo
echo "Wrote ${#KEYS[@]} clips to $OUT:"
i=0
while [ $i -lt ${#KEYS[@]} ]; do
  k="${KEYS[$i]}"; f="$OUT/$k.m4a"
  d=$({ "$FF" -i "$f" -hide_banner 2>&1 || true; } | awk -F'[:,]' '/Duration/{printf "%.2f", ($2*3600)+($3*60)+$4; exit}')
  flag=""
  if awk "BEGIN{exit !($d < 0.25 || $d > 4.0)}"; then flag="   ← check this one"; fi
  printf '  %-20s %5ss  "%s"%s\n' "$k.m4a" "$d" "${LINES[$i]}" "$flag"
  i=$((i+1))
done
echo
echo "Listen to a few, then: npm run build"
