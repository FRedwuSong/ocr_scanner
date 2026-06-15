require "net/http"
require "json"
require "uri"

# 把一筆 Scan 以 POST 方式送到 Google Apps Script Web App，由其 appendRow 到試算表。
# 設定來源：Rails credentials(google_sheets.*) 或環境變數，環境變數優先。
# 設計原則：寫入失敗只記 log、不丟例外，確保不影響本地存檔流程。
class GoogleSheetsExporter
  OPEN_TIMEOUT = 5
  READ_TIMEOUT = 8

  class << self
    def url
      ENV["GOOGLE_SHEETS_WEBHOOK_URL"].presence ||
        Rails.application.credentials.dig(:google_sheets, :webhook_url).presence
    end

    def token
      ENV["GOOGLE_SHEETS_WEBHOOK_TOKEN"].presence ||
        Rails.application.credentials.dig(:google_sheets, :webhook_token).presence
    end

    def configured?
      url.present? && token.present?
    end

    # 回傳 true/false 表示是否成功；任何例外都吞掉並記 log
    def export(scan)
      return false unless configured?

      payload = {
        token: token,
        recognized_at: (scan.recognized_at || Time.current).iso8601,
        category: scan.category.to_s,
        text: scan.text.to_s,
      }

      post_json(url, payload)
    rescue => e
      Rails.logger.warn("[GoogleSheetsExporter] export failed: #{e.class}: #{e.message}")
      false
    end

    private

    # POST JSON，並跟隨 Apps Script 回傳的 302（最多一次）以取得結果
    def post_json(target, payload, redirects: 1)
      uri = URI.parse(target)
      http = Net::HTTP.new(uri.host, uri.port)
      http.use_ssl = uri.scheme == "https"
      http.open_timeout = OPEN_TIMEOUT
      http.read_timeout = READ_TIMEOUT

      req = Net::HTTP::Post.new(uri.request_uri)
      req["Content-Type"] = "application/json"
      req.body = payload.to_json

      res = http.request(req)

      if res.is_a?(Net::HTTPRedirection) && redirects > 0
        return follow_redirect(res["location"], redirects - 1)
      end

      ok = res.is_a?(Net::HTTPSuccess) && response_ok?(res.body)
      Rails.logger.info("[GoogleSheetsExporter] status=#{res.code} ok=#{ok}")
      ok
    end

    def follow_redirect(location, redirects)
      uri = URI.parse(location)
      http = Net::HTTP.new(uri.host, uri.port)
      http.use_ssl = uri.scheme == "https"
      http.open_timeout = OPEN_TIMEOUT
      http.read_timeout = READ_TIMEOUT
      res = http.request(Net::HTTP::Get.new(uri.request_uri))
      ok = res.is_a?(Net::HTTPSuccess) && response_ok?(res.body)
      Rails.logger.info("[GoogleSheetsExporter] redirect status=#{res.code} ok=#{ok}")
      ok
    end

    def response_ok?(body)
      JSON.parse(body.to_s)["ok"] == true
    rescue JSON::ParserError
      false
    end
  end
end
