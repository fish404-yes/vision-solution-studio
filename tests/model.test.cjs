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
const linked=S.demo(), metric=6, threshold="X、Y 各自的重复定位极差 ≤ 0.06 mm（模拟确认）";
const row=linked.acceptance[1];
row.criterion=S.acceptanceCriterion(linked,row);
delete row.requirement;
row.verification="已验证";
const originalMethod=row.method;
S.checkpoint(linked,"模拟方案初版");
const decision={
  id:S.uid(),date:S.now(),section:1,values:["能否缩小重复定位极差？","","","","按同一条件重复测量。","","模拟客户"],
  applied:false,change:{requirement:metric,value:threshold,certainty:"待客户确认",acceptanceIds:[row.id],sections:[6]}
};
linked.records.push(decision);
assert.throws(()=>S.meetingVersion(linked,[decision.id]),/客户确认/);
verifies(linked.versions.length===1&&S.acceptanceCriterion(linked,row).includes("0.08"),"未确认决议不产生版本或覆盖现值");
decision.change.certainty="已确认";
decision.change.acceptanceIds=["deleted-row"];
assert.throws(()=>S.meetingVersion(linked,[decision.id]),/已删除/);
decision.change.acceptanceIds=[row.id];
const duplicate=S.clone(decision);
duplicate.id=S.uid();
linked.records.push(duplicate);
assert.throws(()=>S.meetingVersion(linked,[decision.id,duplicate.id]),/同一需求或验收项/);
verifies(linked.versions.length===1&&!decision.applied&&!duplicate.applied,"失效引用或重叠决议不造成部分更新");
const plan=S.pendingDecisions(linked)[0];
verifies(plan.requirement.value.includes("0.08")&&plan.sections.includes(6)&&plan.sections.includes(10)&&plan.matches[0].method===originalMethod,"核对可见旧值、验收方法及需复核章节");
verifies(S.meetingVersion(linked,[decision.id])&&linked.versions.length===3&&!duplicate.applied,"仅应用选中决议");
verifies(linked.requirements[metric].certainty==="已确认"&&row.requirement===metric&&S.acceptanceCriterion(linked,row)===threshold&&row.method===originalMethod&&row.verification==="现场待验证","确认参数和验收标准同步，保留方法并重置验证状态");
verifies(decision.appliedChange.before.includes("0.08")&&decision.appliedChange.acceptance[0].before.includes("0.08")&&linked.versions[1].snapshot.requirements[metric].value.includes("0.08"),"历史版本及纪要引用原值");
const published={...linked.versions.at(-1).snapshot,exportVersion:3};
const report=D.reportHTML(published);
verifies(D.blocks(published,1).some(b=>b.rows?.some(r=>r[1]===threshold))&&D.blocks(published,10).some(b=>b.rows?.some(r=>r[2]===threshold))&&!report.includes("0.08 mm"),"正式文档共用当前指标，客户版保留现行标准");
verifies(report.includes("双相机三工位总览")&&report.includes("图 3-2")&&D.overview(published).some(x=>x.source?.includes("下相机检测位")),"三工位总览和统一图号");
verifies(S.validate(JSON.parse(JSON.stringify({...backup,projects:[linked]}))),"备份保留新旧决议、验收引用与历史");
const migratedCopy=S.copy(linked,"独立验收副本",10);
verifies(!S.isRequirement(migratedCopy.acceptance[1].requirement)&&S.acceptanceCriterion(migratedCopy,migratedCopy.acceptance[1])===threshold,"单章复用保留标准而不误连到新方案的空白指标");
row.verification="已验证";
S.setRequirement(linked,metric,"模拟修订");
verifies(row.verification==="现场待验证"&&S.acceptanceCriterion(linked,row)==="模拟修订","后续编辑指标会更新关联标准并使旧验证状态失效");
if(process.argv[2]){
  const snapshot={...published,updated:linked.versions.at(-1).date};
  const css=fs.readFileSync(path.join(root,"docs","style.css"),"utf8");
  const html='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>双相机对位贴合 · 模拟技术方案</title><style>'+css+'</style></head><body class="printing"><main id="print-root">'+D.reportHTML(snapshot)+'</main></body></html>';
  fs.writeFileSync(process.argv[2],html);
}
