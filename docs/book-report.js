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
        const imaging=t.setup?.kind==="schematic"?
          [{...image("安装示意图（参数生成）",t.setup,"",2808000),opticalSketch:true},effect]:
          [{type:"gallery",blocks:[image("安装示意图",t.setup,"待补充安装示意图"),effect]}];
        const optics=Book.linkedOptics(t);
        const notes=[t.imaging.trim(),t.parameters.trim()].filter(Boolean);
        const descriptions=optics?
          [optics.text,...(t.includeImagingNotes&&notes.length?["补充说明\n"+notes.join("\n")]:[])]:
          [value(t.imaging,"待确定相机、光源和工件的位置关系"),t.parameters.trim()].filter(Boolean);
        return {
          title:t.name,number:i+1,meta:value(t.station,"工位待确定")+"　"+t.type,
          blocks:[
            text(value(t.station,"工位待确定")+"　"+t.type),
            heading("检测目标"),text(value(t.goal,"待确认检测对象和判定范围")),
            text(value(t.criteria,"关键指标待确认")),
            image("产品标注图",t.target,"待补充产品标注图",1512000),
            heading("成像方案"),...descriptions.map(text),
            ...imaging,
            heading("硬件选型"),
            table(["设备","型号 / 规格","选型理由"],t.hardware.map(r=>[value(r.device,"设备"),value(r.spec,"待选型"),value(r.reason)])),
            heading("基础实施"),text(value(t.steps,"待确认拍摄及判定流程")),
            ...(t.conditions.trim()?[text("实施条件　"+t.conditions)]:[]),
            text(t.validation.trim()?"现场验证　"+t.validation:"现场验证条件待确认")
          ],prefix
        };
      })]
    };
  }
  function blockHTML(b) {
    if(b.concept)return '<div class="report-overview-canvas">'+Documents.htmlBlocks([b])+'</div>';
    if(b.opticalSketch)return '<div class="report-optical">'+Documents.htmlBlocks([b])+'</div>';
    if(b.type==="gallery") return '<div class="report-gallery">'+b.blocks.map(blockHTML).join("")+'</div>';
    if(b.type==="placeholder") return '<figure class="report-placeholder"><div>'+h(b.value)+'</div><figcaption>'+h(b.label)+'</figcaption></figure>';
    if(b.itemLinks?.length) return '<div class="table-wrap"><table><thead><tr>'+b.headers.map(label=>'<th scope="col">'+h(label)+'</th>').join("")+
      '</tr></thead><tbody>'+b.rows.map(([station,name,criteria],i)=>'<tr><td>'+h(station)+'</td><td><a href="'+h(b.itemLinks[i])+'">'+h(name)+'</a></td><td>'+h(criteria)+'</td></tr>').join("")+'</tbody></table></div>';
    return Documents.htmlBlocks([b]);
  }
  function html(s) {
    return '<article class="handout"><section class="summary-sheet" id="sheet-overview"><header class="handout-cover"><div class="eyebrow">'+h(s.label)+'</div><h1>'+h(s.title)+'</h1><p>'+h(s.meta)+'</p></header>'+s.groups[0].blocks.map(blockHTML).join("")+'</section>'+
      s.groups.slice(1).map(g=>'<section class="item-sheet" id="sheet-'+g.number+'"><div class="eyebrow">'+h(g.prefix)+'</div><h2>'+h(g.title)+'</h2>'+g.blocks.map(blockHTML).join("")+'</section>').join("")+'</article>';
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
