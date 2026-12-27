# 簡報小幫手安裝與資料管理

[返回首頁](../README.md) · [English](SETUP.en.md) · [有聲簡報範例](https://teddashh.github.io/slides-helper/guide.html)

只需編輯簡報、匯入品牌範本、錄音、標註與匯出有聲 PPTX，可以直接用[網頁版](https://teddashh.github.io/slides-helper/)。要匯入既有 PPTX 的內容、擷取 PDF 文字、使用自己的 API 金鑰、連接 NotebookLM 或保留伺服器版本，請安裝本機版。

## 安裝本機版

準備 Git 與 Node.js 24 以上版本。基本功能可用 CPU 執行，免 API 金鑰。

```sh
git clone https://github.com/teddashh/slides-helper.git
cd slides-helper
npm ci
npm start
```

開啟 <http://127.0.0.1:4173>。預設只接受本機連線。下方指令適用於 Linux 或 macOS 終端機。要換啟動設定，先按 `Ctrl+C` 停止本機程式，再於專案目錄執行相應指令。

需要預覽 PowerPoint 或保留匯入簡報的原版面，請安裝 LibreOffice Impress 與 Poppler。Poppler 也能擷取 PDF 文字。eSpeak NG 可在本機產生一般朗讀 WAV。在 Ubuntu 或 Debian 可一次安裝這些工具與中文字型。

```sh
sudo apt-get install libreoffice-impress poppler-utils fonts-noto-cjk espeak-ng
```

## 設定個人 API 金鑰

1. 在右上角選 **AI 金鑰**，選擇 OpenAI、Google Gemini、Grok（xAI）、Claude（Anthropic）或 OpenRouter，貼上對應金鑰。Claude Code 使用 API 金鑰時，請用相同的 `ANTHROPIC_API_KEY`。帳號登入憑證無法代用。
2. 沿用預設或填入帳戶可用的模型 ID，按 **完成**。可選免費或付費模型。OpenRouter 預設使用 `openrouter/free`。服務失敗時不會自動改用其他供應商。
3. **測試連線** 可略過。它只查金鑰或模型存取權，沒有傳送簡報、產生內容或使用生成額度。有些金鑰只允許生成。

各家金鑰分開保留在目前分頁的記憶體中。重新整理、關閉分頁或選 **全部清除** 即可移除。公開網頁版不收金鑰。

**送出前核對資料與費用。** 設計與翻譯可能傳送素材、講稿及參考圖。視覺審查會把專案交給伺服器，模型會收到所選頁面的截圖、頁碼和指示。請先移除機密資料。供應商依帳戶方案計費，每個資料庫在滾動 24 小時內最多嘗試生成 20 次，與雲端配音共用。

若採用其他相容 Chat Completions 的服務，以實際服務網址取代下方範例。開啟 **OpenAI-compatible**，核對顯示的主機後再填入金鑰及模型 ID。

```sh
SLIDES_OPENAI_BASE_URL=https://your-host.example/v1 npm start
```

## 為定稿配音

確認定稿後開啟 **我的聲音與畫記**，選投影片與講稿段落。

- **自行錄音**。使用 localhost 或 HTTPS，允許麥克風後按 **開始錄音**。也可選 **匯入音檔**。每段最多 5 分鐘，每個匯入檔上限 32 MiB。
- **雲端配音**。選 Gemini 或 Grok，設定金鑰，再選預設聲線或填入該服務已授權的聲音 ID。**配這一段** 成功後會取代該段錄音和畫記。**補齊缺少的配音** 會略過已有錄音、空白、現場示範和超過 600 字的段落。送出前核對段數及字數，每段占一次額度。取消會保留已完成的段落，已送出的請求仍可能計費。
- **同步畫記**。按 **播放錄音，補畫重點**，用時間軸定位並畫螢光筆。變更講稿或版面會停用舊錄音，仍可下載 WAV。放映時選 **播放我的聲音**。講者與觀眾視窗須在同一瀏覽器開啟相同網站。

### 選用本機 AI 讀稿

ZipVoice 可用本人的短錄音合成中文或英文配音，僅在個人本機版提供。請先閱讀 [ZipVoice 模型的非商業用途條款](https://huggingface.co/k2-fsa/ZipVoice#4-license)。若用途符合條款，準備 Python 3.12 以上版本與 uv，連網安裝。

```sh
python3 scripts/install-zipvoice.py --accept-noncommercial
SLIDES_ZIPVOICE_DIR="$HOME/.local/share/slides-helper/zipvoice" npm start
```

選 **用我的聲音讀稿 · 本機 AI**，錄製或匯入本人 3 至 15 秒的聲音，核對逐字稿並勾選同意。每段講稿上限 600 字。樣本交由本機處理，關閉工作室即清除。請勿將此個人伺服器代理給其他使用者。

## 連接 NotebookLM

可直接貼上筆記或匯入已下載的資料。若要瀏覽筆記本、挑選來源或產生報告與學習指南，可安裝非官方連接器。內容與報告產生仍由 Google 處理。請在可開啟瀏覽器登入的電腦執行。

```sh
NB="$HOME/.local/share/slides-helper/notebooklm"
python3 -m venv "$NB"
"$NB/bin/pip" install "notebooklm-py[browser]==0.8.7"
"$NB/bin/python" -m playwright install chromium
"$NB/bin/notebooklm" login --storage "$HOME/.local/share/slides-helper/notebooklm-session.json"
SLIDES_NOTEBOOKLM_PYTHON="$NB/bin/python" npm start
```

在素材步驟選 **NotebookLM**，載入 `notebooklm-session.json` 並連接。請將登入檔視同密碼，切勿提交到 Git 或放進分享資料夾。中斷連線只會刪除伺服器的登入副本。請另外妥善保管或刪除原始登入檔。停止等待無法撤回 Google 已接受的工作。[連線與帳戶管理](API.md#notebooklm-setup)

## 備份與交付

| 要保留的內容 | 建議做法 |
| --- | --- |
| 草稿與講稿 | 等待「已儲存在瀏覽器」，下載 JSON 備份。清除網站資料會移除本機草稿。共用電腦請使用獨立瀏覽器設定檔。 |
| 原始錄音與同步畫記 | 逐段另存 WAV，並下載有聲 PPTX 保留同步播放效果。一般 PPTX、JSON 和伺服器歷史都不含錄音。 |
| 可編輯的圖表與表格 | 另存一般 PPTX。在有聲版中，加上畫記的圖表與表格會使用可編輯的文字與圖形來固定位置。 |
| 伺服器版本 | SQLite 保留最近 50 個版本。定期備份資料庫，將 NotebookLM 登入資料與可分享的備份分開。 |

請用 PowerPoint 的投影片放映播放有聲檔。缺錄或內容已變更的頁面經確認後會靜音並改為手動換頁。有聲檔不含文字講稿，收件者仍能取出內嵌音訊。交付前請核對錄音和品牌素材的分享權限。

## 管理員設定

| 環境變數 | 用途 |
| --- | --- |
| `PORT`、`SLIDES_DATABASE` | 預設為 `4173` 與 `data/slides.sqlite` |
| `SLIDES_LIBREOFFICE`、`SLIDES_PDFTOPPM`、`SLIDES_PDFTOTEXT`、`SLIDES_ESPEAK` | 找不到系統工具時指定執行檔路徑 |
| `SLIDES_NOTEBOOKLM_PYTHON`、`SLIDES_ZIPVOICE_DIR` | 連接器的 Python 執行檔與個人本機語音模型目錄 |
| `SLIDES_OPENAI_BASE_URL` | 相容服務的 API 網址，包含版本路徑 |

整合到共用網站時，主機須驗證登入、隔離每位使用者的資料和登入檔，並避免記錄請求內容或憑證。以 `createApp({embedded:true, externalServices:false})` 關閉外部 AI 與 NotebookLM。若要只開放免費模型，可加上 `allowFreeAI:true`。若要讓使用者在 HTTPS 上自備金鑰並使用雲端配音，可加上 `allowDirectAI:true`。兩種設定都能保持 NotebookLM 關閉。共用站停用 ZipVoice。

[API 與部署設定](API.md) · [MIT 授權](../LICENSE) · [圖示、相依套件與模型授權](../UPSTREAMS.md)
