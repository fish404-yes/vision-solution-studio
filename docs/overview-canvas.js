"use strict";

const OverviewCanvas=(()=>{
  const width=1120,maxY=24000;
  const kinds={
    equipment:{name:"设备框",w:430,h:210},
    station:{name:"工位",w:262,h:110},
    camera:{name:"相机",w:154,h:64},
    note:{name:"文字",w:240,h:78}
  };
  const caption="概念布局 · 安装位置与尺寸待确认";
  const colors={ink:"#193748",muted:"#4e6a79",rule:"#c6d8e2",accent:"#117578"};
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));
  const id=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join("-");
  const empty=()=>({nodes:[],links:[]});
  const layoutHeight=scene=>scene.nodes.reduce((h,n)=>Math.max(h,n.y+n.h),0);
  const nodeById=(scene,key)=>scene.nodes.find(n=>n.id===key);
  function move(node,x,y){
    node.x=clamp(Math.round(x),8,width-node.w-8);
    node.y=clamp(Math.round(y),8,maxY-node.h);
  }
  function makeNode(kind,x,y,label=kinds[kind].name,itemIds=[]){
    const {w,h}=kinds[kind];
    const node={id:id(),kind,label,detail:"",itemIds,w,h,x:0,y:0};
    move(node,x,y);
    return node;
  }
  function resize(node,w,h){
    node.w=clamp(Math.round(w),180,width-16);
    node.h=clamp(Math.round(h),100,900);
    move(node,node.x,node.y);
  }
  function addStations(scene,groups){
    const assigned=new Set(scene.nodes.flatMap(n=>n.itemIds)),pending=[];
    let added=0;
    for(const [station,items] of groups){
      const itemIds=items.filter(t=>!assigned.has(t.id)).map(t=>t.id);
      if(!itemIds.length)continue;
      const label=(station||"待定工位").slice(0,100);
      const match=scene.nodes.find(n=>n.kind==="station"&&n.label===label);
      if(match)match.itemIds.push(...itemIds);
      else pending.push({label,itemIds});
      added+=itemIds.length;
    }
    const count=Math.min(3,pending.length);
    const gap=76,stationWidth=kinds.station.w,stride=stationWidth+gap;
    const left=(width-count*stride+gap)/2;
    const top=scene.nodes.length?layoutHeight(scene)+82:112;
    const wasEmpty=!scene.nodes.length;
    const nodes=pending.map(({label,itemIds},i)=>{
      const row=Math.floor(i/3),col=i%3;
      return makeNode("station",left+stride*(row%2?2-col:col),top+row*190,label,itemIds);
    });
    scene.nodes.push(...nodes);
    if(wasEmpty){
      scene.links.push(...nodes.slice(1).map((node,i)=>({from:nodes[i].id,to:node.id})));
    }
    return added;
  }
  function valid(scene){
    if(!scene||!Array.isArray(scene.nodes)||!Array.isArray(scene.links))return false;
    const token=s=>typeof s==="string"&&s.length>0;
    const label=(s,n)=>typeof s==="string"&&s.length<=n;
    const between=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
    const ids=new Set(scene.nodes.map(n=>n?.id));
    if(ids.size!==scene.nodes.length||!scene.nodes.every(n=>n&&token(n.id)&&Object.hasOwn(kinds,n.kind)&&label(n.label,100)&&label(n.detail,180)
      && Array.isArray(n.itemIds)&&n.itemIds.every(token)&&new Set(n.itemIds).size===n.itemIds.length
      && between(n.w,120,width-16)&&between(n.h,50,900)&&between(n.x,8,width-n.w-8)&&between(n.y,8,maxY-n.h)))return false;
    const pairs=new Set(scene.links.filter(Boolean).map(l=>JSON.stringify([l.from,l.to])));
    return pairs.size===scene.links.length&&scene.links.every(l=>l&&ids.has(l.from)&&ids.has(l.to)&&l.from!==l.to);
  }
  function segment(scene,link){
    const a=nodeById(scene,link.from),b=nodeById(scene,link.to);
    if(!a||!b)return null;
    const start={x:a.x+a.w/2,y:a.y+a.h/2},end={x:b.x+b.w/2,y:b.y+b.h/2};
    const dx=end.x-start.x,dy=end.y-start.y;
    if(!dx&&!dy)return null;
    const edge=node=>1/Math.max(Math.abs(dx)/(node.w/2+2),Math.abs(dy)/(node.h/2+2));
    const near=edge(a),far=edge(b);
    if(near+far>=1-.002)return null;
    return {x:start.x+dx*near,y:start.y+dy*near,ex:end.x-dx*far,ey:end.y-dy*far,angle:Math.atan2(dy,dx)};
  }
  function hit(scene,x,y){
    const contains=n=>x>=n.x&&x<=n.x+n.w&&y>=n.y&&y<=n.y+n.h;
    const front=scene.nodes.findLast(n=>n.kind!=="equipment"&&contains(n));
    if(front)return front;
    const link=scene.links.findLast(l=>{
      const line=segment(scene,l);
      if(!line)return false;
      const dx=line.ex-line.x,dy=line.ey-line.y;
      const t=clamp(((x-line.x)*dx+(y-line.y)*dy)/(dx*dx+dy*dy),0,1);
      return Math.hypot(x-line.x-t*dx,y-line.y-t*dy)<14;
    });
    return link||scene.nodes.findLast(n=>n.kind==="equipment"&&contains(n))||null;
  }
  function fitted(ctx,text,limit){
    if(ctx.measureText(text).width<=limit)return text;
    let value="";
    for(const c of text){
      if(ctx.measureText(value+c+"…").width>limit)break;
      value+=c;
    }
    return value+"…";
  }
  function label(ctx,text,x,y,size,limit,color=colors.ink,bold=false){
    ctx.fillStyle=color;
    ctx.font=(bold?"700 ":"400 ")+size+"px Microsoft YaHei, system-ui, sans-serif";
    ctx.fillText(fitted(ctx,text.replace(/\s+/g," ").trim(),limit),x,y);
  }
  function box(ctx,n,fill,stroke,dashes=[]){
    ctx.beginPath();ctx.roundRect(n.x,n.y,n.w,n.h,9);
    ctx.fillStyle=fill;ctx.fill();
    ctx.strokeStyle=stroke;ctx.lineWidth=2;ctx.setLineDash(dashes);ctx.stroke();ctx.setLineDash([]);
  }
  function drawNode(ctx,n,items,active){
    const stroke=active?colors.accent:colors.rule;
    if(n.kind==="equipment"){
      box(ctx,n,"#edf4f7",active?colors.accent:"#7997a8",[8,5]);
      label(ctx,n.label,n.x+15,n.y+28,19,n.w-30,colors.muted,true);
      return;
    }
    const station=n.kind==="station",camera=n.kind==="camera";
    box(ctx,n,station?"#e4f4f2":camera?"#eef4f8":"#fff",stroke);
    if(active){
      ctx.strokeStyle=colors.accent;ctx.lineWidth=3;ctx.stroke();
    }
    const left=n.x+(camera?56:15);
    label(ctx,n.label||kinds[n.kind].name,left,n.y+(camera?39:32),camera?17:23,n.w-(left-n.x)-12,colors.ink,true);
    if(camera){
      ctx.fillStyle="#447188";ctx.fillRect(n.x+14,n.y+20,28,24);
      ctx.fillStyle="#b2d3dd";ctx.beginPath();ctx.arc(n.x+28,n.y+32,6,0,2*Math.PI);ctx.fill();
      return;
    }
    label(ctx,n.detail,n.x+15,n.y+59,17,n.w-30,colors.muted);
    if(station){
      const names=n.itemIds.map(key=>items.get(key)).filter(Boolean);
      if(names.length)label(ctx,names.slice(0,2).join("、")+(names.length>2?" 等 "+names.length+" 项":""),n.x+15,n.y+(n.detail.trim()?85:60),17,n.w-30,colors.accent);
    }
  }
  function render(canvas,scene,visualItems,{editing=false,active=null}={}){
    const ranges=scene.nodes.map(n=>({x:n.x,y:n.y,right:n.x+n.w,bottom:n.y+n.h}));
    const minX=Math.min(...ranges.map(n=>n.x)),maxX=Math.max(...ranges.map(n=>n.right));
    const w=editing?width:Math.max(650,maxX-minX+68);
    const left=editing?0:(minX+maxX-w)/2;
    const top=editing?0:Math.min(...ranges.map(n=>n.y))-88;
    const h=editing?Math.max(400,layoutHeight(scene)+82):Math.max(188,Math.max(...ranges.map(n=>n.bottom))-top+30);
    const scale=Math.min(2,3400/Math.max(w,h));
    const pixelsWide=Math.round(w*scale),pixelsHigh=Math.round(h*scale);
    if(canvas.width!==pixelsWide||canvas.height!==pixelsHigh){
      canvas.width=pixelsWide;canvas.height=pixelsHigh;
    }
    const ctx=canvas.getContext("2d");
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.fillStyle=editing?"#fafcfd":"#fff";ctx.fillRect(0,0,w,h);
    if(editing){
      ctx.strokeStyle="#e2edf1";ctx.lineWidth=1;
      ctx.beginPath();
      for(let x=28;x<w;x+=28){ctx.moveTo(x,0);ctx.lineTo(x,h);}
      for(let y=28;y<h;y+=28){ctx.moveTo(0,y);ctx.lineTo(w,y);}
      ctx.stroke();
      if(!scene.nodes.length){
        ctx.textAlign="center";
        label(ctx,"从上方添加设备框、工位或相机",w/2,h/2,26,w-48,colors.muted);
        ctx.textAlign="start";
      }
    }else{
      ctx.fillStyle="#193748";ctx.fillRect(0,0,w,5);
      label(ctx,"设备与工位总览",25,38,27,w-50,colors.ink,true);
      label(ctx,caption,25,65,18,w-50,colors.muted);
    }
    ctx.translate(-left,-top);
    const items=new Map(visualItems.map(t=>[t.id,t.name]));
    for(const n of scene.nodes)if(n.kind==="equipment")drawNode(ctx,n,items,n===active);
    for(const link of scene.links){
      const line=segment(scene,link);
      if(!line)continue;
      const {x,y,ex,ey,angle}=line;
      ctx.strokeStyle=link===active?colors.accent:"#527e91";
      ctx.lineWidth=link===active?4:3;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(ex,ey);
      ctx.lineTo(ex-12*Math.cos(angle-.55),ey-12*Math.sin(angle-.55));
      ctx.moveTo(ex,ey);ctx.lineTo(ex-12*Math.cos(angle+.55),ey-12*Math.sin(angle+.55));
      ctx.stroke();
    }
    for(const n of scene.nodes)if(n.kind!=="equipment")drawNode(ctx,n,items,n===active);
    return {width:w,height:h};
  }
  function image(project){
    const scene=project.overviewCanvas;
    if(!project.useOverviewCanvas||!scene?.nodes.length)return project.overview;
    const canvas=document.createElement("canvas");
    render(canvas,scene,project.items);
    return {name:"设备与工位总览图.png",data:canvas.toDataURL("image/png"),kind:"overview-canvas"};
  }
  return {kinds,caption,width,empty,move,resize,makeNode,addStations,valid,hit,render,image};
})();
