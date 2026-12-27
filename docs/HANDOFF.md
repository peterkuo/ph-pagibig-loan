# ph-pagibig-loan 接手紀錄

## 專案定位與地區標記
- **產品名稱**：PH Pag-IBIG Loan & MP2（中文：菲律賓 Pag-IBIG 房貸與 MP2）
- **Slug / Repo**：`ph-pagibig-loan` / `peterkuo/ph-pagibig-loan`（**待 GH 發布員統一建倉、推送、啟用 Pages 與投遞 directory-queue**）
- **地區分類**：**(A) 類硬法規／硬格式地區限定 App**，ISO 3166-1 alpha-2 地區代碼：**`PH`**（Philippines，HTML 根節點已標註 `data-region="PH"`）。
- **語系政策**：Beta 期產品內文 UI 採單語 `[en]`（依 R127 隱藏 `#language`，維持手機頂列單行 44px）；`tools/directory-names.json` 已填齊全 18 語系簡短在地名稱並註明菲律賓地區（摘 `Beta` 轉正式版前依 `languages.md` 補齊 18 語系 UI 與 Persona QA）。
- **目前版本**：`v001 · Beta`（`version.js` 為 `v001`，頁首低調純文字顯示 `v001 · Beta by TaiOne`）。

## 核心功能與法規常數（`calc.js`）
- **`LAW_META`（R130）**：`{ region: 'PH', taxYear: '2025-2026', effectiveFrom: '2025-07-01', reviewDue: '2027-03-31', authority: 'Pag-IBIG Fund (HDMF)', officialUrl: 'https://www.pagibigfund.gov.ph/' }`；系統日期跨過 `reviewDue` 時於頁首下方顯示低調黃條提醒 `#lawReviewBanner`，同時保持開放試算。
- **Pag-IBIG 房貸攤還（Housing Loan / EUF）**：
  - 全數以**整數分（centavos）**計算，最後一期精確校正餘額為 0（零尾差守恆）。
  - 支援 8 檔標準固定重定價期間（`1-Yr 5.75%`、`3-Yr 6.25%`、`5-Yr 6.50%`、`10-Yr 7.125%`、`15-Yr 7.75%`、`20-Yr 8.50%`、`25-Yr 9.125%`、`30-Yr 9.75%`）與 5–30 年期、1 鍵切換與重定價比較矩陣表。
  - 進階選項預設收折（R132）：AHP 社宅 `3.00%`、Expanded 4PH `4.50%`、自訂利率、預估 MRI＋火險、鎖定期滿後重定價利率衝擊試算、35% 最低月收入（GMI）參考。
- **Pag-IBIG MP2 五年免稅股息複利（MP2 5-Yr Savings）**：
  - 支援 Monthly（最低 ₱500）、Lump-Sum 與 Both 混合投入，以及 5-Yr Compounded 複利 vs Annual Payout 年領。
  - 採 Pag-IBIG 月存平均餘額（ADB 6.5 個月權重）逐年計息，內建官方歷史股息率（`7.12%` 2025、`7.10%` 2024、`6.86%` 5 年均值）與自訂利率，並對比銀行定存 20% 利息預扣稅（FWT）節稅金額，以 `Date.UTC()` 推算到期年月。
- **雙導流與匯出（R110 / R053）**：
  - `#moreApps` 僅置於「？」彈窗底部（`#feedback` 旁），指向 `https://peterkuo.github.io/webApps/`。
  - `#share` 置於主頁結果區（支援 `#fragment` 狀態連結＋摘要分享）、CSV 匯出（含 UTF-8 BOM `\uFEFF` 與公式注入防護 `'`）、A4 列印（`@media print`）。

## 公開清單 18 語系一句話自然簡介草稿（R040）
- `en`: Estimate Philippine Pag-IBIG housing loan monthly payments by repricing tier and 5-year tax-free MP2 dividends offline. (Philippines)
- `zh-TW`: 離線試算菲律賓 Pag-IBIG 房貸各重定價期月付金與 MP2 五年免稅複利股息。（適用菲律賓）
- `zh-CN`: 离线试算菲律宾 Pag-IBIG 房贷各重定价期月供与 MP2 五年免税复利股息。（适用菲律宾）
- `ja`: フィリピン Pag-IBIG 住宅ローンの金利固定期間別返済額と MP2 5年非課税配当をオフライン試算。
- `ko`: 필리핀 Pag-IBIG 주택담보대출 금리구간별 월 상환액과 MP2 5년 비과세 배당금을 오프라인으로 계산합니다.
- `es`: Calcula sin conexión cuotas hipotecarias Pag-IBIG por tramo de revisión y dividendos MP2 libres de impuestos a 5 años (Filipinas).
- `pt`: Calcule offline parcelas do financiamento habitacional Pag-IBIG por período de reajuste e dividendos isentos do MP2 em 5 anos (Filipinas).
- `fr`: Estimez hors ligne les mensualités de prêt immobilier Pag-IBIG par palier de révision et les dividendes MP2 exonérés sur 5 ans (Philippines).
- `de`: Berechnen Sie offline monatliche Pag-IBIG-Hypothekenraten nach Zinsbindung sowie steuerfreie 5-Jahres-MP2-Dividenden (Philippinen).
- `it`: Calcola offline le rate del mutuo Pag-IBIG per fascia di rivalutazione e i dividendi MP2 esentasse a 5 anni (Filippine).
- `ru`: Офлайн-расчёт ипотеки Pag-IBIG по периодам пересмотра ставки и необлагаемых дивидендов MP2 за 5 лет (Филиппины).
- `tr`: Filipinler Pag-IBIG konut kredisi taksitlerini yeniden fiyatlama dönemine göre ve 5 yıllık vergisiz MP2 temettüsünü çevrimdışı hesaplayın.
- `ar`: احسب أقساط قرض الإسكان Pag-IBIG حسب فترة إعادة التسعير وأرباح MP2 المعفاة من الضرائب لخمس سنوات دون اتصال (الفلبين).
- `hi`: फिलीपींस Pag-IBIG होम लोन मासिक किस्त (रीप्राइसिंग अवधि अनुसार) और MP2 5-वर्षीय कर-मुक्त लाभांश ऑफ़लाइन गणना करें।
- `bn`: ফিলিপাইন Pag-IBIG হোম লোনের কিস্তি (রিপ্রাইসিং মেয়াদ অনুযায়ী) ও MP2 ৫-বছরের করমুক্ত লভ্যাংশ অফলাইনে হিসাব করুন।
- `id`: Hitung cicilan KPR Pag-IBIG per periode peninjauan bunga dan dividen bebas pajak MP2 5 tahun secara offline (Filipina).
- `vi`: Tính trả góp vay mua nhà Pag-IBIG theo kỳ điều chỉnh lãi suất và cổ tức MP2 miễn thuế 5 năm ngoại tuyến (Philippines).
- `th`: คำนวณค่างวดสินเชื่อบ้าน Pag-IBIG ตามช่วงปรับดอกเบี้ย และเงินปันผลปลอดภาษี MP2 ระยะ 5 ปีแบบออฟไลน์ (ฟิลิปปินส์)

## 已測項目與評審團 2.1 最終驗收
- **評審團 2.1 最終分數**：**`94 / 100`**（第二輪複驗通過；`R105` / `R110` / `R099` / `R053` / `R127` / `R130` / `R170` / `R203` 合規底線全綠，**零 P0/P1**）。
- **實機雙端截圖驗證**：
  - 桌機 `1280×800`：`shRatio = 1.0`、頂列高度 `44px`、零水平溢位（`scrollW = 1280`）。
  - 手機 `390×844`：`Inputs` / `Results` / `Schedule` 三分頁皆 `shRatio = 1.0`、頂列單行 `44px`（≤ 56px）、零水平溢位（`scrollW = 390`）。
- `node tools/icons.mjs`：PASS（產出專屬屋頂＋股息階梯圖示 180/192/512 PNG）
- `node tools/prepare-preview.mjs`：PASS（`v001`，建置 `offline.html`）
- `node --test tools/verify.mjs`：21/21 PASS
- `node C:\projects\webApp\webapp-kit\tools\stability-lint.mjs . --strict`：PASS（0 error, 0 warn）
- `node C:\projects\webApp\webapp-kit\tools\stability-smoke.mjs ph-pagibig-loan`：PASS（8/8 gates）

## GitHub 儲存庫、Pages 與公開目錄狀態
- **本機 Git**：已初始化 `main` 分支並完成乾淨本機提交（`v001 · Beta`）。
- **待辦（GH 單線解耦）**：**待 GH 發布員統一建倉（`peterkuo/ph-pagibig-loan`，Public）、推送 `main`、啟用 GitHub Pages（`main` `/` 根目錄）與投遞 `directory-queue`（標註 `data-region="PH"`、`Beta` 標籤）**。
- **預計 Pages 正式網址**：`https://peterkuo.github.io/ph-pagibig-loan/`
- **Local 測試清單**：已透過 `catalog.mjs --add ph-pagibig-loan "PH Pag-IBIG Loan & MP2"` 登記。

## GitHub 發布紀錄（GH 發布員）
- **發布時間**：2026-12-27T14:03:38.577Z
- **GitHub 儲存庫**：https://github.com/peterkuo/ph-pagibig-loan（Public，分支 `main`）
- **Pages 來源**：`main` 根目錄（`/`）
- **正式網址**：https://peterkuo.github.io/ph-pagibig-loan/
- **發布版號**：v001
- **公關佇列**：已透過 `publish-app.mjs ph-pagibig-loan --sync --queue` 投遞至 `webApps` 待合批收錄。
