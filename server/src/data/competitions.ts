export type BowlingStyle = 'pace' | 'spin';

export interface PlayerMeta {
  name: string;
  role?: 'c' | 'wk' | 'c & wk';
  bowlingStyle?: BowlingStyle;
}

export interface TeamDefinition {
  id: string;
  name: string;
  shortName: string;
  primaryColor: string;
  accentColor: string;
  chartColor: string;
  flagCode?: string; // ISO 3166-1 alpha-2 for flag-icons (international teams only)
  homeVenueId?: string;
  captain: string;
  wicketkeeper: string;
  batters: string[]; // 11 players in batting order
  bowlers: string[]; // >= 6 bowlers ordered as bowling attack
  players: PlayerMeta[];
}

export interface CompetitionDefinition {
  id: string;
  name: string;
  shortName: string;
  kind: 'ipl' | 'series';
  season: string;
  teamIds: string[];
  venueIds: string[];
  totalMatchesLabel: string;
}

/**
 * IPL 2027 Playing XIs (10 teams, 11 players + >= 6 bowlers each).
 * Sources: iplt20.com, franchise websites, The Hindu, NDTV, CREX, Economic Times,
 * India Forums, SportyTrader, CricketDream (Dec 2026 post-auction rosters).
 */
export const TEAMS: TeamDefinition[] = [
  {
    id: 'MI',
    name: 'Mumbai Indians',
    shortName: 'MI',
    primaryColor: '#004BA0',
    accentColor: '#D1AB3E',
    chartColor: '#1264F5',
    homeVenueId: 'wankhede',
    captain: 'Rohit Sharma',
    wicketkeeper: 'Ryan Rickelton',
    batters: [
      'Rohit Sharma',
      'Ryan Rickelton',
      'Suryakumar Yadav',
      'Tilak Varma',
      'Naman Dhir',
      'Will Jacks',
      'Mitchell Santner',
      'Shardul Thakur',
      'Arshdeep Singh',
      'Jasprit Bumrah',
      'Matheesha Pathirana',
    ],
    bowlers: [
      'Jasprit Bumrah',
      'Arshdeep Singh',
      'Matheesha Pathirana',
      'Mitchell Santner',
      'Shardul Thakur',
      'Will Jacks',
    ],
    players: [
      { name: 'Rohit Sharma', role: 'c' },
      { name: 'Ryan Rickelton', role: 'wk' },
      { name: 'Suryakumar Yadav' },
      { name: 'Tilak Varma' },
      { name: 'Naman Dhir' },
      { name: 'Will Jacks', bowlingStyle: 'spin' },
      { name: 'Mitchell Santner', bowlingStyle: 'spin' },
      { name: 'Shardul Thakur', bowlingStyle: 'pace' },
      { name: 'Arshdeep Singh', bowlingStyle: 'pace' },
      { name: 'Jasprit Bumrah', bowlingStyle: 'pace' },
      { name: 'Matheesha Pathirana', bowlingStyle: 'pace' },
    ],
  },
  {
    id: 'RCB',
    name: 'Royal Challengers Bengaluru',
    shortName: 'RCB',
    primaryColor: '#DC2626',
    accentColor: '#1E293B',
    chartColor: '#EF4444',
    homeVenueId: 'chinnaswamy',
    captain: 'Rajat Patidar',
    wicketkeeper: 'Jitesh Sharma',
    batters: [
      'Virat Kohli',
      'Phil Salt',
      'Rajat Patidar',
      'Jitesh Sharma',
      'Tim David',
      'Krunal Pandya',
      'Romario Shepherd',
      'Rasikh Dar',
      'Bhuvneshwar Kumar',
      'Josh Hazlewood',
      'Suyash Sharma',
    ],
    bowlers: [
      'Bhuvneshwar Kumar',
      'Josh Hazlewood',
      'Rasikh Dar',
      'Suyash Sharma',
      'Krunal Pandya',
      'Romario Shepherd',
    ],
    players: [
      { name: 'Virat Kohli' },
      { name: 'Phil Salt' },
      { name: 'Rajat Patidar', role: 'c' },
      { name: 'Jitesh Sharma', role: 'wk' },
      { name: 'Tim David' },
      { name: 'Krunal Pandya', bowlingStyle: 'spin' },
      { name: 'Romario Shepherd', bowlingStyle: 'pace' },
      { name: 'Rasikh Dar', bowlingStyle: 'pace' },
      { name: 'Bhuvneshwar Kumar', bowlingStyle: 'pace' },
      { name: 'Josh Hazlewood', bowlingStyle: 'pace' },
      { name: 'Suyash Sharma', bowlingStyle: 'spin' },
    ],
  },
  {
    id: 'CSK',
    name: 'Chennai Super Kings',
    shortName: 'CSK',
    primaryColor: '#EAB308',
    accentColor: '#0F172A',
    chartColor: '#F59E0B',
    homeVenueId: 'chepauk',
    captain: 'Ruturaj Gaikwad',
    wicketkeeper: 'Sanju Samson',
    batters: [
      'Ruturaj Gaikwad',
      'Ayush Mhatre',
      'Sanju Samson',
      'Shivam Dube',
      'Dewald Brevis',
      'Nitish Rana',
      'Jamie Overton',
      'Anshul Kamboj',
      'Avesh Khan',
      'Tushar Deshpande',
      'Noor Ahmad',
    ],
    bowlers: [
      'Avesh Khan',
      'Tushar Deshpande',
      'Noor Ahmad',
      'Anshul Kamboj',
      'Jamie Overton',
      'Shivam Dube',
    ],
    players: [
      { name: 'Ruturaj Gaikwad', role: 'c' },
      { name: 'Ayush Mhatre' },
      { name: 'Sanju Samson', role: 'wk' },
      { name: 'Shivam Dube', bowlingStyle: 'pace' },
      { name: 'Dewald Brevis' },
      { name: 'Nitish Rana' },
      { name: 'Jamie Overton', bowlingStyle: 'pace' },
      { name: 'Anshul Kamboj', bowlingStyle: 'pace' },
      { name: 'Avesh Khan', bowlingStyle: 'pace' },
      { name: 'Tushar Deshpande', bowlingStyle: 'pace' },
      { name: 'Noor Ahmad', bowlingStyle: 'spin' },
    ],
  },
  {
    id: 'KKR',
    name: 'Kolkata Knight Riders',
    shortName: 'KKR',
    primaryColor: '#6D28D9',
    accentColor: '#FACC15',
    chartColor: '#8B5CF6',
    homeVenueId: 'eden',
    captain: 'Ben Stokes',
    wicketkeeper: 'Finn Allen',
    batters: [
      'Sunil Narine',
      'Finn Allen',
      'Angkrish Raghuvanshi',
      'Ben Stokes',
      'Cameron Green',
      'Rinku Singh',
      'Ramandeep Singh',
      'Anukul Roy',
      'Harshit Rana',
      'Vaibhav Arora',
      'Varun Chakaravarthy',
    ],
    bowlers: [
      'Harshit Rana',
      'Vaibhav Arora',
      'Varun Chakaravarthy',
      'Sunil Narine',
      'Ben Stokes',
      'Cameron Green',
    ],
    players: [
      { name: 'Sunil Narine', bowlingStyle: 'spin' },
      { name: 'Finn Allen', role: 'wk' },
      { name: 'Angkrish Raghuvanshi' },
      { name: 'Ben Stokes', role: 'c', bowlingStyle: 'pace' },
      { name: 'Cameron Green', bowlingStyle: 'pace' },
      { name: 'Rinku Singh' },
      { name: 'Ramandeep Singh' },
      { name: 'Anukul Roy', bowlingStyle: 'spin' },
      { name: 'Harshit Rana', bowlingStyle: 'pace' },
      { name: 'Vaibhav Arora', bowlingStyle: 'pace' },
      { name: 'Varun Chakaravarthy', bowlingStyle: 'spin' },
    ],
  },
  {
    id: 'SRH',
    name: 'Sunrisers Hyderabad',
    shortName: 'SRH',
    primaryColor: '#EA580C',
    accentColor: '#0F172A',
    chartColor: '#F97316',
    homeVenueId: 'uppal',
    captain: 'Pat Cummins',
    wicketkeeper: 'Heinrich Klaasen',
    batters: [
      'Abhishek Sharma',
      'Ishan Kishan',
      'Rachin Ravindra',
      'Heinrich Klaasen',
      'Nitish Kumar Reddy',
      'Shimron Hetmyer',
      'Pat Cummins',
      'Brydon Carse',
      'Khaleel Ahmed',
      'T. Natarajan',
      'Bailapudi Yeswanth',
    ],
    bowlers: [
      'Pat Cummins',
      'Khaleel Ahmed',
      'T. Natarajan',
      'Brydon Carse',
      'Bailapudi Yeswanth',
      'Nitish Kumar Reddy',
    ],
    players: [
      { name: 'Abhishek Sharma' },
      { name: 'Ishan Kishan' },
      { name: 'Rachin Ravindra', bowlingStyle: 'spin' },
      { name: 'Heinrich Klaasen', role: 'wk' },
      { name: 'Nitish Kumar Reddy', bowlingStyle: 'pace' },
      { name: 'Shimron Hetmyer' },
      { name: 'Pat Cummins', role: 'c', bowlingStyle: 'pace' },
      { name: 'Brydon Carse', bowlingStyle: 'pace' },
      { name: 'Khaleel Ahmed', bowlingStyle: 'pace' },
      { name: 'T. Natarajan', bowlingStyle: 'pace' },
      { name: 'Bailapudi Yeswanth', bowlingStyle: 'spin' },
    ],
  },
  {
    id: 'DC',
    name: 'Delhi Capitals',
    shortName: 'DC',
    primaryColor: '#2563EB',
    accentColor: '#DC2626',
    chartColor: '#3B82F6',
    homeVenueId: 'kotla',
    captain: 'KL Rahul',
    wicketkeeper: 'Rishabh Pant',
    batters: [
      'Prithvi Shaw',
      'KL Rahul',
      'Rishabh Pant',
      'Tristan Stubbs',
      'David Miller',
      'Axar Patel',
      'Ashutosh Sharma',
      'Vipraj Nigam',
      'Sonny Baker',
      'Mukesh Kumar',
      'Lungi Ngidi',
    ],
    bowlers: [
      'Sonny Baker',
      'Mukesh Kumar',
      'Lungi Ngidi',
      'Axar Patel',
      'Vipraj Nigam',
      'Jaydev Unadkat',
    ],
    players: [
      { name: 'Prithvi Shaw' },
      { name: 'KL Rahul', role: 'c' },
      { name: 'Rishabh Pant', role: 'wk' },
      { name: 'Tristan Stubbs' },
      { name: 'David Miller' },
      { name: 'Axar Patel', bowlingStyle: 'spin' },
      { name: 'Ashutosh Sharma' },
      { name: 'Vipraj Nigam', bowlingStyle: 'spin' },
      { name: 'Sonny Baker', bowlingStyle: 'pace' },
      { name: 'Mukesh Kumar', bowlingStyle: 'pace' },
      { name: 'Lungi Ngidi', bowlingStyle: 'pace' },
    ],
  },
  {
    id: 'PBKS',
    name: 'Punjab Kings',
    shortName: 'PBKS',
    primaryColor: '#B91C1C',
    accentColor: '#CBD5E1',
    chartColor: '#E11D48',
    homeVenueId: 'mullanpur',
    captain: 'Shreyas Iyer',
    wicketkeeper: 'Prabhsimran Singh',
    batters: [
      'Priyansh Arya',
      'Prabhsimran Singh',
      'Shreyas Iyer',
      'Hardik Pandya',
      'Marcus Stoinis',
      'Shashank Singh',
      'Azmatullah Omarzai',
      'Harpreet Brar',
      'Trent Boult',
      'Akash Deep',
      'Yuzvendra Chahal',
    ],
    bowlers: [
      'Trent Boult',
      'Akash Deep',
      'Yuzvendra Chahal',
      'Hardik Pandya',
      'Harpreet Brar',
      'Marcus Stoinis',
    ],
    players: [
      { name: 'Priyansh Arya' },
      { name: 'Prabhsimran Singh', role: 'wk' },
      { name: 'Shreyas Iyer', role: 'c' },
      { name: 'Hardik Pandya', bowlingStyle: 'pace' },
      { name: 'Marcus Stoinis', bowlingStyle: 'pace' },
      { name: 'Shashank Singh' },
      { name: 'Azmatullah Omarzai', bowlingStyle: 'pace' },
      { name: 'Harpreet Brar', bowlingStyle: 'spin' },
      { name: 'Trent Boult', bowlingStyle: 'pace' },
      { name: 'Akash Deep', bowlingStyle: 'pace' },
      { name: 'Yuzvendra Chahal', bowlingStyle: 'spin' },
    ],
  },
  {
    id: 'RR',
    name: 'Rajasthan Royals',
    shortName: 'RR',
    primaryColor: '#DB2777',
    accentColor: '#1E3A8A',
    chartColor: '#EC4899',
    homeVenueId: 'sawai',
    captain: 'Riyan Parag',
    wicketkeeper: 'Dhruv Jurel',
    batters: [
      'Yashasvi Jaiswal',
      'Vaibhav Sooryavanshi',
      'Riyan Parag',
      'Dhruv Jurel',
      'Donovan Ferreira',
      'Ravindra Jadeja',
      'Dasun Shanaka',
      'Jofra Archer',
      'Mohammed Shami',
      'Ravi Bishnoi',
      'Sandeep Sharma',
    ],
    bowlers: [
      'Jofra Archer',
      'Mohammed Shami',
      'Sandeep Sharma',
      'Ravi Bishnoi',
      'Ravindra Jadeja',
      'Dasun Shanaka',
    ],
    players: [
      { name: 'Yashasvi Jaiswal' },
      { name: 'Vaibhav Sooryavanshi' },
      { name: 'Riyan Parag', role: 'c' },
      { name: 'Dhruv Jurel', role: 'wk' },
      { name: 'Donovan Ferreira' },
      { name: 'Ravindra Jadeja', bowlingStyle: 'spin' },
      { name: 'Dasun Shanaka', bowlingStyle: 'pace' },
      { name: 'Jofra Archer', bowlingStyle: 'pace' },
      { name: 'Mohammed Shami', bowlingStyle: 'pace' },
      { name: 'Ravi Bishnoi', bowlingStyle: 'spin' },
      { name: 'Sandeep Sharma', bowlingStyle: 'pace' },
    ],
  },
  {
    id: 'GT',
    name: 'Gujarat Titans',
    shortName: 'GT',
    primaryColor: '#0F172A',
    accentColor: '#D4AF37',
    chartColor: '#0EA5E9',
    homeVenueId: 'ahmedabad',
    captain: 'Shubman Gill',
    wicketkeeper: 'Jos Buttler',
    batters: [
      'Shubman Gill',
      'Sai Sudharsan',
      'Jos Buttler',
      'Glenn Phillips',
      'Rahul Tewatia',
      'Washington Sundar',
      'Rashid Khan',
      'Harshal Patel',
      'Mohammed Siraj',
      'Kagiso Rabada',
      'Prasidh Krishna',
    ],
    bowlers: [
      'Mohammed Siraj',
      'Kagiso Rabada',
      'Prasidh Krishna',
      'Rashid Khan',
      'Harshal Patel',
      'Washington Sundar',
    ],
    players: [
      { name: 'Shubman Gill', role: 'c' },
      { name: 'Sai Sudharsan' },
      { name: 'Jos Buttler', role: 'wk' },
      { name: 'Glenn Phillips' },
      { name: 'Rahul Tewatia' },
      { name: 'Washington Sundar', bowlingStyle: 'spin' },
      { name: 'Rashid Khan', bowlingStyle: 'spin' },
      { name: 'Harshal Patel', bowlingStyle: 'pace' },
      { name: 'Mohammed Siraj', bowlingStyle: 'pace' },
      { name: 'Kagiso Rabada', bowlingStyle: 'pace' },
      { name: 'Prasidh Krishna', bowlingStyle: 'pace' },
    ],
  },
  {
    id: 'LSG',
    name: 'Lucknow Super Giants',
    shortName: 'LSG',
    primaryColor: '#0284C7',
    accentColor: '#F97316',
    chartColor: '#06B6D4',
    homeVenueId: 'ekana',
    captain: 'Nicholas Pooran',
    wicketkeeper: 'Nicholas Pooran',
    batters: [
      'Aiden Markram',
      'Josh Inglis',
      'Nicholas Pooran',
      'Ayush Badoni',
      'Sam Curran',
      'Abdul Samad',
      'Siddharth Joon',
      'Deepak Chahar',
      'Mayank Yadav',
      'Mohsin Khan',
      'Kuldeep Yadav',
    ],
    bowlers: [
      'Mayank Yadav',
      'Mohsin Khan',
      'Deepak Chahar',
      'Kuldeep Yadav',
      'Sam Curran',
      'Digvesh Singh',
    ],
    players: [
      { name: 'Aiden Markram' },
      { name: 'Josh Inglis' },
      { name: 'Nicholas Pooran', role: 'c & wk' },
      { name: 'Ayush Badoni' },
      { name: 'Sam Curran', bowlingStyle: 'pace' },
      { name: 'Abdul Samad' },
      { name: 'Siddharth Joon' },
      { name: 'Deepak Chahar', bowlingStyle: 'pace' },
      { name: 'Mayank Yadav', bowlingStyle: 'pace' },
      { name: 'Mohsin Khan', bowlingStyle: 'pace' },
      { name: 'Kuldeep Yadav', bowlingStyle: 'spin' },
    ],
  },
  // International T20I Series Teams (India vs Sri Lanka, Dec 2026)
  {
    id: 'IND',
    name: 'India',
    shortName: 'IND',
    primaryColor: '#1264F5',
    accentColor: '#F97316',
    chartColor: '#1264F5',
    flagCode: 'in',
    captain: 'Shreyas Iyer',
    wicketkeeper: 'Ishan Kishan',
    batters: [
      'Abhishek Sharma',
      'Vaibhav Sooryavanshi',
      'Tilak Varma',
      'Shreyas Iyer',
      'Ishan Kishan',
      'Naman Dhir',
      'Shivam Dube',
      'Axar Patel',
      'Arshdeep Singh',
      'Varun Chakaravarthy',
      'Mohammed Siraj',
    ],
    bowlers: [
      'Arshdeep Singh',
      'Mohammed Siraj',
      'Varun Chakaravarthy',
      'Axar Patel',
      'Shivam Dube',
      'Shahbaz Ahmed',
    ],
    players: [
      { name: 'Abhishek Sharma' },
      { name: 'Vaibhav Sooryavanshi' },
      { name: 'Tilak Varma' },
      { name: 'Shreyas Iyer', role: 'c' },
      { name: 'Ishan Kishan', role: 'wk' },
      { name: 'Naman Dhir' },
      { name: 'Shivam Dube', bowlingStyle: 'pace' },
      { name: 'Axar Patel', bowlingStyle: 'spin' },
      { name: 'Arshdeep Singh', bowlingStyle: 'pace' },
      { name: 'Varun Chakaravarthy', bowlingStyle: 'spin' },
      { name: 'Mohammed Siraj', bowlingStyle: 'pace' },
    ],
  },
  {
    id: 'SL',
    name: 'Sri Lanka',
    shortName: 'SL',
    primaryColor: '#1D4ED8',
    accentColor: '#FACC15',
    chartColor: '#F59E0B',
    flagCode: 'lk',
    captain: 'Kusal Mendis',
    wicketkeeper: 'Kusal Mendis',
    batters: [
      'Pathum Nissanka',
      'Kusal Mendis',
      'Kamindu Mendis',
      'Janith Liyanage',
      'Dasun Shanaka',
      'Chamindu Wickramasinghe',
      'Sineth Jayawardena',
      'Maheesh Theekshana',
      'Dushmantha Chameera',
      'Nuwan Thushara',
      'Binura Fernando',
    ],
    bowlers: [
      'Dushmantha Chameera',
      'Nuwan Thushara',
      'Binura Fernando',
      'Maheesh Theekshana',
      'Dasun Shanaka',
      'Kamindu Mendis',
    ],
    players: [
      { name: 'Pathum Nissanka' },
      { name: 'Kusal Mendis', role: 'c & wk' },
      { name: 'Kamindu Mendis', bowlingStyle: 'spin' },
      { name: 'Janith Liyanage' },
      { name: 'Dasun Shanaka', bowlingStyle: 'pace' },
      { name: 'Chamindu Wickramasinghe', bowlingStyle: 'pace' },
      { name: 'Sineth Jayawardena' },
      { name: 'Maheesh Theekshana', bowlingStyle: 'spin' },
      { name: 'Dushmantha Chameera', bowlingStyle: 'pace' },
      { name: 'Nuwan Thushara', bowlingStyle: 'pace' },
      { name: 'Binura Fernando', bowlingStyle: 'pace' },
    ],
  },
];

// Normalize DC/LSG/IND bowling attacks so every bowler listed is in the team's playing XI
const ensureBowlersInXI = (team: TeamDefinition): TeamDefinition => {
  const xiSet = new Set(team.batters);
  const valid = team.bowlers.filter((b) => xiSet.has(b));
  if (valid.length >= 6) return team;
  const fallbacks = team.batters.filter((b) => !valid.includes(b));
  return {
    ...team,
    bowlers: [...valid, ...fallbacks].slice(0, 6),
  };
};

export const NORMALIZED_TEAMS: TeamDefinition[] = TEAMS.map(ensureBowlersInXI);

export const TEAM_BY_ID: Map<string, TeamDefinition> = new Map(
  NORMALIZED_TEAMS.map((t) => [t.id, t]),
);

export const TEAM_BY_NAME: Map<string, TeamDefinition> = new Map(
  NORMALIZED_TEAMS.map((t) => [t.name.toLowerCase(), t]),
);

export function getTeamById(id: string): TeamDefinition {
  return TEAM_BY_ID.get(id) ?? TEAM_BY_ID.get('MI')!;
}

export function getTeamByName(name: string): TeamDefinition | null {
  return TEAM_BY_NAME.get(name.trim().toLowerCase()) ?? null;
}

export function playerKey(teamId: string, playerName: string): string {
  return `${teamId}::${playerName}`;
}

export function getTeamBowlingStyle(team: TeamDefinition, playerName: string): BowlingStyle {
  const meta = team.players.find((p) => p.name === playerName);
  return meta?.bowlingStyle ?? 'pace';
}

export const COMPETITIONS: CompetitionDefinition[] = [
  {
    id: 'ipl-2027',
    name: 'IPL 2027 (Simulated)',
    shortName: 'IPL 2027',
    kind: 'ipl',
    season: '2027',
    teamIds: ['MI', 'RCB', 'CSK', 'KKR', 'SRH', 'DC', 'PBKS', 'RR', 'GT', 'LSG'],
    venueIds: ['wankhede', 'chinnaswamy', 'chepauk', 'eden', 'uppal', 'kotla', 'mullanpur', 'sawai', 'ahmedabad', 'ekana'],
    totalMatchesLabel: '45 League + 4 Playoffs',
  },
  {
    id: 'ind-sl-2026',
    name: 'India vs Sri Lanka T20Is (Simulated)',
    shortName: 'IND vs SL',
    kind: 'series',
    season: '2026',
    teamIds: ['IND', 'SL'],
    venueIds: ['rajkot', 'cuttack', 'pune'],
    totalMatchesLabel: '3 T20Is',
  },
];

export const COMPETITION_BY_ID = new Map(COMPETITIONS.map((c) => [c.id, c]));

/**
 * Generates a balanced single round-robin schedule for 10 teams (45 matches)
 * ordered so consecutive matches avoid repeating the same teams back-to-back.
 */
export function buildIplLeagueSchedule(): Array<{
  fixtureNo: number;
  teamAId: string;
  teamBId: string;
  venueId: string;
}> {
  const ids = COMPETITIONS[0].teamIds;
  const pairs: Array<{ teamAId: string; teamBId: string; venueId: string }> = [];
  // Circle method ensures each round has 5 disjoint pairs (zero overlapping teams!)
  const arr = [...ids];
  const n = arr.length;
  for (let round = 0; round < n - 1; round += 1) {
    for (let i = 0; i < n / 2; i += 1) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      const home = (round + i) % 2 === 0 ? a : b;
      const away = home === a ? b : a;
      const venueId = getTeamById(home).homeVenueId ?? 'wankhede';
      pairs.push({ teamAId: home, teamBId: away, venueId });
    }
    const fixed = arr[0];
    const rest = arr.slice(1);
    rest.unshift(rest.pop()!);
    arr.splice(0, arr.length, fixed, ...rest);
  }
  return pairs.map((p, idx) => ({ fixtureNo: idx + 1, ...p }));
}

export function buildIndSlSeriesSchedule(): Array<{
  fixtureNo: number;
  teamAId: string;
  teamBId: string;
  venueId: string;
}> {
  return [
    { fixtureNo: 1, teamAId: 'IND', teamBId: 'SL', venueId: 'rajkot' },
    { fixtureNo: 2, teamAId: 'IND', teamBId: 'SL', venueId: 'cuttack' },
    { fixtureNo: 3, teamAId: 'IND', teamBId: 'SL', venueId: 'pune' },
  ];
}
