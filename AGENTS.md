# Git v projektu Lesní výprava

- Všechna vlákna sdílejí pracovní adresář. Před úpravami zkontroluj `git status --short` a změny v dotčených souborech.
- Dokončené změny ověř a ulož do lokálního commitu. Název i případný podrobnější popis každého commitu piš anglicky.
- Do commitu zahrň jen vlastní změny. Pokud stejný soubor upravuje další vlákno, odděl vlastní části a ponech cizí úpravy i připravené změny nedotčené.
- Po commitu rovnou spusť `git push origin main` a ověř, že GitHub commit přijal. Pokud push selže, nepřepisuj vzdálenou historii a uveď, co se nepodařilo odeslat.
- Každý commit automaticky zvýší číslo verze hry na úvodní obrazovce a v pauze. První dvě čísla vycházejí z `houbarska-vyprava/package.json`, třetí je počet commitů podle `git rev-list --count HEAD`. Číslo nezvyšuj ručně a generovaný soubor `houbarska-vyprava/dist/version.js` necommituj.
- Zdrojový kód hry i herní podklady v `houbarska-vyprava/dist/` patří do Gitu. Samostatné exporty a náhledy v kořeni zůstávají lokální.

## Testování hry

- Hru testuj lokálně. Při kontrole produkce používej od prvního otevření `https://lesni-vyprava.netglade.dev/?test=1`. Tento režim vypíná odesílání do PostHogu a odděluje testovací uloženou výpravu od běžné hry.
