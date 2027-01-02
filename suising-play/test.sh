#!/bin/sh
# 跑全部測試（不需要網路）：API、同步引擎模擬、瀏覽器（登入／存檔／自動接上）、開始畫面、管理頁（另一個主機）。
# 需要 Node 22 以上；瀏覽器測試需要 Playwright（見 tests/fixture.mjs、tests/site.mjs）。
# 「自動接上」那幾組用的是線上遊戲的複本，預設讀 ../live2/<slug>.html（從 https://play.suising.com/<slug> 抓的），可用 LIVE2_DIR 改位置。
# 兩組瀏覽器測試共用 tests/.site，所以要一個跑完再跑下一個。
cd "$(dirname "$0")" || exit 1
fail=0
node --no-warnings tests/api.test.mjs || fail=1
node tests/engine.test.cjs || fail=1
node --no-warnings e2e.mjs || fail=1
node --no-warnings tests/start.test.mjs || fail=1
node --no-warnings tests/admin.test.mjs || fail=1
exit $fail
