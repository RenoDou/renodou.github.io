#!/bin/sh
# 跑全部測試（不需要網路）：API、同步引擎模擬、瀏覽器。需要 Node 22 以上；瀏覽器測試需要 Playwright（見 tests/fixture.mjs）。
cd "$(dirname "$0")" || exit 1
fail=0
node --no-warnings tests/api.test.mjs || fail=1
node tests/engine.test.cjs || fail=1
node --no-warnings e2e.mjs || fail=1
exit $fail
