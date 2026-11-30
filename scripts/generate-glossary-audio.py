"""Build same-origin US English pronunciation clips with Flite's CMU SLT voice.

Run from a machine with libflite, its cmu_us_slt voice, and FFmpeg (libmp3lame).
One JSON file per topic contains individually playable MP3 clips keyed by term.
"""
import base64
import ctypes
from ctypes.util import find_library
from functools import cache
from html import unescape
import json
from pathlib import Path
import re
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
TERM = re.compile(r'<th scope="row" lang="en">([^<]+)</th>')
SAY_AS = {
    "arithmetic": "arithmeticnoun",
    "estimate": "estimateverb",
    "nth root": "enth root",
    "summarise": "summarize",
    "type I error": "type one error",
    "type II error": "type two error",
    "t distribution": "tee distribution",
    "on the point of slipping sliding": "on the point of slipping or sliding",
}
# Addenda use Flite's CMU phone names and lexical stress digits.
PHONES = {
    "arithmeticnoun": "ax0 r ih1 th m ax0 t ih0 k",
    "asymptote": "ae1 s ih0 m t ow1 t",
    "cartesian": "k aa0 r t iy1 zh ax0 n",
    "coplanar": "k ow0 p l ey1 n er0",
    "cosecant": "k ow0 s iy1 k ax0 n t",
    "cosine": "k ow1 s ay1 n",
    "cuboid": "k y uw1 b oy0 d",
    "enth": "eh1 n th",
    "estimateverb": "eh1 s t ax0 m ey1 t",
    "eigenvalue": "ay1 g ax0 n v ae1 l y uw0",
    "eigenvector": "ay1 g ax0 n v eh1 k t er0",
    "interquartile": "ih1 n t er0 k w ao1 r t ay1 l",
    "iteration": "ih1 t er0 ey1 sh ax0 n",
    "quartile": "k w ao1 r t ay1 l",
    "secant": "s iy1 k ax0 n t",
    "trapezium": "t r ax0 p iy1 z iy0 ax0 m",
    "trigonometry": "t r ih1 g ax0 n aa1 m ax0 t r iy0",
}


def bind(library, name, result, *arguments):
    function = getattr(library, name)
    function.argtypes = arguments
    function.restype = result
    return function


def load_library(name, **options):
    path = find_library(name)
    if not path:
        raise RuntimeError("Required Flite library is missing: " + name)
    return ctypes.CDLL(path, **options)


def generate(scratch):
    flite = load_library("flite", mode=ctypes.RTLD_GLOBAL)
    slt = load_library("flite_cmu_us_slt")
    pointer, string = ctypes.c_void_p, ctypes.c_char_p
    bind(flite, "flite_init", ctypes.c_int)()
    voice = bind(slt, "register_cmu_us_slt", pointer, string)(None)
    if not voice:
        raise RuntimeError("Could not initialize the CMU SLT voice.")

    lexicon = scratch / "pronunciation.txt"
    lexicon.write_text("".join(word + " : " + phones + "\n" for word, phones in PHONES.items()), encoding="ascii")
    bind(flite, "flite_voice_add_lex_addenda", ctypes.c_int, pointer, string)(voice, bytes(lexicon))
    speak = bind(flite, "flite_text_to_speech", ctypes.c_float, string, pointer, string)
    wave = scratch / "word.wav"

    @cache
    def audio_clip(term):
        spoken_term = SAY_AS.get(term, term).lower()
        duration = speak(spoken_term.encode("ascii"), voice, bytes(wave))
        if duration <= 0:
            raise RuntimeError("Could not synthesize: " + term)
        audio = subprocess.run(
            ["ffmpeg", "-hide_banner", "-loglevel", "error", "-nostdin", "-i", str(wave),
             "-af", "atempo=0.92", "-c:a", "libmp3lame", "-b:a", "32k", "-map_metadata", "-1",
             "-id3v2_version", "0", "-write_xing", "0", "-f", "mp3", "pipe:1"],
            check=True, stdout=subprocess.PIPE,
        ).stdout
        if not audio:
            raise RuntimeError("Empty MP3 clip: " + term)
        return base64.b64encode(audio).decode("ascii")

    target = ROOT / "assets/audio/glossary"
    target.mkdir(parents=True, exist_ok=True)
    total = 0
    for topic in sorted((ROOT / "_talks").glob("*.md")):
        source = topic.read_text(encoding="utf-8")
        terms = [unescape(match) for match in TERM.findall(source)]
        if not terms or len(terms) != source.count("<tr data-glossary-row>"):
            raise ValueError("Could not read every vocabulary row in " + topic.name)
        clips = {term: audio_clip(term) for term in terms}
        (target / (topic.stem + ".json")).write_text(json.dumps(clips, indent=2) + "\n", encoding="utf-8")
        total += len(terms)
        print(topic.stem, len(terms), flush=True)
    print("Generated pronunciation for", total, "vocabulary rows.")


if __name__ == "__main__":
    with TemporaryDirectory(prefix="allen-glossary-") as folder:
        generate(Path(folder))
