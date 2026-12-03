"use strict";

const OpticalSketch=(()=>{
  const directions=["俯拍","侧拍"];
  const lights=["待选光源","环形光","同轴光","低角度光","背光"];
  const bases=["工程暂估","待客户确认","已确认"];
  const required=["width","height","margin","distance"];
  const optional=["sensorWidth","sensorHeight","focal"];
  const defaults={width:80,height:50,margin:10,distance:200,direction:directions[0],light:lights[0],basis:bases[0],sensorWidth:null,sensorHeight:null,focal:null};
  const length=(n,min)=>Number.isFinite(n)&&n>=min&&n<=100000;
  const valid=p=>p!=null&&required.every(k=>length(p[k],k==="margin"?0:.01))
    && optional.every(k=>p[k]===null||length(p[k],.01))
    && directions.includes(p.direction)&&lights.includes(p.light)&&(p.basis===undefined||bases.includes(p.basis));
  function fromForm(data){
    const number=key=>{const value=data.get(key);return value===null||!value.trim()?null:Number(value);};
    return {...Object.fromEntries([...required,...optional].map(k=>[k,number(k)])),direction:data.get("direction"),light:data.get("light"),basis:data.get("basis")??bases[0]};
  }
  function calculate(p){
    if(!valid(p))return null;
    const target={width:p.width+2*p.margin,height:p.height+2*p.margin};
    const estimate=optional.every(k=>p[k]!==null)?{width:p.distance*p.sensorWidth/p.focal,height:p.distance*p.sensorHeight/p.focal}:null;
    return {target,estimate,covers:estimate?estimate.width+1e-9>=target.width&&estimate.height+1e-9>=target.height:null};
  }
  const n=value=>value.toLocaleString("zh-CN",{maximumFractionDigits:2,useGrouping:false});
  const dims=p=>n(p.width)+" × "+n(p.height)+" mm";
  const mm=value=>n(value)+" mm";
  const basisLabel=p=>p.basis===undefined||p.basis===bases[0]?"尺寸与工作距离为工程暂估":"尺寸与工作距离"+p.basis;
  function describe(p){
    const result=calculate(p);
    if(!result)return null;
    const installation=p.direction+" · "+p.light;
    const geometry="目标视野 "+dims(result.target)+" · 工作距离 "+mm(p.distance);
    const lines=[
      installation+" · "+basisLabel(p),
      "检测区域 "+dims(p)+" · 每侧预留 "+mm(p.margin),
      geometry
    ];
    if(result.estimate)lines.push("估算视野 "+dims(result.estimate)+(result.covers?"（估算覆盖目标）":"（覆盖不足，待复核）"));
    return {summary:installation+"\n"+geometry,text:lines.join("\n")};
  }
  const palette={ink:"#162f40",muted:"#4e6676",rule:"#ccdce3",cyan:"#0b737c",amber:"#975827",green:"#24775b"};
  function render(canvas,p){
    const result=calculate(p);
    const c=canvas.getContext("2d");
    canvas.width=1100;canvas.height=594;
    const line=(x,y,u,v,color=palette.rule,w=2,dash=[])=>{
      c.strokeStyle=color;c.lineWidth=w;c.setLineDash(dash);
      c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();c.setLineDash([]);
    };
    const text=(value,x,y,size=22,color=palette.ink,bold=false,maxWidth=1100-x-24)=>{
      c.fillStyle=color;c.font=(bold?"700 ":"400 ")+size+"px Microsoft YaHei, sans-serif";
      c.fillText(value,x,y,maxWidth);
    };
    const rect=(x,y,w,h,fill,stroke)=>{
      if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}
      if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.strokeRect(x,y,w,h);}
    };
    const arrow=(x,y,u,v,color)=>{
      line(x,y,u,v,color,2.5);
      const a=Math.atan2(v-y,u-x);
      line(u,v,u-9*Math.cos(a-.6),v-9*Math.sin(a-.6),color,2.5);
      line(u,v,u-9*Math.cos(a+.6),v-9*Math.sin(a+.6),color,2.5);
    };
    rect(0,0,1100,594,"#fff");
    rect(0,0,1100,6,"#19475b");
    text("工业视觉安装示意",26,45,30,palette.ink,true);
    text((result?basisLabel(p)+" · ":"")+"方案示意 · 待实物验证 · 非比例绘制",26,76,20,palette.muted);
    if(!result){
      text("请补齐有效的检测区域、余量与工作距离。",26,140,25,palette.muted);
      return;
    }
    rect(26,98,649,402,"#f3f8f9",palette.rule);
    rect(694,98,380,402,"#f3f8f9",palette.rule);
    text("安装布局  /  "+p.direction,44,137,23,palette.ink,true);
    text("检测面覆盖",714,137,23,palette.ink,true);

    const top=p.direction===directions[0];
    const travel=(top?90:142)+(top?96:225)*p.distance/(p.distance+240);
    const reach=30+65*result.target.width/(result.target.width+p.distance);
    const origin=top?[326,260]:[211,303];
    const xy=(u,v)=>top?[origin[0]+v,origin[1]+u]:[origin[0]+u,origin[1]+v];
    const axisLine=(u1,v1,u2,v2,color,w,dash)=>line(...xy(u1,v1),...xy(u2,v2),color,w,dash);
    const ray=(u1,v1,u2,v2)=>arrow(...xy(u1,v1),...xy(u2,v2),palette.amber);
    function axialRect(u,v,depth,width,fill){
      const [x,y]=xy(u,v);
      rect(x,y,top?width:depth,top?depth:width,fill);
    }
    c.fillStyle="#0b737c16";
    c.beginPath();c.moveTo(...xy(0,0));c.lineTo(...xy(travel,-reach));c.lineTo(...xy(travel,reach));c.closePath();c.fill();
    axisLine(0,0,travel,-reach,palette.cyan,2.5);
    axisLine(0,0,travel,reach,palette.cyan,2.5);
    axisLine(0,0,travel,0,palette.cyan,1.5,[6,6]);
    axialRect(-73,-40,46,80,"#24495d");
    axialRect(-27,-22,27,44,"#597c8c");
    axialRect(travel,-reach-19,17,(reach+19)*2,"#607a87");
    text("相机与镜头",top?384:85,top?216:243,22,palette.muted,true);
    const [qx,qy]=xy(travel,reach+21);
    text("检测面",top?qx+2:qx+24,top?qy+13:qy+4,21);
    const offset=top?-164:145;
    axisLine(0,offset,travel,offset,palette.muted,2);
    axisLine(0,offset-8,0,offset+8,palette.muted,2);
    axisLine(travel,offset-8,travel,offset+8,palette.muted,2);
    if(top){
      c.save();c.translate(origin[0]+offset-15,origin[1]+travel);c.rotate(-Math.PI/2);
      text("WD "+mm(p.distance),2,0,20);c.restore();
    }else text("工作距离 "+mm(p.distance),196,477,21);
    if(p.light==="环形光"){
      axialRect(16,-61,9,30,palette.amber);axialRect(16,31,9,30,palette.amber);
      ray(26,-55,travel,-reach*.6);ray(26,55,travel,reach*.6);
    }else if(p.light==="同轴光"){
      axialRect(21,32,24,20,palette.amber);
      axisLine(32,32,32,0,palette.amber,2);
      ray(32,0,travel,0);
    }else if(p.light==="低角度光"){
      axialRect(travel-33,-reach-31,13,24,palette.amber);
      ray(travel-23,-reach-16,travel,reach*.35);
    }else if(p.light==="背光"){
      axialRect(travel+38,-reach-10,10,2*reach+20,palette.amber);
      ray(travel+37,-reach*.7,travel+17,-reach*.7);
      ray(travel+37,reach*.7,travel+17,reach*.7);
    }
    text(p.light,44,469,21,palette.amber,true);

    const safe=218/Math.max(result.target.width,result.target.height,result.estimate?.width||0,result.estimate?.height||0);
    function outline(size,stroke,fill,dash){
      const w=size.width*safe,h=size.height*safe;
      c.setLineDash(dash);
      rect(884-w/2,276-h/2,w,h,fill,stroke);
      c.setLineDash([]);
    }
    outline(result.target,palette.cyan,"#cfecee44",[]);
    outline(p,"#738792","#cddbe25c",[]);
    if(result.estimate)outline(result.estimate,palette.green,"",[7,5]);
    text("检测区域  "+dims(p),716,416,19,palette.muted,false,340);
    text("目标视野  "+dims(result.target),716,446,22,palette.cyan,true,340);
    if(result.estimate)text("估算视野  "+dims(result.estimate),716,476,21,palette.green,true,340);
    const note=result.estimate?(result.covers?"估算覆盖目标视野":"估算视野不足，请复核选型"):"按目标视野绘制";
    text(note,27,542,24,result.covers===false?palette.amber:palette.ink,true);
    text(result.estimate?"普通定焦镜头初估 · 覆盖判断以视野中心对准为前提":"相机与镜头规格待确认，覆盖范围需实拍复核",27,574,19,palette.muted);
  }
  return {directions,lights,bases,defaults,valid,fromForm,calculate,dims,describe,render};
})();
