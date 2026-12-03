"use strict";

const OverviewEditor=(()=>{
  const C=OverviewCanvas,h=Drawing.esc;
  function mount(root,scene,items,groups,apply){
    const tools=Object.entries(C.kinds).map(([key,kind])=>'<button type="button" data-overview-add="'+key+'">＋ '+kind.name+'</button>').join("");
    root.innerHTML='<div class="overview-tools actions" aria-label="画布工具">'+tools+
      '<button type="button" id="overview-link-tool" aria-pressed="false">连接箭头</button>'+
      (items.length?'<button type="button" id="overview-add-stations">补入已有工位</button>':"")+'</div>'+
      '<p class="hint muted" id="overview-status" role="status"></p>'+
      '<div class="overview-workspace"><div class="overview-board"><canvas id="overview-drawing" tabindex="0" aria-label="设备与工位布局，方向键可以移动选中的元素"></canvas></div>'+
      '<aside class="overview-inspector"><label class="field"><span>画布元素</span><select id="overview-selection"></select></label><div id="overview-properties" class="stack"></div></aside></div>';
    const get=id=>root.querySelector("#"+id);
    const canvas=get("overview-drawing"),board=root.querySelector(".overview-board");
    const status=get("overview-status"),picker=get("overview-selection"),props=get("overview-properties");
    const linkTool=get("overview-link-tool");
    let active=null,connecting=false,origin=null,drag=null,view;
    const title=n=>n?.label.trim()||C.kinds[n?.kind]?.name||"工位";
    const linkTitle=l=>title(scene.nodes.find(n=>n.id===l.from))+" → "+title(scene.nodes.find(n=>n.id===l.to));
    const describe=()=>connecting?(origin?"已选 "+title(origin)+"，请选择箭头终点。":"请在画布上选择箭头起点，再选终点。"):
      "拖动元素调整位置。"+C.caption+"。";
    function paint(){
      view=C.render(canvas,scene,items,{editing:true,active:origin||active});
    }
    function refreshPicker(){
      picker.innerHTML='<option value="">选择元素</option>'+scene.nodes.map((n,i)=>'<option value="n'+i+'"'+(active===n?" selected":"")+'>'+h(title(n))+'</option>').join("")+
        scene.links.map((l,i)=>'<option value="l'+i+'"'+(active===l?" selected":"")+'>'+h(linkTitle(l))+'</option>').join("");
    }
    function inspector(){
      if(!active){props.innerHTML="";return;}
      const remove='<button type="button" id="overview-remove" class="text danger">'+(active.kind?"移除此元素":"移除此箭头")+'</button>';
      if(!active.kind){props.innerHTML='<p class="hint">'+h(linkTitle(active))+'</p>'+remove;return;}
      const field=(key,name,value,max)=>'<label class="field"><span>'+name+'</span><input data-overview-field="'+key+'" maxlength="'+max+'" value="'+h(value)+'"></label>';
      const size=(key,name,min,max)=>'<label class="field"><span>'+name+'</span><input type="number" data-overview-size="'+key+'" min="'+min+'" max="'+max+'" value="'+active[key]+'"></label>';
      const links=active.kind==="station"&&items.length?
        '<fieldset class="overview-items"><legend>关联视觉项</legend>'+items.map(t=>'<label><input type="checkbox" data-overview-item="'+h(t.id)+'"'+(active.itemIds.includes(t.id)?" checked":"")+'><span>'+h(t.name)+
          (t.station.trim()?'<small>'+h(t.station.trim())+'</small>':"")+'</span></label>').join("")+'</fieldset>':"";
      props.innerHTML=field("label","名称",active.label,100)+
        (active.kind==="station"?field("detail","拍摄或检测内容",active.detail,180):"")+
        (active.kind==="equipment"?'<div class="overview-size">'+size("w","画布宽度",180,C.width-16)+size("h","画布高度",100,900)+'</div>':"")+
        links+remove;
    }
    function refresh(message=describe()){
      status.textContent=message;
      linkTool.setAttribute("aria-pressed",String(connecting));
      canvas.classList.toggle("overview-connecting",connecting);
      apply.disabled=!scene.nodes.length;
      paint();refreshPicker();inspector();
    }
    function removeActive(){
      const node=active;
      if(!node)return;
      if(node.kind){
        scene.nodes=scene.nodes.filter(n=>n!==node);
        scene.links=scene.links.filter(l=>l.from!==node.id&&l.to!==node.id);
      }else scene.links=scene.links.filter(l=>l!==node);
      if(origin===node)origin=null;
      active=null;refresh();
    }
    function select(target){
      active=target;connecting=false;origin=null;refresh();
    }
    const coordinate=e=>{
      const r=canvas.getBoundingClientRect();
      return {x:(e.clientX-r.left)*view.width/r.width,y:(e.clientY-r.top)*view.height/r.height};
    };
    root.addEventListener("click",e=>{
      const button=e.target.closest("button");
      if(!button)return;
      const kind=button.dataset.overviewAdd;
      if(kind){
        const perPixel=view.width/canvas.clientWidth;
        const bump=scene.nodes.length%5*18;
        const node=C.makeNode(kind,view.width/2-C.kinds[kind].w/2+bump,Math.max(95,board.scrollTop*perPixel+40)+bump);
        scene.nodes.push(node);select(node);canvas.focus({preventScroll:true});return;
      }
      if(button===linkTool){connecting=!connecting;origin=null;refresh();canvas.focus({preventScroll:true});}
      if(button.id==="overview-remove")removeActive();
      if(button.id==="overview-add-stations"){
        const before=scene.nodes.length;
        const count=C.addStations(scene,groups);
        if(scene.nodes.length>before)active=scene.nodes[before];
        connecting=false;origin=null;
        refresh(count?"已关联 "+count+" 项视觉检测。":"已有视觉项均已关联。");
        if(scene.nodes.length>before)board.scrollTop=Math.max(0,active.y*canvas.clientWidth/view.width-24);
      }
    });
    root.addEventListener("input",e=>{
      const key=e.target.dataset.overviewField;
      if(!key||!active?.kind)return;
      active[key]=e.target.value;
      paint();refreshPicker();
    });
    root.addEventListener("change",e=>{
      const target=e.target;
      if(target===picker){
        const value=target.value,list=value.startsWith("n")?scene.nodes:scene.links;
        select(value?list[Number(value.slice(1))]:null);
        return;
      }
      if(!active?.kind)return;
      const size=target.dataset.overviewSize;
      if(size){
        const w=size==="w"?target.valueAsNumber:active.w;
        const height=size==="h"?target.valueAsNumber:active.h;
        if(Number.isFinite(w)&&Number.isFinite(height))C.resize(active,w,height);
        target.value=active[size];paint();return;
      }
      const itemId=target.dataset.overviewItem;
      if(itemId){
        if(target.checked)active.itemIds.push(itemId);
        else active.itemIds=active.itemIds.filter(key=>key!==itemId);
        paint();
      }
    });
    root.addEventListener("keydown",e=>{
      if(e.key==="Enter"&&e.target.tagName==="INPUT")e.preventDefault();
    });
    canvas.addEventListener("pointerdown",e=>{
      if(e.button!==0)return;
      const point=coordinate(e),hit=C.hit(scene,point.x,point.y);
      if(connecting){
        if(!hit?.kind)return;
        if(!origin){origin=hit;refresh();return;}
        if(hit===origin){status.textContent="请选择另一个元素作为终点。";return;}
        const existing=scene.links.find(l=>l.from===origin.id&&l.to===hit.id);
        const link=existing||{from:origin.id,to:hit.id};
        if(!existing)scene.links.push(link);
        select(link);return;
      }
      select(hit);
      if(hit?.kind){
        drag={pointer:e.pointerId,dx:point.x-hit.x,dy:point.y-hit.y,node:hit};
        if(e.isTrusted)canvas.setPointerCapture(e.pointerId);
      }
      canvas.focus({preventScroll:true});
    });
    canvas.addEventListener("pointermove",e=>{
      if(drag?.pointer!==e.pointerId)return;
      const point=coordinate(e);
      C.move(drag.node,point.x-drag.dx,point.y-drag.dy);paint();
    });
    for(const event of ["pointerup","pointercancel","lostpointercapture"]){
      canvas.addEventListener(event,e=>{if(drag?.pointer===e.pointerId)drag=null;});
    }
    canvas.addEventListener("keydown",e=>{
      if(e.key==="Delete"&&active){e.preventDefault();removeActive();return;}
      const delta=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]})[e.key];
      if(delta&&active?.kind){
        e.preventDefault();
        const step=e.shiftKey?16:4;
        C.move(active,active.x+delta[0]*step,active.y+delta[1]*step);paint();
      }
    });
    refresh();
  }
  return {mount};
})();
