"use strict";

const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const test=require("node:test");
const assert=require("node:assert/strict");
const ctx=vm.createContext({structuredClone,crypto:globalThis.crypto,TextEncoder,Blob});
for(const file of ["model.js","diagrams.js","documents.js","optical-sketch.js","overview-canvas.js","book-model.js","book-demo.js","book-report.js"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../docs",file),"utf8"),ctx,{filename:file});
}
const {B,R,S,O,C}=vm.runInContext("({B:Book,R:BookReport,S:Studio,O:OpticalSketch,C:OverviewCanvas})",ctx);
const markImage={name:"marked.png",data:"data:image/png;base64,AA=="};
function sample(){
  const p=B.project("装配产线");
  const a=B.item("螺丝漏装检测");
  a.station="装配上料位";a.criteria="四处螺丝齐全";
  a.hardware[0].spec="面阵相机 1";
  a.effect={...markImage};a.captureState="样件实拍";
  const b=B.item("划痕检测",B.types[1]);
  b.station="外观检测位";b.hardware[0].spec="面阵相机 2";
  b.captureState="样件实拍";
  b.files=[{...markImage}];b.appendix="内部打光记录不得出现在客户版";
  p.items=[a,b];
  return p;
}
test("同一项目的工位及相机选型各自独立",()=>{
  const p=sample(),s=R.plan(p);
  assert.equal(s.groups.length,3);
  assert.deepEqual(Array.from(s.groups.slice(1),g=>g.title),["螺丝漏装检测","划痕检测"]);
  assert.equal(s.groups[1].blocks.find(b=>b.type==="table").rows[0][1],"面阵相机 1");
  assert.equal(s.groups[2].blocks.find(b=>b.type==="table").rows[0][1],"面阵相机 2");
});
test("总览画布按工位合并视觉项，并可补入视觉项而保留既有元素和箭头",()=>{
  const p=sample(),first=p.items[0];
  const other=B.item("盖板有无");other.station=first.station;p.items.push(other);
  const scene=C.empty();
  assert.equal(C.addStations(scene,B.stations(p.items)),3);
  assert.equal(scene.nodes.length,2);
  assert.equal(scene.links.length,1);
  assert.deepEqual(Array.from(scene.nodes[0].itemIds),[first.id,other.id]);
  C.move(scene.nodes[0],132,198);
  const draft=B.item("端子尺寸");draft.station=first.station;p.items.push(draft);
  assert.equal(C.addStations(scene,B.stations(p.items)),1);
  assert.equal(scene.nodes.length,2);
  assert.equal(scene.nodes[0].x,132);
  assert.ok(scene.nodes[0].itemIds.includes(draft.id));
  assert.equal(scene.links.length,1);
  assert.equal(C.valid(scene),true);
});
test("总览画布和上传图一同备份，拒绝空活动画布和悬空箭头",()=>{
  const p=sample();
  p.overview={...markImage};
  p.overviewCanvas=C.empty();
  p.useOverviewCanvas=true;
  assert.equal(B.validate(B.backup([p])),false);
  C.addStations(p.overviewCanvas,B.stations(p.items));
  const backup=JSON.parse(JSON.stringify(B.backup([p])));
  assert.equal(B.validate(backup),true);
  assert.equal(backup.projects[0].overview.data,markImage.data);
  p.overviewCanvas.links[0].to="missing-node";
  assert.equal(B.validate(B.backup([p])),false);
});
test("复制视觉项后编辑相机、图片和附件不影响原项",()=>{
  const source=sample().items[0],copy=B.copyItem(source);
  copy.hardware[0].spec="替代型号";copy.effect.name="test";
  assert.notEqual(source.id,copy.id);
  assert.equal(source.hardware[0].spec,"面阵相机 1");
  assert.equal(source.effect.name,"marked.png");
});
test("按每侧余量求目标视野，镜头规格齐全后按两轴判断覆盖",()=>{
  const layout={...O.defaults,sensorWidth:8,sensorHeight:5.6};
  const fields=new FormData();
  for(const [key,value] of Object.entries(layout))if(value!==null)fields.set(key,String(value));
  assert.equal(O.fromForm(fields).focal,null);
  assert.equal(O.calculate(layout).estimate,null);
  assert.equal(O.dims(O.calculate(layout).target),"100 × 70 mm");
  assert.equal(O.calculate({...layout,focal:16}).covers,true);
  const narrow=O.calculate({...layout,sensorWidth:6.4,sensorHeight:8,focal:16});
  assert.equal(O.dims(narrow.estimate),"80 × 100 mm");
  assert.equal(narrow.covers,false);
  assert.equal(O.calculate({...layout,width:0}),null);
  assert.equal(O.calculate({...layout,margin:-1}),null);
});
test("示意图及参数可独立复制和备份，客户版显示生成来源",()=>{
  const p=sample(),t=p.items[0];
  t.opticalLayout={...O.defaults,direction:"侧拍",light:"背光"};
  t.setup={...markImage,kind:"schematic"};
  const copy=B.copyItem(t);
  copy.opticalLayout.width=75;
  assert.equal(t.opticalLayout.width,80);
  const data=JSON.parse(JSON.stringify(B.backup([p])));
  assert.equal(B.validate(data),true);
  assert.match(R.html(R.plan(p)),/report-optical.*安装示意图（参数生成）/);
  data.projects[0].items[0].opticalLayout.light="未定义类型";
  assert.equal(B.validate(data),false);
});
test("光源安装高度可选填，随视觉项保存并进入客户版，独立于相机视野",()=>{
  const project=sample(),item=project.items[0],form=new FormData();
  for(const [key,value] of Object.entries(O.defaults))if(value!==null)form.set(key,String(value));
  form.set("light","背光");
  const unset=O.fromForm(form);
  assert.equal(unset.lightHeight,null);
  assert.match(O.describe(unset).text,/光源安装高度待定/);
  form.set("lightHeight","37.5");
  const layout=O.fromForm(form);
  assert.equal(layout.lightHeight,37.5);
  assert.deepEqual(O.calculate(layout),O.calculate(unset));
  assert.equal(O.valid({...layout,lightHeight:0}),true);
  assert.equal(O.valid({...layout,lightHeight:-1}),false);
  assert.equal(O.valid({...layout,lightHeight:"37.5"}),false);
  item.opticalLayout=layout;
  item.setup={...markImage,kind:"schematic"};
  const restored=JSON.parse(JSON.stringify(B.backup([project])));
  assert.equal(B.validate(restored),true);
  assert.match(R.html(R.plan(restored.projects[0])),/光源安装高度 37\.5 mm（检测面背侧）/);
  form.set("light","待选光源");
  assert.equal(O.fromForm(form).lightHeight,null);
  assert.doesNotMatch(O.describe(O.fromForm(form)).text,/光源安装高度/);
});
test("旧项目可继续打开，已有参数图按工程暂估显示",()=>{
  const p=sample(),t=p.items[0];
  delete t.nextStep;
  delete t.includeImagingNotes;
  t.setup={...markImage,kind:"schematic"};
  t.opticalLayout={...O.defaults};
  delete t.opticalLayout.basis;
  delete t.opticalLayout.lightHeight;
  assert.equal(B.validate(B.backup([p])),true);
  assert.match(R.html(R.plan(p)),/尺寸与工作距离为工程暂估/);
  t.opticalLayout.basis="未定义的状态";
  assert.equal(B.validate(B.backup([p])),false);
});
test("生成图替换客户版自动参数，原手填说明可继续使用，内部下一步保持独立",()=>{
  const p=sample(),t=p.items[0];
  t.setup={...markImage,kind:"schematic"};
  t.opticalLayout={...O.defaults,direction:"侧拍",light:"低角度光",basis:"待客户确认"};
  t.imaging="安排两组不同曝光";
  t.parameters="旧手填视野 120 × 90 mm";
  t.nextStep="和机械讨论试装优先级";
  const previous=R.html(R.plan(p));
  assert.match(previous,/侧拍 · 低角度光 · 尺寸与工作距离待客户确认/);
  assert.match(previous,/目标视野 100 × 70 mm · 工作距离 200 mm/);
  assert.doesNotMatch(previous,/120 × 90 mm|安排两组不同曝光|试装优先级/);
  t.opticalLayout.distance=250;
  t.opticalLayout.width=95;
  const copy=B.copyItem(t);
  copy.nextStep="等待另一工位样件";
  assert.equal(t.nextStep,"和机械讨论试装优先级");
  assert.equal(B.validate(JSON.parse(JSON.stringify(B.backup([p])))),true);
  const updated=R.html(R.plan(p));
  assert.match(updated,/目标视野 115 × 70 mm · 工作距离 250 mm/);
  assert.doesNotMatch(updated,/100 × 70 mm/);
  t.includeImagingNotes=true;
  assert.match(R.html(R.plan(p)),/补充说明\n安排两组不同曝光\n旧手填视野/);
  t.setup={...markImage};
  const uploaded=R.html(R.plan(p));
  assert.match(uploaded,/120 × 90 mm/);
  assert.doesNotMatch(uploaded,/115 × 70 mm/);
});
test("备份保存可编辑项目和工程附件，拒绝无效图像及重号",()=>{
  const p=sample(),data=B.backup([p]);
  assert.equal(B.validate(JSON.parse(JSON.stringify(data))),true);
  p.items[1].files[0].data="data:text/html;base64,AA==";
  assert.equal(B.validate(data),false);
  p.items[1].files[0].data=markImage.data;
  p.items[1].id=p.items[0].id;
  assert.equal(B.validate(data),false);
});
test("客户预览只呈现四块正文，区分实拍和待验证位置",()=>{
  const p=sample();
  const html=R.html(R.plan(p));
  for(const title of ["项目目标","检测目标","成像方案","硬件选型","基础实施","成像效果图（样件实拍）","成像效果图（待实拍验证）"]){
    assert.ok(html.includes(title));
  }
  for(const hidden of ["PLC","通讯时序",p.items[1].appendix])assert.ok(!html.includes(hidden));
});
test("编辑后的对位流程只显示项目自己的步骤，缺图以短说明呈现",()=>{
  const p=B.project("装配线");p.demo=true;
  const t=B.item("单相机定位",B.types[3]);
  t.station="取像位";
  t.imaging="抓取位置取单点";
  t.steps="拍摄工件 → 返回坐标";
  p.items.push(t);
  const html=R.html(R.plan(p));
  assert.match(html,/<ol class="report-process"><li>拍摄工件<\/li><li>返回坐标<\/li>/);
  assert.match(html,/report-missing"><strong>产品标注图<\/strong>/);
  assert.doesNotMatch(html,/三工位取像|托盘 Mark|<img /);
});
test("导出续页使用工位名称，工位文字在打印样式中安全引用",()=>{
  const p=B.project("装配线");
  const t=B.item("定位");
  t.station='台位"</style>';
  p.items.push(t);
  const html=R.html(R.plan(p));
  assert.match(html,/page:vision-station-1/);
  assert.match(html,/content:"台位\\22 \\3c \/style> · 定位"/);
  assert.equal(html.match(/<\/style>/g).length,1);
});
test("可将已有方案复制为新版，不修改旧方案和已有关联",()=>{
  const old=S.demo();
  old.images=[{...markImage,caption:"原来打光图"}];
  const previous=JSON.stringify(old);
  const p=B.fromLegacy(old);
  assert.equal(JSON.stringify(old),previous);
  assert.ok(p.id!==old.id&&p.legacyId===old.id);
  assert.equal(p.items.length,1);
  assert.equal(p.items[0].files[0].name,"原来打光图");
  assert.ok(p.items[0].validation.includes("0.08 mm"));
  assert.equal(B.validate(B.backup([p])),true);
});
test("导出同一标题及四块正文为 Word",async()=>{
  const p=B.project("原型工位");p.items.push(B.item("端子尺寸测量",B.types[2]));
  const blob=await R.word(R.plan(p));
  const zip=Buffer.from(await blob.arrayBuffer());
  assert.equal(zip.readUInt32LE(0),0x04034b50);
  const raw=zip.toString("utf8");
  for(const phrase of ["原型工位","端子尺寸测量","产品标注图","成像方案","基础实施","待选型"]){
    assert.ok(raw.includes(phrase));
  }
});
test("Word 中并排配图各自拥有独立的图像引用",async()=>{
  const drawing=vm.runInContext("Drawing",ctx);
  const png=drawing.png;
  drawing.png=async source=>({width:80,height:60,blob:new Blob([source])});
  try{
    const p=sample();
    p.items[0].setup={...markImage};
    p.items[0].effect.data="data:image/png;base64,AQ==";
    const blob=await R.word(R.plan(p));
    const raw=Buffer.from(await blob.arrayBuffer()).toString("utf8");
    assert.deepEqual(Array.from(raw.matchAll(/r:embed="(rId[0-9]+)"/g),match=>match[1]),["rId5","rId6"]);
    assert.match(raw,/Target="media\/image5\.png"/);
    assert.match(raw,/Target="media\/image6\.png"/);
  }finally{
    drawing.png=png;
  }
});
