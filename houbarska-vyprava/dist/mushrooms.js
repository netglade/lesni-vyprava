// Fruit bodies are built in millimetres. The public meshes use Three's metre scale.
// Morphology reference for every species: the matching ČMS atlas entry in atlas.js.
import * as THREE from './vendor/three.module.min.js';

const TAU = Math.PI * 2;
const {sin, cos, abs, floor, min, max, pow, sqrt} = Math;
const clamp = x => Math.min(1, Math.max(x, 0));
const fade = x => { x = clamp(x); return x * x * (3 - 2 * x); };
const mix = (x, y, amount) => x + (y - x) * amount;
const random = seed => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
const pixelColors = new Map();
function pigment(hex) {
  if (!pixelColors.has(hex)) pixelColors.set(hex, new THREE.Color(hex));
  return pixelColors.get(hex);
}
function blend(a, b, t) { return pigment(a).clone().lerp(pigment(b), clamp(t)); }

const CAP = 0, STRIAE = 1, FIBRE = 2, LIGHT_NET = 3, DARK_NET = 4;
const SCABERS = 5, SNAKE = 6, PORES = 7, PLAIN = 8;
const CRACKS = 9, WINE = 10, BLOOM = 11;
const SCALES = 12, GLANDS = 13, VELVET = 14;
const tileSize = 384, tileRows = 5;
let skin, relief;
const surfaces = new Map(), displayModels = new Map();

// A single shared atlas, including cells for two distinct reticulations.
// Written as data so model generation is deterministic and works without a DOM.
function surfaceAtlas() {
  const size = tileSize * 3, rows = tileSize * tileRows;
  const data = new Uint8ClampedArray(size * rows * 4);
  const reliefData = new Uint8ClampedArray(size * rows * 2);
  const rand = random(673);
  const grid = Float32Array.from({length: 256 * 256}, rand);
  const hash = (x, y) => grid[(x & 255) + ((y & 255) << 8)];
  function noise(x, y) {
    const i = floor(x), j = floor(y), u = fade(x - i), v = fade(y - j);
    return mix(mix(hash(i, j), hash(i+1, j), u), mix(hash(i, j+1), hash(i+1, j+1), u), v);
  }
  function cells(x, y, pore) {
    let a = 9, b = 9;
    for (let j = floor(y)-1; j <= floor(y)+1; j++) {
      for (let i = floor(x)-1; i <= floor(x)+1; i++) {
        const dx = i + .14 + hash(i, j) * .72 - x, dy = j + .14 + hash(i+71, j) * .72 - y;
        const d = dx*dx + dy*dy;
        if (d < a) { b = a; a = d; } else if (d < b) b = d;
      }
    }
    return pore ? fade((.39 - sqrt(a)) * 3.5) : fade((sqrt(b) - sqrt(a)) * 5.3);
  }
  for (let y = 0; y < tileSize; y++) for (let x = 0; x < tileSize; x++) {
    const u = x / tileSize, v = y / tileSize;
    const d = (y * size + x) * 4;
    function put(tile, r, g = r, b = g, gloss = 255, height) {
      const i = d + (floor(tile / 3) * tileSize * size + tile % 3 * tileSize) * 4;
      data[i] = r; data[i+1] = g; data[i+2] = b; data[i+3] = 255;
      const raised = tile === SCABERS || tile === SNAKE || tile === DARK_NET;
      reliefData[i/2] = height ?? (raised ? 255 - g : g);
      reliefData[i/2+1] = gloss;
    }
    const fleck = (rand() - .5) * 21;
    const mottle = (noise(12*u, 12*v) - .5) * 38 + (noise(35*u, 35*v)-.5) * 22;
    const fine = (noise(107*u, 94*v) - .5) * 17;
    const thread = 1 - noise(125*u + .8*sin(v*9) + .25*sin(v*19), 10*v);
    const curls = noise(u*7,v*7);
    const freckles = fade((noise(74*u,74*v)+.45*noise(u*191,v*195)-1.21)*7);
    const bloom = (noise(5*u+.5*noise(v*9,u*9), v*5) - .5)*32;
    const dew = fade((noise(132*u,130*v)+.26*noise(35*u,37*v)-1.08)*11);
    const satin = 237 + 1.28*mottle + fine + fleck*.79 + bloom - freckles*81;
    put(CAP,satin,satin + fine*.45 - freckles*19,satin + fine*.7 - freckles*27,
      171+71*curls+fleck+fine-dew*85, 180 + .87*mottle + 1.37*fine + fleck*.82 - freckles*67+dew*64);
    const ray = Math.atan2(y - tileSize / 2, x - tileSize / 2);
    const r = Math.hypot(u-.5, v-.5);
    const silk = 1 - noise(115*ray + sin(r*27)*.35, r*11);
    const brush = satin + 11 - silk*silk*72;
    put(STRIAE, brush, brush, brush - silk*silk*23);
    const fibre = 251 - thread*thread*46 + fine + fleck;
    put(FIBRE, fibre, fibre - 7*thread, fibre - 17*thread);
    const nx = .68*noise(u*24, v*10) + .23*noise(u*55, v*28) + .12*noise(u*88,v*70);
    const ny = .52*noise(u*16, v*14) + .16*noise(u*56, v*33);
    const pearl = cells(65*u+1.6*nx, 22*v+ny*1.52, false) * fade((v-.119)*1.61)*(.77+.27*noise(14*u,17*v));
    const coal = (1 - cells(22*u+nx, 8*v+ny, false)) * (.72+.36*noise(u*33,v*41));
    put(LIGHT_NET, fibre+9-34*pearl, fibre+9-56*pearl, fibre+12-77*pearl);
    const tawny = (1-coal*.59) * (fibre+5);
    put(DARK_NET, tawny, tawny - coal*28, tawny - coal*38);
    const scab = fade((noise(u*66 + nx, v*48) + .47*noise(u*132, v*101) - .88)*6.5);
    const gray = fibre + 7 - scab*(160 + 48*rand());
    put(SCABERS, gray+3, gray, gray-4);
    // Broken, flaking bands below the parasol ring. Keep a single tile
    // all along the stem so the transition to plain fibres has no UV seam.
    const warp=1.36*noise(6*u,17*v)+.52*noise(19*u,48*v)+.18*noise(56*u,131*v);
    const flakes=noise(22*u+nx*1.6,130*v+2*warp);
    const gaps=noise(99*u,176*v);
    const bands=sin(v*219+1.9*sin(TAU*3*u+v*12)+warp*3);
    // Narrow flecks break up towards the flared, almost bare foot.
    const stripe=fade((bands*.26+flakes+gaps*.46-.70)*3.7)*
      fade((v-.085+.043*(nx-.5))*6)*fade((.76-v+.04*(warp-1))*29);
    put(SNAKE, fibre-69*stripe, fibre-98*stripe, fibre-116*stripe,255,
      147+fleck*.55+thread*15+stripe*24);
    // Detached brown cuticle, finer fragments and torn fibres between scales.
    const tuft=noise(u*152+.41*nx,v*161+ny);
    const spot=fade((noise(u*68+nx,v*65+ny)+tuft*.47+.23*noise(32*u,32*v)-1.12)*5.5);
    const felt=237+fine+1.6*fleck+12*(tuft-.5)+.74*mottle;
    put(SCALES,felt-68*spot,felt-92*spot,felt-112*spot,255,140+fleck*2+fine*2+45*spot);
    const grain=fade((noise(74*u,86*v)+.46*noise(144*u,151*v)-1.05)*12);
    const specks=grain*(.19+.81*fade((v-.55+.15*nx)*6));
    put(GLANDS,fibre-123*specks,fibre-171*specks,fibre-192*specks,251,154+fleck+69*specks);
    const velvet=225+fine+fleck*1.6+mottle+.55*bloom;
    put(VELVET,velvet,velvet-1,velvet-5,255,135+fleck*3+fine);
    const pore = cells(u*104, v*104, true);
    put(PORES, 248 + fleck - 98*pore, 248 + fleck - 112*pore, 248 + fleck - 121*pore);
    put(PLAIN, 252);
    // The dry skin splits in patches. Vary their size, erode the lips,
    // and reveal a little muted red on only part of the exposed tissue.
    const x0=14*u+.87*nx+.175*noise(u*92,v*78),y0=14*v+1.03*ny+.18*noise(u*81,v*89);
    const fault=cells(x0,y0,false);
    const weather=fade((.92-curls+.26*(tuft-.5))*1.78);
    const split=weather*(1-fade(fault/(.083+.28*weather)));
    const hair=fade((.64-curls)*3)*(1-fade(cells(2.26*x0,2.4*y0,false)*5.8));
    const pink=fade((noise(9*u,11*v)+.34*noise(55*u,56*v)-.67)*3.2);
    const edge=29*weather*(1-fault)+31*hair;
    const ground=179+.82*mottle+.7*bloom+fine+1.47*fleck+edge;
    put(CRACKS,mix(ground,255,split),mix(ground-1,244-51*pink,split),
      mix(ground-4,221-42*pink,split),255,175+fleck*2+fine-115*split-29*hair);
    const streaks=fade((thread*.54+noise(86*u,54*v)*.57+.42*tuft-.61)*3.1)*fade((.92-v)*1.9);
    put(WINE,fibre-streaks*48,fibre-4-streaks*137,fibre-17-streaks*84,252,159+streaks*72+fleck);
    const fluff = 241 + fleck*1.6 + mottle*.55 + fine*1.1;
    put(BLOOM,fluff,fluff,fluff-5,255,140+fleck*4+fine*3+mottle);
  }
  const tex = new THREE.DataTexture(new Uint8Array(data.buffer), size, rows, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  relief = new THREE.DataTexture(new Uint8Array(reliefData.buffer), size, rows, THREE.RGFormat);
  for (const map of [tex,relief]) {
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.needsUpdate = true;
  }
  return tex;
}

// Small soft contact under the thumb. Its endpoints follow the same morphs
// as the glove, including when a bent stem turns on the way to the basket.
export const thumbPad = new THREE.Vector3(0,-100,0);
export const thumbJoint = new THREE.Vector3(0,-100,0);
function material(roughness) {
  skin ??= surfaceAtlas();
  if (!surfaces.has(roughness)) {
    const m = new THREE.MeshStandardMaterial({
      map:skin, bumpMap:relief, roughnessMap:relief, bumpScale:.00091, vertexColors:true, roughness, side:THREE.DoubleSide
    });
    m.onBeforeCompile=shader=>{
      shader.uniforms.pad={value:thumbPad};
      shader.uniforms.joint={value:thumbJoint};
      const varying='varying vec3 tissuePosition;\n';
      shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        tissuePosition=(modelMatrix*vec4(position,1.)).xyz;
      `);
      shader.fragmentShader=varying+'uniform vec3 pad,joint;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 axis=joint-pad;
        vec3 offset=tissuePosition-pad;
        float u=clamp(dot(axis,offset)/max(.00001,dot(axis,axis)),0.,1.);
        float gap=length(offset-u*axis)-mix(.010,.012,u);
        outgoingLight*=.45+.55*smoothstep(-.002,.016,gap);
        #include <opaque_fragment>
      `);
    };
    m.userData.mushroomSurface=true;
    surfaces.set(roughness,m);
  }
  return surfaces.get(roughness);
}

// r/edge/rise describe the cap. A profile starts at the top of the stipe and
// ends at its foot. The hollow of a funnel has negative rise in its profile.
const forms = {
  smrk: {
    r:74, edge:94, rise:42, rough:.514, hues:[0x452415,0x844622,0xf5dfbd], under:0xffedb5,
    stem:[[19,105],[19,94],[21,78],[27,58],[32.5,39],[33.5,26],[31,11],[24,3],[10,.5],[0,0]],
    stalk:0xfff8e9, skin:LIGHT_NET
  },
  babka: {
    r:46, edge:60, rise:22, rough:.91, hues:[0x81796e,0x958e7b,0xb8a789], under:0xe0d958,
    stem:[[8,66],[8,56],[8.6,46],[9.2,32],[9.4,21],[8.2,11],[6.8,4],[4,1],[0,0]],
    stalk:0xffed9b, skin:WINE
  },
  hnedy: {
    r:56, edge:79, rise:35, rough:.5, hues:[0x572617,0x8e4221,0xcf8440], under:0xeada6d,
    stem:[[12,87],[12,75],[13,60],[15,43],[17,26],[16,12],[12,4],[5,.5],[0,0]],
    stalk:0xc9864b, skin:FIBRE
  },
  zluc: {
    r:65, edge:86, rise:34, rough:.84, hues:[0x926039,0xbb834c,0xe6b076], under:0xffbaba,
    stem:[[14,96],[14,86],[15,68],[19,47],[22,30],[21,16],[17,5],[10,1],[0,0]],
    stalk:0xe9c389, skin:DARK_NET
  },
  liska: {
    r:39, edge:69, rise:20, rough:.77, hues:[0xf8a620,0xffbf22,0xffdf68], under:0xffcc48,
    stem:[[10.8,43],[9.6,34],[8.6,26],[7.3,17],[6.9,8],[6,3],[3,.5],[0,0]],
    stalk:0xffda69, skin:FIBRE, shape:'funnel', gills:23
  },
  liskovka: {
    r:33, edge:57, rise:15, rough:.87, hues:[0xc64b0b,0xf68112,0xffba57], under:0xff7910,
    stem:[[5.2,45],[4.5,40],[4.1,30],[4.2,18],[4.5,10],[4,4],[3,1],[0,0]],
    stalk:0xec791b, skin:FIBRE, shape:'funnel', gills:62
  },
  cervena: {
    r:79, edge:123, rise:43, rough:.4, hues:[0xb80905,0xf6230b,0xff7718], under:0xfff9e3,
    stem:[[11,134],[11,115],[11.4,90],[12.5,63],[14,39],[20,28],[22,19],[20,10],[14,3],[7,.5],[0,0]],
    stalk:0xfff9e9, skin:FIBRE, shape:'agaric', gills:97, ring:[11.4,92,28,21], crust:true
  },
  zelena: {
    r:62, edge:112, rise:30, rough:.54, hues:[0x69702b,0xa7ab41,0xe3da8c], under:0xfffdf4,
    stem:[[8.4,120],[8.5,104],[9,78],[10,53],[11,33],[14,23],[16,13],[15,7],[11,2],[0,0]],
    stalk:0xf9f6dc, skin:FIBRE, shape:'agaric', gills:89, ring:[9,87,21,17], volva:true
  },
  kozak: {
    r:57, edge:110, rise:39, rough:.65, hues:[0x66412c,0x94613a,0xd4a571], under:0xeae3d5,
    stem:[[9,118],[9.2,104],[9.7,79],[11,57],[13.2,32],[13,15],[11,5],[8,1],[0,0]],
    stalk:0xf7f2e7, skin:SCABERS
  },
  klouzek: {
    r:54, edge:56, rise:29, rough:.25, hues:[0x4c261c,0x79391e,0xab5e2c], under:0xffe383,
    stem:[[10,61],[10.1,53],[10.4,44],[11.3,34],[12.1,23],[12.4,14],[11.3,6],[8,2],[0,0]],
    stalk:0xfff0d7, skin:GLANDS, ring:[10.8,39,19,8]
  },
  kremenac: {
    r:68, edge:135, rise:47, rough:.82, hues:[0xa7370b,0xe96816,0xfc993e], under:0xe6e1d1,
    stem:[[13,150],[13,130],[14,105],[16,78],[19,51],[21,29],[20,15],[16,5],[9,.5],[0,0]],
    stalk:0xfff8e8, skin:SCABERS
  },
  bedla: {
    r:119, edge:218, rise:44, rough:.8, hues:[0x66442d,0xf2e5d1,0xfff8ef], under:0xfff2dc,
    stem:[[8,227],[8.2,208],[8.8,168],[9.3,118],[10.7,65],[12.5,39],[17.5,26],[20.7,19],[21.5,13],[19,6],[12,2],[0,0]],
    stalk:0xfff5dc, skin:SNAKE, shape:'parasol', gills:130, ring:[9.3,167,26,12]
  },
  tygrovana: {
    r:55, edge:104, rise:31, rough:.51, hues:[0x54402f,0x896443,0xc79962], under:0xfffbed,
    stem:[[7.5,111],[7.6,98],[7.7,80],[8.4,56],[9.2,34],[10,25],[15.4,19],[17,13],[14,5],[9,1],[0,0]],
    stalk:0xfffaeb, skin:FIBRE, shape:'agaric', gills:92, ring:[7.8,76,17,13], crust:true
  }
};

// Rows of the outer skin run from the centre of the pileus, over the lip and
// back underneath. Two curves at the rim allow a crisp change in the tissue.
const outlines = {
  button: [[0,1],[.22,.977],[.51,.896],[.74,.745],[.90,.57],[.98,.37],[1,.205],[.974,.094],[.87,0]],
  bud: [[0,1],[.25,.99],[.48,.926],[.70,.789],[.865,.586],[.966,.358],[1,.154],[.992,.062],[.956,0]],
  bolete: [[0,1],[.21,.99],[.45,.92],[.67,.77],[.865,.54],[.97,.30],[1,.12],[.99,.034],[.96,0]],
  agaric: [[0,1],[.18,.99],[.43,.88],[.65,.71],[.84,.46],[.96,.21],[1,.04],[.99,0]],
  parasol:[[0,1],[.055,.987],[.111,.862],[.19,.788],[.39,.704],[.62,.534],[.826,.315],[.955,.144],[.995,.058],[1,0]],
  egg:[[0,1],[.29,.973],[.61,.874],[.87,.698],[.99,.485],[.99,.298],[.924,.141],[.795,.04],[.66,0]],
  bun:[[0,1],[.27,.966],[.55,.845],[.78,.687],[.94,.45],[1,.244],[.985,.106],[.91,0]],
  funnel:[[0,-.8],[.16,-.72],[.35,-.52],[.56,-.27],[.78,-.07],[.92,.025],[.985,.03],[1,-.03],[.956,-.12]]
};

function curve(nodes) {
  // Centripetal Catmull-Rom interpolation avoids overshoot around a rolled rim.
  const path = new THREE.CatmullRomCurve3(nodes.map(([r,y])=>new THREE.Vector3(r,y,0)));
  const lookup = new THREE.Vector3();
  return t => path.getPoint(clamp(t), lookup);
}

class Surface {
  constructor() {
    this.p = []; this.uv = []; this.c = []; this.i = []; this.seams = [];
  }
  vertex(p, color, tile = PLAIN, u = .5, v = .5) {
    const idx = this.p.length / 3;
    this.p.push(p.x*.001,p.y*.001,p.z*.001);
    this.c.push(color.r, color.g, color.b);
    // A small inset stops the adjacent tile from bleeding through the mipmap.
    this.uv.push((tile%3 + .012 + .976*clamp(u))/3, (floor(tile/3) + .012 + .976*clamp(v))/tileRows);
    return idx;
  }
  strip(n, steps, vertex, closed = true) {
    const stride = n+1;
    for (let j=0; j<=steps; j++) {
      const base = this.p.length/3;
      for (let i=0; i<=n; i++) {
        vertex(i/n, j/steps);
        if (i<n && j>0) {
          const a = base-stride+i, b = a+1, c = base+i;
          this.i.push(a,b,c, c,b,c+1);
        }
      }
      if (closed) this.seams.push([base,base+n]);
    }
  }
  finish() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.p,3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.c,3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv,2));
    geometry.setIndex(this.i);
    geometry.computeVertexNormals();
    const normals = geometry.getAttribute('normal');
    const a = new THREE.Vector3(), b = new THREE.Vector3();
    for (const [i,j] of this.seams) {
      a.fromBufferAttribute(normals,i).add(b.fromBufferAttribute(normals,j)).normalize();
      normals.setXYZ(i,a.x,a.y,a.z);
      normals.setXYZ(j,a.x,a.y,a.z);
    }
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    return geometry;
  }
}


// A bore is clipped out of each triangle on both sides of the cap. The
// independently sampled contours are joined with a rim of exposed flesh.
function bore(S, opening, start) {
  const edge = new Map(), cuts = [], src = S.i.splice(start);
  const distance = i => opening.field(1000*S.p[i*3],1000*S.p[i*3+2]);
  const intersection = (a,b,da,db) => {
    const key = min(a,b)*1000000+max(a,b);
    if (edge.has(key)) return edge.get(key);
    const t = da/(da-db);
    const k = S.p.length/3;
    for (const [arr,dim] of [[S.p,3],[S.uv,2],[S.c,3]]) {
      for (let j=0; j<dim; j++) arr.push(mix(arr[a*dim+j],arr[b*dim+j],t));
    }
    const p = new THREE.Vector3().fromArray(S.p,k*3).multiplyScalar(1000);
    cuts.push({p,a:Math.atan2(p.z-opening.z,p.x-opening.x)});
    edge.set(key,k);
    return k;
  };
  for (let j=0; j<src.length; j+=3) {
    const i=src[j], k=src[j+1], l=src[j+2];
    const d0=distance(i),d1=distance(k),d2=distance(l);
    if (min(d0,d1,d2)>=0) { S.i.push(i,k,l); continue; }
    if (max(d0,d1,d2)<0) continue;
    const poly = [];
    function clip(a,b,da,db) {
      if (da>=0) poly.push(a);
      if ((da<0)!==(db<0)) poly.push(intersection(a,b,da,db));
    }
    clip(i,k,d0,d1); clip(k,l,d1,d2); clip(l,i,d2,d0);
    for (let t=2; t<poly.length; t++) S.i.push(poly[0],poly[t-1],poly[t]);
  }
  return cuts.sort((p,q)=>p.a-q.a);
}
function joinBore(S, top, bottom, opening, flesh) {
  if (!top.length || !bottom.length) return;
  const centre = new THREE.Vector3(opening.x,0,opening.z);
  const rim = (edge,shade) => edge.map(({p,a}) => ({
    a, i:S.vertex(p,pigment(flesh).clone().multiplyScalar(shade*(.91+.1*sin(a*16))))
  }));
  function seam(u,v) {
    let i=0,j=0;
    while (i<u.length || j<v.length) {
      const t = i<u.length ? u[(i+1)%u.length].a + (i+1===u.length ? TAU : 0) : Infinity;
      const b = j<v.length ? v[(j+1)%v.length].a + (j+1===v.length ? TAU : 0) : Infinity;
      const x=u[i%u.length].i, y=v[j%v.length].i;
      if (t<b) S.i.push(x,y,u[++i%u.length].i);
      else S.i.push(x,y,v[++j%v.length].i);
    }
  }
  const waist = top.map(({p,a})=>{
    const foot = bottom.reduce((best,q)=>abs(q.a-a)<abs(best.a-a) ? q : best);
    const crease = .302+.128*sin(7*a)+.094*cos(13*a)+.035*sin(28*a);
    const point = p.clone().lerp(foot.p,.58+.094*cos(4*a));
    centre.y=point.y;
    point.lerp(centre,crease);
    return {p:point,a};
  });
  const inside = rim(waist,.23);
  seam(rim(top,.97),inside);
  seam(inside,rim(bottom,.79));
}

// Map a flat piece of litter onto the top of the cap. Beyond the shoulder
// the free end can project over the rim rather than wrapping around it.
function onCap(cap,top,R,x,z,overhang=false) {
  const d=Math.hypot(x,z),r=min(.91,d),a=Math.atan2(z,x);
  let lo=0,hi=.8;
  for(let i=0;i<11;i++){
    const q=(lo+hi)*.5;
    if(top(q).x<r)lo=q;else hi=q;
  }
  const pt=cap((lo+hi)*.5,a);
  if(overhang&&d>r){
    const extension=(d-r)*R;
    pt.x+=extension*cos(a);
    pt.z+=extension*sin(a);
    pt.y-=extension*(.42+.32*(d-r));
  }
  return pt;
}

// A small serrated birch leaf. Its surface follows the local cap curvature;
// both the branched veins and the stalk are separate strips of geometry.
function birchLeaf(cap, top, R, centre, rand, edge) {
  const bearing = edge ?? 1.8 + (rand()-.5)*3.2;
  const angle = bearing + (edge===undefined?1.12+rand()*.73:(rand()-.5)*1.96);
  const length = edge===undefined ? .53 + rand()*.27 : 1.18+rand()*.49;
  const breadth = length*(.266+.092*rand());
  const distance = edge===undefined ? .397 + rand()*.126 : .48+.26*rand();
  const cx = distance*cos(bearing), cz = distance*sin(bearing);
  const dx = cos(angle), dz = sin(angle), twist = rand()-.5;
  const palette = [0x9d5425,0xa66528,0xc17a22,0x964926,0xae6d33];
  const base = pigment(palette[floor(rand()*palette.length)]).clone();
  if(edge!==undefined)base.lerp(pigment(0x543622),.39);
  const vein = base.clone().lerp(pigment(0xffc15c),.34);
  const envelope = t => breadth*pow(max(0,sin(Math.PI*clamp(t))),.76)*(1.34-.82*t);
  function shade(x,z) {
    const a=(x-centre.x)/R-cx,b=(z-centre.z)/R-cz;
    const t=(a*dx+b*dz)/length+.5;
    const w=abs(b*dx-a*dz);
    return t>0 && t<1 ? .4*fade((envelope(t)-w+.043)*14) : 0;
  }
  function position(t,u,raised=0) {
    const s = (t-.5)*length;
    const saw = 1 - pow(abs(u),3)*(.092*(.5+.5*cos(t*TAU*15))+.082*sin(23*t+u*7+twist));
    const w = envelope(t)*u*saw + sin(t*3.4)*.038;
    const x = cx+dx*s-dz*w, z = cz+dz*s+dx*w;
    const pt = onCap(cap,top,R,x,z,edge!==undefined);
    pt.y += R*((.005) + .032*u*u*(1+sin(t*12+twist)*.62+u*twist) +
      .023*pow(abs(t-.43)*1.76,3) + .017*abs(u)*sin(t*5)+raised);
    return pt;
  }
  return {
    shade,
    draw(S) {
      S.strip(12,60,(w,t)=>{
        const u = w*2-1;
        const tone = .86+.12*cos(t*17+u*1.6)+.08*sin(u*6+t*12)+.042*sin(55*t + 59*u);
        const spot = fade(.97-147*((u-.47)**2*.14+(t-.23)**2)) + .66*fade(1-200*((u+.4)**2*.28+(t-.6)**2));
        const c = base.clone().lerp(pigment(0xedb442),fade((u+.3)*.65)*.34).lerp(pigment(0x543017),spot)
          .lerp(pigment(0x592c12),.51*fade((abs(u)-.75)*4)).multiplyScalar(tone);
        S.vertex(position(t,u),c,CAP,w,t);
      },false);
      // The centre vein extends past the base to form the petiole.
      S.strip(1,33,(w,s)=>{
        const t=s*1.214-.214, p=position(t,0,.004);
        const r=(w-.5)*R*mix(.019,.003,s);
        p.x-=dz*r; p.z+=dx*r;
        S.vertex(p,vein);
      },false);
      for (let k=0;k<8;k++) for (const sign of [-1,1]) {
        const joint = .052+k*.102 + (sign>0 ? .022 : 0);
        S.strip(1,10,(w,s)=>{
          const t = joint + s*(.162-.069*joint) + .021*sin(Math.PI*s);
          const p = position(t+(w-.5)*(.012-.009*s),s*.976*sign,.0038);
          S.vertex(p,vein.clone().multiplyScalar(1-.5*s));
        },false);
      }
    }
  };
}

// Retain the straight grain of a needle across the curved crown. A pair
// shares its attachment point and opens by just a few degrees at the tip.
function caughtNeedles(S,cap,top,R,cover,rnd) {
  const count=cover.pine?1+floor(3*rnd()):3+floor(6*rnd());
  for(let i=0;i<count;i++){
    const a=cover.angle+(rnd()-.5)*1.86,r=.25+.45*rnd();
    const x=r*cos(a),z=r*sin(a),angle=a+Math.PI*(.42+.9*rnd());
    const length=min(.91,(cover.pine?46:19)/R)*(.69+.44*rnd());
    const width=min(.031,.88/R),c=blend(0x51341e,0x966437,rnd());
    const pair=cover.pine&&rnd()<.7;
    for(let j=0;j<=(pair?1:0);j++){
      const b=angle+j*(.14+.27*rnd()),bend=(rnd()-.5)*.084*length;
      S.strip(2,10,(u,v)=>{
        const d=bend*sin(Math.PI*v)+width*(u-.5)*(1-.96*v**4);
        const p=onCap(cap,top,R,x+length*v*cos(b)-d*sin(b),z+length*v*sin(b)+d*cos(b),true);
        p.y+=R*(.006+.008*sin(Math.PI*v)+.004*sin(Math.PI*u));
        S.vertex(p,c.clone().multiplyScalar(.69+.43*u+.15*v));
      },false);
    }
  }
}

function sculpt(id, variant, condition, part='whole', {cover,site}={}) {
  const f = forms[id], shape = f.shape || 'bolete';
  const chanterelle = id === 'liska', funnel = shape === 'funnel';
  const parasol = id === 'bedla', red = id === 'cervena', panther = id === 'tygrovana';
  const slippery = id==='klouzek', xer = id==='babka';
  const young = condition === 'young', slug = condition === 'slug', mold = condition === 'mold';
  // Mix all 32 variant bits. Separate streams keep the shape and the positions
  // of damage and ornaments identical in the forest and field guide.
  let seed = Math.imul(Object.keys(forms).indexOf(id)+137,187938271)^variant;
  seed = Math.imul(seed^(seed>>>16),0x7feb352d);
  seed = Math.imul(seed^(seed>>>15),0x846ca68b);
  seed ^= seed>>>16;
  const rand = random(seed), phi = rand()*TAU, beta = rand()*TAU, gamma = rand()*TAU;
  const usual = variant === 0;
  const S = new Surface();
  const segments = slug ? 152 : 112;
  const girth = (young ? (slippery ? 1.21 : 1.075) : 1) * (usual ? 1 : .855 + rand()*.284);
  const tall = (young ? (slippery ? .53 : parasol ? .50 : funnel ? .86 : .74) : 1) * (usual ? 1 : .89 + rand()*.24);
  const span = (young ? (parasol ? .322 : slippery ? .58 : funnel ? .80 : .726) : 1) * (usual ? 1 : .89 + rand()*.217);
  const R = f.r*span;
  const H = (young ? (funnel ? f.rise*.55 : R*(parasol ? 2.19 : slippery ? .98 : .87)/tall) :
    f.rise*(usual ? 1 : .855 + .308*rand())*pow(span,.48));
  const neck = f.stem[0][0]*girth/R;
  const profile = young ? (parasol ? outlines.egg : slippery ? outlines.bun : funnel ? outlines.bud : outlines.button) : outlines[shape];
  const top = curve(profile);
  const saturation = usual ? 1 : .77+.44*rand();
  const warmth = usual ? 0 : (rand()-.5)*.216;
  const lean = (usual ? .052 : .025+rand()*.16)*(parasol?.44:slippery?.65:1);
  const tilt = (chanterelle ? .087 : .026) + rand()*(usual ? .036 : .114);
  const undulation = (chanterelle ? .108 : funnel ? .065 : parasol ? .038 : shape==='bolete' ? .039 : .028) *
    (young ? .48 : .76+.55*rand());
  const arc = (id === 'liskovka' ? 4.7 : chanterelle ? 3.2 : f.edge*(parasol?.01:.03))*(.55+rand()*1.23);
  const oval = .024+.057*rand();
  const rough = young ? .39 : f.rough;
  const bend = .014+.035*rand();
  const cut = 1.8+(rand()-.5)*2.1, biteWidth = .195+.143*rand(), chew = .225+rand()*.122;
  const flesh = (funnel || id==='hnedy' || id==='klouzek' || id==='babka') ? 0xffdf8c : 0xffedce;
  const infection = .8+rand()*2.2;
  const chipAngle = cut-.72-rand()*.33;
  const pitX=.52*cos(chipAngle), pitZ=.52*sin(chipAngle);
  const sprout = variant !== 0 && !young && !slug && rand()<.49;
  const habit = rand();
  const stemTop = !funnel ? f.stem[0][1] : young ? f.edge-.63*H-3 : min(f.stem[0][1],f.edge-.87*H-2.8);
  let base;
  if (funnel) {
    const q=(f.edge-stemTop)/H, e=young ? 0 : -.12;
    const shoulder = min(.67,1.24*neck), width=.956-shoulder;
    // Terminate inside the stipe even on very wide, shallow or young caps.
    base = [[.956,e],[.956-.23*width,e-.125*q],[.956-.55*width,e-.32*q],[.956-.83*width,-.675*q],
      [shoulder,-q],[neck*.86,-q-5/H],[neck*.55,-q-10/H]];
  } else if (young && (parasol || slippery)) {
    const lip=parasol?.66:.91;
    base=[[lip,0],[lip*.86,-.015],[mix(lip,neck,.65),-.04],[neck,-.055],[neck*.69,-.054]];
  } else if (young) {
    base = [[.87,0],[.79,-.026],[.67,-.054],[mix(.67,neck,.58),-.047],[neck+.025,-.008],[neck-.067,.062]];
  } else if (shape === 'bolete') {
    const belly = id === 'zluc' ? -.255 : -.175;
    base = [[.96,0],[.89,-.091],[.70,belly],[.48,belly*.88],[neck+.071,-.034],[neck-.048,.063]];
  } else {
    const end = shape === 'parasol' ? 1 : .99;
    base = [[end,0],[.94,.008],[.71,.045],[.47,.085],[neck+.046,.14],[neck-.045,.16]];
  }
  const lower = curve(base), stalkProfile = curve(f.stem.map(([r,y])=>[r,y*stemTop/f.stem[0][1]]));
  function stemAxis(y) {
    const t = clamp(y/f.edge);
    return new THREE.Vector3(
      f.edge*lean*t*cos(beta) + arc*sin(t*3.4)*cos(phi),
      y,
      f.edge*lean*t*sin(beta) + arc*sin(t*3.4)*sin(phi)
    );
  }
  const centre = stemAxis(funnel ? f.edge - 1.2*H : f.edge);
  // Grazing rarely passes all the way through the cap. A second source of
  // randomness changes the severity without moving the other visible marks.
  const damage = random(seed^0x35817349);
  const pierce = slug && damage()<.26;
  const scallop = .38+.74*damage(), abrasion=.62+damage()*.55;
  const boreDirection = cut+.77+.31*habit;
  const opening = {
    x:centre.x+.645*R*cos(boreDirection), z:centre.z+.645*R*sin(boreDirection),
    field(x,z) {
      if(!pierce)return 1;
      const u=(x-this.x)/R, v=(z-this.z)/R;
      const d=u*u+v*v;
      if (d>.063) return 1;
      const a = Math.atan2(v,u);
      return sqrt(d) - (.109+.039*habit)*(1+.18*sin(2*a+gamma)+.144*cos(3*a+beta)+.05*sin(7*a-phi)+.039*sin(11*a));
    }
  };
  function loss(a) {
    const w=2*sin((a-cut)*.5)/biteWidth;
    const k=2*sin((a-cut-biteWidth*.965)*.5)/biteWidth;
    return scallop*max(chew*sqrt(clamp(1-w*w)),.154*sqrt(clamp(1-3.1*k*k)))*
      (.96+.071*sin(36*a+phi)+.067*cos(18*a+beta)+.039*sin(69*a));
  }
  function bite(r,a) {
    if (!slug || r < .59) return 0;
    const eaten = loss(a);
    return eaten>0 ? max(0,r-1+eaten) : 0;
  }
  function pit(r,a) {
    if (!slug || r>.81 || r<.28) return 0;
    const x=r*cos(a)-pitX,z=r*sin(a)-pitZ;
    const d = (x*x*54+z*z*107+32*x*z)*abrasion;
    return fade((1-d+.15*cos(79*x)*sin(67*z))*1.56);
  }

  // Wind, neighbouring litter and growth leave shallow dents in the cuticle.
  // Sample their positions in cap space.
  const wear=random(seed^0x14843f), dimples=[];
  if(shape==='bolete' && !young) {
    const n=2+floor(5*wear());
    for(let i=0;i<n;i++){
      const a=wear()*TAU,r=.19+.71*wear();
      dimples.push({x:cos(a)*r,z:sin(a)*r,w:5+9*wear(),l:6+11*wear(),d:.013+.034*wear()});
    }
  }
  function dent(r,a) {
    let v=0;
    const x=r*cos(a),z=r*sin(a);
    for(const p of dimples){
      const u=(x-p.x)*p.w,b=(z-p.z)*p.l;
      if(u*u+b*b<1.6)v+=p.d*fade(1-(u*u+b*b)*.66);
    }
    return v;
  }
  // The same domain warp runs over the cap and its underside; the two meet
  // exactly along the ragged margin, even where an animal has taken a bite.
  function cap(t, a, underside = false) {
    const p = (underside ? lower : top)(t), r = p.x;
    const lobes = sin(3*a+phi) + .58*sin(5*a+beta+.5*r) + .29*sin(9*a+phi+r);
    const ripple = .49*sin(12*a-beta+.6*r) + .22*sin(19*a+phi) + .11*cos(31*a);
    const swell = 1 + oval*cos(2*a+phi) + (chanterelle ? .082 : bend)*lobes +
      .014*r*ripple + r*.032*sin(a-gamma);
    let radius = r*R*swell;
    let height = f.edge+p.y*H + r*R*tilt*cos(a+beta);
    height += R*r*r*(undulation*lobes + (.002+undulation*.32)*ripple);
    height += .009*R*r*sin(4*a+gamma+3*r)*sin(15*r+phi);
    if (!underside && dimples.length) {
      height-=dent(r,a)*R*fade(r*9)*fade((1-t)*4);
      height+=.005*R*r*fade((1-t)*5)*sin(23*r*cos(a)+phi)*cos(19*r*sin(a)+gamma);
    }
    if (panther || red) height += R*.005*fade((r-.78)/.19)*cos(a*43);
    if (slug) {
      const notch = bite(r,a);
      const erosion=fade(notch*15);
      const groove=.029*sin(58*a+phi+13*t)+.014*cos(94*t+17*a+beta);
      radius -= (.97*notch+erosion*groove*(1-r)*2.1)*R*swell;
      if (!underside) height -= min(.135*H,.069*R)*pit(r,a);
      height += .017*R*fade(notch*12)*sin(a*39+gamma);
    }
    if (mold) {
      const stress = .5+.5*cos(a-infection);
      height += R*r*(.078*stress*lobes + .042*ripple + .038*cos(a*8+gamma)*sin(11*r));
      radius *= 1+.067*stress*sin(4*a+phi)+.019*ripple;
    }
    const axis = underside && funnel && t>.57 ? centre.clone().lerp(stemAxis(height),fade((t-.57)/.34)) : centre;
    return new THREE.Vector3(axis.x+cos(a)*radius, height, axis.z+sin(a)*radius);
  }
  const leaf = part==='base' ? null : condition==='leaf' ? birchLeaf(cap,top,R,centre,random(seed^0x2d6171)) :
    cover&&!cover.needles ? birchLeaf(cap,top,R,centre,random(seed^0x741bc2),cover.angle) : null;
  const culture = [];
  function tissue(p,c,tile,u,v,a,r,side) {
    if (!mold) return S.vertex(p,c,tile,u,v);
    const x = p.x/R, z = p.z/R, y = p.y/R;
    const rank = cos(a-infection), age = .54+.19*cos(a*3+gamma)+.13*sin(12*x+18*z);
    const patch = .126*sin(x*18+z*13+gamma)*cos(y*17-z*11) +
      .069*sin(x*33+z*27+y*21+phi) + .038*sin(z*45+beta)*cos(51*y+22*x);
    const raw = side===1 ? (.43*rank+.8*r-.603) :
      side===0 ? mix(.43*rank+.8*r-.603,.37*rank + .39+.15*sin(8*a+phi+r),fade((.96-r)/.08)) :
      (.39*rank + .57*r-.175+.14*cos(a*3+beta+r*11));
    const coating = fade((raw+patch-.045)*4.7);
    if (coating>.001) {
      const density = fade((raw+patch-age+.24)*2.85);
      const dust = blend(0xfaf6e7,0xe6b925,density);
      dust.multiplyScalar(.96+.15*patch+.045*cos(x*104+z*73+82*y));
      c.lerp(dust,coating);
      if (tile===CRACKS) c.multiplyScalar(1+coating*1.03);
      const n = new THREE.Vector3(cos(a),0,sin(a));
      if (side===1) n.y=1.5*max(0,.96-r);
      if (side===0) n.y=-2.3*fade((.96-r)/.10);
      n.normalize();
      p.addScaledVector(n, max(.055,R*(.013+patch*.021))*coating);
      culture[S.p.length/3] = {point:p.clone(),color:dust,n,coating,u,v};
    }
    return S.vertex(p,c,tile,u,v);
  }

  // The foot broadens and curves independently of the crown.
  function stalk(t,a) {
    const q = stalkProfile(t), y = q.y, s = y/f.edge;
    const r = q.x*girth*(1+.038*cos(3*a+s*3+beta)+.016*sin(7*a-s*5+phi)+.011*sin(13*a+s)
      + .021*sin(4*s+phi)*cos(2*a+gamma) + .072*sin(4*s)*cos(a+gamma));
    const pt = stemAxis(y); pt.x += r*cos(a); pt.z += r*sin(a);
    return pt;
  }
  function drawStem(start,end) {
    S.strip(78,end-start,(u,v)=>{
      const t=mix(start,end,v)/38;
      const a = u*TAU, pt=stalk(t,a), s=pt.y/f.edge;
      const c = pigment(f.stalk).clone();
      if (slippery) {
        const stain=.5+.22*sin(a*4+phi)+.12*sin(14*a+pt.y)+.16*cos(7*a-s*23+beta);
        c.lerp(pigment(0xffd66c),fade((s-.58)*6)*(young?.18:.61));
        if(!young)c.lerp(pigment(0xad8370),fade(1-abs(s-.60+.035*sin(a*3+phi))*8)*stain*.51);
      }
      if(xer){
        c.lerp(pigment(0xffefd4),.84*fade((.89-s)*5));
        c.lerp(pigment(0xc96049),(.44+.26*sin(4*a+phi+2*s))*fade((.82-s)*2.4));
      }
      if (id === 'hnedy') c.lerp(pigment(0xf8c77d), fade(s));
      if(id==='smrk')c.lerp(pigment(0xc08e55),.46*fade((s-.33)*1.64)*(.76+.24*sin(9*a+phi)));
      if (chanterelle) c.lerp(pigment(f.under), fade(s*2));
      if (id === 'liskovka') c.lerp(pigment(0x9c3d13),.7*fade(1-s*2));
      const dirt = fade((.133-s+.036*cos(7*a+phi)+.026*sin(19*a+.4*pt.y)+.043*sin(2*a+beta))/.124);
      c.lerp(pigment(0x70472c), dirt*.85);
      const collar = f.ring && !(young&&(parasol||slippery)) ? fade((pt.y-f.ring[1]+1.8*f.ring[3])/(f.ring[3]*.99))*fade((f.ring[1]-pt.y)/f.ring[3]) : 0;
      const shade = .42*fade((s-.51)*2.1)+dirt*.17+.21*collar;
      c.multiplyScalar((1-shade)*(.983+.056*sin(11*a+s*3+phi)+.039*sin(24*a+gamma+5*s)));
      tissue(pt,c,f.skin,u,clamp(s),a,s,-1);
    });
  }
  // Cut on one of the actual horizontal rings of this bent stipe. The
  // knife, both cut faces and the saved stump use exactly the same section.
  const target=min(25,max(16,stemTop*tall*.23));
  let row=1,closest=Infinity;
  for(let j=1;j<38;j++){
    const delta=abs(stalkProfile(j/38).y*tall-target);
    if(delta<closest){row=j;closest=delta}
  }
  const level=stalkProfile(row/38).y,axis=stemAxis(level);
  const rings=[0,.36,.71,.88,.96,1];
  function section(up) {
    // Separate normals give the peel a sharp lip. A narrow, darker outer
    // ring surrounds the pale, finely streaked flesh on both sides.
    S.strip(78,5,(u,v)=>{
      const a=TAU*u,r=rings[Math.round((up?v:1-v)*5)];
      const p=stalk(row/38,a).lerp(axis,1-r);
      const rim=fade((r-.82+.018*sin(7*a+phi))/.18);
      const color=blend(flesh,0xb2763e,.48*rim);
      color.multiplyScalar((.81-.24*rim)*(1+r*(.036*sin(31*a+phi)+.045*cos(9*a+beta))));
      S.vertex(p,color,CAP,.5+.44*r*cos(a+beta),.5+.44*r*sin(a+beta));
    });
  }
  // Tiny, broken crumbs of humus around the foot. The upper cap has sparse
  // adhered litter and pale scuffs rather than a perfectly even glaze.
  function fleck(p,n,size,c,stretch,debris) {
    const e = new THREE.Vector3(n.y,-n.x,n.z*.14);
    e.addScaledVector(n,-e.dot(n)).normalize();
    const f = new THREE.Vector3().crossVectors(n,e);
    const idx = S.vertex(p.clone().addScaledVector(n,.58*size),c);
    for (let j=0; j<5; j++) {
      const a=(j+debris()*.41)*TAU/5;
      const q=p.clone().addScaledVector(e,cos(a)*size*stretch)
        .addScaledVector(f,sin(a)*size).addScaledVector(n,-.21*size);
      S.vertex(q,c.clone().multiplyScalar(.65+.25*debris()));
      S.i.push(idx,idx+1+j,idx+1+(j+1)%5);
    }
  }
  // The cut stump and the lifted stem replay the same clusters. Keep each
  // grain on one side of the blade, leaving both cut faces clean.
  function deposits(rooted) {
    if(!site)return;
    const {wet,moss}=site,dust=random(seed^0x49b8aa1);
    function atHeight(h,a) {
      let low=0,high=1;
      for(let j=0;j<10;j++){
        const mid=(low+high)*.5;
        if(stalkProfile(mid).y*tall>h)low=mid;else high=mid;
      }
      return stalk((low+high)*.5,a);
    }
    for(let i=0;i<15+wet*8;i++){
      const centre=(i+dust()*.73)*TAU/18,h0=11+pow(dust(),1.72)*(11+wet*7);
      const green=moss>.46&&dust()<.87,count=3+floor(dust()*6);
      const color=green?blend(0x7d9926,0xc0cb51,dust()):wet<.4?
        blend(0xb1793a,0xecc28b,dust()):blend(0x59311b,0x966437,dust());
      for(let j=0;j<count;j++){
        const a=centre+(dust()-.5)*.51,h=h0+(dust()-.5)*6.45;
        const size=.41+1.13*dust()**1.4,bright=.50+dust()*.87;
        const stretch=green?1.67:.82+dust()*.64,shape=dust()*4294967296;
        if((h<level*tall)!==rooted)continue;
        const pt=atHeight(h,a);
        if((rooted?level-pt.y:pt.y-level)<size*1.8)continue;
        const n=new THREE.Vector3(cos(a),0,sin(a));
        fleck(pt,n,size,color.clone().multiplyScalar(bright),stretch,random(shape));
      }
      if(!green&&dust()>.33)continue;
      const length=green?3.7+dust()*4.6:2.5+dust()*3.4,lean=dust()*1.7-.85;
      if((h0<level*tall)!==rooted)continue;
      const outward=new THREE.Vector3(cos(centre),0,sin(centre));
      const across=new THREE.Vector3(-sin(centre),0,cos(centre));
      const p=atHeight(h0,centre).addScaledVector(outward,.19);
      const room=rooted?level-p.y-.12:Infinity;
      if(room<1.6||(!rooted&&p.y<level+.6))continue;
      for(let k=0;k<(green?3:1);k++){
        const amount=min(room,length*(1-k*.23)),angle=lean+(k===1?.79:k===2?-.72:0);
        const ax=across.clone().multiplyScalar(sin(angle));ax.y=cos(angle);
        const side=across.clone().multiplyScalar(cos(angle));side.y=-sin(angle);
        const tip=p.clone().addScaledVector(ax,amount).addScaledVector(outward,1.14);
        const mid=p.clone().lerp(tip,.46).addScaledVector(outward,.38);
        const c=color.clone().multiplyScalar(1.05+k*.21);
        const j=S.vertex(p,c.clone().multiplyScalar(.66));
        S.vertex(mid.clone().addScaledVector(side,-.60),c);
        S.vertex(mid.clone().addScaledVector(side,.60),c.clone().multiplyScalar(.78));
        S.vertex(tip,c.clone().multiplyScalar(1.35));
        S.i.push(j,j+1,j+2,j+2,j+1,j+3);
      }
    }
  }
  function humus() {
    deposits(true);
    const debris=random(seed^0x1299a1);
    for (let k=0;k<131;k++) {
      const a=TAU*debris(),t=.68+.255*debris();
      const pt=stalk(t,a);
      if (pt.y<.56 || pt.y>f.edge*.184) continue;
      const n=new THREE.Vector3(cos(a),-.25,sin(a)).normalize();
      const size=(.23+1.26*debris())*min(1,R/52);
      const c=blend(0x291e13,0x765034,debris()),stretch=.7+1.23*debris();
      if(pt.y+2*size>level)continue;
      fleck(pt,n,size,c,stretch,debris);
    }
  }
  if(part==='base'){
    drawStem(row,38);
    const stemVertices=S.p.length/3;
    section(true);
    humus();
    for(let j=1;j<S.p.length;j+=3)S.p[j]*=tall;
    const geometry=S.finish();
    geometry.userData.stipe=[0,stemVertices];
    geometry.userData.stipeHeight=stemTop*tall*.001;
    return {geometry,roughness:.83};
  }

  S.strip(segments, slug ? 46 : 34, (u,t) => {
    const a = u*TAU, r = top(t).x;
    const p = cap(t,a);
    const [shade, mid, light] = f.hues;
    const variegation = .047*sin(a*8+3*r+phi) + .052*sin(a*3+6*r+beta) + .04*cos(a*5+5*r);
    const edgeTint = id === 'smrk' ? .708 : parasol ? .46 : .68;
    const c = blend(shade, mid, (parasol ? fade((t-(young?.107:.194)+variegation*.54)/(young?.37:.16)) : fade((r+.03)/.94)));
    c.lerp(pigment(light), fade((t-edgeTint+variegation*.34+.012*sin(26*a+gamma))/(1-edgeTint)));
    const freckle = .081*sin(p.x*.095+phi)*sin(p.z*.087+beta) + .045*sin(22*a+16*r)*r;
    c.multiplyScalar((1+r*variegation+freckle)*saturation*(1-(leaf ? leaf.shade(p.x,p.z) : 0)));
    if(id==='smrk'){
      const tawny=.5+.24*sin(.18*p.x+beta)+.17*cos(.28*p.z+phi)+.09*sin(24*a+gamma);
      c.lerp(pigment(0xd0995a),tawny*.16*fade((t-.18)*2.1));
      c.lerp(pigment(0xf0cd91),fade((dent(r,a)-.027)*54)*.28);
      c.multiplyScalar(.94+.12*sin(p.z*.071+gamma)*cos(p.x*.109+beta));
    }
    c.r*=1+warmth; c.b*=1-warmth*.87;
    if (xer && young) c.multiplyScalar(.72);
    if (panther || red) c.multiplyScalar(1 - (panther ? .25 : .12)*fade((r-.84)/.13)*(.5+.5*cos(a*52)));
    if (slug) {
      const wall = fade(bite(r,a)*32);
      const hit = max(wall,pit(r,a),fade((.03-opening.field(p.x,p.z))*43));
      c.lerp(pigment(flesh),hit);
      c.multiplyScalar(1-.23*hit-.086*hit*cos(83*a+19*t)-hit*.12*sin(24*a+36*t));
      if (id==='babka') c.multiplyScalar(1+hit*.99);
    }
    const uv = .493*(.63*r+.37*t);
    const tile = id==='zelena' ? STRIAE : parasol ? SCALES : xer ? (young ? VELVET : CRACKS) : CAP;
    tissue(p,c,tile,.5+uv*cos(a+phi),.5+uv*sin(a+phi),a,r,1);
  });
  const upperHole = pierce ? bore(S,opening,0) : null;
  const capCount = S.i.length;

  S.strip(segments, slug ? 24 : 18, (u,t) => {
    const a = u*TAU, r = lower(t).x;
    const c = pigment(f.under).clone().multiplyScalar(
      (f.gills ? (chanterelle ? .78 : .61) : 1) * (1-.32*fade((t-.44)/.56))
    );
    if (young && ['smrk','zluc','kozak','kremenac'].includes(id)) c.lerp(pigment(0xfff9e6),.84);
    if (funnel) c.lerp(pigment(f.stalk),fade((t-.62)/.28));
    if (slug) c.lerp(pigment(flesh),fade(bite(r,a)*17));
    const uvr=(xer ? .32 : slippery ? .495 : .48)*r;
    tissue(cap(t,a,true),c,f.gills ? CAP : PORES,.5+uvr*cos(a),.5+uvr*sin(a),a,r,0);
  });
  if (pierce) joinBore(S,upperHole,bore(S,opening,capCount),opening,flesh);

  const firstStipe=S.p.length/3,stemStart=S.i.length;
  drawStem(0,part==='picked'?row:38);
  const lastStipe=S.p.length/3;
  const bodyCount = S.i.length;
  // Gill blades, forked ridges and short lamellulae follow the same moving
  // underside. The ridges of C. cibarius have a broad, rounded cross-section.
  if (f.gills && !(young && parasol)) {
    const pitch = TAU/f.gills;
    const fin = (a, end, fork, shift, strength) => {
      const cols = chanterelle ? 6 : 3;
      S.strip(cols, chanterelle ? 16 : 10, (w,v) => {
        const t = .027 + (end-.027)*v;
        const split = fork ? (1 - fade(v))*.5*pitch : 0;
        const width = pitch*(chanterelle ? .366 : .24)*(1-.32*fade((.48-t)*2.5));
        const ang = a + split + width*(w-.5) + pitch*shift*sin(t*4.8+a*3);
        const point = cap(t,ang,true);
        const rib = chanterelle ? pow(sin(Math.PI*w),.85) : (w>0 && w<1 ? 1 : 0);
        const profile = fade(v*8) * (fork ? 1 : fade((1-v)*6));
        const depth = strength*(rib*profile-(1-rib)*.13)*(.65+.35*sin(t*3.3))*(1-fade(bite(lower(t).x,ang)*16));
        if (funnel) {
          const slope = .68*fade(t*1.6)+.28;
          point.x += cos(ang)*depth*slope; point.z += sin(ang)*depth*slope;
          point.y -= depth*(1-.79*slope);
        } else point.y -= depth;
        const c = pigment(f.under).clone().multiplyScalar((.49+.53*max(0,rib))*(1-.23*t));
        S.vertex(point,c);
      }, false);
    };
    for (let k=0; k<f.gills; k++) {
      const a = k*pitch, waviness = (chanterelle ? .17 : .055)*(rand()-.5);
      const h = (chanterelle ? 1.57 : funnel ? 1.32 : parasol ? 6.7 : 3.85)*(.83+rand()*.28)*(young ? .64 : 1);
      fin(a, .78+rand()*.17, false, waviness, h);
      if (funnel) fin(a,.33+rand()*.31,true,waviness,h*.87);
      else fin(a+pitch*.5,.34+rand()*.28,false,waviness,h*.8);
    }
  }

  if (pierce && f.gills) bore(S,opening,bodyCount);

  // Partial veil remnants and basal tissue. Each annulus is double-sided and
  // has an independent outline so that the underside is visible on rotation.
  if (young && (slippery || parasol)) {
    // At this stage the veil still joins the cap margin to the stem.
    // Share the actual deformed outer rim, including its lean and folds.
    S.strip(segments,15,(u,v)=>{
      const a=u*TAU,edge=cap(1,a);
      const h=f.edge-(parasol?15:13)-2*sin(4*a+beta);
      const contact=stemAxis(h).add(new THREE.Vector3(cos(a),0,sin(a)).multiplyScalar((parasol?7.4:10)*girth));
      const p=edge.lerp(contact,v);
      const wrinkle=sin(21*a+phi+v*1.6)+.6*cos(39*a+2*v)+.45*sin(67*a);
      p.y-=(parasol?9:3.2)*sin(Math.PI*v)*(.93+.14*wrinkle);
      const color=blend(0xfffaf0,parasol?0xb6a084:0xaf8262,fade(1-v*9)*.74+.23*fade((v-.8)*5));
      if(slippery)color.lerp(pigment(0x926859),.39*fade(1-abs(v-.80+.027*sin(a*8+phi))*16));
      S.vertex(p,color.multiplyScalar(1.04+.026*wrinkle),FIBRE,u,v);
    });
  } else if (slippery) {
    // Suillus luteus retains a thin, uneven fold of veil. The upper face
    // stays white with a warm, faintly mottled underside near the stem.
    const flap=curve([[.76,.04],[1.06,.09],[1.25,.13],[1.42,.19],[1.46,.13],[1.38,.01],[1.13,-.24],[1.05,-.54],[.87,-.93]]);
    S.strip(128,18,(u,v)=>{
      const a=TAU*u,q=flap(v),out=fade((q.x-.86)/.73);
      const wave=sin(3*a+phi)+.55*cos(5*a+beta)+.31*sin(11*a+gamma)+.16*cos(26*a);
      const loose=.5+.5*cos(a+beta);
      const sag=pow(.5+.5*sin(a*3+gamma),4);
      const y=39+q.y*10+1.82*cos(2*a+phi)+out*(1.63*wave-4.9*sag+4.3*sin(a+beta));
      const r=10.9*girth*(q.x+out*(.081*wave+.30*loose-.26*sag));
      const pt=stemAxis(y);
      pt.x+=r*cos(a);pt.z+=r*sin(a);
      const aging=fade((v-.42+.096*wave+.075*sin(21*a+v*8))/.38);
      const c=blend(0xfffdf4,0xd7bca9,aging);
      c.lerp(pigment(0xab8371),.16*fade(1.7*wave+cos(7*a-v*8)));
      S.vertex(pt,c.multiplyScalar(.92+.055*wave),FIBRE,u,v);
    });
  } else if(parasol){
    // Thick double lip with a nap of buff tissue along its lower edge.
    const annulus=curve([[7,1],[13,1.8],[19,4],[25,4.8],[26,3.8],[24,1.6],[18,.7],[20,-1.6],[24,-3],[24.6,-4.6],[21,-5.7],[13,-6.4],[8,-9],[7,-9]]);
    S.strip(144,26,(u,v)=>{
      const a=u*TAU,q=annulus(v),out=fade((q.x-8)/17);
      const crimp=.9*sin(17*a+phi)+.63*cos(31*a+gamma)+.55*sin(53*a+v*3);
      const fold=2*sin(3*a+beta)+1.2*cos(5*a+phi)+crimp;
      const r=(q.x+out*(fold*.68+1.5*sin(2*a)))*girth;
      const h=167+q.y+out*(fold+3.1*cos(a+gamma))+2.7*sin(a+beta);
      const pt=stemAxis(h);pt.x+=r*cos(a);pt.z+=r*sin(a);
      const trim=fade(1-abs(v-.72+.023*crimp)*10)*.89;
      const c=blend(0xfff6e1,0x8e5c37,trim).multiplyScalar(.94-.31*fade(1-abs(v-.45)*8)+.065*crimp);
      S.vertex(pt,c,SCALES,u,v*.18);
    });
  } else if (f.ring) {
    const [w,y,b,h] = f.ring;
    const outline = [[0,0],[.22,.10],[.55,.29],[.86,.64],[1,1],[.85,.94],[.63,.69],[0,.38]];
    const drape = curve(outline);
    S.strip(88, 18, (u,t) => {
      const a = u*TAU, q = drape(t), p = q.x;
      const flutes = panther ? 0 : .058*cos(21*a+phi) + .032*sin(35*a+beta);
      const folds = .091*sin(4*a+phi) + .064*sin(7*a+beta) + flutes;
      const radius = girth*(w*.85 + p*(b-.85*w)*(1+folds+.085*cos(2*a+beta)));
      const body = stemAxis(y-h*(q.y + p*(folds + .18*sin(2*a+phi))));
      body.x += radius*cos(a); body.z += radius*sin(a);
      let c = pigment(0xfff8e6).clone();
      c.multiplyScalar(.84+.16*p + flutes - .28*fade((t-.6)*4));
      S.vertex(body,c);
    });
  }

  if (f.volva) {
    const cup = curve([[13,19],[15.2,25],[18,33],[19.1,37.5],[19.7,37],[20,25],[19,12],[15,5],[9,1],[0,0]]);
    S.strip(78, 22, (u,t) => {
      const a = u*TAU,q = cup(t), l = fade((q.y-14)/20);
      const cut = pow(.5+.5*cos(3*a+phi),4)*12 + pow(.5+.5*sin(7*a+beta),9)*4;
      const body = stemAxis(q.y + (4*sin(2*a+beta) + 2.5*cos(5*a+phi) - cut)*l);
      const r = girth*q.x*(1 + l*(.104*sin(a*3+phi)+.039*sin(a*7)+.018*cos(a*19+beta)));
      body.x+=r*cos(a); body.z+=r*sin(a);
      const c = blend(0xb59673,0xfffcf4,fade(body.y/16)).multiplyScalar(t>.35 ? 1:.69);
      S.vertex(body,c,FIBRE,u,clamp(body.y/42));
    });
  }
  if (red || panther) {
    const bulges = red ? [[20,20.8,5],[26,18.3,4.7],[31.5,15.7,4.5]] : [[20.5,14.4,6]];
    for (const [y,w,h] of bulges) {
      S.strip(80, 6, (u,t) => {
        const a = u*TAU, rag = .09*sin(a*7+y) + .08*cos(a*17+phi) + .046*cos(a*26);
        const r = girth*w*(.76+.394*sin(t**.84*2.7)+rag*.42);
        const pt = stemAxis(y + h*(.75 - 1.36*t*t + rag*2 + .12*sin(a*4+beta)));
        pt.x+=r*cos(a); pt.z+=r*sin(a);
        S.vertex(pt,pigment(0xfff3db).clone().multiplyScalar(1-.27*t));
      });
    }
  }

  if(parasol){
    // Radial plates split away from a continuous central disc. Each
    // blister follows the cap surface and curls up along its torn lip.
    const spots=random(seed^0x2d0b1);
    const rows=young?[6,9,11,14,15,16,14]:[8,12,16,21,24,29,32,36];
    for(let j=0;j<rows.length;j++){
      const n=rows[j],offset=spots()*TAU;
      for(let k=0;k<n;k++){
        if(spots()<(young?.04:.13))continue;
        const a=offset+TAU*(k+.74*(spots()-.5))/n;
        const t=(young?.215:.273)+(j+.64*(spots()-.5))*(young?.63:.53)/(rows.length-1);
        const r=top(t).x,pos=cap(t,a);
        if(leaf&&leaf.shade(pos.x,pos.z)>.02)continue;
        if(slug&&(bite(r,a)>.001||pit(r,a)>.04||opening.field(pos.x,pos.z)<.1))continue;
        const w=TAU/n*(.41+.47*spots());
        const slope=cap(t+.008,a).distanceTo(cap(t-.008,a))/.016;
        const l=min(.096,(young?7:9)*(.55+.71*spots())/slope);
        const curl=(1.34+2.01*spots())*(young?.65:1),skew=(spots()-.5)*.21;
        const shade=blend(0x674633,0xb09273,spots()*.62+.29*t);
        const p=spots()*TAU;
        S.strip(7,4,(u,v)=>{
          const s=u*2-1;
          const fray=.089*sin(17*u+p)+.059*cos(31*u+p)+.075*sin(8*u+p);
          const A=a+w*(s*(.41-.19*(2*v-1)**2+.046*cos(8*u+p))+skew*(v-.5));
          const T=t+l*((v-.49)*(.9-.23*s*s)+fray-.18*s*s);
          const pt=cap(T,A),lift=curl*(1-v)**1.34*(1+.9*fray)+.14-.35*v**5;
          pt.y+=lift;
          pt.x+=lift*.48*cos(A);pt.z+=lift*.48*sin(A);
          const torn=fade((abs(s)-.52)*2.1)+fade((v-.47+fray)*2.4);
          const c=shade.clone().lerp(pigment(0xfaf0dc),clamp(torn)*.77);
          S.vertex(pt,c.multiplyScalar(.65+.13*sin(16*u+p)+.20*v+.20*spots()),SCALES,.16+.087*u,.44+.085*v);
        },false);
      }
    }
    // Torn cream fibres soften the lip in silhouette, including from below.
    for(let j=0;j<360;j++){
      const a=TAU*(j+spots())/360,w=.009+.022*spots();
      if(slug&&bite(1,a)>.004)continue;
      const length=R*(.005+.063*spots()**2),tilt=(spots()-.4)*.6;
      S.strip(2,2,(u,v)=>{
        const b=a+w*(u-.5)*(1-.9*v),pt=cap(.963+.037*v,b);
        pt.y-=length*v;
        pt.x+=cos(b)*length*tilt*v;pt.z+=sin(b)*length*tilt*v;
        S.vertex(pt,blend(0xcab395,0xfffaeb,spots()));
      },false);
    }
  }

  if (f.crust) {
    const rows = panther ? [2,5,9,13,17,20,24] : [2,6,10,13,17,20,24];
    const spots = random(seed^0x7471a);
    for (let j=0; j<rows.length; j++) {
      const n = rows[j];
      const first = spots()*TAU;
      for (let k=0; k<n; k++) {
        const rand = random((spots()*4294967296)>>>0);
        const a = first + TAU*(k+(rand()-.5)*(panther ? .48 : .76))/n;
        const t = .065 + (j + (rand()-.5)*(panther ? .37 : .64)) *
          (.79/(rows.length-1));
        const pos = cap(t,a), tangent = cap(t,a+.001).sub(pos).normalize();
        const outward = cap(t+.001,a).sub(pos).normalize();
        const normal = new THREE.Vector3().crossVectors(tangent,outward).normalize();
        if ((leaf && leaf.shade(pos.x,pos.z)>.02) || (slug && (bite(top(t).x,a)>.001 || pit(top(t).x,a)>.035 || opening.field(pos.x,pos.z)<.086))) continue;
        const radius = R * (panther ? .033 : .043) *
          (.43+1.00*rand());
        const depth = radius * .95;
        const height = radius * .56 * (.67+rand()*.55);
        const c = blend(0xfffdf1,0xffe9bd,rand()*.51);
        const sides = 7;
        const tip = S.vertex(pos.clone().addScaledVector(normal,height).addScaledVector(outward,depth*.09),c);
        const shape = [];
        for (let i=0; i<sides; i++) {
          const b = TAU*(i+rand()*.45)/sides;
          shape.push([cos(b)*radius*(.75+.5*rand()),sin(b)*depth*(.72+.53*rand())]);
        }
        let prev;
        for (let level=1; level>=0; level--) {
          const vertices = shape.map(([x,z]) => {
            const size = level ? .7 : 1;
            const y = height*(level ? (.55+.19*rand()) : -.23);
            const p = pos.clone().addScaledVector(normal,y).addScaledVector(tangent,size*x)
              .addScaledVector(outward,size*z);
            return S.vertex(p, c.clone().multiplyScalar(level ? .97 : .72));
          });
          for (let i=0; i<sides; i++) {
            const m = (i+1)%sides;
            if (prev) S.i.push(prev[i],vertices[i],vertices[m], prev[i],vertices[m],prev[m]);
            else S.i.push(tip,vertices[i],vertices[m]);
          }
          prev = vertices;
        }
      }
    }
  }


  if (leaf) leaf.draw(S);
  if (mold) {
    // A soft granular film over the infected parts, with a sparse nap visible
    // in the silhouette. No extra textures or objects per infected specimen.
    const film = [], fiber = random(seed^0x57831);
    for (let i=0; i<culture.length; i++) {
      const area=culture[i];
      if (!area || area.coating<.22) continue;
      const {point,color,n,coating,u,v}=area;
      point.addScaledVector(n,.13+fiber()*.38*coating);
      film[i]=S.vertex(point,color,BLOOM,u,v);
      if (fiber()<.58) {
        const s=R*(.003+.013*fiber())*coating;
        const across=new THREE.Vector3(n.z,.26,-n.x).normalize();
        const c=color.clone().multiplyScalar(.96+.17*fiber());
        const a=S.vertex(point.clone().addScaledVector(across,-s*.55),c);
        S.vertex(point.clone().addScaledVector(across,s*.55),c);
        S.vertex(point.clone().addScaledVector(n,s).addScaledVector(across,(fiber()-.5)*s),c);
        S.i.push(a,a+1,a+2);
      }
    }
    for (let i=0; i<bodyCount; i+=3) {
      const a=film[S.i[i]],b=film[S.i[i+1]],c=film[S.i[i+2]];
      if (a!==undefined && b!==undefined && c!==undefined) S.i.push(a,b,c);
    }
  }

  const dirtStart=S.i.length;
  if(part!=='picked')humus();
  const dirtEnd=S.i.length;
  if(part==='whole')deposits(false);
  {
    const debris=random(seed^0x354c11);
    if (!mold && !slug) for (let k=0;k<28;k++) {
      const t=.112+.71*debris(),a=debris()*TAU;
      const p=cap(t,a);
      if (leaf && leaf.shade(p.x,p.z)>.02) continue;
      const n=cap(t,a+.001).sub(p).cross(cap(t+.001,a).sub(p)).normalize();
      const c=debris()>.54 ? pigment(0xe4c48a) : pigment(0x54351e);
      fleck(p,n,R*(.0012+debris()*.0041),c,.7+debris()*2,debris);
    }
  }
  if (sprout && !leaf && !mold) {
    const a=habit*TAU;
    S.strip(1,12,(w,t)=>{
      const p=cap(.24+.175*t+.017*sin(4*t),a+.49*t+(w-.5)*.032);
      p.y+=R*(.008+.017*pow(2*t-1,2));
      S.vertex(p,blend(0x51331b,0x986039,w));
    },false);
  }

  // Keep the caught litter in the same hit mesh as the cap. A loose leaf
  // on the ground still obscures it through the depth check in the lens.
  if(cover?.needles)caughtNeedles(S,cap,top,R,cover,random(seed^0x741bc2));
  const outerEnd=S.i.length;
  section(false);
  for (let j=1; j<S.p.length; j+=3) S.p[j]*=tall;
  const geo = S.finish();
  geo.userData.stipe=[firstStipe,lastStipe];
  geo.userData.stipeHeight=stemTop*tall*.001;
  geo.addGroup(0,capCount,0);
  geo.addGroup(capCount,(part==='picked'?S.i.length:outerEnd)-capCount,1);
  geo.userData.cut={x:axis.x*.001,z:axis.z*.001,height:level*tall*.001,lower:stemStart+row*78*6,bodyCount,dirtStart,dirtEnd};
  return {geometry:geo,roughness:mold ? .93 : rough};
}

// The worker sculpts only buffers. The atlas and pooled PBR materials have
// a single owner on the rendering thread.
function validCondition(id,condition) {
  if(!Object.hasOwn(forms,id))throw new RangeError('Neznámý druh houby: '+id);
  if(!['slug','leaf','young','mold'].includes(condition)||
    (condition==='mold'&&!['babka','smrk','hnedy','zluc'].includes(id)))return 'normal';
  return condition;
}

export function fruitGeometry(id,variant,condition,part,options) {
  if(part!=='base')condition=validCondition(id,condition);
  return sculpt(id,variant>>>0,condition,part,options);
}

function bodyMesh({geometry,roughness}) {
  return new THREE.Mesh(geometry,[material(roughness),material(.83)]);
}

export function liveModel(id,data) {
  return modelGroup(id,bodyMesh(data));
}

function modelGroup(id,body) {
  const result=new THREE.Group();
  result.name=body.name=id;
  body.receiveShadow=body.castShadow=true;
  result.add(body);
  return result;
}

export function baseMesh(geometry) {
  const base=new THREE.Mesh(geometry,material(.83));
  base.castShadow=base.receiveShadow=true;
  return base;
}

// Ground litter touches the broadest part of the foot, allowing for the
// natural variation in girth and the forest model's millimetre scale.
export function footRadius(f) {
  const profile=forms[f.id].stem;
  return max(...profile.map(([r])=>r))*.00125*f.scale;
}

export function cutBase(f,site) {
  return baseMesh(fruitGeometry(f.id,f.variant,f.condition,'base',{site}).geometry);
}

// Switch only the index ranges at the instant of separation. The live mesh,
// its vertex buffers and every detail on the cap stay in the gripping hand.
export function sever(model) {
  const g=model.children[0].geometry;
  const {lower,bodyCount,dirtStart,dirtEnd}=g.userData.cut;
  const under=g.groups[1];
  under.count=lower-under.start;
  if(dirtStart>bodyCount)g.addGroup(bodyCount,dirtStart-bodyCount,1);
  g.addGroup(dirtEnd,g.index.count-dirtEnd,1);
}

// One topology and one set of PBR materials for walking, photography, the
// atlas and picking. Live geometry is owned by its forest, never by the atlas
// LRU: evicting an atlas thumbnail cannot invalidate a visible specimen.
export function mushroom(id, variant=0, condition='normal', live=false, picked=false, cover=null, site=null) {
  const part=picked?'picked':'whole';
  if(live)return liveModel(id,fruitGeometry(id,variant,condition,part,{cover,site}));
  const v=variant>>>0;
  condition=validCondition(id,condition);
  const key=id+'-'+v+'-'+condition+(picked?'-picked':'');
  let source=displayModels.get(key);
  if(!source){
    source=bodyMesh(sculpt(id,v,condition,part));
    if(displayModels.size>=21){
      const first=displayModels.keys().next().value;
      displayModels.get(first).geometry.dispose();displayModels.delete(first);
    }
  }else displayModels.delete(key);
  displayModels.set(key,source);
  return modelGroup(id,source.clone());
}
