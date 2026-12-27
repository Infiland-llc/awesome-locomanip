"""Offline integration test for PDF extraction, figure layout and packaging."""
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import asyncio
from types import SimpleNamespace
from reportlab.pdfgen import canvas

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / "skills/paper2web/scripts"))
import paper2web as reader
import yunjian

class TestSkill(unittest.TestCase):
    def test_article(self):
        with TemporaryDirectory() as tmp:
            p = Path(tmp)
            pdf = p / "example.pdf"
            c = canvas.Canvas(str(pdf), pagesize=(500,300))
            c.drawString(20,252,"Water collection")
            c.rect(50,100,140,100)
            c.drawString(80,145,"10 mm")
            c.line(190,150,310,150)
            c.rect(310,100,140,100)
            c.drawString(325,145,"400 L")
            c.showPage()
            c.save()
            reader.extract(pdf, p/"pages")
            self.assertIn("Water", (p/"pages/p0001.txt").read_text(encoding="utf8"))
            reader.crop(pdf,1,[0,0,100,100],p/"chart.png")
            guide=json.loads((root/"examples/rain.json").read_text(encoding="utf8"))
            segment=guide["chapters"][0]["steps"][0]
            segment.update(image="chart.png",alt="Water collection",
                regions=[dict(label="Input",detail="Rain depth",x=10,y=33,w=28,h=33)],
                routes={"Flow":[[38,50],[62,50]]})
            plan=p/"plan.json"
            plan.write_text(json.dumps(guide),encoding="utf8")
            reader.build(plan,p/"reading.html")
            self.assertIn("data:image/png;base64,", (p/"reading.html").read_text(encoding="utf8"))
            self.assertTrue((p/"reading.md").is_file())

            class MockAudio:
                def __init__(self,*args,**kwargs): pass
                async def stream(self):
                    yield {"type":"audio","data":b"mock"}
            with patch.dict(sys.modules, {"edge_tts":SimpleNamespace(Communicate=MockAudio)}):
                asyncio.run(yunjian.voice(plan))
            result=reader.prepare(p/"plan.voiced.json")
            self.assertIn("audio",result["chapters"][0]["steps"][0]["regions"][0])

            segment["routes"]["Flow"][0]=[101,0]
            plan.write_text(json.dumps(guide),encoding="utf8")
            with self.assertRaises(ValueError):
                reader.prepare(plan)

if __name__ == "__main__":
    unittest.main()
