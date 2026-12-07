"""One narration beat with Edge TTS: writes the MP3 and its word times.

    uv run --with edge-tts python scripts/tts_edge.py VOICE RATE OUT.mp3 OUT.json < text
"""
import asyncio, json, sys
import edge_tts


async def main(voice, rate, mp3, words_path):
    text = sys.stdin.read().strip()
    for attempt in range(3):
        words, audio = [], bytearray()
        try:
            comm = edge_tts.Communicate(text, voice, rate=rate, boundary="WordBoundary")
            async for c in comm.stream():
                if c["type"] == "audio":
                    audio += c["data"]
                elif c["type"] == "WordBoundary":
                    words.append({"t": c["offset"] / 1e7, "d": c["duration"] / 1e7, "text": c["text"]})
            if audio and words:
                break
        except Exception as e:  # network hiccup: try again
            if attempt == 2:
                raise
            await asyncio.sleep(1.5)
    open(mp3, "wb").write(audio)
    json.dump(words, open(words_path, "w"), ensure_ascii=False)


asyncio.run(main(*sys.argv[1:5]))
