"use strict";

const BookDemo = (() => {
  const names=["螺丝漏装检测","金属表面划痕检测","双相机对位贴合"];
  const stations=["装配上料位","外观检测位","贴合工作位"];
  const data=[
    {
      goal:"检查装配盖板的四处螺丝是否齐全，圈注缺失的位置。",
      criteria:"四处均有螺丝为 OK，任一处漏装为 NG。项目指标以客户样件确认为准。",
      imaging:"相机垂直拍摄盖板，环形光布置在镜头下方，让螺丝头和空孔形成可比较的图像。",
      parameters:"示例视野 120 × 90 mm，工作距离约 200 mm。",
      nextStep:"请客户提供满装和四个漏装位置的样件，安排试拍。",
      steps:"产品停稳 → 拍摄盖板 → 检查四个位置 → 输出结果并指出漏装位置",
      conditions:"预留垂直安装空间，使用治具稳定盖板方向。",
      validation:"准备满装与四个位置分别漏装的样件，覆盖允许的摆放偏移和螺丝批次。",
      hardware:[["相机","全局快门面阵，相机型号待选","整件停稳后一次覆盖四处螺丝。"],["镜头","定焦镜头，焦距待试装","按盖板视野和可用工作距离确认。"],["光源","环形光，口径待选","用满装与漏装样件核对孔边和螺丝头的反光。"]]
    },{
      goal:"识别拉丝金属盖板有效区域内的划痕，标出缺陷所在区域。",
      criteria:"缺陷边界及最小可接受划痕由客户提供标准样件确认。",
      imaging:"相机正视表面，低角度条形光从侧面照射。沿、垂直两种拉丝方向分别试拍，比较缺陷和正常纹理。",
      parameters:"示例视野 95 × 60 mm。入射角、曝光和光源亮度按打光试验确定。",
      nextStep:"拿到边界样件后，对比不同打光方向下划痕与纹理的差别。",
      steps:"产品定位 → 打光拍摄 → 确认划痕位置 → 输出判定和标注图",
      conditions:"预留光源角度调整空间，控制环境杂光。",
      validation:"用合格样、边界样和明显缺陷样对照，检查不同批次表面反射与拉丝方向。",
      hardware:[["相机","面阵相机，分辨率待确认","由最小缺陷和视野决定所需采样。"],["镜头","低畸变定焦，焦距待试装","保证有效检测区域覆盖。"],["光源","低角度条形光，待打光验证","比较不同角度下划痕与纹理的可分辨性。"]]
    },{
      goal:"通过双 Mark 获取工件与贴合托盘的平面位置和角度，补偿夹持偏差。",
      criteria:"贴合允许偏差和重复定位目标由客户确认。示意图用于说明取像关系。",
      imaging:"上相机随末端夹具移动，抓取位一帧取两个 Mark。固定下相机拍摄夹持后的两个 Mark。贴合位分两帧各拍一个托盘 Mark，按各自取像位姿换算后求姿态。",
      parameters:"两台相机分别确认视野、工作距离和遮挡边界。",
      nextStep:"和机械确认下相机安装空间及夹具遮挡范围。",
      steps:"抓取位取像 → 固定下相机校正持件 → 托盘取像 → 补偿后贴合",
      conditions:"下相机固定在机架，核对夹具遮挡、停位空间与上下相机标定基准。",
      validation:"用独立样件检查平移与角度补偿，按同一工况记录重复定位偏差。",
      hardware:[["上相机","全局快门面阵，型号待选","用于抓取位工件及贴合位托盘取像。"],["固定下相机","全局快门面阵，型号待选","拍摄由夹具夹持的工件，测量夹持偏差。"],["镜头与光源","按两处安装空间分别试选","以 Mark 可见性和安装条件作为选型依据。"]]
    }
  ];
  function canvasImage(name,width,height,paint) {
    const canvas=document.createElement("canvas");
    canvas.width=width;canvas.height=height;
    paint(canvas.getContext("2d"));
    return {name,data:canvas.toDataURL("image/jpeg",.88)};
  }
  const font=(ctx,size,weight=400)=>ctx.font=weight+" "+size+"px Microsoft YaHei, system-ui, sans-serif";
  function box(c,x,y,w,h,fill,stroke="") {
    c.beginPath();c.roundRect(x,y,w,h,8);c.fillStyle=fill;c.fill();
    if(stroke){c.strokeStyle=stroke;c.lineWidth=2;c.stroke();}
  }
  function label(c,text,x,y,size=22,color="#214053",weight=400) {
    font(c,size,weight);c.fillStyle=color;c.fillText(text,x,y);
  }
  function overview() {
    return canvasImage("模拟工位总览",1400,565,c=>{
      c.fillStyle="#102c40";c.fillRect(0,0,1400,565);
      c.strokeStyle="#22495b";c.lineWidth=1;
      for(let x=0;x<1400;x+=32){c.beginPath();c.moveTo(x,0);c.lineTo(x,565);c.stroke();}
      for(let y=0;y<565;y+=32){c.beginPath();c.moveTo(0,y);c.lineTo(1400,y);c.stroke();}
      label(c,"装配线视觉工位",42,56,32,"#f4fbff",700);
      label(c,"模拟布局 · 俯视示意",43,89,20,"#b2cad3");
      label(c,"工件流向",1238,130,23,"#9be2df",700);
      c.strokeStyle="#75cbc8";c.lineWidth=2;c.beginPath();c.moveTo(45,147);c.lineTo(1342,147);
      c.lineTo(1328,140);c.moveTo(1342,147);c.lineTo(1328,154);c.stroke();
      box(c,44,205,1312,121,"#1c4154","#4f7888");
      c.strokeStyle="#3a6274";c.lineWidth=3;
      for(let x=66;x<1347;x+=33){c.beginPath();c.moveTo(x,222);c.lineTo(x,310);c.stroke();}
      for(const [i,x] of [247,700,1153].entries()){
        c.fillStyle="#56879a";c.fillRect(x-13,173,26,36);
        box(c,x-72,215,144,101,"#cbdadd","#edf5f4");
        c.strokeStyle="#0a797f";c.lineWidth=3;c.strokeRect(x-59,226,118,78);
        if(i===0){
          for(const [dx,dy] of [[-41,-25],[41,-25],[-41,25],[41,25]]){
            c.beginPath();c.arc(x+dx,266+dy,9,0,Math.PI*2);c.fillStyle="#214c5e";c.fill();
            c.strokeStyle="#d6e8ee";c.lineWidth=2;c.beginPath();c.moveTo(x+dx-4,266+dy);c.lineTo(x+dx+4,266+dy);c.stroke();
          }
        }else if(i===1){
          c.strokeStyle="#89a9b3";c.lineWidth=2;
          for(let y=236;y<303;y+=7){c.beginPath();c.moveTo(x-50,y);c.lineTo(x+49,y);c.stroke();}
          c.strokeStyle="#865022";c.lineWidth=4;c.beginPath();c.moveTo(x-27,283);c.lineTo(x+35,246);c.stroke();
        }else{
          c.strokeStyle="#00717c";c.lineWidth=2;c.beginPath();c.moveTo(x-38,271);c.lineTo(x+38,255);c.stroke();
          for(const [dx,y] of [[-38,271],[38,255]]){
            c.beginPath();c.arc(x+dx,y,9,0,Math.PI*2);c.fillStyle="#234d60";c.fill();
            c.beginPath();c.arc(x+dx,y,3,0,Math.PI*2);c.fillStyle="#fff";c.fill();
          }
        }
        c.strokeStyle="#75cbc8";c.lineWidth=2;c.beginPath();c.moveTo(x,326);c.lineTo(x,365);c.stroke();
        c.beginPath();c.arc(x,365,4,0,Math.PI*2);c.fillStyle="#9be2df";c.fill();
        label(c,stations[i],x-137,416,26,"#a8e8e4",700);
        label(c,names[i],x-137,456,32,"#f5fbff",700);
      }
      label(c,"实际安装位置、相机视野与设备尺寸以项目确认资料为准",43,529,20,"#b2cad3");
    });
  }
  function alignmentShots(item) {
    if(item.type!==Book.types[3]||item.imaging.trim()!==data[2].imaging||item.steps.trim()!==data[2].steps)return null;
    return [
      {station:"抓取位",camera:"随动上相机",frames:[[1,2]],capture:"1 张图 · 工件双 Mark",use:"确定抓取前工件位姿"},
      {station:"下相机检测位",camera:"机架固定下相机",frames:[[1,2]],capture:"1 张图 · 工件双 Mark",use:"测量工件夹持偏差"},
      {station:"贴合位",camera:"随动上相机",frames:[[1],[2]],capture:"2 张图 · 各取 1 个托盘 Mark",use:"合成托盘位姿，计算补偿"}
    ];
  }
  function image(index,effect=false) {
    return canvasImage(effect?"模拟成像图":"模拟产品标注图",720,370,c=>{
      const angle=index===2?(effect?.14:0):-.06;
      const bg=c.createRadialGradient(354,177,20,357,178,430);
      bg.addColorStop(0,"#40505a");bg.addColorStop(1,"#14222d");
      c.fillStyle=bg;c.fillRect(0,0,720,370);
      c.save();c.translate(360,174);c.rotate(angle);
      c.shadowColor="#0d151d";c.shadowBlur=22;c.shadowOffsetY=8;
      const plate=c.createLinearGradient(-234,-100,234,100);
      plate.addColorStop(0,"#788893");plate.addColorStop(.45,index===1?"#a0a6af":"#d6dfe1");plate.addColorStop(1,"#6c7d88");
      box(c,-220,-109,440,218,plate);c.shadowBlur=0;c.shadowOffsetY=0;
      c.save();c.clip();
      c.lineWidth=1;
      for(let y=-108;y<=109;y+=3){
        c.strokeStyle=y%4?"#ffffff22":"#3b4b6328";c.beginPath();c.moveTo(-223,y);c.lineTo(223,y+2);c.stroke();
      }
      c.restore();
      if(index===0){
        for(const [x,y,missing] of [[-158,-64,false],[158,-64,effect],[-158,64,false],[158,64,false]]){
          c.beginPath();c.arc(x,y,18,0,Math.PI*2);c.fillStyle="#33424a";c.fill();
          if(!missing){
            c.beginPath();c.arc(x,y,14,0,Math.PI*2);c.fillStyle="#aabac2";c.fill();
            c.strokeStyle="#495761";c.lineWidth=3;c.beginPath();c.moveTo(x-8,y);c.lineTo(x+8,y);c.stroke();
          }
        }
      }else if(index===1){
        c.strokeStyle=effect?"#fff5db":"#bbc1c7";c.lineWidth=effect?4:2;
        c.beginPath();c.moveTo(-74,59);c.lineTo(96,-30);c.stroke();
      }else{
        for(const x of [-148,146]){
          c.beginPath();c.arc(x,0,15,0,Math.PI*2);c.fillStyle="#1d2c35";c.fill();
          c.beginPath();c.arc(x,0,6,0,Math.PI*2);c.fillStyle="#fff";c.fill();
        }
      }
      c.restore();
      const cyan="#8cece0",amber="#ffbe71";
      c.lineWidth=3;c.strokeStyle=cyan;
      if(index===0){
        for(const [x,y,missing] of [[-158,-64,false],[158,-64,effect],[-158,64,false],[158,64,false]]){
          const px=360+x*Math.cos(angle)-y*Math.sin(angle);
          const py=174+x*Math.sin(angle)+y*Math.cos(angle);
          c.beginPath();c.arc(px,py,25,0,Math.PI*2);c.strokeStyle=missing?amber:cyan;c.stroke();
          if(missing){
            c.beginPath();c.moveTo(px+23,py-13);c.lineTo(px+50,py-34);c.lineTo(px+96,py-34);c.stroke();
            label(c,"漏装",px+55,py-42,21,amber,700);
          }
        }
        label(c,effect?"NG · 单点漏装":"OK · 四点满装",22,38,25,effect?amber:cyan,700);
      }else if(index===1){
        if(effect){
          c.drawImage(c.canvas,302,151,145,98,518,67,184,124);
          c.strokeRect(518,67,184,124);
          c.beginPath();c.moveTo(448,151);c.lineTo(518,89);c.stroke();
          label(c,"缺陷局部",522,57,21,cyan,700);
        }
        c.strokeRect(277,123,181,120);
        label(c,effect?"低角度照明示意":"工件表面与检测区域",22,38,24,cyan,700);
      }else{
        c.save();c.translate(360,174);c.rotate(angle);
        c.setLineDash([8,5]);c.beginPath();c.moveTo(-126,0);c.lineTo(124,0);c.stroke();c.setLineDash([]);
        for(const x of [-148,146]){
          c.beginPath();c.arc(x,0,22,0,Math.PI*2);c.stroke();
        }
        c.restore();
        label(c,effect?"双 Mark 连线 · 取像示意":"工件基准 · 双 Mark 位置",22,38,24,cyan,700);
      }
      label(c,"模拟示意",20,346,20,"#d6e9ef");
    });
  }
  function installation(index) {
    return canvasImage("模拟安装关系示意",720,370,c=>{
      c.fillStyle="#edf4f7";c.fillRect(0,0,720,370);
      for(let x=20;x<720;x+=26){
        c.strokeStyle="#dce8ed";c.lineWidth=1;c.beginPath();c.moveTo(x,0);c.lineTo(x,370);c.stroke();
      }
      const multi=index===2;
      const cx=multi?218:350;
      const camera=(x,y,name)=>{
        box(c,x-35,y,70,45,"#264b60");
        c.fillStyle="#a3c0cc";c.fillRect(x-14,y+43,28,16);
        label(c,name,x+48,y+31,20,"#245166",700);
      };
      camera(cx,65,multi?"随动上相机":"上方相机");
      c.fillStyle="#b5ddd9";c.beginPath();c.moveTo(cx,133);c.lineTo(cx-68,229);c.lineTo(cx+68,229);c.fill();
      box(c,multi?112:214,221,multi?307:290,24,"#627d8b");
      label(c,multi?"夹持工件 / 托盘":"工件与定位面",multi?122:220,275,22,"#2d4c5e",700);
      if(multi){
        box(c,528,250,70,45,"#264b60");
        c.fillStyle="#a3c0cc";c.fillRect(550,235,27,17);
        label(c,"固定下相机",505,324,22,"#245166",700);
        c.fillStyle="#b5ddd9";c.beginPath();c.moveTo(564,232);c.lineTo(513,174);c.lineTo(615,174);c.fill();
        box(c,514,163,100,20,"#627d8b");
        label(c,"夹具持件",511,151,21);
      }else if(index===1){
        c.save();c.translate(149,190);c.rotate(-.32);box(c,-24,-12,82,20,"#0b7476");c.restore();
        c.fillStyle="#9bd3d4";c.beginPath();c.moveTo(206,185);c.lineTo(318,220);c.lineTo(383,221);c.fill();
        label(c,"低角度条形光",31,154,20,"#0a696c",700);
      }else{
        box(c,266,154,57,17,"#0b7476");box(c,377,154,57,17,"#0b7476");
        label(c,"环形光",451,172,22,"#0a696c",700);
      }
      label(c,"安装示意，尺寸与方向以现场确认为准",30,343,19,"#527083");
    });
  }
  function create() {
    const p=Book.project("精密盖板装配线");
    p.demo=true;
    p.customer="模拟客户";
    p.goal="同一条装配线需要完成螺丝有无、金属表面划痕和双相机对位三项视觉任务。各工位按自己的检测目标确定安装与成像方案。";
    p.overview=overview();
    p.items=names.map((name,i)=>{
      const t={...Book.item(name,Book.types[i===2?3:i]),...data[i]};
      t.station=stations[i];t.captureState="模拟示意";
      t.hardware=data[i].hardware.map(([device,spec,reason])=>({device,spec,reason}));
      t.target=image(i);t.setup=installation(i);t.effect=image(i,true);
      return t;
    });
    return p;
  }
  return {create,alignmentShots};
})();
