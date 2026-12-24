export type VenueDataset = 'ipl' | 't20i';

export interface VenueDefinition {
  id: string;
  name: string;
  city: string;
  shortName: string;
  lat: number;
  lon: number;
  dataset: VenueDataset;
  aliases: string[]; // lowercase substrings matched against normalized Cricsheet venue strings
}

export const VENUES: VenueDefinition[] = [
  {
    id: 'wankhede',
    name: 'Wankhede Stadium, Mumbai',
    shortName: 'Wankhede',
    city: 'Mumbai',
    lat: 18.9389,
    lon: 72.8258,
    dataset: 'ipl',
    aliases: ['wankhede'],
  },
  {
    id: 'chinnaswamy',
    name: 'M. Chinnaswamy Stadium, Bengaluru',
    shortName: 'Chinnaswamy',
    city: 'Bengaluru',
    lat: 12.9788,
    lon: 77.5996,
    dataset: 'ipl',
    aliases: ['chinnaswamy'],
  },
  {
    id: 'chepauk',
    name: 'MA Chidambaram Stadium, Chennai',
    shortName: 'Chepauk',
    city: 'Chennai',
    lat: 13.0628,
    lon: 80.2793,
    dataset: 'ipl',
    aliases: ['chidambaram', 'chepauk'],
  },
  {
    id: 'eden',
    name: 'Eden Gardens, Kolkata',
    shortName: 'Eden Gardens',
    city: 'Kolkata',
    lat: 22.5646,
    lon: 88.3433,
    dataset: 'ipl',
    aliases: ['eden gardens'],
  },
  {
    id: 'uppal',
    name: 'Rajiv Gandhi International Stadium, Hyderabad',
    shortName: 'Uppal',
    city: 'Hyderabad',
    lat: 17.4065,
    lon: 78.5505,
    dataset: 'ipl',
    aliases: ['rajiv gandhi', 'uppal'],
  },
  {
    id: 'kotla',
    name: 'Arun Jaitley Stadium, Delhi',
    shortName: 'Delhi',
    city: 'Delhi',
    lat: 28.6379,
    lon: 77.2432,
    dataset: 'ipl',
    aliases: ['arun jaitley', 'feroz shah kotla'],
  },
  {
    id: 'mullanpur',
    name: 'Maharaja Yadavindra Singh Stadium, Mullanpur',
    shortName: 'Mullanpur',
    city: 'Mullanpur',
    lat: 30.7858,
    lon: 76.7277,
    dataset: 'ipl',
    aliases: ['yadavindra', 'mullanpur', 'new chandigarh'],
  },
  {
    id: 'sawai',
    name: 'Sawai Mansingh Stadium, Jaipur',
    shortName: 'Jaipur',
    city: 'Jaipur',
    lat: 26.894,
    lon: 75.8032,
    dataset: 'ipl',
    aliases: ['sawai mansingh'],
  },
  {
    id: 'ahmedabad',
    name: 'Narendra Modi Stadium, Ahmedabad',
    shortName: 'Ahmedabad',
    city: 'Ahmedabad',
    lat: 23.0917,
    lon: 72.5975,
    dataset: 'ipl',
    aliases: ['narendra modi', 'motera'],
  },
  {
    id: 'ekana',
    name: 'BRSABV Ekana Cricket Stadium, Lucknow',
    shortName: 'Ekana',
    city: 'Lucknow',
    lat: 26.8112,
    lon: 81.0156,
    dataset: 'ipl',
    aliases: ['ekana', 'atal bihari vajpayee'],
  },
  // IND vs SL T20I venues
  {
    id: 'rajkot',
    name: 'Niranjan Shah Stadium, Rajkot',
    shortName: 'Rajkot',
    city: 'Rajkot',
    lat: 22.3627,
    lon: 70.7089,
    dataset: 't20i',
    aliases: ['niranjan shah', 'saurashtra cricket association', 'rajkot'],
  },
  {
    id: 'cuttack',
    name: 'Barabati Stadium, Cuttack',
    shortName: 'Cuttack',
    city: 'Cuttack',
    lat: 20.4811,
    lon: 85.8686,
    dataset: 't20i',
    aliases: ['barabati', 'cuttack'],
  },
  {
    id: 'pune',
    name: 'MCA Stadium, Pune',
    shortName: 'Pune',
    city: 'Pune',
    lat: 18.6745,
    lon: 73.7065,
    dataset: 't20i',
    aliases: ['maharashtra cricket association', 'gahunje', 'pune'],
  },
];

export const VENUE_BY_ID: Map<string, VenueDefinition> = new Map(
  VENUES.map((v) => [v.id, v]),
);

export function getVenueById(id: string | undefined | null): VenueDefinition {
  if (id && VENUE_BY_ID.has(id)) return VENUE_BY_ID.get(id)!;
  return VENUE_BY_ID.get('chinnaswamy')!;
}

export function findVenueByName(name: string | undefined | null): VenueDefinition | null {
  if (!name) return null;
  const normalized = name.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  for (const v of VENUES) {
    if (v.name.toLowerCase() === name.toLowerCase()) return v;
    if (v.aliases.some((alias) => normalized.includes(alias))) return v;
  }
  return null;
}

export function matchesVenueAliases(rawVenue: string | undefined, target: VenueDefinition): boolean {
  if (!rawVenue) return false;
  const normalized = rawVenue.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  return target.aliases.some((alias) => normalized.includes(alias));
}
