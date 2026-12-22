#!/usr/bin/env python3
"""Optional CPU-only NotebookLM bridge, tested against notebooklm-py 0.8.7.

Only JSON is accepted on stdin. Credentials remain in the caller-owned 0600
storage file; errors are fixed codes and never echo cookies or provider text.
The parent enforces process concurrency, deadlines and stdout/stderr budgets.
"""
import asyncio
import base64
import importlib.metadata
import json
import os
from pathlib import Path
import struct
import sys
import tempfile

try:
    import resource
    resource.setrlimit(resource.RLIMIT_FSIZE, (4 * 1024 * 1024, 4 * 1024 * 1024))
    resource.setrlimit(resource.RLIMIT_CPU, (30, 30))
    resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024, 512 * 1024 * 1024))
except (ImportError, ValueError, OSError):
    pass
os.umask(0o077)


class MaterialLimit(Exception):
    pass


def bounded(value, maximum):
    value = str(value or "")
    if len(value) > maximum:
        raise MaterialLimit()
    return value


def view(item, fallback="Document"):
    return {"id": bounded(getattr(item, "id", ""), 200),
            "title": bounded(getattr(item, "title", "") or fallback, 300),
            "ready": bool(getattr(item, "is_ready", getattr(item, "is_completed", True)))}


def state(status):
    status = str(getattr(getattr(status, "status", ""), "value", getattr(status, "status", ""))).lower()
    if status in ("completed", "complete", "success", "succeeded"):
        return "complete"
    if status in ("failed", "error", "cancelled", "canceled"):
        return "failed"
    return "running"


async def execute(request):
    from notebooklm import NotebookLMClient
    from notebooklm.types import ReportFormat
    command = request["command"]
    if command == "capabilities":
        return {"available": True, "version": importlib.metadata.version("notebooklm-py")}
    if command not in ("connect", "notebooks", "docs", "generate", "poll", "ingest"):
        raise ValueError("command")
    storage = Path(request["storagePath"])
    if storage.is_symlink() or not storage.is_file() or storage.stat().st_size > 256 * 1024:
        raise ValueError("storage")
    async with NotebookLMClient.from_storage(str(storage)) as client:
        if command in ("connect", "notebooks"):
            notebooks = await client.notebooks.list()
            if len(notebooks) > 1000:
                raise MaterialLimit()
            if command == "connect":
                return {"ok": True, "notebookCount": len(notebooks)}
            return {"notebooks": [{**view(item, "Notebook"), "sources": getattr(item, "sources_count", 0)} for item in notebooks]}
        notebook = request["notebookId"]
        if command == "docs":
            summary = await client.notebooks.get_summary(notebook)
            groups = {"sources": await client.sources.list(notebook),
                      "reports": await client.artifacts.list_reports(notebook),
                      "notes": await client.notes.list(notebook),
                      "infographics": await client.artifacts.list_infographics(notebook)}
            if any(len(items) > 1000 for items in groups.values()):
                raise MaterialLimit()
            return {"summary": bounded(summary, 20000), **{name: [view(item) for item in items] for name, items in groups.items()}}
        if command == "generate":
            args = {"language": request["language"], "extra_instructions": request.get("prompt") or None}
            if request["kind"] == "study_guide":
                result = await client.artifacts.generate_study_guide(notebook, **args)
            else:
                result = await client.artifacts.generate_report(notebook, report_format=ReportFormat.BRIEFING_DOC, **args)
            return {"taskId": result.task_id, "state": state(result)}
        if command == "poll":
            result = await client.artifacts.poll_status(notebook, request["taskId"])
            return {"taskId": request["taskId"], "state": state(result)}
        docs = request.get("docs", [])
        # Preserve the original default: an empty selection means every ready source.
        if not docs:
            docs = [{"kind": "source", **view(item)} for item in await client.sources.list(notebook) if getattr(item, "is_ready", True)]
        if len(docs) > 24:
            raise MaterialLimit()
        sources = []
        if request.get("includeSummary", True):
            summary = await client.notebooks.get_summary(notebook)
            if summary:
                sources.append({"title": "NotebookLM summary", "text": bounded(summary, 120000)})
        work = Path(request["temporaryDirectory"])
        work.mkdir(mode=0o700)
        with tempfile.TemporaryDirectory(prefix="content-", dir=str(work)) as temporary:
            for index, doc in enumerate(docs):
                kind, doc_id = doc["kind"], doc["id"]
                source = {"title": bounded(doc.get("title") or kind, 300), "text": ""}
                if kind == "source":
                    fulltext = await client.sources.get_fulltext(notebook, doc_id, output_format="text")
                    source["text"] = bounded(fulltext.content, 120000)
                elif kind == "note":
                    note = await client.notes.get(notebook, doc_id)
                    source["text"] = bounded(note.content, 120000)
                elif kind in ("report", "study_guide"):
                    destination = Path(temporary) / (str(index) + ".md")
                    await client.artifacts.download_report(notebook, str(destination), artifact_id=doc_id)
                    if destination.stat().st_size > 480000:
                        raise MaterialLimit()
                    source["text"] = bounded(destination.read_text(encoding="utf-8"), 120000)
                elif kind == "infographic":
                    destination = Path(temporary) / (str(index) + ".png")
                    await client.artifacts.download_infographic(notebook, str(destination), artifact_id=doc_id)
                    if destination.stat().st_size > 2 * 1024 * 1024:
                        raise MaterialLimit()
                    data = destination.read_bytes()
                    if len(data) < 24 or not data.startswith(b"\x89PNG\r\n\x1a\n"):
                        raise ValueError("image")
                    width, height = struct.unpack(">II", data[16:24])
                    if not width or not height or width * height > 40000000:
                        raise MaterialLimit()
                    source["image"] = "data:image/png;base64," + base64.b64encode(data).decode("ascii")
                else:
                    raise ValueError("kind")
                if source["text"].strip() or source.get("image"):
                    sources.append(source)
                if sum(len(item["text"]) for item in sources) > 120000 or sum(len(item.get("image", "")) for item in sources) > 12 * 1024 * 1024:
                    raise MaterialLimit()
        return {"sources": sources}


def main():
    try:
        request = json.loads(sys.stdin.read(256 * 1024 + 1))
        result = asyncio.run(execute(request))
    except (ImportError, importlib.metadata.PackageNotFoundError):
        result = {"error": "DEPENDENCY"}
    except MaterialLimit:
        result = {"error": "LIMIT"}
    except Exception as error:
        # Class names identify auth failures without exposing provider messages,
        # session cookies, notebook text or private filesystem paths.
        result = {"error": "AUTH" if any(word in type(error).__name__.lower() for word in ("auth", "login", "cookie", "session")) else "UPSTREAM"}
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
