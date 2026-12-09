"""Plan-space meanders shared by paved street tiles, entrances and the sprite painter."""
from math import sqrt

def bend(x,y):
    # Two survey alignments meet at the lowland. Outside the transition each is straight.
    across=x+.30*y+1450
    hinge=(across+sqrt(across*across+1150**2))*.5
    west=(1-across/sqrt(across*across+2700**2))*.5
    # A single, broad turn follows the western headland.
    headland=205/(1+((y+1250)/2500)**2)
    return .046*x-.092*hinge+west*(headland+.038*y)

def project(u,v):
    x,y=64*(u-v),32*(u+v)
    return x,y+bend(x,y)

