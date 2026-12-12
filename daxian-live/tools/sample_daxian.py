"""Convert front view of the supplied 1055x1491 model sheet to particle attributes.
Usage: python tools/sample_daxian.py path-to-standard-sheet.png
The binary has no image layer. Each point stores u,v,depth,R,G,B and rim weight.
"""
from PIL import Image
import sys,random,math,struct
from pathlib import Path
random.seed(617)
im=Image.open(sys.argv[1]).convert('RGB')
assert im.size==(1055,1491)
# Outline of the front view, including gaps below both sleeves and between boots
outline=[(120,208),(110,204),(86,177),(74,154),(70,135),(75,119),(87,111),(100,113),(114,123),(126,143),(132,159),(186,159),(201,130),(218,115),(231,112),(244,118),(249,132),(247,151),(237,171),(220,191),(195,207),(200,215),(225,222),(235,235),(237,270),(231,282),(218,287),(211,310),(199,333),(214,343),(237,372),(268,397),(284,418),(286,439),(279,449),(269,451),(253,467),(241,470),(229,452),(241,519),(222,522),(220,548),(214,554),(172,554),(172,529),(144,529),(143,551),(137,554),(95,554),(94,531),(91,521),(72,520),(86,450),(77,468),(62,471),(48,456),(39,458),(28,450),(26,430),(33,413),(52,392),(75,368),(95,347),(117,333),(106,317),(96,282),(83,274),(81,240),(90,223)]
rows={}
for y in range(110,555):
 xs=sorted(a+(c-a)*(y-b)/(d-b) for (a,b),(c,d) in zip(outline,outline[1:]+outline[:1]) if min(b,d)<=y<max(b,d))
 rows[y]=[(x,z) for x,z in zip(xs[::2],xs[1::2])]
def inside(x,y):
 return any(a<=x<=b for a,b in rows.get(y,[]))
def dome(x,y,cx,cy,w,h):
 return math.sqrt(max(0,1-((x-cx)/w)**2-((y-cy)/h)**2))
data=[]
for y in rows:
 for x in range(26,287):
  if not inside(x,y):continue
  r,g,b=im.getpixel((x,y))
  edge=any(not inside(x+i,y+j) for i,j in [(2,0),(-2,0),(0,2),(0,-2)])
  eyes=219<=y<=285 and 80<x<238
  tooth=284<y<299 and r>155
  z=0.1+.40*dome(x,y,157,432,85,154)
  if y<338:z=.17+.63*dome(x,y,157,268,73,94)
  if y<208:z=.32+.34*dome(x,y,159,186,43,52) if 126<x<192 and y>158 else -.24+.21*dome(x,y,158,166,88,84)
  if eyes:z=.77+.27*max(dome(x,y,k,253,40,38) for k in [121,197])
  if tooth or 303<y<340 and r>1.6*g:z=.88
  if y>375 and abs(x-157)>83:z=.26
  if random.random()>(.98 if eyes or tooth or edge else .69 if y<342 else .55):continue
  data.append((x,y,z+random.gauss(0,.022),r,g,b,255 if edge else 0))
random.shuffle(data)
dest=Path(__file__).resolve().parents[1]/'public/assets/v56b/stars.bin'
with dest.open('wb') as out:
 for x,y,z,r,g,b,e in data:
  out.write(struct.pack('<HHBBBBB',x,y,round(z*143+55),r,g,b,e))
print(len(data))
