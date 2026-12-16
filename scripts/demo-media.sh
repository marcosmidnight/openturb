#!/bin/sh
# Generate the demo video used by the site and examples (needs ffmpeg).
# Output: site/public/media/demo.mp4 and an adaptive HLS ladder in site/public/media/hls/.
#
#   npm run media                         # synthetic title-card video
#   SRC=~/Videos/clip.mp4 npm run media   # use your own clip (silent track added if it has no audio)
set -eu
OUT="${1:-site/public/media}"
FONT="${FONT:-$([ -n "${SRC:-}" ] || fc-match -f '%{file}' 'sans:bold')}"
mkdir -p "$OUT/hls"
D=48
title() { echo "drawtext=fontfile=$FONT:text='$1':fontcolor=0xF2F5F9:fontsize=64:x=(w-text_w)/2:y=h*0.36:enable='between(t,$2,$3)'"; }
sub() { echo "drawtext=fontfile=$FONT:text='$1':fontcolor=0x8A92A0:fontsize=30:x=(w-text_w)/2:y=h*0.36+90:enable='between(t,$2,$3)'"; }
VF="drawgrid=w=40:h=40:t=1:c=0x1A1F28@0.9,\
$(title 'OpenTurb' 0 8),$(sub 'open-source VSL player' 0 8),\
$(title 'The hook' 8 18),$(sub 'grab attention in the first seconds' 8 18),\
$(title 'The problem' 18 28),$(sub 'make it personal' 18 28),\
$(title 'The solution' 28 38),$(sub 'show the transformation' 28 38),\
$(title 'The offer' 38 $D),$(sub 'click the button below' 38 $D),\
drawtext=fontfile=$FONT:text='%{eif\:floor(t/60)\:d\:2}\:%{eif\:mod(floor(t),60)\:d\:2}':fontcolor=0x5AC8FA:fontsize=34:x=48:y=40"
if [ -n "${SRC:-}" ]; then
  if ffprobe -v error -select_streams a -show_entries stream=index -of csv=p=0 "$SRC" | grep -q .; then AUDIO="-map 0:a:0"; EXTRA=""; else AUDIO="-map 1:a"; EXTRA="-f lavfi -i anullsrc=r=44100:cl=stereo"; fi
  # shellcheck disable=SC2086
  ffmpeg -y -loglevel error -i "$SRC" $EXTRA \
    -map 0:v:0 $AUDIO -shortest -vf "scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,fps=30" \
    -c:v libx264 -preset slow -crf 30 -maxrate 2500k -bufsize 5000k -pix_fmt yuv420p -g 60 -keyint_min 60 -sc_threshold 0 \
    -c:a aac -b:a 64k -movflags +faststart "$OUT/demo.mp4"
else
ffmpeg -y -loglevel error \
  -f lavfi -i "color=c=0x0B0D11:s=1280x720:r=30:d=$D" \
  -f lavfi -i "sine=frequency=220:sample_rate=44100:duration=$D" \
  -filter_complex "[0:v]$VF[v];[1:a]volume=0.08,afade=t=in:d=1,afade=t=out:st=$((D-2)):d=2[a]" \
  -map "[v]" -map "[a]" -c:v libx264 -preset slow -crf 30 -pix_fmt yuv420p -g 60 -keyint_min 60 -sc_threshold 0 \
  -c:a aac -b:a 64k -movflags +faststart "$OUT/demo.mp4"
fi
rm -f "$OUT"/hls/*
ffmpeg -y -loglevel error -i "$OUT/demo.mp4" \
  -filter_complex "[0:v]split=2[a][b];[a]scale=640:360[v360];[b]copy[v720]" \
  -map "[v360]" -map 0:a -map "[v720]" -map 0:a \
  -c:v libx264 -preset slow -pix_fmt yuv420p -g 60 -keyint_min 60 -sc_threshold 0 \
  -b:v:0 250k -maxrate:v:0 300k -bufsize:v:0 500k -b:v:1 600k -maxrate:v:1 700k -bufsize:v:1 1200k \
  -c:a aac -b:a 64k -f hls -hls_time 6 -hls_playlist_type vod -hls_segment_filename "$OUT/hls/%v_%03d.ts" \
  -master_pl_name index.m3u8 -var_stream_map "v:0,a:0,name:360p v:1,a:1,name:720p" "$OUT/hls/%v.m3u8"
ffmpeg -y -loglevel error -ss 1 -i "$OUT/demo.mp4" -frames:v 1 -q:v 4 "$OUT/poster.jpg"
du -sh "$OUT"
