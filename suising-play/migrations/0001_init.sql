-- 棉被怪遊樂場：D1 資料表（第一版）。
-- 套用：npx wrangler d1 migrations apply suising-play --remote
-- 不使用 trigger：註冊人數（meta.users）由 worker 在同一個 batch（同一筆交易）裡一起更新。

CREATE TABLE users (
  id TEXT PRIMARY KEY,                      -- Google sub
  email TEXT NOT NULL,
  name TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  last_login INTEGER NOT NULL DEFAULT 0,
  country TEXT NOT NULL DEFAULT '',         -- 登入當下由連線推得；不保存 IP
  city TEXT NOT NULL DEFAULT '',
  marketing TEXT NOT NULL DEFAULT 'notice', -- explicit＝勾選明確同意｜notice＝登入時沒勾，依登入說明可聯絡（可隨時關閉）｜off＝已拒絕
  marketing_at INTEGER NOT NULL DEFAULT 0,  -- 目前狀態是什麼時候設定的
  marketing_ver TEXT NOT NULL DEFAULT '',   -- 同意當下畫面上的文字版本（對照 account.js 的註解）
  unsub_token TEXT NOT NULL                 -- 信件裡「取消訂閱」連結用的隨機字串
);
CREATE UNIQUE INDEX users_unsub ON users(unsub_token);

CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,              -- sha256(cookie)；不保存 cookie 本身
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE saves (                        -- 一個人一個遊戲一列
  user_id TEXT NOT NULL,
  game TEXT NOT NULL,
  rev INTEGER NOT NULL,                     -- 每次成功寫入 +1；用來擋掉舊分頁蓋掉新進度
  h TEXT NOT NULL DEFAULT '',               -- 內容的雜湊（瀏覽器算的）
  played_at INTEGER NOT NULL DEFAULT 0,     -- 這份進度最後一次「有人在玩」的時間
  updated_at INTEGER NOT NULL,
  score REAL,                               -- 選填，管理頁顯示用
  data TEXT NOT NULL,                       -- JSON，32 KB 以內
  prev_data TEXT,                           -- 被「強制覆蓋／重置」換掉的上一份，可還原
  prev_at INTEGER,
  day INTEGER NOT NULL DEFAULT 0,           -- 每日寫入次數上限用（UTC 日序）
  day_n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, game)
);

CREATE TABLE consent_log (                  -- 只增不改：行銷同意的證明
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  email TEXT NOT NULL,
  action TEXT NOT NULL,                     -- notice | grant | withdraw | unsubscribe_link | account_deleted | export
  wording_ver TEXT NOT NULL DEFAULT '',
  source TEXT NOT NULL DEFAULT '',          -- login_sheet | account_panel | email_link | admin
  at INTEGER NOT NULL
);
CREATE INDEX consent_user ON consent_log(user_id);

CREATE TABLE rewards (                      -- 勾選同意的禮物：一個帳號一個遊戲只能領一次
  user_id TEXT NOT NULL,
  game TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (user_id, game)
);

CREATE TABLE login_tokens (                 -- 用過的 Google 登入憑證（擋重播），過期就刪
  h TEXT PRIMARY KEY,
  exp INTEGER NOT NULL
);

CREATE TABLE meta (k TEXT PRIMARY KEY, v INTEGER NOT NULL);
INSERT INTO meta (k, v) VALUES ('users', 0);
