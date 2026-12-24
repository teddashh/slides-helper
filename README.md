# 簡報小幫手

先寫大綱、設計版面、預覽和定稿。需要上台時，可以直接放映，也能另外開啟演練室。核心流程免 GPU、免 API 金鑰。

[線上體驗](https://teddashh.github.io/slides-helper/) · [English](README.en.md) · [使用指南](https://teddashh.github.io/slides-helper/guide.html) · [上游紀錄](UPSTREAMS.md)

![十二種風格的可編輯內容頁](public/design-gallery.png)

## 從現有簡報開始

- **直接下載 PowerPoint**。在[線上版](https://teddashh.github.io/slides-helper/)開啟範例，改標題、貼上圖示，就能匯出單頁或整份 PPTX。首次匯出會讀取同站資源。瀏覽器在裝置上製作檔案，講稿也會寫進檔案，分享前請檢查。
- **改一個數字，保留原版面**。本機版安裝 LibreOffice 和 Poppler 後，匯入 PPTX，選「保留版面，分區編輯」。在畫布或設計工作室點文字或表格數字，可修改、復原或還原該區原文。系統另建副本，表格線與複雜物件保留在底圖。編輯區匯出為文字方塊。要大改構圖，可先存版本，再重新排版。
- **只採用同意的改稿**。在原稿的審查畫面選「比較 AI 改稿」，開啟同一份專案回傳的 JSON 或 ZIP。左右核對每頁，勾選要採用的頁面，另行確認衝突。系統保留改稿前版本，作者再次定稿後才能開始演練或放映。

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

![逐頁設計中的植物圖譜封面、縮圖與圖示入口](public/design-studio.png)

1. **整理素材**。設定主題、聽眾、語言、封面和頁數。加入文字、PDF、PPTX 或圖片，標記必用和參考來源。頁數填 0 讓系統安排，填 1 做資訊圖。開啟「開始設計流程」可接續這個分頁未完成的素材。也能從清單載入其他素材草稿，或按「清除這份素材草稿」。
2. **編排大綱**。比較敘事、證據和行動三種本機提案。從側欄選一頁，插入、調序或移除頁面。指定來源圖片，分別編寫圖片與圖解方案，用自己的內容預覽候選版型。鎖定合適的構圖，按「確認大綱，進入設計」。
3. **逐頁設計**。點「風格」[比較 12 種主題](docs/theme-picker.png)，用封面及內頁試看，確定後再整份套用。直接編輯文字、標籤、表格和數值。可只換一個元件，也能指定參考圖要採用或保留的內容、版面、圖像、概念與風格。回大綱調整順序時，未變動的頁面保留設計、講稿與版本。
4. **預覽與修訂**。在畫布按「預覽」，用方向鍵翻頁，按「修改此頁」回到原頁。預覽不計時，也不連接觀眾視窗。設計工作室可儲存和還原逐頁版本，亦可選用免費模型審查截圖。
5. **檢查與定稿**。從整份縮圖核對順序和內容，按縮圖放大。系統檢查缺少的標題、必用來源和文字溢位。修好標示的頁面，再按「確認定稿」。空白簡報、範本和匯入檔都能在畫布完成這一步。
6. **選擇放映或演練**。定稿後按「開始簡報」才會放映。若選「準備演練」，可編寫分段講稿、設定計時、加入現場示範或使用 CPU 配音。「開始試講」只在講者端執行。按 Esc 回演練室，再按「返回定稿」。

**修改定稿**。調整講稿和時間會保留定稿狀態。要改投影片，按「返回製作」，修改完成後重新確認定稿。英文和繁中版本共用設計與圖像。可匯出整份或單頁 PPTX、備份 JSON 或列印 PDF。

![製作、檢查、定稿與選用演練室的實際畫面](docs/workflow.png)

既有精緻版型會保留設計、圖示和頁面 ID，再接入流程。增刪、重排與修改會同步大綱、版本和審查狀態，清除過期的翻譯。

## 同一份內容，比較三種設計

![以街角書站為例，比較敘事留白、證據比較和圖解路徑的封面與內頁](public/art-studies.png)

在大綱按「比較三種視覺提案」，選一張有代表性的內頁，連同封面一起看。採用方向後，已鎖定的版面會保留。進入逐頁設計，按「參考版面」比較從 72 張範例中選出的六張，借用構圖並保留自己的內容。圖片頁可改用左圖、右圖、直幅或全景，另編圖說。

**讓 AI 接續設計**。重設單頁時，模型可看到這一頁、已選的參考圖、設計方向、前次問題、修改指示與最近版本摘要。可取消附上封面和相鄰頁縮圖。勾選圖示搜尋後，支援工具的模型能從內建圖庫挑圖。其他模型仍可用關鍵字配圖。

**核對輸出的 PPTX**。啟動本機版並安裝 LibreOffice 和 Poppler，在審查畫面按「檢視 PPTX 成品」，逐頁查看匯出檔的轉圖。選用「讓 AI 逐頁審查並修正 PPTX」時，可指定單頁或整份。每頁最多修正兩輪，每輪重匯再查。成品問題須由同頁重新通過成品審查才能解除。最後由你決定何時定稿、是否演練。

**交給另一個 AI 或同事**。按「下載 AI 接手專案」即可在本機打包可編輯 PPTX、逐頁預覽、設計決策、來源、版本和[接手指引](skills/slides-helper/SKILL.md)。ZIP 也含講稿和歷次指示，分享前先檢查。解壓縮後可用 `node resume.mjs --icons book` 搜尋圖示，再按[單頁改稿範例](docs/API.md#agent-handoff)輸出新檔。

## 版型與圖示

- **12 種經典風格、72 張可編輯範例**：編輯刊物、瑞士網格、水墨、包浩斯、Art Deco、植物圖譜、建築、海洋圖誌、陶土、森林、黑白與學術。六張 ImageGen 背景保留獨立文字。[背景提示詞](templates/PROMPTS.md)。
- **14 種構圖**：封面、編輯式內容、比較、流程、時間軸、指標、長條圖、表格、圖片、引言、章節、圖示網格、循環及關係圖。
- **6,870 個通用圖示**。在逐頁設計或畫布按「挑選圖示」，用中英文搜尋或按分類挑選。[圖示庫](docs/icon-library.png)會優先列出名稱與翻譯直接符合的結果。點選插入後直接拖曳，或輸入座標、尺寸、色彩和角度。跨頁複製貼上會產生獨立圖層。向量素材內建，首次使用才載入。[來源與授權](core/assets/README.md)

瀏覽器與 PPTX 共用構圖資料；文字、圖解及圖示輸出為可編輯物件。原版面匯入保留頁面影像與講稿；文字匯入會重新排版。要完整保留流程、來源及版本，請使用 JSON 備份。PowerPoint 動畫與嵌入影音不會轉入。

## 受管理環境

嵌入既有服務時，可用 `createApp({ embedded: true, externalServices: false })` 關閉外部 AI 和 NotebookLM。伺服器會在讀取憑證或送出素材前拒絕請求，介面只顯示可用的本機流程。貼上文字、上傳文件、編輯、審查、匯出與演練照常可用。嵌入服務須驗證登入及隔離帳號，詳見 [API](docs/API.md)。

在上面的設定加上 `allowFreeAI: true` 可單獨開放免費模型。使用者需自備金鑰，NotebookLM 仍關閉。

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
| 匯出整份或單頁 PPTX、比較 JSON／ZIP 改稿 | 支援 | 支援 |
| SQLite、PPTX 匯入、PDF 文字擷取、選用免費 AI | 需本機伺服器 | 支援 |
| PPTX 成品預覽與交接包、原版面匯入、WAV 配音、NotebookLM 連接器 | 需本機伺服器 | 安裝對應 CPU 工具後支援 |

瀏覽器把草稿儲存在 IndexedDB，開啟一份簡報才載入它的歷史版本。重新整理後會核對尚未完成的寫入。含大量圖片的簡報若超出分頁暫存容量，會改用獨立的 IndexedDB 暫存。離開前請等候「已儲存在瀏覽器」，並下載 JSON 備份。清除網站資料會刪除本機草稿。SQLite 保留最近 50 個版本，過期寫入會回報衝突。講者與觀眾視窗須使用相同瀏覽器及來源。裝置朗讀只使用本機語音。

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

同一份 30 頁、480 個圖示的簡報，匯出中位數從 176.85 降至 149.04 毫秒。三頁 Atlas 範例共用一張原圖後，PPTX 從 8,060,477 降至 2,700,515 位元組，逐頁轉圖完全相同。

151 項單元／API 測試及 75 項瀏覽器測試通過。30 頁成品審查的資料準備與模擬回覆中位數從 221.48 降至 101.92 毫秒，不含轉檔、網路和推論。在 30 頁簡報中，大綱切頁的中位數從 18.2 降至 6.5 毫秒。64 份簡報、每份 10 個歷史版本的本機資料讀取階段從 123.8 降至 6.8 毫秒。這些數字只涵蓋指定操作。[驗證紀錄與量測方式](docs/VERIFICATION.md)

## 展示頁與授權

沿用原生 HTML／CSS／JavaScript。`npm run build` 產生 `dist/`，包含完整瀏覽器操作展示，體積上限 20 MiB。先以 **Verify** 執行完整驗證，通過後再用 **Publish demo** 部署 Pages。兩者皆支援手動觸發：

```sh
gh workflow run ci.yml --ref main
gh workflow run pages.yml --ref main
```

[API 與資料格式](docs/API.md) · [使用指南](https://teddashh.github.io/slides-helper/guide.html)

MIT 授權。圖示保留 Tabler／Phosphor 授權聲明；依賴及選用連接器各自保留授權，詳見 [UPSTREAMS.md](UPSTREAMS.md)。
