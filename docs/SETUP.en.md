# Slides Helper setup and data management

[Home](../README.en.md) · [繁體中文](SETUP.md) · [Narrated presentations](https://teddashh.github.io/slides-helper/guide.html?lang=en)

The [browser app](https://teddashh.github.io/slides-helper/?lang=en) supports editing, brand templates, recording, timed ink and narrated PowerPoint downloads. Install the local app to import slides from an existing PPTX, extract PDF text, use personal API keys, connect NotebookLM or save server revisions.

## Run locally

Install Git and Node.js 24 or later. Basic editing runs on a CPU without an API key.

```sh
git clone https://github.com/teddashh/slides-helper.git
cd slides-helper
npm ci
npm start
```

Open <http://127.0.0.1:4173>. The server accepts local connections only. The commands below use a Linux or macOS shell. To change startup settings, stop the local app with `Ctrl+C` and run the relevant command from the project directory.

For PowerPoint previews or imports that preserve the original layout, install LibreOffice Impress and Poppler. Poppler also extracts text from PDFs. eSpeak NG can produce basic WAV narration locally. On Debian or Ubuntu, install the tools and Chinese fonts together.

```sh
sudo apt-get install libreoffice-impress poppler-utils fonts-noto-cjk espeak-ng
```

## Personal API keys

1. Choose **AI keys** in the top bar. Select OpenAI, Google Gemini, Grok (xAI), Claude (Anthropic) or OpenRouter. Paste the matching API key. If Claude Code uses an API key, use the same `ANTHROPIC_API_KEY`. Account login tokens do not work here.
2. Keep the default or enter a model ID available to your account. Choose **Done**. Free and paid models are supported. OpenRouter defaults to `openrouter/free`. Requests never fall back to another provider.
3. **Test connection** is optional. It checks key or model access without sending slides, generating content or using a local attempt. Some keys only permit generation.

Each provider’s key stays in the current tab’s memory. Reload, close the tab or choose **Clear all** to remove keys. The public browser app does not accept keys.

**Check content and costs before sending.** Design and translation requests may include source material, notes and reference images. For a visual review, the server receives the project. The model receives selected slide images, page numbers and instructions. Remove confidential information first. Your provider may charge for requests. Each database allows 20 generation attempts per rolling 24 hours, shared with cloud speech.

To use another Chat Completions service, replace the example URL with your endpoint. Select **OpenAI-compatible**, verify the displayed host, then enter the key and model ID.

```sh
SLIDES_OPENAI_BASE_URL=https://your-host.example/v1 npm start
```

## Narrate a finalized deck

After approval, open **Voice & ink** and choose a slide and script section.

- **Record your voice.** Use localhost or HTTPS, allow microphone access and press **Record voice**. You can also **Import audio**. Each take can run up to five minutes. Each imported file is limited to 32 MiB.
- **Cloud speech.** Choose Gemini or Grok, set the matching key and select a preset or an authorized voice ID from that provider. **Voice this section** replaces the take and ink on success. **Fill gaps** skips existing takes, empty scripts, live demos and sections over 600 characters. Check the number of sections and characters before sending. Each section uses one attempt. Cancelling keeps completed takes. Submitted requests may still incur charges.
- **Time your highlights.** Select **Play and draw highlights** and scrub to the right words. Changes to notes or layout disable older takes. You can still download their WAV files. Choose **Play my voice** during the presentation. Open presenter and audience windows in the same browser on the same site.

### Optional local speech generation

ZipVoice uses a short sample of your own voice to narrate Mandarin or English scripts on a personal computer. Read the [noncommercial model terms](https://huggingface.co/k2-fsa/ZipVoice#4-license). If your use qualifies, install Python 3.12 or later and uv. The initial download requires internet access.

```sh
python3 scripts/install-zipvoice.py --accept-noncommercial
SLIDES_ZIPVOICE_DIR="$HOME/.local/share/slides-helper/zipvoice" npm start
```

Open **Read in my voice · Local AI**, record or import 3–15 seconds of your own speech, check the transcript and give consent. Each section accepts up to 600 characters. The server processes the reference locally. Closing the studio clears it. Do not proxy this personal server to other users.

## Connect NotebookLM

Paste notes or import downloaded materials directly. To browse notebooks, select sources or generate reports and study guides, install the optional unofficial connector. Google hosts notebook content and processes generation requests. Use a computer where you can sign in through a browser.

```sh
NB="$HOME/.local/share/slides-helper/notebooklm"
python3 -m venv "$NB"
"$NB/bin/pip" install "notebooklm-py[browser]==0.8.7"
"$NB/bin/python" -m playwright install chromium
"$NB/bin/notebooklm" login --storage "$HOME/.local/share/slides-helper/notebooklm-session.json"
SLIDES_NOTEBOOKLM_PYTHON="$NB/bin/python" npm start
```

In the materials step, open **NotebookLM**, select `notebooklm-session.json` and connect. Treat the session file like a password. Keep it out of Git and shared folders. Disconnecting deletes only the server’s copy. Secure or delete the exported file separately. Stopping local polling cannot recall work Google has already accepted. See [connection and account management](API.md#notebooklm-setup).

## Backups and delivery

| What to keep | How to save it |
| --- | --- |
| Drafts and notes | Wait for **Saved in browser**, then download a JSON backup. Clearing site data removes local drafts. Use separate browser profiles on shared computers. |
| Recordings and timed ink | Save each WAV and download a narrated PPTX for synchronized playback. Regular PPTX files, JSON backups and server history omit recordings. |
| Editable data | Keep a standard PPTX. Narrated files use editable text and shapes on marked charts and tables to preserve alignment. |
| Server revisions | SQLite retains the latest 50 revisions. Back up the database regularly. Keep NotebookLM credentials separate from shared backups. |

Use PowerPoint Slide Show for narrated files. After confirmation, incomplete or changed slides play silently and advance manually. Narrated decks omit written speaker notes. Recipients can extract the embedded audio. Verify permission to share recordings and brand assets before delivery.

## Administrator settings

| Environment variable | Purpose |
| --- | --- |
| `PORT`, `SLIDES_DATABASE` | Defaults are `4173` and `data/slides.sqlite` |
| `SLIDES_LIBREOFFICE`, `SLIDES_PDFTOPPM`, `SLIDES_PDFTOTEXT`, `SLIDES_ESPEAK` | Executable paths if system tools are unavailable on the search path |
| `SLIDES_NOTEBOOKLM_PYTHON`, `SLIDES_ZIPVOICE_DIR` | Connector Python interpreter and personal voice model directory |
| `SLIDES_OPENAI_BASE_URL` | Compatible service URL including the API version path |

On shared sites, authenticate users, isolate their data and session files, and keep credentials and request bodies out of logs. Start with `createApp({embedded:true, externalServices:false})` to disable external AI and NotebookLM. Add `allowFreeAI:true` for the free model only, or `allowDirectAI:true` to enable personal keys and cloud speech over HTTPS. Both options let you keep NotebookLM disabled. Shared sites disable ZipVoice.

[API and deployment settings](API.md) · [MIT license](../LICENSE) · [Icon, dependency and model licenses](../UPSTREAMS.md)
