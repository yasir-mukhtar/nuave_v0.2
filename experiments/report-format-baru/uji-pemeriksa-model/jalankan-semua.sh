#!/bin/bash
# Uji penuh: tiap model x cara x 2 kali jalan. Model per baris berjalan bersamaan.
cd "$(dirname "$0")"; mkdir -p hasil
satu() { # model effort
  local m=$1 e=$2
  for cara in bagian utuh; do for k in 1 2; do
    f=hasil/$m-$cara-$k.json
    [ -s "$f" ] || node periksa-model.mjs $m $cara laporan-jebakan.md $f $e >> hasil/log.txt 2>&1 || echo "GAGAL $m $cara $k" >> hasil/log.txt
  done; done
}
satu gemini-4-neon medium &
satu gemini-4-hydrogen medium &
satu gemini-4-carbon medium &
satu gpt-6.1-terra medium &
satu qwen4-max medium &
satu claude-fable-5.2 low &
satu claude-opus-5.5 medium &
for m in gemini-decision-1 gpt-6-luna-decisions; do for k in 1 2; do
  node periksa-model.mjs $m keputusan laporan-jebakan.md hasil/$m-keputusan-$k.json >> hasil/log.txt 2>&1 || echo "GAGAL $m keputusan $k" >> hasil/log.txt
done; done
wait
echo SELESAI >> hasil/log.txt
