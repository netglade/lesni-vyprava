import {species} from './atlas.js'
import {months,conditions} from './ecology.js'

export const categories={
  all:'Vše',fungi:'Houby',trees:'Stromy',animals:'Zvířata',brackets:'Choroše',
  plants:'Podrost',wood:'Dřevo a kameny',floor:'Lesní půda',gear:'Výbava a značení'
}
const trees={smrk:'smrk',briza:'bříza',dub:'dub',borovice:'borovice',buk:'buk',okraj:'paseka'}
export const catalog=[]
function add(group,id,name,where,rule,source,options={}){
  catalog.push({group,id,name,where,rule,source,variants:['Základní'],maps:[],seed:4271, ...options})
}
for(const s of species){
  const wet=s.id==='liskovka'?'Vlhkost alespoň 0,51. ':['smrk','hnedy','liska'].includes(s.id)?'Vlhkost alespoň 0,29. ':''
  const site=s.id==='bedla'?'Na světlé pasece bez hostitelského stromu.':
    (['zelena','tygrovana'].includes(s.id)?'Jen v bučině nebo doubravě. ':['smrk','zluc','klouzek'].includes(s.id)?'Mimo doubravu. ':'')+
    'Nejvýš 3,2 m od hostitele.'
  const states=['normal','young','slug','leaf','forest']
  if(['hnedy','babka'].includes(s.id))states.push('mold')
  if(s.trees.includes('smrk'))states.push('fir')
  if(s.trees.includes('borovice'))states.push('pine')
  if(s.kind==='jedlá')states.push('picked','base')
  const labels={forest:'S hlínou',fir:'Smrkové jehličí',pine:'Borové jehličí',picked:'Po řezu',base:'Podhoubí'}
  add('fungi',s.id,s.name,s.habitat,wet+site+' Alespoň 1,1 m od pěšiny.','mushrooms.js',{
    latin:s.latin,desc:s.summary,hosts:s.trees.map(k=>trees[k]).join(', '),kind:s.kind,states,
    season:months[Math.max(6,s.months[0])]+' – '+months[Math.min(11,s.months[1])],
    variants:states.map(k=>conditions[k]?.name||labels[k]),url:s.url
  })
}
for(const [id,name,latin,where,bark] of [
  ['smrk','Smrk ztepilý','Picea abies','Smrčina u startu a obě mlaziny. Čtyři smrky u rozcestníku mají pevné místo.','firskin'],
  ['borovice','Borovice lesní','Pinus sylvestris','Bor na východě, borový hřbet a místy okraj paseky.','flakes'],
  ['briza','Bříza','Betula','Březový háj na západě, vlhký žleb a okraje paseky.','ridged'],
  ['buk','Buk lesní','Fagus sylvatica','Bučina na severozápadě, příměs v dalších porostech.','finebark'],
  ['dub','Dub','Quercus','Doubrava na severovýchodě, jednotlivě i v jiných částech lesa.','ridged']
]){
  const conifer=['smrk','borovice'].includes(id)
  add('trees','tree-'+id,name,where,'Porost určuje převládající druh. Stromy nechávají místo pěšinám, v mlazinách rostou hustěji. Blízko cest začínají větve výš.','trees.js · canopy.js · roots.js',{
    type:id,latin,variants:['Dospělý','Mladý',...(conifer?['Semenáč']:['Podzim']),'Vzdálený'],
    maps:[bark,bark+'-n',conifer?'letorosty':'listovi','oak',...(id==='briza'?['povrchy']:id==='borovice'?['bark','bark-n']:[])],angle:.09
  })
}
for(const [id,name,latin,first,next,where] of [
  ['deer','Srnka','Capreolus capreolus','110–130 s','5–10 min','Kříží volný prostor mezi stromy přibližně 12–21 m před hráčem.'],
  ['hare','Zajíc','Lepus europaeus','60–90 s','3–6 min','Přebíhá mezi kmeny zhruba 9–14 m před hráčem. Vyhýbá se i menším kamenům.'],
  ['squirrel','Veverka obecná','Sciurus vulgaris','35–50 s','105–150 s','Jednou seběhne hlavou dolů ze stromu a odběhne do lesa, příště přiběhne po zemi a vyšplhá 4–5 metrů vysoko, kde se schová za kmen.'],
  ['jay','Sojka','Garrulus glandarius','15–30 s','45–90 s','Přelétá mezi kmeny před hráčem. Při setkání s ptákem připadá na sojku 58 % voleb.'],
  ['blackbird','Kos','Turdus merula','15–30 s','45–90 s','Přelétá mezi kmeny před hráčem. Při setkání s ptákem připadá na kosa 42 % voleb.']
]){
  const bird=['jay','blackbird'].includes(id)
  add('animals',id,name,where,'Poprvé po '+first+' chůze, potom po '+next+'. '+(bird?'Oba ptáci sdílejí časovač. ':'')+'Hra čeká na volnou trasu v zorném poli.','wildlife.js',{
    latin,bird,variants:bird?['Plachtění','Křídla nahoře','Křídla dole']:['Odraz','Skok','Dopad',...(id==='deer'?['Zimní srst']:[])],seed:0
  })
}
for(const [id,name,latin,where] of [
  ['hoof','Troudnatec kopytovitý','Fomes fomentarius','Na kmenech buků, bříz a dubů. Na bříze převládá březovník.'],
  ['belted','Troudnatec pásovaný','Fomitopsis pinicola','Na smrku a borovici, také na pařezech a padlém dřevě mimo listnaté porosty.'],
  ['birch','Březovník obecný','Fomitopsis betulina','Pouze na břízách. Tvoří 70 % zvolených skupin chorošů na jejich kmenech.'],
  ['turkey','Outkovka pestrá','Trametes versicolor','Na pařezech a padlých kmenech v listnatém lese a na starém dubovém pařezu.']
])add('brackets',id,name,where,(id==='turkey'?'Na padlém kmeni má větší šanci než na pařezu.':'Na stojícím stromě od výšky 9 m a poloměru 16,5 cm. Přichycení začíná 45–287 cm nad zemí.')+' Vlhko zvyšuje šanci. Nesbírá se.','brackets.js',{latin,variants:['Jednotlivý','Skupina'],angle:.41})

const scans=[
  ['plants','fern','Kapradina','Ve skupinách mimo paseku, nejvíc ve vlhkém žlebu.','Vlhkost od 0,30. Trsy nechávají odstup od hub a stezek. U startu jsou i pevné skupiny.'],
  ['plants','sorrel','Šťavel','V mechových ostrůvcích kolem nálezů.','Přes 13 cm od středu nálezu, pokud pokryvnost mechu přesáhne 0,32.'],
  ['plants','grass','Luční tráva','Na světlé pasece a v pásech kolem cest.','Vyšší trsy mají přednost na pasece. U hub vybírá hra i nízké růžice.'],
  ['plants','sprigs','Lesní mech','Na vlhkém podloží kolem plodnic a na dřevě.','Na zemi mimo cesty a paseku, od vlhkosti 0,26. Kolem hub hra používá skeny 1, 6, 9 a 12.'],
  ['wood','block','Mechový kámen','V lese i na vnějším okruhu.','Poloměr 8–70 cm. Nejméně metr od pěšiny. Větší kameny omezují průchod.'],
  ['wood','oldoak','Dubový pařez','V porostech mimo paseku, také u prvního naleziště.','Na volném místě s odstupem od cesty a hub. Může hostit outkovku.'],
  ['wood','stump','Nízký pařez','V různých porostech mimo paseku.','Střídá se s dubovým pařezem. Druh choroše určuje okolní porost.'],
  ['wood','timber','Mohutný padlý kmen','Podél vrstevnic, také u startovní pěšiny.','Hra kontroluje devět bodů podél kmene. Terén se smí od přímky odchýlit nejvýše o 13,5 cm.'],
  ['wood','fallen','Tenký padlý kmen','Na mírných svazích a u začátku výpravy.','Dřevo musí ležet mimo pěšinu a nesmí překrýt nález ani jinou překážku.'],
  ['wood','twig','Suché větve','Mezi stromy, mimo střed paseky.','Nejméně 55 cm od cesty a 26 cm od houby. V dálce mizí pod zemí.']
]
for(const [group,id,name,where,rule] of scans)add(group,id,name,where,rule,'details.js · les.bin',{scan:true,angle:.39})
export function scanVariants(models){
  for(const entry of catalog.filter(e=>e.scan)){
    entry.variants=models[entry.id].flatMap(({far},i)=>['Tvar '+(i+1),...(far?['Dálka '+(i+1)]:[])])
    entry.lod=!!models[entry.id][0].far
    entry.maps=[entry.id,...(entry.group==='plants'?[entry.id+'-a']:[]),...(['grass','twig','sorrel','sprigs'].includes(entry.id)?[]:[entry.id+'-n'])]
  }
}
for(const [id,name,where,rule] of [
  ['bilberry','Borůvčí','V ostrůvcích mimo paseku, zejména v jehličnatém lese.','V bučině a doubravě řidší. Hustotu ovlivňuje vláha a blízkost mlaziny.'],
  ['sapling','Mladý listnáč','Mezi mladými smrky a v listnatých porostech.','Mimo paseku, dál od rozcestníku. Vyšší stromky potřebují víc prostoru u cest.'],
  ['tuft','Lesní tráva','Na pasece, kolem pěšin a na vlhčích místech.','Roste ve skupinách, od cesty si drží nejméně 49 cm.']
])add('plants',id,name,where,rule,'thicket.js',{variants:['Tvar 1','Tvar 2','Tvar 3']})
add('plants','blades','Nízká tráva','V drobných mezerách v opadu napříč lesem.','Trsy po šesti stéblech. Nejméně 69 cm od cesty. V suché vrstvě jehličí je jich méně.','groundcover.js')
add('wood','windfall','Spadlá větev','Pod korunami, silnější větve poblíž mateřského stromu.','Větve kopírují svah, míjejí nálezy a nechávají volnou pěšinu.','features.js',{variants:['Tenká','Rozvětvená'],angle:.68})
add('plants','cushion','Mech na kůře','Na kořenových nábězích a spodních částech kmenů.','Vlhkost a orientace kůry určují hustotu. Jemné lodyžky a tobolky jsou vidět zblízka.','epiphytes.js',{maps:['sprigs','sprigs-a','mech'],angle:.48})
add('plants','sedge','Ostřice','V mezerách mezi kořeny vzrostlých stromů.','Šanci na trs zvyšuje vlhkost. Potřebuje volné místo mimo pěšinu.','duff.js')
add('plants','patch','Porost u houby','Přímo kolem plodnice.','Tráva, mech a drobný šťavel reagují na vlhkost a opad. Při sběru je stlačí ruce.','groundcover.js',{variants:['Volný','Při sběru'],angle:.55})
for(const [id,name,where,rule] of [
  ['litter','Listnatá hrabanka','Pod buky, duby a břízami.','Na podzim přibývá listí. Vítr a prohlubně ovlivňují množství opadu.'],
  ['firbed','Smrkové jehličí','Pod smrky a v hustých mlazinách.','V suchém zapojeném porostu vzniká silná vrstva krátkých jehlic.'],
  ['pinebed','Borové jehličí','V boru a na borovém hřbetu.','Směs ovlivňují blízké borovice. Jejich dlouhé jehlice často zůstávají v párech.'],
  ['mossbed','Mechový koberec','Ve vlhkých částech lesa mimo paseku.','Na vlhkém podkladu prorůstá opadem mech. Starší vrstvy prosvítají mezi polštářky.'],
  ['soil','Lesní půda','Mezi porosty a na pasece.','Směs hlíny, listí a mechu řídí vlhkost, roční období a okolní koruny.'],
  ['trail','Pěšina','Na hlavní cestě, příčné stezce a lesním okruhu.','Uprostřed cesty převládá udusaná hlína s kamínky. Směrem ke kraji se mísí s opadem.']
])add('floor',id,name,where,rule,'light.js · litter-field.js',{ground:true,angle:.87,variants:['Léto','Září','Listopad'],maps:id==='trail'?['trail','trail-n','povrchy']:['ground','ground-n','litter','mech','needles','needles-n','vrstva']})
for(const [id,name,where,rule] of [
  ['leaf','Spadaný list','Pod listnáči, zvlášť mezi kořeny.','Od září přibývá a mění barvu. Některé listy se zachytí i na klobouku.'],
  ['needles','Volné jehlice','Pod korunami jehličnanů.','V prohlubních se hromadí větší množství. Smrkové jsou kratší, borové se rozbíhají do dvojic.'],
  ['cone','Šiška','Ve smrčinách a borech.','Druh určuje směs opadu. Šišky se vyhýbají cestám, kmenům, kamenům a houbám.'],
  ['spray','Ulomený výhon','Pod smrky a borovicemi.','Pravděpodobnost roste s vrstvou jehličí. Výhon může nést zbytky jehlic.'],
  ['flake','Úlomek kůry','Pod listnáči i jehličnany.','Vzniká v místech s opadem, mimo pěšiny a překážky.'],
  ['fragment','Šupina a tříska','V kapsách jehličí.','Vzácná drobnost mezi jehlicemi. Podle klíče vzniká šupina šišky nebo zlomená špička.'],
  ['stick','Zlomená větvička','V opadu mezi kořeny.','Krátké větvičky se ukládají do volných mezer mimo cestu, někdy se větví.'],
  ['gravel','Štěrk','Přímo v udusané části cesty.','Drobné kamínky se seskupují podél pěšin do vzdálenosti zhruba 74 cm od osy.']
])add('floor',id,name,where,rule,['cone','spray','flake'].includes(id)?'debris.js':id==='gravel'?'forest.js':'duff.js',{angle:.69,variants:['cone','spray','needles'].includes(id)?['Smrk','Borovice']:id==='leaf'?['U kořenů','V porostu']:['Základní']})
add('gear','basket','Proutěný košík','V průběhu výpravy pod klávesou B.','V košíku je vidět až dvanáct posledních úlovků. Klíč 81082 odpovídá proutí ve hře.','basket.js',{seed:81082,variants:['Prázdný','S úlovky'],angle:.45})
add('gear','knife','Houbařský nůž','V pravé ruce v podřepu.','Při sběru oddělí houbu nad zemí. V lese zůstane spodní část třeně.','harvest.js',{seed:129})
add('gear','glove','Rukavice','Při podřepu a sběru houby.','Levá ruka se přizpůsobí tloušťce třeně, pravá svírá nůž.','harvest.js · glove.js',{variants:['S nožem','Uvolněná','Úzký úchop','Široký úchop'],maps:['gloves','gloves-n'],seed:0})
add('gear','sign','Rozcestník','U Tří smrků na začátku výpravy.','Pevný bod návratu. Po sběru šesti jedlých hub lze u něj ukončit výpravu.','waymarks.js · timber.js',{maps:['tramy','tramy-n'],seed:367,angle:.07})
add('gear','post','Turistická značka','V obou směrech za třemi křižovatkami hlavní pěšiny.','Značka je na nejbližším viditelném kmeni o poloměru alespoň 15 cm podél pěšiny.','trees.js · waymarks.js · bark.js',{maps:['firskin','firskin-n'],variants:['Na kmeni'],seed:367,angle:.06})
