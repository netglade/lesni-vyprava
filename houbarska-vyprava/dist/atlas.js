// Měsíce udávají obvyklé období růstu plodnic v Česku, včetně krajních měsíců.
// Stromy označují vybraná herní stanoviště. U lištičky jde o opad, u bedly o světlý okraj.
export const species = [
  {
    id: 'smrk', name: 'Hřib smrkový', latin: 'Boletus edulis', kind: 'jedlá',
    feature: 'jemnou síťku na světlém třeni',
    months: [6, 10], trees: ['smrk', 'buk', 'dub'],
    summary: 'Hladký hnědý klobouk, silný světlý třeň s jemnou síťkou. Bílé póry se mění na žluté až olivové.',
    habitat: 'V mladých smrčinách a na jejich okrajích, také pod buky a duby.',
    traits: ['Hladký hnědý klobouk', 'Bílé póry se stářím mění na žluté až olivové', 'Světlý silný třeň s jemnou síťkou'],
    caution: 'Hřib žlučník má na třeni hrubší síťku a jeho póry časem zrůžovějí.',
    url: 'https://www.myko.cz/myko-atlas/Boletus-edulis/'
  },
  {
    id: 'hnedy', name: 'Hřib hnědý', latin: 'Imleria badia', kind: 'jedlá',
    feature: 'hnědý vláknitý třeň bez výrazné síťky',
    months: [6, 11], trees: ['smrk', 'dub', 'borovice'],
    summary: 'Kaštanový klobouk a vláknitý třeň bez výrazné síťky. Žlutavé póry po otlačení modrozelenají.',
    habitat: 'Často ve skupinách pod smrky, borovicemi a duby.',
    traits: ['Kaštanově hnědý klobouk', 'Žlutavé póry při otlačení modrozelenají', 'Hnědě vláknitý třeň bez výrazné síťky'],
    caution: 'Hřibu žlučníku póry růžovějí. Modrání samo o jedlosti nic neříká.',
    url: 'https://www.myko.cz/myko-atlas/Imleria-badia/'
  },
  {
    id: 'zluc', name: 'Hřib žlučník', latin: 'Tylopilus felleus', kind: 'nejedlá',
    feature: 'síťku s velkými oky na třeni',
    months: [6, 10], trees: ['smrk', 'borovice', 'buk'],
    summary: 'Matný okrový až hnědý klobouk, na třeni síťka s velkými oky. Bílé póry časem růžovějí.',
    habitat: 'Na kyselé půdě pod jehličnany i listnáči, také za sucha.',
    traits: ['Matný okrový až hnědý klobouk', 'Zpočátku bílé, později narůžovělé póry', 'Nápadná síťka s velkými oky na třeni'],
    caution: 'Mladý hořčák připomíná hřib smrkový. Ten má na třeni jemnější síťku.',
    url: 'https://www.myko.cz/myko-atlas/Tylopilus-felleus/'
  },
  {
    id: 'liska', name: 'Liška obecná', latin: 'Cantharellus cibarius', kind: 'jedlá',
    feature: 'silné lišty sbíhající po třeni',
    months: [6, 11], trees: ['smrk', 'buk', 'borovice'],
    summary: 'Žlutý zvlněný klobouk. Silné větvené lišty sbíhají po třeni, který se u země zužuje.',
    habitat: 'Ve skupinkách ve smrčinách, pod buky i borovicemi.',
    traits: ['Žloutkově žlutý klobouk se zvlněným okrajem', 'Silné větvené lišty sbíhají po třeni', 'Žlutý třeň se u země často zužuje'],
    caution: 'Lištička pomerančová má místo silných lišt husté tenké lupeny.',
    url: 'https://www.myko.cz/myko-atlas/Cantharellus-cibarius/'
  },
  {
    id: 'liskovka', name: 'Lištička pomerančová', latin: 'Hygrophoropsis aurantiaca', kind: 'nejedlá',
    feature: 'tenké vidličnatě větvené lupeny',
    months: [8, 12], trees: ['smrk', 'borovice'],
    summary: 'Oranžový klobouk se světlým okrajem, štíhlý třeň a tenké vidličnatě větvené lupeny.',
    habitat: 'Ve vlhkém jehličnatém a smíšeném lese na opadaném jehličí.',
    traits: ['Oranžový klobouk se světlejším okrajem', 'Husté tenké lupeny se vidličnatě větví', 'Útlý, často zahnutý oranžový třeň'],
    caution: 'Liška obecná má silné lišty. Jedlost lištičky je sporná, ve hře ji nech v lese.',
    url: 'https://www.myko.cz/myko-atlas/Hygrophoropsis-aurantiaca/'
  },
  {
    id: 'cervena', name: 'Muchomůrka červená', latin: 'Amanita muscaria', kind: 'jedovatá',
    feature: 'červený až oranžový klobouk se stroupky',
    months: [7, 10], trees: ['briza', 'smrk', 'borovice'],
    summary: 'Červený až oranžový klobouk se stroupky, bělavé lupeny a bílý třeň s prstenem a hlízou.',
    habitat: 'Pod břízami, smrky a borovicemi.',
    traits: ['Červený až oranžový klobouk se světlými stroupky', 'Husté bělavé lupeny', 'Bílý třeň s prstenem a hlízou u země'],
    caution: 'Déšť může stroupky smýt. I houba s hladkým kloboukem může být jedovatá.',
    url: 'https://www.myko.cz/myko-atlas/Amanita-muscaria/'
  },
  {
    id: 'zelena', name: 'Muchomůrka zelená', latin: 'Amanita phalloides', kind: 'smrtelně jedovatá',
    feature: 'vakovitou pochvu u paty třeně',
    // Fenologie viz také https://mk-slavkovsky-les.cz/muchomurka-zelena/
    months: [7, 10], trees: ['dub', 'buk'],
    summary: 'Olivový až téměř bílý klobouk, bílé lupeny a vakovitá pochva u paty třeně. Prsten může zmizet.',
    habitat: 'Hlavně v teplých listnatých lesích pod duby, buky a habry.',
    traits: ['Olivový, žlutozelený až téměř bílý klobouk', 'Bílé lupeny a blanitý prsten, který může zmizet', 'Bělavá vakovitá pochva u paty třeně'],
    caution: 'Světlé plodnice připomínají pečárky. Pochva může být skrytá v zemi.',
    url: 'https://www.myko.cz/myko-atlas/Amanita-phalloides/'
  },
  {
    id: 'kozak', name: 'Kozák březový', latin: 'Leccinum scabrum', kind: 'jedlá',
    feature: 'hnědý klobouk a tmavé šupinky na třeni',
    months: [6, 11], trees: ['briza'],
    summary: 'Hnědý klenutý klobouk, světlý třeň s tmavými šupinkami. Bílé póry stářím šedohnědnou.',
    habitat: 'Pod břízami, i v trávě v parku nebo na zahradě.',
    traits: ['Hnědý až tmavohnědý klenutý klobouk', 'Bílé póry stářím šedohnědnou', 'Světlý třeň posetý tmavými šupinkami'],
    caution: 'Dužnina křemenáče březového na řezu tmavne, u kozáka obvykle zůstává světlá.',
    url: 'https://www.myko.cz/myko-atlas/Leccinum-scabrum/'
  },
  {
    id: 'klouzek', name: 'Klouzek obecný', latin: 'Suillus luteus', kind: 'jedlá',
    feature: 'slizký hnědý klobouk a žluté póry',
    months: [5, 11], trees: ['borovice'],
    summary: 'Slizký hnědý klobouk. Závoj v mládí kryje žluté póry, později z něj zbývá světlý blanitý prsten.',
    habitat: 'Pod borovicemi se dvěma jehlicemi ve svazečku.',
    traits: ['Slizký čokoládově hnědý klobouk', 'Drobné žluté póry, v mládí kryté závojem', 'Světlý blanitý prsten postupně hnědne'],
    caution: 'Klouzek zrnitý roste na stejných místech a nemá prsten.',
    url: 'https://www.myko.cz/myko-atlas/Suillus-luteus/'
  },
  {
    id: 'kremenac', name: 'Křemenáč březový', latin: 'Leccinum versipelle', kind: 'jedlá',
    feature: 'rezavý klobouk a šedočerné šupinky na třeni',
    months: [5, 10], trees: ['briza'],
    summary: 'Suchý žlutooranžový až rezavý klobouk. V mládí jeho pokožka přesahuje okraj. Třeň má šedočerné šupinky.',
    habitat: 'Pod břízami v lese i v malých remízcích u cest.',
    traits: ['Suchý žlutooranžový až rezavý klobouk', 'U mladých hub pokožka přesahuje okraj klobouku', 'Silný třeň se šedočernými šupinkami už od mládí'],
    caution: 'Křemenáč osikový roste pod osikami a v mládí má bělavý třeň.',
    url: 'https://www.myko.cz/myko-atlas/Leccinum-versipelle/'
  },
  {
    id: 'bedla', name: 'Bedla vysoká', latin: 'Macrolepiota procera', kind: 'jedlá',
    feature: 'klikatou kresbu na vysokém třeni',
    months: [7, 11], trees: ['okraj'],
    summary: 'Šupinatý klobouk s tmavým hrbolem. Na vysokém třeni je jemná klikatá kresba a dvojitý prsten.',
    habitat: 'V trávě na okrajích lesů, pasekách a loukách.',
    traits: ['Vejčitý klobouk se rozevírá do šířky, kolem tmavého hrbolu má hnědé šupiny', 'Vysoký třeň s jemnou klikatou kresbou', 'Široký posuvný prsten s dvojitým okrajem'],
    caution: 'Pozor na jedovaté bedly. Bedla zahradní má hladký třeň a na řezu červená.',
    url: 'https://www.myko.cz/myko-atlas/Macrolepiota-procera/'
  },
  {
    id: 'tygrovana', name: 'Muchomůrka tygrovaná', latin: 'Amanita pantherina', kind: 'jedovatá',
    feature: 'kulovitou hlízu s lemem',
    months: [5, 11], trees: ['dub'],
    summary: 'Hnědý klobouk s bílými bradavkami a kulovitá hlíza s lemem. Hladký prsten může časem zmizet.',
    habitat: 'Hlavně pod duby v teplých listnatých lesích.',
    traits: ['Hnědý klobouk často s bílými bradavkami', 'Hladký prsten bez rýh může časem zmizet', 'Kulovitá hlíza s odstávajícím lemem'],
    caution: 'Je prudce jedovatá. Růžovka má svrchu rýhovaný prsten. Jediný znak k určení nestačí.',
    url: 'https://www.myko.cz/myko-atlas/Amanita-pantherina/'
  },
  {
    id:'babka', name:'Hřib žlutomasý', latin:'Xerocomellus chrysenteron', kind:'jedlá',
    feature: 'jemné pukliny na šedohnědém klobouku',
    months:[6,11],trees:['smrk','borovice','buk','dub','briza'],
    summary: 'V puklinách šedohnědého klobouku místy prosvítá červená. Žluté hranaté póry, dole na třeni vínové vločky.',
    habitat: 'Často ve skupinách v listnatých i jehličnatých lesích.',
    traits:['Suchý šedohnědý až olivově hnědý klobouk s jemnými puklinami','Žluté až zelenožluté hranaté póry','Žlutý třeň s vínovými vločkami v dolní části'],
    caution: 'Nedohub tvoří pod kloboukem bílý povlak, který časem žloutne.',
    url:'https://www.myko.cz/myko-atlas/Xerocomellus-chrysenteron/'
  }
]
