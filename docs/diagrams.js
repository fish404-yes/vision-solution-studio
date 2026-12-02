"use strict";

const Drawing = (() => {
  const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const width=870, boxW=174, boxH=65;
  const colors = {ink:"#20354a",muted:"#4e6375",edge:"#547389",line:"#c8d5df",paper:"#fff"};
  const size = (s,n) => Array.from(s||"").slice(0,n).join("");
  const box = n => ({x:Math.max(10,Math.min(width-boxW-10,n.x)),y:Math.max(12,Math.min(4000,n.y))});
  const text = (x,y,value,style="")=>'<text x="'+x+'" y="'+y+'" '+style+'>'+esc(value)+'</text>';
  const svg = (w,h,name,body,grid=false)=>'<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+esc(name)+'" font-family="Microsoft YaHei, Noto Sans CJK SC, PingFang SC, sans-serif" fill="'+colors.ink+'"><title>'+esc(name)+'</title><defs><pattern id="studio-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="#e5edf3"/></pattern><marker id="studio-arrow" markerWidth="9" markerHeight="8" refX="8" refY="4" orient="auto"><path d="M0 0L9 4 0 8Z" fill="'+colors.edge+'"/></marker></defs><rect width="100%" height="100%" fill="'+(grid?"#f8fbfd":colors.paper)+'"/>'+(grid?'<rect width="100%" height="100%" fill="url(#studio-grid)"/>':"")+body+'</svg>';
  function port(a,b) {
    const dx=b.x-a.x,dy=b.y-a.y;
    if (Math.abs(dx)>65) return [a.x+(dx>0?boxW:0),a.y+boxH/2];
    return [a.x+boxW/2,a.y+(dy>0?boxH:0)];
  }
  function connection(a,b) {
    if (Math.abs(a.y-b.y)<8 && Math.abs(a.x-b.x)>240) {
      const x1=a.x+boxW/2,x2=b.x+boxW/2,y=a.y+boxH,lane=y+21;
      return {path:'M'+x1+' '+y+' V'+lane+' H'+x2+' V'+(b.y+boxH),x:(x1+x2)/2,y:lane+14};
    }
    if (Math.abs(a.y-b.y)>75 && Math.abs(a.x-b.x)>230) {
      const down=b.y>a.y,x1=a.x+boxW/2,x2=b.x+boxW/2,y1=a.y+(down?boxH:0),y2=b.y+(down?0:boxH),lane=y1+(down?25:-25);
      return {path:'M'+x1+' '+y1+' V'+lane+' H'+x2+' V'+y2,x:(x1+x2)/2,y:lane-7};
    }
    const [x1,y1]=port(a,b), [x2,y2]=port(b,a);
    const offset = Math.min(30,Math.abs(x2-x1)/3);
    if (Math.abs(y2-y1)<5) return {path:'M'+x1+' '+y1+' L'+x2+' '+y2,x:(x1+x2)/2,y:y1-8};
    if (Math.abs(x2-x1)<5) return {path:'M'+x1+' '+y1+' L'+x2+' '+y2,x:x1,y:(y1+y2)/2-7};
    const start=x1+(x2>x1?offset:-offset);
    return {path:'M'+x1+' '+y1+' H'+start+' V'+y2+' H'+x2,x:(start+x2)/2,y:y2-8};
  }
  function graph(g,name,selected="",grid=false) {
    const positions=new Map(g.nodes.map(n=>[n.id,box(n)]));
    const height=Math.max(grid?390:155,...g.nodes.map(n=>box(n).y+boxH+34));
    const edges=g.edges.map(e=>{
      const a=positions.get(e.from),b=positions.get(e.to);
      if (!a||!b) return "";
      const {path,x,y}=connection(a,b);
      return '<path d="'+path+'" fill="none" stroke="'+colors.edge+'" stroke-width="1.7" marker-end="url(#studio-arrow)"/>'+text(x,y,size(e.label,20),'font-size="12" text-anchor="middle" fill="'+colors.muted+'" stroke="'+colors.paper+'" stroke-width="4" paint-order="stroke"');
    }).join("");
    const arrows={右:"M0 0h15m-5-5 5 5-5 5",左:"M15 0H0m5-5-5 5 5 5",上:"M8 7V-7m-5 5 5-5 5 5",下:"M8-7V7m-5-5 5 5 5-5"};
    const nodes=g.nodes.map(n=>{
      const {x,y}=box(n);
      const active=n.id===selected;
      return '<g data-node="'+esc(n.id)+'" transform="translate('+x+','+y+')"><title>'+esc(n.label+(n.detail?" · "+n.detail:""))+'</title><rect width="'+boxW+'" height="'+boxH+'" rx="5" fill="'+(active?"#dfeff3":"#ffffff")+'" stroke="'+(active?"#007879":colors.line)+'" stroke-width="'+(active?2.5:1.5)+'"/><path d="M2 7v51" stroke="'+(active?"#007879":"#397385")+'" stroke-width="4"/>'+text(12,24,size(n.label,11),'font-size="15" font-weight="bold"')+text(12,46,size(n.type,14),'font-size="12" fill="'+colors.muted+'"')+'<path d="'+(arrows[n.direction]||arrows.右)+'" transform="translate(146,43)" fill="none" stroke="'+colors.edge+'" stroke-width="1.5"/></g>';
    }).join("");
    const empty=g.nodes.length?"":text(435,height/2,"选择设备或流程节点以开始绘图",'text-anchor="middle" fill="'+colors.muted+'"');
    return svg(width,height,name,edges+nodes+empty,grid);
  }
  function sequence(rows) {
    if (!rows.length) return [];
    const parties=[...new Set(rows.flatMap(r=>[r.from||"待确定发送方",r.to||"待确定接收方"]))];
    const w=Math.max(870,parties.length*130+90), slot=(w-80)/parties.length;
    const x = name=>40+slot*(parties.indexOf(name)+.5);
    return Array.from({length:Math.ceil(rows.length/7)},(_,part)=>{
      const lines=rows.slice(part*7,part*7+7);
      const h=95+lines.length*60;
      const heads=parties.map(name=>{
        const px=x(name);
        return '<line x1="'+px+'" y1="46" x2="'+px+'" y2="'+(h-20)+'" stroke="'+colors.line+'" stroke-dasharray="6 5"/><rect x="'+(px-58)+'" y="13" width="116" height="33" rx="4" fill="#e8f0f4" stroke="'+colors.line+'"/>'+text(px,35,size(name,9),'text-anchor="middle" font-size="14" font-weight="bold"');
      }).join("");
      const signals=lines.map((r,i)=>{
        const a=x(r.from||"待确定发送方"),b=x(r.to||"待确定接收方"),y=88+i*60;
        const path=a===b?'M'+a+' '+y+' h35 v14 h-35':'M'+a+' '+y+' H'+b;
        return '<path d="'+path+'" fill="none" stroke="'+colors.edge+'" stroke-width="2" marker-end="url(#studio-arrow)"/>'+text((a+b)/2,y-10,size(r.signal||"待定义信号",44),'text-anchor="middle" font-size="13" stroke="#fff" stroke-width="4" paint-order="stroke"');
      }).join("");
      return svg(w,h,"通讯握手时序 "+(part+1),heads+signals);
    });
  }
  function stationFlow(names,stations) {
    const cards=stations.map((station,i)=>{
      const x=12+i*292;
      const fields=[station.camera,station.capture,station.purpose].map((value,j)=>{
        const trimmed=size(value||"待确认",18);
        const label=trimmed.length<(value||"").length?size(trimmed,17)+"…":trimmed;
        return text(18,81+j*31,label,'font-size="16" fill="'+colors.muted+'"');
      }).join("");
      const connector=i<stations.length-1?'<path d="M'+(x+260)+' 93h27" fill="none" stroke="'+colors.edge+'" stroke-width="2" marker-end="url(#studio-arrow)"/>':"";
      return '<g transform="translate('+x+' 12)"><rect x="0" y="0" width="260" height="162" rx="7" fill="#f5f9fb" stroke="'+colors.line+'"/><rect x="0" y="0" width="260" height="46" rx="7" fill="#18394d"/>'+text(18,30,names[i],'fill="#fff" font-size="21" font-weight="bold"')+fields+'<title>'+esc([names[i],station.camera,station.capture,station.purpose].join(" · "))+'</title></g>'+connector;
    }).join("");
    return svg(870,186,"双相机三工位总览",cards);
  }
  function data(svgText) {return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svgText);}
  async function png(svgText) {
    const image=new Image();
    image.src=svgText.startsWith("data:image/")?svgText:data(svgText);
    await image.decode();
    const canvas=document.createElement("canvas");
    const scale=Math.min(2,3500/Math.max(image.naturalWidth,image.naturalHeight));
    canvas.width=Math.round(image.naturalWidth*scale);
    canvas.height=Math.round(image.naturalHeight*scale);
    canvas.getContext("2d").drawImage(image,0,0,canvas.width,canvas.height);
    return {blob:await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(new Error("图形转换失败")),"image/png")),width:canvas.width,height:canvas.height};
  }
  return {esc,graph,sequence,stationFlow,data,png,width,box};
})();
