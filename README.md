# OCR Scanner（手機鏡頭 OCR 掃描器）

手機鏡頭拍照 → **前端瀏覽器** OCR 辨識 → **只存文字、不存照片** → 自動同步 Google 試算表。

## 核心原則：照片不離開裝置
OCR 在瀏覽器端完成，影像只存在記憶體中，**不上傳伺服器**。表單只送出辨識後的文字與分類。
後端 model 與 `scan_params` 刻意沒有任何影像欄位，結構上無法接收照片。

---

## 技術棧
- **Ruby 3.4.7 / Rails 8.0.5 / PostgreSQL**（importmap + Stimulus + Turbo，無前端打包工具）
- **OCR 引擎**：PaddleOCR PP-OCRv5（`ppu-paddle-ocr/web`）透過 **onnxruntime-web**，於瀏覽器端執行
  - 偵測模型（語言無關）+ PP-OCRv5 多語言辨識模型（含繁中/簡中/英/日）+ 配套字典
  - 從 esm.sh / jsdelivr CDN 載入，首次約 20MB 由瀏覽器快取
  - 歷史：曾用 Tesseract.js（信心度 ~90%），改 PaddleOCR 後實測 ~99% 且實拍照片更佳
- **Google 試算表同步**：Apps Script Web App + Rails `Net::HTTP` POST（無額外 gem）

## 主要檔案
| 檔案 | 作用 |
|---|---|
| `app/javascript/controllers/ocr_controller.js` | 前端 OCR：EXIF 旋轉校正 → 限尺寸 → PaddleOCR 辨識（模型 URL 在檔案頂部 `MODELS`） |
| `app/models/scan.rb` | `text`/`category`/`recognized_at`；`search`/`by_category`/`recent` scope |
| `app/controllers/scans_controller.rb` | CRUD；`create` 存檔後呼叫 `GoogleSheetsExporter` 自動同步 |
| `app/services/google_sheets_exporter.rb` | POST 到 Apps Script，含逾時/跟隨 302/失敗只記 log 不影響存檔 |
| `docs/google_apps_script.gs` | Apps Script 部署範本（token 為佔位字串，不入版控） |

## 設定（加密 credentials）
```bash
bin/rails credentials:edit   # 需要 config/master.key
```
```yaml
google_sheets:
  webhook_url: "https://script.google.com/macros/s/XXXX/exec"  # Apps Script Web App /exec 網址
  webhook_token: "與 Apps Script 內 TOKEN 相同的共用密鑰"
```
亦可用環境變數覆寫（優先）：`GOOGLE_SHEETS_WEBHOOK_URL` / `GOOGLE_SHEETS_WEBHOOK_TOKEN`。
未設定時自動略過同步，不影響存檔。

## 啟動
```bash
bin/rails db:prepare      # 首次
bin/rails s               # 本機；手機實測加 -b 0.0.0.0 並用 ngrok 通道（OCR 開鏡頭需 HTTPS）
```
手機實測：`ngrok http 3009` 取得 HTTPS 網址；dev 已在 `config/environments/development.rb`
放行 `*.ngrok-free.app`、`*.ngrok.app` 與 `192.168.*` host。

## Google 試算表串接步驟（重點）
1. 試算表 → 擴充功能 → Apps Script，貼上 `docs/google_apps_script.gs`（填入真實 TOKEN）
2. 部署 → 新增部署作業 → 類型**「網頁應用程式」**（不是「程式庫」）
3. 執行身分「我」、存取權**「任何人」**（不是「任何擁有 Google 帳戶的人」）
4. 複製 `/exec` 網址填入 credentials；首次部署需授權
- 成功會自動建立「掃描紀錄」分頁（標題：辨識時間 / 分類·歸戶 / 辨識文字）

## 踩過的雷（避免重蹈）
- tesseract.js 的 CDN ESM build **只有 default export**，不能 `import { createWorker }`。
- PaddleOCR 要餵**自然影像**，前處理**不可二值化**（會降低辨識率）。
- `ppu-paddle-ocr` 預設辨識模型是**英文版**，繁中必須覆寫 recognition + dictionary。
- 新增 `app/services/` 目錄後**必須重啟 server**（Zeitwerk 開機才登記自動載入路徑）。
- Apps Script 部署選錯類型（程式庫 vs 網頁應用程式）或存取權非「任何人」→ POST 收到 403。

## 待辦 / 可強化（未做）
- 將 OCR 模型自行 host（`public/models/` 或物件儲存），降低對外部 CDN 依賴。
- 可改用 PP-OCRv5 server 版模型提升準度（代價：更大更慢）。
- 全形/半形標點正規化、ROI 框選辨識。
- 目前是本機 git repo、**無 remote**；要推遠端需 `git remote add`。
