// An analytic Bloch-type spin texture. Each spin has unit length. The
// projection is illustrative and is independent of all benchmark cases.
(() => {
  const canvas = document.getElementById('field');
  const ctx = canvas.getContext('2d');
  const play = document.getElementById('play');
  let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  let visible = false, time = 0, last = 0, frame = 0;
  const tau = Math.PI * 2;
  const {sin, cos, sqrt, abs, hypot, atan2, min, max} = Math;
  const palette = [[26,67,185],[32,107,240],[73,158,248],[160,206,246],
    [210,221,237],[255,189,151],[255,131,80],[255,80,40],[231,43,31]];
  const colors = Array.from({length:101}, (_,i)=>{
    const t=i*.08, k=min(7,Math.floor(t)), a=palette[k], b=palette[k+1];
    const rgb=a.map((v,j)=>v+(b[j]-v)*(t-k));
    return (mul,add=0)=>'rgb('+rgb.map(v=>Math.round(v*mul+add)).join(',')+')';
  });
  function arrow(x,y,dx,dy,depth,z,len,opacity) {
    const shade=colors[Math.round((1+z)*50)];
    const L=hypot(dx,dy)*len, neck=L*.13, r=len*.181, back=-L*.48, front=L*.52;
    const d=depth*r;
    ctx.save();
    ctx.globalAlpha=opacity;
    ctx.translate(x,y); ctx.rotate(atan2(dy,dx));
    const gradient=ctx.createLinearGradient(0,-r,0,r);
    gradient.addColorStop(0,shade(.76));
    gradient.addColorStop(.3,shade(.86,47));
    gradient.addColorStop(.58,shade(1));
    gradient.addColorStop(1,shade(.62));
    function base(cx, radius, color) {
      ctx.beginPath();ctx.ellipse(cx,0,max(.015,abs(depth))*radius,radius,0,0,tau);
      ctx.fillStyle=color; ctx.fill();
    }
    function head() {
      ctx.beginPath();ctx.moveTo(front,0);ctx.lineTo(neck,-r);
      ctx.bezierCurveTo(neck-1.32*d,-r,neck-1.32*d,r,neck,r);
      ctx.closePath();ctx.fillStyle=gradient;ctx.fill();
      if(depth<0) base(neck,r,shade(.7));
    }
    function body() {
      const w=.45*r;
      ctx.beginPath();ctx.moveTo(back,-w);ctx.lineTo(neck,-w);
      ctx.bezierCurveTo(neck-.60*d,-w,neck-.60*d,w,neck,w);
      ctx.lineTo(back,w);ctx.bezierCurveTo(back-.6*d,w,back-.6*d,-w,back,-w);
      ctx.fillStyle=gradient;ctx.fill();
      if(depth<0) base(back,w,shade(.86,30));
    }
    if(depth<0) {head();body()} else {body();head()}
    ctx.restore();
  }
  function draw() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h) return;
    const dpr=min(2.5,window.devicePixelRatio||1);
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)) {
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,w,h);
    const a=-.32+.044*sin(time*.6), tilt=.493, c=cos(a),s=sin(a);
    const gap=min(w/34.7,h/16.1), rise=sqrt(1-tilt*tilt);
    const spins=[];
    for(let j=-10;j<=10;j++)for(let i=-14;i<=14;i++) {
      const rx=i*c-j*s, ry=i*s+j*c;
      const X=i-1.3*sin(.83*time),Y=j-.6*cos(time);
      const rad=hypot(X,Y), phi=atan2(Y,X)+1.35+.32*sin(.7*time);
      const theta=Math.PI*(1-Math.exp(-((rad/(6.7+.52*cos(time)))**2.05)));
      const mz=cos(theta), u=sin(theta)*cos(phi+a), v=sin(theta)*sin(phi+a);
      const edge=min(15-abs(i),11-abs(j));
      const fade= min(1,.22+edge*.2)*min(1,1.46-rad*.052);
      spins.push({x:w*.5+rx*gap, y:h*.485+ry*gap*tilt, z:mz, dx:u,
        dy:tilt*v-rise*mz, depth:rise*v+tilt*mz, ry, fade});
    }
    spins.sort((a,b)=>a.ry-b.ry);
    for(const m of spins) arrow(m.x,m.y,m.dx,m.dy,m.depth,m.z,gap*1.57,m.fade);
  }
  function tick(now) {
    if(!visible || !playing || document.hidden) return;
    if(now-last>=52) {time+=min(.1,(now-last)/1000);last=now;draw()}
    frame=requestAnimationFrame(tick);
  }
  function animate() {
    cancelAnimationFrame(frame); last=performance.now();
    if(playing && visible) frame=requestAnimationFrame(tick);
  }
  function label() {
    const zh=document.documentElement.lang==='zh-CN';
    play.innerHTML='<svg viewBox="0 0 20 20" width="14" height="14" fill="currentColor">'+
     (playing?'<rect x="4" y="3" width="4" height="14" rx="1"/><rect x="12" y="3" width="4" height="14" rx="1"/>':'<path d="M5 2 L18 10 5 18Z"/>')+'</svg>';
    play.setAttribute('aria-label', playing?(zh?'暂停动画':'Pause motion'):(zh?'播放动画':'Play motion'));
    play.title=play.getAttribute('aria-label');
    document.getElementById('caption').textContent=zh?'自旋纹理示意':'Spin texture illustration';
  }
  play.onclick=()=>{playing=!playing;label();animate()};
  new MutationObserver(label).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
  new ResizeObserver(draw).observe(canvas);
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;animate()}).observe(canvas);
  document.addEventListener('visibilitychange',animate);
  label();draw();
})();
