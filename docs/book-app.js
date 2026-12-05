"use strict";

(()=>{
  const B=Book,R=BookReport,h=Drawing.esc;
  const el=id=>document.getElementById(id);
  const app=el("app"),dialog=el("dialog");
  let db,p=null,items=[],legacy=[],itemId="",preview=null,busy=false,toastTimer,saveTimer;
  let pending=false,saving=null,failure=null;
  const tasks=new Set();
  const item=()=>p?.items.find(t=>t.id===itemId);
  const status=text=>el("save-status").textContent=text;
  const date=text=>new Date(text).toLocaleDateString("zh-CN");
  const filename=(p,suffix)=>R.filename(p)+suffix;
  const listItems=async()=>{items=(await B.list(db)).sort((a,b)=>b.updated.localeCompare(a.updated));};
  function toast(message){
    const box=el("toast");box.textContent=message;box.hidden=false;
    clearTimeout(toastTimer);toastTimer=setTimeout(()=>box.hidden=true,4000);
  }
  const run=async fn=>{try{await fn();}catch(e){if(dialog.open&&el("error"))el("error").textContent=e.message;else toast(e.message||String(e));}};
  const bind=(selector,event,fn)=>document.querySelector(selector)?.addEventListener(event,e=>run(()=>fn(e)));
  function autosave(){
    pending=true;
    if(failure)return;
    status("正在保存…");clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>run(flush),250);
  }
  async function flush(){
    clearTimeout(saveTimer);
    if(saving)await saving;
    if(failure)throw failure;
    if(!pending||!p)return;
    const original=p,payload=structuredClone(p);
    pending=false;
    saving=(async()=>{
      try{
        const saved=await B.save(db,payload);
        original.revision=saved.revision;original.updated=saved.updated;
        status("已保存");
      }catch(e){
        pending=true;failure=e;status("保存失败");throw e;
      }finally{saving=null;}
    })();
    await saving;
    if(pending)await flush();
  }
  async function settle(){
    await Promise.all([...tasks]);await flush();
  }
  function modal(title,body,action,submit,className=""){
    dialog.className=className;
    dialog.innerHTML='<form id="edit-dialog"><header class="dialog-head"><h2 id="dialog-title">'+h(title)+'</h2><button id="close-dialog" type="button">关闭</button></header>'+
      '<div class="dialog-body stack">'+body+'<p id="error" class="error" role="status"></p></div>'+
      (submit?'<footer class="dialog-actions"><button id="confirm-dialog" class="primary" type="submit">'+h(action)+'</button></footer>':'')+'</form>';
    if(!dialog.open)dialog.showModal();
    el("close-dialog").onclick=()=>{if(!busy)dialog.close();};
    el("edit-dialog").onsubmit=e=>{
      e.preventDefault();
      if(!submit||busy)return;
      run(async()=>{
        const button=el("confirm-dialog");
        el("error").textContent="";
        busy=true;button.disabled=true;
        try {if(await submit(new FormData(e.target))!==false)dialog.close();}
        finally{busy=false;button.disabled=false;}
      });
    };
  }
  dialog.addEventListener("cancel",e=>{if(busy)e.preventDefault();});
  function input(name,label,value="",style="input",placeholder=""){
    const common=' name="'+name+'" placeholder="'+h(placeholder)+'"';
    const tag=style==="textarea"?'<textarea'+common+'>'+h(value)+'</textarea>':'<input'+common+' value="'+h(value)+'">';
    return '<label class="field"><span>'+h(label)+'</span>'+tag+'</label>';
  }
  function select(name,label,current,list){
    return '<label class="field"><span>'+h(label)+'</span><select name="'+name+'">'+list.map(value=>'<option'+(value===current?" selected":"")+'>'+h(value)+'</option>').join("")+'</select></label>';
  }
  const panel=(title,body)=>'<section class="panel"><h2>'+h(title)+'</h2>'+body+'</section>';
  function media(key,title,asset,hint){
    const mediaLabel=asset?'<img alt="'+h(title)+'" src="'+h(asset.data)+'">':'<span>'+h(hint)+'</span>';
    const name='<strong>'+h(title)+'</strong>';
    const heading=key==="overview"?'<div class="media-heading">'+name+'<button id="open-overview-canvas" class="primary" type="button">'+
      (p.overviewCanvas?.nodes.length?"编辑总览图":"绘制总览图")+'</button></div>':name;
    const upload=key==="overview"?(asset?"上传图片替换":"上传图片"):(asset?"更换图片":"选择图片");
    return '<div class="media-field">'+heading+'<label class="image-input">'+mediaLabel+'<span class="image-action">'+upload+'</span><input type="file" data-image="'+key+'" aria-label="'+h(title)+'" accept="image/jpeg,image/png,image/webp"></label>'+
      (asset?'<div class="media-footer"><span>'+h(asset.name)+'</span><button type="button" class="text" data-clear-image="'+key+'">移除</button></div>':"")+
      (key==="setup"?'<div class="actions"><button id="open-optical-sketch" type="button">'+(item().opticalLayout?"调整示意图参数":"参数生成示意图")+'</button></div>':"")+'</div>';
  }
  function paintLibrary(){
    p=null;itemId="";preview=null;status("");
    document.body.classList.remove("preview-active");
    const rows=items.map(project=>'<tr><td><button type="button" class="text project-entry" data-project="'+h(project.id)+'">'+h(project.title)+'</button>'+(project.demo?' <span class="badge">模拟样例</span>':'')+'</td><td>'+h(project.customer||"待填写")+'</td><td>'+project.items.length+'</td><td>'+h(date(project.updated))+'</td></tr>').join("");
    app.innerHTML='<section class="library"><header class="library-head"><div><p class="eyebrow">项目工作区</p><h1>视觉方案库</h1><p class="muted">按项目组织视觉检测项，编制客户方案。</p></div>'+
      '<div class="actions"><button id="demo">打开模拟样例</button><button class="primary" id="create">新建项目</button></div></header>'+
      '<div class="table-wrap"><table><thead><tr><th>项目</th><th>客户</th><th>视觉项</th><th>更新日期</th></tr></thead><tbody>'+(rows||'<tr><td colspan="4" class="table-empty">新建项目，或先打开多工位模拟样例。</td></tr>')+'</tbody></table></div>'+
      '<nav class="history-links" aria-label="历史项目"><a href="./legacy.html">打开旧版方案</a>'+(legacy.length?'<button id="convert" class="text">从旧方案创建副本</button>':"")+'</nav></section>';
  }
  async function home(){
    await settle();await listItems();paintLibrary();
  }
  async function openProject(id){
    await settle();
    const selected=await B.load(db,id);
    if(!selected)throw new Error("未找到项目。");
    p=selected;itemId="";preview=null;pending=false;failure=null;
    renderEditor();status("已保存");
  }
  async function createProject(record){
    const saved=await B.save(db,record);
    await openProject(saved.id);
  }
  function updateProjectTitle(){
    el("project-heading").textContent=p.title;
  }
  function renderEditor(refocus="",appendix=false){
    document.body.classList.remove("preview-active");
    const t=item();
    const tab=(label,id)=>'<button type="button" data-item="'+h(id)+'"'+(itemId===id?' aria-current="page"':"")+'>'+h(label)+'</button>';
    app.innerHTML='<section class="editor"><header class="project-bar"><div><button id="go-library" class="text" type="button">项目库</button>'+
      '<h1 id="project-heading">'+h(p.title)+'</h1>'+(p.demo?'<span class="badge">模拟样例</span>':"")+'</div>'+
      '<div class="actions"><button id="add-item">添加视觉项</button><button class="primary" id="preview">预览客户方案</button></div></header>'+
      '<div class="workspace"><aside class="item-nav"><nav aria-label="项目章节">'+tab("项目总览","")+'<div class="nav-caption">视觉检测项</div>'+
      p.items.map(x=>tab(x.name,x.id)).join("")+'</nav></aside><article id="editor-fields" class="sheet-editor">'+(t?itemHTML(t,appendix):overviewHTML())+'</article></div></section>';
    if(refocus)el(refocus)?.focus();
  }
  function stationTable(){
    if(!p.items.length)return '<p class="muted">先添加一个视觉项，工位和方案可以稍后补齐。</p><button class="primary" id="first-item">添加第一个视觉项</button>';
    const groups=Array.from(B.stations(p.items),([station,items])=>{
      const rows=items.map(t=>{
        const purpose=t.goal.trim()||t.criteria.trim()||t.type;
        const hardware=t.hardware.filter(r=>r.spec.trim()).map(r=>r.spec.trim()).join(" · ");
        const plan=B.linkedOptics(t)?.summary||t.imaging.trim()||hardware;
        const next=t.nextStep.trim();
        return '<tr class="station-item"><th scope="row"><button type="button" class="text station-entry" data-item="'+h(t.id)+'">'+h(t.name)+'</button>'+
          '<p class="muted station-detail">'+h(purpose)+'</p></th>'+
          '<td><span class="station-label" aria-hidden="true">当前方案</span><p class="station-plan'+(plan?'':' muted')+'">'+h(plan||"待拟定")+'</p></td>'+
          '<td><span class="station-label" aria-hidden="true">下一步</span><p'+(next?'':' class="muted"')+'>'+h(next||"尚未填写")+'</p></td></tr>';
      }).join("");
      return '<tbody><tr class="station-heading"><th colspan="3" scope="rowgroup">'+h(station||"待定工位")+'</th></tr>'+rows+'</tbody>';
    }).join("");
    return '<table class="station-table" aria-label="工位总览"><thead><tr><th scope="col">视觉检测项</th><th scope="col">当前方案</th><th scope="col">下一步</th></tr></thead>'+groups+'</table>';
  }
  function overviewHTML(){
    return panel("工位总览",stationTable())+
      panel("项目信息",'<div class="grid">'+input("title","项目名称",p.title)+input("customer","客户",p.customer)+'</div>'+
      input("goal","项目目标",p.goal,"textarea","这条产线或设备需要完成哪些视觉任务？")+
      media("overview","设备或工位总览图",OverviewCanvas.image(p),"可以先画设备和工位布置，也可以上传布局图。"));
  }
  function editOverview(){
    const project=p,groups=B.stations(project.items);
    const draft=project.overviewCanvas?structuredClone(project.overviewCanvas):OverviewCanvas.empty();
    if(!project.overviewCanvas)OverviewCanvas.addStations(draft,groups);
    modal("绘制设备或工位总览图",'<div id="overview-editor" class="overview-editor"></div>',"应用为总览图",async()=>{
      if(!draft.nodes.length||!OverviewCanvas.valid(draft))throw new Error("请添加有效的画布元素。");
      project.overviewCanvas=draft;project.useOverviewCanvas=true;
      autosave();await flush();renderEditor();
    },"overview-dialog");
    OverviewEditor.mount(el("overview-editor"),draft,project.items,groups,el("confirm-dialog"));
    dialog.addEventListener("close",()=>el("open-overview-canvas")?.focus(),{once:true});
  }
  function itemHTML(t,appendix){
    const optics=B.linkedOptics(t);
    const manualImaging='<div class="grid">'+input("imaging","安装与打光说明",t.imaging,"textarea","相机从哪里拍，光怎么打？")+
      input("parameters","视野、工作距离等关键参数",t.parameters,"textarea","只填与此视觉项相关的参数")+'</div>';
    const imaging=optics?
      '<div class="linked-optics"><strong>随安装示意图同步</strong><p id="linked-optical-text">'+h(optics.text)+'</p></div>'+
      '<details class="manual-imaging"'+(t.includeImagingNotes?' open':'')+'><summary>手填成像说明</summary><div class="stack appendix-content">'+manualImaging+
      '<label class="include-imaging"><input type="checkbox" name="includeImagingNotes"'+(t.includeImagingNotes?' checked':'')+'>作为补充说明写入客户方案</label></div></details>':
      manualImaging;
    const cols=[["device","设备"],["spec","型号 / 规格"],["reason","选型理由"]];
    const hardware='<div class="table-wrap"><table class="entry-table"><thead><tr>'+cols.map(([,label])=>'<th>'+label+'</th>').join("")+'<th>操作</th></tr></thead><tbody>'+
      t.hardware.map((r,i)=>'<tr>'+cols.map(([key,label])=>'<td><textarea rows="2" data-row="'+i+'" data-column="'+key+'" aria-label="'+label+" "+(i+1)+'">'+h(r[key])+'</textarea></td>').join("")+'<td><button class="text" data-remove-row="'+i+'" aria-label="移除第 '+(i+1)+' 行">移除</button></td></tr>').join("")+'</tbody></table></div><button class="text" id="add-hardware">添加设备行</button>';
    return '<div class="editor-title"><h2>'+h(t.name)+'</h2><div class="actions"><button id="copy-item">复制此项</button><button class="text danger" id="remove-item">删除视觉项</button></div></div>'+
      '<div class="item-next">'+input("nextStep","下一步（内部）",t.nextStep,"input","例：等客户提供缺陷样件，再安排试拍")+'</div>'+
      panel("检测目标",'<div class="grid">'+input("name","视觉项名称",t.name)+input("station","设备 / 工位",t.station)+select("type","检测类型",t.type,B.types)+'</div>'+
      '<div class="grid">'+input("goal","检测对象和判定范围",t.goal,"textarea","例：检查盖板四处螺丝是否漏装")+input("criteria","关键指标",t.criteria,"textarea","例：任一螺丝缺失即判 NG")+'</div>'+
      media("target","产品标注图",t.target,"用图片圈出被检测部位"))+
      panel("成像方案",'<div class="grid media-pair">'+media("setup","安装示意图",t.setup,"标出相机、光源与工件位置")+media("effect","成像效果图",t.effect,"可用实拍图展示关键特征")+'</div>'+
      imaging+
      select("captureState","成像图来源",t.captureState,B.captureStates)+(t.effect?'':'<p class="muted hint">成像效果待实拍验证。</p>'))+
      panel("硬件选型",hardware)+
      panel("基础实施",input("steps","实施流程",t.steps,"input","工件到位 → 拍照 → 判定 → 输出结果")+
      '<div class="grid">'+input("conditions","安装与样件条件",t.conditions,"textarea","例：预留光源调整空间，提供合格与缺陷样")+input("validation","现场如何验证",t.validation,"textarea","例：逐类样件试拍，记录误检与漏检")+'</div>')+
      '<details class="panel engineering"'+(appendix?" open":"")+'><summary>工程附件'+(t.files.length?"（"+t.files.length+"）":"")+'</summary><div class="stack appendix-content">'+
      input("appendix","计算过程与打光记录",t.appendix,"textarea")+
      '<div class="actions"><a href="./lighting/" target="_blank" rel="noopener">打开打光记录</a></div>'+
      '<label class="field"><span>添加图片或 PDF</span><input id="appendix-file" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple></label>'+
      (t.files.length?'<ul class="files">'+t.files.map((f,i)=>'<li><button class="text" data-download="'+i+'">'+h(f.name)+'</button><button class="text" data-remove-file="'+i+'">移除</button></li>').join("")+'</ul>':"")+'</div></details>';
  }
  function opticalSketch(t){
    const sketch=OpticalSketch;
    const settings=t.opticalLayout||sketch.defaults;
    const measure=(key,label,min=.01)=>'<label class="field"><span>'+label+'（mm）</span><input name="'+key+'" type="number" inputmode="decimal" min="'+min+'" max="100000" step="any" value="'+(settings[key]??"")+'"></label>';
    modal("参数生成安装示意图",
      '<p class="muted hint">填写检测区域和预计安装条件。'+(t.opticalLayout?"参数随当前视觉项保存。":"初始尺寸为示例，可直接调整。")+'</p>'+
      '<div class="optical-workspace"><div class="stack optical-panel"><div class="optical-fields">'+measure("width","检测区域宽")+measure("height","检测区域高")+measure("margin","每侧预留余量",0)+measure("distance","预计工作距离")+
      select("direction","相机方向",settings.direction,sketch.directions)+select("light","光源布置",settings.light,sketch.lights)+'</div>'+
      '<div id="optical-light-height">'+measure("lightHeight","光源安装高度",0)+
      '<p id="optical-light-height-hint" class="muted hint">选填。以出光面中心到检测面的垂直距离计，背光在检测面背侧量取。</p></div>'+
      select("basis","尺寸与工作距离",settings.basis??sketch.defaults.basis,sketch.bases)+
      '<details class="optical-details"'+(settings.sensorWidth!==null||settings.sensorHeight!==null||settings.focal!==null?' open':'')+'><summary>镜头视野估算（选填）</summary>'+
      '<div class="optical-fields optical-lens">'+measure("sensorWidth","有效靶面宽")+measure("sensorHeight","有效靶面高")+measure("focal","镜头焦距")+'</div>'+
      '<p class="muted hint">三项齐全时按普通定焦镜头近似估算视野。</p></details></div>'+
      '<div class="stack optical-panel"><div class="optical-view" tabindex="0" aria-label="安装示意图预览"><canvas id="optical-sketch" role="img" aria-label="相机、光源与检测区域的安装布局"></canvas></div>'+
      '<p id="optical-summary" class="hint" role="status"></p></div></div>'+
      '<p class="muted hint">应用后，图和客户正文一起更新。'+(t.setup&&t.setup.kind!=="schematic"?"当前安装图将被替换。":"")+'</p>',
      "用作安装示意图",async form=>{
        const next=sketch.fromForm(form);
        if(!sketch.valid(next))throw new Error("请检查检测区域、余量、工作距离和选填尺寸。");
        const canvas=el("optical-sketch");
        sketch.render(canvas,next);
        t.setup={name:"参数生成安装示意图.png",data:canvas.toDataURL("image/png"),kind:"schematic"};
        t.opticalLayout=next;
        autosave();await flush();renderEditor();
      },"optical-dialog");
    const form=el("edit-dialog"),summary=el("optical-summary"),button=el("confirm-dialog");
    const lightHeight=form.elements.namedItem("lightHeight");
    lightHeight.setAttribute("aria-describedby","optical-light-height-hint");
    const refresh=()=>{
      const hasLight=form.elements.namedItem("light").value!==sketch.lights[0];
      el("optical-light-height").hidden=!hasLight;
      lightHeight.disabled=!hasLight;
      const next=sketch.fromForm(new FormData(form)),result=sketch.calculate(next);
      const validHeight=!hasLight||lightHeight.validity.valid;
      button.disabled=!result||!validHeight;
      sketch.render(el("optical-sketch"),next);
      summary.classList.toggle("optical-warning",!validHeight||result?.covers===false);
      summary.textContent=!validHeight?"光源安装高度可留空，填写时请输入有效的非负尺寸。":result?
        ["目标视野 "+sketch.dims(result.target),sketch.lightHeightLabel(next),
          result.estimate?"估算视野 "+sketch.dims(result.estimate)+(result.covers?"（估算覆盖目标）":"（估算视野不足，请复核选型）"):
            "待填写镜头估算参数"].filter(Boolean).join("　·　"):
        "请检查检测区域、余量、工作距离和选填尺寸。";
    };
    form.addEventListener("input",refresh);
    dialog.addEventListener("close",()=>el("open-optical-sketch")?.focus(),{once:true});
    refresh();
  }
  function newItem(){
    modal("添加视觉检测项",'<div class="stack">'+input("name","视觉项名称","","input","例：螺丝漏装检测")+input("station","设备 / 工位","","input","例：装配上料位")+select("type","检测类型",B.types[0],B.types)+'</div>',"添加",async form=>{
      const name=form.get("name").trim();
      if(!name)throw new Error("请填写视觉项名称。");
      const t=B.item(name,form.get("type"));
      t.station=form.get("station").trim();
      p.items.push(t);itemId=t.id;autosave();renderEditor();
    });
  }
  function newProject(){
    modal("新建项目",input("title","项目名称")+input("customer","客户"),"创建项目",async form=>{
      const name=form.get("title").trim();
      if(!name)throw new Error("请填写项目名称。");
      const next=B.project(name);next.customer=form.get("customer").trim();
      await createProject(next);
    });
  }
  function convert(){
    const options=legacy.map(old=>'<option value="'+h(old.id)+'">'+h(old.title)+'</option>').join("");
    modal("从旧方案创建副本",'<label class="field"><span>旧版方案</span><select name="old">'+options+'</select></label>'+
      '<p class="muted">可复用目标、指标、硬件和工程图片。转换后可按实际设备或工位拆分视觉项。</p>',"创建方案册副本",async form=>{
      const source=legacy.find(t=>t.id===form.get("old"));
      if(!source)throw new Error("未找到旧方案。");
      await createProject(B.fromLegacy(source));
    });
  }
  function showPreview(){
    preview=R.plan(p);
    document.body.classList.add("preview-active");
    app.innerHTML='<div class="preview"><header class="preview-bar"><button id="edit-back">返回编辑</button><nav aria-label="客户版目录"><a href="#sheet-overview">项目总览</a>'+
      preview.groups.slice(1).map(group=>'<a href="#sheet-'+group.number+'">'+h(group.title)+'</a>').join("")+'</nav>'+
      '<div class="actions"><button id="word">导出 Word</button><button id="pdf" class="primary">打印 / 保存 PDF</button></div></header>'+R.html(preview)+'</div>';
    window.scrollTo(0,0);
  }
  async function downloadWord(button){
    button.disabled=true;button.textContent="正在生成…";
    try{
      const plan=preview;
      Documents.download(await R.word(plan),R.filename(plan)+".docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document");
      toast("Word 已生成。");
    }finally{button.disabled=false;button.textContent="导出 Word";}
  }
  async function print(){
    await Promise.all(Array.from(app.querySelectorAll(".handout img"),img=>img.decode()));
    R.print(preview);
  }
  function backup(){
    modal("备份与恢复",'<div class="actions"><button type="button" class="primary" id="export-backup">导出 JSON</button><button type="button" id="import-backup">恢复 JSON</button></div><p class="muted">包含方案册、配图与工程附件。恢复会创建项目副本。</p>');
    bind("#export-backup","click",async()=>{
      await Promise.all([...tasks]);
      try{await flush();}catch{}
      const saved=await B.list(db);
      const state=p?[...saved.filter(x=>x.id!==p.id),structuredClone(p)]:saved;
      Documents.download(JSON.stringify(B.backup(state)),"vision-client-book-"+new Date().toISOString().slice(0,10)+".json","application/json;charset=utf-8");
      el("export-backup").textContent="已导出备份";
    });
    bind("#import-backup","click",()=>el("backup-file").click());
  }
  async function restore(file){
    if(!file)return;
    let data;
    try{data=JSON.parse(await file.text());}catch{throw new Error("备份文件不是有效的 JSON。");}
    const projects=B.validate(data)?data.projects:Studio.validate(data)?data.projects.map(B.fromLegacy):null;
    if(!projects)throw new Error("备份格式不兼容，或文件有缺损。");
    if(!projects.length)throw new Error("备份中没有项目。");
    modal("恢复项目","<p>导入 "+projects.length+" 个项目副本。现有记录会保留。</p>","恢复为副本",async()=>{
      await settle();
      const [id]=await B.restore(db,projects);
      await openProject(id);
      toast("已恢复 "+projects.length+" 个项目。");
    });
  }
  const isImage=file=>["image/jpeg","image/png","image/webp"].includes(file.type);
  async function readMedia(file,allowPdf){
    if(file.size>20*1024*1024||(!isImage(file)&&!(allowPdf&&file.type==="application/pdf")))throw new Error("请选择 20 MB 以内的 JPEG、PNG、WebP"+(allowPdf?" 或 PDF":"")+" 文件。");
    const source=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result);
      reader.onerror=()=>reject(new Error("文件无法读取。"));
      reader.readAsDataURL(file);
    });
    if(!isImage(file)){
      if(await file.slice(0,5).text()!=="%PDF-")throw new Error("附件不是有效的 PDF。");
      return {name:file.name,data:source};
    }
    const image=new Image();image.src=source;
    try{await image.decode();}catch{throw new Error("无法打开图片，请换一张可正常显示的图。");}
    const scale=Math.min(1,1800/Math.max(image.naturalWidth,image.naturalHeight));
    if(scale===1&&file.size<2*1024*1024)return {name:file.name,data:source};
    const canvas=document.createElement("canvas");
    canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
    const ctx=canvas.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(image,0,0,canvas.width,canvas.height);
    return {name:file.name.replace(/\.[^.]+$/,"")+".jpg",data:canvas.toDataURL("image/jpeg",.88)};
  }
  async function addFiles(input,owner,key){
    const files=[...input.files];input.value="";
    if(!files.length)return;
    const job=(async()=>{
      const media=await Promise.all(files.map(f=>readMedia(f,key==="files")));
      if(key==="files")owner.files.push(...media);
      else owner[key]=media[0];
      if(key==="overview")owner.useOverviewCanvas=false;
      autosave();renderEditor("",key==="files");
    })();
    tasks.add(job);
    try{await job;}finally{tasks.delete(job);}
  }
  function downloadAsset(asset){
    const comma=asset.data.indexOf(",");
    const bytes=Uint8Array.from(atob(asset.data.slice(comma+1)),c=>c.charCodeAt(0));
    Documents.download(new Blob([bytes],{type:asset.data.slice(5,asset.data.indexOf(";"))}),asset.name);
  }
  app.addEventListener("input",e=>{
    const target=e.target;
    if(!p||preview||!target.closest("#editor-fields")||target.type==="file")return;
    const t=item(),key=target.name;
    if(target.dataset.row!==undefined)t.hardware[Number(target.dataset.row)][target.dataset.column]=target.value;
    else if(key&&key in (t||p)){
      if((key==="title"||key==="name")&&!target.value.trim())return;
      (t||p)[key]=target.type==="checkbox"?target.checked:target.value;
      if(key==="title")updateProjectTitle();
      if(key==="name"){
        const nav=app.querySelector(".item-nav [aria-current=page]");if(nav)nav.textContent=t.name;
        app.querySelector(".editor-title h2").textContent=t.name;
      }
    }else return;
    autosave();
  });
  app.addEventListener("change",e=>run(async()=>{
    const target=e.target,t=item();
    if(target.dataset.image)await addFiles(target,t||p,target.dataset.image);
    if(target.id==="appendix-file")await addFiles(target,t,"files");
  }));
  app.addEventListener("click",e=>run(async()=>{
    const button=e.target.closest("button");
    if(!button)return;
    const d=button.dataset,t=item();
    if(d.project){await openProject(d.project);return;}
    if(d.item!==undefined){
      await settle();itemId=d.item;renderEditor();
      app.querySelector(".item-nav [aria-current=page]")?.focus();
      window.scrollTo(0,0);
      return;
    }
    if(d.clearImage){
      await settle();
      if(d.clearImage==="overview"&&p.useOverviewCanvas)p.useOverviewCanvas=false;
      else (t||p)[d.clearImage]=null;
      autosave();renderEditor();return;
    }
    if(d.removeRow!==undefined){t.hardware.splice(Number(d.removeRow),1);autosave();renderEditor();return;}
    if(d.download!==undefined){downloadAsset(t.files[Number(d.download)]);return;}
    if(d.removeFile!==undefined){t.files.splice(Number(d.removeFile),1);autosave();renderEditor("",true);return;}
    switch(button.id){
      case "create":newProject();break;
      case "convert":convert();break;
      case "demo":{
        const last=items.find(x=>x.demo&&x.title==="精密盖板装配线"&&!x.legacyId);
        if(last)await openProject(last.id);else await createProject(BookDemo.create());
        break;
      }
      case "go-library":await home();break;
      case "add-item":case "first-item":await settle();newItem();break;
      case "open-overview-canvas":await settle();editOverview();break;
      case "open-optical-sketch":await settle();opticalSketch(t);break;
      case "add-hardware":t.hardware.push(B.row(""));autosave();renderEditor();break;
      case "copy-item":{
        await settle();const copy=B.copyItem(t);
        p.items.splice(p.items.indexOf(t)+1,0,copy);
        itemId=copy.id;autosave();renderEditor();break;
      }
      case "remove-item":
        modal("删除视觉项","<p>从当前方案移除「"+h(t.name)+"」及此项的配图。</p>","确认删除",async()=>{
          await settle();
          p.items=p.items.filter(x=>x.id!==t.id);
          for(const node of p.overviewCanvas?.nodes||[])node.itemIds=node.itemIds.filter(key=>key!==t.id);
          itemId="";autosave();renderEditor();
        });
        break;
      case "preview":await settle();showPreview();break;
      case "edit-back":preview=null;renderEditor("preview");window.scrollTo(0,0);break;
      case "word":await downloadWord(button);break;
      case "pdf":await print();break;
    }
  }));
  el("home").onclick=()=>run(home);
  el("backup").onclick=()=>run(backup);
  el("backup-file").onchange=e=>{const file=e.target.files[0];e.target.value="";run(()=>restore(file));};
  window.addEventListener("beforeunload",e=>{if(pending||saving||tasks.size){e.preventDefault();e.returnValue="";}});
  document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="hidden"&&pending&&!failure)run(flush);});
  run(async()=>{
    try{
      db=await B.open();await listItems();paintLibrary();
    }catch(e){
      app.innerHTML='<section class="library"><h1>无法打开方案库</h1><p>请在常规浏览器窗口打开此网站，并确认浏览器允许保存数据。</p></section>';
      throw e;
    }
    let old;
    try{old=await Studio.open();legacy=await Studio.getAll(old);if(!p)paintLibrary();}catch{}finally{old?.close();}
  });
})();
