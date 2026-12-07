/* ============================================================
   FRASI DEL PRESENTATORE (tema Quiz Show)
   ------------------------------------------------------------
   Come modificarle:
   - Ogni situazione ha un elenco di frasi: se ne possono cambiare, togliere o aggiungere
     quante se ne vuole (meglio almeno 5 per situazione, così non si ripetono troppo).
   - Ogni frase va tra virgolette doppie e finisce con una virgola. Dentro una frase si possono
     usare gli apostrofi normalmente; se servono le virgolette, usare « ».
   - L'app sceglie una frase al giorno per ogni giocatore (la stessa per tutta la giornata),
     tra quelle della situazione in cui si trova.
   - Restare brevi: al massimo circa 100 caratteri, con i segnaposto già sostituiti.
   - Tono goliardico da conduttore di quiz: si prende in giro, ma senza offendere nessuno.

   Segnaposto (si scrivono così, con le graffe, e l'app li sostituisce):
     {nome}       nome del giocatore (es. Marco)
     {posizione}  posizione in classifica, solo il numero: scrivere «{posizione}°» per avere «3°»
     {punti}      punti totali della squadra (es. 1.240)
     {delta}      in «salito» e «sceso»: di quante posizioni si è mosso;
                  in «punti_guadagnati» e «punti_persi»: quanti punti sono cambiati (senza segno)
     {voti}       in «voti_in_attesa»: quante segnalazioni deve ancora votare;
                  in «master»: quante segnalazioni aspettano il verdetto del Master
   Consiglio: per non sbagliare singolare e plurale, scrivere «da votare: {voti}» invece di
   «{voti} segnalazioni», e «{delta} pt» invece di «{delta} punti».

   Situazioni (l'app usa la prima che vale, in quest'ordine):
     master                 chi entra è il Master (Martina)
     squadra_da_confermare  la squadra non è ancora confermata
     salito / sceso         la posizione è cambiata dall'ultima visita
     punti_guadagnati / punti_persi   stessa posizione, ma i punti sono cambiati
     voti_in_attesa         ci sono segnalazioni da votare
     primo / ultimo         primo o ultimo in classifica
     niente_di_nuovo        tutto il resto
   ============================================================ */
(function (root) {
  const QS_HOST_LINES = {
    master: [
      "Luci accese, {nome}! Segnalazioni in attesa del tuo verdetto: {voti}. Il pubblico è in apnea.",
      "Ricordo a tutti che qui comanda {nome}. Verdetti da emettere: {voti}.",
      "Ciak, si giudica! In coda per il tuo verdetto: {voti}. Nessuna pressione. Forse un po'.",
      "Il pubblico ha votato, ora tocca alla Master. Pratiche aperte: {voti}.",
      "{nome}, il martelletto è tuo. Casi sul tavolo: {voti}. Il caffè lo offre la produzione.",
      "Silenzio in sala, entra {nome}! Fascicoli da sbrigare: {voti}."
    ],

    squadra_da_confermare: [
      "{nome}, lo studio è pieno e tu sei ancora dietro le quinte. Conferma la squadra e vieni in onda!",
      "Senza squadra confermata niente classifica, {nome}. Le regole sono regole (le ho scritte io).",
      "{nome}, i docenti non si schierano da soli. Completa la squadra e il sipario si apre.",
      "Il pubblico chiede di te, {nome}! Ma prima: squadra confermata, poi applausi.",
      "Psst, {nome}: chi non conferma la squadra guarda la gara dal parcheggio.",
      "Squadra in bozza, {nome}? Coraggio, il mercato CFA non morde. Quasi mai."
    ],

    salito: [
      "Ma guarda chi si arrampica! {nome} sale di {delta} ed è {posizione}°. Applausi registrati, prego!",
      "{nome} in ascesa! Sei {posizione}° e chi stava sopra adesso ti guarda le scarpe.",
      "Colpo di scena: {nome} sale di {delta} e piomba al {posizione}° posto. Qualcuno avvisi gli altri.",
      "Ascensore in salita! {nome} arriva al {posizione}° piano. Si scende solo per gli applausi.",
      "Rullo di tamburi... {nome} sale di {delta}! Da oggi sei {posizione}°. Ti sta bene la fascia?",
      "{nome}, mentre eri via hai fatto carriera: {posizione}° posto. Un sorriso per la telecamera!"
    ],

    sceso: [
      "Ahi ahi, {nome}: scendi di {delta} e sei {posizione}°. Niente panico, il pubblico ama le rimonte.",
      "{nome}, qualcuno ti ha superato in curva. Ora sei {posizione}°. Segnala qualcosa, dai!",
      "Piccolo scivolone per {nome}: {posizione}° posto. Il pavimento era bagnato, diremo così.",
      "Notizia dell'ultima ora: {nome} scivola al {posizione}° posto. La regia fa il tifo per te.",
      "{nome}, la classifica ti ha fatto uno scherzetto: sei {posizione}°. Vendetta a colpi di segnalazioni?",
      "Giù di {delta}, {nome}. Ma in questo studio le rimonte vanno in prima serata."
    ],

    punti_guadagnati: [
      "Ding ding ding! {nome} incassa +{delta} pt dall'ultima visita. Il totale fa {punti}.",
      "{nome}, la tua squadra lavora mentre dormi: +{delta} pt. Offri tu il caffè?",
      "Pioggia di punti su {nome}: +{delta}! Posizione stabile, ma il portafoglio ride.",
      "+{delta} pt per {nome}! Il {posizione}° posto ora è più comodo, con tanto di cuscino.",
      "Qualcuno della tua squadra ha dato spettacolo, {nome}: +{delta} pt. Bis!",
      "{nome}, il contatore gira dalla parte giusta: +{delta} pt e {punti} in totale."
    ],

    punti_persi: [
      "Ouch! {nome} lascia per strada {delta} pt. Il totale scende a {punti}, ma la posizione regge.",
      "{nome}, qualcuno della tua squadra ne ha combinata una: −{delta} pt. Gli parliamo noi?",
      "Malus in arrivo per {nome}: −{delta} pt. In compenso sei ancora {posizione}°. Respira.",
      "La tua squadra ha avuto una giornata no, {nome}: −{delta} pt. Domani si rifà. Forse.",
      "{nome}, il contatore è andato in retromarcia di {delta} pt. Nessuno si è fatto male. Quasi.",
      "−{delta} pt per {nome}. Il pubblico fa «ooooh», ma tu sei ancora {posizione}°."
    ],

    voti_in_attesa: [
      "{nome}, il pubblico aspetta te! Segnalazioni da votare: {voti}. Sì o no, ma deciditi.",
      "Tutto fermo, {nome}: da votare ne hai {voti}. Il dito è pronto?",
      "Le segnalazioni non si votano da sole, {nome}. In coda per il tuo giudizio: {voti}.",
      "{nome}, vero o fake? Tocca a te: da giudicare in Bacheca ce ne sono {voti}.",
      "Psst, {nome}: in Bacheca c'è chi aspetta il tuo voto. Conto alla mano: {voti}.",
      "Giuria al completo tranne te, {nome}! Voti mancanti: {voti}."
    ],

    primo: [
      "Signore e signori, {nome} è in vetta con {punti} pt! Tutti gli altri, prendete appunti.",
      "{nome}, 1° posto. Da lassù si vede tutto, anche chi ti sta per raggiungere.",
      "La corona pesa, {nome}? {punti} pt e nessuno sopra di te. Goditela, finché dura.",
      "{nome} guida la classifica! Il resto dello studio sta già tramando qualcosa.",
      "Primo posto per {nome}. Applausi, coriandoli e un pizzico di invidia generale.",
      "{nome}, comandi tu: {punti} pt. Sorridi, ti stanno fotografando tutti."
    ],

    ultimo: [
      "{nome}, sei {posizione}°: da qui si può solo salire. È matematica, non consolazione.",
      "Ultimo posto per {nome}, ma il pubblico ama chi parte da dietro. Prima segnalazione?",
      "{nome}, la classifica ti ha messo in fondo per prepararti una sorpresa: la rimonta.",
      "Dal {posizione}° posto la vista è... particolare, {nome}. Scaliamo insieme?",
      "{nome}, in fondo alla fila c'è più spazio per prendere la rincorsa.",
      "Coraggio {nome}: chi è in fondo oggi fa la storia domani. O almeno ci prova."
    ],

    niente_di_nuovo: [
      "Eccoti, {nome}! Tutto tranquillo: sei {posizione}° con {punti} pt. Troppo tranquillo...",
      "{nome}, nessuna novità dall'ultima visita. Ottimo momento per segnalare qualcosa.",
      "Calma piatta in studio, {nome}. Sei sempre {posizione}°. La quiete prima della tempesta?",
      "Ciao {nome}! Classifica ferma, punti fermi. Qualcuno faccia qualcosa di assurdo, grazie.",
      "{nome}, è tutto come l'hai lasciato: {posizione}° posto e {punti} pt. Ti eravamo mancati?",
      "Silenzio in studio... {nome}, accendi tu la puntata con una segnalazione?"
    ]
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = QS_HOST_LINES;
  else root.QS_HOST_LINES = QS_HOST_LINES;
})(typeof window !== 'undefined' ? window : this);
