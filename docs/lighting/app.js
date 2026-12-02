"use strict";

(() => {
  const L=Lab;
  const $=id=>document.getElementById(id);
  const work=$("workspace"), sidebar=$("sidebar"), dialog=$("dialog");
  const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const options=(items,current)=>items.map(([value,label])=>'<option value="'+esc(value)+'"'+(value===current?" selected":"")+'>'+esc(label)+'</option>').join("");
  const field=(label,name,value="",type="text")=>{
    const input=Array.isArray(type)?'<select name="'+name+'">'+options(type.map(x=>[x,x]),value)+'</select>':type==="textarea"?'<textarea name="'+name+'">'+esc(value)+'</textarea>':'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'">';
    return '<label class="field"><span>'+esc(label)+'</span>'+input+'</label>';
  };
  const status=value=>'<span class="status '+(value==="拟采用"?"pick":value==="淘汰"?"reject":"")+'">'+esc(value)+'</span>';
  const date=value=>new Date(value).toLocaleDateString("zh-CN",{year:"numeric",month:"2-digit",day:"2-digit"});
  let db, projects=[], trials=[], projectId="",stationId="",selection=["",""], mode="compare", generation=0, timer, busy=false;
  const activeProject=()=>projects.find(p=>p.id===projectId);
  const activeStation=()=>activeProject()?.stations.find(s=>s.id===stationId);
  const records=()=>trials.filter(t=>t.stationId===stationId).sort((a,b)=>a.created.localeCompare(b.created));
  const pref={
    read(){try {return JSON.parse(localStorage.getItem("lighting-lab-selection")||"{}");} catch{return {};}},
    write(){try {localStorage.setItem("lighting-lab-selection",JSON.stringify({projectId,stationId}));} catch{}}
  };
  const notify=text=>{
    $("message").textContent=text;
    $("message").hidden=false;
    clearTimeout(timer);
    timer=setTimeout(()=>$("message").hidden=true,4500);
  };
  const run=async fn=>{try {await fn();} catch(error){notify(error.message||String(error));}};
  async function enter(id,preferredStation="") {
    const request=++generation;
    const next=await L.listTrials(db,id);
    if(request!==generation)return;
    projectId=id;trials=next;
    const p=activeProject();
    stationId=p.stations.some(s=>s.id===preferredStation)?preferredStation:p.stations[0].id;
    selection=["",""];mode="compare";
    pref.write();render();
  }
  function chooseStation(id) {
    if(!activeProject().stations.some(s=>s.id===id))return;
    stationId=id;selection=["",""];mode="compare";pref.write();render();
    sidebar.querySelector('[aria-current="page"]').focus();
  }
  function currentPair(list) {
    if(!list.length){selection=["",""];return [null,null];}
    const first=list.find(t=>t.id===selection[0])||list[0];
    const second=list.find(t=>t.id===selection[1]&&t.id!==first.id)||list.find(t=>t.id!==first.id)||null;
    selection=[first.id,second?.id||""];
    return [first,second];
  }
  function imageCard(t,kind,side,list) {
    const original=kind==="original";
    const compare=mode==="compare";
    const base=original?t?.original:L.imageRef(t);
    const annotated=!original&&t?.boxes.length;
    const label=compare?(side===0?"方案 A":"方案 B"):(original?"原图":"标注图");
    const choose=compare&&t?'<label><span>'+label+'</span><select aria-label="'+label+'" data-side="'+side+'">'+options(list.map(x=>[x.id,x.title]),t.id)+'</select></label>':'<strong>'+label+'</strong>';
    const media=base?(annotated?'<canvas id="photo-canvas-'+side+'" aria-label="'+esc(label+" "+t.title)+'"></canvas>':'<img alt="'+esc(label+" "+t.title)+'" src="'+esc(base.data)+'">'):'<span class="empty-image">'+(t?"尚未添加图片":"选择试验记录")+'</span>';
    const note=original?(base?.name||"未记录原图"):(t?.marked?base.name:annotated?"原图 + 框选标注":base?"可在原图上新增标注":"未记录标注图");
    const button=base?'<button class="text" data-download-side="'+side+'">下载'+(original?"原图":"标注图")+'</button>':"";
    return '<figure class="image-card"><figcaption class="image-head">'+choose+(t?status(t.state):"")+'</figcaption><div class="photo">'+media+'</div><div class="image-caption"><span>'+esc(note)+'</span>'+button+'</div></figure>';
  }
  function table(a,b) {
    const rows=L.compare(a,b).filter(([label])=>b||label!=="状态");
    return '<div class="table-wrap"><table class="parameter-table"><thead><tr><th scope="col">比较项</th><th scope="col">'+esc(a?.title||"方案 A")+'</th>'+(b?'<th scope="col">'+esc(b.title)+'</th>':"")+'</tr></thead><tbody>'+
      rows.map(([label,x,y],i)=>{
        const diff=b&&(x||"")!==(y||"");
        return '<tr class="'+(diff?"diff ":"")+(i>=rows.length-2?"summary":"")+'"><th scope="row">'+esc(label)+'</th><td>'+esc(L.fallback(x))+'</td>'+(b?'<td>'+esc(L.fallback(y))+'</td>':"")+'</tr>';
      }).join("")+'</tbody></table></div>';
  }
  function render() {
    const p=activeProject(),s=activeStation(), list=records();
    if(!p||!s)return;
    const [a,b]=currentPair(list);
    const picked=list.filter(t=>t.state==="拟采用").length;
    sidebar.innerHTML='<div class="project-select"><label class="field"><span>项目</span><select id="project-select">'+options(projects.map(x=>[x.id,x.name+(x.demo?"（模拟）":"")]),p.id)+'</select></label><button id="new-project">新建项目</button></div>'+
      '<div class="side-heading"><strong>工位</strong><button id="add-station" class="text" aria-label="增加工位">＋ 增加</button></div><nav class="station-list">'+
      p.stations.map(item=>'<button class="station" data-station="'+esc(item.id)+'"'+(item.id===s.id?' aria-current="page"':"")+'><span>'+esc(item.name)+'</span><span class="station-count">'+trials.filter(t=>t.stationId===item.id).length+'</span></button>').join("")+'</nav><p class="side-note">图片与试验数据保存在当前浏览器。可导出完整备份。</p>';
    work.innerHTML='<p class="context">'+esc(p.name)+(p.demo?' <span class="status demo">模拟项目</span>':"")+'</p><div class="page-head"><div><h1>'+esc(s.name)+'</h1><p class="muted">'+list.length+' 条试验'+(picked?' · '+picked+' 条拟采用':"")+'</p></div><div class="actions">'+(a?'<button id="print">打印当前对比</button>':"")+'<button class="primary" id="new-trial">新增试验</button></div></div>'+
      (a?comparison(a,b,list)+recordList(list,a):'<section class="empty"><h2>这个工位还没有试验记录</h2><p class="muted">从第一组打光参数和取像照片开始。</p><button class="primary" id="first-trial">新增第一条试验</button></section>');
    const cards=mode==="compare"?[[a,"original"],[b,"original"]]:[[a,"original"],[a,"annotated"]];
    cards.forEach(([t,kind],i)=>{
      if($("photo-canvas-"+i)&&kind!=="original")run(()=>annotatedCanvas(t,$("photo-canvas-"+i)));
    });
    $("project-select").addEventListener("change",e=>run(()=>enter(e.target.value)));
  }
  function comparison(a,b,list) {
    const cards=mode==="compare"?imageCard(a,"original",0,list)+imageCard(b,"original",1,list):imageCard(a,"original",0,list)+imageCard(a,"annotated",1,list);
    const imageSelect=mode==="annotate"?'<label class="field image-select"><span>当前试验</span><select id="annotated-record">'+options(list.map(t=>[t.id,t.title]),a.id)+'</select></label>':"";
    return '<section class="panel"><header class="comparison-head"><h2>成像对比</h2><div class="mode" aria-label="图像显示方式"><button id="compare-mode" aria-pressed="'+(mode==="compare")+'">方案对比</button><button id="annotate-mode" aria-pressed="'+(mode==="annotate")+'">原图与标注</button></div></header>'+
      imageSelect+'<div class="pair">'+cards+'</div>'+
      (mode==="annotate"?'<div class="actions" style="margin-top:10px"><button id="draw"'+(L.imageRef(a)?"":" disabled")+'>框选标注</button></div>':"")+
      '<details id="parameters" style="margin-top:14px"><summary class="details-head">'+(mode==="compare"?"参数与选型依据":"当前试验参数")+'</summary>'+table(a,mode==="compare"?b:null)+'</details></section>';
  }
  function recordList(list,a) {
    return '<section class="panel"><div class="section-head"><h2>试验记录</h2></div><div class="table-wrap" style="margin-top:12px"><table class="variant-table"><thead><tr><th>方案</th><th>光源</th><th>曝光（μs）</th><th>结论状态</th><th>更新日期</th><th>操作</th></tr></thead><tbody>'+
      list.map(t=>'<tr'+(a.id===t.id?' class="selected-record"':'')+'><td><button class="text" data-show="'+esc(t.id)+'">'+esc(t.title)+'</button></td><td>'+esc(L.fallback(t.params.light))+'</td><td>'+esc(L.fallback(t.params.exposure))+'</td><td>'+status(t.state)+'</td><td>'+esc(date(t.updated))+'</td><td><div class="actions"><button data-edit="'+esc(t.id)+'">编辑</button><button class="text" data-copy="'+esc(t.id)+'">复制</button></div></td></tr>').join("")+'</tbody></table></div></section>';
  }
  function modal(title,body,label,submit) {
    dialog.innerHTML='<form id="edit-form" novalidate><header class="dialog-head"><h2 id="dialog-title">'+esc(title)+'</h2><button type="button" id="close-dialog">关闭</button></header><div class="dialog-body stack">'+body+'<p id="form-error" class="error" role="status"></p></div>'+(submit?'<footer class="dialog-actions"><button class="primary" id="form-submit" type="submit">'+esc(label)+'</button></footer>':"")+'</form>';
    if(!dialog.open)dialog.showModal();
    $("close-dialog").onclick=()=>{if(!busy)dialog.close();};
    $("edit-form").onsubmit=async event=>{
      event.preventDefault();
      if(!submit||busy)return;
      const button=$("form-submit");
      busy=true;button.disabled=true;
      $("form-error").textContent="";
      try {if(await submit(new FormData(event.target))!==false)dialog.close();}
      catch(error){$("form-error").textContent=error.message||String(error);}
      finally{busy=false;button.disabled=false;}
    };
  }
  dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
  function newProject() {
    modal("新建项目",field("项目名称","project"),"创建项目",async data=>{
      const name=data.get("project").trim();
      if(!name)throw new Error("请填写项目名称。");
      const p=L.project(name);
      await L.updateProject(db,p);
      projects=await L.listProjects(db);
      await enter(p.id);
      notify("项目已创建。");
    });
  }
  function newStation() {
    modal("增加工位",field("工位名称","station"),"添加工位",async data=>{
      const name=data.get("station").trim();
      if(!name)throw new Error("请填写工位名称。");
      const station=await L.addStation(db,projectId,name);
      projects=await L.listProjects(db);
      chooseStation(station.id);
    });
  }
  function edit(t,copy=false) {
    const draft=t&&!copy?structuredClone(t):L.trial(projectId,stationId);
    if(copy) {
      draft.title=t.title+" · 副本";
      draft.params={...t.params};
      draft.observation=t.observation;
      draft.decision=t.decision;
      draft.original=t.original;draft.marked=t.marked;draft.boxes=structuredClone(t.boxes);
    }
    const file=(key,label)=>'<label class="field"><span>'+label+'</span><input name="'+key+'" type="file" accept="image/jpeg,image/png,image/webp"></label>'+
      (draft[key]?'<label><input style="width:auto" type="checkbox" name="remove-'+key+'"> 移除 '+esc(draft[key].name)+'</label>':"");
    const sections=[
      ["打光设置",L.keys.slice(0,3)],["成像参数",L.keys.slice(3,10)],["试验工况",L.keys.slice(10)]
    ];
    const params=sections.map(([title,cols])=>'<fieldset class="grid"><legend>'+title+'</legend>'+cols.map(([key,label,items])=>field(label,key,draft.params[key],items?["",...items]:"text")).join("")+'</fieldset>').join("");
    modal(t&&!copy?"编辑试验":copy?"复制试验":"新增打光试验",'<div class="grid">'+field("方案名称","title",draft.title)+field("结论状态","state",draft.state,L.states)+'</div>'+params+
      '<fieldset class="stack"><legend>成像证据</legend>'+file("original","原图")+file("marked","已标注图片（可选）")+'<p class="dialog-hint">支持 JPEG、PNG、WebP，每张 20 MB 以内。更换标注所依据的图片会重置原框选标注。</p></fieldset>'+
      field("成像观察","observation",draft.observation,"textarea")+field("选型结论 / 理由","decision",draft.decision,"textarea")+
      (t&&!copy?'<div><button type="button" class="danger" id="remove-trial">删除这条试验</button></div>':""),
      "保存记录",async data=>{
        draft.title=data.get("title").trim();
        if(!draft.title)throw new Error("请填写方案名称。");
        draft.state=data.get("state");
        draft.observation=data.get("observation").trim();
        draft.decision=data.get("decision").trim();
        for(const [key] of L.keys)draft.params[key]=data.get(key).trim();
        const baseBefore=L.imageRef(draft);
        const originals=data.get("original"), marks=data.get("marked");
        const [original,marked]=await Promise.all([
          originals?.size?L.fileImage(originals):null,
          marks?.size?L.fileImage(marks):null
        ]);
        if(original||data.has("remove-original"))draft.original=original;
        if(marked||data.has("remove-marked"))draft.marked=marked;
        if(baseBefore!==L.imageRef(draft))draft.boxes=[];
        await persist(draft);
      });
    if($("remove-trial"))$("remove-trial").onclick=()=>modal("删除试验记录",
      '<p>将删除「'+esc(t.title)+'」及该记录的图片与标注。</p>',"确认删除",async()=>{
        await L.deleteTrial(db,t);trials=await L.listTrials(db,projectId);render();notify("试验记录已删除。");
      });
  }
  async function persist(draft) {
    const saved=await L.saveTrial(db,draft);
    trials=await L.listTrials(db,projectId);
    selection[0]=saved.id;
    render();notify("已保存试验记录。");
  }
  function download(blob,name) {
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;a.download=name;
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),20000);
  }
  const filename=(name,suffix)=>name.replace(/[<>:"/\\|?*\u0000-\u001f]/g,"_").slice(0,100)+suffix;
  function backupModal() {
    modal("备份与恢复",'<p>备份包含项目、工位、试验数据、照片和标注。恢复会创建独立副本。</p><div class="actions"><button type="button" id="export-backup" class="primary">导出 JSON 备份</button><button type="button" id="load-backup">选择备份文件</button></div>');
    $("export-backup").onclick=()=>run(async()=>{
      const {projects:stored,trials:entries}=await L.snapshot(db);
      const data=L.makeBackup(stored,entries);
      download(new Blob([JSON.stringify(data)],{type:"application/json"}),"vision-lighting-lab-"+data.created.slice(0,10)+".json");
      $("export-backup").textContent="已导出备份";
    });
    $("load-backup").onclick=()=>$("restore-file").click();
  }
  $("restore-file").onchange=e=>run(async()=>{
    const file=e.target.files[0];e.target.value="";
    if(!file)return;
    let data;
    try {data=JSON.parse(await file.text());} catch {}
    if(!L.validate(data)) {
      const message="备份格式不兼容或文件有缺损。";
      if(dialog.open)$("form-error").textContent=message;else notify(message);
      return;
    }
    modal("恢复备份",'<p>创建 '+data.projects.length+' 个项目副本，导入 '+data.trials.length+' 条试验，保留原有项目。</p>',"恢复为副本",async()=>{
      const copy=L.copyBackup(data);
      await L.insert(db,copy);
      projects=await L.listProjects(db);
      if(copy.projects.length)await enter(copy.projects[0].id);
      notify("已恢复 "+copy.trials.length+" 条试验。");
    });
  });
  function baseImage(data) {
    const image=new Image();
    image.src=data;
    return image.decode().then(()=>image);
  }
  function paint(canvas,image,boxes) {
    const ctx=canvas.getContext("2d"), w=canvas.width,h=canvas.height;
    ctx.drawImage(image,0,0,w,h);
    ctx.font="600 "+Math.max(14,Math.round(w/54))+"px Segoe UI, Microsoft YaHei, sans-serif";
    for(const box of boxes) {
      const x=box.x*w,y=box.y*h,bw=box.w*w,bh=box.h*h;
      ctx.strokeStyle="#68e0ae";ctx.lineWidth=Math.max(2,w/300);
      ctx.strokeRect(x,y,bw,bh);
      if(box.label) {
        const th=Math.max(20,w/38),label=box.label.slice(0,42);
        const tw=ctx.measureText(label).width+12;
        const lx=Math.max(0,Math.min(x,w-tw)),ly=y>=th?y-th:y;
        ctx.fillStyle="#153a31";ctx.fillRect(lx,ly,tw,th);
        ctx.fillStyle="#d3ffea";ctx.textBaseline="middle";ctx.fillText(label,lx+6,ly+th/2);
      }
    }
  }
  async function annotatedCanvas(t,canvas=document.createElement("canvas"),limit=1800) {
    const image=await baseImage(L.imageRef(t).data);
    const scale=Math.min(1,limit/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    paint(canvas,image,t.boxes);return canvas;
  }
  async function imageDownload(t,marked) {
    if(marked) {
      const canvas=await annotatedCanvas(t);
      const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("标注图无法导出。")),"image/png"));
      download(blob,filename(t.title,"-标注.png"));
    } else {
      const data=t.original.data;
      const type=data.slice(5,data.indexOf(";"));
      const raw=atob(data.split(",")[1]),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
      download(new Blob([bytes],{type}),t.original.name);
    }
  }
  async function annotate(t) {
    const draft=structuredClone(t);
    const image=await baseImage(L.imageRef(draft).data);
    modal("框选标注 · "+t.title,
      field("下一处标注说明","mark","")+'<div class="annotate-frame"><canvas id="mark-canvas" aria-label="待标注图片"></canvas></div><div class="actions"><button type="button" id="undo-box">撤销上一处</button><span class="dialog-hint" id="box-count"></span></div><p class="dialog-hint">在图上拖动框选位置。原图会原样保存。</p>',"保存标注",()=>persist(draft));
    const canvas=$("mark-canvas"), scale=Math.min(1,1100/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));
    canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    canvas.style.width="min(100%, calc(56vh * "+(canvas.width/canvas.height)+"))";
    let from=null,preview=null;
    const redraw=()=>{
      paint(canvas,image,preview?[...draft.boxes,preview]:draft.boxes);
      $("box-count").textContent=draft.boxes.length+" 处标注";
      $("undo-box").disabled=!draft.boxes.length;
    };
    const point=e=>{
      const r=canvas.getBoundingClientRect(), unit=v=>Math.max(0,Math.min(1,v));
      return {x:unit((e.clientX-r.left)/r.width),y:unit((e.clientY-r.top)/r.height)};
    };
    canvas.onpointerdown=e=>{
      if(e.button!==0)return;
      from=point(e);canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if(!from)return;
      const to=point(e);
      preview={x:Math.min(from.x,to.x),y:Math.min(from.y,to.y),w:Math.abs(to.x-from.x),h:Math.abs(to.y-from.y),label:$("edit-form").elements.mark.value.trim().slice(0,42)};
      redraw();
    };
    canvas.onpointerup=e=>{
      canvas.onpointermove(e);
      if(preview?.w>.008&&preview.h>.008)draft.boxes.push(preview);
      from=null;preview=null;redraw();
    };
    canvas.onpointercancel=()=>{from=null;preview=null;redraw();};
    $("undo-box").onclick=()=>{draft.boxes.pop();redraw();};
    redraw();
  }
  async function print(a,b,showAnnotation) {
    if(!a)return;
    const p=activeProject(),s=activeStation();
    const cards=showAnnotation?[[a,false,"原图"],[a,true,"标注图"]]:[a,b].filter(Boolean).map(t=>[t,false,t.title]);
    const images=await Promise.all(cards.map(async ([t,marked,label])=>{
      const image=marked?L.imageRef(t):t.original;
      if(!image)return '<figure><figcaption>'+esc(label)+' · 未附图</figcaption></figure>';
      const source=marked&&t.boxes.length?(await annotatedCanvas(t)).toDataURL("image/png"):image.data;
      return '<figure><img alt="" src="'+esc(source)+'"><figcaption>'+esc(label)+'</figcaption></figure>';
    }));
    const root=$("print-root");
    root.innerHTML='<h1>打光与选型对比记录</h1><p>'+esc(p.name+"　"+s.name+(p.demo?"　模拟资料":""))+'</p><div class="pair">'+images.join("")+'</div>'+table(a,b);
    await Promise.all(Array.from(root.querySelectorAll("img"),img=>img.decode()));
    const title=document.title;
    document.title=filename(p.name+"-"+s.name,"-打光对比");
    document.body.classList.add("printing");
    window.addEventListener("afterprint",()=>{document.body.classList.remove("printing");document.title=title;root.replaceChildren();},{once:true});
    window.print();
  }
  sidebar.addEventListener("click",e=>run(()=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.id==="new-project")newProject();
    if(b.id==="add-station")newStation();
    if(b.dataset.station)chooseStation(b.dataset.station);
  }));
  work.addEventListener("change",e=>{
    const side=e.target.dataset.side;
    if(side!==undefined) {
      const target=e.target.value,i=Number(side);
      if(selection[1-i]===target)selection[1-i]=selection[i];
      selection[i]=target;render();
      work.querySelector('[data-side="'+side+'"]')?.focus();
    } else if(e.target.id==="annotated-record"){selection[0]=e.target.value;render();$("annotated-record").focus();}
  });
  work.addEventListener("click",e=>run(async()=>{
    const b=e.target.closest("button");if(!b)return;
    const [a,c]=currentPair(records());
    if(b.id==="new-trial"||b.id==="first-trial")edit();
    if(b.id==="print")await print(a,mode==="compare"?c:null,mode==="annotate");
    if(b.id==="compare-mode"||b.id==="annotate-mode"){
      mode=b.id==="compare-mode"?"compare":"annotate";render();$(b.id).focus();
    }
    if(b.id==="draw")await annotate(a);
    if(b.dataset.edit)edit(trials.find(t=>t.id===b.dataset.edit));
    if(b.dataset.copy)edit(trials.find(t=>t.id===b.dataset.copy),true);
    if(b.dataset.show){selection[0]=b.dataset.show;render();work.querySelector('[data-show="'+b.dataset.show+'"]')?.focus();}
    if(b.dataset.downloadSide!==undefined) {
      const i=Number(b.dataset.downloadSide);
      await imageDownload(mode==="annotate"?a:i===0?a:c,mode==="annotate"&&i===1);
    }
  }));
  $("backup").onclick=()=>{if(db)backupModal();};
  run(async()=>{
    try {
      db=await L.open();
      projects=await L.listProjects(db);
      if(!projects.length){
        await L.insert(db,L.sample(),true);
        projects=await L.listProjects(db);
      }
      const stored=pref.read();
      const p=projects.find(x=>x.id===stored.projectId)||projects[0];
      await enter(p.id,stored.stationId);
    } catch(error) {
      work.innerHTML='<section class="empty"><h2>无法打开浏览器存储</h2><p>请在常规浏览器窗口中打开此网页。</p></section>';
      throw error;
    }
  });
})();
