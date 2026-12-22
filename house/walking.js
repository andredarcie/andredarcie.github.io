// Frequência do impacto, duração da ressonância, ataque e atrito da sola.
const floors={
  tile:[128,.044,.29,.056],
  wood:[96,.079,.16,.089],
  deck:[82,.092,.21,.111],
  stairs:[119,.052,.24,.095],
  stone:[107,.038,.19,.15],
  grass:[71,.033,.065,.32],
  rug:[78,.037,.043,.065]
};

function stepBuffer(ctx,surface){
  const rate=ctx.sampleRate;
  const buffer=ctx.createBuffer(1,Math.ceil(rate*.43),rate);
  const samples=buffer.getChannelData(0);
  const [hz,decay,attack,rub]=floors[surface];
  const frequency=hz*(.94+.12*Math.random());
  // O calcanhar toca primeiro. O antepé pousa mais tarde, com menos força.
  for(const [start,gain] of [[0,1],[.071+.029*Math.random(),.58]]){
    let low=0,mid=0,grain=0;
    const offset=Math.floor(rate*start);
    for(let i=offset;i<samples.length;i++){
      const t=(i-offset)/rate;
      const noise=Math.random()*2-1;
      low+=(noise-low)*(1-Math.exp(-1370/rate));
      mid+=(noise-mid)*(1-Math.exp(-12500/rate));
      if(Math.random()<.0019)grain=Math.random();
      grain*=Math.exp(-138/rate);
      const phase=2*Math.PI*frequency*(t+.006*(1-Math.exp(-55*t)));
      const thump=(.17*Math.sin(phase)+.065*Math.sin(phase*1.78)+low*.84)*Math.exp(-t/decay);
      const tap=(mid-low)*attack*3.5*Math.exp(-t*130);
      const scuff=(mid-.6*low)*rub*(.72+grain*3)*Math.exp(-t*17);
      samples[i]+=gain*(1-Math.exp(-1700*t))*(thump+tap+scuff);
    }
  }
  if(['wood','tile','stairs'].includes(surface)){
    for(const delay of [.024,.043,.067]){
      const offset=Math.round(delay*rate);
      for(let i=samples.length-1;i>=offset;i--)samples[i]+=samples[i-offset]*.115;
    }
  }
  return buffer;
}

function footsteps(){
  let ctx,enabled=true;
  const samples=new Map();
  function enableAudio(){
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    try{
      ctx??=new Audio();
      if(ctx.state==='suspended')ctx.resume().catch(()=>{});
    }catch{ctx=null;}
  }
  function play(surface,side,speed){
    if(!enabled||ctx?.state!=='running')return;
    if(!samples.has(surface))samples.set(surface,[]);
    const variants=samples.get(surface);
    if(variants.length<5)variants.push(stepBuffer(ctx,surface));
    const source=ctx.createBufferSource(),volume=ctx.createGain();
    source.buffer=variants[Math.floor(Math.random()*variants.length)];
    source.playbackRate.value=.95+Math.random()*.1+side*.017;
    volume.gain.value=Math.min(.78,.17+speed*.21)*(.91+.15*Math.random());
    source.connect(volume);
    if(ctx.createStereoPanner){
      const pan=ctx.createStereoPanner();
      pan.pan.value=side*.16;
      volume.connect(pan).connect(ctx.destination);
    }else volume.connect(ctx.destination);
    source.start();
  }
  return {play,enableAudio,toggleSound(){
    enabled=!enabled;
    if(enabled)enableAudio();
    return enabled;
  }};
}

export function createWalker(player,resolve,groundAt,surfaceAt){
  const sound=footsteps();
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const pose={height:groundAt(player.x,player.z)+player.eye,bob:0,sway:0,roll:0};
  let vx=0,vz=0,phase=.54,side=1,steps=0,speed=0;
  const mix=(a,b,k)=>a+(b-a)*k;
  function stop(){
    vx=vz=speed=0;
    phase=.54;
    pose.bob=pose.roll=pose.sway=0;
  }
  function move(dt,forward,strafe,run){
    if(dt<=0)return;
    const sin=Math.sin(player.yaw),cos=Math.cos(player.yaw);
    const length=Math.hypot(forward,strafe);
    const stairs=surfaceAt(player.x,player.z)==='stairs';
    const pace=stairs ? .65:run?3.06:1.42;
    const scale=length<.075?0:pace/Math.max(1,length);
    const along=forward*scale*(forward<0 ? .72:1),across=strafe*scale*.84;
    const response=1-Math.exp(-dt*(scale?9:16));
    vx=mix(vx,sin*along+cos*across,response);
    vz=mix(vz,cos*along-sin*across,response);
    if(!scale && Math.hypot(vx,vz)<.025)vx=vz=0;
    const [x,z]=resolve(player.x,player.z,vx*dt,vz*dt);
    const dx=x-player.x,dz=z-player.z;
    if(Math.abs(dx)<Math.abs(vx*dt)-.00001)vx=0;
    if(Math.abs(dz)<Math.abs(vz*dt)-.00001)vz=0;
    player.x=x;player.z=z;
    const distance=Math.hypot(dx,dz);
    speed=distance/dt;
    const surface=surfaceAt(x,z);
    const running=Math.min(1,Math.max(0,(speed-1.5)/1.5));
    const stride=surface==='stairs' ? .26:Math.min(.742,.355+.273*speed)+running*.294;
    if(speed>.02 && player.lift===0){
      phase+=distance/stride;
      if(phase>=1){
        phase%=1;
        side=-side;
        steps++;
        sound.play(surface,side,speed);
      }
    }else if(speed<.02)phase=.54;
    const amount=reduced.matches||player.lift>0?0:Math.min(1,speed/1.22);
    const weight=side*Math.sin(phase*Math.PI)*amount;
    const smooth=1-Math.exp(-dt*24);
    pose.height=mix(pose.height,groundAt(x,z)+player.eye+player.lift,1-Math.exp(-dt*13));
    pose.bob=mix(pose.bob,-Math.cos(phase*Math.PI*2)*amount*(.018+running*.017),smooth);
    pose.sway=mix(pose.sway,weight*(.021+running*.009),smooth);
    pose.roll=mix(pose.roll,-weight*.0045,smooth);
  }
  return {pose,move,stop,enableAudio:sound.enableAudio,toggleSound:sound.toggleSound,
    status:()=>({speed,steps,surface:surfaceAt(player.x,player.z)})};
}
