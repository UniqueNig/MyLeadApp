// The built-in list behind "Search worldwide". Daily preparation walks through
// it so new leads keep coming from every continent without saved searches.
//
// Coordinates are included so these cities never use the public geocoder, which
// asks apps not to look places up on a schedule.
//
// Two things decide what is on the list:
// - messages are written in English, so cities where English works for business;
// - countries that require consent before any marketing email to a company, such
//   as Germany, Austria, Denmark, Poland, Spain and Italy, are left out.
// This is a cautious starting point, not legal advice. The outreach rule and
// the suppression list still apply to every lead.

export type WorldPlace = {
  city: string;
  country: string;
  latitude: number;
  longitude: number;
};

type CityRow = [city: string, latitude: number, longitude: number];

const inCountry = (country: string, rows: CityRow[]): WorldPlace[] =>
  rows.map(([city, latitude, longitude]) => ({ city, country, latitude, longitude }));

const NORTH_AMERICA = [
  ...inCountry("United States", [
    ["New York", 40.7484, -73.9857],
    ["Houston", 29.7604, -95.3698],
    ["Los Angeles", 34.0522, -118.2437],
    ["Atlanta", 33.7627, -84.3873],
    ["Chicago", 41.8837, -87.6324],
    ["Phoenix", 33.4484, -112.074],
    ["Miami", 25.7743, -80.1937],
    ["Seattle", 47.6097, -122.3331],
    ["Dallas", 32.7826, -96.7977],
    ["Philadelphia", 39.9526, -75.1652],
    ["Denver", 39.7392, -104.9903],
    ["Charlotte", 35.2271, -80.8431],
    ["San Diego", 32.7157, -117.1611],
    ["Boston", 42.3555, -71.0605],
    ["Austin", 30.2672, -97.7431],
    ["Nashville", 36.1622, -86.7816],
    ["Portland", 45.5202, -122.6742],
    ["Orlando", 28.5384, -81.3789],
    ["Minneapolis", 44.9778, -93.265],
    ["Las Vegas", 36.1699, -115.1398],
  ]),
  ...inCountry("Canada", [
    ["Toronto", 43.6532, -79.3832],
    ["Vancouver", 49.2827, -123.1207],
    ["Calgary", 51.0447, -114.0719],
    ["Ottawa", 45.4215, -75.6972],
    ["Edmonton", 53.5461, -113.4938],
    ["Winnipeg", 49.8951, -97.1384],
    ["Halifax", 44.6488, -63.5752],
  ]),
  ...inCountry("Jamaica", [["Kingston", 18.0129, -76.7936]]),
];

const EUROPE = [
  ...inCountry("United Kingdom", [
    ["London", 51.5136, -0.1365],
    ["Manchester", 53.4808, -2.2426],
    ["Birmingham", 52.4797, -1.9027],
    ["Glasgow", 55.8609, -4.2514],
    ["Leeds", 53.7974, -1.5438],
    ["Bristol", 51.4545, -2.5879],
    ["Edinburgh", 55.9533, -3.1883],
    ["Liverpool", 53.4075, -2.9919],
    ["Cardiff", 51.4816, -3.1791],
    ["Belfast", 54.5973, -5.9301],
    ["Sheffield", 53.3811, -1.4701],
    ["Nottingham", 52.9548, -1.1581],
  ]),
  ...inCountry("Ireland", [
    ["Dublin", 53.3438, -6.2546],
    ["Cork", 51.8979, -8.4706],
    ["Galway", 53.2743, -9.0514],
  ]),
  ...inCountry("Netherlands", [
    ["Amsterdam", 52.3728, 4.8936],
    ["Rotterdam", 51.9225, 4.4792],
  ]),
  ...inCountry("Belgium", [["Brussels", 50.8467, 4.3525]]),
  ...inCountry("Sweden", [["Stockholm", 59.3326, 18.0649]]),
  ...inCountry("Finland", [["Helsinki", 60.1699, 24.9384]]),
  ...inCountry("Estonia", [["Tallinn", 59.437, 24.7536]]),
  ...inCountry("Portugal", [["Lisbon", 38.7139, -9.1394]]),
  ...inCountry("Malta", [["Valletta", 35.8989, 14.5146]]),
];

const NIGERIA = inCountry("Nigeria", [
  ["Lagos", 6.4478, 3.4723],
  ["Abuja", 9.0643, 7.4892],
  ["Port Harcourt", 4.8156, 7.0498],
  ["Ibadan", 7.3878, 3.8964],
  ["Enugu", 6.4413, 7.4988],
  ["Kano", 12.0022, 8.592],
  ["Benin City", 6.335, 5.6037],
  ["Uyo", 5.0377, 7.9128],
  ["Kaduna", 10.5105, 7.4165],
  ["Abeokuta", 7.1475, 3.3619],
  ["Jos", 9.8965, 8.8583],
  ["Owerri", 5.4836, 7.0333],
  ["Ilorin", 8.4966, 4.5421],
  ["Calabar", 4.9757, 8.3417],
  ["Warri", 5.5174, 5.7506],
  ["Asaba", 6.1985, 6.7319],
  ["Akure", 7.2571, 5.2058],
  ["Ikeja", 6.6018, 3.3515],
]);

const ASIA = [
  ...inCountry("United Arab Emirates", [
    ["Dubai", 25.2048, 55.2708],
    ["Abu Dhabi", 24.4764, 54.3705],
    ["Sharjah", 25.3463, 55.4209],
  ]),
  ...inCountry("India", [
    ["Mumbai", 19.0596, 72.8295],
    ["Bengaluru", 12.9716, 77.5946],
    ["New Delhi", 28.6315, 77.2167],
    ["Hyderabad", 17.4239, 78.4738],
    ["Chennai", 13.0604, 80.2496],
    ["Pune", 18.5204, 73.8567],
  ]),
  ...inCountry("Singapore", [["Singapore", 1.2966, 103.8518]]),
  ...inCountry("Malaysia", [
    ["Kuala Lumpur", 3.1478, 101.6953],
    ["George Town", 5.4141, 100.3288],
  ]),
  ...inCountry("Philippines", [
    ["Makati", 14.5547, 121.0244],
    ["Cebu City", 10.3157, 123.8854],
  ]),
  ...inCountry("Qatar", [["Doha", 25.2854, 51.531]]),
  ...inCountry("Hong Kong", [["Hong Kong", 22.2819, 114.1581]]),
  ...inCountry("Thailand", [["Bangkok", 13.7367, 100.5604]]),
  ...inCountry("Indonesia", [["Denpasar", -8.6705, 115.2126]]),
  ...inCountry("Sri Lanka", [["Colombo", 6.9147, 79.8612]]),
  ...inCountry("Pakistan", [["Karachi", 24.8138, 67.03]]),
];

const OCEANIA = [
  ...inCountry("Australia", [
    ["Sydney", -33.8688, 151.2093],
    ["Melbourne", -37.8136, 144.9631],
    ["Brisbane", -27.4698, 153.0251],
    ["Perth", -31.9523, 115.8613],
    ["Adelaide", -34.9285, 138.6007],
    ["Gold Coast", -28.0027, 153.4294],
    ["Canberra", -35.2802, 149.131],
    ["Hobart", -42.8821, 147.3272],
  ]),
  ...inCountry("New Zealand", [
    ["Auckland", -36.8485, 174.7633],
    ["Wellington", -41.2866, 174.7756],
    ["Christchurch", -43.5321, 172.6362],
    ["Hamilton", -37.787, 175.2793],
  ]),
];

const REST_OF_AFRICA = [
  ...inCountry("Kenya", [
    ["Nairobi", -1.2864, 36.8172],
    ["Mombasa", -4.0435, 39.6682],
  ]),
  ...inCountry("Ghana", [
    ["Accra", 5.5717, -0.1826],
    ["Kumasi", 6.6885, -1.6244],
  ]),
  ...inCountry("Uganda", [["Kampala", 0.3163, 32.5822]]),
  ...inCountry("Rwanda", [["Kigali", -1.9441, 30.0619]]),
  ...inCountry("Tanzania", [["Dar es Salaam", -6.8, 39.2833]]),
  ...inCountry("Zambia", [["Lusaka", -15.4067, 28.2871]]),
  ...inCountry("South Africa", [
    ["Johannesburg", -26.1076, 28.0567],
    ["Cape Town", -33.9249, 18.4241],
    ["Durban", -29.8587, 31.0218],
    ["Pretoria", -25.7479, 28.2293],
  ]),
  ...inCountry("Zimbabwe", [["Harare", -17.8252, 31.0335]]),
  ...inCountry("Botswana", [["Gaborone", -24.6282, 25.9231]]),
  ...inCountry("Namibia", [["Windhoek", -22.5609, 17.0658]]),
  ...inCountry("Mauritius", [["Port Louis", -20.1609, 57.5012]]),
  ...inCountry("Egypt", [["Cairo", 30.0444, 31.2357]]),
];

export const WORLD_REGIONS: WorldPlace[][] = [
  NORTH_AMERICA,
  EUROPE,
  NIGERIA,
  ASIA,
  OCEANIA,
  REST_OF_AFRICA,
];

export const WORLD_CITY_COUNT = WORLD_REGIONS.reduce((sum, r) => sum + r.length, 0);
export const WORLD_COUNTRY_COUNT = new Set(
  WORLD_REGIONS.flat().map((place) => place.country),
).size;

/**
 * The place and niche for turn `turn` of the rotation. Each turn moves to the
 * next continent, and each time a continent's cities have all been visited, its
 * niches move on by one, so every city meets every niche in time.
 */
export function worldTurn(turn: number, nicheCount: number) {
  const region = turn % WORLD_REGIONS.length;
  const places = WORLD_REGIONS[region];
  const visit = Math.floor(turn / WORLD_REGIONS.length);
  const cityIndex = visit % places.length;
  const lap = Math.floor(visit / places.length);
  return {
    place: places[cityIndex],
    nicheIndex: (region + cityIndex + lap) % nicheCount,
  };
}
