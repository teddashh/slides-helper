# Upstream review

Rechecked 2026-12-26 against GitHub default branches. These repositories are not Git submodules. The application implements its own workflow and renderer. The icon catalog incorporates licensed assets as described below; NotebookLM is an optional separately installed adapter dependency.

| Reference | Previous reference SHA | Current SHA | License | Status |
|---|---|---|---|---|
| [Freyaaa001/ai-ppt-generator](https://github.com/Freyaaa001/ai-ppt-generator) | `874294fbc0e0` | `874294fbc0e0` | MIT | Active |
| [icip-cas/PPTAgent](https://github.com/icip-cas/PPTAgent) | `beadb5eca515` | `beadb5eca515` | MIT | Active |
| [alchaincyf/huashu-design](https://github.com/alchaincyf/huashu-design) | `7dbb8799f0ef` | `a2a4e94041c4` | MIT | Active |
| [veasion/aippt](https://github.com/veasion/AiPPT) | `219c794ea5e4` | `219c794ea5e4` | GPL-3.0 | Active |
| [hugohe3/ppt-master](https://github.com/hugohe3/ppt-master) | `f771f6e931d8` | `5dbe3a2cd136` | MIT | Active |
| [teng-lin/notebooklm-py](https://github.com/teng-lin/notebooklm-py) | `7ea1676d4bae` | `7ea1676d4bae` | MIT | Active |

## Brand, editable output and speech, 2026-12-26

Two reference branches advanced. The [Huashu brand asset protocol](https://github.com/alchaincyf/huashu-design/blob/a2a4e94041c445cf87ff3d1d316c40c10178c305/references/brand-asset-protocol.md) and [editable PowerPoint guide](https://github.com/alchaincyf/huashu-design/blob/a2a4e94041c445cf87ff3d1d316c40c10178c305/references/editable-pptx.md) inform the original-logo, palette and native text checks. [PPT Master narration](https://github.com/hugohe3/ppt-master/blob/5dbe3a2cd13697d61d062cc7f2fe8850e4fb3444/skills/ppt-master/scripts/notes_to_audio.py) and [chart delivery checks](https://github.com/hugohe3/ppt-master/blob/5dbe3a2cd13697d61d062cc7f2fe8850e4fb3444/skills/ppt-master/scripts/pptx_delivery/charts.py) informed the comparison of per-page audio and editable data. Slides Helper uses its own shared scene, local WAV timeline and browser exporter. No reference code or new runtime dependency was imported.

## Optional personal narration, 2026-12-26

Direct microphone recording, file import, timed ink and PowerPoint export work without model downloads. Personal installations can opt into [ZipVoice-Distill INT8 via sherpa-onnx](https://k2-fsa.github.io/sherpa/onnx/tts/zipvoice.html). The [Emilia checkpoint is CC BY-NC](https://huggingface.co/k2-fsa/ZipVoice#4-license). Its terms apply independently of this repository's license. The installer checks pinned downloads, extracts only the required model files and uses a private Python environment. No model weights or example voices ship in this repository. Shared sites cannot enable this worker. See [API limits and consent](docs/API.md#optional-localhost-model).

## Workflow comparison, 2026-12-24

The six tracked references above remain active. [The latest ppt-master change](https://github.com/hugohe3/ppt-master/compare/404268cfaa47...f771f6e931d8) preserves text reflow widths and explicit breaks in its converter. Our renderer keeps its own line fitting and imported region checks. The comparison informed product behavior. No upstream application code or templates were copied.

| Project reviewed | Behavior studied | Slides Helper decision |
|---|---|---|
| [PPTist exporter](https://github.com/pipipi-pikachu/PPTist/blob/65eae0196b7c4e33f35372cabf9f0e3a2647ef37/src/hooks/useExport.ts#L912) (AGPL-3.0) and [PPT Master](https://github.com/hugohe3/ppt-master/tree/f771f6e931d8d5fd3477a1eec5bab2b51f6d1522) | Native chart and table output | Use the existing PptxGenJS writer for opt-in spreadsheet objects. Test the embedded workbook, PowerPoint cache, exported table and reimport. |
| [Presenton](https://github.com/presenton/presenton/tree/051f4f452cabec653754ab600e9c5994026c4b78) (Apache-2.0) and [Huashu Design](https://github.com/alchaincyf/huashu-design/tree/7dbb8799f0efe46c97f0845505eef3ec6baee3ec) | Reusing prior designs and evaluating alternatives on real content | Compare the author's own outline with saved layouts. Share only the theme and layout sequence. |
| [Slidev range export](https://sli.dev/guide/exporting#export-with-range) (`d6246eaf5087`, MIT) and [Marp CLI notes](https://github.com/marp-team/marp-cli#export-presenter-notes---notes) (`ffc4128626cb`, MIT) | Selected pages and separate presenter materials | Build a notes-free audience copy before sending any export request. Preserve original page numbers. |

## Changes relevant to this project

- [Seven newer ppt-master commits](https://github.com/hugohe3/ppt-master/compare/080a7fcf280f...404268cfaa47) update a research template, math extraction, theme color overrides and chart labels. Slides Helper uses the local office renderer for complex artwork and preserves editable text separately. It does not bundle the upstream converter or template.

- PPTAgent now documents DeepPresenter v1.1.39 and provides a skill for coding agents. Its agent/model runtime is not required for local slide editing or presentation.
- [ppt-master 8.1.0 and subsequent changes](https://github.com/hugohe3/ppt-master/compare/55c6df11c0f2...080a7fcf280f) span 13 commits covering editable photos, study selection, reading order and render verification. Slides Helper independently matches six layouts per page from 72 examples, supports four editable photo arrangements with captions and checks the exported PPTX using LibreOffice and Poppler.
- The earlier ppt-master 8.0.2 documents vertical alignment, explicit text box height, typography consistency, CJK readability checks, and SVG fallbacks. The shared browser/PPTX scene uses editable objects and bounds checks. Its icon bank supplies 6,870 generic Tabler outline/filled and Phosphor duotone icons, with brand-logo entries excluded. The generated SVG allowlist rejects active content and external references. [Provenance and retained MIT notices](core/assets/README.md).
- [Huashu Design 3.6.0](https://github.com/alchaincyf/huashu-design/compare/6ac2c1cd578d...7dbb8799f0ef) covers plugin installation and on-demand music in three commits. The studio applies the design workflow locally through three visual proposals, a chosen direction, page rhythm, visual review and a portable agent project. No upstream plugin, music download or agent runtime is required. The project includes its own instructions and editable source.
- notebooklm-py 0.8.7 is supported by the optional CPU Python adapter: account connections, notebook/source/report/note/infographic selection, report/study-guide generation, polling, cancellation, and resumption all have UI entry points. The installed API and CLI were checked and the adapter exercised against an offline fake package. Real Google sessions are not bundled or used in release tests. [Setup and boundaries](docs/API.md#notebooklm-setup).
- ai-ppt-generator and AiPPT default branches have not moved since the previously checked snapshots. AiPPT is GPL-3.0; its source and templates are not copied into the independently implemented public app.

The studio and canvas use the same bundled icon catalog, selection controls and clipboard. Six illustrated covers use the complete local artwork. No new upstream files or licenses were required for these changes.

## Integration boundary

The application implements its own additive deck/workflow model, staged design and review, shared renderer, local persistence, version reconciliation, bilingual editions, rehearsal sections, and presentation controls. GPU rendering is replaced by browser/CPU geometry and local conversion. Optional free AI preserves separate outline, design, review, and revision stages. Updating a reference does not mean importing every upstream application or model runtime. The local application requires no GPU, external model service, or account credential.

## Runtime updates

Runtime versions checked against the package registry on 2026-12-22: PptxGenJS 4.0.1, JSZip 3.10.2, fast-xml-parser 5.12.1, and image-size 2.0.3. The patched image-size version is also pinned as an override for transitive consumers. Dependency licenses remain in their installed packages.

The default [OpenRouter route](https://openrouter.ai/openrouter/free) retains zero price caps. [Optional API integrations](docs/API.md#personal-api-keys-and-sse) support direct OpenAI, Gemini, Grok and Claude requests, explicit OpenRouter models and a locally configured compatible service. No upstream GPU model runtime, private endpoint, account cookie, or proprietary template is bundled.

## Demonstration assets

[OrgSlave](https://orgslave.com/) supplied the palette, [icon](https://orgslave.com/favicon.png), [opening](https://orgslave.com/art/meme-helpdesk-v2.webp) and [closing](https://orgslave.com/art/meme-reset-v2.webp) stills. ImageGen provided the office caller and computer with a headset. These images are independent of the editable captions. Noto Sans CJK TC is referenced by name. All transaction and decision data is fictional.

The English editions use four synthetic voices from Sound VoiceCaster. Their scripts and ink timings are in the English project files. The site streams MP3 and embeds decoded PCM WAV in narrated PowerPoint files.

The first two Mandarin examples use synthetic speech from two locally fine-tuned [BreezyVoice](https://huggingface.co/MediaTek-Research/BreezyVoice) roles via Web ComfyUI. Gemini reads the support brief. Grok reads the short, scripted by Gemini via agy CLI. No reference recordings or weights ship with the samples. FOLIO uses [Kokoro v1.1 Chinese](https://huggingface.co/hexgrad/Kokoro-82M-v1.1-zh) with [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) on CPU.

User-selected cloud speech uses the [Gemini speech endpoint](https://ai.google.dev/gemini-api/docs/speech-generation) or [Grok text to speech](https://docs.grok.com/developers/model-capabilities/audio/text-to-speech), separately from the demonstration roles.
