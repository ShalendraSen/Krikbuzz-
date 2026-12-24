CREATE TABLE IF NOT EXISTS competitions (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short_name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('ipl', 'series')),
  season TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'live' CHECK (status IN ('live', 'completed')),
  current_cycle INTEGER NOT NULL DEFAULT 1,
  winner_team_id TEXT,
  winner_name TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE matches ADD COLUMN IF NOT EXISTS competition_id TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS team_a_id TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS team_b_id TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS team_a_short TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS team_b_short TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS venue_id TEXT;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS fixture_no INTEGER;
ALTER TABLE matches ADD COLUMN IF NOT EXISTS stage TEXT NOT NULL DEFAULT 'league';
ALTER TABLE matches ADD COLUMN IF NOT EXISTS hold_until TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS match_results (
  id BIGSERIAL PRIMARY KEY,
  competition_id TEXT NOT NULL,
  competition_cycle INTEGER NOT NULL DEFAULT 1,
  match_id TEXT NOT NULL,
  match_cycle INTEGER NOT NULL DEFAULT 1,
  fixture_no INTEGER NOT NULL,
  stage TEXT NOT NULL DEFAULT 'league',
  venue_id TEXT NOT NULL,
  venue_name TEXT NOT NULL,
  team_a_id TEXT NOT NULL,
  team_a_name TEXT NOT NULL,
  team_a_short TEXT NOT NULL,
  team_b_id TEXT NOT NULL,
  team_b_name TEXT NOT NULL,
  team_b_short TEXT NOT NULL,
  innings1_team_id TEXT NOT NULL,
  innings1_runs INTEGER NOT NULL,
  innings1_wickets INTEGER NOT NULL,
  innings1_legal_balls INTEGER NOT NULL,
  innings1_all_out BOOLEAN NOT NULL DEFAULT FALSE,
  innings2_team_id TEXT NOT NULL,
  innings2_runs INTEGER NOT NULL,
  innings2_wickets INTEGER NOT NULL,
  innings2_legal_balls INTEGER NOT NULL,
  innings2_all_out BOOLEAN NOT NULL DEFAULT FALSE,
  winner_team_id TEXT,
  winner_name TEXT,
  is_tie BOOLEAN NOT NULL DEFAULT FALSE,
  result_text TEXT NOT NULL,
  scorecard_json JSONB NOT NULL,
  completed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (competition_id, competition_cycle, fixture_no)
);

CREATE INDEX IF NOT EXISTS match_results_comp_cycle_idx ON match_results (competition_id, competition_cycle, fixture_no);
