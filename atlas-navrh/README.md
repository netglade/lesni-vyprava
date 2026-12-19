# Atlas hub – schválené modely

V adresáři `puvodni` je stav tří modulů před úpravou, v `prvni` je první návrh a v `navrh` je schválená druhá verze. Modely jsou součástí hlavní hry. Další úpravy hry patří do jejího adresáře `dist`.

- `specimen.js` upravuje osvětlení a drsnost povrchu klobouků pouze v atlasu. Klouzek si zachovává původní odlesk. Materiál pro atlas se vytváří jako kopie, aby se změna nepřenesla do lesa a košíku.
- `mushrooms.js` upravuje tvary a kresbu bedly vysoké, klouzku obecného a hřibu žlutomasého. Tyto modely sdílí atlas, les a košík.
- `atlas.js` aktualizuje popisy znaků těchto tří druhů.

## Porovnání

`node srovnani.mjs` sestaví přenosné 3D srovnání. Vlevo lze přepnout mezi původní hrou a prvním návrhem, vpravo zůstává druhý návrh. Obě poloviny používají stejnou variantu plodnice, úhel a přiblížení. Přehled zachycuje všechny tři verze bedly vysoké, klouzku obecného, muchomůrky červené a hřibu smrkového. Odkaz na fotografii se u mladého klouzku a mladé bedly přepne na odpovídající vývojové stadium.

`sh overit.sh` vytvoří dočasnou kopii hry, doplní do ní upravené moduly, sestaví přenosný návrh hry, ověří balíček a spustí testy. Oba příkazy se spouštějí v tomto adresáři. Výsledné HTML soubory se ukládají vedle hlavního vydání.

## Fotografické předlohy

Atlas České mykologické společnosti uvádí fotografie a popisy [bedly vysoké](https://www.myko.cz/myko-atlas/Macrolepiota-procera/), [klouzku obecného](https://www.myko.cz/myko-atlas/Suillus-luteus/) a [hřibu žlutomasého](https://www.myko.cz/myko-atlas/Xerocomellus-chrysenteron/). Další detaily vývoje závoje jsou na [fotografiích klouzku v Boletales](https://boletales.com/genera/suillus/s-luteus/). Fotografie slouží jako reference. Povrchy modelů se generují přímo ve hře.
