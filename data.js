// ==========================================
// FANTA-ACCADEMIA 2026 - OFFICIAL DATABASE
// ==========================================

const GLOBAL_PASSWORD = "FantaAccademia2026!";
const SQUAD_DEADLINE = "2026-10-18T23:59:59"; // Domenica 18 Ottobre 2026, Mezzanotte

// 1. CREDENZIALI ALLENATORI E RUOLI (Accesso esclusivo tramite Username e Password Personale)
// NOTA: Elisa ha abbandonato il gioco — rimossa da tutti i sistemi
const INITIAL_USERS = [
  { username: "Marco", password: "MarcoFanta2026!", role: "coach", avatar: "👨‍💼", bio: "Ex-presidente della consulta? Focus strategico e adrenalina pura." },
  { username: "Erika", password: "ErikaFanta2026!", role: "coach", avatar: "🧝‍♀️", bio: "Cosplayer di precisione millimetrica. Nessun malus nel suo destino!" },
  { username: "Bea", password: "BeaFanta2026!", role: "coach", avatar: "🎀", bio: "Borsa traboccante di peluche e odio represso per la fisica applicata all'arte." },
  { username: "Davi", password: "DaviFanta2026!", role: "coach", avatar: "🏃‍♂️", bio: "In corsa perpetua contro il blocco di laurea di Cavalluccio." },
  { username: "Mar", password: "MarFanta2026!", role: "coach", avatar: "🍷", bio: "Tra il vino da Meowali e il 30 e lode c'è solo un bicchiere di distanza." },
  { username: "Moka", password: "MokaFanta2026!", role: "coach", avatar: "☕", bio: "Zen totale. Zero bonus, zero malus, pura stabilità quantistica." },
  { username: "Leryn", password: "LerynFanta2026!", role: "coach", avatar: "📚", bio: "L'eroe del triennio rapido: o svuota il libretto o diserta al primo anno." },
  { username: "Masi", password: "MasiFanta2026!", role: "coach", avatar: "⏰", bio: "Se varca il cancello e supera l'ora di permanenza è già festa patronale." },
  { username: "Kiril", password: "KirilFanta2026!", role: "coach", avatar: "🗺️", bio: "Presenza misteriosa tra i corridoi e le aule dell'accademia." },
  { username: "Nicole", password: "NicoleFanta2026!", role: "coach", avatar: "🚗", bio: "La pendolare dell'accademia. Sempre in viaggio verso Sassari." },
  { username: "Martina", password: "MasterMartina2026!", role: "master", avatar: "👑", bio: "LA MASTER & CREATRICE DEL GIOCO. Schierabile anche come Mascotte della squadra!" }
];

// 2. DATABASE DOCENTI (20 PERSONAGGI CON LE INTRODUZIONI ORIGINALI ESATTE)
const DOCENTI = [
  // Molto Costosi (30 CFA)
  {
    id: "door-e",
    nome: "Door-e",
    fascia: "Molto Costoso",
    costoCFA: 30,
    avatar: "🚪",
    color: "#ef4444",
    bio: "Tutto ciò che potrebbe fare è uscire dalla porta dell'Accademia e non guardarsi più indietro, eppure continua ad essere nelle vite di tutti, sfortunatamente.",
    specificEvents: [
      { id: "door-e-uscita", nome: "Uscita dalla porta per sempre", desc: "Uscita improvvisa dalla porta dell'accademia senza tornare mai più", pt: 500 }
    ]
  },
  {
    id: "gucci",
    nome: "Gucci",
    fascia: "Molto Costoso",
    costoCFA: 30,
    avatar: "🕶️",
    color: "#f59e0b",
    bio: "Uno dei docenti più odiati e ammirati allo stesso tempo, migliore amico di Borsetta, non può presentarsi a lezione senza il suo taglio di capelli alla moda e la sua borsetta di marca.",
    specificEvents: [
      { id: "gucci-outfit", nome: "Outfit Appariscente Notato", desc: "Presentarsi a lezione con un outfit/taglio/accessorio di marca super appariscente che lui nota", pt: 25 }
    ]
  },
  {
    id: "rob-stampa",
    nome: "Rob-Stampa",
    fascia: "Molto Costoso",
    costoCFA: 30,
    avatar: "🖥️",
    color: "#6366f1",
    bio: "È da 10 anni che dice di dover andare in pensione, ma anche quest'anno lo vedi circolare tra i suoi Mac, un po' molesto ma, se non pensi alle sue idee politiche, ti piace pure.",
    specificEvents: [
      { id: "rob-politica", nome: "Comizio Politico / Lamentela", desc: "Citazione o lamentela sulle sue idee politiche", pt: 20 },
      { id: "rob-pensione", nome: "Annuncio Pensione Imminente", desc: "Annuncio di voler andare finalmente in pensione", pt: 50 }
    ]
  },
  {
    id: "peter",
    nome: "Peter",
    fascia: "Molto Costoso",
    costoCFA: 30,
    avatar: "🤖",
    color: "#ec4899",
    bio: "Ride da solo dei meme che crea con l'intelligenza artificiale sui suoi colleghi e ha una testa che riflette il sole anche quando piove.",
    specificEvents: [
      { id: "peter-meme", nome: "Risata Solitaria AI Meme", desc: "Risata da solo a un meme creato con l'IA sui colleghi", pt: 30 }
    ]
  },

  // Costosi (22 CFA)
  {
    id: "foglio-di-carta",
    nome: "Foglio di carta",
    fascia: "Costoso",
    costoCFA: 22,
    avatar: "📄",
    color: "#3b82f6",
    bio: "Ti serve un foglio di carta o devi dare web design? Lui sarà lì a scherzare con te finché non farà a pezzi il tuo esame con un 26.",
    specificEvents: [
      { id: "foglio-bozze", nome: "Bozze su Carta", desc: "Chiede espressamente di presentare le bozze su un foglio di carta", pt: 50 }
    ]
  },
  {
    id: "pane-e-vino",
    nome: "Pane e vino",
    fascia: "Costoso",
    costoCFA: 22,
    avatar: "🍞",
    color: "#d97706",
    bio: "I tuoi lamenti e grida di sofferenza sono musica per le sue orecchie, non sai mai quando sta ridendo con te o ridendo di te, solo lui sa perché deve esserci fisica in un'Accademia di Belle Arti.",
    specificEvents: [
      { id: "pane-ignoranza", nome: "Lamentela sull'Ignoranza", desc: "Si lamenta dell'ignoranza dei suoi allievi durante la lezione", pt: 15 },
      { id: "pane-gestione", nome: "Rant su Gestione Accademica", desc: "Si lamenta apertamente della gestione accademica", pt: 25 }
    ]
  },
  {
    id: "meowali",
    nome: "Meowali",
    fascia: "Costoso",
    costoCFA: 22,
    avatar: "🐱",
    color: "#10b981",
    bio: "La creatrice di questo gioco non ha nemmeno idea di che faccia abbia, ma sa che è un pilastro dell'accademia a cui piace il buon vino.",
    specificEvents: [
      { id: "meowali-pranzo", nome: "Organizzazione Pranzo Sociale", desc: "Organizza un pranzo conviviale", pt: 25 }
    ]
  },
  {
    id: "il-marito-di-martina",
    nome: "Il marito di Martina",
    fascia: "Costoso",
    costoCFA: 22,
    avatar: "🧇",
    color: "#8b5cf6",
    bio: "Laureato in filosofia e figlio di un ex-direttore, non manca mai di citare Maria Lai e Stranger Things, spesso entrambi nella stessa lezione.",
    specificEvents: [
      { id: "marito-combo", nome: "Combo Maria Lai + Stranger Things", desc: "Citazione contemporanea di Maria Lai e Stranger Things nella stessa lezione", pt: 40 }
    ]
  },
  {
    id: "pittores",
    nome: "Pittores",
    fascia: "Costoso",
    costoCFA: 22,
    avatar: "🎨",
    color: "#06b6d4",
    bio: "Una linea... due linee... milleottocentosettantaquattro linee... chissà se un giorno avrà tutti gli spazi che desidera per insegnare pittura.",
    specificEvents: [
      { id: "pittores-linee", nome: "Trance delle 1874 Linee", desc: "Spiegazione basata su tracciamento compulsivo di linee alla ricerca di spazio vitale", pt: 25 }
    ]
  },

  // Medi (15 CFA)
  {
    id: "cavalluccio",
    nome: "Cavalluccio",
    fascia: "Medio",
    costoCFA: 15,
    avatar: "🐴",
    color: "#14b8a6",
    bio: "Lavora facendo una sola materia per il triennio e vive sicuramente meglio di te, con la Sicilia nel cuore, o lo ami o lo ami.",
    specificEvents: [
      { id: "cavalluccio-gatti", nome: "Ode ai suoi Gatti", desc: "Interrompe la lezione o spiega parlando appassionatamente dei suoi gatti", pt: 20 },
      { id: "cavalluccio-sicilia", nome: "Nostalgia Siciliana", desc: "Menzione appassionata della Sicilia durante la spiegazione", pt: 20 }
    ]
  },
  {
    id: "nuvoloni",
    nome: "Nuvoloni",
    fascia: "Medio",
    costoCFA: 15,
    avatar: "☁️",
    color: "#64748b",
    bio: "L'accademia la manda avanti lui, può stamparti in 3D anche il cesso di casa tua.",
    specificEvents: [
      { id: "nuvoloni-3d", nome: "Stampa 3D Perfetta First-Try", desc: "Stampa 3D riuscita al primo colpo senza inceppamenti in laboratorio", pt: 25 }
    ]
  },
  {
    id: "ponzi-ponzi",
    nome: "Ponzi Ponzi POPOPO",
    fascia: "Medio",
    costoCFA: 15,
    avatar: "🎩",
    color: "#a855f7",
    bio: "Chill guy per eccellenza, sa la storia dell'arte moderna come se l'avesse vissuta lui stesso, forse è così per i suoi modi da gentil'uomo.",
    specificEvents: [
      { id: "ponzi-aneddoto", nome: "Testimone Oculare dell'Arte", desc: "Aneddoto di storia dell'arte raccontato come se lo avesse vissuto in prima persona", pt: 25 }
    ]
  },
  {
    id: "lo-scultore",
    nome: "Lo scultore",
    fascia: "Medio",
    costoCFA: 15,
    avatar: "🗿",
    color: "#78716c",
    bio: "Illustre scultore dell'accademia, per lui dovrebbe esistere solo il corso di Scultura e i suoi discepoli di argilla lobotomizzati.",
    specificEvents: [
      { id: "scultore-supremazia", nome: "Supremazia della Scultura", desc: "Elogio sviscerato della sola disciplina della Scultura screditando gli altri corsi", pt: 20 }
    ]
  },

  // Poco Costosi (10 CFA)
  {
    id: "borsetta",
    nome: "Borsetta",
    fascia: "Poco Costoso",
    costoCFA: 10,
    avatar: "👜",
    color: "#f43f5e",
    bio: "Bestie di Gucci, ha i tatuaggi più fighi di tutto il collegio docenti e ti spiega storia dell'arte contemporanea con dei video musicali, meglio di così?",
    specificEvents: [
      { id: "borsetta-mtv", nome: "Arte Contemporanea via MTV", desc: "Spiegazione di storia dell'arte contemporanea tramite video musicali e videoclip", pt: 20 }
    ]
  },
  {
    id: "oggi-cosi",
    nome: "Oggi così domani chissà",
    fascia: "Poco Costoso",
    costoCFA: 10,
    avatar: "🎭",
    color: "#e11d48",
    bio: "Che tua madre sia morta o tu abbia una grande disabilità, non gliene fregherà nulla e ti boccerà lo stesso alle sue revisioni di fotografia, con le stesse foto che due settimane prima erano perfette per l'elaborato finale.",
    specificEvents: [
      { id: "oggi-bocciatura", nome: "Bocciatura a Sorpresa su Foto Ok", desc: "Bocciatura spietata a una revisione di fotografia su foto precedentemente approvate", pt: 40 }
    ]
  },
  {
    id: "piton",
    nome: "Piton",
    fascia: "Poco Costoso",
    costoCFA: 10,
    avatar: "🧪",
    color: "#059669",
    bio: "Parlata da uomo di altri tempi, riesce in modo assurdamente sensato a paragonare la celebre opera Frankenstein di Mary Shelley al linguaggio a token dell'Intelligenza Artificiale.",
    specificEvents: [
      { id: "piton-ciabatte", nome: "Lezione in Ciabatte", desc: "Si presenta spavaldamente a lezione in ciabatte", pt: 20 },
      { id: "piton-frankenstein", nome: "Mary Shelley vs Token AI", desc: "Paragone colto e assurdo tra Frankenstein di Mary Shelley e i token dell'IA", pt: 35 }
    ]
  },
  {
    id: "salamino",
    nome: "Salamino",
    fascia: "Poco Costoso",
    costoCFA: 10,
    avatar: "🥩",
    color: "#ea580c",
    bio: "Immagina iscriverti all'accademia e dover studiare diritto con l'avvocato della scuola.",
    specificEvents: [
      { id: "salamino-tribunale", nome: "Aula di Tribunale", desc: "Lezione di diritto accademico tenuta con tono da severa aula di tribunale penale", pt: 20 }
    ]
  },

  // Occasione (5 CFA)
  {
    id: "il-bassista",
    nome: "Il Bassista",
    fascia: "Occasione",
    costoCFA: 5,
    avatar: "🎸",
    color: "#84cc16",
    bio: "Se lo vedi, la prima cosa che dici è 'swag', ti modella in 3D pure le emozioni e la sera fa il bassista nella sua band. Swag.",
    specificEvents: [
      { id: "bassista-swag", nome: "Swag Session & Playlist", desc: "Parla di musica, mette una sua playlist rock/funk o ha un atteggiamento 100% Swag", pt: 20 }
    ]
  },
  {
    id: "testina",
    nome: "Testina",
    fascia: "Occasione",
    costoCFA: 5,
    avatar: "🛋️",
    color: "#0284c7",
    bio: "Se hai fatto animazione con lui, non dimenticherai mai quel cuscino, quel maledetto cuscino.",
    specificEvents: [
      { id: "testina-cuscino", nome: "L'Eterno Ritorno del Cuscino", desc: "Spiega ancora come realizzare un cuscino dopo due mesi ininterrotti di lezione", pt: 25 }
    ]
  },
  {
    id: "capo-setta-incisione",
    nome: "Capo Setta Incisione",
    fascia: "Occasione",
    costoCFA: 5,
    avatar: "🧢",
    color: "#7c3aed",
    bio: "Con il suo cappellino riconoscibile, cerca sempre nuovi allievi per la sua setta nel quale ci saranno sempre i soliti tre fedeli.",
    specificEvents: [
      { id: "caposetta-reclutamento", nome: "Reclutamento per la Setta", desc: "Tentativo subdolo di reclutamento di nuovi allievi per il laboratorio di incisione", pt: 30 }
    ]
  }
];

// 3. DATABASE COLLEGHI (11 PERSONAGGI — Elisa rimossa)
const COLLEGHI = [
  // Costosi (18 CFA)
  {
    id: "collega-marco",
    nome: "Marco",
    fascia: "Costoso",
    costoCFA: 18,
    avatar: "👑",
    bio: "Pilastro della consulta e stratega accademico ad alta intensità.",
    secretRules: [
      { id: "marco-consulta", tipo: "malus", pt: -100, desc: "Lascia il ruolo di presidente della consulta (-100 pt)" },
      { id: "marco-urla", tipo: "bonus", pt: 300, desc: "Urla contro Door-e nelle aule comuni dell'accademia (+300 pt)" }
    ]
  },
  {
    id: "collega-erika",
    nome: "Erika",
    fascia: "Costoso",
    costoCFA: 18,
    avatar: "✂️",
    bio: "Mani fatate, regina dei cosplay e perfezionismo leggendario.",
    secretRules: [
      { id: "erika-cosplay", tipo: "bonus", pt: 80, desc: "Crea un nuovo cosplay fatto a mano (+80 pt)" },
      { id: "erika-immunita", tipo: "neutral", pt: 0, desc: "Immunità Divina: Nessun malus presente!" }
    ]
  },
  {
    id: "collega-bea",
    nome: "Bea",
    fascia: "Costoso",
    costoCFA: 18,
    avatar: "🧸",
    bio: "Mascotte portatile vivente con una tolleranza minima per Pane e vino.",
    secretRules: [
      { id: "bea-peluche", tipo: "bonus", pt: 80, desc: "Un docente le chiede come mai ha la borsa piena di peluche e portachiavi (+80 pt)" },
      { id: "bea-panevino", tipo: "malus", pt: -50, desc: "Sclera apertamente contro Pane e vino (-50 pt)" }
    ]
  },

  // Medi (12 CFA)
  {
    id: "collega-davi",
    nome: "Davi",
    fascia: "Medio",
    costoCFA: 12,
    avatar: "🎓",
    bio: "Soldato della frequenza ma sotto tiro perenne nella sessione di laurea.",
    secretRules: [
      { id: "davi-frequenza", tipo: "bonus", pt: 30, desc: "Va a tutte le lezioni senza saltarne nemmeno una per due settimane di fila (+30 pt ogni volta)" },
      { id: "davi-laurea", tipo: "malus", pt: -200, desc: "Cavalluccio non lo ammette alla sessione di laurea di marzo (-200 pt)" }
    ]
  },
  {
    id: "collega-mar",
    nome: "Mar",
    fascia: "Medio",
    costoCFA: 12,
    avatar: "🍻",
    bio: "Oscilla tra nottate alcoliche di lusso e l'ambizione del massimo dei voti.",
    secretRules: [
      { id: "mar-ubriaco", tipo: "bonus", pt: 40, desc: "Si ubriaca da Meowali (+40 pt ogni volta)" },
      { id: "mar-lode", tipo: "malus", pt: -10, desc: "Prende 30 e lode (-10 pt ogni volta - troppo secchione!)" }
    ]
  },
  {
    id: "collega-moka",
    nome: "Moka",
    fascia: "Medio",
    costoCFA: 12,
    avatar: "☕",
    bio: "Elemento neutro insondabile, imperturbabile dinanzi al caos accademico.",
    secretRules: [
      { id: "moka-pace", tipo: "neutral", pt: 0, desc: "Pace dei Sensi: Nessun bonus e nessun malus in assoluto (0 pt)" }
    ]
  },

  // Poco Costosi (6 CFA)
  {
    id: "collega-leryn",
    nome: "Leryn",
    fascia: "Poco Costoso",
    costoCFA: 6,
    avatar: "⚡",
    bio: "Scommessa ad altissimo rischio/rendimento: jackpot esami o diserzione fatale.",
    secretRules: [
      { id: "leryn-esami", tipo: "bonus", pt: 300, desc: "Dà tutti gli esami possibili nelle sessioni senza lasciarne nemmeno uno per dopo (+300 pt)" },
      { id: "leryn-molla", tipo: "malus", pt: -500, desc: "Molla l'accademia al primo anno (-500 pt catastrofico!)" }
    ]
  },
  {
    id: "collega-masi",
    nome: "Masi",
    fascia: "Poco Costoso",
    costoCFA: 6,
    avatar: "🚪",
    bio: "Spettro di corridoio: vederlo dentro per 60 minuti è come avvistare una cometa.",
    secretRules: [
      { id: "masi-60min", tipo: "bonus", pt: 80, desc: "Entra dentro l'accademia e ci sta per almeno 60 minuti (+80 pt ogni volta)" },
      { id: "masi-molla", tipo: "malus", pt: -250, desc: "Annuncia di mollare ufficialmente l'accademia (-250 pt)" }
    ]
  },

  // Mascotte Master (1 CFA - nessun spoiler dei 100pt o soffiate prima della conferma)
  {
    id: "collega-martina",
    nome: "Martina",
    fascia: "Mascotte Master",
    costoCFA: 1,
    avatar: "👑",
    bio: "La Master e creatrice del gioco! Prezzo simbolico 1 CFA per chi vuole arruolare la Mascotte ufficiale.",
    secretRules: [
      { id: "martina-benedizione", tipo: "bonus", pt: 100, desc: "BONUS AUTOMATICO IMMEDIATO: +100 pt alla conferma squadra e sblocco immediato della scheda esclusiva 'Soffiate dal Master'!" },
      { id: "martina-neutral", tipo: "neutral", pt: 0, desc: "Nessun malus o bonus specifico aggiuntivo" }
    ]
  },

  // Gratis / Esterni (0 CFA - nessun spoiler dei 20pt coraggio prima della conferma)
  {
    id: "collega-kiril",
    nome: "Kiril",
    fascia: "Gratis / Esterno",
    costoCFA: 0,
    avatar: "🛸",
    bio: "Presenza misteriosa tra i corridoi e le aule dell'accademia.",
    secretRules: [
      { id: "kiril-coraggio", tipo: "bonus", pt: 20, desc: "BONUS CORAGGIO: +20 pt immediati all'arruolamento!" },
      { id: "kiril-120min", tipo: "bonus", pt: 60, desc: "Entra in accademia e ci sta per più di 120 minuti (+60 pt ogni volta)" },
      { id: "kiril-dimentica", tipo: "malus", pt: -15, desc: "Non si ricorda o non sa di che professore si sta parlando (-15 pt ogni volta)" }
    ]
  },
  {
    id: "collega-nicole",
    nome: "Nicole",
    fascia: "Gratis / Esterno",
    costoCFA: 0,
    avatar: "🚗",
    bio: "La pendolare dell'accademia. Sempre in viaggio verso Sassari.",
    secretRules: [
      { id: "nicole-coraggio", tipo: "bonus", pt: 20, desc: "BONUS CORAGGIO: +20 pt immediati all'arruolamento!" },
      { id: "nicole-sassari", tipo: "bonus", pt: 30, desc: "Sale a Sassari (+30 pt ogni volta)" },
      { id: "nicole-neutral", tipo: "neutral", pt: 0, desc: "Nessun malus presente!" }
    ]
  }
];

// 4. REGOLAMENTO ED EVENTI
const EVENTI_CATALOGO = {
  attivita: [
    { id: "innominabile", nome: "L'Innominabile", pt: 20, desc: "Il prof spiega un argomento o software totalmente fuori programma." },
    { id: "orario-elastico", nome: "Orario Elastico", pt: 15, desc: "Il prof arriva con oltre 25 minuti di ritardo o finisce 45 minuti prima." },
    { id: "revisione-infinita", nome: "Revisione Infinita", pt: 25, desc: "Una revisione o spiegazione singola dura più di 60 minuti senza pausa." },
    { id: "ghosting", nome: "Ghosting", pt: 30, desc: "Email inviata al docente a cui non risponde entro 7 giorni lavorativi." },
    { id: "scontro-sguardi", nome: "Scontro di Sguardi", pt: 20, desc: "Tensione palpabile in aula tra un docente e uno studente durante la spiegazione." },
    { id: "addio-amici", nome: "Addio amici addio", pt: 200, desc: "Annuncio ufficiale di pensionamento." },
    { id: "ko-docenti", nome: "K.O.", pt: 250, desc: "Due docenti o più si ritrovano in una discussione particolarmente accesa tra di loro davanti agli studenti." },
    { id: "consigliere", nome: "Consigliere", pt: 100, desc: "Un docente entra a far parte del nuovo consiglio accademico." },
    { id: "direttore", nome: "Direttore", pt: 350, desc: "Un docente diventa il nuovo direttore dell'Accademia." },
    { id: "last-minute", nome: "Last minute", pt: 25, desc: "Un docente annulla la lezione meno di 10 ore prima dall'orario di inizio." }
  ],
  campus: [
    { id: "macchinetta-inghiotte", nome: "Macchinetta Demoniaca (Moneta/Chiavetta)", pt: -15, desc: "La macchinetta eroga il caffè/cibo incastrando monete o chiavette." },
    { id: "macchinetta-cibo-bloccato", nome: "Macchinetta Demoniaca (Cibo incastrato)", pt: -20, desc: "Il pacchetto di snack resta appeso al vetro della macchinetta." },
    { id: "macchinetta-salvataggio", nome: "Macchinetta Miracolo (Cibo recuperato)", pt: 20, desc: "Uno studente riesce a scuotere la macchinetta e recuperare lo snack!" },
    { id: "slang-sbagliato", nome: "Slang Sbagliato", pt: 40, desc: "Un docente usa uno slang giovanile (es. 'cringe', 'bro', 'skibidi') sbagliandolo clamorosamente." },
    { id: "meme-di-corso", nome: "Meme di Corso", pt: 50, desc: "Creazione spontanea di un meme che diventa virale nel gruppo dell'accademia." },
    { id: "errore-gruppo", nome: "Errore di Gruppo", pt: -50, desc: "Inviare per errore un messaggio goliardico o meme sul gruppo UFFICIALE della consulta o del corso!" }
  ]
};

// 5. SOFFIATE DAL MASTER (PULITE: solo avviso di aggiornamenti a breve)
const MASTER_TIPS = [
  {
    id: 1,
    titolo: "CANALE SEGRETO DEL MASTER ATTIVO",
    data: "In Aggiornamento",
    testo: "Benvenuto nel canale riservato del Master! A brevissimo verranno pubblicate qui le prime soffiate esclusive, indiscrezioni di corridoio e dritte strategiche sui docenti. Tieni d'occhio questa sezione!"
  }
];

// 5.5 CONFIGURAZIONE EVENTO ATTIVO (CALENDARIO DELL'AVVENTO 2026)
const CURRENT_EVENT = {
  id: "avvento-2026",
  type: "advent",
  active: true,
  christmasAnimations: true, // Impostare a false a gennaio per spegnere neve, luci e coriandoli natalizi
  christmasUntil: "2027-01-06", // Dopo questa data le animazioni si spengono da sole
  titolo: "Calendario dell'Avvento 2026",
  dateLabel: "1 – 24 Dicembre 2026",
  bannerText: "Speciale Dicembre · 24 caselle a sorpresa!",
  badge: "🎄 EVENTO SPECIALE",
  intro: "24 sportelli sigillati in ordine sparso come un vero calendario dell'Avvento! Il Master sblocca le caselle giorno per giorno: scopri la missione, invia le prove in Bacheca o prenota per primo la tua risposta nei Quiz Lampo!",
  gridOrder: [14, 3, 21, 8, 19, 1, 11, 24, 6, 16, 4, 22, 9, 13, 2, 18, 23, 7, 15, 10, 20, 5, 17, 12],
  days: [
    {
      day: 1,
      date: "1 Dic · Mar",
      tag: "Ritardo Master",
      icon: "⏰",
      title: "La Master è in ritardo!",
      desc: "Il Calendario doveva uscire il 1° dicembre e invece parte in ritardo: -100 pt automatici a Martina (e a chi l'ha schierata in squadra)!",
      actions: [
        { id: "d1-martina-late", label: "Martina in ritardo sul Calendario", pt: -100, target: "collega", allowedIds: ["collega-martina"], defaultSelectedIds: ["collega-martina"] }
      ]
    },
    {
      day: 2,
      date: "2 Dic · Mer",
      tag: "Lezione",
      icon: "🧣",
      title: "Codice Rosso (e Oro)",
      desc: "+60 pt a ogni docente schierato che si presenta a lezione con un dettaglio rosso, verde o dorato. +100 pt se è Gucci o Borsetta a notare/commentare un outfit!",
      actions: [
        { id: "d2-doc-festivo", label: "Docente con dettaglio rosso/verde/oro", pt: 60, target: "docente" },
        { id: "d2-gucci-borsetta", label: "Gucci o Borsetta nota l'outfit", pt: 100, target: "docente", allowedIds: ["gucci", "borsetta"] }
      ]
    },
    {
      day: 3,
      date: "3 Dic · Gio",
      tag: "Lezione",
      icon: "🎄",
      title: "Grinch vs Spirito Natalizio",
      desc: "+70 pt al docente che nomina per primo le vacanze o il Natale a lezione. -60 pt a chi invece minaccia bocciature, revisioni dure o esami sotto le feste!",
      actions: [
        { id: "d3-spirito", label: "Docente nomina Natale / vacanze", pt: 70, target: "docente" },
        { id: "d3-grinch", label: "Docente minaccia esami o bocciature", pt: -60, target: "docente" }
      ]
    },
    {
      day: 4,
      date: "4 Dic · Ven",
      tag: "Pre-Ponte",
      icon: "🧳",
      title: "Venerdì di Fuga",
      desc: "+80 pt al docente che chiude la lezione almeno 30 minuti prima per il ponte. +70 pt al collega schierato che arriva in aula già con valigia o borsone da viaggio!",
      actions: [
        { id: "d4-doc-fuga", label: "Docente chiude 30+ min prima", pt: 80, target: "docente" },
        { id: "d4-col-valigia", label: "Collega già pronto a partire con borsone", pt: 70, target: "collega" }
      ]
    },
    {
      day: 5,
      date: "5 Dic · Sab",
      tag: "Sabato",
      icon: "📸",
      title: "Sfida Foto #1: Stato Natalizio",
      desc: "Niente lezioni! Pubblica in Bacheca la foto del tuo albero/addobbo in casa (o della desolazione totale senza decorazioni): +50 pt a chi partecipa, +120 pt alla foto più bella o assurda!",
      actions: [
        { id: "d5-partecipa", label: "Partecipazione Sfida Foto", pt: 50, target: "coach" },
        { id: "d5-vincitore", label: "Foto migliore/più assurda (Master)", pt: 120, target: "coach" }
      ]
    },
    {
      day: 6,
      date: "6 Dic · Dom",
      tag: "Domenica",
      icon: "🏠",
      title: "Domenica Fuori Sede",
      desc: "+80 pt se i coinquilini (Marco/Leryn/Davi/Kiril o Erika/Moka) postano in Bacheca un pranzo o cena domenicale insieme! -50 pt al collega schierato che ammette di essersi svegliato dopo le 13:00.",
      actions: [
        { id: "d6-coinquilini-col", label: "Coinquilini a pranzo/cena insieme (Collega)", pt: 80, target: "collega", allowedIds: ["collega-marco", "collega-leryn", "collega-kiril", "collega-erika"] },
        { id: "d6-coinquilini-coach", label: "Coinquilini a pranzo/cena insieme (Allenatori)", pt: 80, target: "coach", allowedIds: ["Marco", "Leryn", "Davi", "Kiril", "Erika", "Moka"] },
        { id: "d6-dorme", label: "Collega svegliato dopo le 13:00", pt: -50, target: "collega" }
      ]
    },
    {
      day: 7,
      date: "7 Dic · Lun",
      tag: "Ponte",
      icon: "⚡",
      title: "Quiz Lampo #1: La Lore del Fanta",
      desc: "Ponte dell'Immacolata! Rispondi qui sotto più veloce di tutti alla domanda del Master sul regolamento e sulle bio dei personaggi: +120 pt al 1°, +80 pt al 2°, +50 pt al 3°!",
      quiz: {
        prompt: "Quale docente, secondo la sua bio ufficiale, riuscirebbe a paragonare 'Frankenstein' di Mary Shelley ai token dell'Intelligenza Artificiale?",
        placeholder: "Scrivi il nome esatto del docente e invia subito..."
      },
      actions: [
        { id: "d7-quiz-1", label: "1° posto Quiz Lampo #1", pt: 120, target: "coach" },
        { id: "d7-quiz-2", label: "2° posto Quiz Lampo #1", pt: 80, target: "coach" },
        { id: "d7-quiz-3", label: "3° posto Quiz Lampo #1", pt: 50, target: "coach" }
      ]
    },
    {
      day: 8,
      date: "8 Dic · Mar",
      tag: "Immacolata",
      icon: "✨",
      title: "Miracolo dell'Immacolata",
      desc: "Jolly Raro (+200 pt) se Masi o Nicole compaiono davvero a Sassari o sorprendono tutti dal vivo! +70 pt ai colleghi o allenatori che postano in Bacheca un momento festivo dell'8 dicembre.",
      actions: [
        { id: "d8-miracolo", label: "Miracolo Masi/Nicole a Sassari!", pt: 200, target: "collega", allowedIds: ["collega-masi", "collega-nicole"] },
        { id: "d8-festa-col", label: "Momento festivo dell'8 Dicembre (Collega)", pt: 70, target: "collega" },
        { id: "d8-festa-coach", label: "Momento festivo dell'8 Dicembre (Allenatori)", pt: 70, target: "coach" }
      ]
    },
    {
      day: 9,
      date: "9 Dic · Mer",
      tag: "Lezione",
      icon: "☕",
      title: "Sopravvissuti al Ponte",
      desc: "-70 pt a ogni docente schierato che annulla la lezione post-ponte o arriva con oltre 25 minuti di ritardo. +70 pt al collega schierato che si presenta puntuale alla prima ora!",
      actions: [
        { id: "d9-doc-ritardo", label: "Docente annulla o arriva 25+ min tardi", pt: -70, target: "docente" },
        { id: "d9-col-puntuale", label: "Collega puntuale alla prima ora", pt: 70, target: "collega" }
      ]
    },
    {
      day: 10,
      date: "10 Dic · Gio",
      tag: "Lezione",
      icon: "🖥️",
      title: "Cortocircuito in Laboratorio",
      desc: "+80 pt se un docente (specialmente nei laboratori tech) ha un guasto con Mac, stampanti 3D, proiettore o IA in aula! -50 pt se invece la lezione scorre senza alcun intoppo tecnico.",
      actions: [
        { id: "d10-guasto", label: "Guasto tecnico / intoppo tech a lezione", pt: 80, target: "docente" },
        { id: "d10-liscio", label: "Tutto liscio senza intoppi (sospetto)", pt: -50, target: "docente", allowedIds: ["nuvoloni", "rob-stampa", "peter", "foglio-di-carta", "il-bassista"] }
      ]
    },
    {
      day: 11,
      date: "11 Dic · Ven",
      tag: "Lezione",
      icon: "🍬",
      title: "Setta, Peluche & Convivio",
      desc: "+90 pt al docente che porta cibo/dolci o organizza un pranzo/reclutamento in aula. +70 pt se Bea sfoggia almeno 3 peluche/portachiavi sulla borsa o Mar offre un brindisi!",
      actions: [
        { id: "d11-doc-convivio", label: "Docente porta cibo/dolci o recluta", pt: 90, target: "docente" },
        { id: "d11-bea-mar", label: "Bea (peluche) o Mar (brindisi)", pt: 70, target: "collega", allowedIds: ["collega-bea", "collega-mar"] }
      ]
    },
    {
      day: 12,
      date: "12 Dic · Sab",
      tag: "Sabato",
      icon: "🕵️",
      title: "Quiz Lampo #2: Chi è in Onda?",
      desc: "Sfida del sabato! Decifra i 3 indizi del Master sul personaggio misterioso e invia la risposta qui sotto prima degli altri: +120 pt al 1°, +80 pt al 2°, +50 pt al 3°!",
      quiz: {
        prompt: "3 Indizi: 1) Costa 22 CFA. 2) Cita spesso una celebre artista sarda insieme a una serie Netflix degli anni '80. 3) Ha un legame molto stretto con la Master. Chi è?",
        placeholder: "Scrivi il nome del personaggio e premi il bottone..."
      },
      actions: [
        { id: "d12-quiz-1", label: "1° posto Quiz Lampo #2", pt: 120, target: "coach" },
        { id: "d12-quiz-2", label: "2° posto Quiz Lampo #2", pt: 80, target: "coach" },
        { id: "d12-quiz-3", label: "3° posto Quiz Lampo #2", pt: 50, target: "coach" }
      ]
    },
    {
      day: 13,
      date: "13 Dic · Dom",
      tag: "Domenica",
      icon: "⚔️",
      title: "Guerra tra Case & Pendolari",
      desc: "Sfida foto domenicale tra Casa Marco-Leryn-Davi-Kiril, Casa Erika-Moka e i restanti allenatori! La fazione con la foto più epica in Bacheca prende +120 pt a testa (+40 pt a chi partecipa)!",
      actions: [
        { id: "d13-vincente", label: "Fazione vincitrice della sfida", pt: 120, target: "coach" },
        { id: "d13-partecipa", label: "Partecipazione altre fazioni", pt: 40, target: "coach" }
      ]
    },
    {
      day: 14,
      date: "14 Dic · Lun",
      tag: "Lezione",
      icon: "🎭",
      title: "Delirio Filosofico Pre-Natalizio",
      desc: "+90 pt a ogni docente che parte in una digressione filosofica, cinematografica o musicale di oltre 10 minuti. +140 pt se cita Maria Lai, Stranger Things, Mary Shelley o un videoclip!",
      actions: [
        { id: "d14-digressione", label: "Digressione epica 10+ min", pt: 90, target: "docente" },
        { id: "d14-combo", label: "Citazione leggendaria (Lai/Shelley/MTV)", pt: 140, target: "docente", allowedIds: ["il-marito-di-martina", "ponzi-ponzi", "piton", "borsetta"] }
      ]
    },
    {
      day: 15,
      date: "15 Dic · Mar",
      tag: "Lezione",
      icon: "💔",
      title: "Revisione di Sangue (o Miracolo)",
      desc: "-90 pt al docente che boccia o distrugge un elaborato a pochi giorni da Natale. +110 pt se invece elogia pubblicamente il lavoro di uno studente!",
      actions: [
        { id: "d15-boccia", label: "Docente distrugge revisione/progetto", pt: -90, target: "docente" },
        { id: "d15-elogia", label: "Docente elogia pubblicamente", pt: 110, target: "docente" }
      ]
    },
    {
      day: 16,
      date: "16 Dic · Mer",
      tag: "Lezione",
      icon: "🍵",
      title: "Caffè Pagato o Memoria Corta",
      desc: "+70 pt al collega schierato che offre caffè o merenda in Accademia a un altro giocatore. -60 pt a chi resta vittima della macchinetta o dimentica materiale importante a casa!",
      actions: [
        { id: "d16-caffe", label: "Collega offre caffè / merenda", pt: 70, target: "collega" },
        { id: "d16-dimentica", label: "Vittima macchinetta o dimentica materiale", pt: -60, target: "collega" }
      ]
    },
    {
      day: 17,
      date: "17 Dic · Gio",
      tag: "Lezione",
      icon: "📚",
      title: "Compiti per le Feste (o Tregua)",
      desc: "+80 pt al docente che fa gli auguri alla classe e trasforma la lezione in chiacchiera libera. -90 pt a chi osa assegnare consegne o tavole per le vacanze di Natale!",
      actions: [
        { id: "d17-tregua", label: "Docente fa auguri e lezione relax", pt: 80, target: "docente" },
        { id: "d17-compiti", label: "Docente assegna compiti per Natale", pt: -90, target: "docente" }
      ]
    },
    {
      day: 18,
      date: "18 Dic · Ven",
      tag: "Ultimo Giorno",
      icon: "🔔",
      title: "Campanella di Fine Anno",
      desc: "Ultimo giorno di lezioni! +150 pt al docente che porta panettone/dolci o chiude prima il programma salutando tutti. +100 pt a ogni collega schierato presente fisicamente all'ultima giornata in Accademia!",
      actions: [
        { id: "d18-docente-dolci", label: "Docente porta dolci o chiude il programma", pt: 150, target: "docente" },
        { id: "d18-collega-presente", label: "Collega presente all'ultimo giorno in aula", pt: 100, target: "collega" }
      ]
    },
    {
      day: 19,
      date: "19 Dic · Sab",
      tag: "Partenze",
      icon: "🚂",
      title: "Esodo di Natale",
      desc: "Si scende a casa! +70 pt a chi pubblica in Bacheca la prova del proprio viaggio di ritorno (valigia esplosa, biglietto, selfie in treno/auto/nave). -60 pt a chi perde un mezzo o fa ritardo record!",
      actions: [
        { id: "d19-viaggio", label: "Prova viaggio pubblicata in Bacheca", pt: 70, target: "coach" },
        { id: "d19-ritardo-col", label: "Ritardo record o mezzo perso (Collega)", pt: -60, target: "collega" },
        { id: "d19-ritardo-coach", label: "Ritardo record o mezzo perso (Allenatore)", pt: -60, target: "coach" }
      ]
    },
    {
      day: 20,
      date: "20 Dic · Dom",
      tag: "Vacanze",
      icon: "🏆",
      title: "Quiz Lampo #3: L'Albo d'Oro 2026",
      desc: "Tutti a casa! Domanda lampo sulla nostra stagione: prenota la tua risposta qui sotto prima degli altri per prendere +120 pt (1°), +80 pt (2°) o +50 pt (3°)!",
      quiz: {
        prompt: "Quanti CFA massimi aveva a disposizione ogni allenatore per comporre la squadra a inizio stagione, e quanto costa schierare Martina come Mascotte?",
        placeholder: "Scrivi entrambi i numeri e invia al volo..."
      },
      actions: [
        { id: "d20-quiz-1", label: "1° posto Quiz Lampo #3", pt: 120, target: "coach" },
        { id: "d20-quiz-2", label: "2° posto Quiz Lampo #3", pt: 80, target: "coach" },
        { id: "d20-quiz-3", label: "3° posto Quiz Lampo #3", pt: 50, target: "coach" }
      ]
    },
    {
      day: 21,
      date: "21 Dic · Lun",
      tag: "Vacanze",
      icon: "🤣",
      title: "Sfida Meme di Natale",
      desc: "Pubblica in Bacheca un meme natalizio a tema Fanta-Accademia, docenti o sessione d'esami di gennaio: +60 pt a tutti i partecipanti, +140 pt al meme più geniale scelto dal Master!",
      actions: [
        { id: "d21-meme-partecipa", label: "Meme natalizio pubblicato", pt: 60, target: "coach" },
        { id: "d21-meme-top", label: "Miglior Meme dell'Avvento (Master)", pt: 140, target: "coach" }
      ]
    },
    {
      day: 22,
      date: "22 Dic · Mar",
      tag: "Vacanze",
      icon: "🗣️",
      title: "La Domanda dei Parenti",
      desc: "Racconta in Bacheca la frase più assurda ricevuta da un parente sull'Accademia ('Ma poi che lavoro fai?' / 'Disegni ancora?'): +80 pt alla migliore, +50 pt a chi partecipa, -50 pt a chi ha finto di studiare altro!",
      actions: [
        { id: "d22-best", label: "Testimonianza più assurda", pt: 80, target: "coach" },
        { id: "d22-partecipa", label: "Racconto pubblicato in Bacheca", pt: 50, target: "coach" },
        { id: "d22-finto", label: "Ha finto di studiare altro", pt: -50, target: "coach" }
      ]
    },
    {
      day: 23,
      date: "23 Dic · Mer",
      tag: "Antivigilia",
      icon: "🎁",
      title: "Regalo Sotto l'Albero vs Carbone",
      desc: "+100 pt a chi posta in Bacheca il regalo più creativo o assurdo preparato/ricevuto. -100 pt di Carbone del Master a chi confessa o si fa sgamare ad aver ridotto tutti i regali al 23 dicembre!",
      actions: [
        { id: "d23-regalo", label: "Regalo più creativo/assurdo", pt: 100, target: "coach" },
        { id: "d23-carbone-col", label: "Carbone: regali all'ultimo minuto (Collega)", pt: -100, target: "collega" },
        { id: "d23-carbone-coach", label: "Carbone: regali all'ultimo minuto (Allenatore)", pt: -100, target: "coach" }
      ]
    },
    {
      day: 24,
      date: "24 Dic · Gio",
      tag: "Vigilia",
      icon: "🥂",
      title: "Gran Finale della Vigilia!",
      desc: "Ultima casella! 1) Quiz Finale della Vigilia qui sotto (+250 pt 1°, +150 pt 2°, +100 pt 3°). 2) Foto brindisi/cenone/tombola in Bacheca (+100 pt a tutti, -80 pt per disastri in cucina o tombola persa clamorosamente)!",
      quiz: {
        prompt: "DOMANDA FINALE: Qual è l'unico collega del database a non avere né bonus né malus nelle sue Secret Rules ('Pace dei Sensi'), e quale docente vale ben +500 pt se esce dalla porta per sempre?",
        placeholder: "Scrivi entrambi i nomi per il Gran Finale..."
      },
      actions: [
        { id: "d24-quiz-1", label: "1° posto Quiz Vigilia", pt: 250, target: "coach" },
        { id: "d24-quiz-2", label: "2° posto Quiz Vigilia", pt: 150, target: "coach" },
        { id: "d24-quiz-3", label: "3° posto Quiz Vigilia", pt: 100, target: "coach" },
        { id: "d24-brindisi", label: "Foto Brindisi/Cenone della Vigilia", pt: 100, target: "coach" },
        { id: "d24-disastro", label: "Disastro cucina / Tombola persa male", pt: -80, target: "coach" }
      ]
    }
  ]
};

// 6. AVVISI INIZIALI
const INITIAL_NOTICES = [
  {
    id: "notice-halloween-2026",
    tipo: "ANNUNCIO MASTER",
    icona: "🎃",
    badge: "Evento Speciale",
    titolo: "Evento Halloween",
    data: "29 Ottobre 2026",
    testo: "Benvenuti giocatori nel primo evento del Fanta-Accademia! Non è stata una sorpresa ma spero vi abbia comunque fatto emozionare questo avviso, mi aspetto urletti di felicità se no ci rimango male. Tornando a noi, in quanto Evento Speciale, l'Evento Halloween ha un suo regolamento in una sezione dedicata, che vi permetterà di guadagnare (o perdere) una bella quantità di punti. Ricordatevi che è comunque un gioco, non prendetevela se cambierà completamente l'attuale classifica, pensate a divertirvi e far divertire anche gli altri. Buon Halloween!",
    actionBtn: { label: "🎃 Vai all'Evento", tab: "evento" }
  },
  {
    id: "notice-season-open",
    tipo: "ANNUNCIO MASTER",
    icona: "🏆",
    badge: "Ufficiale",
    titolo: "🎓 EDIZIONE PRIMO SEMESTRE 2026 IN CORSO!",
    data: "20 Ottobre 2026",
    testo: "Le iscrizioni sono chiuse. Tutte le squadre sono state formate. Che il gioco abbia inizio! Segui la classifica live e segnala gli eventi dalla bacheca social."
  }
];

// 7. BACHECA SOCIAL PULITA
const INITIAL_REPORTS = [];

// 8. SQUADRE PULITE (fallback — i dati reali sono su Firebase)
// NOTA: Elisa rimossa. I punteggi reali sono su Firebase (non qui).
const INITIAL_TEAMS = {
  Marco:   { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] },
  Erika:   { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] },
  Bea:     { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] },
  Davi:    { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] },
  Mar:     { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] },
  Moka:    { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] },
  Leryn:   { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] },
  Masi:    { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] },
  Kiril:   { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] },
  Nicole:  { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] },
  Martina: { confirmed: false, docenti: [], collega: null, cfaSpesi: 0, puntiBase: 0, puntiStorico: [] }
};

// 9. PALETTE DI COLORI PERSONALIZZATE PER PROFILO UTENTE (DARK THEME IMMERSIVO)
const COLOR_PALETTES = [
  {
    id: "default",
    nome: "Viola Cyber (Default)",
    emoji: "🟣",
    vars: {
      "--bg-main": "#0c0919",
      "--bg-card": "rgba(26, 20, 48, 0.82)",
      "--bg-card-hover": "rgba(38, 28, 70, 0.92)",
      "--bg-surface": "#140f28",
      "--bg-glass": "rgba(20, 15, 40, 0.75)",
      "--border-color": "rgba(139, 92, 246, 0.25)",
      "--border-glow": "rgba(168, 85, 247, 0.45)",
      "--primary": "#8b5cf6",
      "--primary-light": "#a78bfa",
      "--primary-glow": "rgba(139, 92, 246, 0.4)",
      "--accent": "#c084fc",
      "--header-bg": "rgba(12, 9, 25, 0.94)",
      "--nav-bg": "rgba(12, 9, 25, 0.96)",
      "--hero-bg": "linear-gradient(135deg, rgba(46, 26, 92, 0.85), rgba(20, 12, 44, 0.92))",
      "--builder-bg": "linear-gradient(135deg, rgba(38, 22, 78, 0.9), rgba(18, 12, 38, 0.95))",
      "--modal-bg": "linear-gradient(145deg, #1e133c, #100a22)",
      "--glow-1": "rgba(139, 92, 246, 0.22)",
      "--glow-2": "rgba(168, 85, 247, 0.16)",
      "--glow-3": "rgba(192, 132, 252, 0.08)"
    }
  },
  {
    id: "rosso",
    nome: "Rosso Passione",
    emoji: "🔴",
    vars: {
      "--bg-main": "#16070a",
      "--bg-card": "rgba(46, 16, 24, 0.82)",
      "--bg-card-hover": "rgba(64, 22, 34, 0.92)",
      "--bg-surface": "#240a12",
      "--bg-glass": "rgba(36, 12, 20, 0.75)",
      "--border-color": "rgba(239, 68, 68, 0.28)",
      "--border-glow": "rgba(244, 63, 94, 0.45)",
      "--primary": "#ef4444",
      "--primary-light": "#f87171",
      "--primary-glow": "rgba(239, 68, 68, 0.4)",
      "--accent": "#fb7185",
      "--header-bg": "rgba(22, 7, 10, 0.94)",
      "--nav-bg": "rgba(22, 7, 10, 0.96)",
      "--hero-bg": "linear-gradient(135deg, rgba(82, 18, 30, 0.85), rgba(32, 8, 14, 0.92))",
      "--builder-bg": "linear-gradient(135deg, rgba(72, 16, 28, 0.9), rgba(28, 8, 12, 0.95))",
      "--modal-bg": "linear-gradient(145deg, #360f18, #180508)",
      "--glow-1": "rgba(239, 68, 68, 0.22)",
      "--glow-2": "rgba(244, 63, 94, 0.16)",
      "--glow-3": "rgba(251, 113, 133, 0.08)"
    }
  },
  {
    id: "verde",
    nome: "Verde Campus",
    emoji: "🟢",
    vars: {
      "--bg-main": "#05140e",
      "--bg-card": "rgba(12, 38, 28, 0.82)",
      "--bg-card-hover": "rgba(18, 54, 40, 0.92)",
      "--bg-surface": "#0a2218",
      "--bg-glass": "rgba(10, 32, 24, 0.75)",
      "--border-color": "rgba(16, 185, 129, 0.28)",
      "--border-glow": "rgba(52, 211, 153, 0.45)",
      "--primary": "#10b981",
      "--primary-light": "#34d399",
      "--primary-glow": "rgba(16, 185, 129, 0.4)",
      "--accent": "#6ee7b7",
      "--header-bg": "rgba(5, 20, 14, 0.94)",
      "--nav-bg": "rgba(5, 20, 14, 0.96)",
      "--hero-bg": "linear-gradient(135deg, rgba(16, 68, 48, 0.85), rgba(8, 28, 20, 0.92))",
      "--builder-bg": "linear-gradient(135deg, rgba(14, 58, 42, 0.9), rgba(6, 24, 16, 0.95))",
      "--modal-bg": "linear-gradient(145deg, #0f3826, #04120b)",
      "--glow-1": "rgba(16, 185, 129, 0.22)",
      "--glow-2": "rgba(52, 211, 153, 0.16)",
      "--glow-3": "rgba(110, 231, 183, 0.08)"
    }
  },
  {
    id: "blu",
    nome: "Blu Oceano",
    emoji: "🔵",
    vars: {
      "--bg-main": "#061022",
      "--bg-card": "rgba(14, 32, 60, 0.82)",
      "--bg-card-hover": "rgba(20, 46, 86, 0.92)",
      "--bg-surface": "#0c1d3c",
      "--bg-glass": "rgba(12, 26, 50, 0.75)",
      "--border-color": "rgba(59, 130, 246, 0.28)",
      "--border-glow": "rgba(96, 165, 250, 0.45)",
      "--primary": "#3b82f6",
      "--primary-light": "#60a5fa",
      "--primary-glow": "rgba(59, 130, 246, 0.4)",
      "--accent": "#93c5fd",
      "--header-bg": "rgba(6, 16, 34, 0.94)",
      "--nav-bg": "rgba(6, 16, 34, 0.96)",
      "--hero-bg": "linear-gradient(135deg, rgba(22, 56, 110, 0.85), rgba(8, 22, 48, 0.92))",
      "--builder-bg": "linear-gradient(135deg, rgba(18, 48, 96, 0.9), rgba(8, 20, 42, 0.95))",
      "--modal-bg": "linear-gradient(145deg, #10264e, #050e1f)",
      "--glow-1": "rgba(59, 130, 246, 0.22)",
      "--glow-2": "rgba(96, 165, 250, 0.16)",
      "--glow-3": "rgba(147, 197, 253, 0.08)"
    }
  },
  {
    id: "oro",
    nome: "Oro Master",
    emoji: "🟡",
    vars: {
      "--bg-main": "#161005",
      "--bg-card": "rgba(44, 30, 12, 0.82)",
      "--bg-card-hover": "rgba(62, 42, 16, 0.92)",
      "--bg-surface": "#241808",
      "--bg-glass": "rgba(32, 22, 10, 0.75)",
      "--border-color": "rgba(245, 158, 11, 0.3)",
      "--border-glow": "rgba(251, 191, 36, 0.45)",
      "--primary": "#f59e0b",
      "--primary-light": "#fbbf24",
      "--primary-glow": "rgba(245, 158, 11, 0.4)",
      "--accent": "#fde047",
      "--header-bg": "rgba(22, 16, 5, 0.94)",
      "--nav-bg": "rgba(22, 16, 5, 0.96)",
      "--hero-bg": "linear-gradient(135deg, rgba(84, 56, 16, 0.85), rgba(34, 22, 8, 0.92))",
      "--builder-bg": "linear-gradient(135deg, rgba(72, 48, 14, 0.9), rgba(28, 18, 6, 0.95))",
      "--modal-bg": "linear-gradient(145deg, #3c2a0c, #160f04)",
      "--glow-1": "rgba(245, 158, 11, 0.22)",
      "--glow-2": "rgba(251, 191, 36, 0.16)",
      "--glow-3": "rgba(253, 224, 71, 0.08)"
    }
  },
  {
    id: "rosa",
    nome: "Rosa Neon",
    emoji: "🩷",
    vars: {
      "--bg-main": "#180614",
      "--bg-card": "rgba(48, 14, 40, 0.82)",
      "--bg-card-hover": "rgba(68, 20, 56, 0.92)",
      "--bg-surface": "#280a22",
      "--bg-glass": "rgba(36, 10, 30, 0.75)",
      "--border-color": "rgba(236, 72, 153, 0.28)",
      "--border-glow": "rgba(244, 114, 182, 0.45)",
      "--primary": "#ec4899",
      "--primary-light": "#f472b6",
      "--primary-glow": "rgba(236, 72, 153, 0.4)",
      "--accent": "#fbcfe8",
      "--header-bg": "rgba(24, 6, 20, 0.94)",
      "--nav-bg": "rgba(24, 6, 20, 0.96)",
      "--hero-bg": "linear-gradient(135deg, rgba(86, 20, 70, 0.85), rgba(34, 8, 28, 0.92))",
      "--builder-bg": "linear-gradient(135deg, rgba(74, 18, 60, 0.9), rgba(28, 8, 24, 0.95))",
      "--modal-bg": "linear-gradient(145deg, #3a0e30, #180514)",
      "--glow-1": "rgba(236, 72, 153, 0.22)",
      "--glow-2": "rgba(244, 114, 182, 0.16)",
      "--glow-3": "rgba(251, 207, 232, 0.08)"
    }
  }
];

// ============================================================
// EVENTI IN PIÙ, mostrati in Home sotto l'evento principale (CURRENT_EVENT).
// Un countdown mostra il titolo e il timer (giorni, ore, minuti, secondi).
// - tema: "capodanno" | "verde" | "natale" | "base"
// - countdownTo: data e ora di arrivo, ora italiana (dopo, compare fineTesto)
// - nascondiDopo: da questa data e ora il riquadro sparisce da solo (facoltativo)
// - logo: immagine del sito (facoltativa); senza logo si può usare bgLetter: "A"
// - active: false per nasconderlo subito
// ============================================================
const EXTRA_EVENTS = [
  {
    id: "capodanno-2027",
    type: "countdown",
    active: true,
    tema: "capodanno",
    titolo: "Capodanno 2027",
    sottotitolo: "Conto alla rovescia per la mezzanotte",
    countdownTo: "2027-01-01T00:00:00",
    fineTesto: "Buon 2027! 🥂",
    nascondiDopo: "2027-01-02T00:00:00"
  }
];
