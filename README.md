# AmpAi

Narzędzie do analizy meczów ampfutbolu dla trenerów. Projekt w budowie.

Strona: https://kowallon.github.io/ampai/

## Uruchomienie

Wymagany Node.js 22.22.2 lub nowszy z linii 22.

```
npm ci
npm run dev
```

## Sprawdzenia

| Komenda | Co robi |
| --- | --- |
| `npm run lint` | szuka typowych błędów w kodzie |
| `npm run typecheck` | sprawdza typy TypeScript |
| `npm test` | uruchamia testy |
| `npm run build` | tworzy wersję do publikacji w `dist` |

GitHub Actions uruchamia te sprawdzenia po każdym wysłaniu kodu. Strona aktualizuje się tylko z gałęzi `main` i tylko po ich przejściu.
