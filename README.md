# 簡報小幫手

把製作、講稿、演練與播放放在同一份簡報。免 GPU；核心功能不需要 API 金鑰。

[線上體驗](https://teddashh.github.io/slides-helper/) · [English](README.en.md) · [上游紀錄](UPSTREAMS.md)

![Template gallery](docs/gallery.png)

## 開始使用

安裝 Node.js 24 或以上版本：

```sh
git clone https://github.com/teddashh/slides-helper.git
cd slides-helper
npm ci
npm start
```

開啟 <http://127.0.0.1:4173>。資料庫位於 `data/slides.sqlite`。預設只接受本機連線。

要保留匯入 PPTX 的圖片、圖表與原版面，另外安裝免費的 LibreOffice 與 Poppler。Ubuntu / Debian：

```sh
sudo apt-get install libreoffice-impress poppler-utils fonts-noto-cjk
```

沒有這兩個工具時，介面會先說明文字匯入的差異，由你選擇是否繼續。文字匯入保留標題、文字與講稿，並重新排版。原版面模式保留頁面影像與可編輯講稿；按「轉為可編輯排版」後，可編輯抽出的文字。PowerPoint 動畫與嵌入影音不會轉入。

## 製作與上台

1. 選一套主題與範例，或匯入 Markdown、JSON、PPTX。
2. 編輯標題、內容、講稿、版型、順序與每頁時間。可複製、復原、儲存版本與還原。
3. 下載 JSON 備份，或存入本機 SQLite。伺服器保留最近 50 個版本，過期版本寫入會回報衝突。
4. 開始簡報，開啟觀眾視窗。觀眾看不到講者筆記；兩個視窗須使用相同瀏覽器與來源。
5. 使用方向鍵換頁、計時、裝置本機語音、畫記錄製與重播。匯出 PPTX 或透過瀏覽器列印 PDF。

十二套經典主題包含編輯刊物、瑞士網格、水墨、包浩斯、Art Deco、植物圖譜、建築、海洋圖誌、陶土、森林、黑白與學術風格。提供 12 份原創範例、共 72 張投影片，六張 ImageGen 原創背景；文字沒有烘焙進背景。[背景提示詞](templates/PROMPTS.md)。

## 免費 AI 草稿與修改

在本機版選擇 AI 製作或修改，輸入自己的 OpenRouter API key。金鑰只留在當次頁面記憶體，不寫入資料庫或備份。送出前，介面會說明提示詞及目前簡報文字將傳給 OpenRouter。

模型固定為 `openrouter/free`，價格上限為零，不會切換付費模型。供應商可用量與免費政策會變動；額度用完會顯示錯誤，原簡報仍保留。可以取消生成，並在同一份簡報上繼續修改。驗證使用本機模擬供應商，沒有消耗真實 API 額度。[官方免費路由](https://openrouter.ai/openrouter/free)。

## 瀏覽器版與本機版

| 功能 | GitHub Pages | 本機 Node.js |
| --- | --- | --- |
| 主題、編輯、Markdown / JSON、演練與觀眾視窗 | 支援 | 支援 |
| 瀏覽器草稿與版本、列印 PDF、本機語音 | 支援 | 支援 |
| SQLite、伺服器版本、PPTX 匯入匯出、選用免費 AI | 不提供伺服器功能 | 支援 |
| PPTX 原版面匯入 | 不提供 | 另需 LibreOffice / Poppler |

瀏覽器草稿存在 IndexedDB；清除網站資料會刪除草稿，請下載 JSON 備份。本機朗讀依賴作業系統已安裝的語音，不會自動使用遠端語音。這不是多人協作或遠端投影服務。

## 設定與驗證

- `PORT`：預設 `4173`。
- `SLIDES_DATABASE`：覆寫 SQLite 路徑。
- `SLIDES_LIBREOFFICE`、`SLIDES_PDFTOPPM`：覆寫 CPU 轉換工具路徑。
- 簡報上限 200 頁，JSON 與 PPTX 請求上限 20 MiB。原版面圖像另有容量與時間上限；大檔請拆分。

```sh
npm ci
npx playwright install chromium
npm run verify
npm audit
node scripts/benchmark.mjs
```

`verify` 執行 ESLint、全執行期 JavaScript 的 TypeScript checkJS、單元與真實 HTTP / SQLite 測試、靜態建置、連結檢查與 Chromium 端到端測試。CPU 視覺測試需安裝上述轉換工具。

## 展示頁

沿用原生 HTML / CSS / JavaScript，沒有額外前端框架。`npm run build` 產生 `dist/`，包含可操作的離線草稿展示，體積上限 20 MiB。GitHub Actions 的 **Publish demo** 以手動觸發方式部署 Pages：

```sh
gh workflow run pages.yml --ref main
```

[API 與資料格式](docs/API.md) · [驗證與效能數據](docs/VERIFICATION.md) · [使用指南](https://teddashh.github.io/slides-helper/guide.html)

MIT 授權。外部參考專案與 runtime 依賴的授權各自保留，詳見 [UPSTREAMS.md](UPSTREAMS.md)。
