/**
 * Shared flight checkout model for the storefront.
 *
 * Benzy prices a selection with SmartPricer → GetSPricer. A round trip is one
 * priced "leg" whose response holds two Trips (onward, return). Domestic
 * multi-city is booked as several independent one-way legs, each priced and
 * held separately. Every page from the fare popup to payment works from this
 * checkout, so the journeys can be shown as the same tabs everywhere.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Json = Record<string, any>;
export type TripType = "one-way" | "round-trip" | "multi-city";
export type PaxCounts = { adults: number; children: number; infants: number };

export type CheckoutLeg = {
  /** Search TUI the selection came from. */
  searchTui: string;
  /** SmartPricer TUI; SSR and SeatLayout are requested with it. */
  smartTui: string;
  /** GetSPricer TUI; CreateItinerary must use it. */
  pricingTui: string;
  source: "LV" | "SF";
  /** Live GetSPricer response. */
  data: Json;
  /** Set when GetSPricer answered 1500 (fare changed). */
  fareChangeMessage?: string;
  /** WebSettings feature lists (called with the search TUI right after ExpressSearch). */
  webSettings?: WebSettings;
};

/**
 * The 19 WebSettings fields that change the booking flow (Benzy WebSettings
 * documentation). Show<Feature>Dom/Int: airlines for which the feature is
 * offered on domestic / international journeys.
 */
export const WEB_SETTING_KEYS = [
  "ShowSSRDom", "ShowSSRInt", "ShowBaggageDom", "ShowBaggageInt", "ShowBaggageOutFirstDom", "ShowBaggageOutFirstInt",
  "ShowMealsDom", "ShowMealsInt", "ShowPriorityCheckinDom", "ShowPriorityCheckinInt", "ShowSeatLayoutDom", "ShowSeatLayoutInt",
  "ShowSportsDom", "ShowSportsInt", "ShowFastForwardDom", "ShowFastForwardInt",
  "GSTMandatoryMACFCTYPE", "FareMaskingEnabledProviders", "ZeroAmountPurchaseSSR",
  // Not in the field table but returned by WebSettings: "true" lets infants buy extra baggage.
  "EnableInfantBaggage",
] as const;
export type WebSettings = Partial<Record<(typeof WEB_SETTING_KEYS)[number], string>>;

/** Keeps only the booking-flow settings. Benzy repeats some keys; their airline lists are combined. */
export function pickWebSettings(response: Json | null | undefined): WebSettings | undefined {
  const settings = Array.isArray(response?.Settings) ? response.Settings as Json[] : null;
  if (!settings) return undefined;
  const picked: WebSettings = {};
  settings.forEach((item) => {
    const key = text(item?.Key) as (typeof WEB_SETTING_KEYS)[number];
    if (!(WEB_SETTING_KEYS as readonly string[]).includes(key)) return;
    picked[key] = [picked[key], text(item.Value)].filter(Boolean).join(",");
  });
  return picked;
}

export type SupplierFeatures = {
  /** SSR API may be called (any SSR type enabled). */
  ssr: boolean;
  /** SSR Type 1 */ meals: boolean;
  /** SSR Type 2 */ baggage: boolean;
  /** SSR Type 3 */ sports: boolean;
  /** SSR Type 7 (priority baggage / BaggageOutFirst) */ baggageOutFirst: boolean;
  /** SSR Type 8 */ priorityCheckin: boolean;
  /** SSR Type 24 */ fastForward: boolean;
  /** SeatLayout API may be called (SSR Type 9). */ seats: boolean;
  /** Zero-charge SSRs must be sent in CreateItinerary (ZeroAmountPurchaseSSR). */ zeroAmountSsr: boolean;
  /** GST details are mandatory in CreateItinerary ContactInfo (GSTMandatoryMACFCTYPE = MAC|FCType). */ gstMandatory: boolean;
  /** The provider allows EnableFareMasking in CreateItinerary. */ fareMasking: boolean;
  /** EnableInfantBaggage: infants may buy extra baggage (never seats or meals). */ infantBaggage: boolean;
};
const ALL_FEATURES: SupplierFeatures = { ssr: true, meals: true, baggage: true, sports: true, baggageOutFirst: true, priorityCheckin: true, fastForward: true, seats: true, zeroAmountSsr: false, gstMandatory: false, fareMasking: false, infantBaggage: false };
const codeList = (value: string | undefined) => new Set(String(value || "").split(",").map((code) => code.trim().toUpperCase().replace(/\s*\|\s*/g, "|")).filter(Boolean));

/**
 * What WebSettings allows for the airline(s) of a priced leg. Lists name
 * supplier/airline codes (e.g. 6E, C6E); the journey Provider must be listed.
 * Without WebSettings every add-on is tried and no extra rule applies.
 */
export function supplierFeatures(leg: CheckoutLeg | undefined, international?: boolean): SupplierFeatures {
  const settings = leg?.webSettings;
  if (!leg || !settings) return ALL_FEATURES;
  const journeys = (Array.isArray(leg.data?.Trips) ? leg.data.Trips as Json[] : []).flatMap((trip) => Array.isArray(trip?.Journey) ? trip.Journey as Json[] : []);
  const providers = journeys.map((journey) => text(journey.Provider).toUpperCase()).filter(Boolean);
  const listed = (list: Set<string>) => providers.length > 0 && providers.every((code) => list.has(code) || list.has(code.slice(-2)));
  const show = (feature: "SSR" | "Baggage" | "BaggageOutFirst" | "Meals" | "PriorityCheckin" | "SeatLayout" | "Sports" | "FastForward") =>
    listed(codeList(international === undefined ? `${settings[`Show${feature}Dom`] || ""},${settings[`Show${feature}Int`] || ""}` : settings[`Show${feature}${international ? "Int" : "Dom"}`]));
  // "AI|Corporate, AI|CoporateFare": marketing airline | fare type (FCType).
  const gstPairs = codeList(settings.GSTMandatoryMACFCTYPE);
  const gstMandatory = journeys.some((journey) => {
    const fareType = text(journey.FCType).toUpperCase();
    const segments = Array.isArray(journey.Segments) ? journey.Segments as Json[] : [];
    // Pairs name the marketing airline (AI|CORPORATE) or the provider (S6E|SME FARE).
    return [text(journey.Provider).toUpperCase(), ...segments.map((segment) => text(segment?.Flight?.MAC).toUpperCase())].some((code) => gstPairs.has(`${code}|${fareType}`));
  });
  const features = {
    meals: show("Meals"), baggage: show("Baggage"), sports: show("Sports"), baggageOutFirst: show("BaggageOutFirst"),
    priorityCheckin: show("PriorityCheckin"), fastForward: show("FastForward"), seats: show("SeatLayout"),
  };
  return {
    ...features,
    ssr: show("SSR") || features.meals || features.baggage || features.sports || features.baggageOutFirst || features.priorityCheckin || features.fastForward,
    zeroAmountSsr: listed(codeList(settings.ZeroAmountPurchaseSSR)),
    gstMandatory,
    fareMasking: listed(codeList(settings.FareMaskingEnabledProviders)),
    infantBaggage: features.baggage && /(^|,)\s*true\s*$/i.test(String(settings.EnableInfantBaggage || "")),
  };
}

/** SSR Type (Benzy SSR API): 1 meals, 2 baggage, 3 sports, 7 priority baggage, 8 priority check-in, 9 seat, 24 fast forward. */
export function ssrTypeAllowed(type: string, features: SupplierFeatures) {
  switch (type) {
    case "1": return features.meals;
    case "2": return features.baggage;
    case "3": return features.sports;
    case "7": return features.baggageOutFirst;
    case "8": return features.priorityCheckin;
    case "9": return features.seats;
    case "24": return features.fastForward;
    default: return features.ssr;
  }
}

export type CheckoutTraveller = {
  id: number; kind: "ADT" | "CHD" | "INF"; title: string; firstName: string; lastName: string; dob: string; gender: string;
  /** Travel documents, asked only when GetTravelCheckList marks them mandatory. */
  nationality?: string; passportNo?: string; passportExpiry?: string; passportIssue?: string; passportPlace?: string; visaType?: string; panNo?: string; emigrationCheck?: string;
};

/** GetTravelCheckList: 1 = mandatory for this itinerary's airlines. */
export type TravelChecklist = {
  required: Partial<Record<"Nationality" | "VisaType" | "PDOE" | "PLI" | "PassportNo" | "DOB" | "PDOI" | "PANNo" | "EmigCheck", boolean>>;
  nameRules: Array<{ airlineCode: string; titleMandatory: boolean; firstNameMessage: string; lastNameMessage: string }>;
};
export const VISA_TYPES = ["STUDENT VISA", "IMMIGRANT VISA", "PERMANENT RESIDENT VISA", "EMPLOYMENT / WORK VISA", "JOINING FAMILY VISA", "BUSINESS VISA", "TOURIST / VISIT VISA", "HAJJ VISA", "UM RAH VISA", "OTHERS (SPECIFY)"];
// ISO 3166-1 alpha-2 codes; names come from Intl.DisplayNames.
export const NATIONALITY_CODES = "IN AE AF AL DZ AR AM AU AT AZ BH BD BY BE BT BO BA BW BR BN BG KH CM CA CL CN CO CR HR CU CY CZ DK DO EC EG EE ET FJ FI FR GE DE GH GR GT HK HU IS ID IR IQ IE IL IT JM JP JO KZ KE KW KG LA LV LB LY LT LU MO MG MY MV MT MU MX MD MN ME MA MM NA NP NL NZ NG KP MK NO OM PK PA PG PY PE PH PL PT QA RO RU RW SA RS SC SG SK SI ZA KR ES LK SD SE CH SY TW TJ TZ TH TN TR TM UG UA GB US UY UZ VE VN YE ZM ZW".split(" ");

export function mergeTravelChecklists(responses: Json[]): TravelChecklist {
  const required: TravelChecklist["required"] = {};
  const nameRules: TravelChecklist["nameRules"] = [];
  responses.forEach((response) => {
    (Array.isArray(response?.TravellerCheckList) ? response.TravellerCheckList as Json[] : []).forEach((entry) => {
      Object.entries(entry).forEach(([field, value]) => { if (Number(value) === 1) required[field as keyof TravelChecklist["required"]] = true; });
    });
    (Array.isArray(response?.FnuLnuSettings) ? response.FnuLnuSettings as Json[] : []).forEach((rule) => {
      const airlineCode = text(rule.AirlineCode);
      if (!nameRules.some((item) => item.airlineCode === airlineCode)) nameRules.push({ airlineCode, titleMandatory: Boolean(rule.TitleMandatory), firstNameMessage: text(rule.Fnumessage), lastNameMessage: text(rule.Lnumessage) });
    });
  });
  return { required, nameRules };
}
export type CheckoutContact = { countryCode: string; mobile: string; email: string; address?: string; city?: string; state?: string; pin?: string; gstCompany?: string; gstNumber?: string; gstMobile?: string; gstEmail?: string };

export type FlightCheckout = {
  id: string;
  tripType: TripType;
  pax: PaxCounts;
  legs: CheckoutLeg[];
  createdAt: number;
  travellers?: CheckoutTraveller[];
  contact?: CheckoutContact;
  /** True when any airport is outside India (from the airport list); selects the Int WebSettings lists. */
  international?: boolean;
  /** Set when the flights are bought together with this package (slug): pay on the package review page. */
  packageSlug?: string;
  /** Held supplier itinerary (after CreateItinerary). Prevents holding twice. */
  booking?: { transactionId: number; tui: string; totalAmount: number };
};

export type SegmentView = {
  legIndex: number;
  fuid: string;
  airline: string;
  airlineCode: string;
  flightNo: string;
  from: string;
  to: string;
  fromName: string;
  toName: string;
  departure: string;
  arrival: string;
  departureTerminal: string;
  arrivalTerminal: string;
  duration: string;
  aircraft: string;
  cabin: string;
  fareClass: string;
  refundable: boolean | null;
  hops: Array<{ code: string; name: string; duration: string }>;
};

export type RuleView = { head: string; items: Array<{ description: string; adult: string; child: string; infant: string }> };

export type JourneyView = {
  key: string;
  legIndex: number;
  tripIndex: number;
  label: string;
  from: string;
  to: string;
  fromName: string;
  toName: string;
  departure: string;
  arrival: string;
  duration: string;
  stops: number;
  segments: SegmentView[];
  layovers: Array<{ airport: string; name: string; duration: string }>;
  baggage: Array<{ fuid: string; ptc: string; checkIn: string; cabin: string; raw: string }>;
  rules: RuleView[];
  grossFare: number;
  netFare: number;
  baseFare: number;
  tax: number;
  fareType: string;
};

const text = (value: unknown) => (value === null || value === undefined ? "" : String(value)).trim();
const num = (value: unknown) => { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; };
export const firstPart = (value: unknown) => text(value).split("|")[0].trim();
/** Airport names arrive as "Indira Gandhi International |New Delhi". */
export const airportCity = (value: unknown) => { const parts = text(value).split("|").map((part) => part.trim()).filter(Boolean); return parts[parts.length - 1] || ""; };
export const airportName = (value: unknown) => text(value).split("|")[0].trim();

/** Supplier times are airport-local; format them without a time-zone shift. */
export function clock(value: unknown) {
  const match = text(value).match(/T(\d{2}):(\d{2})/);
  if (!match) return text(value) || "—";
  const hours = Number(match[1]);
  return `${String(hours % 12 || 12).padStart(2, "0")}:${match[2]} ${hours < 12 ? "AM" : "PM"}`;
}
export function dayLabel(value: unknown) {
  const match = text(value).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return "";
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12));
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(date);
}
function minutesBetween(start: unknown, end: unknown) {
  const toMinutes = (value: unknown) => { const match = text(value).match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/); return match ? Date.UTC(+match[1], +match[2] - 1, +match[3], +match[4], +match[5]) / 60000 : NaN; };
  const diff = toMinutes(end) - toMinutes(start);
  return Number.isFinite(diff) && diff >= 0 ? diff : NaN;
}
export const durationLabel = (minutes: number) => Number.isFinite(minutes) ? `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m` : "";
export const money = (amount: unknown, currency = "INR") => `${currency} ${Math.round(num(amount)).toLocaleString("en-IN")}`;

function segmentView(legIndex: number, segment: Json): SegmentView {
  const flight = (segment.Flight || segment) as Json;
  const refundable = text(flight.Refundable).toUpperCase();
  return {
    legIndex,
    fuid: text(flight.FUID),
    airline: firstPart(flight.Airline || flight.AirlineName) || "Flight",
    airlineCode: firstPart(flight.OAC || flight.MAC || flight.VAC).toUpperCase(),
    flightNo: `${firstPart(flight.MAC || flight.VAC)} ${text(flight.FlightNo)}`.trim(),
    from: text(flight.DepartureCode || flight.From),
    to: text(flight.ArrivalCode || flight.To),
    fromName: text(flight.DepAirportName || flight.FromName),
    toName: text(flight.ArrAirportName || flight.ToName),
    departure: text(flight.DepartureTime),
    arrival: text(flight.ArrivalTime),
    departureTerminal: text(flight.DepartureTerminal),
    arrivalTerminal: text(flight.ArrivalTerminal),
    duration: text(flight.Duration),
    aircraft: text(flight.AirCraft || flight.Aircraft || flight.EquipmentType),
    cabin: ({ E: "Economy", PE: "Premium Economy", B: "Business", F: "First" } as Record<string, string>)[text(flight.Cabin).toUpperCase()] || text(flight.Cabin),
    fareClass: text(flight.FareClass || flight.RBD),
    refundable: refundable === "Y" || refundable === "R" ? true : refundable === "N" ? false : null,
    hops: (Array.isArray(flight.Hops) ? flight.Hops as Json[] : []).map((hop) => ({ code: text(hop.ArrivalCode), name: airportCity(hop.ArrAirportName), duration: text(hop.Duration) })),
  };
}

const fuidsOf = (value: unknown) => text(value).split(",").map((part) => part.trim()).filter(Boolean);

/** Turn GetSPricer responses into one display journey per direction / leg. */
export function checkoutJourneys(checkout: Pick<FlightCheckout, "tripType" | "legs">): JourneyView[] {
  const journeys: JourneyView[] = [];
  checkout.legs.forEach((leg, legIndex) => {
    const data = leg.data || {};
    let position = 0;
    const trips = Array.isArray(data.Trips) ? data.Trips as Json[] : [];
    trips.forEach((trip, tripIndex) => {
      const tripJourneys = Array.isArray(trip.Journey) ? trip.Journey as Json[] : [];
      tripJourneys.forEach((journey, journeyIndex) => {
        const rawSegments = Array.isArray(journey.Segments) ? journey.Segments as Json[] : [];
        const segments = rawSegments.map((segment) => segmentView(legIndex, segment));
        if (!segments.length) return;
        const fuids = new Set(segments.map((segment) => segment.fuid));
        const first = segments[0];
        const last = segments[segments.length - 1];
        const layovers = segments.slice(1).map((segment, index) => ({ airport: segment.from, name: airportCity(segment.fromName), duration: durationLabel(minutesBetween(segments[index].arrival, segment.departure)) }));
        const baggage = (Array.isArray(data.SSR) ? data.SSR as Json[] : [])
          // Connecting itineraries report journey baggage with FUID "1,2".
          .filter((item) => fuidsOf(item.FUID).some((fuid) => fuids.has(fuid)) && (text(item.Code).toUpperCase() === "BAG" || text(item.Type) === "2") && !num(item.Charge))
          .map((item) => { const [checkIn = "", cabin = ""] = text(item.Description).split(",").map((part) => part.trim()); return { fuid: text(item.FUID), ptc: text(item.PTC).toUpperCase(), checkIn, cabin, raw: text(item.Description) }; })
          .filter((item, index, all) => all.findIndex((other) => other.fuid === item.fuid && other.ptc === item.ptc && other.raw === item.raw) === index);
        const rules = (Array.isArray(data.Rules) ? data.Rules as Json[] : [])
          .filter((rule) => fuidsOf(rule.FUID).some((fuid) => fuids.has(fuid)) || text(rule.OrginDestination) === `${first.from}-${last.to}`)
          .flatMap((rule) => (Array.isArray(rule.Rule) ? rule.Rule as Json[] : []).map((entry) => ({
            head: text(entry.Head),
            items: (Array.isArray(entry.Info) ? entry.Info as Json[] : []).map((info) => ({ description: text(info.Description), adult: text(info.AdultAmount), child: text(info.ChildAmount), infant: text(info.InfantAmount) })).filter((info) => info.description || info.adult),
          })))
          .filter((rule) => rule.head || rule.items.length);
        const fareTotals = rawSegments.reduce((sum, segment) => { const fares = (segment.Fares || {}) as Json; return { base: sum.base + num(fares.TotalBaseFare), tax: sum.tax + num(fares.TotalTax) }; }, { base: 0, tax: 0 });
        // A round trip may arrive as two Trips or one Trip with two journeys.
        const label = checkout.tripType === "round-trip" ? (position === 0 ? "Onward" : "Return") : checkout.tripType === "multi-city" ? `Flight ${legIndex + 1}` : "Flight";
        position += 1;
        journeys.push({
          key: `${legIndex}-${tripIndex}-${journeyIndex}`,
          legIndex,
          tripIndex,
          label,
          from: first.from,
          to: last.to,
          fromName: first.fromName,
          toName: last.toName,
          departure: first.departure,
          arrival: last.arrival,
          duration: text(journey.Duration) || durationLabel(minutesBetween(first.departure, last.arrival)),
          stops: Math.max(segments.length - 1, num(journey.Stops)),
          segments,
          layovers,
          baggage,
          rules,
          grossFare: num(journey.GrossFare),
          netFare: num(journey.NetFare),
          baseFare: fareTotals.base,
          tax: fareTotals.tax,
          fareType: text(journey.FCType),
        });
      });
    });
  });
  return journeys;
}

/** Amount Benzy holds the itinerary for (before add-ons). */
export const legNetAmount = (leg: CheckoutLeg) => num(leg.data?.NetAmount) || (Array.isArray(leg.data?.Trips) ? (leg.data.Trips as Json[]).flatMap((trip) => (trip.Journey || []) as Json[]).reduce((sum, journey) => sum + num(journey.NetFare), 0) : 0);
export const legGrossAmount = (leg: CheckoutLeg) => num(leg.data?.GrossAmount) || legNetAmount(leg);
export const checkoutNetAmount = (checkout: Pick<FlightCheckout, "legs">) => checkout.legs.reduce((sum, leg) => sum + legNetAmount(leg), 0);
export const checkoutGrossAmount = (checkout: Pick<FlightCheckout, "legs">) => checkout.legs.reduce((sum, leg) => sum + legGrossAmount(leg), 0);
export const checkoutCurrency = (checkout: Pick<FlightCheckout, "legs">) => text(checkout.legs[0]?.data?.CurrencyCode) || "INR";

const storageKey = (id: string) => `voibee-flight-checkout:${id}`;
/**
 * sessionStorage holds ~5 MB and every cached search result is several
 * hundred KB. When it fills up, drop older cached searches/checkouts and
 * retry, so the current checkout is never silently lost ("fare expired").
 */
export function storeSession(key: string, value: string) {
  try { sessionStorage.setItem(key, value); return true; } catch { /* quota exceeded: evict below */ }
  try {
    const evictable = Object.keys(sessionStorage).filter((item) => item !== key && /^voibee-flight(-pricing|-checkout)?:/.test(item));
    // Cached search results first, then older checkouts.
    evictable.sort((a, b) => Number(/checkout/.test(a)) - Number(/checkout/.test(b)));
    for (const item of evictable) {
      sessionStorage.removeItem(item);
      try { sessionStorage.setItem(key, value); return true; } catch { /* keep evicting */ }
    }
  } catch { /* storage unavailable */ }
  return false;
}
export function saveCheckout(checkout: FlightCheckout) {
  return storeSession(storageKey(checkout.id), JSON.stringify(checkout));
}
export function loadCheckout(id: string | null): FlightCheckout | null {
  if (!id) return null;
  try { const raw = sessionStorage.getItem(storageKey(id)); return raw ? JSON.parse(raw) as FlightCheckout : null; } catch { return null; }
}
