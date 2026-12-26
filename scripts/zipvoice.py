#!/usr/bin/env python3
"""Consume a single validated voice request on stdin. Return a WAV on stdout."""
import base64
from io import BytesIO
import json
import os
import re
import sys
import wave

# Do not let native inference crashes dump a user's audio to disk.
if sys.platform.startswith("linux"):
    import resource
    resource.setrlimit(resource.RLIMIT_CORE, (0, 0))
    soft, hard = resource.getrlimit(resource.RLIMIT_AS)
    limit = 2 * 1024**3
    if soft == resource.RLIM_INFINITY or soft > limit:
        resource.setrlimit(resource.RLIMIT_AS, (limit, hard))

os.environ.update(OPENBLAS_NUM_THREADS="1", OMP_NUM_THREADS="1")
import numpy as np
from opencc import OpenCC
import sherpa_onnx


def create_engine():
    voice = sherpa_onnx.OfflineTtsZipvoiceModelConfig(
        tokens="tokens.txt", encoder="encoder.int8.onnx", decoder="decoder.int8.onnx",
        lexicon="lexicon.txt,./lexicon-en-us.txt", vocoder="vocos_24khz.onnx",
    )
    model = sherpa_onnx.OfflineTtsModelConfig(zipvoice=voice, num_threads=2, provider="cpu")
    config = sherpa_onnx.OfflineTtsConfig(model=model)
    if not config.validate():
        raise ValueError("Incomplete ZipVoice installation")
    return sherpa_onnx.OfflineTts(config)


def phrases(text):
    # Bound attention memory even for unpunctuated notes. Prefer phrase breaks.
    while len(text) > 90:
        boundaries = list(re.finditer(r"[。！？.!?；;，,\s]", text[36:90]))
        end = (36 + boundaries[-1].end()) if boundaries else 90
        yield text[:end]
        text = text[end:].lstrip()
    if text:
        yield text


def synthesize(engine, converter, data):
    sample = base64.b64decode(data["referenceWav"], validate=True)
    config = sherpa_onnx.GenerationConfig()
    config.reference_audio = np.frombuffer(sample, dtype="<i2", offset=44).astype(np.float32) / 32768
    config.reference_sample_rate = 16000
    config.reference_text = converter.convert(data["referenceText"])
    config.num_steps = 4
    stream = BytesIO()
    with wave.open(stream, "wb") as output:
        output.setparams((1, 2, 24000, 0, "NONE", "not compressed"))
        for phrase in phrases(converter.convert(data["text"])):
            # Cross-language prompting can rush Mandarin endings. Leave a
            # quarter second after speech before a section or slide changes.
            config.speed = 0.72 if re.search(r"[一-鿿]", phrase) else 1.0
            audio = engine.generate(phrase, config)
            values = np.asarray(audio.samples)
            if audio.sample_rate != 24000 or not values.size or not np.all(np.isfinite(values)):
                raise ValueError("Unable to synthesize a phrase")
            if output.getnframes() + values.size + 6000 > 24000 * 300:
                raise ValueError("Split long notes into shorter sections")
            output.writeframesraw((np.clip(values, -1, 1) * 32767).astype("<i2").tobytes())
            output.writeframesraw(bytes(6000 * 2))
    return stream.getvalue()


if __name__ == "__main__":
    engine = create_engine()
    converter = OpenCC("t2s")
    if "--check" not in sys.argv:
        request = json.loads(sys.stdin.buffer.read(700001))
        sys.stdout.buffer.write(synthesize(engine, converter, request))
