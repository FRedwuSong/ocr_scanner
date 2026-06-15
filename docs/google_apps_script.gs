/**
 * OCR 掃描 → Google 試算表 串接用 Apps Script
 *
 * 安裝步驟：
 * 1. 開啟（或新建）一個 Google 試算表
 * 2. 上方選單：擴充功能 → Apps Script
 * 3. 把預設的 Code.gs 內容整段刪除，貼上本檔內容，存檔
 * 4. 右上「部署」→「新增部署作業」
 *      - 類型：網頁應用程式 (Web app)
 *      - 執行身分：我 (你的 Google 帳號)
 *      - 具有存取權的使用者：任何人 (Anyone)
 * 5. 完成後複製「網頁應用程式」網址（結尾是 /exec），交給開發端設定
 *
 * 安全性：以下 TOKEN 已與 Rails 端共用，POST 需帶相同 token 才會寫入。
 * 若要更換 token，這裡與 Rails credentials(google_sheets.webhook_token) 要同步修改。
 */

// 與 Rails credentials(google_sheets.webhook_token) 共用的密鑰，請填入相同值。
// （實際 token 不入版控；本檔僅作為部署範本）
const TOKEN = "REPLACE_WITH_YOUR_SHARED_TOKEN";
const SHEET_NAME = "掃描紀錄"; // 找不到此分頁時，會自動建立並補上標題列

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);

    if (body.token !== TOKEN) {
      return json({ ok: false, error: "unauthorized" });
    }

    const sheet = getSheet();
    sheet.appendRow([
      body.recognized_at || new Date().toISOString(),
      body.category || "",
      body.text || "",
    ]);

    return json({ ok: true });
  } catch (err) {
    return json({ ok: false, error: String(err) });
  }
}

function getSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(SHEET_NAME);
    sheet.appendRow(["辨識時間", "分類/歸戶", "辨識文字"]);
  }
  return sheet;
}

function json(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
