export function bend(x,y){
  const across=x+.30*y+1450,hinge=(across+Math.hypot(across,1150))*.5;
  const west=(1-across/Math.hypot(across,2700))*.5,headland=205/(1+((y+1250)/2500)**2);
  return .046*x-.092*hinge+west*(headland+.038*y);
}
export function mapGround([u,v,z=0]){
  const x=64*(u-v),y=32*(u+v);
  return [x,y+bend(x,y)-z];
}

