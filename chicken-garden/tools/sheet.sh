#!/bin/bash
# 撮った絵を1枚にならべる: bash chicken-garden/tools/sheet.sh 出力.jpg 列 幅 絵1 絵2 …（ffmpeg）
o=$1; c=$2; w=$3; shift 3; n=$#; r=$(( (n+c-1)/c )); a=(); f=""; i=0; for p in "$@"; do a+=(-i "$p"); f+="[$i:v]scale=$w:-2,pad=iw+4:ih+4[v$i];"; i=$((i+1)); done
l=""; for ((k=0;k<n;k++)); do x=$((k%c)); y=$((k/c)); X=0; for((j=0;j<x;j++));do X="$X+w0"; done; Y=0; for((j=0;j<y;j++));do Y="$Y+h0"; done; l+="${X}_${Y}|"; done
if [ $n = 1 ]; then ffmpeg -v error -y -i "$1" "$o"; else for((k=0;k<n;k++)); do f+="[v$k]"; done; ffmpeg -v error -y "${a[@]}" -filter_complex "${f}xstack=inputs=$n:layout=${l%|}:fill=black" -q:v 3 "$o"; fi
