/* Xiaoai V2 | 9:16 | WebGL 2 / 1 | all textures local */
(function(root){
"use strict";
const VS=`
precision highp float;
attribute vec2 uv;
uniform vec4 rect;
uniform float kind,phase,breath,sway,tilt,nod,delight,lift,wave,gust,focus,shy;
uniform vec2 look;
uniform vec2 locks[7];
varying vec2 st;
varying vec2 stage;
const vec2 neck=vec2(540.,562.);
const vec2 left=vec2(427.,655.);
const vec2 right=vec2(653.,655.);
vec2 turn(vec2 p,vec2 a,float theta){
  float c=cos(theta),s=sin(theta);
  return a+mat2(c,s,-s,c)*(p-a);
}
vec2 upper(vec2 p){
  float chest=1.-smoothstep(655.,1050.,p.y);
  float lean=1.-smoothstep(680.,1590.,p.y);
  vec2 delta=vec2(sway*11.*lean+look.x*5.*chest,(-6.5*breath+nod*3.-delight*8.+shy*4.)*chest);
  delta.x+=(p.x-540.)*.006*breath*chest;
  delta.y+=sway*(p.x-540.)*.009*chest;
  return delta;
}
vec2 head(vec2 p){
  vec2 q=turn(p,neck,tilt);
  float depth=1.-smoothstep(37.,119.,length((p-vec2(540.,492.))*vec2(1.,1.23)));
  q+=vec2(6.8*look.x,3.8*look.y)*depth;
  q.y+=nod*3.2 - delight*1.8 + 1.5*look.y + shy*3.5;
  q.x+=look.x*2.2;
  return q+upper(neck);
}
vec2 follow(float v){
  float a=clamp(v*6.,0.,5.9999);
  vec2 p=locks[0];
  for(int k=0;k<6;k++){if(a>=float(k))p=mix(locks[k],locks[k+1],clamp(a-float(k),0.,1.));}
  return p;
}
void main(){
  st=uv;
  vec2 p=rect.xy+st*rect.zw;
  vec2 q=p;
  if(kind<.5){
    // Upright ring follows the skull with restrained pitch and a separate hover.
    q=turn(p,vec2(540.,410.),tilt*.55+.018*sin(phase*2.));
    q+=upper(neck)+vec2(tilt*119.+look.x*1.8,3.1*sin(phase*2.+.45)+nod*2.);
    q.x+=(p.x-540.)*(-.026*abs(look.x));
  }else if(kind<1.5){
    float v=smoothstep(355.,1160.,p.y);
    vec2 a=vec2(540.,360.);
    vec2 d=head(a)-a;
    q+=mix(d,follow(v),smoothstep(.0,.31,v));
    q.x+=(20.*sin(phase*2.-v*3.3)+22.*sin(phase-v*1.6+.3)+6.*sin(phase*3.-v*6.))*v;
    q.y+=v*(sin(phase*2.-v*5.)*6.+6.*cos(phase+v*2.));
    q.x+=v*gust*17.*sin(phase*4.-v*3.);
    q.x+=(p.x-517.)*v*.039*sin(phase*2.-v*5.);
  }else if(kind<2.5){
    float wt=smoothstep(766.,877.,p.y);
    q=turn(q,vec2(382.,816.),wt*(.038*sin(phase*2.-1.3)+.079*delight-.058*shy));
    q=turn(q,left,(.031*sin(phase-.6)+.018*breath+.074*delight-.038*shy)*smoothstep(647.,731.,p.y))+upper(left);
  }else if(kind<3.5){
    q+=upper(p);
    float flaps=smoothstep(902.,1101.,p.y)*smoothstep(101.,145.,abs(p.x-540.))*(1.-smoothstep(1090.,1121.,p.y));
    q.x+=flaps*4.*sin(phase*2.-p.y*.005);
    q.y+=flaps*2.5*cos(phase*2.-p.x*.004);
  }else if(kind<6.5){
    float shoulder=smoothstep(637.,728.,p.y)+smoothstep(700.,795.,p.x)*(1.-smoothstep(637.,728.,p.y));
    if(kind<4.5){
      float l=smoothstep(.0,.45,lift);
      float wt=smoothstep(764.,853.,p.y);
      q=turn(q,vec2(699.,813.),wt*(-.84*l+.032*sin(phase*2.-1.1)+.025*breath));
      q=turn(q,right,shoulder*(-.105*l+.028*sin(phase)-delight*.064+.042*shy));
    }else if(kind<5.5){
      float wt=smoothstep(659.,739.,p.x);
      float fore=(.513-lift)*2.47;
      q=turn(q,vec2(805.,828.),smoothstep(788.,846.,p.x)*(.13*wave+.025*breath));
      q=turn(q,vec2(693.,837.),wt*(fore+.027*wave));
      q=turn(q,right,shoulder*(-.018*breath-.014*sway-.035));
    }else{
      // The thumb projects inward. All five digits turn together above the cuff.
      float wt=smoothstep(713.,762.,p.x);
      float palm=wt*(1.-smoothstep(690.,733.,p.y));
      q=turn(q,vec2(820.,710.),palm*(.23*wave+.02*breath));
      q=turn(q,vec2(724.,858.),wt*((1.-lift)*1.31+.095*wave));
      q=turn(q,right,max(shoulder,wt)*(-.025*breath-.041*wave));
    }
    q+=upper(right);
  }else if(kind>7.5&&kind<9.5){
    // Loose pleated veil. Both sides pinned at the waist, feet remain stationary.
    float side=kind<8.5?-1.:1.;
    float v=smoothstep(923.,1710.,p.y);
    float billow=phase*2.-v*3.1-.7*side;
    q+=mix(upper(vec2(540.,880.)),vec2(0.),v*.7);
    q.x+=v*(21.*sin(phase-v*1.4)+14.*sin(billow)+9.*gust+side*5.*cos(phase*3.-v*4.));
    q.y+=v*(7.*cos(billow)+4.*sin(phase*2.-p.x*.002));
  }else if(kind>9.5&&kind<10.5){
    float v=smoothstep(720.,1051.,p.y);
    q+=upper(right);
    q.x+=v*(13.*sin(phase*2.-v*3.)+5.*cos(phase*3.)-46.*lift);
    q.y+=v*(3.*sin(phase*2.-v*3.)+2.*breath-12.*lift);
    q=turn(q,right,-lift*.045);
  }else{
    // Registered expression patches share one continuous hinge and head surface.
    q=head(p);
    float side=p.x<540.?-1.:1.;
    float ringlet=smoothstep(526.,621.,p.y)*smoothstep(29.,50.,abs(p.x-540.));
    q.x+=ringlet*(5.8*sin(phase*3.+side)+20.*tilt+gust*6.);
    q.y+=ringlet*3.4*sin(phase*2.+side);
    float curl=(1.-smoothstep(348.,392.,p.y))*(1.-smoothstep(34.,87.,abs(p.x-540.)));
    q.x+=curl*(3.*sin(phase*2.-.8)+gust*3.);
    q.y+=curl*2.*sin(phase*3.);
    float brow=1.-smoothstep(3.,12.,abs(p.y-469.));
    q.y-=brow*(1.2*delight+1.41*focus);
    float fringe=(1.-smoothstep(5.,17.,abs(p.x-540.)))*smoothstep(418.,498.,p.y)*(1.-smoothstep(499.,509.,p.y));
    q.x+=fringe*(1.4*sin(phase*3.-1.2)-.9*look.x+.85*gust);
    if(kind>10.5)q.x+=.42*sin(phase*2.)*smoothstep(378.,456.,p.y);
  }
  stage=p;
  gl_Position=vec4(q.x/540.-1.,1.-q.y/960.,0.,1.);
}

`;
const FS=`
precision highp float;
uniform sampler2D art;
uniform vec2 gaze;
uniform float eye,kind,phase,delight,blush,glowBoost;
varying vec2 st;
varying vec2 stage;
void main(){
  vec2 u=st;
  if(eye>.5){
    vec2 c=eye<1.5?vec2(.546,.49):vec2(.451,.49);
    vec2 d=st-c;
    float w=1.-smoothstep(.087,.227,length(d*vec2(1.,1.73)));
    u-=w*vec2(.048,.018)*gaze;
  }
  vec4 col=texture2D(art,u,-.42);
  if(kind<.5){
    float glow=.5+.5*sin(phase*3.+st.x*5.);
    col.rgb+=col.a*vec3(.04,.14,.155)*(glow+delight*.6+glowBoost*1.1);
  }else if(kind>2.5&&kind<3.5){
    float jewel=1.-smoothstep(1.,33.,distance(stage,vec2(540.,654.)));
    col.rgb+=col.a*vec3(.04,.18,.20)*jewel*(.56+.44*sin(phase*3.)+glowBoost*.95);
  }else if(kind>6.5&&kind<7.5&&blush>.01){
    float cL=1.-smoothstep(5.,25.,length((stage-vec2(495.,522.))*vec2(1.,1.72)));
    float cR=1.-smoothstep(5.,25.,length((stage-vec2(585.,522.))*vec2(1.,1.72)));
    float cheek=clamp(cL+cR,0.,1.)*blush;
    col.rgb=mix(col.rgb,col.rgb*vec3(1.06,.78,.82)+col.a*vec3(.20,.03,.06),cheek*.62);
  }else if(kind>7.5&&kind<10.5){
    float light=pow(max(0.,sin(phase*2.-stage.y*.014+stage.x*.001)),12.);
    col.rgb+=col.a*vec3(.053,.09,.125)*light*(1.+glowBoost*.65);
  }
  gl_FragColor=vec4(min(col.rgb,vec3(col.a)),col.a);
}

`;
const TAU=2*Math.PI, sin=Math.sin,clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
const smooth=x=>{x=clamp(x);return x*x*(3-2*x)};
const curve=(t,a,b,c,d)=>smooth((t-a)/(b-a))*(1-smooth((t-c)/(d-c)));
const actions={idle:0,hello:3.4,joy:2.85,wink:1.98,talk:4.4,shy:3.6,rest:5.4,offer:3.9,cheer:3.3,pat:3.1,curious:3.0,nod:2.2,sleepy:4.8};
const loadImage=url=>new Promise((resolve,reject)=>{let im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error('Texture failed'));im.src=url});
const getKind=id=>{let n=['halo','tail','far','body','near','offer','wave','face','trainL','trainR','sleeve','fringe'].indexOf(id);return n<0?7:n};
function shader(gl,kind,src){
  let sh=gl.createShader(kind);gl.shaderSource(sh,src);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));return sh
}
function initGL(gl,rig,images){
  const prog=gl.createProgram();
  for(let [type,src] of [[gl.VERTEX_SHADER,VS],[gl.FRAGMENT_SHADER,FS]]){
    let sh=shader(gl,type,src);gl.attachShader(prog,sh);gl.deleteShader(sh)
  }
  gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
  let loc=gl.getAttribLocation(prog,'uv'),U={};
  for(let name of 'phase breath sway tilt nod delight lift wave gust focus shy blush glowBoost kind eye look gaze locks rect'.split(' '))U[name]=gl.getUniformLocation(prog,name==='locks'?'locks[0]':name);
  const meshes=new Map(),textures=[];
  function grid(cols,rows){
    let key=cols+','+rows;if(meshes.has(key))return meshes.get(key);
    let v=[],ix=[];
    for(let j=0;j<=rows;j++)for(let i=0;i<=cols;i++){
      v.push(i/cols,j/rows);let a=j*(cols+1)+i;
      if(i<cols&&j<rows)ix.push(a,a+1,a+cols+1,a+1,a+cols+2,a+cols+1)
    }
    const vb=gl.createBuffer(),ib=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,vb);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(v),gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,ib);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(ix),gl.STATIC_DRAW);
    const m={vb,ib,n:ix.length};meshes.set(key,m);return m
  }
  const sprites=rig.parts.map((p,i)=>{
    let k=getKind(p.id);
    let tex=gl.createTexture();textures.push(tex);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,images[i]);
    if(gl.generateMipmap && gl.texStorage2D){
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
    }else gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    let mesh=k===7?(p.id==='face'?grid(48,54):grid(17,19)):k===1?grid(12,54):k===3?grid(34,57):k===0?grid(4,4):k===11?grid(35,35):k===8||k===9?grid(16,40):grid(24,28);
    return {...p,k,mesh,tex};
  });
  function draw(param,selection,locks){
    gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);
    gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enableVertexAttribArray(loc);
    for(let k in param)if(k!=='look'&&k!=='gaze')gl.uniform1f(U[k],param[k]);
    gl.uniform2fv(U.look,param.look);gl.uniform2fv(U.gaze,param.gaze);gl.uniform2fv(U.locks,locks);
    for(let p of sprites){
      if((p.group==='arm'||p.id.includes('_')) && !selection.includes(p.id))continue;
      gl.uniform1f(U.kind,p.k);
      gl.uniform1f(U.eye,p.id==='l_open'?1:p.id==='r_open'?2:0);
      gl.uniform4f(U.rect,p.x,p.y,p.w,p.h);
      gl.bindTexture(gl.TEXTURE_2D,p.tex);gl.bindBuffer(gl.ARRAY_BUFFER,p.mesh.vb);
      gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,p.mesh.ib);
      gl.drawElements(gl.TRIANGLES,p.mesh.n,gl.UNSIGNED_SHORT,0)
    }
  }
  function destroy(){
    for(let t of textures)gl.deleteTexture(t);
    for(let m of meshes.values()){gl.deleteBuffer(m.vb);gl.deleteBuffer(m.ib)}
    gl.deleteProgram(prog)
  }
  return {draw,destroy}
}
async function mount(canvas,options={}){
  let base=options.base||'./player/';
  const pack=options.pack;
  const rig=pack?pack.rig:await fetch(base+'rig.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()});
  const parts=new Set(rig.parts.map(p=>p.id));
  for(const id of ['l_open','r_open'])if(!parts.has(id))throw new Error('Missing default eye: '+id);
  function eye(side,pose){
    const id=side+'_'+pose;
    return parts.has(id)?id:side+'_open'
  }
  let images=await Promise.all(rig.parts.map(p=>loadImage(pack?pack.images[p.id]:base+p.file)));
  const attributes={alpha:true,antialias:false,premultipliedAlpha:true,depth:false,stencil:false,preserveDrawingBuffer:!!options.capture};
  const gl=canvas.getContext('webgl2',attributes)||canvas.getContext('webgl',attributes);
  if(!gl)throw Error('WebGL not available');
  let gpu=initGL(gl,rig,images);
  const locks=new Float32Array(14),speeds=new Float32Array(14);
  let gazeX=0,gazeY=0,lookX=0,lookY=0,tx=0,ty=0,gesture='idle',start=0,sec=0,mouth=null,raf=0,last=0,run=false,dead=false,paused=false;
  let amount=0,vLift=0,blinkAt=1.64,blinkAgain=false;
  function look(x=0,y=0){tx=clamp(x,-1,1);ty=clamp(y,-1,1)}
  function play(name){
    if(!Object.prototype.hasOwnProperty.call(actions,name))throw new RangeError(name);
    start=sec;gesture=name
  }
  function tick(dt){
    if(dead||paused)return;
    dt=clamp(dt,0,.1);sec+=dt;
    let s=sec-start;
    if(s>actions[gesture])gesture='idle';
    const is=k=>gesture===k;
    let phase=sec*TAU/8;
    const sleep=is('rest')?curve(s,0,.75,4.55,5.4):0;
    const greet=is('hello')?curve(s,.03,.63,2.55,3.22):0;
    const openHand=is('offer')?curve(s,.03,.72,3.1,3.84):0;
    const happy=is('joy')?curve(options.showcase?s*1.24:s,0,.45,2.0,2.8):0;
    const wink=is('wink')?curve(s,0,.36,1.25,1.95):0;
    const talk=is('talk')?curve(s,0,.33,3.75,4.29):0;
    const shy=is('shy')?curve(options.showcase?s*1.61:s,0,.51,2.84,3.53):0;
    // 5 new expressive gestures
    const cheer=is('cheer')?curve(s,.03,.42,2.55,3.22):0;
    const pat=is('pat')?curve(s,.03,.42,2.45,3.05):0;
    const curious=is('curious')?curve(s,.03,.46,2.35,2.95):0;
    const nodAct=is('nod')?curve(s,.03,.28,1.72,2.16):0;
    const nodBeats=nodAct*(Math.max(0,sin(s*9.2))*1.18);
    const doze=is('sleepy')?curve(s,.05,1.15,2.55,2.82):0;
    const startle=is('sleepy')?curve(s,2.72,2.92,3.35,3.82):0;
    const dozeShy=is('sleepy')?curve(s,3.25,3.62,4.35,4.76):0;

    const pulse=happy*sin(s*15.5)+cheer*sin(s*13.2)*.9;
    const breath=.89*sin(2*phase-.43)+.11*sin(4*phase-.85);
    const sway=.84*sin(phase-.45)+.16*sin(phase*3.)+.28*cheer*sin(s*6.6)+.18*pat*sin(s*4.2);
    const curiousLookX=curious*sin(s*2.3)*.78;
    const curiousLookY=curious*(-.24+.18*sin(s*3.4));
    const glanceX=.19*sin(phase*2.)+.17*sin(phase*3.-.5)+curiousLookX;
    const glanceY=.14*sin(phase*3.)+.07*sin(phase*5.)+curiousLookY;
    gazeX+=(tx+glanceX-gazeX)*(1-Math.exp(-15*dt));
    gazeY+=(ty+glanceY-gazeY)*(1-Math.exp(-15*dt));
    lookX+=(gazeX-lookX)*(1-Math.exp(-5.7*dt));lookY+=(gazeY-lookY)*(1-Math.exp(-5.7*dt));

    const curiousTilt=curious*(.118*sin(s*1.9+.35));
    const patTilt=pat*(.068*sin(s*4.8)-.025);
    const tilt=.019*sin(phase+.38)+.013*sin(phase*2.)+.048*lookX-.087*wink+.057*greet+.022*happy+.076*sleep+.032*talk*sin(phase*4.)-.072*shy+.052*cheer*sin(s*6.6)+patTilt+curiousTilt+.092*doze-.062*dozeShy;
    const nod=.19*sin(phase*2.-.9)+.77*sleep-.31*pulse+.52*talk*sin(s*5.7)+.35*openHand+nodBeats*1.12+.24*pat+1.15*doze-.72*startle;
    const delight=happy*.81+greet*.63+.25*pulse+.44*wink+cheer*1.02+pat*.48+startle*.55;
    const gust=greet*.77+happy*.62+openHand*.35+cheer*1.18+startle*.85;
    const shyMix=clamp(shy+pat*.38+dozeShy*.72,0,1);
    const blush=clamp(shy*.78+pat*.92+dozeShy*.85+cheer*.25,0,1);
    const glowBoost=clamp(cheer*1.05+pat*.62+happy*.35,0,1.2);
    const goal=clamp(greet+.522*openHand+cheer*1.0+.52*nodAct,0,1);
    const rootX=tilt*196+lookX*7+11*sway;
    const rootY=-6.5*breath+nod*6-9*delight+6*shyMix;
    for(let step=0,cnt=Math.max(1,Math.ceil(dt*120));step<cnt;step++){
      let h=dt/cnt;
      vLift+=((goal-amount)*253-vLift*28)*h;amount=clamp(amount+h*vLift);
      locks[0]=rootX;locks[1]=rootY;
      for(let j=1;j<=6;j++)for(let a=0;a<2;a++){
        const index=j*2+a;
        let omega=14.5-j*.72;
        let dest=locks[index-2]*.91+(a?1:3.3)*sin(phase*2.-j*.52);
        speeds[index]+=((dest-locks[index])*omega*omega-1.58*omega*speeds[index])*h;
        locks[index]+=speeds[index]*h
      }
    }
    let w=sec%8;
    let blink=Math.max(...[1.57,4.88,5.22].map(time=>curve(w,time,time+.077,time+.134,time+.237)));
    if(!options.capture){
      if(sec>blinkAt+.244){
        const brief=!blinkAgain&&Math.random()<.19;blinkAgain=brief;
        blinkAt=sec+(brief ? .11 : 1.93+Math.random()*3.31)
      }
      blink=curve(sec,blinkAt,blinkAt+.075,blinkAt+.126,blinkAt+.227)
    }
    let normal=blink>.76?'shut':blink>.26?'mid':'open';
    let l=normal,r=normal,m='smile';
    const speaking=talk>.25||openHand>.5||greet>.4;
    if(speaking){
      const phonemes=['part','ah','ah','part','oh','ah','smile','smile','part','oh','part','ah','ah','part','smile','smile','part','ah','oh','oh','part','smile','part','ah','part','oh','smile','part','ah','part','smile','smile'];
      m=phonemes[Math.floor(s*8.5)%phonemes.length];
    }
    if(sleep>.15)l=r=sleep<.6?'mid':'shut';
    if(doze>.15){l=r=doze<.55?'mid':'shut';m='smile'}
    if(startle>.2){l=r='open';m='oh'}
    if(dozeShy>.25){l=r=dozeShy>.5?'shy':'mid';m='shy'}
    if(happy>.18){l=r=happy>.46?'joy':'mid';m=happy>.62&&pulse>-.4?'laugh':'ah'}
    if(cheer>.18){l=r=cheer>.42?'joy':'mid';m=cheer>.55?'laugh':'ah'}
    if(pat>.18){l=r=pat>.45?'joy':'mid';m='smile'}
    if(curious>.2){l=r='open';m=curious>.55&&s<2.1?'oh':'smile'}
    if(nodAct>.2){if(s>1.15&&s<1.75){l='joy';r='open'}else{l=r=normal}m=nodBeats>.55?'ah':'smile'}
    if(wink>.14){l=wink>.41?'joy':'mid';r='open';m=wink>.7?'ah':'smile'}
    if(greet>.64&&s>.91&&s<1.63){l=s>.97&&s<1.57?'joy':'mid';r='open';m='ah'}
    if(shy>.2){l=r=shy>.45?'shy':'mid';m='shy'}
    if(mouth!=null)m=mouth;
    if(m==='part')m='oh';
    let hand=amount>.71?'wave':amount>.32?'offer':'near';
    let waveVal=sin((sec-start)*10.6)*greet+sin((sec-start)*13.8)*cheer*1.22+.14*sin(2*phase);
    let params={phase:phase%TAU,breath,sway,tilt,nod,delight,gust,focus:talk+wink+curious*.7+nodAct*.5,shy:shyMix,blush,glowBoost,lift:amount,wave:waveVal,look:[lookX,lookY],gaze:[gazeX,gazeY]};
    gpu.draw(params,[hand,eye('l',l),eye('r',r),'m_'+m],locks)
  }
  function frame(now){
    if(dead||!run)return;
    if(!document.hidden&&!paused&&(!last||now-last>=1000/(options.fps||60)-1.5)){
      tick(last?(now-last)/1000:.016);last=now
    }
    raf=requestAnimationFrame(frame)
  }
  function pause(){run=false;cancelAnimationFrame(raf);last=0}
  function resume(){if(run||dead)return;run=true;raf=requestAnimationFrame(frame)}
  const lost=e=>{e.preventDefault();paused=true},restore=()=>{gpu=initGL(gl,rig,images);paused=false;tick(0)};
  canvas.addEventListener('webglcontextlost',lost);canvas.addEventListener('webglcontextrestored',restore);
  function destroy(){
    pause();dead=true;gpu.destroy();images=[];
    canvas.removeEventListener('webglcontextlost',lost);canvas.removeEventListener('webglcontextrestored',restore)
  }
  function setMouth(shape=null){
    if(typeof shape==='number')shape=shape<.1?'smile':shape<.32?'oh':shape<.86?'ah':'laugh';
    if(shape!==null&&!['smile','part','oh','ah','laugh','shy'].includes(shape))throw RangeError(shape);
    mouth=shape
  }
  tick(0);
  if(options.auto!==false)resume();
  return {play,look,setMouth,pause,resume,destroy,tick,get action(){return gesture},get time(){return sec}}
}
root.Xiaoai={mount,actions:Object.keys(actions)};
})(globalThis);
