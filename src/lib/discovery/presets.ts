import { DEFAULT_SCORE_WEIGHTS } from "@/lib/discovery/constants";
import type { NicheInput } from "@/lib/discovery/validation";

type NichePreset = NicheInput & { slug: string; isPreset: true };

const rule = (key: string, label: string, terms: string[]) => ({ key, label, terms });

export const NICHE_PRESETS: NichePreset[] = [
  {
    name: "Logistics and freight",
    slug: "logistics-and-freight",
    isPreset: true,
    placesSearchTerms: ["logistics", "freight", "courier", "shipping"],
    osmTagFilters: ["office=logistics", "industrial=warehouse", "amenity=post_office"],
    needSignalRules: [
      rule("shipment_tracking", "Shipment tracking", [
        "track shipment",
        "tracking portal",
        "track order",
      ]),
      rule("online_quote", "Online quote request", [
        "get a quote",
        "request a quote",
        "instant quote",
      ]),
    ],
    knownToolsToDetect: ["AfterShip", "Shippo", "ShipStation", "EasyPost"],
    pitchAngles: [
      "A shipment tracking portal",
      "An instant quote request flow",
      "A customer portal for repeat bookings",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Real estate agencies",
    slug: "real-estate-agencies",
    isPreset: true,
    placesSearchTerms: ["estate agent", "real estate", "property agency"],
    osmTagFilters: ["office=estate_agent"],
    needSignalRules: [
      rule("property_search", "Property search", [
        "search properties",
        "browse properties",
        "property listings",
      ]),
      rule("viewing_booking", "Viewing booking", [
        "book a viewing",
        "schedule a viewing",
        "book a tour",
      ]),
    ],
    knownToolsToDetect: ["Rightmove", "Zoopla", "Zillow", "IDX", "Realtor.com"],
    pitchAngles: [
      "A filtered property search",
      "A viewing booking flow",
      "A property enquiry portal",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Clinics and dental",
    slug: "clinics-and-dental",
    isPreset: true,
    placesSearchTerms: ["clinic", "dentist", "health practice"],
    osmTagFilters: [
      "amenity=clinic",
      "amenity=dentist",
      "healthcare=clinic",
      "healthcare=dentist",
    ],
    needSignalRules: [
      rule("online_booking", "Online booking", [
        "book an appointment",
        "book online",
        "schedule a visit",
      ]),
      rule("patient_portal", "Patient portal or intake", [
        "patient portal",
        "patient forms",
        "new patient form",
      ]),
    ],
    knownToolsToDetect: [
      "Cliniko",
      "Jane App",
      "Calendly",
      "Acuity",
      "SimplyBook",
      "Setmore",
    ],
    pitchAngles: [
      "Online appointment booking",
      "A patient intake form",
      "A simple patient portal",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "E-commerce brands",
    slug: "e-commerce-brands",
    isPreset: true,
    placesSearchTerms: ["online store", "e-commerce", "retail"],
    osmTagFilters: ["shop=clothes", "shop=electronics", "shop=gift", "shop=beauty"],
    needSignalRules: [
      rule("online_store", "Online store", ["shop now", "add to cart", "buy now"]),
      rule("customer_features", "Subscriptions or loyalty", [
        "subscription",
        "rewards program",
        "loyalty points",
      ]),
    ],
    knownToolsToDetect: ["Shopify", "WooCommerce", "BigCommerce", "Squarespace Commerce"],
    pitchAngles: [
      "A customer loyalty feature",
      "A subscription purchase flow",
      "A mobile-friendly product finder",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Schools and tutoring",
    slug: "schools-and-tutoring",
    isPreset: true,
    placesSearchTerms: ["school", "tutoring", "learning center"],
    osmTagFilters: [
      "amenity=school",
      "amenity=college",
      "amenity=kindergarten",
      "office=educational_institution",
    ],
    needSignalRules: [
      rule("enrollment", "Online enrollment", [
        "enroll online",
        "enrollment form",
        "apply now",
      ]),
      rule("student_scheduling", "Class scheduling or student portal", [
        "class schedule",
        "student portal",
        "book a lesson",
      ]),
    ],
    knownToolsToDetect: ["TutorCruncher", "Teachworks", "Calendly", "Moodle"],
    pitchAngles: [
      "A student enrollment flow",
      "A class scheduling system",
      "A lightweight student portal",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Restaurants and cafes",
    slug: "restaurants-and-cafes",
    isPreset: true,
    placesSearchTerms: ["restaurant", "cafe", "coffee shop"],
    osmTagFilters: [
      "amenity=restaurant",
      "amenity=cafe",
      "amenity=fast_food",
      "amenity=bar",
    ],
    needSignalRules: [
      rule("online_ordering", "Online ordering", [
        "order online",
        "online ordering",
        "order for pickup",
      ]),
      rule("reservations", "Table reservations", [
        "book a table",
        "make a reservation",
        "reserve a table",
      ]),
    ],
    knownToolsToDetect: ["OpenTable", "Resy", "Toast", "Square", "SevenRooms"],
    pitchAngles: [
      "A direct online ordering page",
      "A table reservation flow",
      "A simple loyalty program",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Law and accounting firms",
    slug: "law-and-accounting-firms",
    isPreset: true,
    placesSearchTerms: ["law firm", "solicitor", "accountant", "accounting firm"],
    osmTagFilters: ["office=lawyer", "office=accountant"],
    needSignalRules: [
      rule("client_portal", "Client portal or document upload", [
        "client portal",
        "secure document upload",
        "upload documents",
      ]),
      rule("appointment_booking", "Appointment booking", [
        "book a consultation",
        "schedule a consultation",
        "book online",
      ]),
    ],
    knownToolsToDetect: ["Clio", "PracticePanther", "Calendly", "TaxDome"],
    pitchAngles: [
      "A secure document collection portal",
      "A consultation booking flow",
      "A client status dashboard",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Construction and trades",
    slug: "construction-and-trades",
    isPreset: true,
    placesSearchTerms: ["builder", "plumber", "electrician", "construction"],
    osmTagFilters: [
      "craft=builder",
      "craft=plumber",
      "craft=electrician",
      "office=construction",
    ],
    needSignalRules: [
      rule("online_quoting", "Quote request", [
        "request a quote",
        "get an estimate",
        "book an estimate",
      ]),
      rule("project_tracking", "Project progress updates", [
        "project tracker",
        "track your project",
        "job status",
      ]),
    ],
    knownToolsToDetect: ["Jobber", "Housecall Pro", "ServiceM8", "Buildertrend"],
    pitchAngles: [
      "A guided quote request form",
      "A job progress portal",
      "A customer scheduling page",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Fitness studios",
    slug: "fitness-studios",
    isPreset: true,
    placesSearchTerms: ["gym", "fitness studio", "yoga studio"],
    osmTagFilters: ["leisure=fitness_centre", "leisure=sports_centre", "sport=yoga"],
    needSignalRules: [
      rule("class_booking", "Class booking", [
        "book a class",
        "class schedule",
        "reserve a spot",
      ]),
      rule("membership", "Membership management", [
        "manage membership",
        "member portal",
        "membership plans",
      ]),
    ],
    knownToolsToDetect: ["Mindbody", "ClassPass", "Glofox", "WellnessLiving"],
    pitchAngles: ["A class booking flow", "A member portal", "A trial signup journey"],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Salons and spas",
    slug: "salons-and-spas",
    isPreset: true,
    placesSearchTerms: ["salon", "spa", "barber", "beauty studio"],
    osmTagFilters: ["shop=hairdresser", "shop=beauty", "shop=massage", "shop=barber"],
    needSignalRules: [
      rule("appointment_booking", "Online appointment booking", [
        "book an appointment",
        "book online",
        "choose a time",
      ]),
      rule("service_menu", "Service menu and pricing", [
        "services and prices",
        "treatment menu",
        "price list",
      ]),
    ],
    knownToolsToDetect: ["Fresha", "Booksy", "Square Appointments", "Mindbody"],
    pitchAngles: [
      "A mobile appointment booking flow",
      "A service finder",
      "A repeat-visit reminder preference page",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Travel and hospitality",
    slug: "travel-and-hospitality",
    isPreset: true,
    placesSearchTerms: ["hotel", "guest house", "travel agency", "tour operator"],
    osmTagFilters: [
      "tourism=hotel",
      "tourism=guest_house",
      "tourism=hostel",
      "shop=travel_agency",
    ],
    needSignalRules: [
      rule("online_booking", "Online booking", [
        "check availability",
        "book your stay",
        "book a room",
      ]),
      rule("guest_information", "Guest information hub", [
        "guest portal",
        "guest information",
        "local guide",
      ]),
    ],
    knownToolsToDetect: ["Cloudbeds", "SiteMinder", "Little Hotelier", "Booking.com"],
    pitchAngles: [
      "A direct booking experience",
      "A guest information hub",
      "A tour availability calendar",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Manufacturing and wholesale",
    slug: "manufacturing-and-wholesale",
    isPreset: true,
    placesSearchTerms: ["manufacturer", "wholesaler", "factory", "industrial supplier"],
    osmTagFilters: ["industrial=company", "industrial=warehouse", "office=company"],
    needSignalRules: [
      rule("product_catalogue", "Product catalogue", [
        "product catalogue",
        "browse products",
        "download catalogue",
      ]),
      rule("quote_portal", "Quote or reorder portal", [
        "request pricing",
        "request a quote",
        "reorder online",
      ]),
    ],
    knownToolsToDetect: ["Odoo", "Salesforce", "Zoho CRM", "SAP Commerce"],
    pitchAngles: [
      "A searchable product catalogue",
      "A wholesale quote request flow",
      "A repeat-order portal",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Nonprofits",
    slug: "nonprofits",
    isPreset: true,
    placesSearchTerms: ["nonprofit", "charity", "community organization"],
    osmTagFilters: ["office=ngo", "office=association", "amenity=social_facility"],
    needSignalRules: [
      rule("volunteer_signup", "Volunteer signup", [
        "volunteer signup",
        "become a volunteer",
        "volunteer form",
      ]),
      rule("donations", "Online donations", [
        "donate online",
        "make a donation",
        "support our work",
      ]),
    ],
    knownToolsToDetect: ["Donorbox", "Givebutter", "Bloomerang", "VolunteerLocal"],
    pitchAngles: [
      "A volunteer onboarding flow",
      "A donation journey",
      "An event registration page",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
  {
    name: "Early-stage startups",
    slug: "early-stage-startups",
    isPreset: true,
    placesSearchTerms: ["startup", "technology company", "software company"],
    osmTagFilters: ["office=company", "office=it"],
    needSignalRules: [
      rule("product_demo", "Product demo or onboarding", [
        "request a demo",
        "start free trial",
        "product tour",
      ]),
      rule("customer_portal", "Customer portal", [
        "customer portal",
        "sign in to your account",
        "developer portal",
      ]),
    ],
    knownToolsToDetect: ["Intercom", "HubSpot", "Webflow", "Stripe"],
    pitchAngles: [
      "A focused product onboarding flow",
      "A customer self-service portal",
      "An internal workflow tool",
    ],
    scoreWeights: { ...DEFAULT_SCORE_WEIGHTS },
    active: true,
  },
];
