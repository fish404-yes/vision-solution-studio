"use strict";

const Lab = (() => {
  const schema = "vision-lighting-lab";
  const states = ["待验证", "备选", "拟采用", "淘汰"];
  const lights = ["环形光", "同轴光", "低角度暗场", "条形光", "背光", "面光", "穹顶光", "其他"];
  const stations = ["抓取位", "下相机检测位", "贴合位"];
  const mediaLimit = 20 * 1024 * 1024;
  const keys = [
    ["light", "光源种类", lights], ["lighting", "布置与角度"], ["intensity", "光源亮度"],
    ["camera", "相机型号"], ["lens", "镜头型号 / 焦距"], ["workingDistance", "工作距离（mm）"],
    ["fov", "视野（mm）"], ["exposure", "曝光（μs）"], ["gain", "增益（dB）"],
    ["aperture", "光圈"], ["trigger", "触发与运动状态"], ["sample", "样件与工况"]
  ];
  const uid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16)).join("-");
  const now = () => new Date().toISOString();
  const project = name => ({id:uid(),name,created:now(),demo:false,stations:stations.map(name=>({id:uid(),name}))});
  const trial = (projectId,stationId) => ({
    id:uid(),projectId,stationId,title:"",state:states[0],created:now(),updated:now(),rev:0,
    params:Object.fromEntries(keys.map(([key])=>[key,""])),
    observation:"",decision:"",original:null,marked:null,boxes:[]
  });
  const fallback = value => value?.trim() || "未记录";
  const imageRef = t => t?.marked || t?.original;
  const mediaTypes = ["image/jpeg","image/png","image/webp"];
  function compare(a,b) {
    return [
      ["状态",a?.state,b?.state],...keys.map(([key,label])=>[label,a?.params[key],b?.params[key]]),
      ["成像观察",a?.observation,b?.observation],["选型结论 / 理由",a?.decision,b?.decision]
    ];
  }
  function validate(data) {
    const string = x => typeof x==="string";
    const nonempty = x => string(x)&&x.trim().length>0;
    const unique = values => new Set(values).size===values.length;
    const media = f => f===null || (f&&nonempty(f.name)&&string(f.data)&&
      f.data.length<=Math.ceil(mediaLimit*4/3)+80&&/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(f.data));
    const unit = n => Number.isFinite(n)&&n>=0&&n<=1;
    if(data?.format!==schema||data.version!==1||!Array.isArray(data.projects)||!Array.isArray(data.trials)) return false;
    if(!unique(data.projects.map(p=>p?.id))||!unique(data.trials.map(t=>t?.id))) return false;
    if(!data.projects.every(p=>p&&nonempty(p.id)&&nonempty(p.name)&&string(p.created)&&typeof p.demo==="boolean"&&
      Array.isArray(p.stations)&&p.stations.length>0&&unique(p.stations.map(s=>s?.id))&&
      p.stations.every(s=>s&&nonempty(s.id)&&nonempty(s.name)))) return false;
    const stationIds = new Map(data.projects.map(p=>[p.id,new Set(p.stations.map(s=>s.id))]));
    return data.trials.every(t=>t&&nonempty(t.id)&&stationIds.get(t.projectId)?.has(t.stationId)&&
      nonempty(t.title)&&states.includes(t.state)&&string(t.created)&&string(t.updated)&&Number.isInteger(t.rev)&&
      string(t.observation)&&string(t.decision)&&keys.every(([key])=>string(t.params?.[key]))&&
      media(t.original)&&media(t.marked)&&Array.isArray(t.boxes)&&(!t.boxes.length||imageRef(t))&&
      t.boxes.every(b=>b&&[b.x,b.y,b.w,b.h].every(unit)&&b.w>0&&b.h>0&&b.x+b.w<=1.000001&&b.y+b.h<=1.000001&&string(b.label)));
  }
  function makeBackup(projects,trials) {
    return {format:schema,version:1,created:now(),projects,trials};
  }
  function copyBackup(data) {
    const projects=[],trials=[], byProject=new Map();
    for(const p of data.projects) {
      const next={...p,id:uid(),name:p.name+"（恢复）"};
      const map=new Map(p.stations.map(s=>[s.id,{id:uid(),name:s.name}]));
      next.stations=[...map.values()];
      byProject.set(p.id,{id:next.id,stations:map});
      projects.push(next);
    }
    for(const t of data.trials) {
      const p=byProject.get(t.projectId);
      trials.push({...t,id:uid(),projectId:p.id,stationId:p.stations.get(t.stationId).id,rev:1});
    }
    return {projects,trials};
  }
  function open() {
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open("VisionLightingLab",1);
      req.onupgradeneeded=()=>{
        req.result.createObjectStore("projects",{keyPath:"id"});
        req.result.createObjectStore("trials",{keyPath:"id"}).createIndex("project","projectId");
      };
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
      req.onblocked=()=>reject(new Error("请关闭此工具的其他标签页，再重新打开。"));
    });
  }
  function transaction(db,names,mode,action) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(names,mode);
      let output, issue;
      tx.oncomplete=()=>resolve(output);
      tx.onabort=()=>reject(issue||tx.error||new Error("本地存储未完成。"));
      action(tx,result=>{output=result;},error=>{issue=error;tx.abort();});
    });
  }
  const get = (db,store,index,value)=>transaction(db,[store],"readonly",(tx,result)=>{
    const s=tx.objectStore(store);
    const req=index?s.index(index).getAll(value):s.getAll();
    req.onsuccess=()=>result(req.result);
  });
  const listProjects = db => get(db,"projects");
  const listTrials = (db,id) => get(db,"trials","project",id);
  const snapshot = db => transaction(db,["projects","trials"],"readonly",(tx,result)=>{
    const state={};
    for (const key of ["projects","trials"]) {
      const req=tx.objectStore(key).getAll();
      req.onsuccess=()=>{state[key]=req.result;result(state);};
    }
  });
  const updateProject = (db,p) => transaction(db,["projects"],"readwrite",tx=>{tx.objectStore("projects").put(p);});
  function addStation(db,id,name) {
    return transaction(db,["projects"],"readwrite",(tx,result,abort)=>{
      const store=tx.objectStore("projects"), req=store.get(id);
      req.onsuccess=()=>{
        const p=req.result;
        if(!p){abort(new Error("项目已移除。"));return;}
        if(p.stations.some(s=>s.name===name)){abort(new Error("已有同名工位。"));return;}
        const station={id:uid(),name};
        p.stations.push(station);store.put(p);result(station);
      };
    });
  }
  function saveTrial(db,t,expected=t.rev) {
    return transaction(db,["trials"],"readwrite",(tx,result,abort)=>{
      const s=tx.objectStore("trials"), req=s.get(t.id);
      req.onsuccess=()=>{
        if((req.result?.rev || 0)!==expected){abort(new Error("此记录已经在其他标签页更新，请刷新后再编辑。"));return;}
        const next={...t,rev:expected+1,updated:now()};
        s.put(next);result(next);
      };
    });
  }
  function deleteTrial(db,t) {
    return transaction(db,["trials"],"readwrite",(tx,_result,abort)=>{
      const s=tx.objectStore("trials"), req=s.get(t.id);
      req.onsuccess=()=>{
        if(req.result?.rev!==t.rev){abort(new Error("此记录已改变，请刷新后核对。"));return;}
        s.delete(t.id);
      };
    });
  }
  function insert(db,data,seed=false) {
    return transaction(db,["projects","trials"],"readwrite",(tx,result)=>{
      const projects=tx.objectStore("projects"), trials=tx.objectStore("trials");
      const add=()=>{
        for(const p of data.projects)projects.add(p);
        for(const t of data.trials)trials.add(t);
        result(true);
      };
      if(!seed){add();return;}
      const count=projects.count();
      count.onsuccess=()=>{if(!count.result)add();else result(false);};
    });
  }
  async function fileImage(file) {
    if(!file)return null;
    if(!mediaTypes.includes(file.type)||file.size>mediaLimit) throw new Error("请选择 20 MB 以内的 JPEG、PNG 或 WebP 图片。");
    const readerData=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(new Error("图片无法读取。"));
      reader.readAsDataURL(file);
    });
    const image=new Image();
    image.src=readerData;
    try {await image.decode();} catch {throw new Error("图片无法打开，请换一张可正常显示的图。");}
    return {name:file.name,data:readerData};
  }
  function simulatedImage(variant,index) {
    const canvas=document.createElement("canvas");
    canvas.width=900;canvas.height=510;
    const c=canvas.getContext("2d");
    let seed=83+index*11;
    const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
    const bg=c.createRadialGradient(455,242,20,450,257,547);
    bg.addColorStop(0,"#303d42");bg.addColorStop(1,"#111a1f");
    c.fillStyle=bg;c.fillRect(0,0,900,510);
    c.save();c.translate(450,256);c.rotate(index===1?-0.12:0.08);
    c.shadowColor="#000";c.shadowBlur=32;c.shadowOffsetY=11;
    const plate=c.createLinearGradient(-330,-100,330,118);
    plate.addColorStop(0,variant?"#69757b":"#56626a");
    plate.addColorStop(.43,variant?"#a0aaac":"#a3acaf");
    plate.addColorStop(.69,variant?"#899599":"#d9dfda");
    plate.addColorStop(1,variant?"#536067":"#5d6769");
    c.fillStyle=plate;c.beginPath();c.roundRect(-318,-143,636,286,22);c.fill();
    c.shadowBlur=0;c.shadowOffsetY=0;c.clip();
    for(let i=0;i<330;i++){
      const y=-143+random()*286;c.lineWidth=random()*.9+.14;c.strokeStyle=i%2?"#fff2":"#12202921";
      c.beginPath();c.moveTo(-320,y);c.lineTo(320,y-3);c.stroke();
    }
    c.strokeStyle="#132027";c.lineWidth=3;c.strokeRect(-305,-132,610,264);
    for(const mark of [-228,228]){
      c.beginPath();c.arc(mark,1,18,0,2*Math.PI);c.fillStyle="#273239";c.fill();
      c.beginPath();c.arc(mark,1,10,0,2*Math.PI);c.fillStyle=variant?"#f5fbf6":"#cbd0cf";c.fill();
      c.beginPath();c.arc(mark,1,4,0,2*Math.PI);c.fillStyle="#343f45";c.fill();
    }
    if(!variant){
      c.save();c.translate(157,-45);c.rotate(-.34);c.scale(1,.43);
      const glare=c.createRadialGradient(0,0,5,0,0,150);
      glare.addColorStop(0,"#fffce9ef");glare.addColorStop(.44,"#fff7c872");glare.addColorStop(1,"#fff8c000");
      c.fillStyle=glare;c.fillRect(-150,-150,300,300);c.restore();
    }
    c.restore();
    c.fillStyle="#eef3f6";c.font="14px sans-serif";c.fillText("SIMULATED IMAGE",22,480);
    c.strokeStyle="#eef3f6";c.lineWidth=2;c.beginPath();c.moveTo(816,474);c.lineTo(860,474);c.stroke();
    return {name:variant?"模拟-低角度暗场.jpg":"模拟-环形光.jpg",data:canvas.toDataURL("image/jpeg",.86)};
  }
  function sample() {
    const p={...project("双相机对位贴合"),demo:true};
    const started=Date.now();
    const trials=p.stations.flatMap((station,index)=>[false,true].map(variant=>{
      const t=trial(p.id,station.id);
      t.created=t.updated=new Date(started+index*2+Number(variant)).toISOString();
      t.title=variant?"低角度暗场 · 验证方案":"环形光 · 基线方案";
      t.state=variant?"拟采用":"备选";
      Object.assign(t.params,{
        light:variant?"低角度暗场":"环形光",lighting:variant?"低角度斜入射；沿拉丝方向调整":"镜头同轴布置环形光",
        intensity:variant?"58%":"65%",camera:index===1?"固定下相机（模拟）":"末端上相机（模拟）",
        lens:"16 mm 定焦（模拟）",workingDistance:["180","155","185"][index],fov:"95 × 54",exposure:variant?"520":"760",gain:"0",aperture:"f/5.6",trigger:"PLC 硬触发，停位取像",sample:"拉丝金属件，样件 A（模拟）"
      });
      t.observation=variant?"模拟图中双 Mark 边界清楚，反光区域减小。":"模拟图中右侧高光接近 Mark，位置重复性待实物复核。";
      t.decision=variant?"进入下一轮实物打光试验，覆盖不同拉丝方向。":"保留为备选，实际工况需比较亮度和均匀性。";
      t.original=simulatedImage(variant,index);
      t.boxes=variant?[{x:.226,y:.382,w:.072,h:.157,label:"Mark A"},{x:.704,y:.431,w:.082,h:.151,label:"Mark B"}]:[{x:.59,y:.315,w:.25,h:.235,label:"局部高光"}];
      return t;
    }));
    return {projects:[p],trials};
  }
  return {schema,states,lights,keys,mediaTypes,mediaLimit,uid,now,project,trial,compare,fallback,imageRef,validate,makeBackup,copyBackup,open,listProjects,listTrials,snapshot,updateProject,addStation,saveTrial,deleteTrial,insert,fileImage,sample};
})();
