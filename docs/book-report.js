"use strict";

const BookReport=(()=>{
  const h=Drawing.esc;
  const text=value=>({type:"text",value});
  const heading=title=>({type:"heading",title});
  const table=(headers,rows)=>({type:"table",headers,rows});
  const value=(text,fallback="待补充")=>text?.trim()||fallback;
  function image(label,asset,placeholder,maxHeight){
    return asset?{type:"image",caption:label,source:asset.data,svg:false,maxHeight}:{type:"placeholder",label,value:placeholder};
  }
  const date=stamp=>new Date(stamp).toLocaleDateString("zh-CN");
  function plan(p) {
    const index=table(["设备 / 工位","视觉检测项","关键要求"],p.items.map(t=>[value(t.station,"待确定"),t.name,value(t.criteria||t.goal,"待确认")]));
    index.itemLinks=p.items.map((_,i)=>"#sheet-"+(i+1));
    const map=OverviewCanvas.image(p);
    const concept=map?.kind==="overview-canvas";
    const overview=[
      heading("项目目标"),text(value(p.goal,"待确认项目目标")),
      concept?{...image("设备与工位总览（概念布局）",map,"",2736000),concept:true}:
        image("设备与工位总览",map,"待补充设备或工位总览图",1750000),
      heading("视觉检测项清单"),
      index
    ];
    return {
      label:p.demo?"视觉技术方案（模拟样例）":"视觉技术方案",
      title:p.title,meta:[p.customer.trim()||"客户待确认",date(p.updated)].join("　"),
      groups:[{title:"项目总览",blocks:overview},...p.items.map((t,i)=>{
        const prefix="视觉项 "+(i+1);
        const effectLabel="成像效果图（"+(t.effect?t.captureState:"待实拍验证")+"）";
        const effect=image(effectLabel,t.effect,"待实拍验证",1620000);
        const setup=t.setup?.kind==="schematic"?
          {...image("安装示意图（参数生成）",t.setup,"",2808000),opticalSketch:true}:
          image("安装示意图",t.setup,"待补充安装示意图");
        const imaging=setup.opticalSketch?[setup,effect]:[{type:"gallery",blocks:[setup,effect]}];
        const optics=Book.linkedOptics(t);
        const notes=[t.imaging.trim(),t.parameters.trim()].filter(Boolean);
        const descriptions=optics?
          [optics.text,...(t.includeImagingNotes&&notes.length?["补充说明\n"+notes.join("\n")]:[])]:
          [value(t.imaging,"待确定相机、光源和工件的位置关系"),t.parameters.trim()].filter(Boolean);
        const station=value(t.station,"工位待确定");
        const goal=value(t.goal,"待确认检测对象和判定范围");
        const criteria=value(t.criteria,"关键指标待确认");
        const target=image("产品标注图",t.target,"待补充产品标注图",1512000);
        const hardware=table(["设备","型号 / 规格","选型理由"],t.hardware.map(r=>[value(r.device,"设备"),value(r.spec,"待选型"),value(r.reason)]));
        const steps=value(t.steps,"待确认拍摄及判定流程");
        const conditions=t.conditions.trim();
        const validation=value(t.validation,"现场验证条件待确认");
        const shotSequence=p.demo?BookDemo.alignmentShots(t):null;
        const process=t.type===Book.types[3]?steps.split("→").map(step=>step.trim()).filter(Boolean):[];
        return {
          title:t.name,number:i+1,meta:station+"　"+t.type,
          page:{station,type:t.type,goal,criteria,target,effect,setup,descriptions,hasOptics:!!optics,hardware,steps,conditions,validation,shotSequence,process},
          blocks:[
            text(station+"　"+t.type),
            heading("检测目标"),text(goal),text(criteria),target,
            heading("成像方案"),...descriptions.map(text),
            ...imaging,
            heading("硬件选型"),hardware,
            heading("基础实施"),text(steps),
            ...(conditions?[text("实施条件　"+conditions)]:[]),
            text(t.validation.trim()?"现场验证　"+validation:validation)
          ],prefix
        };
      })]
    };
  }
  function figure(b) {
    if(b.type==="placeholder") return '<p class="report-missing"><strong>'+h(b.label)+'</strong> · '+h(b.value)+'</p>';
    const className=b.concept?"report-overview-canvas":b.opticalSketch?"report-optical":"";
    const markup=Documents.htmlBlocks([b]);
    return className?'<div class="'+className+'">'+markup+'</div>':markup;
  }
  const pending=value=>/待|由客户[^。；\n]*确认|暂估|估算视野|示例视野|为准/.test(value)?' is-pending':'';
  const label=(name,value)=>'<div><dt>'+h(name)+'</dt><dd class="'+pending(value).trim()+'">'+h(value)+'</dd></div>';
  function overviewHTML(s) {
    const [,goal,map,,index]=s.groups[0].blocks;
    const stations=index.rows.map(([station,name,criteria],i)=>
      '<li><div class="report-index-station">'+h(station)+'</div><div><a href="'+h(index.itemLinks[i])+'">'+h(name)+'</a></div><div class="report-index-criteria'+pending(criteria)+'">'+h(criteria)+'</div></li>').join("");
    return '<section class="summary-sheet" id="sheet-overview"><header class="handout-cover"><div class="eyebrow">'+h(s.label)+'</div><h1>'+h(s.title)+'</h1><p>'+h(s.meta)+'</p></header>'+
      '<div class="report-brief"><h3>项目目标</h3><p>'+h(goal.value)+'</p></div>'+
      '<div class="report-overview-art">'+figure(map)+'</div>'+
      '<div class="report-section"><div class="report-section-head"><h3>视觉检测项清单</h3><span>关键要求与待确认指标</span></div>'+
      (stations?'<ul class="report-index">'+stations+'</ul>':'<p class="report-missing">待添加视觉检测项</p>')+'</div></section>';
  }
  function shotDiagram(shots,process) {
    if(shots) return '<div class="report-section report-sequence"><div class="report-section-head"><h3>三工位取像</h3><span>模拟示意 · 按作业顺序</span></div><ol class="report-shots">'+
      shots.map(shot=>'<li><h4>'+h(shot.station)+'</h4><p class="report-shot-camera">'+h(shot.camera)+'</p>'+
        '<div class="report-shot-diagram" aria-hidden="true">'+shot.frames.map(frame=>
          '<span class="report-shot-frame">'+frame.map(mark=>'<span class="report-shot-mark">'+h(mark)+'</span>').join("")+'</span>').join("")+'</div>'+
        '<strong>'+h(shot.capture)+'</strong><p>'+h(shot.use)+'</p></li>').join("")+'</ol></div>';
    if(process.length<2) return "";
    return '<div class="report-section report-sequence"><div class="report-section-head"><h3>作业顺序</h3></div><ol class="report-process">'+
      process.map(step=>'<li>'+h(step)+'</li>').join("")+'</ol></div>';
  }
  function stationHTML(group) {
    const p=group.page;
    const hasPair=p.target.type==="image"&&p.effect.type==="image";
    const evidenceTitle=p.type===Book.types[0]?"检测对照":p.type===Book.types[1]?"缺陷观察":"识别位置与成像";
    const evidence='<div class="report-section"><div class="report-section-head"><h3>'+evidenceTitle+'</h3></div>'+
      '<div class="report-evidence'+(hasPair?' report-evidence-pair':'')+'">'+figure(p.target)+figure(p.effect)+'</div></div>';
    const optical=p.setup.opticalSketch?' report-imaging-optical':'';
    const notes=p.descriptions.map((description,i)=>{
      if(p.hasOptics&&i===0) return '<div class="report-optical-readout">'+description.split("\n").map(line=>'<p class="'+pending(line).trim()+'">'+h(line)+'</p>').join("")+'</div>';
      return '<p class="'+pending(description).trim()+'">'+h(description)+'</p>';
    }).join("");
    const imaging='<div class="report-section"><div class="report-section-head"><h3>成像方案</h3></div><div class="report-imaging'+optical+(p.setup.type==="image"?' report-imaging-figure':'')+'">'+
      figure(p.setup)+'<div class="report-imaging-notes">'+notes+'</div></div></div>';
    return '<section class="item-sheet" id="sheet-'+group.number+'"><header class="report-item-heading"><div class="eyebrow">'+h(group.meta)+'</div><h2>'+h(group.title)+'</h2></header>'+
      '<div class="report-purpose"><div><h3>检测目标</h3><p>'+h(p.goal)+'</p></div><dl class="report-criteria">'+label("判定要求",p.criteria)+'</dl></div>'+
      shotDiagram(p.shotSequence,p.process)+evidence+imaging+
      '<div class="report-section report-hardware"><div class="report-section-head"><h3>硬件选型</h3></div>'+Documents.htmlBlocks([p.hardware])+'</div>'+
      '<div class="report-section"><div class="report-section-head"><h3>基础实施</h3></div><dl class="report-implementation">'+
      (p.process.length<2||p.shotSequence?label("实施流程",p.steps):"")+(p.conditions?label("实施条件",p.conditions):"")+label("现场验证",p.validation)+'</dl></div></section>';
  }
  const cssString=value=>'"'+value.replace(/["\\<\u0000-\u001f\u007f]/g,char=>"\\"+char.codePointAt(0).toString(16)+" ")+'"';
  function html(s) {
    const items=s.groups.slice(1);
    const printPages=items.map(g=>{
      const name="vision-station-"+g.number;
      const caption=Array.from(g.page.station+" · "+g.title).slice(0,44).join("");
      return '#sheet-'+g.number+'{page:'+name+'}@page '+name+'{@top-right{content:'+cssString(caption)+'}}';
    }).join("\n");
    return '<article class="handout"><style media="print">'+printPages+'</style>'+overviewHTML(s)+items.map(stationHTML).join("")+'</article>';
  }
  const filename=s=>(s.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g,"_").slice(0,100)||"客户视觉方案")+"-视觉方案";
  function print(s) {
    const base=document.title;
    document.title=filename(s);
    window.addEventListener("afterprint",()=>{document.title=base;},{once:true});
    window.print();
  }
  const word=s=>Documents.word({},false,s);
  return {plan,html,filename,print,word};
})();
