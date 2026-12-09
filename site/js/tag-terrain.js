// The near camera samples the original ground textures on the shared, elevated triangle mesh.
// The browser can always show the matching baked chunks while resources load or WebGL is unavailable.
import {bend} from './tag-projection.js';
const base='data/tag-atlas/';
const vertexShader=`
attribute vec3 aWorld;
attribute vec2 aUV;
attribute float aLight;
uniform vec2 focus;
uniform vec2 clipScale;
uniform vec4 groundBounds;
varying vec2 washUV;
varying vec2 uv;
varying float light;
void main(){
  vec2 projected=vec2(aWorld.x,aWorld.y-aWorld.z);
  gl_Position=vec4((projected-focus)*clipScale,0.,1.);
  uv=aUV;light=aLight;
  washUV=(projected-groundBounds.xy)/groundBounds.zw;
}`;
const fragmentShader=`
precision highp float;
uniform sampler2D sheet;
uniform sampler2D wash;
varying vec2 washUV;
varying vec2 uv;
varying float light;
void main(){
  vec4 col=uv.x<0. ? vec4(.47,.49,.45,1.) : texture2D(sheet,uv);
  vec4 ground=texture2D(wash,washUV);
  gl_FragColor=vec4(col.rgb*light*ground.rgb*(255./128.),col.a*ground.a);
}`;
const project=(u,v)=>[64*(u-v),32*(u+v)];
const key=(u,v)=>u+','+v;
const clamp=(n,a,b)=>Math.min(b,Math.max(n,a));
const image=file=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=reject;im.src=base+file;});

function makeProgram(gl){
  const program=gl.createProgram();
  for(const [kind,src] of [[gl.VERTEX_SHADER,vertexShader],[gl.FRAGMENT_SHADER,fragmentShader]]){
    const shader=gl.createShader(kind);gl.shaderSource(shader,src);gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program,shader);gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  return program;
}

function buffers(gl,atlas,mesh,tileImage){
  const span=atlas.terrain.blockSpan,z=new Map(mesh.vertices.map(([u,v,h])=>[key(u,v),h]));
  const deckLevel=new Map(mesh.cells.filter(c=>c[4]).map(([u,v,,,h])=>[key(u,v),h]));
  const deckVertices=[],groundVertices=[];
  const mod=n=>(n%span+span)%span;
  const variant=n=>[0,1,2,span-1].includes(n)?n:3;
  const cellUV=[[64,0],[128,32],[64,64],[0,32]];
  function cornerElev(u,v){
    const h=[deckLevel.get(key(u,v)),deckLevel.get(key(u-1,v)),deckLevel.get(key(u,v-1)),deckLevel.get(key(u-1,v-1))].filter(Boolean);
    return h.length?Math.round(h.reduce((a,b)=>a+b)/h.length):0;
  }
  function emitQuad(target,points,tex,lights=[1,1]){
    for(const [i,corner] of [0,1,2,0,2,3].entries())target.push(...points[corner],...tex[corner],lights[i<3?0:1]);
  }
  const solid=[[-1,0],[-1,0],[-1,0],[-1,0]];
  function tile(target,u,v,n,kind,elev,lane){
    const [x,y]=project(u,v);
    const p=[[x,y-32,elev[0]],[x+64,y,elev[1]],[x,y+32,elev[2]],[x-64,y,elev[3]]];
    for(const vertex of p)vertex[1]+=bend(vertex[0],vertex[1]);
    const a=kind<0?3:variant(mod(u)),b=kind<0?3:variant(mod(v));
    const [tx,ty]=mesh.materials[[n,kind,a,b].join('/')+(lane?'/'+lane:'')];
    // Nudge the material UVs inward to avoid filtering transparent corners on shared edges.
    const uv=cellUV.map(([i,j])=>[(tx+64+(i-64)*.955)/tileImage.width,(ty+32+(j-32)*.955)/tileImage.height]);
    const shade=(du,dv)=>clamp(1+.004*du+.0025*dv,.92,1.08);
    emitQuad(target,p,uv,[shade(elev[1]-elev[0],elev[2]-elev[1]),shade(elev[2]-elev[3],elev[3]-elev[0])]);return p;
  }
  for(const [u,v,n,kind,raised,lane=0] of mesh.cells){
    const verts=[[u,v],[u+1,v],[u+1,v+1],[u,v+1]],h=verts.map(([a,b])=>z.get(key(a,b)));
    tile(groundVertices,u,v,n,raised?3:kind,h,lane);
    if(!raised)continue;
    const lifted=h.map((e,i)=>e+cornerElev(...verts[i]));
    const [x,y]=project(u,v);
    const pierY=y+bend(x,y);
    if(Math.max(mod(u),mod(v))%5===0){
      for(const dx of [-18,18])emitQuad(deckVertices,[[x+dx-3,pierY,h[0]+raised],[x+dx+3,pierY,h[0]+raised],[x+dx+3,pierY,h[0]],[x+dx-3,pierY,h[0]]],solid,[.86,.86]);
    }
    const p=tile(deckVertices,u,v,n,4,lifted,lane);
    for(const [a,b,adj] of [[1,2,key(u+1,v)],[2,3,key(u,v+1)]])if(!deckLevel.has(adj)){
      const A=p[a],B=p[b];emitQuad(deckVertices,[A,B,[B[0],B[1],B[2]-5],[A[0],A[1],A[2]-5]],solid,[.8,.8]);
    }
  }
  return [groundVertices,deckVertices].map(vertices=>{
    const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STATIC_DRAW);
    return {buffer,n:vertices.length/6};
  });
}

export function createTerrain(atlas,invalidate){
  let state='idle',surface,gl,program,parts,groundTexture,washTexture,world,uv,light,origin,scale,previous='';
  function texture(img){
    const t=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,t);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);return t;
  }
  async function init(){
    state='loading';surface=document.createElement('canvas');
    gl=surface.getContext('webgl',{alpha:true,antialias:false,depth:false,stencil:false,premultipliedAlpha:true,preserveDrawingBuffer:true});
    if(!gl){state='fallback';return;}
    surface.addEventListener('webglcontextlost',e=>{e.preventDefault();state='fallback';invalidate();});
    surface.addEventListener('webglcontextrestored',()=>{state='idle';previous='';invalidate();});
    try{
      const [mesh,tile,wash]=await Promise.all([fetch(base+atlas.terrain.mesh).then(r=>{if(!r.ok)throw Error(r.status);return r.json();}),image('mesh-materials.webp'),image(atlas.terrain.groundWash)]);
      if(Math.max(tile.width,tile.height,wash.width,wash.height)>gl.getParameter(gl.MAX_TEXTURE_SIZE))throw Error('Ground sheet exceeds the device texture limit');
      program=makeProgram(gl);gl.useProgram(program);groundTexture=texture(tile);washTexture=texture(wash);
      parts=buffers(gl,atlas,mesh,tile);
      world=gl.getAttribLocation(program,'aWorld');uv=gl.getAttribLocation(program,'aUV');light=gl.getAttribLocation(program,'aLight');
      origin=gl.getUniformLocation(program,'focus');scale=gl.getUniformLocation(program,'clipScale');
      gl.uniform1i(gl.getUniformLocation(program,'sheet'),0);
      gl.uniform1i(gl.getUniformLocation(program,'wash'),1);
      gl.uniform4f(gl.getUniformLocation(program,'groundBounds'),...atlas.terrain.bounds);
      gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
      for(const attr of [world,uv,light])gl.enableVertexAttribArray(attr);
      state='ready';invalidate();
    }catch(err){state='fallback';console.warn('Using baked terrain',err);}
  }
  return function render(width,height,ratio,focus,s){
    if(state==='idle')init();if(state!=='ready')return null;
    const camera=[width,height,ratio,...focus,s].join('/');
    if(camera===previous)return surface;previous=camera;
    const w=Math.round(width*ratio),h=Math.round(height*ratio);
    if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h;}
    gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(program);gl.uniform2f(origin,...focus);gl.uniform2f(scale,2*s/width,-2*s/height);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,washTexture);
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,groundTexture);
    for(const part of parts){
      gl.bindBuffer(gl.ARRAY_BUFFER,part.buffer);
      gl.vertexAttribPointer(world,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(uv,2,gl.FLOAT,false,24,12);gl.vertexAttribPointer(light,1,gl.FLOAT,false,24,20);
      gl.drawArrays(gl.TRIANGLES,0,part.n);
    }
    return surface;
  };
}

