// Match and tournament types

export interface Match {
  match_id: string;
  date: string;
  home_team: string;
  away_team: string;
  venue?: string;
  notes?: string;
  group?: string;
  stage?: string;
}

export interface MatchCategory {
  category: string;
  sub_category: string;
  matches: Match[];
}

export interface Probabilities {
  home_win: number;
  draw: number;
  away_win: number;
}

export interface MatchPrediction {
  home_team: string;
  away_team: string;
  probabilities: Probabilities;
  features: {
    home_elo: number;
    away_elo: number;
    elo_diff: number;
  };
}

export interface MatchResult {
  match_id: string;
  home_score: number;
  away_score: number;
  isSimulated: boolean;
}

export interface TeamStats {
  goals_scored_avg: number;
  goals_conceded_avg: number;
  goal_diff_avg: number;
  matches_played: number;
}

export interface FifaRanking {
  rank: number;
  points: number;
}

export interface InitialState {
  elo_ratings: Record<string, number>;
  match_counts: Record<string, number>;
  fifa_rankings: Record<string, FifaRanking>;
  market_values: Record<string, number>;
  team_name_mapping: Record<string, string>;
  predictions: Record<string, MatchPrediction>;
  feature_cols: string[];
  constants: {
    initial_elo: number;
    k_factor_base: number;
    home_advantage: number;
  };
}

export interface GroupStanding {
  team: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDiff: number;
  points: number;
}

export type TabType = 'qualifiers' | 'groups' | 'knockout' | 'probabilities' | 'netherlands';

export interface TeamProbabilityStats {
  team: string;
  winProb: number;
  finalProb: number;
  sfProb: number;
  qfProb: number;
  r16Prob: number;
  r32Prob: number;
}

export type MatchOutcome = 'home' | 'draw' | 'away';

