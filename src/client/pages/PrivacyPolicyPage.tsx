import React from "react";
import { Link, useNavigate } from "react-router";
import { ArrowLeft, ShieldCheck, AlertTriangle, CheckCircle2 } from "lucide-react";
import { PRIVACY_POLICY_UPDATED_AT, PRIVACY_POLICY_VERSION } from "../../shared/types";

const TOC_ITEMS = [
  { id: "ruoli", label: "1. Chi tratta i dati (Titolare e Responsabile)" },
  { id: "dati-raccolti", label: "2. Quali dati raccogliamo" },
  { id: "modalita", label: "3. Come raccogliamo i dati" },
  { id: "finalita-basi", label: "4. Finalità e basi giuridiche (GDPR)" },
  { id: "ai-nina", label: "5. Assistente AI (EU AI Act & Art. 22)" },
  { id: "subresponsabili", label: "6. Condivisione e Sub-Responsabili" },
  { id: "trasferimenti", label: "7. Trasferimenti extra-SEE" },
  { id: "retention", label: "8. Tempi di conservazione e cancellazione" },
  { id: "diritti", label: "9. Diritti dell'interessata (Art. 15–22)" },
  { id: "cookie", label: "10. Cookie e sessioni" },
  { id: "sicurezza", label: "11. Misure di sicurezza e Data Breach" },
  { id: "minori", label: "12. Tutela dei minori" },
  { id: "modifiche", label: "13. Modifiche alla policy" },
  { id: "contatti", label: "14. Contatti e note legali" },
];

export default function PrivacyPolicyPage() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-canvas py-8 px-4">
      <div className="max-w-2xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/"))}
            className="min-h-11 min-w-11 inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-primary"
          >
            <ArrowLeft className="w-4 h-4" />
            Torna indietro
          </button>
          <Link to="/" className="text-xs font-semibold text-primary hover:underline">
            Aesthetic-Book
          </Link>
        </div>

        <article className="space-y-7 text-[15px] text-ink leading-relaxed [&_p]:text-pretty [&_li]:text-pretty [&_section>p]:max-w-[54ch] [&_section_li]:max-w-[54ch] [&_div.text-xs.text-warning>div]:max-w-[50ch] [&_p.text-xs]:max-w-[50ch]">
          <header className="border-b border-line pb-5 space-y-2.5">
            <div className="inline-flex items-center gap-2 rounded-full bg-blush px-3 py-1 text-xs font-semibold text-primary">
              <ShieldCheck className="w-4 h-4" />
              Informativa sul Trattamento dei Dati Personali (GDPR & EU AI Act)
            </div>
            <h1 className="font-display text-2xl font-semibold text-ink">
              Privacy Policy di Aesthetic-Book
            </h1>
            <p className="text-xs text-muted">
              Versione {PRIVACY_POLICY_VERSION} · Ultimo aggiornamento: {PRIVACY_POLICY_UPDATED_AT} ·
              Regolamento (UE) 2016/679 (GDPR), D.Lgs. 196/2003 (Codice Privacy) e Regolamento (UE)
              2024/1689 (EU AI Act)
            </p>
          </header>

          {/* Part 1: Executive Summary */}
          <section className="rounded-card bg-blush border border-nude p-4 sm:p-5 space-y-3">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-primary-strong">
              <CheckCircle2 className="w-4 h-4 text-primary" />
              In sintesi (riepilogo rapido)
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs text-ink">
              <div>
                <p className="font-semibold text-ink">Cos'è Aesthetic-Book</p>
                <p>
                  Gestionale web/PWA per professioniste beauty (lashmaker, onicotecniche, centri
                  estetici) che include <strong>Aesthetic Planner</strong>, il sistema integrato di
                  agenda, promemoria anti-buca WhatsApp, schede tecniche e assistente AI sui
                  messaggi Instagram.
                </p>
              </div>
              <div>
                <p className="font-semibold text-ink">Dati raccolti</p>
                <p>
                  Nome, telefono/WhatsApp, account Instagram, appuntamenti, note tecniche. Solo con
                  consenso esplicito separato: allergie/sensibilità (Art. 9) e foto prima/dopo.
                </p>
              </div>
              <div>
                <p className="font-semibold text-ink">Dove stanno i dati & conservazione</p>
                <p>
                  Database e archivio foto in <strong>infrastruttura UE (Cloudflare)</strong>.
                  Conservazione automatica: max 24 mesi dall'ultima attività della cliente (chat
                  simulatore 30 gg; log messaggi 12 mesi).
                </p>
              </div>
              <div>
                <p className="font-semibold text-ink">I tuoi diritti & zero tracking</p>
                <p>
                  Accesso, esportazione JSON, rettifica, limitazione, revoca promemoria con 1 tap,
                  cancellazione immediata (Art. 17). Nessun cookie pubblicitario, nessuna vendita di
                  dati.
                </p>
              </div>
            </div>
          </section>

          {/* Indice navigabile */}
          <nav className="rounded-card bg-canvas border border-line p-4 space-y-2">
            <p className="text-xs font-bold text-ink uppercase">Indice della Policy</p>
            <ul className="grid sm:grid-cols-2 gap-1 text-xs">
              {TOC_ITEMS.map((item) => (
                <li key={item.id}>
                  <a href={`#${item.id}`} className="text-primary hover:underline">
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* 1. Ruoli Privacy */}
          <section id="ruoli" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              1. Chi tratta i dati: Titolare e Responsabile del Trattamento
            </h2>
            <p>
              <strong>Aesthetic-Book</strong> (che opera anche il sistema integrato di agenda e
              promemoria WhatsApp <strong>Aesthetic Planner</strong>) è una piattaforma B2B dedicata
              alle professioniste del settore beauty. La distinzione dei ruoli ai sensi del GDPR è
              fondamentale:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Per i dati delle clienti finali</strong> (prenotazioni, numero WhatsApp,
                profilo Instagram, schede tecniche, allergie e foto prima/dopo): il{" "}
                <strong>Titolare del trattamento</strong> è il singolo studio o la professionista
                presso cui prenoti il trattamento. Aesthetic-Book agisce esclusivamente come{" "}
                <strong>Responsabile del trattamento</strong> (art. 28 GDPR) su istruzione dello
                studio, con isolamento logico rigoroso per singolo studio.
              </li>
              <li>
                <strong>Per i dati dell'account delle professioniste</strong> (email, password
                cifrata/hashed, impostazioni studio, sottoscrizione notifiche push): Aesthetic-Book
                opera come <strong>Titolare del trattamento</strong> per erogare il servizio
                software.
              </li>
            </ul>
            <div className="text-xs text-warning bg-warning-bg rounded-card p-3 border border-warning/30 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-warning" />
              <div>
                <strong>Nota fase pilota (Revisione legale pre-lancio commerciale):</strong>{" "}
                Aesthetic-Book è attualmente in fase pilota gratuita nello studio di Sassuolo (MO).
                Prima dell'apertura commerciale degli abbonamenti saranno inseriti in questa sezione
                ragione sociale, Partita IVA, sede legale, email dedicata{" "}
                <code>privacy@...</code> e Data Processing Agreement (DPA Art. 28) sottoscrivibile
                dalle professioniste.
              </div>
            </div>
          </section>

          {/* 2. Dati raccolti */}
          <section id="dati-raccolti" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">2. Quali dati raccogliamo</h2>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Dati identificativi e di contatto della cliente:</strong> nome e cognome,
                numero di telefono/WhatsApp in formato internazionale e identificativo Instagram
                scoped (solo quando scrivi in DM allo studio).
              </li>
              <li>
                <strong>Dati di prenotazione:</strong> trattamento scelto, data, orario, stato
                (prenotato, confermato, spostato, disdetto), eventuali note spontanee e storico
                appuntamenti/assenze (<em>no-show</em>).
              </li>
              <li>
                <strong>Indirizzo dello studio (tutela riservatezza):</strong> l'indirizzo fisico
                esatto e le indicazioni di accesso (citofono/parcheggio) vengono mostrati alla
                cliente solo dopo la conferma dell'appuntamento.
              </li>
              <li>
                <strong>
                  Categorie particolari di dati — Salute e Immagini (Art. 9 GDPR):
                </strong>{" "}
                eventuali note su allergie o sensibilità (es. colle per ciglia, lattice) e foto
                tecniche prima/dopo vengono raccolte e salvate dalla professionista{" "}
                <strong>solo previo consenso esplicito dedicato</strong> (mai pre-attivato alla
                prenotazione online) e archiviate in spazio privato UE non accessibile da link
                pubblici.
              </li>
              <li>
                <strong>Dati delle professioniste (account Studio):</strong> email di accesso, hash
                crittografico della password (PBKDF2-SHA256 con salt casuale), nome studio, orari,
                listino prezzi, eventuale numero WhatsApp per alert disdette ed endpoint Web Push.
              </li>
              <li>
                <strong>Metadati tecnici e registro consensi:</strong> versione della policy
                accettata, timestamp del consenso, stringa User-Agent troncata e hash SHA-256
                dell'indirizzo IP preventivamente anonimizzato (ultimo ottetto IPv4 azzerato /
                ultimi 80 bit IPv6 mascherati). Nessun indirizzo IP in chiaro viene salvato nel
                registro consensi.
              </li>
            </ul>
          </section>

          {/* 3. Come raccogliamo */}
          <section id="modalita" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">3. Come raccogliamo i dati</h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Direttamente da te:</strong> quando compili il modulo pubblico di
                prenotazione (<code>/b/:slug</code>), gestisci l'appuntamento (<code>/m/:token</code>
                ), ti registri come studio o aggiorni una scheda cliente.
              </li>
              <li>
                <strong>Tramite i canali di messaggistica integrati:</strong> quando invii un
                messaggio diretto Instagram (Instagram Messaging API) o premi un pulsante di risposta
                rapida su un promemoria WhatsApp (WhatsApp Cloud API).
              </li>
              <li>
                <strong>Automaticamente dal browser (solo dati essenziali):</strong> il cookie
                tecnico di sessione <code>ab_session</code> esclusivamente per le professioniste
                autenticate.
              </li>
            </ul>
          </section>

          {/* 4. Finalità e basi giuridiche */}
          <section id="finalita-basi" className="space-y-3 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              4. Finalità del trattamento e Basi Giuridiche (Art. 6 e Art. 9 GDPR)
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-line rounded-card overflow-hidden">
                <thead>
                  <tr className="bg-neutral-bg text-ink text-left">
                    <th className="p-2.5 border border-line">Finalità specifica</th>
                    <th className="p-2.5 border border-line">Base giuridica</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-2.5 border border-line">
                      Gestione prenotazione, calendario, spostamenti, disdette e rilascio indirizzo
                      post-conferma
                    </td>
                    <td className="p-2.5 border border-line">
                      Esecuzione di contratto / misure precontrattuali (<strong>Art. 6.1.b GDPR</strong>)
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 border border-line">
                      Invio promemoria automatico anti-buca su WhatsApp 24 ore prima
                    </td>
                    <td className="p-2.5 border border-line">
                      Consenso esplicito separato e revocabile in 1 tap (<strong>Art. 6.1.a GDPR</strong>)
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 border border-line">
                      Annotazione allergie/sensibilità oculari o cutanee in scheda tecnica
                    </td>
                    <td className="p-2.5 border border-line">
                      Consenso esplicito dedicato per dati relativi alla salute (
                      <strong>Art. 9.2.a GDPR</strong>)
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 border border-line">
                      Archiviazione privata foto tecniche prima/dopo trattamento
                    </td>
                    <td className="p-2.5 border border-line">
                      Consenso esplicito dedicato (<strong>Art. 6.1.a GDPR</strong>)
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 border border-line">
                      Erogazione account professionista, sicurezza multi-tenant e prevenzione abusi
                    </td>
                    <td className="p-2.5 border border-line">
                      Contratto (<strong>Art. 6.1.b</strong>) e Legittimo interesse alla sicurezza (
                      <strong>Art. 6.1.f</strong>)
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2.5 border border-line">
                      Prova dei consensi rilasciati e gestione richieste diritti GDPR
                    </td>
                    <td className="p-2.5 border border-line">
                      Obbligo legale (<strong>Art. 6.1.c</strong> e <strong>Art. 7 GDPR</strong>)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 5. AI & EU AI Act */}
          <section id="ai-nina" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              5. Assistente Digitale AI (Art. 50 EU AI Act & Art. 22 GDPR)
            </h2>
            <p>
              Alcuni studi utilizzano l'assistente digitale AI integrata (es. <em>Nina</em>) per
              rispondere rapidamente su listino prezzi, orari liberi e fissare appuntamenti.
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Trasparenza obbligatoria:</strong> l'assistente dichiara chiaramente fin dal
                primo messaggio di essere un'assistente digitale AI dello studio e non simula mai di
                essere la titolare umana.
              </li>
              <li>
                <strong>Nessun parere medico e blocco immediato:</strong> in caso di segnalazione di
                sintomi fisici (es. rossore, bruciore, gonfiore, allergie) o reclami, un filtro di
                sicurezza deterministico interrompe immediatamente l'AI prima ancora dell'invio al
                modello linguistico, invia una risposta neutra e notifica la titolare umana.
              </li>
              <li>
                <strong>Nessuna decisione automatizzata con effetti giuridici (Art. 22 GDPR):</strong>{" "}
                l'AI non rifiuta servizi né effettua profilazione automatizzata; puoi chiedere in
                qualsiasi momento di parlare con la titolare dello studio e la professionista può
                mettere in pausa l'AI con un clic.
              </li>
              <li>
                <strong>Esclusione addestramento modelli:</strong> i messaggi elaborati tramite API
                non vengono utilizzati per addestrare modelli AI pubblici.
              </li>
            </ul>
          </section>

          {/* 6. Sub-responsabili */}
          <section id="subresponsabili" className="space-y-3 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              6. Condivisione dei dati, Sub-Responsabili e Divieto di Vendita
            </h2>
            <p>
              <strong>Aesthetic-Book non vende, non cede e non affitta mai</strong> dati personali
              a terzi né li condivide con reti pubblicitarie. I dati vengono trattati solo dai
              seguenti fornitori tecnici strettamente necessari:
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-line">
                <thead>
                  <tr className="bg-neutral-bg text-ink text-left">
                    <th className="p-2 border border-line">Fornitore</th>
                    <th className="p-2 border border-line">Servizio</th>
                    <th className="p-2 border border-line">Localizzazione</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-2 border border-line font-medium">Cloudflare, Inc.</td>
                    <td className="p-2 border border-line">
                      Hosting Worker/PWA, Database D1 e Storage Foto R2
                    </td>
                    <td className="p-2 border border-line">
                      Database D1 e Bucket R2 vincolati a giurisdizione <strong>UE</strong>
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 border border-line font-medium">
                      Meta Platforms Ireland Ltd.
                    </td>
                    <td className="p-2 border border-line">
                      WhatsApp Cloud API (promemoria) e Instagram Messaging API (DM entro 24h)
                    </td>
                    <td className="p-2 border border-line">UE / USA (DPF & SCC)</td>
                  </tr>
                  <tr>
                    <td className="p-2 border border-line font-medium">
                      Google LLC / Google Ireland (Gemini API)
                    </td>
                    <td className="p-2 border border-line">
                      Elaborazione testo chat AI (solo studi che attivano l'assistente)
                    </td>
                    <td className="p-2 border border-line">UE / USA (DPF & SCC)</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 7. Trasferimenti extra-SEE */}
          <section id="trasferimenti" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              7. Trasferimenti internazionali di dati (Extra-SEE)
            </h2>
            <p>
              I dati applicativi principali (D1 e foto R2) risiedono su infrastruttura vincolata
              all'Unione Europea. L'eventuale instradamento tramite API di Meta o Google verso
              server negli Stati Uniti avviene sulla base dell'
              <strong>EU-U.S. Data Privacy Framework (DPF)</strong> o delle{" "}
              <strong>Clausole Contrattuali Standard (SCC)</strong> approvate dalla Commissione
              Europea ai sensi dell'art. 46 GDPR.
            </p>
          </section>

          {/* 8. Retention */}
          <section id="retention" className="space-y-3 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              8. Tempi di conservazione e cancellazione automatica
            </h2>
            <p>
              Applichiamo il principio di limitazione della conservazione (Art. 5.1.e GDPR) con
              pulizia automatica periodica:
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-line">
                <thead>
                  <tr className="bg-neutral-bg text-ink text-left">
                    <th className="p-2 border border-line">Categoria di dato</th>
                    <th className="p-2 border border-line">Periodo massimo</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-2 border border-line">
                      Scheda cliente, appuntamenti, allergie e foto tecniche
                    </td>
                    <td className="p-2 border border-line">
                      <strong>24 mesi</strong> dall'ultima prenotazione o aggiornamento scheda, poi
                      cancellazione automatica (inclusi file R2)
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 border border-line">Messaggi chat Instagram / AI</td>
                    <td className="p-2 border border-line">
                      <strong>12 mesi</strong> dalla ricezione (conversazioni test simulatore:{" "}
                      <strong>30 giorni</strong>)
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 border border-line">Sessioni di accesso studio</td>
                    <td className="p-2 border border-line">
                      <strong>30 giorni</strong> o fino al logout
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 border border-line">
                      Richieste in Lista d'attesa Beta Privata
                    </td>
                    <td className="p-2 border border-line">
                      <strong>12 mesi</strong> dall'invio della richiesta, poi cancellazione
                      automatica (salva cancellazione anticipata Art. 17)
                    </td>
                  </tr>
                  <tr>
                    <td className="p-2 border border-line">
                      Account Studio ed entrate/uscite personali
                    </td>
                    <td className="p-2 border border-line">
                      Per la durata dell'account; cancellazione immediata su richiesta dalle
                      Impostazioni Studio
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 9. Diritti */}
          <section id="diritti" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              9. Diritti dell'interessata (Art. 15–22 GDPR)
            </h2>
            <p>Puoi esercitare in qualsiasi momento i seguenti diritti:</p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Accesso e Portabilità (Art. 15 e 20):</strong> ottenere conferma e copia
                strutturata in formato leggibile da dispositivo automatico (JSON) dei tuoi dati.
              </li>
              <li>
                <strong>Rettifica (Art. 16):</strong> chiedere l'aggiornamento o la correzione di
                dati inesatti.
              </li>
              <li>
                <strong>Cancellazione / Oblio (Art. 17):</strong> ottenere l'eliminazione completa
                di scheda, appuntamenti, chat e foto dall'archivio D1 e dallo storage R2.
              </li>
              <li>
                <strong>Limitazione del trattamento (Art. 18):</strong> sospendere i trattamenti
                non essenziali (inclusi promemoria automatici e risposte AI).
              </li>
              <li>
                <strong>Opposizione e Revoca del consenso (Art. 7.3 e 21):</strong> puoi
                disattivare o riattivare i promemoria WhatsApp in autonomia con un clic dal link di
                gestione del tuo appuntamento (<code>/m/:token</code>) o scrivendo allo studio.
              </li>
              <li>
                <strong>Reclamo all'Autorità di Controllo (Art. 77):</strong> hai sempre il diritto
                di proporre reclamo al <strong>Garante per la protezione dei dati personali</strong>{" "}
                (<code>www.garanteprivacy.it</code>).
              </li>
            </ul>
            <p className="text-xs text-muted">
              Le richieste relative ai dati di una cliente finale vanno indirizzate allo studio
              presso cui hai prenotato; le professioniste possono esportare o eliminare il proprio
              account autonomamente dalla scheda <em>Studio</em> entro pochi secondi (termine massimo
              legale di risposta alle richieste: 30 giorni).
            </p>
          </section>

          {/* 10. Cookie */}
          <section id="cookie" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              10. Cookie e tecnologie di tracciamento
            </h2>
            <p>
              Le pagine pubbliche dedicate alle clienti (prenotazione <code>/b/:slug</code>, gestione
              appuntamento <code>/m/:token</code> e questa Privacy Policy) <strong>non</strong>{" "}
              impostano cookie di profilazione, analytics di terze parti o pixel pubblicitari.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse border border-line">
                <thead>
                  <tr className="bg-neutral-bg text-ink text-left">
                    <th className="p-2 border border-line">Nome</th>
                    <th className="p-2 border border-line">Tipologia</th>
                    <th className="p-2 border border-line">Finalità e Durata</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="p-2 border border-line font-mono">ab_session</td>
                    <td className="p-2 border border-line">Tecnico essenziale (HttpOnly)</td>
                    <td className="p-2 border border-line">
                      Mantiene l'accesso autenticato della professionista (SameSite=Lax, Secure,
                      durata 30 giorni)
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {/* 11. Sicurezza */}
          <section id="sicurezza" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              11. Misure di sicurezza (Art. 32 GDPR) e gestione violazioni
            </h2>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                Cifratura in transito tramite HTTPS/TLS e header di sicurezza (HSTS,{" "}
                <code>Referrer-Policy: no-referrer</code>, <code>X-Frame-Options: DENY</code>,{" "}
                <code>X-Content-Type-Options: nosniff</code>).
              </li>
              <li>
                Password protette con PBKDF2-SHA256 (100.000 iterazioni + salt univoco per utente)
                e lunghezza minima di 12 caratteri.
              </li>
              <li>
                Isolamento logico multi-tenant su ogni query lato server e controllo firme HMAC-SHA256
                sui webhook Meta.
              </li>
              <li>
                In caso di violazione dei dati personali (<em>data breach</em>), l'evento viene
                registrato e notificato al Garante Privacy entro 72 ore e alle interessate senza
                ingiustificato ritardo se comporta un rischio elevato (Art. 33–34 GDPR). Nessun
                sistema informatico può comunque garantire una sicurezza assoluta al 100%.
              </li>
            </ul>
          </section>

          {/* 12. Minori */}
          <section id="minori" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">12. Tutela dei minori</h2>
            <p>
              I servizi di prenotazione e la piattaforma Aesthetic-Book non sono rivolti a minori di{" "}
              <strong>14 anni</strong> (soglia di consenso digitale in Italia ai sensi dell'art.
              2-quinquies del Codice Privacy; art. 8 GDPR). Per trattamenti estetici su clienti
              minorenni è responsabilità dello studio acquisire l'autorizzazione di chi esercita la
              responsabilità genitoriale.
            </p>
          </section>

          {/* 13. Modifiche */}
          <section id="modifiche" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              13. Modifiche alla presente Privacy Policy
            </h2>
            <p>
              In caso di modifiche sostanziali, la nuova versione sarà pubblicata su questa pagina
              con numero di versione e data aggiornati e comunicata alle professioniste con un
              preavviso di almeno <strong>30 giorni</strong> (tramite avviso in app o email),
              consentendo l'esportazione o l'eliminazione dell'account prima dell'entrata in vigore.
            </p>
          </section>

          {/* 14. Contatti e Disclaimer */}
          <section id="contatti" className="space-y-2 scroll-mt-6">
            <h2 className="text-base font-bold text-ink">
              14. Contatti, Legge Applicabile e Disclaimer
            </h2>
            <p>
              La presente informativa è regolata dalla legge italiana e dal Regolamento (UE)
              2016/679. Per richieste informative sulla piattaforma, sulla lista d&apos;attesa o per
              l&apos;esercizio dei diritti privacy puoi scrivere a{" "}
              <a href="mailto:info@aesthetic-book.com" className="text-primary underline font-medium">
                info@aesthetic-book.com
              </a>
              . Le clienti finali possono rivolgersi direttamente al proprio studio di riferimento,
              mentre le professioniste possono inoltre utilizzare gli strumenti di
              esportazione/cancellazione presenti nella sezione <em>Studio</em>.
            </p>
            <p className="text-xs text-muted bg-canvas rounded-card p-3 border border-line">
              <strong>Disclaimer informativo:</strong> questo documento descrive fedelmente le
              pratiche tecniche implementate nella piattaforma in fase pilota ed è predisposto per
              scopi informativi; prima del lancio commerciale pubblico è prevista la revisione finale
              da parte di un consulente legale specializzato in diritto della privacy.
            </p>
          </section>
        </article>
      </div>
    </div>
  );
}
