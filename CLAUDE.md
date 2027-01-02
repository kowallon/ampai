# AmpAi

Narzędzie dla trenera ampfutbolu: ogląda nagranie, zaznacza zdarzenia, dostaje raport i układa odprawę.
Teraz trwa **etap 2**: wnioski AI z jednego meczu, nadal bez backendu i kont AmpAi. Wersja manualna z etapu 1 działa i ma działać dalej bez AI.

Źródła prawdy (tylko lokalnie, folder `docs/` nie trafia do repozytorium; przeczytaj odpowiedni fragment przed pracą nad funkcją):

- `docs/etap-2.md`: zakres i decyzje etapu 2, format danych dla modelu, evals
- `docs/implementation_plan_2.md`: kroki i postęp etapu 2; przy różnicach ma pierwszeństwo przed `etap-2.md`
- `docs/AmpAi zakres etapu 1.md`: ekrany, zdarzenia, model danych, podział na tygodnie, przypadki do przetestowania
- `docs/plan_projektu.md`: szerszy plan i przepisy ampfutbolu

## Współpraca

- Rozmawiaj po polsku. Krótko wyjaśniaj, co robi każda część i dlaczego.
- Przed nową funkcją przedstaw plan i poczekaj na zgodę. Przy istotnym wyborze pokaż dwa warianty i rekomendację.
- Pracuj małymi krokami i tylko w zakresie bieżącego tygodnia. Pomysły spoza zakresu zgłaszaj, nie wdrażaj.
- Nowa zależność wymaga uzasadnienia i zgody.

## Technologia

- React i TypeScript w trybie `strict`; boisko i wykresy w SVG.
- Aplikacja działa w całości w przeglądarce, na GitHub Pages. W etapie 2 nadal nie ma backendu ani kont AmpAi.
- Dane trenera są w IndexedDB, a kopią zapasową jest pobierany plik analizy.
- Teksty w interfejsie po polsku, nazwy w kodzie po angielsku.

## Zasady danych

- Miejsce zdarzenia zapisuj w procentach długości i szerokości boiska. Na metry przelicza je kod według wymiarów z danego meczu.
- W danych drużyna przy piłce zawsze atakuje w prawo. Obraca się tylko widok.
- Każde zdarzenie ma pola „źródło” i „zatwierdzone”.
- Długość połowy i wymiary boiska są ustawieniami meczu, nigdy stałymi w kodzie.
- Przerwy w grze nie zmieniają minuty meczu.
- Statystyki liczy zwykły, przetestowany kod.
- Plik analizy ma numer wersji formatu. Nowa wersja aplikacji musi otwierać starsze dane.
- To nie jest piłka 11-osobowa: nie ma spalonego, wślizg to przewinienie, a z autu wznawia się nogą.

## Zasady AI

- AI jest opcjonalne. Bez połączenia, internetu albo limitu reszta aplikacji działa jak dotąd.
- Trener używa własnego konta OpenRouter. Klucz jest tylko w pamięci strony: nigdy w repozytorium, `localStorage`, `sessionStorage`, IndexedDB, pliku meczu, adresie ani logach.
- Liczby liczy kod, a model tylko je opisuje. Odpowiedź modelu to niepewne dane: sprawdza ją kod, a przyjmuje trener.
- Do modelu nie wysyłaj nazw drużyn, nazwisk, notatek, wniosków trenera, ręki bramkarza ani linku do filmu.
- Testy w `npm test` nigdy nie pytają prawdziwego modelu.

## Prywatność i YouTube

- Repozytorium ma być publiczne. Commituj tylko to, co potrzebne do działania i zrozumienia kodu; nigdy `docs/`. Nie dodawaj do niego analiz trenerów, prawdziwych nazwisk, kluczy ani haseł. W testach używaj zmyślonych danych.
- Nie zapisuj informacji o niepełnosprawności zawodników. Jedyny wyjątek: przy strzale można zapisać rękę bramkarza jako „lewa”, „prawa” albo „nie wiem”, bez jego nazwiska, numeru i opisu.
- Nagrań z YouTube nie pobieraj. Odtwarzacza nie zasłaniaj i nie modyfikuj.

## Testy

- Logika (czas, współrzędne, statystyki, format pliku) wymaga testów, także przypadków brzegowych z dokumentu zakresu.
- Naprawa błędu zaczyna się od testu, który go odtwarza.
- Nie usuwaj ani nie osłabiaj testu tylko po to, by przeszedł.
- Publikacja następuje wyłącznie po przejściu wszystkich sprawdzeń.
- Mów wprost, co sprawdzono, a czego nie.

## Komendy

- `npm run dev`: aplikacja lokalnie pod adresem `/ampai/`
- `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`: sprawdzenia; są niezależne, więc uruchamiaj je równolegle
- `.github/workflows/ci.yml`: te same sprawdzenia i publikacja z gałęzi `main`
