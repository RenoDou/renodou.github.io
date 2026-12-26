-- 第二版追加：年齡步驟（AGE_GATE=on 時才會用到）。
-- teen = 1 表示登入時選的出生年落在 13–17 歲：不能開啟行銷通知、不能領勾選禮物、不會出現在任何聯絡名單。
-- 不保存出生年本身。AGE_GATE 關閉（預設）時這一欄永遠是 0。
-- 行銷狀態 users.marketing 多一個值 'none'（登入了、沒同意、也不聯絡）；欄位本來就沒有限制可用的值，所以不用改表。
-- 套用：npx wrangler d1 migrations apply suising-play --remote（要在部署新版 worker 之前做）
ALTER TABLE users ADD COLUMN teen INTEGER NOT NULL DEFAULT 0;
