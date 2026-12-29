#!/bin/sh
# Download the public recordings, the normal-activity logs and the public rules, at fixed versions.
# About 1.3 GB to download and 10 GB unpacked.
set -e
DATA="${REAL_ATTACK_DATA:-real-attack-data}"
mkdir -p "$DATA/normal" && cd "$DATA"
get() { [ -d "$1" ] || { git init -q "$1"; git -C "$1" fetch -q --depth 1 "$2" "$3"; git -C "$1" checkout -q FETCH_HEAD; }; }
get Security-Datasets https://github.com/OTRF/Security-Datasets.git d9d40ef123d2c87d5d3df28c96bcab4f0faccc87
get EVTX-ATTACK-SAMPLES https://github.com/sbousseaden/EVTX-ATTACK-SAMPLES.git 4ceed2f4706daf601c212a8f91c113dd85349a2c
get sigma https://github.com/SigmaHQ/sigma.git 7e5653f48a85fd2e12f79f2ead7451776e49dce0
for m in win7-x86 win10-client win2022-evtx win11-client win11-client-2023 win2022-ad win2022-0-20348-azure; do
  [ -d "normal/$m" ] && continue
  curl -sSfL -o "$m.tgz" "https://github.com/NextronSystems/evtx-baseline/releases/download/v0.8.2/$m.tgz"
  mkdir "normal/$m" && tar xzf "$m.tgz" -C "normal/$m" && rm "$m.tgz"
done
