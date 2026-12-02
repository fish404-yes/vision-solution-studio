# Vision Solution Studio

[打开视觉方案册](https://fish404-yes.github.io/vision-solution-studio/)

## 编制客户方案

1. 新建项目，填写目标并添加设备或工位总览图。
2. 按设备与检测任务添加视觉项。相似工位可复制已有视觉项。
3. 每项填写检测目标、成像方案、硬件选型和基础实施。上传产品标注图、安装示意图、成像效果图。工程计算、打光图片和 PDF 可保存在折叠的工程附件里。
4. 打开客户预览，检查项目总览和各视觉项。可导出可编辑 DOCX，也可通过打印对话框保存 A4 PDF。

「打开模拟样例」提供一条装配线上的漏装检测、表面划痕和双相机对位三个示例。

## 项目数据

方案和附件保存在当前浏览器。使用「备份与恢复」可导出包括图片和工程附件的完整 JSON；恢复会创建项目副本。

方案库下方的「打开旧版方案」提供旧项目与历史版本入口。「从旧方案创建副本」可复用原来的目标、指标、硬件和工程图片。转换所得视觉项可按实际工位拆分。新版也可导入旧版方案的 JSON。

「打光记录」可按项目和工位比较试验原图、成像参数和选型理由，也可从视觉项的工程附件展开。

## 部署与校验

GitHub Pages 使用 `main` 分支的 `/docs`。静态入口为 `docs/index.html`。本地可运行 `python -m http.server 8874 --bind 127.0.0.1 --directory docs`，然后打开 `http://127.0.0.1:8874/`。

使用 `node --test tests/book.test.cjs tests/lighting.test.cjs` 检查新版和打光记录。使用 `node tests/model.test.cjs` 检查旧版兼容。历史验收见[功能测试报告](tests/functional-test-report.md)。
