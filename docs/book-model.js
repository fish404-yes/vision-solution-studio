"use strict";

const Book = (() => {
  const format="vision-client-book";
  const types=["有无检测","外观检测","尺寸测量","定位 / 对位","读码 / OCR","其他"];
  const captureStates=["待实拍验证","样件实拍","模拟示意"];
  const itemFields=["name","station","type","goal","criteria","imaging","parameters","captureState","steps","conditions","validation","appendix"];
  const imageKeys=["target","setup","effect"];
  const defaultRows=["相机","镜头","光源"];
  const now=()=>new Date().toISOString();
  const uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),v=>v.toString(16)).join("-");
  const imageType=/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
  const fileType=/^data:application\/pdf;base64,[A-Za-z0-9+/]+={0,2}$/;
  const project=(title)=>({id:uid(),title,customer:"",goal:"",overview:null,items:[],demo:false,created:now(),updated:now(),revision:0});
  const row=device=>({device,spec:"",reason:""});
  const item=(name,type=types[0])=>({
    id:uid(),name,station:"",type,goal:"",criteria:"",imaging:"",parameters:"",captureState:captureStates[0],
    nextStep:"",includeImagingNotes:false,steps:"",conditions:"",validation:"",appendix:"",files:[],target:null,setup:null,effect:null,hardware:defaultRows.map(row)
  });
  const linkedOptics=t=>t.setup?.kind==="schematic"?OpticalSketch.describe(t.opticalLayout):null;
  function stations(items){
    const groups=new Map();
    for(const t of items){
      const name=t.station.trim();
      if(!groups.has(name))groups.set(name,[]);
      groups.get(name).push(t);
    }
    return groups;
  }
  function copyItem(source) {
    return {...structuredClone(source),id:uid(),name:source.name+"（副本）"};
  }
  function backup(projects) {
    return {format,version:1,exported:now(),projects};
  }
  function validate(data) {
    const string=x=>typeof x==="string";
    const nonempty=x=>string(x)&&x.trim().length>0;
    const unique=ids=>new Set(ids).size===ids.length;
    const media=(asset,patterns)=>asset&&nonempty(asset.name)&&string(asset.data)&&patterns.some(pattern=>pattern.test(asset.data));
    const image=asset=>asset===null||media(asset,[imageType]);
    const hardware=r=>r&&["device","spec","reason"].every(k=>string(r[k]));
    const checkItem=t=>t&&nonempty(t.id)&&nonempty(t.name)&&itemFields.every(k=>string(t[k]))&&types.includes(t.type)&&captureStates.includes(t.captureState)
      && imageKeys.every(k=>image(t[k]))&&Array.isArray(t.hardware)&&t.hardware.every(hardware)
      && (t.nextStep===undefined||string(t.nextStep))&&(t.includeImagingNotes===undefined||typeof t.includeImagingNotes==="boolean")
      && (t.opticalLayout===undefined||OpticalSketch.valid(t.opticalLayout))
      && Array.isArray(t.files)&&t.files.every(f=>media(f,[imageType,fileType]));
    return data?.format===format&&data.version===1&&Array.isArray(data.projects)&&unique(data.projects.map(p=>p?.id))
      && data.projects.every(p=>p&&nonempty(p.id)&&nonempty(p.title)&&["customer","goal","created","updated"].every(k=>string(p[k]))
        && typeof p.demo==="boolean"&&Number.isInteger(p.revision)&&p.revision>=0&&image(p.overview)
        && (p.overviewCanvas===undefined||OverviewCanvas.valid(p.overviewCanvas))
        && (p.useOverviewCanvas===undefined||p.useOverviewCanvas===false||p.useOverviewCanvas===true&&p.overviewCanvas?.nodes.length>0)
        && Array.isArray(p.items)&&unique(p.items.map(t=>t?.id))&&p.items.every(checkItem)&&(p.legacyId===undefined||nonempty(p.legacyId)));
  }
  function fromLegacy(source) {
    const p=project(source.title);
    p.customer=source.customer;
    p.demo=source.demo;
    p.goal=source.notes[0]||"";
    p.legacyId=source.id;
    const oldGoal=source.requirements[4].value;
    const t=item(oldGoal.length<=34&&oldGoal.trim()?oldGoal:source.type==="自定义"?"视觉检测项":source.type,source.type.includes("贴合")||source.type.includes("抓取")?types[3]:source.type.includes("缺陷")?types[1]:source.type.includes("测量")?types[2]:source.type.includes("读码")?types[4]:types[5]);
    t.goal=oldGoal;
    t.criteria=[5,6,7].flatMap(i=>source.requirements[i].value?[Studio.requirements[i]+"　"+source.requirements[i].value+"（"+source.requirements[i].certainty+"）"]:[]).join("\n");
    t.imaging=[source.notes[2],source.requirements[10].value].filter(Boolean).join("\n");
    t.parameters=[source.optics.fovX&&"视野 "+source.optics.fovX+(source.optics.fovY?" × "+source.optics.fovY:"")+" mm",source.optics.wd&&"工作距离 "+source.optics.wd+" mm"].filter(Boolean).join("，");
    t.conditions=source.requirements[9].value;
    t.validation=source.acceptance.map(r=>[r.item,r.method,Studio.acceptanceCriterion(source,r)].filter(Boolean).join("，")).join("\n");
    if(source.hardware.length) t.hardware=source.hardware.map(r=>({device:r.name||"设备",spec:[r.brand,r.model,r.spec].filter(Boolean).join("，"),reason:r.why||""}));
    t.appendix=[source.notes[4],source.optics.dof,source.optics.mount].filter(Boolean).join("\n");
    t.files=source.images.map(img=>({name:img.caption||img.name,data:img.data}));
    p.items.push(t);
    return p;
  }
  function open() {
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open("VisionClientBook",1);
      request.onupgradeneeded=()=>request.result.createObjectStore("projects",{keyPath:"id"});
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error);
      request.onblocked=()=>reject(new Error("请关闭方案册的其他标签页后重试。"));
    });
  }
  function transaction(db,mode,work) {
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("projects",mode);
      let value,failure;
      tx.oncomplete=()=>resolve(value);
      tx.onabort=()=>reject(failure||tx.error||new Error("保存失败。"));
      work(tx.objectStore("projects"),result=>{value=result;},error=>{failure=error;tx.abort();});
    });
  }
  const list=db=>transaction(db,"readonly",(store,done)=>{
    const req=store.getAll();
    req.onsuccess=()=>done(req.result);
  });
  const load=(db,id)=>transaction(db,"readonly",(store,done)=>{
    const req=store.get(id);
    req.onsuccess=()=>{
      const p=req.result;
      for(const t of p?.items||[]){
        t.nextStep??="";
        t.includeImagingNotes??=false;
      }
      done(p);
    };
  });
  function save(db,p) {
    return transaction(db,"readwrite",(store,done,abort)=>{
      const req=store.get(p.id);
      req.onsuccess=()=>{
        if((req.result?.revision||0)!==p.revision){abort(new Error("该项目已在其他标签页修改。可先备份当前编辑，再刷新。"));return;}
        const saved={...p,updated:now(),revision:p.revision+1};
        store.put(saved);
        done(saved);
      };
    });
  }
  const restore=(db,projects)=>transaction(db,"readwrite",(store,done)=>{
    const ids=[];
    for(const p of projects){
      const id=uid();
      ids.push(id);
      const copy={...structuredClone(p),id,revision:1};
      store.add(copy);
    }
    done(ids);
  });
  return {format,types,captureStates,project,item,row,linkedOptics,stations,copyItem,backup,validate,fromLegacy,open,list,load,save,restore};
})();
