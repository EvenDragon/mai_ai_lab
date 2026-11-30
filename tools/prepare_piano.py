"""Prepare the offline piano bank from FreePats Upright Piano KW, samples/A4vL.wav.

Run from the project root: python tools/prepare_piano.py path/to/A4vL.wav
The generated JS also works when index.html is opened directly from disk.
"""
import argparse
import array
import base64
import cmath
import json
import math
from pathlib import Path
import sys
import wave

RATE = 22050
LENGTH = round(1.22 * RATE)  # Covers the longest hold plus release in audio.js.
HOP = 110
HARMONICS = 10


def read_reference(path):
    with wave.open(str(path), "rb") as wav:
        if wav.getparams()[:3] != (2, 3, 44100):
            raise ValueError("Expected the original 44.1 kHz stereo 24-bit recording")
        raw = wav.readframes(2 * LENGTH + 2048)
    # Mix to mono. Analysis below keeps only partials of the reference A4.
    return [(int.from_bytes(raw[i:i+3], "little", signed=True)
             + int.from_bytes(raw[i+3:i+6], "little", signed=True)) / 16777216
            for i in range(0, len(raw), 12)]


def analyse(reference, harmonic):
    radius = 176
    weights = [0.5 + 0.5 * math.cos(math.pi * k / radius)
               for k in range(-radius, radius + 1)]
    scale = 2 / sum(weights)
    # Demodulation captures both the changing harmonic level and string beating.
    baseband = [sample * cmath.exp(-2j * math.pi * 440 * harmonic * n / RATE)
                for n, sample in enumerate(reference)]
    padded = [0j] * radius + baseband + [0j] * radius
    return [scale * sum(v * w for v, w in zip(padded[n:n+len(weights)], weights))
            for n in range(0, LENGTH + HOP, HOP)]


def render(pitch, envelopes):
    frequency = 440 * 2 ** ((pitch - 9) / 12)
    signal = [0.0] * LENGTH
    for harmonic, frames in enumerate(envelopes, 1):
        phase = 1 + 0j
        increment = cmath.exp(2j * math.pi * frequency * harmonic / RATE)
        for segment, (left, right) in enumerate(zip(frames, frames[1:])):
            step = (right - left) / HOP
            amplitude = left
            for n in range(segment * HOP, min((segment + 1) * HOP, LENGTH)):
                signal[n] += (amplitude * phase).real
                phase *= increment
                amplitude += step
    return signal


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("reference", type=Path)
    reference = read_reference(parser.parse_args().reference)
    envelopes = [analyse(reference, h) for h in range(1, HARMONICS + 1)]
    notes = [render(pitch, envelopes) for pitch in range(24)]
    # Use one gain for the entire keyboard to preserve the shared dynamics.
    gain = 0.8 * 32767 / max(max(map(abs, note)) for note in notes)
    bank = {}
    for pitch, note in enumerate(notes):
        pcm = array.array("h", (round(v * gain) for v in note))
        if sys.byteorder != "little":
            pcm.byteswap()
        bank[pitch] = base64.b64encode(pcm.tobytes()).decode("ascii")
    target = Path(__file__).resolve().parents[1] / "app/src/main/assets/piano-samples.js"
    target.write_text("// Generated from Upright Piano KW (CC0) by tools/prepare_piano.py.\n"
                      + "window.PianoSamples = " + json.dumps(bank, indent=2) + ";\n",
                      encoding="ascii")


if __name__ == "__main__":
    main()
