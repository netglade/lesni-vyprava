import {species} from './atlas.js'
export const byId = Object.fromEntries(species.map(s=>[s.id,s]))
export const months = ['','leden','únor','březen','duben','květen','červen','červenec','srpen','září','říjen','listopad','prosinec']
export const NAMES = {smrk:'Smrčina',buk:'Bučina',borovice:'Bor',briza:'Březový háj',dub:'Doubrava',okraj:'Paseka'}
export const under = {smrk:'pod smrkem',buk:'pod bukem',dub:'pod dubem',briza:'pod břízou',borovice:'pod borovicí',okraj:'na pasece'}
export const radius = 56, start = {x:0,z:25}, sign = {x:-1.45,z:26.3}
export const GOAL = 6
export const zones = [['smrk',0,19],['briza',-20,10],['borovice',20,11],['buk',-17,-14],['dub',17,-15],['okraj',0,-8]]
export function random(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed)
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
    return ((t ^ t >>> 14) >>> 0) / 4294967296
  }
}
export const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z)
export const trail = z=>2.8*Math.sin((25-z)*.16)+1.4*Math.sin((25-z)*.36)-.145*(25-z)
export const cross = x=> 4+2.6*Math.sin(x*.19+2)+1.4*Math.sin(x*.32)
const spokes = (x,z) => Math.min(Math.abs(x-trail(z))*.91, Math.abs(z-cross(x))*.88)
// The outer trail meanders around the old forest. Keep it well outside
// existing collection spots so expeditions saved in the original area work.
export const loopRadius=a=>44.6+2.35*Math.sin(3*a+.7)+1.62*Math.sin(6*a-.3)+.78*Math.cos(11*a)
export function pathDist(x,z){
  const r=x*x+z*z,d=spokes(x,z)
  if(r<37*37||r>54*54)return d
  return Math.min(d,Math.abs(Math.sqrt(r)-loopRadius(Math.atan2(z,x)))*1.12)
}
const blend=(a,b,x)=>{const u=Math.max(0,Math.min(1,(x-a)/(b-a)));return u*u*(3-2*u)}
export function nursery(x,z){
  const edge=Math.min(Math.hypot((x+18)*.81,z-35),Math.hypot(x-29,(z+30)*.76))
  return 1-blend(5.5,12,edge+1.36*Math.cos(x*.78+z*.44)+Math.sin(z*.64))
}
export function glen(x,z){
  return Math.exp(-(((x+39+.15*z+2*Math.sin(z*.25))/4.3)**2+((z+13)/18)**2))
}
export function district(x,z){
  if(nursery(x,z)>.5)return 'Mlazina'
  if(glen(x,z)>.31)return 'Vlhký žleb'
  if(x>33&&z>-4&&z<23)return 'Borový hřbet'
  return NAMES[area(x,z)]
}
export const clearing = (x,z) => Math.hypot(x*.88,z+8)+Math.sin(z*.7+x*.18)*.72+Math.cos(x*.66)*.6
// Soft verge for the ground cover only. Keep the fixed habitat boundary for saved finds.
export const opening=(x,z)=>1-blend(5.85,10.45,clearing(x,z))
export function area(x,z){
  if(clearing(x,z)<8.7) return 'okraj'
  if(x*x+z*z>35*35){
    if(nursery(x,z)>.35)return 'smrk'
    if(glen(x,z)>.23)return 'briza'
  }
  return coreArea(x,z)
}
function coreArea(x,z){
  if(clearing(x,z)<8.7)return 'okraj'
  let best=Infinity, name
  for(const [id,X,Z] of zones){
    if(id==='okraj')continue
    let d=(x-X)**2+(z-Z)**2
    if(d<best){ name=id;best=d }
  }
  return name
}
function topography(x,z) {
  return Math.sin(x*.126+z*.067)*.82 + .63*Math.cos(z*.18+x*.023) + .21*Math.sin(x*.45-z*.34) +
         .14*Math.cos(.53*z+.39*x) + .027*Math.sin(1.7*x+1.6*z) + .04*Math.sin(1.5*x-z*.85)
}
// The route and all placement / clearance tests still use pathDist in metres.
// Only the surface, stone chips and drifting leaves follow the worn margins.
export function treadAt(x,z,d=pathDist(x,z)){
  const {sin,cos}=Math
  const fade=blend(.54,1.31,sin(.47*x-.58*z)+.61*cos(.82*x+.35*z))
  const width=.53+.098*sin(.91*x+.68*z)+.084*cos(1.47*z-.73*x)+
    .047*sin(3.21*x+2.36*z)-.083*fade
  const edge=d/Math.max(.32,width)
  // Successive steps overlap in patches, never in two parallel wheel ruts.
  const press=.54*sin(3.71*x-4.17*z)+.34*cos(6.31*x+2.65*z)+.25*sin(2.84*x+7.61*z)
  const hollow=blend(-.28,.8,press)*(1-blend(.19,.91,edge))*(1-.57*fade)
  return {edge,fade,hollow}
}

// Hydrology depends on the broader terrain, not the shallow depressions.
export function elevation(x,z){
  const d=pathDist(x,z),base=topography(x,z)
  let m=1,depth=0
  if(d<.96){
    const {edge,fade,hollow}=treadAt(x,z,d)
    m=blend(0,1,.48*edge+.54*d)
    depth=(.059-.019*fade)*(1-m)+.032*hollow
  }
  const hummock=Math.sin(x*3.2+Math.cos(z*2.7))*.033+Math.cos(z*4.18-x*.85)*.021+
      .012*Math.sin(6.7*x+1.35*z)*Math.cos(5.3*z)+.045*Math.sin(x*1.53-z*1.61)
  const outer=blend(32*32,55*55,x*x+z*z)
  const relief=outer===0?0:outer*(1.39*Math.sin(.165*x-.09*z)+.92*Math.cos(.18*z+.064*x)+
      1.67*Math.exp(-(((x-40)/9)**2+((z-10)/15)**2))-1.8*glen(x,z))
  return base+(.1+.9*m)*hummock-depth+relief
}
// Match the actual triangles in forest. At leaf scale even the difference
// between the continuous heightfield and its sampled mesh is conspicuous.
export function terrainSurface(){
  const cache=new Map()
  function height(i,j){
    const key=i+1024*j
    if(!cache.has(key))cache.set(key,elevation(i/6,j/6))
    return cache.get(key)
  }
  return (x,z)=>{
    const i=Math.floor(6*x),j=Math.floor(6*z),u=6*x-i,v=6*z-j
    const a=height(i+1,j),b=height(i,j+1)
    return u+v<=1?height(i,j)*(1-u-v)+a*u+b*v:height(i+1,j+1)*(u+v-1)+a*(1-v)+b*(1-u)
  }
}

const water = (x,z,base) => .52 + .16*Math.cos(z*.34+x*.27) + .135*Math.sin(x*.45-z*.2) - base*.105 + (x*x+z*z>35*35?glen(x,z)*.32:0)
export const moisture = (x,z) => water(x,z,topography(x,z))
// A separate stream keeps all saved find indices, states and weights intact.
// The first guided find stays clear. Small caps catch more drifting litter.
export function litterAt(f,month=9){
  if(!f.index||f.host==='okraj')return null
  const rnd=random(f.variant^0x62ac019),needles=f.host==='smrk'||f.host==='borovice'
  const autumn=Math.max(0,month-8)/3
  const chance=(needles?.32+.06*autumn:.22+.31*autumn)+.22*Math.max(0,1-f.scale)
  if(rnd()>=chance)return null
  if(f.condition==='mold'||f.condition==='leaf')return null
  return {needles,angle:rnd()*Math.PI*2,pine:f.host==='borovice'}
}

export const inSeason = (s,m)=>s.months[0]<=m && s.months[1]>=m
// These are probabilities in a teaching game, not abundance estimates.
// Suitable hosts come first. Topography, soil, light and litter then narrow the search.
const sizes = {babka:43,smrk:160, hnedy:78, zluc:91, liska:20, liskovka:14, cervena:88, zelena:68,kozak:96,klouzek:55,kremenac:143,bedla:115,tygrovana:62}
// Calibrated against the young meshes above ground, including the buried foot.
// The shortest chanterelle is about 25 mm tall. Keep the existing upper limit
// and spread the rolls across the new range instead of clamping them together.
const youngMinimum = {
  liska:.45, liskovka:.46, klouzek:.44, babka:.38,
  hnedy:.32, smrk:.30, zluc:.30, kozak:.30, kremenac:.28,
  cervena:.28, zelena:.30, tygrovana:.30, bedla:.28
}
function youngSize(id,roll){
  const low=youngMinimum[id]
  return {scale:low+(.52-low)*roll,placementScale:.23+.29*roll}
}

// Plant spacing, insect sites and cover ranking affect later random choices.
// Retain the old footprints during planning so saved trips keep their finds.
export const placementScale=f=>f.placementScale??f.scale

export function fitsHabitat(p,id,t,limit=radius){
  if(Math.hypot(p.x,p.z)>limit-1.6 || pathDist(p.x,p.z)<1.1 || distance(sign,p)<2.6)return false
  const wet=moisture(p.x,p.z)
  if(id==='liskovka' && wet<.51)return false
  if(['liska','smrk','hnedy'].includes(id) && wet<.29)return false
  if(id==='bedla' ? clearing(p.x,p.z)>7.95 : clearing(p.x,p.z)<7.4)return false
  if(t && distance(p,t)>3.2)return false
  if(['klouzek','zluc','smrk'].includes(id)&&area(p.x,p.z)==='dub')return false
  if(['tygrovana','zelena'].includes(id)&&!['dub','buk'].includes(area(p.x,p.z)))return false
  return true
}

function originalForest(seed,month) {
  // Retain the old random sequence, host indices and specimen keys. The
  // surrounding stands are appended with their own independent generator.
  const radius=35,pathDist=spokes,area=coreArea
  const rand=random(seed),range=(a,b)=>a+(b-a)*rand()
  const trees=[], finds=[], rocks=[]
  function tree(x,z,type,r,h){
    const t={x,z,type,r,h,y:elevation(x,z),index:trees.length}
    trees.push(t);return t
  }
  const first=tree(-2.48,21.5,'smrk',.38,18)
  const second=tree(4.3,18.3,'smrk',.33,16)
  tree(-4.2,24.3,'smrk',.26,14)
  tree(3.65,23.5,'smrk',.27,15)
  for(let i=0;i<3200;i++){
    const x=range(-48,48),z=range(-48,48),p={x,z},d=Math.hypot(x,z)
    if(d>48 || clearing(x,z)<8.2 || pathDist(x,z)<1.38 || distance(start,p)<3.65 || distance(sign,p)<2.1)continue
    const spacing=range(2.6,4.4)
    if(trees.some(t=>(t.x-x)**2+(t.z-z)**2<spacing**2))continue
    let type=area(x,z)
    if(type==='okraj')type=rand()>.5?'briza':'borovice'
    if(rand()<.13)type=['buk','briza','smrk','borovice','dub'][Math.floor(rand()*5)]
    let r=range(.145,.39)*(type==='briza'?.72:type==='dub'?1.18:1)
    tree(x,z,type,r,range(8,14)+r*12+(type==='smrk'?2:0))
  }
  for(let i=0;i<410;i++){
    const x=range(-39,39), z=range(-39,39),p={x,z}
    if(pathDist(x,z)<1 || distance(p,start)<6.2||distance(p,sign)<2.3||trees.some(t=>distance(t,p)<t.r+.34))continue
    rocks.push({x,z,r:.08+rand()**3*.62,angle:rand()*6.28})
  }
  const valid = (p,id,t) => {
    if(!fitsHabitat(p,id,t,radius))return false
    if(trees.some(tr=>distance(p,tr)<tr.r+.52)||rocks.some(r=>distance(p,r)<r.r+.24)||finds.some(f=>distance(p,f)<.36))return false
    return true
  }
  function add(id,t,p,scale=range(.77,1.22)) {
    const f={id,x:p.x,z:p.z, tree:t?.index??-1, host:t?.type??'okraj', scale, variant:Math.floor(rand()*3),
      weight: Math.round(sizes[id]*scale**2.5*range(.8,1.15)), index:finds.length}
    finds.push(f)
  }
  // An accessible first foraging spot along the trail, using the same habitat tests.
  const lesson = month===11?'hnedy':'smrk'
  for(const [id,host,x,z] of [[lesson,first,-.84,22.64],[lesson,first,-1.34,22.95],[month===6?'zluc':month===11?'liskovka':'cervena',second,3.54,19.65]]){
    const p={x:x+range(-.16,.16),z:z+range(-.19,.19)}
    if(valid(p,id,host))add(id,host,p,id===lesson?1.18:1.04)
  }
  for (const s of species){
    if(!inSeason(s,month))continue
    const edge=s.id==='bedla',hosts=trees.filter(t=>s.trees.includes(t.type)&&Math.hypot(t.x,t.z)<radius-1)
    const target= s.kind==='jedlá' ? (edge?4:8) : 5
    let made=0
    for(let i=0;i<620&&made<target;i++){
      const t=edge?null:hosts[Math.floor(rand()*hosts.length)]
      if(t && t.type!==s.trees[0] && rand()<.57)continue
      const angle=rand()*Math.PI*2, r=range(1.05,2.7)
      const p=edge?{x:range(-8,8),z:range(-15,-1)}:{x:t.x+r*Math.sin(angle),z:t.z+r*Math.cos(angle)}
      if(!valid(p,s.id,t)||distance(p,start)<5.9 || finds.some(f=>distance(f,p)<2.16))continue
      if(['liska','liskovka','hnedy'].includes(s.id)&&moisture(p.x,p.z)<rand()*.78)continue
      add(s.id,t,p); made++
      const count= Math.floor(rand()*(s.id==='liska'?5: s.id==='zelena'||s.id==='tygrovana'?1.5:3))
      for(let j=0;j<count;j++){
        const a=rand()*Math.PI*2, d=range(.4,.96)
        const q={x:p.x+d*Math.cos(a),z:p.z+d*Math.sin(a)}
        if(valid(q,s.id,t))add(s.id,t,q,range(.72,1.06))
      }
    }
  }
  // Variations use a separate random stream. Anatomy, condition and weight
  // therefore stay the same between the forest, examination and collection.
  const shape=random(seed^0x516e4d)
  const babky=finds.filter(f=>f.id==='babka').sort((a,b)=>moisture(b.x,b.z)-moisture(a.x,a.z))
  const infected=new Set(babky.slice(0,Math.max(1,Math.floor(babky.length*.18))))
  for(const f of finds){
    f.variant=1+Math.floor(shape()*0x7ffffffe)
    const damp=moisture(f.x,f.z), dec=['dub','buk','briza'].includes(f.host)
    const roll=shape()
    f.condition=infected.has(f)||f.id==='hnedy'&&f.index>1&&damp>.61&&roll<.065?'mold':
      roll<.14?'young':roll<.24+.12*damp?'slug':roll<.35+(dec?.15:.04)+(month-6)*.024?'leaf':'normal'
    if(f.index===0)f.condition=month>=9?'leaf':'normal'
    if(f.index===1)f.condition='slug'
    if(f.condition==='young')Object.assign(f,youngSize(f.id,shape()))
    else if(f.index===1)f.scale=.76+shape()*.12
    else if(f.index>1)f.scale*=.79+shape()*.34
    f.weight=Math.max(1,Math.round(sizes[f.id]*f.scale**2.6*(.84+.32*shape())*(f.condition==='slug'?.86:1)))
  }
  return {seed,month,trees,rocks,finds}
}

export function generate(seed,month=9,stands=2){
  const world=originalForest(seed,month)
  const {trees,rocks,finds}=world
  const rand=random(seed^0x7d7a219),range=(a,b)=>a+(b-a)*rand(),tau=Math.PI*2
  // Regenerate the former unplayable fringe so the loop never runs through
  // a trunk. The outermost possible old host stands within 34 m.
  // Formerly unreachable rocks can occupy the new trail. Keep the RNG
  // sequence above intact, then clear the same verge used by the radial paths.
  for(let i=rocks.length-1;i>=0;i--){
    const {x,z}=rocks[i]
    if(pathDist(x,z)<1)rocks.splice(i,1)
  }
  const old=trees.slice(),byIndex=new Map()
  trees.length=0
  for(const t of old){
    if(Math.hypot(t.x,t.z)>35.5)continue
    byIndex.set(t.index,trees.length);t.index=trees.length;trees.push(t)
  }
  for(const f of finds)if(f.tree>=0)f.tree=byIndex.get(f.tree)
  const cells=new Map(),cell=(x,z)=>Math.floor(x/5)+100*Math.floor(z/5)
  function store(t){
    const k=cell(t.x,t.z)
    if(!cells.has(k))cells.set(k,[])
    cells.get(k).push(t)
  }
  for(const t of trees)store(t)
  function crowded(x,z,r){
    const key=cell(x,z)
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const group=cells.get(key+i+j*100)
      if(group&&group.some(t=>(t.x-x)**2+(t.z-z)**2<r*r))return true
    }
    return false
  }
  const belt=radius+11
  for(let i=0;i<5800;i++){
    const x=range(-belt,belt),z=range(-belt,belt),d=x*x+z*z
    if(d>belt*belt||d<35.5**2||pathDist(x,z)<1.17)continue
    const age=nursery(x,z)
    if(crowded(x,z,range(2.58,4.2)*(1-.39*age)))continue
    let type=area(x,z)
    if(rand()<.15)type=['briza','buk','smrk','borovice','dub'][Math.floor(rand()*5)]
    const young=rand()<age*.94
    const r=young?range(.072,.156):range(.155,.415)*(type==='briza'?.74:1)
    const h=young?range(4.2,8.7):range(9,15.2)+10*r+(type==='smrk'?2:0)
    const tree={x,z,type,r,h,index:trees.length,y:elevation(x,z)}
    store(tree);trees.push(tree)
  }
  for(let i=0;i<670;i++){
    const a=rand()*tau,d=range(39,radius+4),x=d*Math.cos(a),z=d*Math.sin(a)
    if(pathDist(x,z)<1||crowded(x,z,.83))continue
    rocks.push({x,z,r:.08+rand()**3*.62,angle:rand()*tau})
  }
  // Choose host trees and damp or dry microsites before placing satellite
  // fruit. Preserve the seasonal and species constraints of the core forest.
  for(const s of species){
    if(!inSeason(s,month)||s.id==='bedla')continue
    const hosts=trees.filter(t=>s.trees.includes(t.type)&&Math.hypot(t.x,t.z)>36&&Math.hypot(t.x,t.z)<radius-.75)
    if(!hosts.length)continue
    let target=s.kind==='jedlá'?13:8
    for(let i=0;i<390&&target>0;i++){
      const t=hosts[Math.floor(rand()*hosts.length)]
      if(t.type!==s.trees[0]&&rand()<.52)continue
      const a=rand()*tau,r=range(.94,2.7),X=t.x+r*Math.cos(a),Z=t.z+r*Math.sin(a)
      if(finds.some(f=>(f.x-X)**2+(f.z-Z)**2<1.78**2))continue
      const count=1+Math.floor(rand()*(s.id==='liska'?5:2.7))
      for(let j=0;j<count;j++){
        const angle=rand()*tau,d=j?range(.4,.99):0,x=X+Math.cos(angle)*d,z=Z+Math.sin(angle)*d
        const dist=Math.hypot(x,z),site=area(x,z),wet=moisture(x,z)
        if(dist<34.4||dist>radius-1.6||pathDist(x,z)<1.1||Math.hypot(t.x-x,t.z-z)>3.2)continue
        if(s.id==='liskovka'&&wet<.51)continue
        if(['smrk','hnedy','liska'].includes(s.id)&&wet<.29)continue
        if(['liska','hnedy','liskovka'].includes(s.id)&&wet<rand()*.78)continue
        if(['klouzek','zluc','smrk'].includes(s.id)&&site==='dub')continue
        if(['tygrovana','zelena'].includes(s.id)&&!['dub','buk'].includes(site))continue
        if(crowded(x,z,.96)||rocks.some(b=>(b.x-x)**2+(b.z-z)**2<(b.r+.24)**2)||finds.some(f=>(f.x-x)**2+(f.z-z)**2<.36**2))continue
        const roll=rand(),dec=['buk','briza','dub'].includes(t.type)
        const condition=wet>.59&&['hnedy','babka'].includes(s.id)&&rand()<.11?'mold':
          roll<.14?'young':roll<.24+.12*wet?'slug':roll<.35+(dec?.15:.04)+(month-6)*.024?'leaf':'normal'
        const size=condition==='young'?youngSize(s.id,rand()):{scale:range(.68,1.31)}
        const weight=Math.max(1,Math.round(sizes[s.id]*size.scale**2.6*range(.84,1.16)*(condition==='slug'?.86:1)))
        finds.push({id:s.id,x,z,tree:t.index,host:t.type,...size,variant:1+Math.floor(rand()*0x7ffffffe),weight,index:finds.length,condition})
        if(!j)target--
      }
    }
  }
  if(stands>=2)shapeStands(world,cells,cell,store,crowded)
  return world
}

// Work only after the last specimen roll. Keep the tree array in place:
// both fruit hosts and the per-tree geometry seeds depend on its indices.
function shapeStands({seed,trees,rocks,finds},cells,cell,store,crowded){
  const rnd=random(seed^0x73ac6d5),tau=2*Math.PI
  const a=tau*rnd(),b=tau*rnd(),c=tau*rnd()
  const cover=(x,z)=>Math.sin(.28*x+.12*z+a)+.76*Math.cos(.26*z-.15*x+b)+
    .46*Math.sin(.53*x-.29*z+c)+.27*Math.cos(.47*z+.61*x-a)
  const hosts=new Set(finds.map(f=>f.tree))
  const gaps=[],groups=[]
  for(const t of trees){
    const {x,z,index}=t
    if(x*x+z*z>60**2||nursery(x,z)>.32)continue
    const density=cover(x,z)
    if(density<-.18&&index>=4&&!hosts.has(index)&&rnd()<blend(-.14,-.94,density))gaps.push(t)
    else if(density>1.13&&x*x+z*z<55**2&&pathDist(x,z)>2.4){
      groups.push({tree:t,height:4.7+4*rnd()})
    }
  }
  // Regeneration comes in little groups of similarly aged trees. Reuse
  // the existing spacing grid and budget, leaving the old stem if no
  // suitable patch is available. The outer ring still hides the horizon.
  for(const t of gaps){
    for(let i=0;i<36&&groups.length;i++){
      const {tree,height}=groups[Math.floor(rnd()*groups.length)]
      const angle=rnd()*tau,d=1.85+2.55*rnd()
      const x=tree.x+d*Math.cos(angle),z=tree.z+d*Math.sin(angle)
      if(cover(x,z)<.36||clearing(x,z)<8.7||pathDist(x,z)<1.9||
         distance(start,{x,z})<5||distance(sign,{x,z})<2.6||crowded(x,z,1.72))continue
      if(rocks.some(p=>(p.x-x)**2+(p.z-z)**2<(p.r+.42)**2)||
         finds.some(p=>(p.x-x)**2+(p.z-z)**2<1.17**2))continue
      const old=cells.get(cell(t.x,t.z))
      old.splice(old.indexOf(t),1)
      // Keep every recruit below the adult canopy threshold (9.5 m).
      const h=Math.min(9.4,height*(.84+.27*rnd()))
      const type=rnd()<.8?tree.type:area(x,z)
      Object.assign(t,{x,z,y:elevation(x,z),type,h,r:h*(.013+.006*rnd())})
      store(t)
      break
    }
  }
  // Competition for light raises the live crown and drives growth into
  // the gap opposite the neighbours. Smaller saplings cast less shade.
  for(const t of trees){
    const {x,z,type,r,h}=t,key=cell(x,z)
    let dx=0,dz=0,sum=0
    for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
      const list=cells.get(key+i+100*j)
      if(!list)continue
      for(const q of list){
        if(q===t)continue
        const u=x-q.x,v=z-q.z,d2=u*u+v*v
        if(d2>=64)continue
        const weight=(1-d2/64)**2*Math.min(1,q.r/.21)
        const pull=weight/Math.sqrt(d2)
        dx+=u*pull;dz+=v*pull;sum+=weight
      }
    }
    const dense=blend(.7,4.3,sum),edge=Math.min(1,Math.hypot(dx,dz)/(sum+.35)*1.8)
    const young=h<9.5,oak=type==='dub',birch=type==='briza',spruce=type==='smrk'
    const lean=rnd()<(birch?.35:spruce?.09:.18)
    const fork=!young&&r>.245&&(oak||type==='buk')&&rnd()<(oak?.32:.21)
    const broken=spruce&&!young&&r>.23&&rnd()<.09
    if(!young){
      const stature=spruce?1.13:type==='buk'?1.09:birch?.91:oak?.94:1
      t.h=h*stature*(.92+.15*dense)*(broken?.73:1)
    }
    t.growth={dense,edge,angle:Math.atan2(dz,dx),lean,fork,broken}
  }
}

export function collectible(f){
  return byId[f.id].kind==='jedlá'&&!['mold','young'].includes(f.condition)
}
export const conditions={
  normal:{name:'Dospělá',note:''},
  slug:{name:'Požerek',note:'Požerek od slimáka nevypovídá o jedlosti.'},
  young:{name:'Mladá',note:'U mladé houby mohou některé znaky chybět.'},
  leaf:{name:'S listem',note:'List může zakrývat část klobouku.'},
  mold:{name:'Nedohub',note:'Bílý až žlutý povlak značí nedohub. Odkrojení nestačí.'}
}
