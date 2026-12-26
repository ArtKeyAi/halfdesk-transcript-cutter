"""Word times from faster-whisper, when it is installed: words.py SOUND.wav OUT.json MODEL LANGUAGE DEVICE. Runs on this computer.

LANGUAGE may be empty (it is then worked out). DEVICE is auto or cpu. words.py --have MODEL ends with 0 when the model is
already here, and with 3 when its first use would fetch it."""
import array
import json
import sys
import wave

if sys.argv[1] == "--have":
    from huggingface_hub import try_to_load_from_cache

    sys.exit(0 if isinstance(try_to_load_from_cache(f"Systran/faster-whisper-{sys.argv[2]}", "model.bin"), str) else 3)

from faster_whisper import WhisperModel
import numpy

with wave.open(sys.argv[1]) as sound:  # 16 kHz, one channel, 16 bit: what the caller writes
    samples = numpy.array(array.array("h", sound.readframes(sound.getnframes())), dtype=numpy.float32) / 32768.0
language = sys.argv[4] if len(sys.argv) > 4 and sys.argv[4] else None
model = WhisperModel(sys.argv[3], device=sys.argv[5] if len(sys.argv) > 5 else "auto", compute_type="int8")
# the prompt keeps "um" and "uh" in the text, so they can be found and cut
segments, info = model.transcribe(samples, language=language, word_timestamps=True, initial_prompt="Um, uh, so, um." if language in (None, "en") else None)
words = [{"word": w.word.strip(), "start": round(float(w.start), 3), "end": round(float(w.end), 3)} for s in segments for w in (s.words or [])]
with open(sys.argv[2], "w", encoding="utf-8") as out:
    json.dump({"language": info.language, "words": words}, out, ensure_ascii=False)
