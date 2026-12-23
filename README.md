# 簡報小幫手

先寫大綱、設計版面、預覽和定稿。需要上台時，可以直接放映，也能另外開啟演練室。核心流程免 GPU、免 API 金鑰。

[線上體驗](https://teddashh.github.io/slides-helper/) · [English](README.en.md) · [使用指南](https://teddashh.github.io/slides-helper/guide.html) · [上游紀錄](UPSTREAMS.md)

![十二種風格的可編輯內容頁](public/design-gallery.png)

## 開始使用

安裝 Node.js 24 或以上版本：

```sh
git clone https://github.com/teddashh/slides-helper.git
cd slides-helper
npm ci
npm start
```

開啟 <http://127.0.0.1:4173>。預設只接受本機連線，SQLite 儲存在 `data/slides.sqlite`。

選用 CPU 工具：LibreOffice／Poppler 保留匯入 PPTX 的原版面；Poppler 擷取 PDF 素材文字；eSpeak NG 產生 WAV。Ubuntu／Debian：

```sh
sudo apt-get install libreoffice-impress poppler-utils fonts-noto-cjk espeak-ng
```

## 完整設計流程

1. **素材與目標**：設定主題、聽眾、用途、語言、頁數與封面資訊。加入文字、PDF、PPTX、PNG／JPEG，區分必用與參考資料；支援自動頁數、單頁資訊圖及雙頁提案。
2. **大綱與提案**：比較敘事方案，修改每頁重點、圖片方案與圖解方案；查看候選版型，使用自動配置或鎖定版型，再確認進入設計。
3. **逐頁設計**：編輯文字、標籤、表格和明確提供的數值。可只替換圖示、圖片或圖解元件，也能整頁重設；參考圖片可指定取用與保留的內容、版面、圖像、概念及風格。
4. **預覽與修訂**。在畫布按「預覽」，用方向鍵翻頁，按「修改此頁」回到原頁。預覽不計時，也不連接觀眾視窗。設計工作室可儲存和還原逐頁版本，亦可選用免費模型審查截圖。
5. **檢查與定稿**。從整份縮圖核對順序和內容，按縮圖放大。系統檢查缺少的標題、必用來源和文字溢位。修好標示的頁面，再按「確認定稿」。空白簡報、範本和匯入檔都能在畫布完成這一步。
6. **選擇放映或演練**。定稿後按「開始簡報」才會放映。若選「準備演練」，可編寫分段講稿、設定計時、加入現場示範或使用 CPU 配音。「開始試講」只在講者端執行。按 Esc 回演練室，再按「返回定稿」。

**修改定稿**。調整講稿和時間會保留定稿狀態。要改投影片，按「返回製作」，修改完成後重新確認定稿。英文和繁中版本共用設計與圖像。可匯出整份或單頁 PPTX、備份 JSON 或列印 PDF。

![製作、檢查、定稿與選用演練室的實際畫面](docs/workflow.png)

既有精緻版型會保留設計、圖示和頁面 ID，再接入流程。增刪、重排與修改會同步大綱、版本和審查狀態，清除過期的翻譯。

## 版型與圖示

- **12 種經典風格、72 張可編輯範例**：編輯刊物、瑞士網格、水墨、包浩斯、Art Deco、植物圖譜、建築、海洋圖誌、陶土、森林、黑白與學術。六張 ImageGen 背景保留獨立文字。[背景提示詞](templates/PROMPTS.md)。
- **14 種構圖**：封面、編輯式內容、比較、流程、時間軸、指標、長條圖、表格、圖片、引言、章節、圖示網格、循環及關係圖。
- **6,870 個 MIT 授權通用圖示**：中英文搜尋、分類、插入、複製貼上、位置、尺寸、顏色及旋轉；首次使用才載入向量資料，不依賴 CDN。[來源與授權](core/assets/README.md)。

瀏覽器與 PPTX 共用構圖資料；文字、圖解及圖示輸出為可編輯物件。原版面匯入保留頁面影像與講稿；文字匯入會重新排版。要完整保留流程、來源及版本，請使用 JSON 備份。PowerPoint 動畫與嵌入影音不會轉入。

## 受管理環境

嵌入既有服務時，可用 `createApp({ embedded: true, externalServices: false })` 關閉外部 AI 和 NotebookLM。伺服器會在讀取憑證或送出素材前拒絕請求，介面只顯示可用的本機流程。貼上文字、上傳文件、編輯、審查、匯出與演練照常可用。嵌入服務須驗證登入及隔離帳號，詳見 [API](docs/API.md)。

## 選用免費 AI

各階段明確送出後才使用你的 OpenRouter key。模型固定 `openrouter/free`、價格上限為零，沒有付費備援；金鑰只留在頁面記憶體。

大綱包含兩份獨立提案、兩次交叉修訂與一次整合；後續可修改大綱、逐頁設計、指定頁重設、翻譯及視覺審查。支援 SSE 進度、取消、重試和保存進度，每個資料庫限制滾動 24 小時內 20 次流程。素材、設計文字，以及選取的參考圖／審查截圖會依階段送出，不會傳送 NotebookLM 登入檔。

供應商可能限流，錯誤會保留原稿。沒有金鑰仍可使用本機規則大綱、手動設計與審查。本輪使用本機模擬供應商驗證，沒有消耗真實 API 額度。[官方免費路由](https://openrouter.ai/openrouter/free)。

## NotebookLM

可直接貼上匯出的筆記／來源文字，或上傳下載的文件。選用本機連接器後，可連接帳號、瀏覽筆記本，選取來源／報告／筆記／資訊圖，以及產生、查詢和恢復報告或學習指南工作。

[安裝與登入步驟](docs/API.md#notebooklm-setup)。登入檔只存於本機帳號目錄，POSIX 目錄／檔案權限為 `0700`／`0600`，不進入簡報、瀏覽器儲存或備份。移除連線會刪除登入檔；取消等待不能撤回 Google 已接受的工作。實際 Python 介面及本機模擬流程已驗證，真實 Google 登入需要你的帳號，未在本輪實測。

## 瀏覽器版與本機版

| 功能 | GitHub Pages | 本機 Node.js |
| --- | --- | --- |
| 素材文字、規則大綱、設計／審查、圖示、雙語手動編輯 | 支援 | 支援 |
| Markdown／JSON、瀏覽器版本、演練、畫記、觀眾視窗、列印 PDF | 支援 | 支援 |
| SQLite、PPTX 匯入匯出、PDF 文字擷取、選用免費 AI | 需本機伺服器 | 支援 |
| 原版面 PPTX 匯入、WAV 配音、NotebookLM 連接器 | 需本機伺服器 | 安裝對應 CPU 工具後支援 |

草稿儲存在 IndexedDB。重新整理時，分頁會暫存尚未完成的寫入，開啟時再核對版本。大量圖片可能超過分頁暫存容量，離開前請等候「已儲存在瀏覽器」。清除網站資料會刪除草稿，請下載 JSON 備份。SQLite 保留最近 50 個版本，過期寫入回報衝突。講者與觀眾視窗使用相同瀏覽器及來源；裝置朗讀只選本機語音。

## 設定與驗證

- `PORT`：預設 `4173`；`SLIDES_DATABASE`：SQLite 路徑。
- `SLIDES_LIBREOFFICE`、`SLIDES_PDFTOPPM`、`SLIDES_PDFTOTEXT`、`SLIDES_ESPEAK`：CPU 工具路徑。
- `SLIDES_NOTEBOOKLM_PYTHON`：安裝選用連接器的 Python 路徑。
- 設計流程最多 30 頁；既有一般簡報最多 200 頁。素材最多 24 份／120,000 字元；文件請求上限 20 MiB，圖像另有容量限制。

```sh
npm ci
npx playwright install chromium
npm run verify
npm audit
node scripts/benchmark.mjs
node scripts/benchmark-icons.mjs
node --expose-gc scripts/benchmark-history.mjs
```

`verify` 執行 ESLint、TypeScript checkJS、單元／HTTP／SQLite／Python 介面測試、靜態建置與連結檢查、Chromium 端到端測試。CPU 測試需安裝上述工具。

本輪 97 項單元／API 測試、42 項瀏覽器測試全數通過。相同輸出的交錯微基準測試中，圖示搜尋中位數由 1,593.25 降至 292.66 ms；簡報清單查詢由 32.56 降至 10.02 ms。這是共用主機上的指定負載，不代表整體介面加速倍數。大型版本清單另以摘要索引消除整批快照載入；12 個約 4 MiB 版本的清單讀取中位數由 638.69 降至 0.14 ms。[完整驗證與測量方法](docs/VERIFICATION.md)。

## 展示頁與授權

沿用原生 HTML／CSS／JavaScript。`npm run build` 產生 `dist/`，包含完整瀏覽器操作展示，體積上限 20 MiB。先以 **Verify** 執行完整驗證，通過後再用 **Publish demo** 部署 Pages。兩者皆支援手動觸發：

```sh
gh workflow run ci.yml --ref main
gh workflow run pages.yml --ref main
```

[API 與資料格式](docs/API.md) · [使用指南](https://teddashh.github.io/slides-helper/guide.html)

MIT 授權。圖示保留 Tabler／Phosphor 授權聲明；依賴及選用連接器各自保留授權，詳見 [UPSTREAMS.md](UPSTREAMS.md)。
