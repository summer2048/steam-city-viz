"""Plan-space meanders shared by paved street tiles, entrances and the sprite painter."""
from functools import lru_cache
from math import sqrt

def shoulder(t,centre,width):
    return 1/(1+((t-centre)/width)**2)**2


@lru_cache(maxsize=262144)
def bend(x,y):
    # Two survey alignments meet at the lowland. Outside the transition each is straight.
    across=x+.30*y+1450
    hinge=(across+sqrt(across*across+1150**2))*.5
    west=(1-across/sqrt(across*across+2700**2))*.5
    # A single, broad turn follows the western headland.
    headland=205/(1+((y+1250)/2500)**2)
    # Long approaches skirt the two ridges, turning again at the headlands.
    # Work in block lengths so separate streets can share a hillside alignment.
    u=x/3840+y/1920;v=y/1920-x/3840
    ridge=u+.20*v
    inlet=v-.16*u
    slopes=(410*shoulder(ridge,1.32,.90)-340*shoulder(ridge,-.20,.70)
            +350*shoulder(ridge,-3.42,.83)-220*shoulder(ridge,3.60,.72))
    bays=(395*shoulder(inlet,-3.06,.78)-310*shoulder(inlet,-.78,.81)
          +415*shoulder(inlet,1.81,.77)-205*shoulder(inlet,3.56,.90))
    inner=shoulder(u,-1.70,1.95)*shoulder(v,-.56,1.95)
    return .046*x-.092*hinge+west*(headland+.038*y)+(1-.65*inner)*(slopes+bays)

def project(u,v):
    x,y=64*(u-v),32*(u+v)
    return x,y+bend(x,y)

