#!/bin/bash
# usage: glm-satu.sh <model> <prompt.md> <keluaran-tanpa-ekstensi>
M=$1; P=$2; O=$3
node -e 'const fs=require("fs");process.stdout.write(JSON.stringify({model:process.argv[1],messages:[{role:"user",content:fs.readFileSync(process.argv[2],"utf8")}],max_tokens:32768,reasoning_effort:"medium"}))' "$M" "$P" > "$O.req.json"
curl -sS --max-time 1200 https://api.cheaperinference.com/v1/chat/completions -H "Content-Type: application/json" -H "Authorization: Bearer $CHEAPERINFERENCE_API_KEY" --data-binary @"$O.req.json" -o "$O.raw.json"
node -e 'const fs=require("fs");const j=JSON.parse(fs.readFileSync(process.argv[1]+".raw.json"));if(!j.choices){console.log("GAGAL",JSON.stringify(j).slice(0,300));process.exit(1)}fs.writeFileSync(process.argv[1]+".md",j.choices[0].message.content);console.log(process.argv[1].split("/").pop(),j.model,j.choices[0].finish_reason,"USD",j.usage.cost)' "$O"
