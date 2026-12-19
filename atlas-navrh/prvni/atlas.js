// Měsíce udávají obvyklé období růstu plodnic v Česku, včetně krajních měsíců.
// Stromy označují vybraná herní stanoviště. U lištičky jde o opad, u bedly o světlý okraj.
export const species = [
  {
    id: 'smrk', name: 'Hřib smrkový', latin: 'Boletus edulis', kind: 'jedlá',
    months: [6, 10], trees: ['smrk', 'buk', 'dub'],
    habitat: 'Nejčastěji se ukrývá v mladých smrčinách a na jejich okrajích. Na kyselejší půdě ho najdeš i pod buky a duby.',
    traits: ['Hladký hnědý klobouk', 'Bílé póry se stářím mění na žluté až olivové', 'Světlý silný třeň s jemnou síťkou'],
    caution: 'Mladý hřib žlučník může vypadat velmi podobně. Má nápadnější síťku na třeni a jeho póry časem zrůžovějí.',
    url: 'https://www.myko.cz/myko-atlas/Boletus-edulis/'
  },
  {
    id: 'hnedy', name: 'Hřib hnědý', latin: 'Imleria badia', kind: 'jedlá',
    months: [6, 11], trees: ['smrk', 'dub', 'borovice'],
    habitat: 'Často roste ve skupinách pod smrky a borovicemi. V listnatém lese se rozhlédni pod duby.',
    traits: ['Kaštanově hnědý klobouk', 'Žlutavé póry při otlačení modrozelenají', 'Hnědě vláknitý třeň bez výrazné síťky'],
    caution: 'Podobný hřib žlučník má póry zprvu bílé, později růžové. Samotné modrání o jedlosti houby nic neříká.',
    url: 'https://www.myko.cz/myko-atlas/Imleria-badia/'
  },
  {
    id: 'zluc', name: 'Hřib žlučník', latin: 'Tylopilus felleus', kind: 'nejedlá',
    months: [6, 10], trees: ['smrk', 'borovice', 'buk'],
    habitat: 'Vyhledává kyselou půdu pod jehličnany i listnáči. Snáší i sušší počasí a může růst vedle jedlých hřibů.',
    traits: ['Matný okrový až hnědý klobouk', 'Zpočátku bílé, později narůžovělé póry', 'Nápadná síťka s velkými oky na třeni'],
    caution: 'Pro silnou hořkost se mu říká hořčák. V mládí připomíná hřib smrkový, proto porovnej i kresbu na třeni.',
    url: 'https://www.myko.cz/myko-atlas/Tylopilus-felleus/'
  },
  {
    id: 'liska', name: 'Liška obecná', latin: 'Cantharellus cibarius', kind: 'jedlá',
    months: [6, 11], trees: ['smrk', 'buk', 'borovice'],
    habitat: 'Daří se jí především ve smrčinách od středních poloh výš. Skupinky lišek můžeš najít i pod buky nebo borovicemi.',
    traits: ['Žloutkově žlutý klobouk se zvlněným okrajem', 'Silné větvené lišty sbíhají po třeni', 'Žlutý třeň se u země často zužuje'],
    caution: 'Prohlédni si spodek klobouku. Lištička pomerančová má jemné, husté lupeny, kdežto liška má silné lišty podobné záhybům.',
    url: 'https://www.myko.cz/myko-atlas/Cantharellus-cibarius/'
  },
  {
    id: 'liskovka', name: 'Lištička pomerančová', latin: 'Hygrophoropsis aurantiaca', kind: 'nejedlá',
    months: [8, 12], trees: ['smrk', 'borovice'],
    habitat: 'Hledej ji ve vlhčím jehličnatém nebo smíšeném lese. Rozkládá opadané jehličí a zbytky dřeva jehličnanů.',
    traits: ['Oranžový klobouk se světlejším okrajem', 'Husté tenké lupeny se vidličnatě větví', 'Útlý, často zahnutý oranžový třeň'],
    caution: 'Podobá se lišce obecné, která má místo lupenů silné lišty. Názory na jedlost lištičky se různí, ve hře ji proto nech v lese.',
    url: 'https://www.myko.cz/myko-atlas/Hygrophoropsis-aurantiaca/'
  },
  {
    id: 'cervena', name: 'Muchomůrka červená', latin: 'Amanita muscaria', kind: 'jedovatá',
    months: [7, 10], trees: ['briza', 'smrk', 'borovice'],
    habitat: 'Pod břízami, smrky i borovicemi vyrůstá jednotlivě i ve skupinách. Můžeš ji potkat v různých typech lesa.',
    traits: ['Červený až oranžový klobouk se světlými stroupky', 'Husté bělavé lupeny', 'Bílý třeň s prstenem a hlízou u země'],
    caution: 'Déšť může světlé stroupky smýt. I plodnice se zcela hladkým kloboukem může být jedovatá.',
    url: 'https://www.myko.cz/myko-atlas/Amanita-muscaria/'
  },
  {
    id: 'zelena', name: 'Muchomůrka zelená', latin: 'Amanita phalloides', kind: 'smrtelně jedovatá',
    // Fenologie viz také https://mk-slavkovsky-les.cz/muchomurka-zelena/
    months: [7, 10], trees: ['dub', 'buk'],
    habitat: 'Nejčastěji roste v teplejších listnatých lesích pod duby, buky a habry. Pod jehličnany se objevuje jen výjimečně.',
    traits: ['Olivový, žlutozelený až téměř bílý klobouk', 'Bílé lupeny a blanitý prsten, který může zmizet', 'Bělavá vakovitá pochva u paty třeně'],
    caution: 'Světlé plodnice si lidé mohou splést s pečárkami. Pozor na bílou pochvu, která může být schovaná v zemi.',
    url: 'https://www.myko.cz/myko-atlas/Amanita-phalloides/'
  },
  {
    id: 'kozak', name: 'Kozák březový', latin: 'Leccinum scabrum', kind: 'jedlá',
    months: [6, 11], trees: ['briza'],
    habitat: 'Je vázaný na kořeny bříz. Někdy roste přímo v trávě pod osamělou břízou v parku nebo na zahradě.',
    traits: ['Hnědý až tmavohnědý klenutý klobouk', 'Bílé póry stářím šedohnědnou', 'Světlý třeň posetý tmavými šupinkami'],
    caution: 'Pod stejným stromem roste i křemenáč březový. Jeho dužnina na řezu tmavne, u typického kozáka březového zůstává světlá.',
    url: 'https://www.myko.cz/myko-atlas/Leccinum-scabrum/'
  },
  {
    id: 'klouzek', name: 'Klouzek obecný', latin: 'Suillus luteus', kind: 'jedlá',
    months: [5, 11], trees: ['borovice'],
    habitat: 'Roste u borovic, které mají jehlice ve svazečcích po dvou, třeba u borovice lesní. Vyhovuje mu spíše kyselá půda.',
    traits: ['Slizký čokoládově hnědý klobouk', 'Drobné žluté póry, v mládí kryté závojem', 'V dospělosti na třeni zůstává blanitý prsten, který postupně tmavne'],
    caution: 'Pod stejnými borovicemi roste i klouzek zrnitý. Ten na třeni žádný prsten nemá.',
    url: 'https://www.myko.cz/myko-atlas/Suillus-luteus/'
  },
  {
    id: 'kremenac', name: 'Křemenáč březový', latin: 'Leccinum versipelle', kind: 'jedlá',
    months: [5, 10], trees: ['briza'],
    habitat: 'Potřebuje poblíž břízu. Kromě smíšených a listnatých lesů mu stačí i malý březový remízek u cesty.',
    traits: ['Suchý žlutooranžový až rezavý klobouk', 'U mladých hub pokožka přesahuje okraj klobouku', 'Silný třeň se šedočernými šupinkami už od mládí'],
    caution: 'Podobný křemenáč osikový roste pod osikami a v mládí má bělavý třeň. Všímej si proto i stromů kolem nálezu.',
    url: 'https://www.myko.cz/myko-atlas/Leccinum-versipelle/'
  },
  {
    id: 'bedla', name: 'Bedla vysoká', latin: 'Macrolepiota procera', kind: 'jedlá',
    months: [7, 11], trees: ['okraj'],
    habitat: 'Vyrůstá v trávě na světlých okrajích lesů, pasekách a loukách. Často stojí několik bedel pohromadě.',
    traits: ['V mládí vejčitý klobouk se rozevírá do šířky, uprostřed zůstává hnědý hrbol a kolem něj šupiny', 'Vysoký třeň s hnědou klikatou kresbou', 'Široký posuvný prsten s dvojitým okrajem'],
    caution: 'Některé podobné bedly jsou jedovaté. Bedla zahradní má hladký třeň a její dužnina na řezu oranžoví až červená.',
    url: 'https://www.myko.cz/myko-atlas/Macrolepiota-procera/'
  },
  {
    id: 'tygrovana', name: 'Muchomůrka tygrovaná', latin: 'Amanita pantherina', kind: 'jedovatá',
    months: [5, 11], trees: ['dub'],
    habitat: 'Nejčastěji ji potkáš pod duby v teplých listnatých lesích.',
    traits: ['Hnědý klobouk často s bílými bradavkami', 'Hladký prsten bez rýh může časem zmizet', 'Kulovitá hlíza s odstávajícím lemem'],
    caution: 'Je prudce jedovatá a připomíná muchomůrku růžovku. Ta má svrchu rýhovaný prsten, ale na jediný znak se nikdy nespoléhej.',
    url: 'https://www.myko.cz/myko-atlas/Amanita-pantherina/'
  },
  {
    id:'babka', name:'Hřib žlutomasý', latin:'Xerocomellus chrysenteron', kind:'jedlá',
    months:[6,11],trees:['smrk','borovice','buk','dub','briza'],
    habitat:'Lidově se mu říká babka. Od nížin až po horské lesy roste v listnatých i jehličnatých porostech, často ve skupinkách.',
    traits:['Suchý, sametový klobouk je hnědošedý až olivově hnědý. V dospělosti praská a na okrajích puklin může prosvítat červená','Žluté až zelenožluté hranaté póry','Žlutý třeň s vínovými vločkami v dolní části'],
    caution:'Babka bývá napadená nedohubem zlatovýtrusým. Zkontroluj hlavně spodek klobouku. Bílý povlak se později může změnit ve žlutý prach.',
    url:'https://www.myko.cz/myko-atlas/Xerocomellus-chrysenteron/'
  }
]
