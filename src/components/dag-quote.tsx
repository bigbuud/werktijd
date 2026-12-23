import { useEffect, useState } from "react";

// Eén quote per regel. Zelf toevoegen of schrappen mag gerust.
const QUOTES = `Goed begonnen is half gewonnen, en jij bent al binnen.
Vandaag hoeft niet perfect te zijn om goed te zijn.
Kleine stappen brengen je ook vooruit.
Begin waar je staat, met wat je hebt.
Een glimlach is de snelste start van de dag.
Jij maakt vandaag voor iemand het verschil.
Eerst koffie, dan wonderen.
Doe één ding tegelijk, en doe het met aandacht.
Moeilijk is niet hetzelfde als onmogelijk.
Je hoeft niet alles te weten om te beginnen.
Elke dag is een nieuw blad.
Vriendelijkheid kost niets en levert veel op.
Wat gisteren niet lukte, krijgt vandaag een nieuwe kans.
Je bent verder dan je denkt.
Vraag gerust hulp: samen gaat het lichter.
Vier ook de kleine overwinningen.
Rustig werken is ook vooruitgaan.
Je inzet wordt gezien, ook als niemand het zegt.
Een fout is een les in werkkledij.
Kies vandaag voor wat wél kan.
Adem in, schouders los, we zijn vertrokken.
Goede collega’s maken gewone dagen bijzonder.
Wie lacht, werkt lichter.
Jouw beste is vandaag genoeg.
Begin met het lastigste, de rest voelt als vakantie.
Een goed woord kan iemands hele dag dragen.
Geduld is ook een vorm van kracht.
Niet elke dag schittert, maar elke dag telt.
Je hebt al zwaardere dagen overleefd.
Maak het jezelf niet moeilijker dan nodig.
Nieuwsgierigheid opent meer deuren dan zekerheid.
Wat je aandacht geeft, groeit.
Vandaag is een mooie dag om trots te zijn.
Pauzeren is geen stilstaan.
Zeg eens dankjewel, het werkt aanstekelijk.
Grote klussen zijn kleine klussen in een lange rij.
Een rommelig begin kan een prachtig einde krijgen.
Jij bepaalt de toon van je dag.
Durf te vragen, durf te proberen.
Iemand is blij dat je er bent.
Vooruit is vooruit, ook in een slakkengangetje.
Wees zo mild voor jezelf als voor een collega.
Een opgeruimde lijst begint met één vinkje.
Energie deel je, en zo krijg je er meer.
Luisteren is soms het beste werk van de dag.
Elke expert was ooit een beginner.
Zorg voor jezelf, dan kun je er zijn voor anderen.
Goed genoeg en af wint van perfect en nooit.
Laat de zon binnen, al is het maar in je hoofd.
Verandering begint met iemand die het probeert.
Je mag trots zijn op wat vanzelf lijkt te gaan.
Samen weten we meer dan alleen.
Een kalm hoofd vindt de kortste weg.
Vandaag een beetje beter is ruim voldoende.
Humor is smeerolie voor de werkdag.
Wat je met plezier doet, voel je minder wegen.
Geef de dag een eerlijke kans.
Je talent doet meer dan je zelf merkt.
Ook een lange dag gaat stap voor stap.
Doorzetten is opnieuw beginnen, zo vaak als nodig.
Een compliment dat je denkt, mag je ook zeggen.
Fris begin: gisteren is uitgeprikt.
Kijk even terug: je hebt al veel gedaan.
Moed is soms gewoon opdagen. Gelukt!
Laat perfectie thuis en neem plezier mee.
Wie helpt, groeit zelf mee.
Een goede vraag is al half het antwoord.
Vandaag schrijf je zelf een fijn moment.
Haast zelden, aandacht altijd.
Er is altijd iets kleins om naar uit te kijken.
Je hoeft de hele trap niet te zien om te starten.
Werk met je hart, maar vergeet je rug niet.
Optimisme is een spier: train ze even.
Een team is sterk als iedereen mag zijn wie hij is.
Verwacht iets leuks, dan zie je het sneller.
Wat lastig lijkt, wordt kleiner zodra je begint.
Jouw rust werkt ook op anderen.
Fouten toegeven is straf vakmanschap.
Een nieuwe dag, nieuwe kansen, zelfde fijne jij.
Niet vergelijken: jouw tempo is ook een tempo.
Deel wat je weet, het raakt niet op.
Zelfs de drukste dag heeft een stil moment.
Begin vriendelijk, de rest volgt vaker dan je denkt.
Je kunt de wind niet kiezen, wel je zeil.
Kleine moeite, groot gebaar: breng iemand koffie.
Aan het einde van de dag telt wat je gaf.
Er bestaan geen domme vragen, wel gemiste antwoorden.
Ga ervoor, en kom op tijd terug voor de pauze.
Vandaag mag het ook gewoon leuk zijn.
Sterk zijn is ook zeggen dat het even te veel is.
Wie zaait met aandacht, oogst met plezier.
Een goede dag begint niet vanzelf, maar wel bij jou.
Je bent meer dan je takenlijst.
Ook wolken trekken voorbij.
Zet de eerste stap, de tweede komt gezelschap houden.
Plezier in het werk zit vaak in de mensen.
Maak vandaag iets een tikje mooier dan je het vond.
Geloof een beetje in jezelf, wij doen dat ook.
Fijn dat je er bent. Echt.
Vandaag is een goed moment om iets moois te beginnen.
Geluk past soms gewoon in een warme tas.
Jezelf zijn is nog altijd de beste werkkledij.
Laat los wat gisteren zwaar maakte.
Dankbaar beginnen maakt de dag ruimer.
Een goede collega is zonneschijn met een badge.
Rust in je hoofd is ook resultaat.
Lach gerust, het staat je goed.
Het hoeft niet groots om te tellen.
Neem de complimenten aan, ze zijn verdiend.
Volg je nieuwsgierigheid een straatje verder.
Niet alles is dringend, ook al roept het hard.
Nee zeggen kan ook een vriendelijk antwoord zijn.
Je hoeft het niet alleen te dragen.
Zoek het lichtpuntje, of wees het zelf.
Vandaag is geen generale repetitie, geniet mee.
Een kleine attentie blijft lang hangen.
Trek je schouders recht, je mag er zijn.
Niet elk probleem verdient je hele dag.
Wat goed gaat, mag ook besproken worden.
Vertrouw op wat je al kunt.
Gun jezelf een tweede poging.
Gun een ander er ook een.
Ergens begin je, en hier is een prima plek.
Een frisse blik begint met een diepe zucht.
Zacht voor mensen, stevig voor problemen.
Je mag groeien zonder haast.
Vreugde delen is vreugde verdubbelen.
Kijk eens op: er valt iets moois te zien.
Ook gewone dagen worden later goede herinneringen.
Zelfvertrouwen komt vaak na het doen.
Wees vandaag je eigen supporter.
Eén vriendelijke zin kan een vergadering redden.
Heldere afspraken geven rustige hoofden.
Twijfel mag mee, als ze niet aan het stuur zit.
Je hoeft niet te blinken om warmte te geven.
Elke opgeloste puzzel begon als gedoe.
Soms is de beste vooruitgang een goede nachtrust.
Maak plaats voor iets leuks tussendoor.
Een open deur nodigt uit tot goede ideeën.
Jouw manier van kijken voegt iets toe.
Wat je niet kunt veranderen, hoef je niet te sjouwen.
Begin de dag met mildheid, ze gaat lang mee.
Er is moed nodig om het eenvoudig te houden.
Samen lachen is teambuilding zonder factuur.
Vraag eens hoe het gaat, en wacht op het antwoord.
Elke dag leer je iets, ook ongemerkt.
Wees trots op het werk dat niemand ziet.
Plannen mogen wijzigen, goede zin mag blijven.
Ruimte in je agenda is ruimte in je hoofd.
Je bent niet te laat om iets nieuws te proberen.
Aandacht is het mooiste cadeau op een werkdag.
Laat een ander vandaag even schitteren.
Ook jij mag even schitteren.
Klein geluk is ook groot genoeg.
Je doet ertoe, ook op een grijze dag.
Wie rustig kijkt, ziet meer mogelijkheden.
Iets afwerken geeft vleugels.
Een nette start is mooi, een echte start is beter.
Kies je strijd, en kies ook je pauze.
Morgen dankt je voor wat je vandaag begint.
Eerlijk zijn kan heel zacht klinken.
Plezier is geen beloning achteraf, neem het onderweg.
Je ervaring is meer waard dan je beseft.
Verwelkom een nieuw idee voor je het beoordeelt.
Wie zichzelf mag zijn, doet anderen ademen.
Stil gewerkt is niet minder gewerkt.
Een tegenvaller is geen eindhalte.
Houd vast wat je blij maakt.
Niet iedereen hoeft je te snappen.
Wat je vriendelijk zegt, komt verder.
Met een beetje lef wordt de dag interessant.
Geniet van wat vanzelf goed loopt.
Heb geduld met wat nog aan het groeien is.
Jij hoeft niet iedereen tevreden te stellen.
Er mag gezongen worden, zachtjes dan.
Trakteer iemand op een oprecht compliment.
Elke inspanning legt een steentje.
Een vol hoofd wordt lichter op papier.
Werk hard, maar neem jezelf niet te ernstig.
Wees de collega die je zelf graag hebt.
Het beste moment voor een glimlach is nu.
Je kunt veel meer dan je ochtendhumeur denkt.
Vooruitkijken mag, hier zijn mag ook.
Tevreden zijn is ook een talent.
Een goede sfeer maak je met z’n allen.
Niet opgeven, wel even zitten mag.
Iets nieuws voelt eerst altijd een beetje vreemd.
Jouw kalmte is vandaag misschien iemands houvast.
Sluit gisteren af en open het raam.
Droom gerust groot en begin lekker klein.
Wat je zorgvuldig doet, blijft langer goed.
Ook omwegen brengen je ergens.
Zeg “goed gedaan”, ook tegen jezelf.
Er wacht vandaag vast een aangename verrassing.
Met humor past er meer in een dag.
Je hebt al meer geleerd dan je toen durfde hopen.
Neem tijd om te genieten van wat lukt.
Een warm welkom begint bij goeiemorgen.
De dag ligt open: maak er iets fijns van.
Vandaag mag je jezelf aangenaam verrassen.`.split("\n");

// Pseudo-willekeurig: elke werkdag een andere, zonder snelle herhaling.
function quoteVanVandaag(d = new Date()) {
  const dag = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000) + 3;
  const werkdag = Math.floor(dag / 7) * 5 + (dag % 7);
  return QUOTES[(werkdag * 127) % QUOTES.length];
}

/** Toont 6 seconden een quote telkens `run` omhoog gaat in een wolkje boven "Ongedaan maken" (na inprikken). Tik om te sluiten. */
export function DagQuote({ run }: { run: number }) {
  const [quote, setQuote] = useState<string | null>(null);

  useEffect(() => {
    if (run === 0) return;
    setQuote(quoteVanVandaag() ?? null);
    const t = setTimeout(() => setQuote(null), 6000);
    return () => clearTimeout(t);
  }, [run]);

  if (!quote) return null;
  return (
    <button
      type="button"
      onClick={() => setQuote(null)}
      className="relative ml-auto block w-fit max-w-[15rem] drop-shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-700"
    >
      {/* Bolletjes die samen met het tekstvlak een wolkje vormen */}
      <span aria-hidden className="absolute -top-3 left-6 size-10 rounded-full bg-card" />
      <span aria-hidden className="absolute -top-5 left-12 size-14 rounded-full bg-card" />
      <span aria-hidden className="absolute -top-2 right-6 size-9 rounded-full bg-card" />
      <span role="status" className="relative block rounded-[2rem] bg-card px-5 py-3 text-center font-display text-sm font-medium text-card-foreground">
        {quote}
      </span>
    </button>
  );
}
