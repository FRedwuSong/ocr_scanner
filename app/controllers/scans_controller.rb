class ScansController < ApplicationController
  before_action :set_scan, only: %i[show edit update destroy]

  def index
    @scans = Scan.recent.by_category(params[:category]).search(params[:q])
    @categories = Scan.categories
  end

  def show
  end

  def new
    @scan = Scan.new
  end

  def edit
  end

  def create
    @scan = Scan.new(scan_params)
    if @scan.save
      exported = GoogleSheetsExporter.export(@scan)
      notice = "已儲存辨識結果（照片未上傳）。"
      notice += GoogleSheetsExporter.configured? && !exported ? "（試算表同步失敗，請查 log）" : ""
      notice += "（已同步至 Google 試算表）" if exported
      redirect_to @scan, notice: notice
    else
      render :new, status: :unprocessable_entity
    end
  end

  def update
    if @scan.update(scan_params)
      redirect_to @scan, notice: "已更新。"
    else
      render :edit, status: :unprocessable_entity
    end
  end

  def destroy
    @scan.destroy
    redirect_to scans_path, notice: "已刪除。"
  end

  private

  def set_scan
    @scan = Scan.find(params[:id])
  end

  def scan_params
    # 刻意只允許文字與分類欄位，沒有任何影像欄位
    params.require(:scan).permit(:text, :category)
  end
end
