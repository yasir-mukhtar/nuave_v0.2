#!/bin/bash
# usage: tulis2.sh <dir> <out>  (instruksi + klaim + tabel dikirim ke GLM 5.3 Flash)
D=$1; O=$2
node -e '
const fs=require("fs");const d=process.argv[1];
const c=fs.readFileSync(d+"/instruksi.md","utf8")+"\n\n---\n\n"+fs.readFileSync(d+"/klaim.md","utf8");
const t=fs.readFileSync(d+"/tabel.md","utf8").replace(/<!--[\s\S]*?-->/,"").replace(/@@(TB\d+)/g,"### Tabel $1");
const isi=c+"\n\n---\n\n# Tabel (dipasang sistem di tempat penandanya)\n"+t;
process.stdout.write(JSON.stringify({model:"glm-5.3-flash",messages:[{role:"user",content:isi}],max_tokens:32768,reasoning_effort:"medium"}));' "$D" > "$D/$O.req.json"
T0=$(date +%s)
curl -sS --max-time 1200 https://api.cheaperinference.com/v1/chat/completions \
  -H "Content-Type: application/json" -H "Authorization: Bearer $CHEAPERINFERENCE_API_KEY" \
  --data-binary @"$D/$O.req.json" -o "$D/$O.raw.json"
echo "$O selesai dalam $(( $(date +%s) - T0 )) detik"
node -e '
const fs=require("fs");const [d,o]=process.argv.slice(1);const j=JSON.parse(fs.readFileSync(d+"/"+o+".raw.json","utf8"));
if(!j.choices){console.log(JSON.stringify(j).slice(0,500));process.exit(1)}
fs.writeFileSync(d+"/"+o+".md",j.choices[0].message.content);
console.log(o,j.model,j.choices[0].finish_reason,JSON.stringify(j.usage));' "$D" "$O"
