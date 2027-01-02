import type {
  AssetType,
  RentalContractAddition,
  RentalContractSection,
  RentalContractTemplate,
  RentalContractValues,
} from "@louez/types";

/**
 * The rental terms a store in Germany starts from. A draft, not legal advice:
 * the settings page says so, and every text can be changed there. A store's
 * saved version holds its texts in full, so a change here never reaches it.
 */

const SECTIONS: ReadonlyArray<readonly [key: string, title: string, text: string]> = [
  [
    "parties",
    "Vermieter und Vertrag",
    `Vermieter ist [Firma].

Eine Anfrage im Shop ist noch kein Vertrag. Der Vertrag kommt zustande, wenn der Vermieter die Anfrage bestätigt.

Was gemietet wird, für welche Zeit und zu welchem Preis, steht am Anfang dieses Vertrags. Persönliche Absprachen zwischen Mieter und Vermieter gehen diesen Bedingungen vor.`,
  ],
  [
    "pickup",
    "Abholung und Ausweis",
    `Der Mieter zeigt bei der Abholung einen gültigen Ausweis. Der Vermieter sieht ihn an und macht keine Kopie.

Das Mindestalter beträgt [Mindestalter]. Fehlt der Ausweis oder ist der Mieter jünger, darf der Vermieter die Übergabe ablehnen.`,
  ],
  [
    "rent",
    "Miete und Kaution",
    `Die Miete beträgt [Miete gesamt], die Kaution [Kaution]. Beides wird bei der Abholung bezahlt.

Der Vermieter zahlt die Kaution direkt bei der Rückgabe zurück, nachdem beide den Mietgegenstand gemeinsam geprüft haben.

Werden Schäden festgestellt oder gibt es andere berechtigte Forderungen, zum Beispiel wegen Reinigung oder verspäteter Rückgabe, darf der Vermieter den voraussichtlich nötigen Teil bis zur Klärung einbehalten. Grund und Betrag teilt er dem Mieter mit. Den Rest zahlt er sofort zurück.`,
  ],
  [
    "handover",
    "Übergabe und Protokoll",
    `Mieter und Vermieter prüfen den Mietgegenstand bei Übergabe und Rückgabe möglichst gemeinsam. Zustand, Zubehör, Zählerstände und vorhandene Schäden werden mit Fotos in einem Protokoll festgehalten. Beide unterschreiben es.

Ist eine Seite mit einem Eintrag nicht einverstanden, wird das im Protokoll vermerkt. Beide dürfen auch später nachweisen, dass ein Eintrag nicht stimmt.`,
  ],
  [
    "use",
    "Nutzung",
    `- Der Mieter behandelt den Mietgegenstand sorgfältig und nutzt ihn nur für den vorgesehenen Zweck.
- Er beachtet die Hinweise und Anleitungen, die er bei der Übergabe erhält.
- Er sichert den Mietgegenstand gegen Diebstahl, wenn er ihn abstellt.
- Umbauten sind nicht erlaubt.
- Die Nutzung ist [Nutzungsgebiet].`,
  ],
  [
    "subletting",
    "Weitergabe an andere",
    `Der Mieter darf den Mietgegenstand nur mit Zustimmung des Vermieters an andere weitergeben oder untervermieten. Eine Nachricht, zum Beispiel per E-Mail, genügt.

Für einen gebuchten Zusatzfahrer ([Zusatzfahrer]) ist die Zustimmung schon erteilt.

Gibt der Mieter den Mietgegenstand weiter, steht er auch für Schäden ein, die diese Person verschuldet. Das gilt auch, wenn der Vermieter zugestimmt hat.`,
  ],
  [
    "defects",
    "Mängel",
    `Der Vermieter übergibt den Mietgegenstand in einem Zustand, der für die vereinbarte Nutzung geeignet ist, und sorgt dafür, dass er es während der Mietzeit bleibt.

Der Mieter meldet jeden Mangel sofort. Der Vermieter behebt ihn oder bietet einen passenden Ersatz an.

Kann der Mieter den Mietgegenstand wegen eines Mangels nicht nutzen, zahlt er für diese Zeit keine Miete. Ist die Nutzung nur eingeschränkt, sinkt die Miete angemessen. Zu viel gezahlte Miete erhält er zurück. Kleine Mängel, die die Nutzung kaum stören, ändern die Miete nicht.

Das gilt nicht, soweit der Mieter den Mangel selbst zu vertreten hat oder der Vermieter nicht helfen konnte, weil der Mangel nicht gemeldet wurde. Weitere gesetzliche Rechte des Mieters bleiben bestehen.`,
  ],
  [
    "breakdown",
    "Panne, Reifen und Reparaturen",
    `Bei einer Panne oder einem Reifenschaden nutzt der Mieter den Mietgegenstand nicht weiter, sichert ihn und ruft den Vermieter an. Reparaturen sind nur nach vorheriger Zustimmung des Vermieters erlaubt.

Erreicht der Mieter den Vermieter nicht, darf er kleine und dringende Ausgaben bis [Eigene Ausgaben bis] selbst veranlassen. Er hebt die Belege auf. Dieser Betrag begrenzt das gesetzliche Recht im letzten Absatz nicht.

Der Vermieter trägt die Kosten, wenn die Panne auf normalem Verschleiß oder einem Mangel beruht. Der Mieter trägt sie, soweit er die Panne zu vertreten hat, zum Beispiel durch Überladung.

Das gesetzliche Recht des Mieters, einen Mangel in dringenden Fällen oder bei Verzug des Vermieters selbst zu beheben, bleibt bestehen.`,
  ],
  [
    "damage",
    "Schäden",
    `Der Mieter meldet Schäden sofort. Normale Abnutzung geht nicht zu seinen Lasten.

Der Mieter ersetzt Schäden, soweit er sie zu vertreten hat. Zu ersetzen sind die nötigen Reparaturkosten. Lohnt sich eine Reparatur nicht, ist der Wert vor dem Schaden abzüglich des Restwerts zu ersetzen. Weiteren Schaden, zum Beispiel Mietausfall, weist der Vermieter nach.`,
  ],
  [
    "accident",
    "Unfall",
    `Der Mieter meldet jeden Unfall sofort.

Bei einem Unfall mit Verletzten, mit anderen Beteiligten oder mit größerem Schaden ruft der Mieter die Polizei. Er bleibt am Unfallort, macht Fotos und notiert Namen, Kennzeichen und das Aktenzeichen der Polizei.

Für Schäden am Mietgegenstand durch einen Unfall gilt der Abschnitt über Schäden.`,
  ],
  [
    "theft",
    "Diebstahl",
    `Der Mieter meldet einen Diebstahl sofort dem Vermieter und zeigt ihn sofort bei der Polizei an. Er teilt dem Vermieter Dienststelle und Aktenzeichen mit. Vorhandene Schlüssel und Papiere gibt er zurück.

Ab dem Diebstahl fällt keine weitere Miete an. Für die Zeit danach bereits gezahlte Miete wird erstattet.

Hat der Mieter den Diebstahl zu vertreten, zum Beispiel weil er den Mietgegenstand nicht gesichert hat, ersetzt er dessen Wert zum Zeitpunkt des Diebstahls. Maßgeblich ist der Zeitwert, nicht der Neupreis. Einen Mietausfall weist der Vermieter nach. Hat der Mieter den Diebstahl nicht zu vertreten, muss er keinen Ersatz leisten.

Taucht der Mietgegenstand wieder auf, wird neu abgerechnet.`,
  ],
  [
    "loss",
    "Verlust",
    `Der Mieter meldet einen Verlust sofort, auch wenn nur ein Teil oder Zubehör fehlt.

Ist der ganze Mietgegenstand verloren, fällt ab dem Verlust keine weitere Miete an. Für die Zeit danach bereits gezahlte Miete wird erstattet.

Hat der Mieter den Verlust zu vertreten, ersetzt er den Zeitwert des verlorenen Gegenstands oder Teils, nicht den Neupreis. Einen Mietausfall weist der Vermieter nach. Hat der Mieter den Verlust nicht zu vertreten, muss er keinen Ersatz leisten.

Taucht der Gegenstand wieder auf, wird neu abgerechnet.`,
  ],
  [
    "late_return",
    "Verlängerung und verspätete Rückgabe",
    `Der Mieter fragt eine Verlängerung vor dem Ende der Mietzeit an. Sie gilt erst, wenn der Vermieter sie bestätigt.

Gibt der Mieter den Mietgegenstand ohne bestätigte Verlängerung zu spät zurück, berechnet der Vermieter für jeden angefangenen Tag der Verspätung [Zuschlag je Tag] ([Tagespreis]). Der Mieter darf nachweisen, dass dem Vermieter kein oder ein wesentlich geringerer Schaden entstanden ist.

Einen höheren Schaden ersetzt der Mieter nur, wenn er die Verspätung zu vertreten hat und der Vermieter den Schaden nachweist. Der bereits berechnete Betrag wird angerechnet.`,
  ],
  [
    "return",
    "Rückgabe und Reinigung",
    `Der Mieter gibt den Mietgegenstand pünktlich, sauber und mit allem Zubehör zurück. Normale Gebrauchsspuren sind in Ordnung.

Ist der Mietgegenstand stark verschmutzt, berechnet der Vermieter für die Reinigung [Reinigungspauschale]. Der Mieter darf nachweisen, dass keine oder wesentlich geringere Kosten entstanden sind.`,
  ],
  [
    "cancellation",
    "Absage",
    `Der Mieter kann bis [Absagefrist] vor der vereinbarten Abholung kostenlos absagen. Sagt er später ab oder holt er nicht ab, berechnet der Vermieter [Kosten späte Absage] ([Tagespreis]), höchstens aber die vereinbarte Miete. Der Mieter darf nachweisen, dass dem Vermieter kein oder ein wesentlich geringerer Schaden entstanden ist.

Kann der Vermieter den Mietgegenstand nicht übergeben, zahlt der Mieter nichts und erhält bereits gezahlte Beträge zurück. Weitere gesetzliche Rechte und ein gesetzliches Widerrufsrecht bleiben bestehen.`,
  ],
  [
    "liability",
    "Haftung des Vermieters",
    `Der Vermieter haftet ohne Begrenzung bei Vorsatz und grober Fahrlässigkeit, bei Verletzung von Leben, Körper oder Gesundheit, nach dem Produkthaftungsgesetz, bei arglistig verschwiegenen Mängeln und soweit er eine Garantie übernommen hat.

Bei einfacher Fahrlässigkeit haftet er für andere Schäden nur, wenn er eine wesentliche Vertragspflicht verletzt. Das sind Pflichten, ohne die der Vertrag seinen Zweck nicht erfüllt und auf die sich der Mieter verlassen darf. Die Haftung ist dann auf den Schaden begrenzt, der bei einem solchen Vertrag typisch und vorhersehbar ist.

Das gilt auch für Personen, die für den Vermieter arbeiten. Die Rechte des Mieters bei Mängeln auf Minderung, Reparatur und Kündigung bleiben bestehen.`,
  ],
  [
    "insurance",
    "Versicherung",
    `Es besteht eine Versicherung des Vermieters. Umfang und Selbstbeteiligung richten sich nach den Bedingungen dieser Versicherung.

Versichert ist: [Versicherungsumfang].

Die Selbstbeteiligung beträgt [Selbstbeteiligung] je Schaden.

Soweit die Versicherung nicht zahlt, bleibt die Haftung des Mieters nach den Abschnitten über Schäden, Unfall, Diebstahl und Verlust bestehen.`,
  ],
  [
    "no_insurance",
    "Versicherung",
    `Schäden am Mietgegenstand sind nicht über den Vermieter versichert.`,
  ],
  [
    "privacy",
    "Datenschutz",
    `Der Vermieter verarbeitet Name, Kontaktdaten, Buchung, Zahlungen, Protokolle mit Fotos und Unterschriften, um den Vertrag abzuwickeln. Auf den Fotos soll nur der Mietgegenstand zu sehen sein.

Bei einem Unfall, Diebstahl oder Schaden gibt er nötige Angaben an die Polizei oder an beteiligte Versicherungen weiter, soweit das erlaubt ist. Alles Weitere steht in der Datenschutzerklärung im Shop.`,
  ],
];

const ADDITIONS: ReadonlyArray<readonly [key: string, title: string, text: string]> = [
  [
    "vehicles",
    "Zusatz für Fahrzeuge",
    `- Jeder Fahrer zeigt bei der Abholung seinen gültigen Führerschein im Original. Ohne ihn darf der Vermieter die Übergabe ablehnen.
- Nur der Mieter und die im Vertrag genannten Zusatzfahrer dürfen fahren. Andere Personen dürfen nur fahren, wenn der Vermieter vorher zugestimmt hat.
- Wer unter dem Einfluss von Alkohol, Drogen oder Medikamenten steht, die das Fahren beeinträchtigen, darf nicht fahren.
- Rennen, Fahrschulfahrten und die gewerbliche Beförderung von Personen sind nicht erlaubt.
- Die Fahrzeugpapiere werden mitgeführt und bei der Rückgabe wieder abgegeben.
- Das Fahrzeug wird mit derselben Tankfüllung zurückgegeben wie bei der Übergabe. Fehlenden Kraftstoff berechnet der Vermieter zum nachgewiesenen Einkaufspreis.
- Im Fahrzeug darf nicht geraucht werden.
- Die Freikilometer und der Preis für weitere Kilometer stehen in der Buchung. Abgerechnet wird nach den Kilometerständen in den Protokollen von Übergabe und Rückgabe.
- Leuchtet eine Warnleuchte auf, hält der Mieter an, sobald das sicher möglich ist, und ruft den Vermieter an. Er fährt erst weiter, wenn der Vermieter zustimmt.
- Buß- und Verwarnungsgelder sowie Gebühren, die der Mieter verursacht, zahlt der Mieter.
- Jeden Unfall meldet der Mieter sofort dem Vermieter, auch bei kleinem Schaden und ohne andere Beteiligte.`,
  ],
  [
    "trailers",
    "Zusatz für Anhänger",
    `- Der Mieter zeigt bei der Abholung einen Führerschein, der für sein Zugfahrzeug zusammen mit diesem Anhänger gilt. Ohne ihn darf der Vermieter die Übergabe ablehnen.
- Zulässige Gesamtmasse, Anhängelast und Stützlast von Anhänger und Zugfahrzeug sind einzuhalten.
- Vor jeder Fahrt prüft der Mieter Kupplung, Beleuchtung, Reifen und Ladung.
- Die Ladung ist so zu sichern, dass sie auch bei Vollbremsung oder plötzlichem Ausweichen nicht verrutscht oder herabfällt.
- Die Fahrzeugpapiere werden mitgeführt und bei der Rückgabe wieder abgegeben.
- Buß- und Verwarnungsgelder sowie Gebühren, die der Mieter verursacht, zahlt der Mieter.`,
  ],
  [
    "machines",
    "Zusatz für Maschinen und Geräte",
    `- Der Vermieter erklärt die Bedienung und gibt die Anleitung mit. Im Protokoll wird vermerkt, dass die Einweisung stattgefunden hat.
- Nur Personen, die eingewiesen sind, dürfen das Gerät bedienen. Sie tragen die Schutzausrüstung, die in der Anleitung steht.
- Bei ungewöhnlichen Geräuschen, Rauch oder Warnanzeigen schaltet der Mieter das Gerät sofort aus und ruft den Vermieter an.
- Geräte mit Motor und Tank: Der Mieter verwendet nur den angegebenen Kraftstoff und prüft vor dem Start die Füllstände. Er gibt das Gerät mit demselben Füllstand zurück wie bei der Übergabe. Fehlenden Kraftstoff berechnet der Vermieter zum nachgewiesenen Einkaufspreis.
- Geräte mit Akku: Der Mieter verwendet nur die mitgegebenen Akkus und das mitgegebene Ladegerät. Einen beschädigten Akku benutzt und lädt er nicht weiter.`,
  ],
];

/** The addition each kind of product asks for. */
const ADDITION_OF_TYPE: Partial<Record<AssetType, string>> = {
  vehicle: "vehicles",
  trailer: "trailers",
  machine: "machines",
  tool: "machines",
};

/** The additions, each with the categories that hold products of its kind. */
export const withProductCategories = (
  additions: readonly RentalContractAddition[],
  products: ReadonlyArray<{ categoryId: string; assetType: AssetType | null }>,
): RentalContractAddition[] =>
  additions.map((addition) => ({
    ...addition,
    categoryIds: [
      ...new Set(
        products
          .filter(({ assetType }) => assetType && ADDITION_OF_TYPE[assetType] === addition.key)
          .map(({ categoryId }) => categoryId),
      ),
    ],
  }));

const DEFAULT_VALUES: RentalContractValues = {
  cleaningFee: "40.00",
  minimumAge: 21,
  lateReturnDays: 1,
  freeCancellationHours: 24,
  lateCancellationDays: 1,
  abroad: "forbidden",
  ownExpenses: null,
  insuranceScope: null,
  excess: null,
};

/** The terms as a store that saved none yet sees them. Nothing is said of an insurance until it answers. */
export function defaultRentalContract(): RentalContractTemplate {
  return {
    values: { ...DEFAULT_VALUES },
    sections: SECTIONS.map(([key, title, text]): RentalContractSection => ({
      key,
      title,
      text,
      enabled: key !== "insurance" && key !== "no_insurance",
    })),
    additions: ADDITIONS.map(([key, title, text]): RentalContractAddition => ({
      key,
      title,
      text,
      enabled: true,
      categoryIds: [],
    })),
  };
}
