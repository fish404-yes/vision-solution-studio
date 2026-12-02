"use strict";

const assert=require("node:assert/strict");
const test=require("node:test");
const fs=require("node:fs");
const vm=require("node:vm");
const path=require("node:path");
const context=vm.createContext({crypto:globalThis.crypto});
const file=path.join(__dirname,"../docs/lighting/data.js");
vm.runInContext(fs.readFileSync(file,"utf8"),context,{filename:file});
const Lab=vm.runInContext("Lab",context);

function fixture(){
  const project=Lab.project("实测模拟");
  const [station]=project.stations;
  const record={...Lab.trial(project.id,station.id),title:"低角度光",state:"拟采用",rev:1};
  record.original={name:"raw.png",data:"data:image/png;base64,AA=="};
  record.params.light="低角度暗场";
  record.params.exposure="520";
  record.boxes=[{x:.1,y:.1,w:.2,h:.3,label:"Mark A"}];
  return {project,record,backup:Lab.makeBackup([project],[record])};
}

test("备份包含环境参数、原图及可编辑标注",()=>{
  const {backup}=fixture();
  assert.equal(Lab.validate(JSON.parse(JSON.stringify(backup))),true);
});
test("恢复副本重新生成项目、工位、记录 ID，保留图片内容",()=>{
  const {project,record,backup}=fixture();
  const copy=Lab.copyBackup(backup);
  assert.notEqual(copy.projects[0].id,project.id);
  assert.notEqual(copy.projects[0].stations[0].id,project.stations[0].id);
  assert.notEqual(copy.trials[0].id,record.id);
  assert.equal(copy.trials[0].stationId,copy.projects[0].stations[0].id);
  assert.equal(copy.trials[0].projectId,copy.projects[0].id);
  assert.equal(copy.trials[0].original.data,record.original.data);
  assert.equal(copy.trials[0].boxes[0].label,"Mark A");
});
test("拒绝关联已丢失工位的备份",()=>{
  const {record,backup}=fixture();
  record.stationId="missing";
  assert.equal(Lab.validate(backup),false);
});
test("拒绝其他应用备份和 HTML 文件伪装的图片",()=>{
  const {record,backup}=fixture();
  assert.equal(Lab.validate({...backup,format:"vision-solution-studio"}),false);
  record.original.data="data:text/html;base64,AA==";
  assert.equal(Lab.validate(backup),false);
});
test("拒绝越界标注及重复项目",()=>{
  const {project,record,backup}=fixture();
  record.boxes[0].x=.9;
  assert.equal(Lab.validate(backup),false);
  record.boxes[0].x=.1;
  backup.projects.push(project);
  assert.equal(Lab.validate(backup),false);
});
test("比较时保留两组曝光及选型依据",()=>{
  const {record}=fixture();
  const other=structuredClone(record);
  other.params.exposure="760";
  other.decision="留作备选";
  assert.deepEqual(Array.from(Lab.compare(record,other).find(row=>row[0]==="曝光（μs）")),["曝光（μs）","520","760"]);
  assert.equal(Lab.compare(record,other).at(-1)[2],"留作备选");
});
