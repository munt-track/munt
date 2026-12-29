"""Bakes NYC Open Data into map.json. Usage: build_map.py <dir with cl,bld,nta,boro,parks,hyd .json> <out>
Units: decimetres. x = east, y = south (three.js z). Polylines/polygons are delta-coded flat int lists."""
import json,sys,math,collections
from shapely.geometry import shape,LineString,Point,Polygon,MultiPolygon
from shapely.ops import unary_union,transform
from shapely.strtree import STRtree
from shapely import make_valid
src,out=sys.argv[1:3]
L=lambda n:json.load(open(f'{src}/{n}.json'))
LAT,LON=40.7580,-73.9855   # Times Square is the origin
KX=111320*math.cos(math.radians(40.78));KY=111050
P=lambda x,y,z=None:((x-LON)*KX,-(y-LAT)*KY)
geo=lambda g:transform(lambda x,y,z=None:(((x-LON)*KX),(-(y-LAT)*KY)),shape(g))
def polys(g):
    g=make_valid(g) if not g.is_valid else g
    if g.geom_type=='Polygon':return [g]
    return [p for q in getattr(g,'geoms',[]) for p in polys(q)]
def enc(cs):
    o=[];px=py=0
    for x,y in cs:
        X,Y=round(x*10),round(y*10);o+=[X-px,Y-py];px,py=X,Y
    return o
def ring(r):return enc(list(r.coords)[:-1])
land=max(polys(geo(next(b for b in L('boro') if b['borocode']=='1')['the_geom'])),key=lambda p:p.area)
print('land km2',land.area/1e6)
near=land.buffer(3)
# streets
names=[];nid={}
def name(s):
    s=' '.join((s or '').split())
    if s not in nid:nid[s]=len(names);names.append(s)
    return nid[s]
nodes=[];nkey={}
def node(x,y):
    k=(round(x),round(y))
    for dx in(0,-1,1):
        for dy in(0,-1,1):
            if (k[0]+dx,k[1]+dy) in nkey:return nkey[(k[0]+dx,k[1]+dy)]
    nkey[k]=len(nodes);nodes.append((x,y));return nkey[k]
edges=[];paths=[]
for c in L('cl'):
    t=c['rw_type']
    if c['status']!='2' or 'the_geom' not in c:continue
    lv=(c.get('from_level_code'),c.get('to_level_code'))
    n=c.get('full_street_name') or ''
    if t in('1','2','10','13') and c['trafdir']!='NV':kind=0
    elif t in('6','7','1') and lv==('13','13'):kind=1
    else:continue
    if t=='2' and lv!=('13','13'):continue
    if any(w in n for w in('BRIDGE','TUNNEL','TUNL','BRG','UNDERPASS')):continue
    for g in geo(c['the_geom']).geoms:
        if not near.contains(g):continue
        g=g.simplify(.6);cs=list(g.coords)
        if g.length<2:continue
        if kind:paths.append(cs);continue
        a,b=node(*cs[0]),node(*cs[-1])
        if a==b:continue
        w=float(c.get('streetwidth') or 30)*.3048
        w=max(9.5 if t!='10' else 6,min(w,34))
        d={'FT':1,'TF':2,'TW':0}[c['trafdir']]
        lanes=int(c.get('number_travel_lanes') or 1) or 1
        park=int(c.get('number_park_lanes') or 0)
        edges.append(dict(a=a,b=b,cs=[nodes[a]]+cs[1:-1]+[nodes[b]],w=w,d=d,l=lanes,p=park,n=name(n),h=1 if t=='2' else 0,bl=1 if c.get('bike_lane') in('1','2') else 0))
# keep the largest connected component
par=list(range(len(nodes)))
def f(x):
    while par[x]!=x:par[x]=par[par[x]];x=par[x]
    return x
for e in edges:par[f(e['a'])]=f(e['b'])
big=collections.Counter(f(e['a']) for e in edges).most_common(1)[0][0]
edges=[e for e in edges if f(e['a'])==big]
use=sorted({n for e in edges for n in(e['a'],e['b'])});re_={o:i for i,o in enumerate(use)}
print('edges',len(edges),'nodes',len(use),'km',sum(LineString(e['cs']).length for e in edges)/1000,'paths',len(paths))
# water inside the island
lakes=[]
for h in L('hyd'):
    if 'the_geom' not in h:continue
    for p in polys(geo(h['the_geom'])):
        if p.area<4e5 and p.area>400 and land.buffer(-20).contains(p):lakes.append(p.simplify(2))
print('lakes',len(lakes),[round(p.area) for p in lakes][:20])
# buildings, with the roadway cut out
road=[LineString(e['cs']).buffer(e['w']/2+1.2,cap_style='flat') for e in edges]
tree=STRtree(road);B=[];cut=0
for b in L('bld'):
    if 'the_geom' not in b:continue
    h=float(b.get('height_roof') or 0)*.3048
    if h<2.5:continue
    for p in polys(geo(b['the_geom'])):
        if p.area<18 or not near.contains(p.representative_point()):continue
        hit=[road[i] for i in tree.query(p,'intersects')]
        if hit:
            cut+=1;p=p.difference(unary_union(hit))
        for q in polys(p):
            if q.area<18:continue
            q=Polygon(q.exterior).simplify(.7 if q.area<1500 else 1.2)
            for z in polys(q):
                if z.area>=18:B.append([round(h)]+ring(z.exterior))
print('buildings',len(B),'cut',cut,'verts',sum(len(b)//2 for b in B))
parks=[]
for p in L('parks'):
    if 'multipolygon' not in p:continue
    for q in polys(geo(p['multipolygon']).intersection(land)):
        q=Polygon(q.exterior).simplify(2)
        if not q.is_empty and q.area>700:parks.append(ring(q.exterior))
zones=[]
for z in L('nta'):
    for q in polys(geo(z['the_geom']).intersection(land.buffer(40))):
        q=q.simplify(12)
        if q.area>2e4:zones.append([z['ntaname'],ring(q.exterior)])
piers=max(polys(unary_union([land]+[LineString(e['cs']).buffer(e['w']/2+4) for e in edges])),key=lambda p:p.area)
piers=Polygon(piers.exterior).simplify(1.5)
json.dump(dict(names=names,nodes=enc([nodes[i] for i in use]),
 edges=[[re_[e['a']],re_[e['b']],round(e['w']*10),e['d'],e['l'],e['p'],e['n'],e['h'],e['bl']]+enc(e['cs'][1:-1]) for e in edges],
 paths=[enc(LineString(p).simplify(1).coords) for p in paths],land=[ring(piers.exterior)]+[ring(r) for r in piers.interiors],
 lakes=[ring(p.exterior) for p in lakes],parks=parks,zones=zones,buildings=B),open(out,'w'),separators=(',',':'))
