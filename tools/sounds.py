"""The channels' animation sounds, made from scratch (docs/animations.md, "Sound" columns): no recordings, no
downloaded files, so nothing to license. Plain tones and noise shaped into bounces, a pop, a cluck, peeps, plucks and
a gentle ending tune, timed to each animation.

    resources/python/Scripts/python tools/sounds.py [Channel…]   writes <Channel>/sounds/{opening,ending,short-badge}.wav

make_video.py lays <Channel>/sounds/<name>.wav under the (silent) animation <Channel>/animations/<name>.mp4 when the
file is there; the animation itself is not changed. Better later: Joy's own recordings of the birds.
"""
import math
import random
import struct
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RATE = 48000


def silence(seconds: float) -> list[float]:
    return [0.0] * int(seconds * RATE)


def add(track: list[float], at: float, sound: list[float], gain: float = 1.0) -> None:
    i0 = int(at * RATE)
    for i, v in enumerate(sound):
        if 0 <= i0 + i < len(track):
            track[i0 + i] += v * gain


def tone(f0: float, f1: float, secs: float, decay: float, partials=((1, 1.0),)) -> list[float]:
    """A tone gliding from f0 to f1 Hz, fading out (decay: how fast), with overtones (multiple, level)."""
    out, ph = [], 0.0
    n = int(secs * RATE)
    for i in range(n):
        t = i / RATE
        f = f0 + (f1 - f0) * (i / n)
        ph += 2 * math.pi * f / RATE
        env = min(1.0, t / 0.004) * math.exp(-decay * t)
        out.append(env * sum(a * math.sin(ph * m) for m, a in partials))
    return out


def noise(secs: float, decay: float, smooth: float, seed: int) -> list[float]:
    """Soft noise (a rustle): smoothed white noise, fading in and out."""
    rnd, v, out = random.Random(seed), 0.0, []
    n = int(secs * RATE)
    for i in range(n):
        v += (rnd.uniform(-1, 1) - v) * smooth
        t = i / RATE
        out.append(v * math.sin(math.pi * i / n) * math.exp(-decay * t))
    return out


def pluck(freq: float, secs: float, seed: int = 1, bright: float = 0.5) -> list[float]:
    """A plucked string (Karplus-Strong)."""
    rnd = random.Random(seed)
    p = max(2, int(RATE / freq))
    buf = [rnd.uniform(-1, 1) for _ in range(p)]
    out = []
    for i in range(int(secs * RATE)):
        a = buf[i % p]
        b = buf[(i + 1) % p]
        buf[i % p] = (bright * a + (1 - bright) * b) * 0.996
        out.append(a)
    return out


def marimba(freq: float, secs: float = 1.2) -> list[float]:
    return tone(freq, freq, secs, 5.0, ((1, 1.0), (4, 0.25), (10, 0.05)))


def cluck(seed: int = 3) -> list[float]:
    """A hen's cluck: two quick, throaty bursts."""
    one = [a + 0.35 * b for a, b in zip(tone(520, 380, 0.07, 30, ((1, 1.0), (2, 0.6), (3, 0.3))), noise(0.07, 20, 0.5, seed))]
    return one + silence(0.05) + [v * 0.8 for v in one]


def peep(f0: float, f1: float) -> list[float]:
    return tone(f0, f1, 0.13, 14, ((1, 1.0), (2, 0.15)))


def note(name: str) -> float:
    names = {"C": -9, "D": -7, "E": -5, "F": -4, "G": -2, "A": 0, "B": 2}
    return 440.0 * 2 ** ((names[name[0]] + 12 * (int(name[1:]) - 4)) / 12)


def tune(seconds: float, chords: list[list[str]], voice, beat: float, gain: float) -> list[float]:
    """A gentle ending tune: each chord's notes played one after another (an arpeggio), a soft low note under each
    bar, faded out over the last 2 s."""
    t = silence(seconds)
    at, k = 0.15, 0
    while at < seconds - 0.6:
        chord = chords[(k // 4) % len(chords)]
        if k % 4 == 0:
            add(t, at, tone(note(chord[0]) / 2, note(chord[0]) / 2, beat * 4, 1.2), 0.35)
        add(t, at, voice(note(chord[k % len(chord)])), gain)
        at += beat
        k += 1
    fade = int(2.0 * RATE)
    for i in range(fade):
        t[len(t) - fade + i] *= 1 - i / fade
    return t


def save(track: list[float], path: Path, peak: float = 0.5) -> None:
    top = max(1e-9, max(abs(v) for v in track))
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b"".join(struct.pack("<hh", s, s) for s in (int(v / top * peak * 32767) for v in track)))


def merry_farms(d: Path) -> None:
    o = silence(3.0)  # the egg bounces twice, leaves rustle, the comb pops, a cluck with the name
    add(o, 0.42, tone(240, 120, 0.16, 18), 0.9)
    add(o, 0.70, tone(220, 130, 0.13, 22), 0.6)
    add(o, 0.92, noise(0.38, 3, 0.18, 7), 0.35)
    add(o, 1.32, tone(1100, 420, 0.07, 40), 0.8)
    add(o, 1.85, cluck(), 0.75)
    add(o, 1.85, marimba(note("C5")), 0.35)
    add(o, 2.05, marimba(note("E5")), 0.35)
    add(o, 2.25, marimba(note("G5"), 0.75), 0.4)
    save(o, d / "opening.wav")
    save(tune(10.0, [["C4", "E4", "G4", "C5"], ["A3", "C4", "E4", "A4"], ["F3", "A3", "C4", "F4"], ["G3", "B3", "D4", "G4"]],
              lambda f: marimba(f * 2, 1.0), 0.32, 0.5), d / "ending.wav", 0.42)
    b = silence(1.0)  # the egg pops up
    add(b, 0.05, tone(900, 380, 0.08, 35), 0.8)
    add(b, 0.18, marimba(note("G5"), 0.8), 0.5)
    save(b, d / "short-badge.wav", 0.45)


def niva_joy_nithin(d: Path) -> None:
    o = silence(3.0)  # Niva peeps, Nithin peeps higher, Joy clucks, a pluck per word of the name
    add(o, 0.35, peep(2300, 3100), 0.5)
    add(o, 0.55, peep(2400, 3200), 0.4)
    add(o, 0.85, peep(2900, 3800), 0.5)
    add(o, 1.05, peep(3000, 3900), 0.4)
    add(o, 1.35, cluck(5), 0.8)
    for i, n in enumerate(("D5", "F5", "A5")):
        add(o, 1.85 + 0.27 * i, pluck(note(n), 0.9, seed=i + 2), 0.55)
    save(o, d / "opening.wav")
    save(tune(10.0, [["D4", "F4", "A4", "D5"], ["B3", "D4", "F4", "B4"], ["G3", "B3", "D4", "G4"], ["A3", "C4", "E4", "A4"]],
              lambda f: pluck(f * 2, 1.1, seed=int(f)), 0.3, 0.45), d / "ending.wav", 0.42)
    b = silence(1.0)  # Joy and the chicks pop up
    add(b, 0.05, peep(2600, 3500), 0.5)
    add(b, 0.2, pluck(note("A5"), 0.75, seed=9), 0.6)
    save(b, d / "short-badge.wav", 0.45)


BRASS = ((1, 1.0), (2, 0.55), (3, 0.38), (4, 0.26), (5, 0.18), (6, 0.12), (8, 0.06))  # a bright, brassy synth


def stab(names: list[str], secs: float = 0.7, decay: float = 4.0) -> list[float]:
    """A news-style chord stab: every note at once, brassy, quick to fade."""
    out = silence(secs)
    for n in names:
        add(out, 0, tone(note(n), note(n), secs, decay, BRASS), 1 / len(names))
    return out


def tick(high: bool = True) -> list[float]:
    """A clock tick (the news countdown): a very short, bright click."""
    f = 2600 if high else 1900
    return tone(f, f * 0.8, 0.03, 120, ((1, 1.0), (2.7, 0.4)))


def impact() -> list[float]:
    """The big hit: a deep boom with a burst of noise."""
    out = silence(1.6)
    add(out, 0, tone(72, 34, 1.5, 3.2, ((1, 1.0), (2, 0.35))), 1.0)
    add(out, 0, noise(0.5, 9, 0.6, 21), 0.55)
    return out


def whoosh(secs: float, seed: int) -> list[float]:
    """Air rushing past (a light streak): soft noise swelling and falling away."""
    return noise(secs, 2.5, 0.12, seed)


def seithi_suvadu(d: Path) -> None:
    """A news channel: a ticking countdown, whooshes with the light streaks, a brass stab as the disc pops and a big
    hit as சுவடு stamps down; the ending is a pulsing news bed (a beat, ticks and stabs) that fades out."""
    o = silence(4.0)
    add(o, 0.0, whoosh(0.6, 11), 0.6)
    k, t = 0, 0.45
    while t < 2.2:
        add(o, t, tick(k % 4 == 0), 0.35 if k % 4 == 0 else 0.2)
        t += 0.125
        k += 1
    for at in (0.45, 0.6, 0.85, 1.05):
        add(o, at, whoosh(0.45, int(at * 100)), 0.3)
    add(o, 1.35, stab(["A3", "E4", "A4"], 0.5, 6), 0.55)
    add(o, 2.22, impact(), 1.0)
    add(o, 2.22, stab(["A2", "E3", "A3", "C4", "E4", "A4"], 1.7, 1.8), 0.75)
    save(o, d / "opening.wav", 0.55)

    e = silence(8.0)
    chords = [["A2", "E3", "A3", "C4", "E4"], ["F2", "C3", "F3", "A3", "C4"], ["C3", "G3", "C4", "E4", "G4"],
              ["G2", "D3", "G3", "B3", "D4"]]
    for bar in range(4):
        at = bar * 2.0
        add(e, at, stab(chords[bar], 1.4, 2.2), 0.45)
        for b in range(4):
            add(e, at + b * 0.5, tone(note(chords[bar][0]) / 2, note(chords[bar][0]) / 2.2, 0.3, 9), 0.5)
        for q in range(16):
            add(e, at + q * 0.125, tick(q % 4 == 0), 0.12 if q % 4 == 0 else 0.07)
    fade = int(2.0 * RATE)
    for i in range(fade):
        e[len(e) - fade + i] *= 1 - i / fade
    save(e, d / "ending.wav", 0.42)

    b = silence(1.0)
    add(b, 0.0, whoosh(0.3, 31), 0.4)
    add(b, 0.06, impact(), 0.8)
    add(b, 0.06, stab(["A3", "E4", "A4", "C5"], 0.9, 3.5), 0.55)
    save(b, d / "short-badge.wav", 0.45)


if __name__ == "__main__":
    import sys
    for folder, make in (("MerryFarms", merry_farms), ("NivaJoyNithin", niva_joy_nithin), ("SeithiSuvadu", seithi_suvadu)):
        if len(sys.argv) > 1 and folder not in sys.argv[1:]:
            continue  # tools/sounds.py SeithiSuvadu: just that channel's
        make(ROOT / folder / "sounds")
        print("wrote", folder + "/sounds: opening.wav, ending.wav, short-badge.wav")
