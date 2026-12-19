// Geometry provenance is separate from the textures applied to it.
// Asset names and credits follow README.md and scripts/pack-scans.mjs.
const assets={
  fern:['Fern 02','Rob Tuytel, Rico Cilliers'],
  sprigs:['Moss 01','Rob Tuytel'],
  grass:['Grass Medium 01','Rob Tuytel, Rico Cilliers'],
  sorrel:['Shrub Sorrel 01','Rico Cilliers'],
  twig:['Dry Branches Medium 01','Rico Cilliers'],
  oldoak:['Tree Stump 01','Rob Tuytel'],
  stump:['Tree Stump 02','Rob Tuytel'],
  fallen:['Dead Tree Trunk','Rob Tuytel'],
  timber:['Dead Tree Trunk 02','Jenelle van Heerden, Rico Cilliers'],
  block:['Rock Moss Set 01','Kless Gyzen'],
  leather:['Brown Leather','Rob Tuytel'],
  wood:['Rough Wood','Rob Tuytel'],
  fir:['Fir Tree 01','Rob Tuytel, Rico Cilliers']
}
function credit(key,role){
  const [name,authors]=assets[key]
  return {label:role+' · Poly Haven · '+name,authors,url:'https://polyhaven.com/a/'+name.toLowerCase().replaceAll(' ','_')}
}

const mushroomDetail={
  normal:'Mění se i drobné skvrny a zbytky opadu.',
  young:'Klobouk si zachová mladý, uzavřenější tvar.',
  slug:'Mění se poloha a hloubka požerků. Někdy vznikne i otvor skrz klobouk.',
  leaf:'Březový list mění velikost, polohu, natočení i zkroucení.',
  forest:'Mění se i rozložení hlíny na spodní části třeně.',
  mold:'Mění se deformace klobouku i rozsah a rozmístění povlaku.',
  fir:'Na klobouku se nově rozmístí 3–8 smrkových jehlic různé délky a barvy.',
  pine:'Na 1–3 místech se mění délka, směr a odstín jehlic i to, zda leží v páru.',
  picked:'Výška a obrys řezu se přizpůsobí novému třeni.'
}
function ornaments(id,state){
  if(id==='cervena'||id==='tygrovana')return 'Liší se i rozmístění a velikost světlých bradavek, zvlnění lupenů a záhyby prstenu.'
  if(id==='zelena')return 'Liší se i zvlnění lupenů, záhyby prstenu a okraj pochvy.'
  if(id==='bedla')return state==='young'?'Liší se i šupiny a záhyby závoje.':'Liší se i rozmístění šupin, lupeny a záhyby dvojitého prstenu.'
  if(id==='klouzek')return state==='young'?'Liší se i záhyby závoje.':'Liší se i zvlnění a svěšení prstenu.'
  if(id==='liska')return 'Liší se i výška, délka a zvlnění lišt.'
  if(id==='liskovka')return 'Liší se i výška, délka a zvlnění lupenů.'
  return ''
}
const bark={smrk:'Fir Tree 01 (Poly Haven)',dub:'Bark012 (ambientCG)',briza:'Bark012 (ambientCG) u paty kmene',
  buk:'Bark005 (ambientCG)',borovice:'Bark014 (ambientCG) a Pine Bark (Poly Haven)'}
const terrain={
  litter:'Listí pochází z Forest Leaves 04 od Poly Haven.',
  firbed:'Smrkové jehlice kombinuje hra s texturou Forest Ground 03 od Poly Haven.',
  pinebed:'Borové jehlice kombinuje hra s texturou Forest Ground 03 od Poly Haven.',
  mossbed:'Textura mechu vznikla v ImageGen.',
  soil:'Základem je textura Forest Leaves 02 od Poly Haven.',
  trail:'Textura cesty pochází z Forest Ground 05 od Poly Haven.'
}

const studies={
  bilberry:['Keřík s pěti výhony.','Mění se výška keříku, délka a směr výhonů i velikost, sklon a odstín listů.'],
  sapling:['Stromek se šestnácti větvemi.','Mění se výška a náklon kmínku, délka a směr větví i velikost, sklon a barva listů.'],
  tuft:['Trs z 34 stébel.','Mění se výška trsu, rozmístění, délka, šířka a ohyb stébel i podíl suchých stébel.'],
  blades:['Trs ze šesti stébel.','Klíč vybere nové místo na svahu. Mění se velikost, natočení a jas trsu i délka, šířka a směr stébel.'],
  sedge:['Trs z jednotlivých listů.','Mění se počet listů (8–16), jejich délka, šířka, směr, sklon, zkroucení a barva.'],
  flake:['Plátek kůry s nerovným okrajem.','Mění se délka (2,7–9 cm), šířka, zakřivení, roztřepení konců a odstín kůry.'],
  fragment:['Drobný opad mezi jehlicemi.','Klíč vybere šupinu šišky nebo třísku a určí její délku, šířku, prohnutí, obrys a odstín.'],
  stick:['Větvička ze zalomených úseků.','Mění se ohyb, odstín a případné boční větvení včetně jeho směru. Hlavní větvička měří vždy 23 cm.'],
  gravel:['Skupiny kamínků na pěšině.','Mění se počet a rozmístění kamínků, jejich velikost, obrys, výška, natočení i odstín.'],
  knife:['Čepel a střenka vytvořené v kódu hry.','Mění se jen kresba dřeva na střence. Tvar i čepel zůstávají stejné. Hra používá klíč 129.']
}

export function modelOrigin(e,v=0){
  const {id,group}=e
  const own=(origin,changes,source=e.source,asset)=>({
    type:'Generovaný model',origin:'Lesní výprava · '+origin,changes,source,asset
  })
  if(e.scan){
    const height={fern:'80–120',grass:'71–124',block:'71–123'}[id]
    return {type:'Hotový 3D model',origin:e.lod&&v%2?'Zjednodušená verze pro pohled z dálky.':'Převzatá 3D síť v herním balíčku.',
      asset:credit(id,'Model'),source:e.source,
      changes:(height?'Mění se jas, barevný odstín a výška ('+height+' % původní výšky).':
        'Mění se pouze jas a odstín do tepla či chladu. Rozměry zůstávají stejné.')+' Klíč zachová vybranou síť i úroveň detailu.'}
  }
  if(group==='fungi'){
    const state=e.states[v]
    return own('Vlastní profil druhu podle atlasu České mykologické společnosti.',state==='base'?
      'Mění se tloušťka a ohyb zbytku třeně, výška a obrys řezu i hrudky hlíny u paty. Klobouk v této variantě chybí.':
      ['Mění se výška, tloušťka a náklon třeně, šířka, vyklenutí, zvlnění a barva klobouku.',
        ornaments(id,state),mushroomDetail[state]].filter(Boolean).join(' '),
      state==='forest'?'mushrooms.js · fruit-light.js':e.source)
  }
  if(group==='trees'){
    const conifer=['smrk','borovice'].includes(e.type)
    if(v===3)return own('Zjednodušený strom pro vzdálený les.','Mění se výška, tloušťka a náklon kmene, nasazení a šířka koruny, směr větví a jas zeleně. Detailní kořeny zde chybí.','horizon.js')
    if(conifer&&v===2)return own('Semenáč s vlastní texturou jehličí.','Mění se výška (1,3–3,3 m), síla a náklon kmínku, počet, natočení a délka větví i rozmístění výhonů.','forest.js · conifers.js')
    const range=v===1?'4,2–8,7':e.type==='smrk'?'14–19':'12–17'
    return own('Hra tvoří kmen, kořeny i korunu. Na kůru používá '+bark[e.type]+'.',
      'Mění se výška ('+range+' m), tloušťka a ohyb kmene, tvar kořenů, větvení i rozmístění '+(conifer?'jehličí.':'listů.')+(v===2?' Roční období zůstává stejné.':''))
  }
  if(group==='animals'){
    const pose=e.bird?(v?'Posune se fáze mávnutí křídel. Mění se i sklon těla, hlavy a ocasu.':'Klíč vybere jiný okamžik plachtění. Mění se sklon těla a hlavy, poloha křídel i ocasu.'):
      'Posune se okamžik ve skoku. Mění se poloha nohou, trupu, hlavy, '+(id==='hare'?'uší a ocasu.':'krku a uší.')
    return own('Tělo je sestavené podle pevné předlohy druhu v kódu hry.',pose+' Proporce a '+(v===3?'zimní srst':'zbarvení')+' zůstávají stejné.')
  }
  if(group==='brackets')return own('Vlastní profil plodnice a barevných pásů pro tento druh.',
    'Mění se velikost, šířka, tloušťka, sklon, zvlnění okraje a kresba pásů.'+(v?' Mění se i vzájemné natočení. Počet plodnic zůstává '+(id==='turkey'?7:3)+'.':''))
  if(e.ground)return own('Výřez herního terénu. '+terrain[id],
    'Klíč vybere jiný čtverec 1 × 1 m. Mění se sklon, reliéf a kresba povrchu. Typ podkladu, vlhkost, přísun opadu a období zůstávají stejné.',
    'model-factory.js · ecology.js · light.js')
  if(id==='windfall')return own('Větev kopírující povrch terénu.',v?
    'Mění se délka, tloušťka, směr a zakřivení větve, odstín dřeva a rozmístění bočních větviček.':
    'Mění se místo na svahu, směr, délka, tloušťka a zalomení větve. U silnějších kusů přibude odbočka.')
  if(id==='cushion')return {...own('Hra vytvaruje polštář a doplní ho hotovými trsy mechu.',
    'Mění se obrys, výška a členění polštáře, výběr a natočení trsů i rozmístění lodyžek a tobolek.',e.source,credit('sprigs','Trsy')),type:'Kombinovaný model'}
  if(id==='patch')return own('Porost složený ze stébel, mechu a lístků šťavelu.',
    'Mění se počet, poloha, velikost, sklon a odstín rostlin kolem stejného nálezu. '+(v?'Místo stlačení rukou zůstává stejné.':'Porost zůstává nestlačený.'))
  if(id==='leaf')return v?own('Zjednodušený list z plošného opadu.','Mění se místo, natočení, délka, šířka a podzimní odstín. Obrys vychází ze stejné šablony.','features.js'):
    own('Detailní list v opadu u kořenů.','Mění se šířka, ohyb, zkroucení, zvednutí okrajů a barva. Délka zůstává 10 cm.')
  if(id==='needles')return own('Osm skupinek volných jehlic.','Mění se počet, poloha, natočení, délka, šířka, ohyb a odstín jehlic.'+(v?' Proměnlivý je i počet borových párů.':''))
  if(id==='cone')return own('Šiška sestavená z jednotlivých šupin.','Mění se délka ('+(v?'4–6':'9–13')+' cm), šířka a ohyb šišky, velikost, natočení a rozevření šupin i odstín.')
  if(id==='spray')return own('Větvený výhon s jehlicemi.','Mění se délka (12–37 cm), ohyb, větvení a suché konce i počet, délka, směr a odstín '+(v?'borových':'smrkových')+' jehlic.')
  if(id==='basket')return own('Košík pletený v kódu z jednotlivých prutů.',
    'Mění se tloušťka svislých prutů, odstíny a kresba proutí. Vzor výpletu zůstává.'+(v?' Stejných šest druhů hub dostane nový tvar a podle něj se v košíku poskládá.':''),v?'basket.js · mushrooms.js':e.source)
  if(id==='glove')return {...own('Hra načte předem vygenerovanou ruku ze souboru hands.bin a vytvoří rukáv.',
    v?'Mění se šířka úchopu levé ruky ('+(v===3?'35–49':'1–13')+' mm), uvolnění prstů ('+(v===1?'70–100':'0–23')+' %) a natočení rukávu.':
      'Mění se síla sevření pravé ruky a natočení rukávu. Nůž i základní tvar rukavice zůstávají stejné.',
    'scripts/hands.mjs · glove.js · harvest.js',credit('leather','Textura')),type:'Kombinovaný model'}
  if(id==='post'&&v)return own('Hra vykreslí značku přímo na kůru smrku.',
    'Mění se tloušťka, zakřivení a povrch kmene. Značka kopíruje nový kmen ve výšce 1,49 m a zachová si barvy.',
    'trees.js · waymarks.js · bark.js',credit('fir','Kůra'))
  if(id==='sign'||id==='post')return own('Dřevo tvaruje hra podle reliéfu textury.',
    'Mění se kresba a reliéf dřeva, prohnutí sloupu a nerovnosti řezu. '+(id==='sign'?'Liší se i délka, výška a jas prken stříšky. Nápisy zůstávají stejné.':'Malovaná značka zůstává stejná.')+' Herní klíč je 367.',e.source,credit('wood','Textura'))
  return own(...studies[id])
}
