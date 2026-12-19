# Čtyři návrhy povrchu

Náhled porovnává půdu před úpravou se čtyřmi původními návrhy ve stejném lese. Hlavní hra dnes podle vlhkosti a zápoje korun mísí varianty C, D a místy A. V náhledu se každý návrh zobrazí samostatně.

## Spuštění

Z kořene projektu spusť následující příkazy.

```sh
node scripts/podlozi/nahled.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory ../Lesni-vyprava-ukazky-pudy
```

Otevři [místní náhled](http://127.0.0.1:8080/). Jako první argument skriptu můžeš předat jinou cílovou složku. Pak ji uveď i za `--directory`. Při opakovaném spuštění se soubory v cíli přepíšou. Příprava náhledu nemění `dist/`.

## Ovládání

Každá řada má pět kláves. První obnoví výchozí půdu, další čtyři ukazují návrhy A až D. Kamera, osvětlení i okamžik pohybu větví zůstávají v každé řadě stejné. Klávesy s písmeny zadávej malé. Před dalším přepnutím počkej, až zmizí nápis „Exponuji“.

| Záběr | Původní půda | A · Suchý koberec | B · Slehlá hrabanka | C · Šišky a větvičky | D · Mechové polštáře |
| --- | --- | --- | --- | --- | --- |
| Smrčina ve stoje | 0 | 1 | 2 | 3 | 4 |
| U babek | 5 | 6 | 7 | 8 | 9 |
| Pod pařezem | a | b | c | d | e |
| Pod větvemi | f | g | h | i | j |
| V boru | k | l | m | n | o |
| Borové jehlice | p | q | r | s | t |
| Detail u klobouku | u | v | w | x | y |

## Jak náhled vzniká

- `nahled.mjs` kopíruje současnou hru. Ve fragmentovém shaderu půdy nahradí větev `GROUND` původním výpočtem z `vychozi.glsl`. Vloží do ní varianty z `vrstva.glsl` a pro variantu D ještě `mech.glsl`. Ostatní části lesa používají aktuální grafiku hry.
- `pohledy.html` vybírá přes `view.proposal(n)` původní povrch pro hodnotu 0 a návrhy A až D pro hodnoty 1 až 4. Číslo patří i do klíče vyrovnávací paměti fotoaparátu, aby se při přepnutí ze stejného místa vždy pořídil nový záběr.
- Pouze v kopii hry se `drobnosti.js` načte jako `debris.js`. V návrhu C jsou šišky, kůra a větvičky na původních ukázkových místech. V hlavní hře se načítají postupně pro celý les.
- Obě verze sdílejí texturu `dist/art/vrstva.webp`. Pokud ji potřebuješ obnovit, příkaz `node scripts/podlozi/vlakna.mjs` ji přepíše přímo v `dist/art/`. K tomu vyžaduje `cwebp`. Po obnově spusť přípravu náhledu znovu.

## Přenosné porovnání

Pro 35 uložených snímků o velikosti 1280 × 720 pixelů pojmenovaných `navrh-0.jpg` až `navrh-34.jpg` spusť z kořene projektu `node scripts/podlozi/porovnani.mjs ADRESAR_SE_SNIMKY`. Volitelný druhý argument určuje cestu výstupního HTML. Výchozí soubor `../Lesni-vyprava-jehlici-navrhy.html` obsahuje snímky i písma a funguje bez připojení.
