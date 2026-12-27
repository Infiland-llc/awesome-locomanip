# Paper2Web

把一篇论文、技术报告或文章做成可交互的中文导览。仓库只提供通用技能、渲染器、网页导入工具和原创教学算例。

[在线阅读工具](https://infiland-llc.github.io/awesome-locomanip/) · [技能入口](skills/paper2web/SKILL.md) · [内容格式](skills/paper2web/references/plan.md)

## 交给 Codex

把 `skills/paper2web` 整个目录放入 `~/.codex/skills/`。打开新会话，附上论文或文章并输入下列请求。

> $paper2web 把这篇文章做成完整的交互导览。

Codex 阅读原文、整理证据、编写逐段讲稿，按内容选择图解、热点、动态路径和参数实验，并检查离线成品。一次生成一个独立 HTML 和一份 Markdown 讲稿。可在同一句中指明语种、受众、音色或重点。PDF 处理需要 Python 3.10+、pypdfium2 和 Pillow。模板默认使用设备本地语音，内置 MP3 可以离线播放。

## 直接在浏览器中读

在线工具支持拖入 PDF、Markdown、TXT，或粘贴原文。浏览器本地提取文字并分段，保留来源，支持讲稿跳转和单页导出。短 PDF 还可查看页面快照。扫描件、公式和多栏文字可能需要人工核对。完整的语义拆解和图示标注由 Codex 技能完成。网页不要求 API 密钥，也不会把输入传给服务器。

网页还可导入符合内容格式的 JSON。若包含媒体，请使用嵌入式 data URL。命令行构建则使用计划文件旁的相对路径。

## 构建和验证

```sh
python skills/paper2web/scripts/paper2web.py build examples/rain.json workspace/rain.html
npm ci --omit=optional
npm run build
npx playwright install chromium
npm test
python -m http.server 8000 --directory dist
```

网站打包需要 Python 3.10+ 和 Node.js 22.13+。测试可通过 CHROME_PATH 指定现有 Chrome。网页和技能共用一套阅读器。站点构建只引用网页源码、阅读器、示例和随包提供的 PDF.js 静态资源。PDF.js 的许可证随发布文件一起分发。

项目数据放在仓库之外或本地 `workspace/` 下。发布分支 `gh-pages` 只包含从干净目录生成并审核过的 `dist/` 内容。构建、阅读和导出都不会自动执行 Git 推送。
