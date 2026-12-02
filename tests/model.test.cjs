"use strict";

const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const root=path.join(__dirname,"..");
const ctx=vm.createContext({crypto:globalThis.crypto,structuredClone,TextEncoder,URL,Blob});
for(const file of ["model.js","diagrams.js","documents.js"]){
  const absolute=path.join(root,"docs",file);
  vm.runInContext(fs.readFileSync(absolute,"utf8"),ctx,{filename:file});
}
const {Studio:S,Drawing:G,Documents:D}=vm.runInContext("({Studio,Drawing,Documents})",ctx);
const p=S.demo();
const verifies=(check,name)=>{assert.ok(check,name);console.log("PASS",name);};
verifies(p.demo&&p.requirements.length===13,"模拟样例与需求状态");
verifies(p.graphs.architecture.nodes.filter(n=>n.type==="相机").length===2,"上相机和固定下相机");
verifies(p.graphs.coordinates.nodes.some(n=>n.type==="TCP坐标系")&&p.notes[6].includes("T_基←目标工件"),"坐标系和变换定义");
verifies(p.graphs.algorithm.nodes.every(n=>n.input&&n.output&&n.basis),"算法节点的输入输出及算法依据");
verifies(G.sequence(p.sequence)[0].includes("Trigger"),"时序图取自握手配置表");
verifies(Math.abs(S.calculate(p.optics).perX-100/2448)<1e-12&&S.calculate(p.optics).pxNeedX===2000,"像素当量和最低分辨率");
verifies(S.calculate({fovX:"100",pxX:"2000",pxY:"1500"}).fovY===75,"垂直视野按方形像元回算");
verifies(S.calculate({focalKnown:"20",wd:"200",sensorX:"10"}).fovX===100,"由焦距和工作距离估算视野");
const depth=S.calculate({nearWD:"172",farWD:"187",minWD:"175",maxWD:"184"});
verifies(depth.depth===15&&depth.depthCoverage,"实测景深覆盖工作距离包络");
verifies(S.calculate({fovX:"0",pxX:"0",wd:"-100"}).focal===null,"无效光学输入不生成估算值");
for(const name of S.templateNames){
  const template=S.makeTemplate(name,"模拟客户",name);
  verifies(template.graphs.architecture.nodes.length&&template.graphs.algorithm.edges.length,"模板 "+name);
}
S.checkpoint(p,"模拟方案初版");
p.records.push({id:S.uid(),date:S.now(),section:2,values:["托盘双 Mark 分两次拍照时，如何保证角度一致？","","模拟验收每批 30 件，共三批。","","分别绑定两次拍照的 TCP 位姿，再将两个 Mark 转到同一基坐标系求角度。","","模拟客户与视觉工程师"],applied:false});
verifies(S.meetingVersion(p)&&p.versions.length===3,"会议更新写入新版本");
verifies(!p.versions[1].snapshot.notes[2].includes("会议结论")&&p.versions[2].snapshot.notes[2].includes("会议结论"),"会前快照保留原文且会后包含结论");
verifies(!S.meetingVersion(p)&&p.versions.length===3,"会议更新重复应用不生成重叠版本");
const clean=S.copy(p,"复用方案",2);
verifies(clean.graphs.architecture.nodes.length===p.graphs.architecture.nodes.length&&!clean.records.length&&!clean.versions.length,"单章复用仅带入选中模块及图纸");
const backup={format:"vision-solution-studio",schema:1,projects:[p,clean]};
verifies(S.validate(JSON.parse(JSON.stringify(backup))),"完整 JSON 备份可验证");
const corrupt=structuredClone(backup);
corrupt.projects[0].graphs.architecture.edges[0].to="bad-id";
verifies(!S.validate(corrupt),"拒绝引用不存在节点的导入");
verifies(D.reportHTML(p).includes("通讯握手时序")&&D.reportHTML(p).includes("检测精度"),"正式报告包含时序和需求表");
verifies(G.graph({nodes:[S.node("相机","<script>",30,20)],edges:[]},"<script>").includes("&lt;script&gt;"),"图中文字按 SVG 文本转义");
if(process.argv[2]){
  const snapshot={...p.versions[2].snapshot,exportVersion:3,updated:p.versions[2].date};
  const css=fs.readFileSync(path.join(root,"docs","style.css"),"utf8");
  const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>双相机对位贴合 · 模拟技术方案</title><style>'+css+'</style></head><body class="printing"><main id="print-root">'+D.reportHTML(snapshot)+'</main></body></html>';
  fs.writeFileSync(process.argv[2],html);
}
