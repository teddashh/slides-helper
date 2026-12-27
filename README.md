# 簡報小幫手

**[播放 48 秒決策簡報](https://teddashh.github.io/slides-helper/guide.html#ai) · [開啟可編輯副本](https://teddashh.github.io/slides-helper/#ai) · [English](README.en.md)**

## AI 客服，該全面上線嗎？

![AI 客服試點決策封面，戴著耳麥的電腦與客服員](docs/ai-support.jpg)

一千件模擬工單，有六百件自動結案。七天後，一百二十件又轉給真人。第三頁用原生圖表比較 60% 和 48%，第四頁把人工接手與抽查時間算進去，第六頁試算多轉接多少件就不再省錢。最後兩頁列出唯讀查件的權限、停用條件和擴大試點的門檻。

[有聲 PPTX](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/AI-support.pptx) · [可編輯圖表與表格](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/AI-support-editable.pptx) · [MP4](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/AI-support.mp4) · [專案 JSON](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/AI-support.json) · [品牌檔](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/OrgSlave-brand.json) · [PowerPoint 範本](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/OrgSlave.potx)

八頁試算皆為虛構，視覺參考[社畜救星](https://orgslave.com/)。旁白用 Web ComfyUI 自訓的 BreezyVoice 角色 Gemini。可編輯版保留原生圖表和活頁簿，有聲版在畫記頁使用可編輯形狀固定座標，避免播放時標記偏移。

## 兩張收據，一通電話

![社畜劇場第一幕，客服櫃台前大家搶著開單](docs/office-cinema.jpg)

[播放 13 秒國片短劇](https://teddashh.github.io/slides-helper/guide.html#cinema) · [編輯副本](https://teddashh.github.io/slides-helper/#cinema) · [有聲 PPTX](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Office-cinema.pptx) · [可編輯 PPTX](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Office-cinema-editable.pptx) · [國片範本](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Office-cinema.potx) · [MP4](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Office-cinema.mp4)

同筆交易被扣兩次，誰能處理？三幕對白由 Gemini 透過 agy CLI 編寫，Web ComfyUI 自訓的 BreezyVoice 角色 Grok 配演。前兩份的聲音名稱都是本機角色名，沒有使用 Google 或 xAI 的雲端配音。第三份可聽[免費的 Kokoro 本機配音](https://teddashh.github.io/slides-helper/guide.html#folio)。播放三份範例都免金鑰。

按「編輯副本」會把配音和畫記一起存到這台裝置。試著換掉來電者的台詞，定稿後只重配第二幕，其餘兩幕沿用原本的聲音。

## 先匯入公司範本

在[首頁](https://teddashh.github.io/slides-helper/)選「匯入公司範本」。載入未加密的 PPTX、POTX 或 THMX（上限 20 MiB），也可直接載入本工具的品牌 JSON。解析在瀏覽器內完成。預覽第一份母片的三組色票、字型與字級，確認可辨識的原始 PNG／JPEG 標誌與 16:9 背景。缺少的欄位可自行補齊，按「套用並鎖定全篇」才會建立簡報。取消會保留原狀。

工具使用一組字型和三種字級，無法逐一重現多母片的任意版面、特效或動畫。需要保留既有頁面時，使用下方的簡報匯入流程。品牌檔可能包含公司圖檔，分享前請核對權限。

## 九秒試改一份書站季報

主管把預估成長率從 25% 改成 28%，半小時後要上台。打開原稿改一個數字，保留品牌、圖片和其他頁。再挑出主管要看的三頁，重錄改過的那一頁。

[播放 9 秒有聲範例](https://teddashh.github.io/slides-helper/guide.html#folio) · [開啟編輯器](https://teddashh.github.io/slides-helper/) · [English](README.en.md) · [使用指南](https://teddashh.github.io/slides-helper/guide.html) · [上游紀錄](UPSTREAMS.md)

[編輯這份範例](https://teddashh.github.io/slides-helper/#folio) · [下載 1.5.0 與範例檔](https://github.com/teddashh/slides-helper/releases/tag/v1.5.0) · [使用自己的 AI 金鑰](#用自己的-ai-金鑰)

![書站報告的第二頁，螢光筆跟著旁白標出河畔和 25%](docs/folio.jpg)

[下載有聲 PPTX](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Folio.pptx) · [下載原生圖表 PPTX](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Folio-editable.pptx) · [示範影片 MP4](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Folio.mp4) · [編輯用 JSON](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Folio.json) · [品牌檔](https://github.com/teddashh/slides-helper/releases/download/v1.5.0/Folio-brand.json)

先聽第二頁。旁白講到「河畔」和「25%」時，螢光筆依序畫出兩個重點。按「編輯副本」試改數字，原始範例會保留。範例使用虛構資料與 Kokoro 合成語音。從原稿到交付可在本機完成，無需 GPU 或付費 API。

## 從一份報價到兩場報告

1. **沿用核准的品牌。** 在畫布按「設定品牌規範」，或在逐頁設計按「品牌規範」。放入原始標誌與 16:9 底圖，填入三組 HEX 色碼、字型和標題／內文／小字的 pt，逐頁預覽後鎖定。溢位時改文案或版面，工具保留指定字級。下次從首頁的風格選單直接沿用，或下載品牌檔給同事。
2. **只改被點名的內容。** 標題、文字、圖示和圖片各自獨立。用「加入圖片」拖曳、縮放或換圖。試算表資料可改值，一般 PPTX 保留原生圖表和表格。已經烘進圖片的字仍是像素。原始投影片若有可辨識文字區，本機版可保留底圖分區修改。
3. **把現有成果放在一起。** 「加入素材與設定」支援一次拖入 Word 文件、Excel 報價、文字與圖片，也能貼上 AI 討論。長文可先摘錄原句，保留全文參考。失敗檔案可單獨重試。本機版也能讀 PDF、PPTX，連上 NotebookLM 後可選整本、指定文件或只取摘要。
4. **給不同聽眾不同版本。** 在畫布按「建立分眾版」，替主管挑三頁決策重點，替團隊留八頁執行細節。選用途與頁數、調整順序、預覽後另存草稿。選取頁的講稿、圖片和品牌會跟過去。原始素材、舊版與錄音留在原專案。「此頁修改紀錄」可比較差異、還原單頁或找回刪除的頁面。
5. **定稿後再錄、再練、再播。** 用「我的聲音與畫記」錄下講稿或匯入音檔。重聽時用螢光筆畫重點，現場按「播放我的聲音」就能連續播放。也可交付有聲 PPTX。選用本人樣本合成前，請先看下方的授權與安裝條件。

[品牌設定畫面](docs/brand.jpg) · [分眾預覽](docs/edition.jpg) · [逐頁比較 25% 和 28%](docs/history.jpg)

品牌鎖防止日常誤改。作者可以明確解鎖，收件人仍能編輯匯出的 PowerPoint。字型需安裝在播放裝置上。品牌檔含標誌與底圖，外傳前請檢查權限。只有構圖要共用時，可另存不含品牌素材的純版型。

每頁會在這個瀏覽器保留最多 30 筆自動修改紀錄。連續打字會合併，大型圖片或畫記會縮短紀錄。自動紀錄與錄音不會跟著 JSON 走。

## 先做一份三頁簡報

1. 在首頁按「試用範例」，用右箭頭看第二頁。或貼上自己的主題和重點。用 `## 小標` 分段，每段的數字會跟著小標移動。
2. 選風格並按「編輯簡報」。點預覽裡的標題、欄位或數字修改，也能復原。手機上可按「選擇文字」放大操作。要調順序，先選「先看大綱」。
3. 按「下載 PPTX」，選頁或下載整份。工作室預設不含講者筆記。修改後可直接再下載。

![首頁以自己的筆記預覽第二頁](public/notes-preview.jpg)

**手上只有主題**時，選「選用途，跟著寫」，依工作進度、提案或教學提示回答。留白的問題不會出現在投影片。首頁依本機規則整理原文，無須送到雲端。若要附文件，按「加入素材與設定」帶入原文和風格，選自動、單頁或指定頁數。審查會指出缺少必用資料的位置，無法判定時可回大綱核對。

**要換版面**時，在畫布比較以本頁內容排出的候選版型。套用後可復原。原生試算表、照片與匯入的原版面保留專用編輯方式。

![十二種風格的可編輯內容頁](public/design-gallery.png)

## 從現有簡報開始

- **直接下載 PowerPoint**。在[線上版](https://teddashh.github.io/slides-helper/)開啟範例，改標題、貼上圖示，就能匯出單頁或整份 PPTX。首次匯出會讀取同站資源。瀏覽器在裝置上製作檔案，講稿也會寫進檔案，分享前請檢查。
- **改一個數字，保留原版面**。本機版安裝 LibreOffice 和 Poppler 後，匯入 PPTX，選「保留版面，分區編輯」。在畫布或設計工作室點文字或表格數字，可修改、復原或還原該區原文。系統另建副本，表格線與複雜物件保留在底圖。編輯區匯出為文字方塊。要大改構圖，可先存版本，再重新排版。
- **只採用同意的改稿**。在原稿的審查畫面選「比較 AI 改稿」，開啟同一份專案回傳的 JSON 或 ZIP。左右核對每頁，勾選要採用的頁面，另行確認衝突。系統保留改稿前版本，作者再次定稿後才能開始演練或放映。

## 從試算表到觀眾版

[下載四頁書站範例](public/reading-room.json)，在首頁匯入 JSON。第二頁是橫條圖，第三頁是表格，各自使用獨立的示範資料。

1. **沿用版型**。在新大綱選「沿用我的版型」，從舊稿、內建範例或版型檔預覽這次的內容。工作室的「風格」可「下載純版型」。檔案只含格式識別、內建主題和構圖順序。鎖定的頁面、指定的照片及不適合的構圖會保留。
2. **貼上試算表資料**。在逐頁設計貼上 Excel 選取範圍或 CSV，含欄名，最多 10 列、6 欄。橫條圖使用兩欄，數值統一為百分比或一般數字。預覽後新增一頁或保留版本並取代本頁。直接編輯欄位，翻譯時數字須留在原位。
3. **交付可編輯的檔案**。勾選「可在 PowerPoint 編輯資料」可輸出原生表格或含 Excel 活頁簿的單一數列橫條圖。選「觀眾版與選頁」，輸入 `1,3-4`，預設移除講者筆記，保留原頁碼。分享前仍需檢查畫面及內嵌資料。一般整份和單頁匯出保留講者筆記。

## 用自己的聲音講，讓重點跟著出現

定稿後選「我的聲音與畫記」。麥克風需要 HTTPS 或 localhost。可以先在第二頁講到數字時畫底線，試聽滿意再錄其他頁。

![講稿、播放位置與書站三個數字的同步畫記](docs/voice-studio.jpg)

1. **錄一段。** 選投影片或講稿段落，按「開始錄音」，照著講稿念，直接在畫面圈選。按「停止並儲存」。已有錄音就用「匯入音檔」。每段最多 5 分鐘，每檔最多 32 MiB。
2. **補畫或修正。** 選「播放錄音，補畫重點」。可暫停、拖曳時間軸、復原一筆或清除重畫。儲存會保留原錄音。講稿或版面改過會停用舊配音，仍可另存 WAV。
3. **上台或交檔。** 在講者視窗按「播放我的聲音」。聲音從講者裝置播放，觀眾視窗同步顯示筆跡。要帶到別台電腦，選「下載有聲 PPTX」，用 PowerPoint 的投影片放映播放。可取消「播完自動換頁」。缺錄或內容已改的頁面會先列出，確認後靜音，手動換頁。

聲音和這裡的畫記存在目前瀏覽器。一般 PPTX、JSON 和伺服器版本不備份錄音。清除網站資料前請下載 WAV 或有聲版。有聲版不含講稿文字，收件者可以取出內嵌音訊。共用電腦請用獨立瀏覽器設定檔。

用「螢光筆」畫出半透明重點，也能切回細筆。有聲版將有筆跡的圖表和表格輸出為可編輯文字與圖形，避免播放軟體重排數值後畫記移位。要改試算表資料，請另外保存一般 PPTX。

### 用 Gemini 或 Grok 金鑰配音

在本機版或已開放個人金鑰的 HTTPS 工作台，先定稿，再到「我的聲音與畫記」→「雲端配音」。選服務商並設定這個分頁的 AI 金鑰，選預設聲線或填入該服務已授權的聲音 ID。雲端金鑰不含範例的自訓角色。公開 Pages 不收金鑰。

「配這一段」可單獨重配，「補齊缺少的配音」會跳過已有錄音、空白、現場示範與超過 600 字的段落。送出前確認段數、字數與可能費用。每段會使用一次滾動生成額度，取消可保留已完成的段落。

### 選用本機 AI 讀稿

直接錄音免安裝模型。若要由自己的短樣本產生中英文配音，先確認符合 [ZipVoice 預訓練模型的非商業用途條款](https://huggingface.co/k2-fsa/ZipVoice#4-license)。在個人電腦備妥 Python 3.12+ 和 uv，執行下列指令。第一次安裝需要網路。

```sh
python3 scripts/install-zipvoice.py --accept-noncommercial
SLIDES_ZIPVOICE_DIR="$HOME/.local/share/slides-helper/zipvoice" npm start
```

開啟「用我的聲音讀稿 · 本機 AI」，錄製或匯入自己 3 至 15 秒的聲音，核對逐字稿並勾選同意。「用我的聲音讀這段」只合成目前段落。「補齊缺少的配音」會略過已有錄音、現場示範、空白或超過 600 字的段落。中途取消可保留已完成部分。關閉視窗會清除樣本。先試聽人名、數字與句尾，必要時改用本人錄音。共用站與靜態版不開放 ZipVoice。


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

1. **整理素材**。設定主題、聽眾、語言、封面和頁數。加入文字、PDF、PPTX 或圖片，標記必用和參考來源。頁數填 0 讓系統安排，填 1 做資訊圖。開啟「加入素材與設定」可接續這個分頁未完成的素材。也能從清單載入其他素材草稿，或按「清除這份素材草稿」。
2. **編排大綱**。比較敘事、證據和行動三種本機提案。從側欄選一頁，插入、調序或移除頁面。指定來源圖片，分別編寫圖片與圖解方案，用自己的內容預覽候選版型。鎖定合適的構圖，按「確認大綱，進入設計」。
3. **逐頁設計**。點「風格」[比較 12 種主題](docs/theme-picker.png)，用封面及內頁試看，確定後再整份套用。直接編輯文字、標籤、表格和數值。可只換一個元件，也能指定參考圖要採用或保留的內容、版面、圖像、概念與風格。回大綱調整順序時，未變動的頁面保留設計、講稿與版本。
4. **預覽與修訂**。在畫布按「預覽」，用方向鍵翻頁，按「修改此頁」回到原頁。預覽不計時，也不連接觀眾視窗。設計工作室可儲存和還原逐頁版本，亦可選用支援看圖的模型審查截圖。
5. **檢查與定稿**。從整份縮圖核對順序和內容，按縮圖放大。系統檢查缺少的標題、必用來源和文字溢位。修好標示的頁面，再按「確認定稿」。空白簡報、範本和匯入檔都能在畫布完成這一步。
6. **選擇放映或演練**。定稿後按「開始簡報」才會放映。若選「準備演練」，可編寫分段講稿、設定計時、加入現場示範或使用 CPU 配音。「開始試講」只在講者端執行。按 Esc 回演練室，再按「返回定稿」。

**修改定稿**。調整講稿和時間會保留定稿狀態。要改投影片，按「返回製作」，修改完成後重新確認定稿。英文和繁中版本共用設計與圖像。可匯出整份或單頁 PPTX、備份 JSON 或列印 PDF。

![製作、檢查、定稿與選用演練室的實際畫面](docs/workflow.png)

既有精緻版型會保留設計、圖示和頁面 ID，再接入流程。增刪、重排與修改會同步大綱、版本和審查狀態，清除過期的翻譯。

## 同一份內容，比較三種設計

![以街角書站為例，比較敘事留白、證據比較和圖解路徑的封面與內頁](public/art-studies.png)

在大綱按「比較三種視覺提案」，選一張有代表性的內頁，連同封面一起看。採用方向後，已鎖定的版面會保留。進入逐頁設計，按「參考版面」比較從 72 張範例中選出的六張，借用構圖並保留自己的內容。圖片頁可改用左圖、右圖、直幅或全景，另編圖說。

**讓 AI 接續設計**。重設單頁時，模型可看到這一頁、已選的參考圖、設計方向、前次問題、修改指示與最近版本摘要。可取消附上封面和相鄰頁縮圖。勾選圖示搜尋後，支援工具的模型能從內建圖庫挑圖。其他模型仍可用關鍵字配圖。

**核對輸出的 PPTX**。啟動本機版並安裝 LibreOffice 和 Poppler，在審查畫面按「檢視 PPTX 成品」，逐頁查看匯出檔的轉圖。選用「讓 AI 逐頁審查並修正 PPTX」時，可指定單頁或整份。每頁最多修正兩輪，每輪重匯再查。成品問題可由同頁重新通過審查，或在最新成品圖按「人工核對此頁」並填寫理由。更動頁面視覺或順序後須重查，其他頁面及來源問題仍須處理。最後由你決定何時定稿、是否演練。

**交給另一個 AI 或同事**。按「下載 AI 接手專案」即可在本機打包可編輯 PPTX、逐頁預覽、設計決策、來源、版本和[接手指引](skills/slides-helper/SKILL.md)。ZIP 也含講稿和歷次指示，分享前先檢查。解壓縮後可用 `node resume.mjs --icons book` 搜尋圖示，再按[單頁改稿範例](docs/API.md#agent-handoff)輸出新檔。

一次最多 24 份素材，共 12 萬字元。長文可選「摘錄重點並自動分頁」。每份長文最多取四句，請核對總價、條件和期限。Excel 讀取已儲存的值，日期、百分比和幣別需自行核對。遇到隱藏樣式無法安全解析的文件，請僅貼上準備分享的可見文字。

## 版型與圖示

- **12 種經典風格、72 張可編輯範例**：編輯刊物、瑞士網格、水墨、包浩斯、Art Deco、植物圖譜、建築、海洋圖誌、陶土、森林、黑白與學術。六張 ImageGen 背景保留獨立文字。[背景提示詞](templates/PROMPTS.md)。
- **14 種構圖**：封面、編輯式內容、比較、流程、時間軸、指標、長條圖、表格、圖片、引言、章節、圖示網格、循環及關係圖。
- **6,870 個通用圖示**。在逐頁設計或畫布按「挑選圖示」，用中英文搜尋或按分類挑選。[圖示庫](docs/icon-library.png)會優先列出名稱與翻譯直接符合的結果。點選插入後直接拖曳，或輸入座標、尺寸、色彩和角度。跨頁複製貼上會產生獨立圖層。向量素材內建，首次使用才載入。[來源與授權](core/assets/README.md)

瀏覽器與 PPTX 共用構圖資料；文字、圖解及圖示輸出為可編輯物件。原版面匯入保留頁面影像與講稿；文字匯入會重新排版。JSON 備份包含流程、素材與手動版本。PowerPoint 動畫與嵌入影音不會轉入。

## 受管理環境

嵌入既有服務時，可用 `createApp({ embedded: true, externalServices: false })` 關閉外部 AI 和 NotebookLM。伺服器會在讀取憑證或送出素材前拒絕請求，介面只顯示可用的本機流程。貼上文字、上傳文件、編輯、審查、匯出與演練照常可用。嵌入服務須驗證登入及隔離帳號，詳見 [API](docs/API.md)。

在上面的設定加上 `allowFreeAI: true` 可單獨開放免費模型。使用者需自備金鑰，NotebookLM 仍關閉。

## 用自己的 AI 金鑰

本機版右上角按 **AI 金鑰** → 選服務 → 貼上金鑰 → **完成**。建立簡報、大綱、逐頁設計、審查和翻譯都使用同一組選擇。可以分別填好不同服務的金鑰，在工作中切換。重新整理或關閉分頁會清除金鑰，也可按「移除此金鑰」或「全部清除」。

![選取 Claude、貼上 API 金鑰及修改模型 ID](docs/keys-zh.png)

- 支援 OpenAI、Google Gemini、Grok（xAI）、Claude（Anthropic）與 OpenRouter。Claude Code 若使用 API 金鑰，請貼上同一組 `ANTHROPIC_API_KEY`。帳號登入權杖無法代替 API 金鑰。
- 可沿用預設或填入自訂模型 ID，免費和付費都能選。OpenRouter 預設為 `openrouter/free`。服務和模型由你指定，失敗時不會自動切換到別家。
- 「測試連線」只查金鑰或模型的存取狀態，不送簡報、不生成、不占用本機生成次數。部分受限金鑰僅能生成。測試可略過。
- 其他相容 Chat Completions 的服務可在啟動時設定 `SLIDES_OPENAI_BASE_URL=https://your-host.example/v1 npm start`，再選「OpenAI-compatible」並填入模型 ID。請先核對畫面上的服務網址。
- GitHub Pages 提供操作說明。要送出請求，請先[啟動本機版](#開始使用)。嵌入服務可設定 `allowDirectAI: true` 讓登入使用者在 HTTPS 連線上使用個人金鑰，NotebookLM 可維持關閉。

大綱包含兩份獨立提案、兩次交叉修訂與一次整合；後續可修改大綱、逐頁設計、指定頁重設、翻譯及視覺審查。支援 SSE 進度、取消、重試和保存進度，每個資料庫限制滾動 24 小時內 20 次流程。設計與翻譯可能傳送素材、講稿及選用的參考圖。視覺審查時，伺服器收到專案，模型只收到選取頁面的畫面、頁碼和本次指示。修正時另附本輪問題及版面類型。請先檢查畫面上是否有敏感資訊。

供應商可能限流，錯誤會保留原稿。沒有金鑰仍可使用本機規則大綱、手動設計與審查。本輪使用本機模擬供應商驗證，沒有消耗真實 API 額度。[官方免費路由](https://openrouter.ai/openrouter/free)。

## NotebookLM

可直接貼上匯出的筆記／來源文字，或上傳下載的文件。選用本機連接器後，可連接帳號、瀏覽筆記本，選取來源／報告／筆記／資訊圖，以及產生、查詢和恢復報告或學習指南工作。

[安裝與登入步驟](docs/API.md#notebooklm-setup)。登入檔只存於本機帳號目錄，POSIX 目錄／檔案權限為 `0700`／`0600`，不進入簡報、瀏覽器儲存或備份。移除連線會刪除登入檔；取消等待不能撤回 Google 已接受的工作。實際 Python 介面及本機模擬流程已驗證，真實 Google 登入需要你的帳號，未在本輪實測。

## 瀏覽器版與本機版

| 功能 | GitHub Pages | 本機 Node.js |
| --- | --- | --- |
| 品牌規範、圖片圖層、分眾草稿、逐頁紀錄 | 支援 | 支援 |
| DOCX、XLSX、文字與圖片批次匯入 | 支援 | 支援 |
| 素材文字、規則大綱、設計／審查、圖示、雙語手動編輯 | 支援 | 支援 |
| 本人錄音、匯入音檔、同步畫記與有聲 PPTX | 支援 | 支援 |
| 用本人樣本合成配音 | 不提供 | 個人非商用，需另行啟用 ZipVoice |
| Markdown／JSON、瀏覽器版本、演練、畫記、觀眾視窗、列印 PDF | 支援 | 支援 |
| 匯出整份或單頁 PPTX、比較 JSON／ZIP 改稿 | 支援 | 支援 |
| SQLite、PPTX 匯入、PDF 文字擷取、自備 AI 金鑰 | 需本機伺服器 | 支援 |
| PPTX 成品預覽與交接包、原版面匯入、eSpeak NG 配音、NotebookLM 連接器 | 需本機伺服器 | 安裝對應 CPU 工具後支援 |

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

390 × 844 手機的素材頁高度從 2,248 降至 1,624 像素，「建立大綱」在第一個畫面內。8,008 字元的試算表辨識中位數從 101.55 降至 0.012 毫秒。詳見[驗證紀錄](docs/VERIFICATION.md)。

257 項單元／API 測試及 159 項瀏覽器測試通過。30 頁逐頁視覺審查送給模型的文字從 923,072 降至 1,281 位元組，不含截圖與傳至伺服器的專案。先前量測的 30 頁成品審查資料準備與模擬回覆中位數從 221.48 降至 101.92 毫秒，不含轉檔、網路和推論。在 30 頁簡報中，大綱切頁的中位數從 18.2 降至 6.5 毫秒。64 份簡報、每份 10 個歷史版本的本機資料讀取階段從 123.8 降至 6.8 毫秒。這些數字只涵蓋指定操作。[驗證紀錄與量測方式](docs/VERIFICATION.md)

## 展示頁與授權

沿用原生 HTML／CSS／JavaScript。`npm run build` 產生 `dist/`，包含完整瀏覽器操作展示，體積上限 20 MiB。先以 **Verify** 執行完整驗證，通過後再用 **Publish demo** 部署 Pages。兩者皆支援手動觸發：

```sh
gh workflow run ci.yml --ref main
gh workflow run pages.yml --ref main
```

[API 與資料格式](docs/API.md) · [使用指南](https://teddashh.github.io/slides-helper/guide.html)

MIT 授權。圖示保留 Tabler／Phosphor 授權聲明；依賴及選用連接器各自保留授權，詳見 [UPSTREAMS.md](UPSTREAMS.md)。
