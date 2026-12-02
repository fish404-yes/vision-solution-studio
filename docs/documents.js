"use strict";

const Documents = (() => {
  const h=Drawing.esc;
  const head=(title)=>({type:"heading",title});
  const copy=(value)=>({type:"text",value:value||"待补充"});
  const table=(headers,rows)=>({type:"table",headers,rows});
  const picture=(caption,source,svg=false)=>({type:"image",caption,source,svg});
  const localDate=value=>value?new Date(value).toLocaleDateString("zh-CN"):"待确定";
  const version=p=>p.exportVersion ? "V"+p.exportVersion : p.versions?.length ? "编辑稿（基于 V"+p.versions.at(-1).number+"）" : "编辑稿";
  const format=(value,digits=3)=>value===null?"待输入":value.toLocaleString("zh-CN",{maximumFractionDigits:digits});
  function metrics(o) {
    const v=Studio.calculate(o);
    return [
      ["视野 X / Y",format(v.fovX)+" / "+format(v.fovY)+" mm"],
      ["像素当量 X / Y",format(v.perX,5)+" / "+format(v.perY,5)+" mm/px"],
      ["最低采样分辨率 X / Y",format(v.pxNeedX,0)+" × "+format(v.pxNeedY,0)+" px"],
      ["允许像素当量",format(v.sampling,5)+" mm/px"],
      ["近轴焦距估算",format(v.focal)+" mm"],
      ["实测有效景深",format(v.depth)+" mm"],
      ["工作距离包络",v.depthCoverage===null?"待输入实测与要求":v.depthCoverage?"覆盖要求":"未覆盖要求"]
    ];
  }
  const opticsLabels={fovX:"水平视野 mm",fovY:"垂直视野 mm",pxX:"水平像素 px",pxY:"垂直像素 px",sensorX:"传感器有效宽度 mm",wd:"标称工作距离 mm",focalKnown:"已知焦距 mm",feature:"最小特征 mm",samples:"每特征要求采样 px",nearWD:"实测最近清晰距离 mm",farWD:"实测最远清晰距离 mm",minWD:"要求最小工作距离 mm",maxWD:"要求最大工作距离 mm"};
  const opticsNotes="像素当量 = 视野 ÷ 像素数。最低采样分辨率按每个最小特征的采样要求向上取整。水平视野留空时，用标称工作距离 × 传感器宽度 ÷ 已知焦距估算。垂直视野留空时按方形像元及同一取像范围估算。焦距初估 = 工作距离 × 传感器宽度 ÷ 水平视野。实测景深以最近和最远清晰位置计算，清晰判据和光圈记录在验证栏。";
  const deliveryName=(p,minutes=false)=>filename(p.title+(p.exportVersion?"-V"+p.exportVersion:"-编辑稿"))+(minutes?"-会议纪要":"-技术方案");
  const stationsFor=p=>p.type===Studio.templateNames[0]?(p.stations??(p.demo?Studio.defaultStations():null)):null;
  const stationPicture=stations=>picture("双相机三工位总览",Drawing.stationFlow(Studio.stationNames,stations),true);
  function reviewItems(p) {
    return {
      requirements:p.requirements.map((r,i)=>({name:Studio.requirements[i],...r})).filter(r=>r.certainty!=="已确认"||!r.value.trim()),
      hardware:p.hardware.filter(row=>!row.model?.trim()||["待选型","待确认"].includes(row.model.trim())).map(row=>row.name?.trim()||"未命名设备"),
      verification:p.acceptance.filter(row=>row.verification!=="已验证").map(row=>({name:row.item?.trim()||"未命名验收项",status:row.verification||Studio.verificationStates[0]}))
    };
  }
  function overview(p) {
    const stations=stationsFor(p), items=reviewItems(p);
    const drawing=stations?[stationPicture(stations)]:graphParts(p,"architecture").slice(0,1);
    const keyMetrics=[4,5,6,7].map(i=>[Studio.requirements[i],p.requirements[i].value||"待客户确认",p.requirements[i].certainty]);
    const pending=items.requirements.filter(r=>r.value.trim()||r.certainty!=="未提供");
    const visible=pending.slice(0,4);
    const remaining=items.requirements.length-visible.length;
    const open=visible.map(r=>[r.name,r.value||"待客户确认"]);
    if (remaining) open.push(["其余需求",remaining+" 项待核对，详见客户技术指标"]);
    if (items.hardware.length) open.push(["设备待选型",items.hardware.join("、")]);
    if (items.verification.length) open.push(["验收验证",items.verification.map(r=>r.name+"（"+r.status+"）").join("、")]);
    return [
      ...drawing,head("关键指标"),table(["技术指标","当前要求","确认状态"],keyMetrics),
      head("待确认事项"),open.length?table(["事项","当前记录"],open):copy("暂无已登记的待确认事项。")
    ];
  }
  function rowsFor(p,key) {
    const definition=Studio.tableDefs[key];
    return table(definition.map(([,label])=>label),p[key].map(row=>definition.map(([name])=>{
      if(key==="acceptance"&&name==="criterion") return Studio.acceptanceCriterion(p,row).trim()||"待补充";
      if(key==="acceptance"&&name==="verification") return row.verification||Studio.verificationStates[0];
      return row[name]?.trim()||(key==="hardware"&&["brand","model"].includes(name)?"待选型":"待补充");
    })));
  }
  function graphParts(p,key) {
    const g=p.graphs[key];
    if (!g.nodes.length) return [copy("图纸待绘制")];
    const figures=[picture(Studio.graphNames[key],Drawing.graph(g,Studio.graphNames[key]),true)];
    if (key==="algorithm") figures.push(table(["节点","说明","输入","输出","算法依据"],g.nodes.map(n=>[n.label,n.detail,n.input,n.output,n.basis])));
    if (key!=="algorithm" && g.nodes.some(n=>n.detail||n.label.length>11)) figures.push(table(["设备或坐标节点","类型","方向","说明"],g.nodes.map(n=>[n.label,n.type,n.direction,n.detail])));
    if (g.edges.some(e=>e.label && e.label.length>20)) {
      const names = new Map(g.nodes.map(n=>[n.id,n.label]));
      figures.push(table(["起点","终点","连接说明"],g.edges.map(e=>[names.get(e.from),names.get(e.to),e.label])));
    }
    return figures;
  }
  function blocks(p,i,projector=false) {
    const contents=[{type:"text",value:p.notes[i]||"待补充"}];
    switch (i) {
      case 0: contents.push(table(["项目","内容"],[["客户",p.customer||"待确认"],["方案类型",p.type],["当前状态",p.status]])); break;
      case 1: contents.push(table(["技术指标","要求及数值","确认状态"],Studio.requirements.map((label,n)=>[label,p.requirements[n].value||"待补充",p.requirements[n].certainty]))); break;
      case 2: {
        const stations=stationsFor(p);
        contents.push(copy("系统类型："+p.architectureType),...graphParts(p,"architecture"));
        if (stations) contents.push(stationPicture(stations),table(["工位","相机","取像方式","用途"],stations.map((s,j)=>[Studio.stationNames[j],s.camera,s.capture,s.purpose])));
        break;
      }
      case 3: contents.push(rowsFor(p,"hardware")); break;
      case 4:
        contents.push(head("光学计算"),table(["输入参数","值"],Object.entries(opticsLabels).map(([key,label])=>[label,p.optics[key]||"待输入"])),table(["计算结果","读数"],metrics(p.optics)),copy(opticsNotes),head("安装与景深验证"),copy(p.optics.mount),copy(p.optics.dof),head("光源对比"),rowsFor(p,"lightRows"),...p.images.map(i=>picture(i.caption||i.name,i.data)));
        break;
      case 5: contents.push(...graphParts(p,"algorithm")); break;
      case 6: contents.push(...graphParts(p,"coordinates"),rowsFor(p,"calibrationRows")); break;
      case 7:
        contents.push(...graphParts(p,"communication"),...Drawing.sequence(p.sequence).map((svg,i)=>picture("通讯握手时序 "+(i+1),svg,true)),rowsFor(p,"sequence"));
        break;
      case 8: contents.push(rowsFor(p,"exceptions")); break;
      case 9: contents.push(rowsFor(p,"risks")); break;
      case 10: contents.push(rowsFor(p,"acceptance")); break;
      case 11: contents.push(rowsFor(p,"plan")); break;
    }
    // Keep extended validation detail available in the document and in each projected chapter.
    if (projector && !p.notes[i]) contents.shift();
    let figure=0;
    for (const block of contents) {
      if (block.type==="image") block.caption="图 "+(i+1)+"-"+(++figure)+"　"+block.caption;
    }
    return contents;
  }
  function htmlBlocks(contents) {
    return contents.map(b=>{
      if (b.type==="text") return '<p style="white-space:pre-wrap">'+h(b.value)+'</p>';
      if (b.type==="heading") return '<h3>'+h(b.title)+'</h3>';
      if (b.type==="image") return '<figure><img class="figure" src="'+h(b.svg?Drawing.data(b.source):b.source)+'" alt="'+h(b.caption)+'"><figcaption>'+h(b.caption)+'</figcaption></figure>';
      return '<div class="table-wrap"><table><thead><tr>'+b.headers.map(c=>'<th scope="col">'+h(c)+'</th>').join("")+'</tr></thead><tbody>'+b.rows.map(row=>'<tr>'+row.map(c=>'<td style="white-space:pre-wrap">'+h(c)+'</td>').join("")+'</tr>').join("")+(b.rows.length?"":'<tr><td colspan="'+b.headers.length+'">待补充</td></tr>')+'</tbody></table></div>';
    }).join("");
  }
  function minutesContents(p) {
    const result=[copy("方案："+p.title+"\n客户："+(p.customer||"待确认")+"\n版本："+version(p)+(p.demo?"\n模拟项目，仅供演示":""))];
    for (const r of p.records) {
      result.push(head(Studio.sections[r.section]+" · "+r.date.slice(0,10)),table(["会议记录","内容"],Studio.meetingFields.map((key,i)=>[key,r.values[i]||"—"])));
      if (r.change) {
        const audit=r.appliedChange;
        const items=[
          ["关联需求",Studio.requirements[r.change.requirement]||"待选择"],
          ["变更后",r.change.value.trim()||"待填写"],
          ["确认及应用状态",r.change.certainty+" / "+(r.applied?"已应用":"未应用")]
        ];
        if (audit) items.push(
          ["变更前",audit.before||"未填写"],
          ["影响章节",audit.sections.map(i=>Studio.sections[i]).join("、")],
          ...audit.acceptance.map(row=>["验收项 · "+row.item,[(row.before||"未填写")+" → "+r.change.value.trim(),row.method].filter(Boolean).join("\n")])
        );
        result.push(table(["参数变更","记录"],items));
      }
    }
    if (!p.records.length) result.push(copy("尚无会议记录。"));
    return result;
  }
  function reportHTML(p,minutes=false) {
    if (minutes) return '<article class="report"><h1>技术会议纪要</h1>'+htmlBlocks(minutesContents(p))+'</article>';
    return '<article class="report"><section class="report-cover"><p class="cover-kicker">VISION SOLUTION STUDIO</p><h1>'+h(p.title)+'</h1><p>工业视觉技术方案'+(p.demo?" · 模拟样例":"")+'</p><div class="cover-meta"><p>客户　'+h(p.customer||"待确认")+'</p><p>版本　'+h(version(p))+'</p><p>状态　'+h(p.status)+'</p><p>日期　'+h(localDate(p.updated))+'</p></div></section><nav class="report-toc" aria-label="目录"><h2>目录</h2><ol>'+Studio.sections.map((name,i)=>'<li><a href="#chapter-'+i+'">'+h(name)+'</a></li>').join("")+'</ol></nav>'+Studio.sections.map((name,i)=>'<section id="chapter-'+i+'"><h2>'+(i+1)+'　'+h(name)+'</h2>'+htmlBlocks(blocks(p,i))+'</section>').join("")+'</article>';
  }
  async function print(p,minutes=false) {
    document.querySelector("#print-root")?.remove();
    const root=document.createElement("main");
    root.id="print-root";
    root.innerHTML=reportHTML(p,minutes);
    document.body.append(root);
    const originalTitle=document.title;
    const cleanup=()=>{
      document.body.classList.remove("printing");
      document.title=originalTitle;
      root.remove();
      window.removeEventListener("afterprint",cleanup);
    };
    try {
      await Promise.all(Array.from(root.querySelectorAll("img"),img=>img.decode()));
      document.body.classList.add("printing");
      if (document.fullscreenElement) await document.exitFullscreen();
      document.title=deliveryName(p,minutes);
      window.addEventListener("afterprint",cleanup,{once:true});
      window.print();
    } catch(error) {
      cleanup();
      throw error;
    }
  }
  function download(data,name,type) {
    const url=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));
    const anchor=document.createElement("a");
    anchor.href=url;
    anchor.download=name;
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function filename(title) {return title.replace(/[<>:"/\\|?*\u0000-\u001f]/g,"_").slice(0,100)||"技术方案";}

  const xml = value=>h(String(value??"").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,""));
  const wNS="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const rel="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const packageRel="http://schemas.openxmlformats.org/package/2006/relationships";
  const docNS='xmlns:w="'+wNS+'" xmlns:r="'+rel+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"';
  const wrapper=(tag,attributes,body)=>'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><'+tag+' '+attributes+'>'+body+'</'+tag+'>';
  const run=value=>'<w:r>'+String(value??"").split(/\r?\n/).map((line,i)=>(i?"<w:br/>":"")+'<w:t xml:space="preserve">'+xml(line)+'</w:t>').join("")+'</w:r>';
  const para=(value,style="",extra="",raw=false)=>'<w:p>'+(style?'<w:pPr><w:pStyle w:val="'+style+'"/></w:pPr>':"")+extra+(raw?value:run(value))+'</w:p>';
  const pageBreak='<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  const instr=text=>'<w:r><w:instrText xml:space="preserve"> '+xml(text)+' </w:instrText></w:r>';
  const field=(command,value)=>'<w:r><w:fldChar w:fldCharType="begin"/></w:r>'+instr(command)+'<w:r><w:fldChar w:fldCharType="separate"/></w:r>'+run(value)+'<w:r><w:fldChar w:fldCharType="end"/></w:r>';
  const relationships=items=>wrapper("Relationships",'xmlns="'+packageRel+'"',items.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join(""));
  function wordTable(b) {
    const cellW=Math.floor(10195/b.headers.length);
    const row=(cells,header)=>'<w:tr><w:trPr>'+(header?"<w:tblHeader/><w:cantSplit/>":"")+'</w:trPr>'+cells.map(cell=>'<w:tc><w:tcPr><w:tcW w:w="'+cellW+'" w:type="dxa"/>'+(header?'<w:shd w:fill="E7EFF4"/>':"")+'</w:tcPr>'+para(cell||"—",header?"TableHead":"TableBody")+'</w:tc>').join("")+'</w:tr>';
    return '<w:tbl><w:tblPr><w:tblW w:w="10195" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblBorders>'+["top","left","bottom","right","insideH","insideV"].map(name=>'<w:'+name+' w:val="single" w:sz="5" w:color="CFDCE5"/>').join("")+'</w:tblBorders><w:tblCellMar><w:top w:w="65" w:type="dxa"/><w:left w:w="90" w:type="dxa"/><w:bottom w:w="65" w:type="dxa"/><w:right w:w="90" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+b.headers.map(()=>'<w:gridCol w:w="'+cellW+'"/>').join("")+'</w:tblGrid>'+row(b.headers,true)+(b.rows.length?b.rows:[b.headers.map((_,i)=>i?"":"待补充")]).map(c=>row(c,false)).join("")+'</w:tbl>'+para("","TableGap");
  }
  const styles=(()=>{
    const definition=(id,name,size,properties="",r="",based="Normal")=>'<w:style w:type="paragraph" w:styleId="'+id+'"'+(id==="Normal"?' w:default="1"':"")+'><w:name w:val="'+name+'"/>'+(id!=="Normal"?'<w:basedOn w:val="'+based+'"/>':"")+'<w:pPr>'+properties+'</w:pPr><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Microsoft YaHei" w:cs="Calibri"/>'+r+'<w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/><w:lang w:val="en-US" w:eastAsia="zh-CN"/></w:rPr></w:style>';
    const color=value=>'<w:color w:val="'+value+'"/>';
    return wrapper("w:styles",'xmlns:w="'+wNS+'"',
      definition("Normal","Normal",21,'<w:spacing w:after="105" w:line="288" w:lineRule="auto"/>',color("253C50"))+
      definition("Title","Title",52,'<w:spacing w:before="160" w:after="290"/><w:keepNext/>',"<w:b/>"+color("14384D"))+
      definition("BookTitle","Plan title",43,'<w:keepNext/><w:spacing w:before="135" w:after="200"/>',"<w:b/>"+color("14384D"))+
      definition("CoverKicker","Cover Kicker",24,'<w:spacing w:before="2880" w:after="180"/><w:keepNext/>',"<w:b/>"+color("0A6A68"))+
      definition("CoverMeta","Cover Metadata",23,'<w:spacing w:before="110" w:after="35"/>',color("38576B"))+
      definition("Heading1","heading 1",34,'<w:keepNext/><w:keepLines/><w:spacing w:before="250" w:after="140"/><w:outlineLvl w:val="0"/>',"<w:b/>"+color("14384D"))+
      definition("Heading2","heading 2",24,'<w:keepNext/><w:spacing w:before="180" w:after="85"/><w:outlineLvl w:val="1"/>',"<w:b/>"+color("1A4960"))+
      definition("TOCHeading","TOC Heading",34,'<w:keepNext/><w:spacing w:after="240"/>',"<w:b/>"+color("14384D"))+
      definition("TOC1","toc 1",23,'<w:tabs><w:tab w:val="right" w:leader="dot" w:pos="10195"/></w:tabs><w:spacing w:after="140"/>',color("294F66"))+
      definition("TableHead","Table Heading",18,'<w:keepNext/><w:spacing w:after="10"/>',"<w:b/>"+color("193C51"))+
      definition("TableBody","Table Body",18,'<w:spacing w:after="15"/>')+
      definition("TableGap","Table Gap",8,'<w:spacing w:before="0" w:after="0" w:line="100" w:lineRule="exact"/>')+
      definition("Picture","Picture",20,'<w:jc w:val="center"/><w:keepNext/><w:spacing w:before="100" w:after="45"/>')+
      definition("Caption","Caption",18,'<w:jc w:val="center"/><w:spacing w:after="150"/>',color("496377"))+
      definition("Header","Header",17,'<w:spacing w:after="0"/>',color("496377"))+
      definition("Footer","Footer",17,'<w:tabs><w:tab w:val="right" w:pos="10195"/></w:tabs><w:spacing w:after="0"/>',color("496377")));
  })();
  const encoder=new TextEncoder();
  const crcLookup=Uint32Array.from({length:256},(_,i)=>{
    for(let bit=0;bit<8;bit++) i=i&1?(0xedb88320^(i>>>1)):(i>>>1);
    return i>>>0;
  });
  function zip(files) {
    const local=[], central=[];
    let offset=0,centralLength=0;
    for(const [path,value] of files){
      const name=encoder.encode(path),bytes=typeof value==="string"?encoder.encode(value):value;
      let crc=0xffffffff;
      for(const b of bytes) crc=(crc>>>8)^crcLookup[(crc^b)&255];
      crc=(crc^0xffffffff)>>>0;
      const a=new Uint8Array(30+name.length),av=new DataView(a.buffer);
      [[4,20],[6,2048],[12,33],[26,name.length]].forEach(([p,v])=>av.setUint16(p,v,true));
      [[0,0x04034b50],[14,crc],[18,bytes.length],[22,bytes.length]].forEach(([p,v])=>av.setUint32(p,v,true));
      a.set(name,30);
      const d=new Uint8Array(46+name.length),dv=new DataView(d.buffer);
      [[4,20],[6,20],[8,2048],[14,33],[28,name.length]].forEach(([p,v])=>dv.setUint16(p,v,true));
      [[0,0x02014b50],[16,crc],[20,bytes.length],[24,bytes.length],[42,offset]].forEach(([p,v])=>dv.setUint32(p,v,true));
      d.set(name,46);
      local.push(a,bytes);central.push(d);offset+=a.length+bytes.length;centralLength+=d.length;
    }
    const stop=new Uint8Array(22),sv=new DataView(stop.buffer);
    [[0,0x06054b50],[12,centralLength],[16,offset]].forEach(([p,v])=>sv.setUint32(p,v,true));
    [8,10].forEach(p=>sv.setUint16(p,files.length,true));
    return new Blob([...local,...central,stop],{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
  }
  async function word(p,minutes=false,plan=null) {
    const media=[], rels=[["rId1","styles","styles.xml"],["rId2","header","header1.xml"],["rId3","footer","footer1.xml"],["rId4","settings","settings.xml"]];
    let nextImageId=5;
    async function imageBlock(b) {
      const id=nextImageId++,path="media/image"+id+".png";
      const converted=await Drawing.png(b.source);
      media.push(["word/"+path,new Uint8Array(await converted.blob.arrayBuffer())]);
      rels.push(["rId"+id,"image",path]);
      const scale=Math.min((b.maxWidth||6440000)/converted.width,(b.maxHeight||6200000)/converted.height),cx=Math.round(scale*converted.width),cy=Math.round(scale*converted.height);
      const name=xml(b.caption);
      const inline='<w:r><w:drawing><wp:inline><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+id+'" name="'+name+'"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="'+name+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId'+id+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
      return para(inline,"Picture","",true)+para(b.caption,"Caption");
    }
    async function convert(b) {
      if(b.type==="table")return wordTable(b);
      if(b.type==="image")return imageBlock(b);
      if(b.type==="placeholder")return para(b.label+"　"+b.value,"Caption");
      if(b.type==="gallery"){
        const cell=Math.floor(10195/b.blocks.length);
        const cells=await Promise.all(b.blocks.map(block=>convert({...block,maxWidth:cell*635-180000,maxHeight:1620000})));
        return '<w:tbl><w:tblPr><w:tblW w:w="10195" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+cells.map(()=>'<w:gridCol w:w="'+cell+'"/>').join("")+'</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>'+cells.map(content=>'<w:tc><w:tcPr><w:tcW w:w="'+cell+'" w:type="dxa"/></w:tcPr>'+content+'</w:tc>').join("")+'</w:tr></w:tbl>'+para("","TableGap");
      }
      return para(b.title||b.value,b.type==="heading"?"Heading2":"");
    }
    let body;
    if(plan) {
      body=para(plan.label,"CoverMeta")+para(plan.title,"BookTitle")+para(plan.meta,"CoverMeta");
      for(const [i,group] of plan.groups.entries()){
        if(i)body+=pageBreak+para(group.title,"Heading1");
        for(const b of group.blocks)body+=await convert(b);
      }
    } else if(minutes) {
      body=para("技术会议纪要","Title");
      for(const b of minutesContents(p)) body+=await convert(b);
    } else {
      body=para("VISION SOLUTION STUDIO","CoverKicker")+para(p.title,"Title")+para("工业视觉技术方案"+(p.demo?" · 模拟样例":""),"CoverMeta")+para("客户　"+(p.customer||"待确认"),"CoverMeta")+para("版本　"+version(p),"CoverMeta")+para("状态　"+p.status,"CoverMeta")+para("日期　"+localDate(p.updated),"CoverMeta")+pageBreak+para("目录","TOCHeading");
      body+=Studio.sections.map((name,i)=>{
        const start=i===0?'<w:r><w:fldChar w:fldCharType="begin" w:dirty="true"/></w:r>'+instr('TOC \\o "1-1" \\h \\z')+'<w:r><w:fldChar w:fldCharType="separate"/></w:r>':"";
        const end=i===Studio.sections.length-1?'<w:r><w:fldChar w:fldCharType="end"/></w:r>':"";
        return para(start+'<w:hyperlink w:anchor="Chapter'+(i+1)+'">'+run((i+1)+"　"+name)+'</w:hyperlink>'+end,"TOC1","",true);
      }).join("")+pageBreak;
      for(let i=0;i<Studio.sections.length;i++){
        const tag=i+1;
        body+=para('<w:bookmarkStart w:id="'+tag+'" w:name="Chapter'+tag+'"/>'+run(tag+"　"+Studio.sections[i])+'<w:bookmarkEnd w:id="'+tag+'"/>',"Heading1","",true);
        for(const b of blocks(p,i)) body+=await convert(b);
      }
    }
    const section='<w:sectPr><w:headerReference w:type="default" r:id="rId2"/><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1080" w:right="850" w:bottom="965" w:left="850" w:header="435" w:footer="435" w:gutter="0"/>'+(!minutes&&!plan?"<w:titlePg/>":"")+'</w:sectPr>';
    const types=wrapper("Types",'xmlns="http://schemas.openxmlformats.org/package/2006/content-types"','<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/>'+["document","styles","settings","header1","footer1"].map((n,i)=>'<Override PartName="/word/'+n+'.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.'+["document.main","styles","settings","header","footer"][i]+'+xml"/>').join(""));
    return zip([["[Content_Types].xml",types],["_rels/.rels",relationships([["rId1","officeDocument","word/document.xml"]])],["word/_rels/document.xml.rels",relationships(rels)],["word/styles.xml",styles],["word/settings.xml",wrapper("w:settings",'xmlns:w="'+wNS+'"','<w:updateFields w:val="true"/>')],["word/header1.xml",wrapper("w:hdr",docNS,para("VISION SOLUTION STUDIO","Header"))],["word/footer1.xml",wrapper("w:ftr",docNS,para(run(plan?plan.label:version(p))+'<w:r><w:tab/></w:r>'+run("第 ")+field("PAGE","1")+run(" 页"),"Footer","",true))],["word/document.xml",wrapper("w:document",docNS,"<w:body>"+body+section+"</w:body>")],...media]);
  }
  return {metrics,opticsLabels,opticsNotes,blocks,htmlBlocks,reportHTML,print,word,download,version,deliveryName,reviewItems,overview,stationsFor};
})();
