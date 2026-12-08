"""Synthesize ARLIX's original two-pulse-and-light-sweep sound; no sampled audio."""
from fractions import Fraction
from pathlib import Path
import json
import av
import numpy as np

rate = 44100
duration = 4.4
t = np.arange(round(rate * duration), dtype=np.float64) / rate
rng = np.random.default_rng(20261211)
sound = np.zeros_like(t)

def pulse(start, strength, high, low, decay):
    local = np.maximum(0, t - start)
    envelope = (1 - np.exp(-local / .009)) * np.exp(-local / decay) * (t >= start)
    phase = 2 * np.pi * (low * local + (high - low) * .07 * (1 - np.exp(-local / .07)))
    return strength * envelope * (np.sin(phase) + .24 * np.sin(2 * phase + .35) + .07 * np.sin(3 * phase))

sound += pulse(.16, .52, 94, 53, .22)
sound += pulse(.78, .76, 87, 43, .46)
noise = rng.normal(size=len(t))
frequencies = np.fft.rfftfreq(len(t), 1 / rate)
spectrum = np.fft.rfft(noise)
band = (1 - np.exp(-(frequencies / 650) ** 4)) * np.exp(-(frequencies / 6200) ** 4)
air = np.fft.irfft(spectrum * band, n=len(t))
air /= max(np.std(air), 1e-6)
rise = np.clip((t - 1.45) / 2.2, 0, 1)
swell = np.sin(np.pi * rise) ** 2 * ((t >= 1.45) & (t <= 3.65))
whoosh = air * swell * .12
phase = 2 * np.pi * (170 * t + 900 / 2 * np.maximum(t - 1.65, 0) ** 2)
sound += np.sin(phase) * swell * .018
shimmer_time = np.maximum(t - .86, 0)
sound += (.018 * np.sin(2 * np.pi * 310 * shimmer_time) + .011 * np.sin(2 * np.pi * 465 * shimmer_time)) * np.exp(-shimmer_time / .7) * (t >= .86)
pan = np.clip((t - 1.65) / 1.8, 0, 1)
left = sound + whoosh * (1.1 - .4 * pan)
right = sound + np.roll(whoosh, 83) * (.7 + .4 * pan)
samples = np.stack([left, right])
samples *= np.clip(t / .025, 0, 1) * np.clip((duration - t) / .4, 0, 1)
samples *= .82 / max(np.max(np.abs(samples)), 1e-6)
samples = samples.astype(np.float32)
target = Path(__file__).resolve().parent.parent / 'public/brand/arlix-intro.mp3'
target.parent.mkdir(parents=True, exist_ok=True)
with av.open(str(target), 'w', format='mp3') as output:
    stream = output.add_stream('libmp3lame', rate=rate)
    stream.bit_rate = 128000
    stream.layout = 'stereo'
    for start in range(0, samples.shape[1], 1152):
        frame = av.AudioFrame.from_ndarray(np.ascontiguousarray(samples[:, start:start + 1152]), format='fltp', layout='stereo')
        frame.sample_rate = rate
        frame.pts = start
        frame.time_base = Fraction(1, rate)
        for packet in stream.encode(frame): output.mux(packet)
    for packet in stream.encode(): output.mux(packet)
print(json.dumps({'file': str(target), 'seconds': duration, 'bytes': target.stat().st_size,
                  'peak': float(np.max(np.abs(samples))), 'rms': float(np.sqrt(np.mean(samples ** 2))), 'original_synthesis': True}))
