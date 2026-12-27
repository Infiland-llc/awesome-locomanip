"""Optional, explicitly requested Microsoft YunJian narration."""
import argparse, asyncio, hashlib, json
from pathlib import Path
from paper2web import prepare, write

async def voice(plan):
    import edge_tts
    prepare(plan)
    data = json.loads(plan.read_text(encoding="utf-8-sig"))
    folder=plan.resolve().parent
    media=folder/"narration"
    media.mkdir(exist_ok=True)
    if media.is_symlink():
        raise ValueError("Expected a project-local narration directory")
    for chapter in data["chapters"]:
        for step in chapter["steps"]:
            for item in [step]+step.get("regions",[]):
                if item.get("audio"):
                    continue
                line = item.get("speech") or item.get("body") or item["detail"]
                path=media/(hashlib.sha256(line.encode()).hexdigest()[:24]+".mp3")
                if not path.exists():
                    stream=edge_tts.Communicate(line,voice="zh-CN-YunjianNeural",rate="-4%")
                    buf=bytearray()
                    async for part in stream.stream():
                        if part["type"]=="audio":
                            buf.extend(part["data"])
                    if not buf:
                        raise RuntimeError("Empty speech response")
                    with path.open("xb") as handle:
                        handle.write(buf)
                item["audio"]=path.relative_to(folder).as_posix()
    target=plan.with_suffix(".voiced.json")
    write(target,json.dumps(data,ensure_ascii=False,indent=2))
    print(target)

if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("plan", type=Path)
    parser.add_argument("--send-narration", action="store_true", required=True,
                        help="Send the spoken text to Microsoft's online TTS service")
    asyncio.run(voice(parser.parse_args().plan))
