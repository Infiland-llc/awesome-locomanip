# Plan v1

Paths below are relative to the skill folder. Use UTF-8. The builder accepts standard JSON. Keep referenced assets in the same folder as the plan or its subdirectories. Each step is a screen and one block of narration. Use new steps for close-ups. Aim for comfortable 10–20 second passages; keep long quotations out of narration.

```json
{
  "title": "一个水箱能存下多少雨水？",
  "overview": "从降雨量估算集水，再检查水箱的实际容量。",
  "lang": "zh-CN",
  "chapters": [{
    "title": "水量的上限",
    "steps": [{
      "title": "把降雨深度换成体积",
      "body": "四十平方米的水平投影面积，每毫米降雨对应四十升水。",
      "speech": "想象一个四十平方米的屋顶。每下一毫米雨，理论上就有四十升水可以收集。",
      "source": "教学示例 · 体积单位换算",
      "formula": "体积（升）= 面积（平方米）× 降雨量（毫米）",
      "details": "1 m² × 1 mm = 0.001 m³ = 1 L。",
      "lab": {
        "label": "降雨量（毫米）", "metric": "水量（升）",
        "initial": 1, "points": [[5,200],[10,400],[15,600]],
        "note": "按公式计算，暂不考虑损耗。"
      }
    }]
  }]
}
```

Required fields are title, overview, chapters, each chapter's title and steps, and each step's title, body and source. Use precise source labels such as section name and PDF page. Speech defaults to body. For technical names, spell out the pronunciation in speech. Additional fields are optional. Use expand=true to open an experiment immediately. Precompute measured or formula-derived points with ascending x, verify units, and set initial to the zero-based baseline. No arbitrary executable expressions. The bar represents absolute magnitude. For signed curves use a labelled plot from the article or extend the project-local template.

## Paper figures and movement

Run `python scripts/paper2web.py crop INPUT.pdf PAGE X Y WIDTH HEIGHT figure.png`. PAGE starts at 1. All four crop values are percentages of the page measured from the top left. Inspect the result for clipped arrows and labels. For each step use image (relative PNG, JPEG or WebP), alt (accessible description) and optionally the following fields. Coordinates now refer to the **cropped image** in percent. The following example demonstrates syntax only, not geometry to reuse.

```json
{
  "regions": [{"label":"输入","x":3,"y":20,"w":15,"h":12,"detail":"解释该模块及其输入输出。"}],
  "route": "推理",
  "routes": {"推理":[[18,26],[34,26],[34,50]],"训练":[[18,26],[18,77]]}
}
```

Each named route is one continuous directed polyline. Give disjoint branches separate steps or controls. Exclude backward or auxiliary paths unless the paper shows them. If only a conceptual dependency is known, state it in prose. Order steps so the overview remains useful without opening any controls. Region speech or audio can accompany its detail.

## Audio

Browser speech uses locally installed voices. Captions continue if the device lacks one. For offline recordings, assign audio to the relative MP3 path for each step or region. Test audio completion and seeking. Keep synthesis timing independent of illustration animation.

When the user explicitly requests Microsoft YunJian and sharing the narration with its online TTS service is authorized, install edge-tts in the project environment. Run `python scripts/yunjian.py PLAN.json --send-narration`. This sends spoken text only, caches MP3s under the plan folder, and writes a sibling PLAN.voiced.json without changing the input. Build that plan. Avoid sending private text without permission. The browser workbench and normal build have no dependency on this service.
