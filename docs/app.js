"use strict";

(() => {
  const S=Studio,D=Documents,h=Drawing.esc;
  const $=id=>document.getElementById(id);
  const app=$("app"), dialog=$("dialog"), stage=$("meeting");
  let db, projects=[], project=null, snapshot=null, chapter=0, selectedNode="", slide=-1, notesOpen=false;
  let pending=false, saveTimer=0, saving=null, failure=null, toastTimer=0;
  let filters={customer:"",title:"",type:"",date:""};
  const on=(el,event,fn,options)=>el?.addEventListener(event,fn,options);
  const click=(id,fn)=>on($(id),"click",()=>perform(fn));
  const perform=async fn=>{try{await fn();}catch(error){message(error.message||String(error));}};
  const message=value=>{
    $("notice").textContent=value;
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>$("notice").textContent="",5500);
  };
  const setStatus=value=>$("save-state").textContent=value;
  const displayDate=value=>new Date(value).toLocaleDateString("zh-CN");
  const options=(list,current)=>list.map(value=>'<option'+(value===current?' selected':"")+'>'+h(value)+'</option>').join("");
  const field=(label,value,id,kind="text")=>'<label class="field"><span>'+h(label)+'</span>'+control(value,id,kind,label)+'</label>';
  const control=(value,id,kind="text",label="")=>{
    const attrs=' id="'+id+'" aria-label="'+h(label)+'"';
    if(Array.isArray(kind)) return '<select'+attrs+'>'+options(kind,value)+'</select>';
    if(kind==="textarea") return '<textarea'+attrs+'>'+h(value)+'</textarea>';
    return '<input'+attrs+' type="'+kind+'" value="'+h(value)+'">';
  };
  const bind=(id,fn,event="input")=>on($(id),event,e=>fn(e.target.value));
  const bindSave=(id,fn,event="input")=>bind(id,value=>{fn(value);dirty();},event);
  function dirty() {
    if (!project||snapshot) return;
    pending=true;
    if(failure)return;
    setStatus("正在保存…");
    clearTimeout(saveTimer);
    saveTimer=setTimeout(()=>flush().catch(error=>message(error.message)),220);
  }
  async function flush() {
    clearTimeout(saveTimer);
    if(saving) await saving;
    if(failure) throw failure;
    if(!pending||!project)return;
    const current=project;
    pending=false;
    const payload=S.clone(current);
    saving=(async()=>{
      try {
        const result=await S.save(db,payload,payload.revision);
        current.revision=result.revision;
        current.updated=result.updated;
        const entry=projects.findIndex(p=>p.id===current.id);
        if(entry<0)projects.push(result);
        else projects[entry]=result;
        setStatus("已保存到此浏览器");
      } catch(error) {
        pending=true;
        failure=error;
        setStatus("保存失败 · 请备份 JSON");
        throw error;
      } finally {saving=null;}
    })();
    await saving;
    if(pending) await flush();
  }
  function modal(title,body,actionLabel,fn) {
    dialog.classList.remove("wide-dialog");
    dialog.innerHTML='<h2>'+h(title)+'</h2><form id="modal-form">'+body+'<div class="row-actions"><button type="button" id="cancel-modal">'+(fn?"取消":"关闭")+'</button>'+(fn?'<button class="primary" type="submit">'+h(actionLabel)+'</button>':"")+'</div></form>';
    if(!dialog.open)dialog.showModal();
    click("cancel-modal",()=>dialog.close());
    on($("modal-form"),"submit",event=>{
      event.preventDefault();
      if(fn) perform(async()=>{const result=await fn(new FormData(event.target));if(result!==false)dialog.close();});
    });
  }
  const badge=p=>'<span class="status">'+h(p.status)+'</span>'+(p.demo?' <span class="status demo">模拟样例</span>':"");
  function listRows() {
    const dateKey=date=>new Date(date).toLocaleDateString("sv-SE");
    const contains=(value,query)=>value.toLowerCase().includes(query.trim().toLowerCase());
    const filtered=projects.filter(p=>contains(p.customer,filters.customer)&&contains(p.title,filters.title)&&(!filters.type||p.type===filters.type)&&(!filters.date||dateKey(p.updated)===filters.date)).sort((a,b)=>b.updated.localeCompare(a.updated));
    $("list-count").textContent=filtered.length+" 个方案";
    $("rows").innerHTML=filtered.length?filtered.map(p=>'<tr><td><button class="text open-project" data-id="'+h(p.id)+'">'+h(p.title)+'</button></td><td>'+h(p.customer||"待确认")+'</td><td>'+h(p.type)+'</td><td>'+badge(p)+'</td><td>'+displayDate(p.updated)+'</td><td><div class="row-actions"><button class="copy-project" data-id="'+h(p.id)+'">复制</button>'+(p.status==="草稿"?'<button class="danger delete-project" data-id="'+h(p.id)+'">删除草稿</button>':"")+'</div></td></tr>').join(""):'<tr><td colspan="6" class="library-empty muted">暂无匹配方案。新建技术方案，或载入模拟双相机项目。</td></tr>';
    $("rows").querySelectorAll(".open-project").forEach(b=>on(b,"click",()=>perform(()=>openProject(b.dataset.id))));
    $("rows").querySelectorAll(".copy-project").forEach(b=>on(b,"click",()=>perform(async()=>{const source=await S.getOne(db,b.dataset.id);if(!source)throw new Error("方案已移除。");copyProject(source);})));
    $("rows").querySelectorAll(".delete-project").forEach(b=>on(b,"click",()=>{
      const p=projects.find(item=>item.id===b.dataset.id);
      modal("删除草稿",'<p>'+h(p.title)+'及其历史版本将从本浏览器删除。</p>',"删除草稿",async()=>{
        await S.remove(db,p.id,p.revision);
        projects=await S.getAll(db);
        listRows();
        message("草稿已删除。");
      });
    }));
  }
  function library() {
    project=null;snapshot=null;
    setStatus("数据保存在此浏览器");
    app.innerHTML='<section class="library"><div class="library-head"><div><div class="overline">方案工作区</div><h1>我的技术方案库</h1><p class="muted">按客户与方案类型查找项目，继续设计或复用历史方案。</p></div><div class="row-actions"><button id="load-demo">载入模拟项目</button><button class="primary" id="new-project">新建技术方案</button></div></div><div class="filters">'+field("客户",filters.customer,"filter-customer")+field("项目",filters.title,"filter-title")+'<label class="field"><span>方案类型</span><select id="filter-type"><option value="">全部类型</option>'+options(["自定义",...S.templateNames],filters.type)+'</select></label>'+field("更新日期",filters.date,"filter-date","date")+'</div><p id="list-count" class="muted"></p><div class="table-wrap"><table><thead><tr>'+["项目","客户","方案类型","状态","更新日期","操作"].map(i=>'<th scope="col">'+i+'</th>').join("")+'</tr></thead><tbody id="rows"></tbody></table></div></section>';
    ["customer","title","type","date"].forEach(k=>bind("filter-"+k,v=>{filters[k]=v;listRows();}));
    click("new-project",newProject);
    click("load-demo",async()=>{
      const p=S.demo();
      S.checkpoint(p,"模拟方案初版");
      await addProject(p);
    });
    listRows();
  }
  async function addProject(p) {
    await flush();
    const saved=await S.save(db,p,null);
    projects=await S.getAll(db);
    await openProject(saved.id);
  }
  async function openProject(id) {
    await flush();
    const p=await S.getOne(db,id);
    if(!p)throw new Error("此方案已移除。");
    project=p;chapter=0;snapshot=null;selectedNode="";pending=false;
    setStatus("已保存到此浏览器");
    editor();
  }
  function newProject() {
    modal("新建技术方案",'<div class="stack">'+field("方案名称","","new-title")+field("客户名称","","new-customer")+field("方案模板","自定义","new-type",["自定义",...S.templateNames])+'</div>',"创建方案",async()=>{
      const name=$("new-title").value.trim(), customer=$("new-customer").value.trim(), type=$("new-type").value;
      if(!name){$("new-title").focus();message("请输入方案名称。");return false;}
      await addProject(S.makeTemplate(name,customer,type));
    });
  }
  function copyProject(source) {
    modal("复制技术方案",'<div class="stack">'+field("新方案名称",source.title+" 副本","copy-title")+'<label class="field"><span>复用范围</span><select id="copy-scope"><option value="">整份方案</option>'+S.sections.map((name,i)=>'<option value="'+i+'">'+h(name)+'</option>').join("")+'</select></label></div>',"创建副本",async()=>{
      const name=$("copy-title").value.trim(),scope=$("copy-scope").value;
      if(!name){message("请输入副本名称。");return false;}
      await addProject(S.copy(source,name,scope===""?null:Number(scope)));
    });
  }
  const current=()=>snapshot||project;
  function editor() {
    const p=current();
    app.innerHTML='<header class="project-head"><div><button class="text" id="to-library">‹ 方案库</button><h1 id="project-title">'+h(p.title)+'</h1><p class="muted" id="project-meta"></p></div><div class="row-actions"><button id="history">版本历史</button>'+(snapshot?'<button id="back-edit">返回编辑</button>':'<button id="checkpoint">保存版本</button>')+'<button id="delivery">交付预览</button><button class="primary" id="meeting-enter">会议模式</button></div></header><div class="workspace"><nav class="sidebar" aria-label="方案章节"><p class="caption">方案章节</p>'+S.tabs.map((name,i)=>'<button data-chapter="'+i+'"><span class="index">'+String(i+1).padStart(2,"0")+'</span>'+h(name)+'</button>').join("")+'</nav><article id="content" class="content"></article></div>';
    projectMeta();
    click("to-library",goHome);
    click("history",history);
    click("back-edit",()=>{snapshot=null;editor();});
    click("checkpoint",()=>modal("保存版本",field("版本说明","","checkpoint-label"),"保存独立版本",async()=>{
      await flush();
      S.checkpoint(project,$("checkpoint-label").value.trim()||"手动保存");
      dirty();
      await flush();
      projectMeta();
      message("已保存 V"+project.versions.length+"。");
    }));
    click("delivery",showDelivery);
    click("meeting-enter",enterMeeting);
    app.querySelectorAll("[data-chapter]").forEach(b=>on(b,"click",()=>{
      chapter=Number(b.dataset.chapter);selectedNode="";renderChapter();
    }));
    renderChapter();
  }
  function projectMeta() {
    const p=current();
    if(!$("project-meta"))return;
    $("project-title").textContent=p.title;
    $("project-meta").innerHTML=h(p.customer||"客户待确认")+'　'+h(p.type)+'　'+badge(p)+'　'+h(D.version(p));
  }
  async function goHome() {
    await flush();
    projects=await S.getAll(db);
    library();
  }
  async function history() {
    await flush();
    const rows=project.versions.slice().reverse().map(v=>'<div class="version-row"><span><strong>V'+v.number+'</strong>　'+h(v.label)+'<br><small class="muted">'+displayDate(v.date)+'</small></span><span><button data-version="'+h(v.id)+'">查看版本</button> <button data-copy-version="'+h(v.id)+'">复制版本</button></span></div>').join("");
    modal("版本历史",rows||'<p class="muted">尚无保存的版本。</p>');
    dialog.querySelectorAll("[data-version]").forEach(b=>on(b,"click",()=>{
      const v=project.versions.find(item=>item.id===b.dataset.version);
      snapshot={...S.clone(v.snapshot),exportVersion:v.number,updated:v.date};
      dialog.close();editor();
    }));
    dialog.querySelectorAll("[data-copy-version]").forEach(b=>on(b,"click",()=>{
      const v=project.versions.find(item=>item.id===b.dataset.copyVersion);
      copyProject(v.snapshot);
    }));
  }
  async function exportWord(p,minutes=false) {
    const content=S.clone(p);
    message("正在生成可编辑 Word…");
    const blob=await D.word(content,minutes);
    D.download(blob,D.deliveryName(content,minutes)+".docx");
    message("Word 已生成。");
  }
  async function showDelivery() {
    await flush();
    const p=S.clone(current()), issues=D.reviewItems(p);
    const counts=[
      ["需求待核对",issues.requirements.length],["设备待选型",issues.hardware.length],["验收待验证或未通过",issues.verification.length]
    ];
    modal("客户交付预览",'<div class="delivery-tools"><div class="row-actions"><span class="status">'+h(D.version(p))+'</span>'+
      counts.map(([name,count])=>'<span class="status '+(count?"pending-status":"")+'">'+h(name)+' '+count+' 项</span>').join("")+
      '</div><div class="row-actions"><button type="button" id="docx">导出 Word</button><button type="button" class="primary" id="pdf">打印预览／保存 PDF</button></div></div>'+
      '<div class="delivery-paper">'+D.reportHTML(p)+'</div>');
    dialog.classList.add("wide-dialog");
    click("docx",()=>exportWord(p));
    click("pdf",()=>D.print(p));
  }
  function reusable() {
    modal("复用历史技术模块",'<div class="stack"><p>将所选来源的“'+h(S.sections[chapter])+'”复制到当前章节。当前方案先保存一个历史版本。</p><label class="field"><span>选择方案或历史版本</span><select id="reuse-source">'+projects.filter(p=>p.id!==project.id).flatMap(p=>['<option value="'+h(p.id)+'">'+h(p.title)+" · 编辑稿</option>",...p.versions.map(v=>'<option value="'+h(p.id+"|"+v.id)+'">'+h(p.title)+" · V"+v.number+"</option>")]).join("")+project.versions.map(v=>'<option value="'+h(project.id+"|"+v.id)+'">本方案 · V'+v.number+'</option>').join("")+'</select></label></div>',"复制到此章节",async()=>{
      await flush();
      const value=$("reuse-source").value, [id,version]=value.split("|");
      if(!id){message("没有可选来源。");return false;}
      const origin=await S.getOne(db,id);
      const source=version?origin?.versions.find(v=>v.id===version)?.snapshot:origin;
      if(!source)throw new Error("来源版本已移除。");
      S.checkpoint(project,"复用模块前");
      S.copyModule(project,source,chapter);
      if(source.demo)project.demo=true;
      dirty();await flush();projectMeta();renderChapter();
    });
  }
  const panel=(title,inner)=>'<section class="panel">'+(title?'<h2>'+h(title)+'</h2>':"")+inner+'</section>';
  function renderChapter() {
    app.querySelectorAll("[data-chapter]").forEach(b=>b.setAttribute("aria-current",Number(b.dataset.chapter)===chapter?"page":"false"));
    const el=$("content"), p=current(), i=chapter;
    el.innerHTML='<div class="section-head"><div><div class="overline">章节 '+String(i+1).padStart(2,"0")+'</div><h2>'+h(S.sections[i])+'</h2></div>'+(!snapshot?'<button id="reuse">复用历史模块</button>':'<span class="status">历史版本 · 只读</span>')+'</div><div id="module"></div>';
    click("reuse",reusable);
    if(snapshot){$("module").innerHTML=panel("",D.htmlBlocks(D.blocks(p,i)));return;}
    $("module").innerHTML=panel("",field("技术说明",p.notes[i],"chapter-note","textarea"));
    bindSave("chapter-note",v=>p.notes[i]=v);
    const module=$("module");
    switch(i){
      case 0:
        module.insertAdjacentHTML("beforeend",panel("项目信息",'<div class="fields">'+field("方案名称",p.title,"edit-title")+field("客户名称",p.customer,"edit-customer")+field("方案类型",p.type,"edit-type",["自定义",...S.templateNames])+field("方案状态",p.status,"edit-status",S.statuses)+'</div>'));
        ["title","customer","type","status"].forEach(key=>bindSave("edit-"+key,v=>{
          if(key==="title"&&!v.trim()){message("方案名称不能为空。");return;}
          p[key]=v;projectMeta();
        }));
        break;
      case 1: renderRequirements();break;
      case 2:
        module.insertAdjacentHTML("beforeend",panel("",field("系统类型",p.architectureType,"architecture-type",S.architectureTypes)));
        bindSave("architecture-type",v=>p.architectureType=v);
        renderGraph("architecture");
        if(p.type===S.templateNames[0])renderStations();
        break;
      case 3: renderTable("hardware","硬件配置表");break;
      case 4: renderOptics();break;
      case 5: renderGraph("algorithm");break;
      case 6:
        module.insertAdjacentHTML("beforeend",panel("",'<p class="inline-note">使用 T_目标←来源 表示转换方向。分别记录上、下相机的标定平面及拍照时 TCP 位姿，将测量值转换到同一坐标系后再组合。</p>'));
        renderGraph("coordinates");renderTable("calibrationRows","标定记录");break;
      case 7:
        renderGraph("communication");
        renderTable("sequence","握手信号表");
        module.insertAdjacentHTML("beforeend",panel("通讯时序图",'<div id="sequence-preview"></div><div class="row-actions"><button id="timing-download">下载时序 SVG</button></div>'));
        updateTiming();
        click("timing-download",()=>{
          Drawing.sequence(p.sequence).forEach((svg,i)=>D.download(svg,"通讯时序-"+(i+1)+".svg","image/svg+xml"));
        });
        break;
      case 8: renderTable("exceptions","异常与复位");break;
      case 9: renderTable("risks","工程风险清单");break;
      case 10: renderTable("acceptance","验收项目和通过标准");break;
      case 11: renderTable("plan","实施阶段和交付");break;
    }
  }
  function renderStations() {
    const p=project, stations=D.stationsFor(p);
    const canEdit=!!p.stations;
    const labels=[["camera","相机"],["capture","取像方式"],["purpose","用途"]];
    const rows=canEdit?'<div class="station-editor">'+p.stations.map((s,i)=>'<fieldset class="stack"><legend>'+h(S.stationNames[i])+'</legend>'+
      labels.map(([key,label])=>field(label,s[key],"station-"+i+"-"+key)).join("")+'</fieldset>').join("")+'</div>':"";
    $("module").insertAdjacentHTML("beforeend",panel("三工位总览",'<div id="station-drawing"></div>'+rows+
      (canEdit?"":'<button id="add-stations">启用三工位总览</button>')));
    const refresh=()=>{
      const data=D.stationsFor(p);
      if(data)$("station-drawing").innerHTML='<img class="figure" alt="双相机三工位总览" src="'+h(Drawing.data(Drawing.stationFlow(S.stationNames,data)))+'">';
    };
    if(stations)refresh();
    click("add-stations",()=>{p.stations=S.defaultStations();dirty();renderChapter();});
    if(canEdit) p.stations.forEach((s,i)=>labels.forEach(([key])=>bindSave("station-"+i+"-"+key,v=>{s[key]=v;refresh();})));
  }
  function renderRequirements(){
    const p=project;
    $("module").insertAdjacentHTML("beforeend",panel("客户需求分析表",'<div class="table-wrap"><table class="edit-table"><thead><tr><th>需求项</th><th>技术要求</th><th>确认状态</th></tr></thead><tbody>'+S.requirements.map((name,i)=>'<tr><th scope="row" class="req-name">'+h(name)+'</th><td>'+control(p.requirements[i].value,"requirement-"+i,"textarea",name)+'</td><td class="req-state">'+control(p.requirements[i].certainty,"certainty-"+i,S.certainty,name+"确认状态")+'</td></tr>').join("")+'</tbody></table></div>'));
    S.requirements.forEach((_,i)=>{
      bindSave("requirement-"+i,v=>{
        const previous=p.requirements[i];
        const state=!v.trim()?"未提供":previous.certainty==="未提供"||previous.certainty==="已确认"&&previous.value!==v?"待客户确认":previous.certainty;
        S.setRequirement(p,i,v,state);
        $("certainty-"+i).value=state;
      });
      bindSave("certainty-"+i,v=>p.requirements[i].certainty=v);
    });
  }
  function updateTiming() {
    if(!$("sequence-preview"))return;
    const drawings=Drawing.sequence(project.sequence);
    $("sequence-preview").innerHTML=drawings.length?drawings.map((svg,i)=>'<img class="figure" alt="通讯时序 '+(i+1)+'" src="'+h(Drawing.data(svg))+'">').join(""):'<p class="muted">添加握手信号后生成时序图。</p>';
    $("timing-download").disabled=!drawings.length;
  }
  function renderTable(key,title) {
    const p=project,defs=S.tableDefs[key], rows=p[key];
    const acceptance=key==="acceptance";
    const linked=row=>acceptance&&S.isRequirement(row.requirement);
    const cell=(row,i,col,label,choices)=>{
      const id=key+"-"+i+"-"+col;
      if (col==="criterion"&&linked(row)) return '<label class="field"><span class="status">关联 '+h(S.requirements[row.requirement])+'</span><textarea id="'+id+'" aria-label="'+h(label+" "+(i+1))+'" readonly>'+h(S.acceptanceCriterion(p,row))+'</textarea></label><button id="unlink-'+i+'" class="text">解除关联</button>';
      return control(row[col]??choices?.[0]??"",id,choices||"textarea",label+" "+(i+1));
    };
    if(!$("table-"+key)) $("module").insertAdjacentHTML("beforeend",panel(title,'<div id="table-'+key+'"></div>'));
    $("table-"+key).innerHTML='<div class="table-wrap"><table class="edit-table"><thead><tr>'+defs.map(([,label])=>'<th scope="col">'+h(label)+'</th>').join("")+'<th scope="col">操作</th></tr></thead><tbody>'+
      rows.map((row,i)=>'<tr>'+defs.map(([col,label,choices])=>'<td>'+cell(row,i,col,label,choices)+'</td>').join("")+'<td><button class="remove danger" id="remove-'+key+'-'+i+'" aria-label="删除第 '+(i+1)+' 行">删除</button></td></tr>').join("")+
      (rows.length?"":'<tr><td colspan="'+(defs.length+1)+'">尚无记录</td></tr>')+'</tbody></table></div><button class="text" id="add-'+key+'">＋ 添加一行</button>';
    click("add-"+key,()=>{
      rows.push(Object.fromEntries(defs.map(([col,_label,choices])=>[col,choices?.[0]||""])));
      if(acceptance)rows.at(-1).id=S.uid();
      dirty();renderTable(key,title);updateTiming();
      $(key+"-"+(rows.length-1)+"-"+defs[0][0]).focus();
    });
    rows.forEach((row,i)=>{
      defs.forEach(([col])=>{
        if(col==="criterion"&&linked(row))return;
        bindSave(key+"-"+i+"-"+col,v=>{
          if(acceptance&&["item","method","criterion"].includes(col)&&row[col]!==v) {
            row.verification=S.verificationStates[0];
            $(key+"-"+i+"-verification").value=row.verification;
          }
          row[col]=v;
          if(key==="sequence")updateTiming();
        });
      });
      if(linked(row))click("unlink-"+i,()=>{
        row.criterion=S.acceptanceCriterion(p,row);
        delete row.requirement;
        dirty();renderTable(key,title);
      });
      click("remove-"+key+"-"+i,()=>{rows.splice(i,1);dirty();renderTable(key,title);updateTiming();});
    });
  }
  function renderOptics() {
    const p=project;
    $("module").insertAdjacentHTML("beforeend",panel("视野与镜头计算",'<div class="fields">'+Object.entries(D.opticsLabels).map(([k,label])=>field(label,p.optics[k],"optics-"+k,"number")).join("")+'</div><div id="metrics" class="metrics"></div><p class="inline-note">'+h(D.opticsNotes)+'</p>'));
    for(const k of Object.keys(D.opticsLabels)){const el=$("optics-"+k);el.min="0";el.step="any";bindSave(el.id,v=>{p.optics[k]=v;renderMetrics();});}
    renderMetrics();
    $("module").insertAdjacentHTML("beforeend",panel("安装与景深验证",'<div class="fields">'+field("工作距离与安装记录",p.optics.mount,"mount","textarea")+field("景深与实物验证记录",p.optics.dof,"dof","textarea")+'</div>'));
    ["mount","dof"].forEach(k=>bindSave(k,v=>p.optics[k]=v));
    $("module").insertAdjacentHTML("beforeend",panel("工位打光试验",'<p class="inline-note">并排比较各工位的成像原图，记录相机、镜头、光源参数及选型依据。</p><a class="tool-link" href="./lighting/">打开打光与选型记录</a>'));
    renderTable("lightRows","光源方案比较");
    $("module").insertAdjacentHTML("beforeend",panel("产品照片与打光对比",'<label class="field"><span>添加图片（JPEG、PNG 或 WebP）</span><input id="product-image" type="file" multiple accept="image/jpeg,image/png,image/webp"></label><div id="images" class="image-list"></div>'));
    on($("product-image"),"change",e=>perform(async()=>{
      const input=e.target, files=[...input.files];
      input.value="";
      for(const f of files) {
        if(!["image/png","image/jpeg","image/webp"].includes(f.type)||f.size>24*1024*1024){message("请选择 24 MB 以内的 JPEG、PNG 或 WebP 图片。");continue;}
        const img=await createImageBitmap(f);
        const scale=Math.min(1,1800/Math.max(img.width,img.height));
        const canvas=document.createElement("canvas");
        canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);
        const ctx=canvas.getContext("2d");
        ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close();
        if(project!==p)break;
        p.images.push({name:f.name,caption:"",data:canvas.toDataURL("image/jpeg",.88)});
        dirty();
      }
      if(project===p&&$("images"))renderImages();
    }));
    renderImages();
  }
  function renderMetrics() {
    $("metrics").innerHTML=D.metrics(project.optics).map(([name,value])=>'<div class="metric"><span>'+h(name)+'</span><strong>'+h(value)+'</strong></div>').join("");
  }
  function renderImages() {
    $("images").innerHTML=project.images.map((img,i)=>'<figure><img src="'+h(img.data)+'" alt="'+h(img.name)+'">'+field("图片说明",img.caption,"caption-"+i)+'<button class="danger" id="delete-image-'+i+'">移除图片</button></figure>').join("");
    project.images.forEach((img,i)=>{
      bindSave("caption-"+i,v=>img.caption=v);
      click("delete-image-"+i,()=>{project.images.splice(i,1);dirty();renderImages();});
    });
  }
  function renderGraph(key) {
    const g=project.graphs[key],name=S.graphNames[key];
    const shell='<div class="graph-shell"><div class="graph-toolbar"><select id="node-type" aria-label="节点类型">'+options(S.topology[key],S.topology[key][0])+'</select><button class="primary" id="add-node">添加节点</button><button id="svg-download">下载 SVG</button><button id="png-download">下载 PNG</button></div><div class="canvas" id="canvas"></div><div class="inspector" id="inspector"></div></div>';
    $("module").insertAdjacentHTML("beforeend",panel(name,'<p class="inline-note">拖动节点安排布局。选中节点后可填写位置、方向和说明，也可建立带说明的有向连接。</p>'+shell));
    const canvas=$("canvas");
    function refresh() {canvas.innerHTML=Drawing.graph(g,name,selectedNode,true);}
    function inspect() {
      const selected=g.nodes.find(n=>n.id===selectedNode);
      const drop='<select id="node-select" aria-label="选中节点"><option value="">选择节点</option>'+g.nodes.map(n=>'<option value="'+h(n.id)+'"'+(n.id===selectedNode?" selected":"")+'>'+h(n.label)+'</option>').join("")+'</select>';
      if(!selected){$("inspector").innerHTML='<div class="stack">'+drop+'<p class="inline-note">请选择节点查看属性。</p></div>';bind("node-select",v=>{selectedNode=v;refresh();inspect();});return;}
      const fields=[["label","节点名称"],["detail","技术说明","textarea"],["x","横向位置","number"],["y","纵向位置","number"],["direction","节点方向",["右","下","左","上"]]];
      if(key==="algorithm")fields.push(["input","输入","textarea"],["output","输出","textarea"],["basis","算法依据","textarea"]);
      const destinations=g.nodes.filter(n=>n.id!==selected.id);
      const links=g.edges.filter(e=>e.from===selected.id);
      $("inspector").innerHTML='<fieldset class="stack"><legend>节点属性</legend>'+drop+fields.map(([prop,label,type])=>field(label,selected[prop],"node-"+prop,type)).join("")+'<button class="danger" id="delete-node">删除节点</button></fieldset><fieldset class="stack"><legend>连接关系</legend>'+
        links.map(e=>'<div class="link-row"><label class="field"><span>连到 '+h(g.nodes.find(n=>n.id===e.to)?.label)+'</span>'+control(e.label,"edge-"+h(e.id),"text","连接说明")+'</label><button class="danger" id="delete-edge-'+h(e.id)+'">删除</button></div>').join("")+
        (destinations.length?'<label class="field"><span>连接目标</span><select id="edge-target">'+destinations.map(n=>'<option value="'+h(n.id)+'">'+h(n.label)+'</option>').join("")+'</select></label>'+field("连接说明","","edge-label")+'<button id="add-edge">添加有向连接</button>':'<p class="inline-note">至少添加两个节点。</p>')+'</fieldset>';
      bind("node-select",v=>{selectedNode=v;refresh();inspect();});
      fields.forEach(([prop])=>bindSave("node-"+prop,v=>{
        if(prop==="x"||prop==="y"){selected[prop]=Number(v)||0;Object.assign(selected,Drawing.box(selected));}
        else selected[prop]=v;
        refresh();
      }));
      links.forEach(e=>{
        bindSave("edge-"+e.id,v=>{e.label=v;refresh();});
        click("delete-edge-"+e.id,()=>{g.edges=g.edges.filter(other=>other!==e);dirty();refresh();inspect();});
      });
      click("add-edge",()=>{
        const dest=destinations.find(n=>n.id===$("edge-target").value);
        if(links.some(e=>e.to===dest.id)){message("该有向连接已存在，可直接编辑说明。");return;}
        g.edges.push(S.edge(selected,dest,$("edge-label").value));dirty();refresh();inspect();
      });
      click("delete-node",()=>{g.nodes=g.nodes.filter(n=>n!==selected);g.edges=g.edges.filter(e=>e.from!==selected.id&&e.to!==selected.id);selectedNode="";dirty();refresh();inspect();});
    }
    click("add-node",()=>{
      const type=$("node-type").value,i=g.nodes.length,n=S.node(type,type,32+(i%4)*208,40+Math.floor(i/4)*105);
      Object.assign(n,Drawing.box(n));
      g.nodes.push(n);selectedNode=n.id;dirty();refresh();inspect();$("node-label").focus();
    });
    const output=()=>Drawing.graph(g,name);
    click("svg-download",()=>D.download(output(),name+".svg","image/svg+xml"));
    click("png-download",async()=>D.download((await Drawing.png(output())).blob,name+".png"));
    let grab;
    on(canvas,"pointerdown",event=>{
      const target=event.target.closest("[data-node]");
      if(!target||event.button!==0)return;
      const n=g.nodes.find(item=>item.id===target.dataset.node);
      const rect=canvas.querySelector("svg").getBoundingClientRect();
      grab={n,px:event.clientX,py:event.clientY,start:Drawing.box(n),scale:Drawing.width/rect.width,id:event.pointerId,moved:false};
      canvas.setPointerCapture(event.pointerId);
      selectedNode=n.id;refresh();inspect();
      event.preventDefault();
    });
    on(canvas,"pointermove",event=>{
      if(!grab||grab.id!==event.pointerId)return;
      const {n,px,py,start,scale}=grab;
      const dx=(event.clientX-px)*scale,dy=(event.clientY-py)*scale;
      if(!grab.moved&&Math.abs(dx)+Math.abs(dy)<4)return;
      grab.moved=true;
      Object.assign(n,Drawing.box({x:Math.round(start.x+dx),y:Math.round(start.y+dy)}));
      refresh();$("node-x").value=n.x;$("node-y").value=n.y;
    });
    const release=()=>{if(grab?.moved)dirty();grab=null;};
    on(canvas,"pointerup",release);on(canvas,"lostpointercapture",release);
    refresh();inspect();
  }
  function enterMeeting() {
    slide=-1;notesOpen=false;
    stage.hidden=false;
    renderMeeting();
    stage.focus();
  }
  async function exitMeeting() {
    if(document.fullscreenElement===stage)await document.exitFullscreen();
    stage.hidden=true;
    editor();
    $("meeting-enter").focus();
  }
  function turn(change) {
    slide=Math.max(-1,Math.min(S.sections.length-1,slide+change));
    if(slide<0)notesOpen=false;
    renderMeeting();
  }
  async function toggleFullscreen() {
    const status=$("fullscreen-status");
    try {
      if(document.fullscreenElement===stage) await document.exitFullscreen();
      else if(document.fullscreenEnabled) await stage.requestFullscreen();
      else throw new Error();
      status.textContent="";
    } catch {
      status.textContent="当前浏览器未进入系统全屏，可继续使用会议展示。";
    }
  }
  function fullscreenLabel() {
    if($("full-screen")) $("full-screen").textContent=document.fullscreenElement===stage?"退出全屏":"全屏";
  }
  on(document,"fullscreenchange",fullscreenLabel);
  function renderMeeting() {
    const p=current();
    const slides=["方案总览",...S.sections];
    const overview=slide===-1, title=slides[slide+1];
    const nav=overview?'<div class="row-actions overview-links">'+[[1,"技术指标"],[2,"系统架构"],[6,"坐标转换"],[7,"PLC 握手"]].map(([i,name])=>'<button class="text" data-overview-slide="'+i+'">'+h(name)+'</button>').join("")+'</div>':"";
    stage.innerHTML='<header class="meeting-bar"><div><strong>'+h(p.title)+'</strong><div id="fullscreen-status" role="status"></div></div><div class="row-actions"><button id="full-screen">全屏</button>'+(!snapshot?'<button id="toggle-notes">'+(notesOpen?"隐藏讨论":"记录讨论")+'</button><button id="minutes">会议纪要</button>':"")+'<button id="meet-exit">退出会议</button></div></header><main class="meeting-stage"><div class="'+(notesOpen?"meeting-layout":"")+'"><article class="slide"><p class="overline">'+h(p.demo?"模拟样例 · ":"")+h(D.version(p))+'</p><h1>'+h(title)+'</h1>'+nav+D.htmlBlocks(overview?D.overview(p):D.blocks(p,slide,true))+'</article>'+(notesOpen?'<aside id="meeting-notes" class="meeting-notes"></aside>':"")+'</div></main><footer class="meeting-footer"><span>'+(overview?"方案总览":"章节 "+(slide+1)+" / "+S.sections.length)+'</span><select id="slide-select" aria-label="会议章节">'+options(slides,title)+'</select><div class="row-actions"><button id="previous-slide"'+(overview?" disabled":"")+'>上一节</button><button id="next-slide"'+(slide===S.sections.length-1?" disabled":"")+'>下一节</button></div></footer>';
    if(notesOpen)renderNotes();
    fullscreenLabel();
    click("full-screen",toggleFullscreen);
    click("meet-exit",exitMeeting);
    click("previous-slide",()=>turn(-1));click("next-slide",()=>turn(1));
    click("toggle-notes",()=>{if(overview)slide=1;notesOpen=!notesOpen;renderMeeting();});
    bind("slide-select",v=>{slide=slides.indexOf(v)-1;if(slide<0)notesOpen=false;renderMeeting();});
    stage.querySelectorAll("[data-overview-slide]").forEach(b=>on(b,"click",()=>{slide=Number(b.dataset.overviewSlide);renderMeeting();}));
    click("minutes",showMinutes);
  }
  function renderNotes() {
    const r=project.records.filter(entry=>entry.section===slide);
    const el=$("meeting-notes");
    el.innerHTML='<h2>本章节讨论</h2><button id="new-record" class="primary">添加讨论记录</button><div class="stack">'+r.map((entry,i)=>{
      const locked=!!entry.appliedChange;
      const notes=locked?'<p>'+h(S.requirements[entry.change.requirement]+" · "+entry.values[6])+'</p><p>'+h((entry.appliedChange.before||"未填写")+" → "+entry.change.value)+'</p><p class="inline-note">'+h(entry.appliedChange.sections.map(i=>S.sections[i]).join("、"))+'</p>':S.meetingFields.map((label,k)=>field(label,entry.values[k],"record-"+i+"-"+k,k===6?"text":"textarea")).join("");
      const buttons=locked?"":'<div class="row-actions"><button id="link-decision-'+i+'">'+(entry.change?"移除参数关联":"关联技术指标")+'</button><button class="danger" id="remove-record-'+i+'">移除记录</button></div>';
      return '<fieldset><legend>讨论 '+(i+1)+(entry.applied?" · 已归入版本":"")+'</legend><div class="stack">'+notes+(entry.change&&!locked?decisionFields(entry,i):"")+buttons+'</div></fieldset>';
    }).join("")+'</div>';
    click("new-record",()=>{
      project.records.push({id:S.uid(),date:S.now(),section:slide,values:S.meetingFields.map(()=>""),applied:false});
      dirty();renderNotes();$("record-"+r.length+"-0").focus();
    });
    r.forEach((entry,i)=>{
      if(entry.appliedChange)return;
      S.meetingFields.forEach((_,k)=>bindSave("record-"+i+"-"+k,v=>{entry.values[k]=v;if(k===2||k===4)entry.applied=false;}));
      click("remove-record-"+i,()=>{project.records=project.records.filter(item=>item.id!==entry.id);dirty();renderNotes();});
      click("link-decision-"+i,()=>{
        if(entry.change)delete entry.change;
        else {entry.change={requirement:null,value:"",certainty:"待客户确认",acceptanceIds:[],sections:[]};entry.applied=false;}
        dirty();renderNotes();
      });
      if(entry.change)bindDecision(entry.change,i);
    });
  }
  function decisionFields(entry,i) {
    const change=entry.change;
    const related=project.acceptance.filter(row=>row.requirement===undefined||row.requirement===change.requirement||change.acceptanceIds.includes(row.id));
    const check=(kind,value,label,checked,disabled=false)=>'<label class="check"><input type="checkbox" data-decision="'+i+'" data-kind="'+kind+'" value="'+h(value)+'"'+(checked?" checked":"")+(disabled?" disabled":"")+'><span>'+h(label)+'</span></label>';
    const rows=related.map((row,j)=>{
      const alreadyLinked=S.isRequirement(row.requirement)&&row.requirement===change.requirement;
      const label=(row.item||"未命名验收项 "+(j+1))+(alreadyLinked?"（已关联）":"");
      return check("acceptanceIds",row.id,label,alreadyLinked||change.acceptanceIds.includes(row.id),alreadyLinked);
    });
    for(const id of change.acceptanceIds.filter(id=>!related.some(row=>row.id===id))) rows.push(check("acceptanceIds",id,"验收项已移除，取消选择后可继续",true));
    const extra=[2,3,4,5,6,7,8,9,11].filter(s=>s!==entry.section);
    return '<div class="decision-fields stack"><label class="field"><span>关联需求</span><select id="decision-requirement-'+i+'"><option value="">选择需求</option>'+
      S.requirements.map((name,index)=>'<option value="'+index+'"'+(index===change.requirement?" selected":"")+'>'+h(name)+'</option>').join("")+'</select></label>'+
      (S.isRequirement(change.requirement)?'<p class="inline-note">当前值　'+h(project.requirements[change.requirement].value||"未填写")+'</p>':"")+
      field("变更后的需求值",change.value,"decision-value-"+i,"textarea")+
      field("客户确认状态",change.certainty,"decision-state-"+i,["待客户确认","已确认"])+
      '<details open><summary>关联验收项</summary><div class="check-list">'+(rows.join("")||'<p class="inline-note">当前方案尚无可关联的验收项。</p>')+'</div></details>'+
      '<details><summary>其他需复核的章节</summary><div class="check-list">'+extra.map(s=>check("sections",s,S.sections[s],change.sections.includes(s))).join("")+'</div></details></div>';
  }
  function bindDecision(change,i) {
    bindSave("decision-requirement-"+i,v=>{
      change.requirement=v===""?null:Number(v);
      change.acceptanceIds=[];
      renderNotes();
      $("decision-requirement-"+i).focus();
    });
    bindSave("decision-value-"+i,v=>change.value=v);
    bindSave("decision-state-"+i,v=>change.certainty=v);
    stage.querySelectorAll('[data-decision="'+i+'"]').forEach(el=>on(el,"change",()=>{
      const key=el.dataset.kind,value=key==="sections"?Number(el.value):el.value;
      change[key]=el.checked?[...change[key],value]:change[key].filter(v=>v!==value);
      dirty();
    }));
  }
  function showMinutes() {
    const p=project;
    if(document.fullscreenElement===stage)stage.appendChild(dialog);
    modal("会议纪要",'<p>'+p.records.length+' 条讨论记录</p><div class="row-actions"><button type="button" id="minutes-word">下载 Word 纪要</button><button type="button" id="minutes-pdf">导出 PDF 纪要</button><button type="button" id="merge-meeting" class="primary">核对并应用决议</button></div>');
    on(dialog,"close",()=>document.body.appendChild(dialog),{once:true});
    click("minutes-word",()=>exportWord(p,true));
    click("minutes-pdf",()=>D.print(S.clone(p),true));
    click("merge-meeting",reviewDecisions);
  }
  function reviewDecisions() {
    const p=project, review=S.pendingDecisions(p);
    const items=review.map(({record,requirement,matches,sections:affected,error})=>{
      const change=record.change;
      const lines=change&&requirement?[
        [S.requirements[change.requirement]+"（"+requirement.certainty+" → "+change.certainty+"）",requirement.value||"未填写",change.value||"待填写"],
        ...matches.map(row=>[row.item||"未命名验收项",S.acceptanceCriterion(p,row)||"未填写",change.value||"待填写"])
      ]:[];
      const details=lines.length?D.htmlBlocks([{type:"table",headers:["更新项","变更前","变更后"],rows:lines}]):'<p>'+h([record.values[2],record.values[4]].filter(Boolean).join("\n"))+'</p>';
      const methods=matches?.filter(row=>row.method?.trim()).map(row=>'<li>'+h((row.item||"验收项")+" · "+row.method)+'</li>').join("");
      return '<fieldset class="decision-review"><legend>'+h(change?"参数变更":"章节结论")+'</legend><label class="check"><input name="decision" type="checkbox" value="'+h(record.id)+'"'+(error?" disabled":" checked")+'><span>'+h(error||"应用此决议")+'</span></label>'+details+
        (methods?'<p>验收方法</p><ul>'+methods+'</ul>':"")+
        '<p class="inline-note">'+h("责任人　"+(record.values[6]||"未填写")+(affected?"　影响章节　"+affected.map(i=>S.sections[i]).join("、"):""))+'</p></fieldset>';
    });
    const apply=async form=>{
      const selected=form.getAll("decision");
      if(!selected.length){$("review-error").textContent="请选择一项已确认的决议。";return false;}
      await flush();
      try {
        if(!S.meetingVersion(p,selected))return false;
      } catch(error) {
        $("review-error").textContent=error.message;
        return false;
      }
      dirty();await flush();
      renderMeeting();
      message("已保存会前版本并生成 V"+p.versions.length+"。");
    };
    modal("核对会议决议",review.length?'<div class="stack">'+items.join("")+'<p id="review-error" role="status" class="error-text"></p></div>':'<p>当前没有待应用的会议决议。</p>',"确认并生成新版本",review.some(item=>!item.error)?apply:null);
    dialog.classList.add("wide-dialog");
  }
  on(document,"keydown",event=>{
    if(stage.hidden||dialog.open||event.target.matches?.("input, textarea, select, [contenteditable]"))return;
    if(["ArrowRight","PageDown","ArrowLeft","PageUp"].includes(event.key)){
      event.preventDefault();
      turn(["ArrowRight","PageDown"].includes(event.key)?1:-1);
    }
    if(event.key==="Escape"&&!document.fullscreenElement)perform(exitMeeting);
  });

  click("home",goHome);
  click("backup",async()=>{
    try{await flush();}catch{message("备份将包含当前未保存的编辑。");}
    const stored=await S.getAll(db);
    const merged=project?[...stored.filter(p=>p.id!==project.id),project]:stored;
    const data={format:"vision-solution-studio",schema:1,exported:S.now(),projects:merged};
    D.download(JSON.stringify(data,null,2),"vision-solution-studio-backup-"+data.exported.slice(0,10)+".json","application/json;charset=utf-8");
  });
  click("restore",()=>$("backup-file").click());
  on($("backup-file"),"change",event=>perform(async()=>{
    const input=event.target,file=input.files[0];input.value="";
    if(!file)return;
    const data=JSON.parse(await file.text());
    if(!S.validate(data))throw new Error("备份格式不兼容或文件已损坏，未导入任何项目。");
    modal("恢复 JSON 备份",'<p>恢复 '+data.projects.length+' 个方案及附件、会议记录和历史版本。导入到本浏览器为独立副本。</p>',"恢复备份",async()=>{
      await flush();
      await S.restore(db,data.projects);
      projects=await S.getAll(db);
      library();
      message("已恢复 "+data.projects.length+" 个方案。");
    });
  }));
  on(window,"beforeunload",event=>{if(pending||saving){event.preventDefault();event.returnValue="";}});
  on(document,"visibilitychange",()=>{if(document.visibilityState==="hidden"&&pending&&!failure)flush().catch(()=>{});});
  perform(async()=>{
    try {
      db=await S.open();
      projects=await S.getAll(db);
      library();
    } catch(error) {
      app.innerHTML='<section class="library"><h1>浏览器存储不可用</h1><p>请用常规浏览器窗口，通过本地预览或 GitHub Pages 打开方案工作区。</p></section>';
      throw error;
    }
  });
})();
