import { Controller } from "@hotwired/stimulus"

// 在前端瀏覽器執行 OCR：使用者用手機鏡頭拍照後，影像只存在於記憶體中，
// 經 PaddleOCR (PP-OCRv5, 透過 onnxruntime-web) 在地端辨識為文字，
// 照片「不會」上傳到伺服器。表單只送出文字與分類。
const PADDLE_ESM = "https://esm.sh/ppu-paddle-ocr/web"

// PP-OCRv5 模型：偵測為語言無關；辨識用含繁體中文的多語言 v5 模型 + 對應字典
const MODELS = {
  // 偵測（DBNet），語言無關
  detection:
    "https://media.githubusercontent.com/media/PT-Perkasa-Pilar-Utama/ppu-paddle-ocr-models/main/detection/PP-OCRv5_mobile_det_infer.ort",
  // 辨識（PP-OCRv5 多語言，含繁中/簡中/英/日）
  recognition:
    "https://cdn.jsdelivr.net/gh/X3ZvaWQ/paddleocr.js@main/assets/PP-OCRv5_mobile_rec_infer.onnx",
  // 與上述辨識模型配套的字典
  charactersDictionary:
    "https://cdn.jsdelivr.net/gh/X3ZvaWQ/paddleocr.js@main/assets/ppocrv5_dict.txt",
}

export default class extends Controller {
  static targets = ["file", "text", "status", "progress", "preview", "submit"]

  connect() {
    this.setStatus("請拍照或選擇影像開始辨識")
  }

  disconnect() {
    if (this.service) { this.service.destroy?.(); this.service = null }
  }

  // 建立並重用 PaddleOCR service（首次會下載模型約 20MB，之後由瀏覽器快取）
  async getService() {
    if (this.servicePromise) return this.servicePromise
    this.servicePromise = (async () => {
      this.setStatus("首次載入辨識模型中（約 20MB，請稍候）…")
      const mod = await import(PADDLE_ESM)
      const service = new mod.PaddleOcrService({ model: MODELS })
      await service.initialize()
      this.service = service
      return service
    })()
    return this.servicePromise
  }

  async recognize() {
    const file = this.fileTarget.files[0]
    if (!file) return

    this.toggleBusy(true)

    try {
      // 尊重手機照片 EXIF 旋轉，並限制尺寸避免記憶體爆掉
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" })
      const canvas = this.toCanvas(bitmap)
      bitmap.close()

      if (this.hasPreviewTarget) {
        this.previewTarget.src = canvas.toDataURL("image/jpeg", 0.85)
        this.previewTarget.classList.remove("hidden")
      }

      const service = await this.getService()
      this.setStatus("辨識中…")
      const res = await service.recognize(canvas)

      this.textTarget.value = (res?.text || "").replace(/\n{3,}/g, "\n\n").trim()
      const conf = res?.confidence != null ? `，信心度約 ${Math.round(res.confidence * 100)}%` : ""
      this.setStatus(`辨識完成，可在下方編輯後儲存${conf}`)
    } catch (e) {
      console.error("[OCR]", e)
      this.setStatus("辨識失敗，請重試或換一張清晰的影像")
    } finally {
      this.toggleBusy(false)
    }
  }

  // 將影像畫到 canvas，最長邊上限 2000px（PaddleOCR 偵測會自行縮放，這裡只為記憶體安全）
  toCanvas(bitmap) {
    const MAX_DIM = 2000
    let { width, height } = bitmap
    const scale = Math.min(1, MAX_DIM / Math.max(width, height))
    const w = Math.round(width * scale)
    const h = Math.round(height * scale)
    const canvas = document.createElement("canvas")
    canvas.width = w
    canvas.height = h
    canvas.getContext("2d").drawImage(bitmap, 0, 0, w, h)
    return canvas
  }

  setStatus(msg) {
    if (this.hasStatusTarget) this.statusTarget.textContent = msg
  }

  // 進度改為不確定型（PaddleOCR 辨識很快，不顯示百分比）
  toggleBusy(busy) {
    if (this.hasProgressTarget) {
      this.progressTarget.classList.toggle("hidden", !busy)
      this.progressTarget.removeAttribute("value") // 不確定型動畫
    }
    if (this.hasSubmitTarget) this.submitTarget.disabled = busy
  }
}
