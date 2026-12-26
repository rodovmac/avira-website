"""Generate a bounded Hebrew WAV from one private studio request."""
import io
import json
import re
import sys
import textwrap
import wave
from pathlib import Path

import onnxruntime as ort
from piper_tts import PiperConfig, PiperVoice

model = 'he_IL-noa-medium.onnx'
options = ort.SessionOptions()
options.intra_op_num_threads = 1
options.inter_op_num_threads = 1
options.enable_cpu_mem_arena = False
options.enable_mem_pattern = False
voice = PiperVoice(
    config=PiperConfig.from_dict(json.loads(Path(model + '.json').read_text())),
    session=ort.InferenceSession(model, options, providers=['CPUExecutionProvider']),
)
text = sys.stdin.read(4000).strip()
audio = io.BytesIO()
with wave.open(audio, 'wb') as wav:
    wav.setparams((1, 2, 22050, 0, 'NONE', 'PCM'))
    for sentence in re.split(r'(?<=[.!?;:])\s+', text):
        for part in textwrap.wrap(sentence, width=62):
            for chunk in voice.synthesize(part):
                if wav.getnframes() > 22050 * 60:
                    break
                wav.writeframesraw(chunk.audio_int16_bytes)
            if wav.getnframes() > 22050 * 60:
                break
        if wav.getnframes() > 22050 * 60:
            break
sys.stdout.buffer.write(audio.getvalue())
