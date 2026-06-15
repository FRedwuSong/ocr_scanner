class Scan < ApplicationRecord
  # 注意：本 model 刻意不保存任何照片/影像。OCR 在前端瀏覽器以 Tesseract.js
  # 完成，照片不離開使用者裝置，後端只接收並儲存辨識後的文字。
  validates :text, presence: true

  before_validation :set_recognized_at, on: :create

  scope :by_category, ->(c) { where(category: c) if c.present? }
  scope :search, ->(q) { where("text ILIKE ?", "%#{sanitize_sql_like(q)}%") if q.present? }
  scope :recent, -> { order(recognized_at: :desc, created_at: :desc) }

  def self.categories
    distinct.where.not(category: [nil, ""]).order(:category).pluck(:category)
  end

  private

  def set_recognized_at
    self.recognized_at ||= Time.current
  end
end
