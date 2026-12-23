# Upstream review

Verified 2026-12-23 using GitHub repository metadata and remote default-branch SHA. These repositories are not Git submodules. The application implements its own workflow and renderer. The icon catalog incorporates licensed assets as described below; NotebookLM is an optional separately installed adapter dependency.

| Reference | Previous reference SHA | Current SHA | License | Status |
|---|---|---|---|---|
| [Freyaaa001/ai-ppt-generator](https://github.com/Freyaaa001/ai-ppt-generator) | `874294fbc0e0` | `874294fbc0e0` | MIT | Active |
| [icip-cas/PPTAgent](https://github.com/icip-cas/PPTAgent) | `4aca8e7a00a3` | `beadb5eca515` | MIT | Active |
| [alchaincyf/huashu-design](https://github.com/alchaincyf/huashu-design) | `55ff7cc03e08` | `6ac2c1cd578d` | MIT | Active |
| [veasion/aippt](https://github.com/veasion/AiPPT) | `219c794ea5e4` | `219c794ea5e4` | GPL-3.0 | Active |
| [hugohe3/ppt-master](https://github.com/hugohe3/ppt-master) | `2b337bec18c2` | `55c6df11c0f2` | MIT | Active |
| [teng-lin/notebooklm-py](https://github.com/teng-lin/notebooklm-py) | `1dc6e14190e6` | `7ea1676d4bae` | MIT | Active |

## Changes relevant to this project

- PPTAgent now documents DeepPresenter v1.1.39 and provides a skill for coding agents. Its agent/model runtime is not required for local slide editing or presentation.
- ppt-master 8.0.2 documents vertical alignment, explicit text box height, typography consistency, CJK readability checks, and SVG fallbacks. The shared browser/PPTX scene uses editable objects and bounds checks. Its icon bank supplies 6,870 generic Tabler outline/filled and Phosphor duotone icons, with brand-logo entries excluded. The generated SVG allowlist rejects active content and external references. [Provenance and retained MIT notices](core/assets/README.md).
- huashu-design updates typography/font fallback disclosure and delivery checks. System font families avoid additional font downloads.
- notebooklm-py 0.8.7 is supported by the optional CPU Python adapter: account connections, notebook/source/report/note/infographic selection, report/study-guide generation, polling, cancellation, and resumption all have UI entry points. The installed API and CLI were checked and the adapter exercised against an offline fake package. Real Google sessions are not bundled or used in release tests. [Setup and boundaries](docs/API.md#notebooklm-setup).
- ai-ppt-generator and AiPPT default branches have not moved since the previously checked snapshots. AiPPT is GPL-3.0; its source and templates are not copied into the independently implemented public app.

The studio and canvas use the same bundled icon catalog, selection controls and clipboard. Six illustrated covers use the complete local artwork. No new upstream files or licenses were required for these changes.

## Integration boundary

The application implements its own additive deck/workflow model, staged design and review, shared renderer, local persistence, version reconciliation, bilingual editions, rehearsal sections, and presentation controls. GPU rendering is replaced by browser/CPU geometry and local conversion. Optional free AI preserves separate outline, design, review, and revision stages. Updating a reference does not mean importing every upstream application or model runtime. The local application requires no GPU, external model service, or account credential.

## Runtime updates

Runtime versions checked against the package registry on 2026-12-22: PptxGenJS 4.0.1, JSZip 3.10.2, fast-xml-parser 5.12.1, and image-size 2.0.3. The patched image-size version is also pinned as an override for transitive consumers. Dependency licenses remain in their installed packages.

Optional AI uses the [OpenRouter free router](https://openrouter.ai/openrouter/free) with zero price caps; provider availability and free limits can change. No upstream GPU model runtime, private endpoint, account cookie, or proprietary template is bundled.
