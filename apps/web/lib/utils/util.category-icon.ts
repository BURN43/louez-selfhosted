import { categoryIconSchema, type CategoryIcon } from "@louez/validations";

/** First match wins: "Betonsäge" is a floor saw before it is a saw. */
const ICON_BY_NAME: readonly [RegExp, CategoryIcon][] = [
  [/hänger|trailer|remorque|remolque|rimorchi/, "trailer"],
  [/bagger|baumasch|excavator|digger|pelleteuse|excavadora|escavator/, "excavator"],
  [/rüttel|stampfer|verdicht|walze|compact|plaque vibrante/, "compactor"],
  [/betonschneid|fugenschn|trennschl|beton.*säge|floor saw|concrete saw|cutter/, "saw-cutter"],
  [/bohr|drill|perceuse|taladr|trapan/, "drill"],
  [/säge|\bsaws?\b|scie|sierra/, "saw"],
  [/absperr|bauzaun|barrier|barricade/, "barricade"],
  [/leitkegel|pylon|traffic cone|verkehr/, "cone"],
  [/feuerlösch|extinguish|extincteur/, "extinguisher"],
  [/stromerzeug|stromaggregat|aggregat|generator|motor(?!r|b)|engine|groupe électrogène/, "engine"],
  [/kabel|stecker|verlänger|\bcable|\bplug/, "plug"],
  [/strom|elektr|electr|électr|power/, "lightning"],
  [/leiter|gerüst|ladder|scaffold|échelle|échafaud/, "ladder"],
  [/schrauber|schraubend|screwdriver|tournevis/, "screwdriver"],
  [/hammer|abbruch|stemm|marteau|demolition/, "hammer"],
  [/schraub|werkstatt|wrench|montage/, "wrench"],
  [/minilader|radlader|planier|raupe|dumper|bulldozer|loader/, "bulldozer"],
  [/\bkr[aä]n|hebe|bühne|crane|\blift|grue|nacelle/, "crane"],
  [/traktor|landwirt|tractor|tracteur/, "tractor"],
  [/lkw|laster|truck|camion/, "truck"],
  [/transporter|sprinter|\bbus(?:se)?\b|\bvans?\b|fourgon|utilitaire|wohnmobil/, "van"],
  [/motorrad|motorräder|motorroller|motorcycle|\bmotos?\b/, "motorcycle"],
  [/fahrr|e-?bike|\bbikes?\b|bicycle|vélo/, "bicycle"],
  [/scooter|(?<!farb)roller\b|trottinette/, "scooter"],
  [/\bboot|kajak|kanu|stand.?up|boat|kayak|canoe|bateau/, "boat"],
  [/\bautos?\b|pkw|\bcars?\b|voiture/, "car"],
  [/waschmasch|trockner|washing|lave-linge/, "washing-machine"],
  [/reinig|staubsaug|kehr|hochdruck|clean|vacuum|nettoy/, "broom"],
  [/pumpe|wasser|pump|water|\beau\b/, "drop"],
  [/kamin|feuer|grill|fire|barbecue|\bbbq/, "fire"],
  [/heiz|heater|heating|chauff/, "heater"],
  [/klima|kühl|cool|fridge|froid|schnee|\bski/, "snowflake"],
  [/lüfter|ventilat|gebläse|\bfans?\b/, "fan"],
  [/mal(?:er|en)|farb|tapez|paint|peinture/, "paint-roller"],
  [/schaufel|spaten|erdarb|shovel/, "shovel"],
  [/\baxt|holzspalt|spalter|\baxe/, "axe"],
  [/baum|häcksl|\btrees?\b|arbre/, "tree"],
  [/garten|rasen|mäh|hecke|vertikut|garden|lawn|mower|jardin|tondeuse/, "plant"],
  [/zelt|pavillon|camping|\btents?\b|tente|barnum/, "tent"],
  [/stuhl|stühle|\bbänke|chair|chaise/, "chair"],
  [/sofa|lounge|möbel|couch|furniture|mobilier/, "couch"],
  [/tisch(?!ler)|\btables?\b/, "table"],
  [/zapf|bier|getränk|\bbar\b|beer|drink|boisson/, "beer"],
  [/küche|geschirr|gastro|koch|kitchen|catering|cuisine|vaisselle/, "cooking-pot"],
  [/mikro|karaoke|micro/, "microphone"],
  [/lautsprech|\bton|musik|audio|sound|speaker|\bson\b|sono/, "speaker"],
  [/beamer|leinwand|project|projet/, "projector"],
  [/fernseh|monitor|bildschirm|\btv\b|television/, "television"],
  [/drohne|drone/, "drone"],
  [/kamera|foto|camera|photo/, "camera"],
  [/licht|lampe|leucht|strahler|light|éclairage/, "lightbulb"],
  [/hüpfburg|ballon|balloon/, "balloon"],
  [/party|feier|hochzeit|event|deko|fête|wedding|mariage/, "confetti"],
  [/spiel|\btoys?\b|\bgames?\b|jouet|\bjeux/, "toys"],
  [/baby|kinder|child|enfant|bébé/, "baby"],
  [/sport|fitness/, "barbell"],
  [/schutz|sicherheit|arbeitskl|safety|sécurité/, "helmet"],
  [/umzug|karton|lager|moving|déménag/, "package"],
  [/akku|batter/, "battery"],
];

/** The drawing a category's name suggests; a toolbox when nothing matches. */
export const suggestCategoryIcon = (name: string): CategoryIcon => {
  const normalized = name.normalize("NFC").toLowerCase();
  return ICON_BY_NAME.find(([pattern]) => pattern.test(normalized))?.[1] ?? "toolbox";
};

/** The drawing the store picked, or the one the name suggests. */
export const resolveCategoryIcon = (category: {
  name: string;
  icon?: string | null;
}): CategoryIcon =>
  categoryIconSchema.safeParse(category.icon).data ?? suggestCategoryIcon(category.name);
