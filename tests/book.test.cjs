"use strict";

const fs=require("node:fs");
const path=require("node:path");
const vm=require("node:vm");
const test=require("node:test");
const assert=require("node:assert/strict");
const ctx=vm.createContext({structuredClone,crypto:globalThis.crypto,TextEncoder,Blob});
for(const file of ["model.js","diagrams.js","documents.js","book-model.js","book-report.js"]){
  vm.runInContext(fs.readFileSync(path.join(__dirname,"../docs",file),"utf8"),ctx,{filename:file});
}
const {B,R,S}=vm.runInContext("({B:Book,R:BookReport,S:Studio})",ctx);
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
test("复制视觉项后编辑相机、图片和附件不影响原项",()=>{
  const source=sample().items[0],copy=B.copyItem(source);
  copy.hardware[0].spec="替代型号";copy.effect.name="test";
  assert.notEqual(source.id,copy.id);
  assert.equal(source.hardware[0].spec,"面阵相机 1");
  assert.equal(source.effect.name,"marked.png");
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
