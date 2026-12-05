"use strict";

const OpticalSketch=(()=>{
  const directions=["俯拍","侧拍"];
  const lights=["待选光源","环形光","同轴光","低角度光","背光"];
  const bases=["工程暂估","待客户确认","已确认"];
  const required=["width","height","margin","distance"];
  const optional=["sensorWidth","sensorHeight","focal"];
  const defaults={width:80,height:50,margin:10,distance:200,direction:directions[0],light:lights[0],lightHeight:null,basis:bases[0],sensorWidth:null,sensorHeight:null,focal:null};
  const length=(n,min)=>Number.isFinite(n)&&n>=min&&n<=100000;
  const valid=p=>p!=null&&required.every(k=>length(p[k],k==="margin"?0:.01))
    && optional.every(k=>p[k]===null||length(p[k],.01))
    && directions.includes(p.direction)&&lights.includes(p.light)&&(p.lightHeight==null||length(p.lightHeight,0))
    && (p.basis===undefined||bases.includes(p.basis));
  function fromForm(data){
    const number=key=>{const value=data.get(key);return value===null||!value.trim()?null:Number(value);};
    const light=data.get("light");
    return {...Object.fromEntries([...required,...optional].map(k=>[k,number(k)])),direction:data.get("direction"),light,
      lightHeight:light===lights[0]?null:number("lightHeight"),basis:data.get("basis")??bases[0]};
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
  const lightHeightLabel=p=>p.light===lights[0]?"":p.lightHeight==null?"光源安装高度待定":
    "光源安装高度 "+mm(p.lightHeight)+(p.light==="背光"?"（检测面背侧）":"（距检测面）");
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
    const lightHeight=lightHeightLabel(p);
    if(lightHeight)lines.push(lightHeight);
    return {summary:[installation,geometry,lightHeight].filter(Boolean).join("\n"),text:lines.join("\n")};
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
      text("请检查检测区域、工作距离、余量和选填尺寸。",26,140,25,palette.muted);
      return;
    }
    rect(26,98,649,402,"#f3f8f9",palette.rule);
    rect(694,98,380,402,"#f3f8f9",palette.rule);
    text("安装布局  /  "+p.direction,44,137,23,palette.ink,true);
    text("相机视野覆盖",714,137,23,palette.ink,true);

    const top=p.direction===directions[0];
    const travel=(top?107:158)+(top?29:160)*p.distance/(p.distance+240);
    const reach=30+65*result.target.width/(result.target.width+p.distance);
    const origin=top?[313,249]:[205,285];
    const xy=(u,v)=>top?[origin[0]+v,origin[1]+u]:[origin[0]+u,origin[1]+v];
    const axisLine=(u1,v1,u2,v2,color,w,dash)=>line(...xy(u1,v1),...xy(u2,v2),color,w,dash);
    const ray=(u1,v1,u2,v2)=>arrow(...xy(u1,v1),...xy(u2,v2),palette.amber);
    function axialRect(u,v,depth,width,fill,stroke){
      const [x,y]=xy(u,v);
      rect(x,y,top?width:depth,top?depth:width,fill,stroke);
    }
    function dimension(from,to,offset,color){
      axisLine(from,offset,to,offset,color,2);
      axisLine(from,offset-7,from,offset+7,color,2);
      axisLine(to,offset-7,to,offset+7,color,2);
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
    const offset=top?-163:132;
    dimension(0,travel,offset,palette.muted);
    if(top){
      c.save();c.translate(origin[0]+offset-15,origin[1]+travel);c.rotate(-Math.PI/2);
      text("WD "+mm(p.distance),2,0,20);c.restore();
    }else text("工作距离 "+mm(p.distance),196,445,20);
    if(p.light===lights[0]){
      c.setLineDash([5,4]);
      rect(44,447,238,35,"#f7fafb","#8399a4");
      c.setLineDash([]);
      text("光源与安装位置待定",54,471,19,palette.muted);
    }else{
      // The default spacing illustrates the light type until the user supplies a height.
      const exampleRatio={"环形光":.72,"同轴光":.58,"低角度光":.19,"背光":.16};
      const ratio=p.lightHeight==null?exampleRatio[p.light]:p.lightHeight/p.distance;
      const u=p.light==="背光"?travel+19+(top?47:63)*ratio/(ratio+.5):
        ratio<=1?travel*(1-ratio):-(top?30:44)*(ratio-1)/ratio;
      const lamp="#f3d7b5",amber=palette.amber;
      if(p.light==="环形光"){
        const inner=32+reach*Math.max(0,u/travel);
        axialRect(u-11,-inner-23,11,23,lamp,amber);
        axialRect(u-11,inner,11,23,lamp,amber);
        ray(u,-inner-11,travel,-reach*.58);
        ray(u,inner+11,travel,reach*.58);
      }else if(p.light==="同轴光"){
        axialRect(u-10,34,20,27,lamp,amber);
        axisLine(u-12,12,u+12,-12,amber,3);
        ray(u,34,u,0);
        if(u<travel)ray(u,0,travel,0);
      }else if(p.light==="低角度光"){
        const v=-Math.max(85,reach+26);
        const start=xy(u,v),end=xy(travel,reach*.2);
        c.save();c.translate(...start);
        c.rotate(Math.atan2(end[1]-start[1],end[0]-start[0]));
        rect(-16,-11,16,22,lamp,amber);
        c.restore();
        ray(u,v,travel,reach*.2);
      }else{
        axialRect(u,-reach-14,9,2*reach+28,lamp,amber);
        ray(u,-reach*.68,travel+15,-reach*.68);
        ray(u,reach*.68,travel+15,reach*.68);
      }
      text(p.light,44,481,20,amber,true);
      text(lightHeightLabel(p),174,481,19,p.lightHeight==null?palette.muted:amber,false,470);
      if(p.lightHeight!=null){
        const gauge=top?171:-118;
        dimension(u,travel,gauge,amber);
        const [hx,hy]=xy((u+travel)/2,gauge);
        text("H",top?hx+10:hx-6,top?hy+6:hy-9,18,amber,true);
      }
    }
    line(28,519,53,519,palette.cyan,2.5);
    text("相机视野",61,525,17,palette.muted);
    if(p.light!==lights[0]){
      arrow(150,519,177,519,palette.amber);
      text("照明方向",186,525,17,palette.muted);
      if(p.lightHeight!=null)text("H  光源安装高度",292,525,17,palette.muted);
    }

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
    text(note,27,551,22,result.covers===false?palette.amber:palette.ink,true);
    text(result.estimate?"普通定焦镜头初估 · 覆盖判断以视野中心对准为前提":"相机与镜头规格待确认，覆盖范围需实拍复核",27,574,19,palette.muted);
  }
  return {directions,lights,bases,defaults,valid,fromForm,calculate,dims,describe,lightHeightLabel,render};
})();
