# Vision Solution Studio

工业视觉技术方案设计中心。面向工业视觉工程师，提供技术方案设计、会议讨论和正式文档导出。

## 使用

[打开 GitHub Pages](https://fish404-yes.github.io/vision-solution-studio/)

本地预览时，在项目目录运行 `python -m http.server 8874 --bind 127.0.0.1 --directory docs`，再打开 [本地工作区](http://127.0.0.1:8874/)。

1. 用「新建技术方案」选择模板或自定义类型，或者用「载入模拟项目」检查双相机对位贴合流程。
2. 在章节中编辑需求、工程图、硬件、计算参数和验收计划。选中节点可编辑属性。拖动可调整位置，可用 SVG 或 PNG 下载工程图。
3. 在会议模式使用方向键、Page Up 或 Page Down 翻页，按章节添加讨论记录。会议纪要可下载 Word 或打印 PDF。应用结论会保留更新前方案，并生成一份更新后的版本。
4. 「导出 Word」会下载可编辑 DOCX。Word 可更新目录字段以重新计算页码。「导出 PDF」通过浏览器打印对话框保存 A4 PDF，建议使用当前版 Edge 或 Chrome。
5. 「备份 JSON」可导出全部方案、附件、会议记录和版本。「恢复 JSON」导入为独立副本。

## 数据与部署

静态入口在 `docs/index.html`。GitHub Pages 使用 `main` 分支的 `/docs` 目录。运行时资源随站点提供，无第三方 CDN、服务端或账号依赖。

草稿与图片存放在当前浏览器、配置文件及站点来源的 IndexedDB 中。本地预览与线上站点拥有各自的数据库。可用 JSON 备份手动迁移。图片以适合文档的压缩副本保存，若需保留原图，另用企业认可的文件位置存放。交付时确认 Word、PDF、JSON 的共享范围。只把应用源码、测试和明确标记的模拟样例纳入仓库。

光学计算用于前期估算。景深通过工作距离和样件高度扫描记录，镜头型号由实测及厂商资料确认。初估参考 [Edmund Optics 成像参数计算器](https://www.edmundoptics.com/knowledge-center/tech-tools/imaging-system-parameter-calculator/)。

参阅[功能测试报告](tests/functional-test-report.md)了解验证结果和待补验项目。
