export interface TeamRoster {
  name: string;
  shortName: string;
  batters: string[];
  bowlers: string[]; // subset of batters, ordered as bowling attack (at least 5 bowlers)
}

export const TEAM_A: TeamRoster = {
  name: 'Mumbai Mavericks',
  shortName: 'MUM',
  batters: [
    'Aarav Sharma',
    'Rohan Kulkarni',
    'Devansh Mehta',
    'Karan Iyer',
    'Siddharth Joshi',
    'Nikhil Deshmukh',
    'Vikramaditya Rao',
    'Pranav Nair',
    'Kabir Malhotra',
    'Yashvardhan Singh',
    'Tushar Patil',
  ],
  bowlers: [
    'Kabir Malhotra',
    'Yashvardhan Singh',
    'Tushar Patil',
    'Pranav Nair',
    'Vikramaditya Rao',
    'Nikhil Deshmukh',
  ],
};

export const TEAM_B: TeamRoster = {
  name: 'Bengaluru Blazers',
  shortName: 'BLR',
  batters: [
    'Vivaan Reddy',
    'Arjun Hegde',
    'Tanmay Verma',
    'Aditya Menon',
    'Harshvardhan Gowda',
    'Raghav Bhat',
    'Sameer Shetty',
    'Kunal Acharya',
    'Anirudh Rao',
    'Varun Kapoor',
    'Mayank Tiwari',
  ],
  bowlers: [
    'Anirudh Rao',
    'Varun Kapoor',
    'Mayank Tiwari',
    'Kunal Acharya',
    'Sameer Shetty',
    'Raghav Bhat',
  ],
};

export const ALL_PLAYER_NAMES: Set<string> = new Set([
  ...TEAM_A.batters,
  ...TEAM_B.batters,
]);
