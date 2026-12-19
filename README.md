# Lesní výprava

[Hra a návod](houbarska-vyprava/README.md) · [Produkční adresa](https://lesni-vyprava.netglade.dev/)

## Automatické nasazení na Cloudflare Workers

V účtu se zónou `netglade.dev` propoj ve **Workers & Pages** Worker
`lesni-vyprava` s repozitářem `netglade/lesni-vyprava` přes **Workers Builds**.
Přístup aplikace Cloudflare na GitHubu stačí povolit jen pro tento repozitář.

| Nastavení | Hodnota |
| --- | --- |
| Production branch | `main` |
| Root directory | `houbarska-vyprava` |
| Build command | `npm test` |
| Deploy command | `npx wrangler deploy` |
| Builds for non-production branches | vypnuto |

Po propojení spustí každý push do `main` testy. Pokud projdou, Wrangler nahraje
Worker a herní soubory z `dist/`. [Konfigurace](houbarska-vyprava/wrangler.jsonc)
připojí vlastní doménu. Cloudflare zajistí DNS i certifikát. Stav nasazení
a výstup testů najdeš u Workeru v **Deployments** a **Builds**.

### Místní ověření bez publikace

Z kořene repozitáře spusť s Node.js 24 následující příkazy.

```sh
cd houbarska-vyprava
npm ci
npm test
npx wrangler deploy --dry-run
npx wrangler dev --local
```

Na adrese [localhost:8787](http://localhost:8787/) ověř úvodní obrazovku a vstup do lesa.
