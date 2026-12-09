const shoulder=(t,centre,width)=>1/(1+((t-centre)/width)**2)**2;
export function bend(x,y){
  const across=x+.30*y+1450,hinge=(across+Math.hypot(across,1150))*.5;
  const west=(1-across/Math.hypot(across,2700))*.5,headland=205/(1+((y+1250)/2500)**2);
  const u=x/3840+y/1920,v=y/1920-x/3840,ridge=u+.20*v,inlet=v-.16*u;
  const slopes=410*shoulder(ridge,1.32,.90)-340*shoulder(ridge,-.20,.70)+350*shoulder(ridge,-3.42,.83)-220*shoulder(ridge,3.60,.72);
  const bays=395*shoulder(inlet,-3.06,.78)-310*shoulder(inlet,-.78,.81)+415*shoulder(inlet,1.81,.77)-205*shoulder(inlet,3.56,.90);
  const inner=shoulder(u,-1.70,1.95)*shoulder(v,-.56,1.95);
  return .046*x-.092*hinge+west*(headland+.038*y)+(1-.65*inner)*(slopes+bays);
}
export function mapGround([u,v,z=0]){
  const x=64*(u-v),y=32*(u+v);
  return [x,y+bend(x,y)-z];
}

