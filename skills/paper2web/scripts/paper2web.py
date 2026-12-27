"""Extract local sources, validate an authored reading plan and build an offline page."""
from pathlib import Path
import argparse, base64, json, math, re

ASSETS = Path(__file__).resolve().parents[1] / "assets"

def dump(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False).replace("<", "\\u003c")

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def write(path, text):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf8")

def text(asset):
    return (ASSETS / asset).read_text(encoding="utf8")

def shell(data=None, studio="", importer=""):
    template = text("frame.html")
    slots = {"/* STYLE */": text("reader.css"), "<!-- STUDIO -->": studio,
             "DATA_JSON": dump(data), "/* READER */": text("reader.js"),
             "<!-- IMPORTER -->": importer}
    return re.sub("|".join(map(re.escape, slots)), lambda m: slots[m[0]], template)

def extract(path, dest):
    require(not dest.exists() or not any(dest.iterdir()), "Choose an empty extraction directory")
    dest.mkdir(parents=True, exist_ok=True)
    if path.suffix.lower() == ".pdf":
        import pypdfium2 as pdf
        with pdf.PdfDocument(path) as doc:
            for index in range(len(doc)):
                page = doc[index]
                source = page.get_textpage()
                try:
                    value = source.get_text_bounded()
                finally:
                    source.close()
                write(dest / f"p{index+1:04}.txt", value)
                scale = min(1.7, 1800 / max(page.get_size()))
                page.render(scale=scale).to_pil().convert("RGB").save(
                    dest / f"p{index+1:04}.jpg", quality=90)
                page.close()
    else:
        require(path.suffix.lower() in (".md", ".txt", ".markdown"), "Expected PDF, Markdown or text")
        write(dest / "article.txt", path.read_text(encoding="utf-8-sig"))

def crop(path, page, box, output):
    import pypdfium2 as pdf
    x, y, w, h = box
    require(min(box) >= 0 and w*h > 0 and x+w <= 100 and y+h <= 100, "Invalid crop")
    with pdf.PdfDocument(path) as doc:
        require(1 <= page <= len(doc), "Page out of range")
        pg = doc[page-1]
        im = pg.render(scale=min(4, 4500/max(pg.get_size()))).to_pil()
        rect = tuple(round(a*b/100) for a,b in zip((x,y,x+w,y+h), im.size*2))
        output.parent.mkdir(parents=True, exist_ok=True)
        im.crop(rect).save(output, format="PNG")

def embed(root, ref, media):
    require(isinstance(ref, str) and not Path(ref).is_absolute(), "Expected relative asset path")
    path = (root / ref).resolve()
    require(path.is_relative_to(root) and path.is_file(), "Missing or out-of-project asset")
    types = {".png":"image/png", ".jpg":"image/jpeg", ".jpeg":"image/jpeg",
             ".webp":"image/webp", ".mp3":"audio/mpeg"}
    mime = types.get(path.suffix.lower(), "")
    require(mime.startswith(media + "/"), "Unsupported asset type")
    raw = path.read_bytes()
    require(raw, "Empty asset")
    return f"data:{mime};base64,"+base64.b64encode(raw).decode()

def required(obj, *fields):
    for key in fields:
        require(isinstance(obj.get(key), str) and obj[key].strip(), "Missing "+key)

def number(x):
    return type(x) in (int, float) and math.isfinite(x)

def prepare(path):
    plan = json.loads(path.read_text(encoding="utf-8-sig"))
    root = path.resolve().parent
    required(plan, "title", "overview")
    require(plan.get("chapters"), "Empty guide")
    for c in plan["chapters"]:
        required(c, "title")
        require(c.get("steps"), "Empty chapter")
        for s in c["steps"]:
            required(s, "title", "body", "source")
            if s.get("image"):
                required(s, "alt")
                s["image"] = embed(root, s["image"], "image")
            regions = s.get("regions", [])
            routes = s.get("routes", {})
            if routes or regions:
                require(s.get("image") and not s.get("pageImage"), "Hotspots require a visible figure")
            for r in regions:
                required(r, "label", "detail")
                x,y,w,h = [r[k] for k in ("x","y","w","h")]
                require(min(x,y)>=0 and min(w,h)>0 and x+w<=100 and y+h<=100, "Invalid hotspot")
            for owner in [s]+regions:
                if owner.get("audio"):
                    owner["audio"] = embed(root, owner["audio"], "audio")
            for label, points in routes.items():
                require(label and len(points)>=2 and all(len(p)==2 and all(
                    number(v) and 0<=v<=100 for v in p) for p in points), "Invalid flow path")
            require("route" not in s or s["route"] in routes, "Unknown route")
            if "lab" in s:
                lab=s["lab"]
                required(lab,"label","metric","note")
                pts=lab["points"]
                require(len(pts)>1 and all(len(p)==2 and all(map(number,p)) for p in pts)
                        and all(a[0]<b[0] for a,b in zip(pts,pts[1:])), "Invalid samples")
                pos=lab.get("initial",0)
                require(type(pos) is int and 0<=pos<len(pts), "Invalid initial sample")
    return plan

def build(plan, output):
    data=prepare(plan)
    transcript=["# "+data["title"], data["overview"]]
    for chapter in data["chapters"]:
        transcript.append("## "+chapter["title"])
        for s in chapter["steps"]:
            transcript.append(s.get("speech") or s["body"])
    write(output, shell(data))
    write(output.with_suffix(".md"), "\n\n".join(transcript)+"\n")

def main():
    parser=argparse.ArgumentParser()
    commands=parser.add_subparsers(dest="task", required=True)
    for name in ("extract","crop","check","build"):
        cmd=commands.add_parser(name)
        cmd.add_argument("input", type=Path)
        if name=="crop":
            cmd.add_argument("page",type=int)
            cmd.add_argument("box",type=float,nargs=4,metavar="PERCENT")
        if name!="check":
            cmd.add_argument("output",type=Path)
    args=parser.parse_args()
    if args.task=="check":
        prepare(args.input)
    elif args.task=="extract":
        extract(args.input,args.output)
    elif args.task=="crop":
        require(args.output.suffix.lower()==".png","Use a .png target")
        crop(args.input,args.page,args.box,args.output)
    else:
        require(args.output.suffix.lower()==".html","Use an .html target")
        build(args.input,args.output)
    print("OK",args.task)

if __name__=="__main__":
    main()
