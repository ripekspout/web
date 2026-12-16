const src=u=>(self.PACK||{})[u]||u;
// Draws one frame of a bag turntable on a canvas. Frames load only when their bag is first asked for.
const sets={};
function load(name,n){
  if(!sets[name]){sets[name]=Array.from({length:n},(_,i)=>{const im=new Image;im.src=src(`img/${name}_${String(i).padStart(2,'0')}.webp`);return im})}
  return sets[name];
}
function spinner(canvas,n){
  const x=canvas.getContext('2d');let frame=0,set=null,raf=0;
  const wrap=f=>((Math.round(f)%n)+n)%n;
  function paint(){raf=0;const im=set[wrap(frame)];if(im.complete&&im.naturalWidth){x.clearRect(0,0,canvas.width,canvas.height);x.drawImage(im,0,0,canvas.width,canvas.height)}else im.onload=ask}
  function ask(){if(!raf)raf=requestAnimationFrame(paint)}
  const still=matchMedia('(prefers-reduced-motion: reduce)');
  const api={
    show(name){set=load(name,n);ask()},
    get frame(){return frame},set frame(f){frame=f;ask()},
    // one full turn; the bag changes when it is side-on, where every bag is thin
    turnTo(name){
      const next=load(name,n);if(!set||still.matches){set=next;frame=0;ask();return}
      const from=set,start=performance.now(),f0=frame%n,id=api.id=(api.id||0)+1,side=n/4;
      const step=now=>{if(api.id!==id)return;const t=Math.min(1,(now-start)/900),e=1-(1-t)**3;
        frame=f0+(n-f0)*e;set=frame>side||f0>side?next:from;ask();if(t<1)requestAnimationFrame(step);else frame=0};
      requestAnimationFrame(step);
    }
  };
  let down=null;
  canvas.addEventListener('pointerdown',e=>{api.id=(api.id||0)+1;down={x:e.clientX,f:frame};canvas.setPointerCapture(e.pointerId)});
  canvas.addEventListener('pointermove',e=>{if(down){frame=down.f-(e.clientX-down.x)/18;ask()}});
  for(const t of ['pointerup','pointercancel'])canvas.addEventListener(t,()=>down=null);
  return api;
}
