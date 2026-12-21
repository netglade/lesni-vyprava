# Git v projektu Lesní výprava

- Každá konverzace standardně pracuje ve vlastním Git worktree na samostatné větvi. Před první úpravou použij worktree přiřazený této konverzaci, nebo založ nový z aktuální lokální větve `main`. V témže vlákně dál používej stejný worktree, pokud uživatel neurčí jinak.
- Změny i testy prováděj ve worktree dané konverzace. Hlavní pracovní adresář používej ke sloučení schválených změn a k vydání hry.
- Každý agent před zahájením práce zkontroluje `git status --short` a spustí `git pull --ff-only origin main`. Pokud se historie rozešly, nejdřív porovnej místní a vzdálené commity a zachovej rozpracované změny všech vláken. Před úpravami zkontroluj změny v dotčených souborech.
- Dokončené změny ověř a ulož do lokálního commitu. Název i případný podrobnější popis každého commitu piš anglicky.
- Do commitu zahrň jen vlastní změny. Pokud stejný soubor upravuje další vlákno, odděl vlastní části a ponech cizí úpravy i připravené změny nedotčené.
- Bez výslovného souhlasu uživatele s konkrétními změnami nic nepushuj, nevydávej ani nenasazuj. Před schválením ponech změny lokálně. Souhlas s dřívější verzí neplatí pro další změny.
- Před pushem zkontroluj všechny odchozí commity včetně změn z jiných vláken. Jeden push na `main` zveřejní všechny změny v jednom vydání, proto ho proveď jen se souhlasem uživatele s vydáním všech těchto změn. Po schválení spusť `git push origin main` a ověř, že GitHub commity přijal. Pokud push selže, nepřepisuj vzdálenou historii a uveď, co se nepodařilo odeslat.
- Každý commit automaticky zvýší číslo verze hry na úvodní obrazovce a v pauze. První dvě čísla vycházejí z `houbarska-vyprava/package.json`, třetí je počet commitů podle `git rev-list --count HEAD`. Číslo nezvyšuj ručně a generovaný soubor `houbarska-vyprava/dist/version.js` necommituj.
- Zdrojový kód hry i herní podklady v `houbarska-vyprava/dist/` patří do Gitu. Samostatné exporty a náhledy v kořeni zůstávají lokální.

## Vydání na GitHubu

- Před každým commitem přidej do kořenového `changelog.md` 1–3 stručné české odrážky pro hráče. Z kořene spusť `node houbarska-vyprava/scripts/changelog.mjs "První novinka." "Druhá novinka."` s vlastními texty. Skript sám doplní nadpis příští verze. Commit zůstává anglicky.
- Těsně před commitem ověř, že číslo nové sekce stále odpovídá počtu commitů na `HEAD` plus jedna. Pokud mezitím commitovalo jiné vlákno, zachovej jeho záznam a přesuň jen vlastní body pod správnou verzi. Do stejného commitu jako úpravy hry zahrň i svůj záznam v `changelog.md`.
- Související schválené commity odešli společně. Před pushem z kořene ověř celý popis příkazem `node houbarska-vyprava/scripts/changelog.mjs --notes origin/main`. Při slučování zachovej všechny nové body nad poslední vydanou verzí. Číslo výsledné verze vychází z celé historie včetně sloučených větví, proto může přeskočit několik čísel.
- GitHub Actions po pushi na `main` otestuje výsledný commit a zveřejní jediné vydání se společným přehledem novinek a odkazem na hru online. Při vydávání offline HTML nevytvářej, neověřuj ani nepřikládej. Nevytvářej druhý commit pro číslo verze ani tag. Po pushi zkontroluj výsledek workflow, popis vydání a že k němu není přiložené HTML.
- Číslo verze v hlavním menu i v pauze otevírá přehled všech vydání na `https://github.com/netglade/lesni-vyprava/releases`.

## Plynulost hry

- Při implementaci hlídej, aby hra neblokovala hlavní vlákno při vykreslování ani při ovládání. U operací, které mohou zdržet snímek, dej přednost asynchronnímu zpracování. Například při čtení z GPU nech hru pokračovat, dokud není výsledek připravený. Pokud se blokování nedá vyhnout, před implementací vysvětli uživateli důvod a očekávaný dopad a vyžádej si jeho výslovný souhlas.
- Náročné výpočty a přípravu modelů, textur a shaderů proveď předem, pokud tím výrazně neprodloužíš načítání. U nových materiálů ověř, že se při prvním zobrazení během hry už nemusí kompilovat shader. Pokud by příprava při načítání trvala příliš dlouho, upřednostni průběžnou přípravu na pozadí s předstihem. Než cokoli náročného ponecháš až na okamžik prvního použití, vysvětli uživateli důvod a dopad na plynulost a vyžádej si jeho výslovný souhlas.

## Zvuky hry

- Používej jen přirozené zvuky prostředí a dění ve hře. Hlasitost, směr a načasování přizpůsob tomu, co hráč vidí a odkud zvuk přichází.
- Ovládání i herní oznámení zůstávají bez zvukové odezvy. Nepřidávej klikání, pípání, cinkání, znělky ani jiné zvukové signály, a to ani při vyhodnocení odpovědi, uložení houby do košíku nebo dokončení výpravy.

## Testování hry

- Hru testuj lokálně. Při kontrole produkce používej od prvního otevření `https://lesni-vyprava.netglade.dev/?test=1`. Tento režim vypíná odesílání do PostHogu a odděluje testovací uloženou výpravu od běžné hry.
