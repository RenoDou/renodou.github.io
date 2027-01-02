#!/bin/bash
# usage: proof.sh <candidate html> <tag> [ref html] : check + smoke + difftest(7200) + pixdiff vs ref (default base.html)
D=/tmp/claude-0/s/265808703128/scratchpad/hc-smooth; f=$1; tag=$2; ref=${3:-$D/base.html}; cd $D/w
{ echo "== check"; $D/t/check.sh $f; echo "== smoke"; (mkdir -p sm-$tag && cd sm-$tag && node $D/t/smoke.mjs $f 2>&1 | tail -1)
echo "== difftest 7200 vs $(basename $ref)"; (cd $D/bench && node difftest.mjs $ref 'debug&fix' $f 'debug&fix' 7200 2>&1 | tail -7)
echo "== pixdiff vs $(basename $ref)"; (cd $D/bench && node pixdiff.mjs $ref 'debug&fix' $f 'debug&fix' 2>&1 | tail -19); echo "== done"; } > proof-$tag.log 2>&1
