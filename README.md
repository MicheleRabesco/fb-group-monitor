# FB Group Monitor

Estensione Chrome / Edge (Manifest V3) per monitorare gruppi Facebook in background e ricevere una notifica istantanea (suono + notifica desktop + focus sulla scheda) appena viene pubblicato un nuovo post.

## Funzionalità
- **Lista gruppi configurabile:** aggiungi uno o più URL di gruppi Facebook dal popup.
- **Ordinamento cronologico automatico:** forza `sorting_setting=CHRONOLOGICAL` per mostrare sempre i post più recenti in cima.
- **Controllo in background con jitter:** aggiorna i gruppi ogni 35–55 secondi con variazione casuale per ridurre il rischio di rate-limit.
- **Filtri per parole chiave:** escludi parole (es. `cerco, scambio`) o includi solo parole specifiche.
- **Notifica immediata:** riproduce un suono, mostra una notifica desktop e porta in primo piano la scheda del gruppo.

## Installazione (Modalità Sviluppatore)
1. Apri `chrome://extensions` (o `edge://extensions`).
2. Attiva **Modalità sviluppatore** in alto a destra.
3. Clicca **Carica estensione non pacchettizzata** e seleziona la cartella `fb-group-monitor`.
4. Assicurati di aver effettuato l'accesso a Facebook nel browser.
5. Apri il popup dell'estensione, incolla gli URL dei gruppi e attiva lo switch.
