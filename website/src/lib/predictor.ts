/**
 * Match prediction using pre-computed data and ELO-based calculations
 */

import type { InitialState, Probabilities } from '../types';
import { EloSystem } from './eloSystem';

// Team name mapping for standardization
const TEAM_NAME_MAPPING: Record<string, string> = {
  'USA': 'United States',
  'United States': 'United States',
  'Korea Republic': 'South Korea',
  'South Korea': 'South Korea',
  'Korea DPR': 'North Korea',
  'IR Iran': 'Iran',
  'China PR': 'China',
  'Côte d\'Ivoire': 'Ivory Coast',
  'Ivory Coast': 'Ivory Coast',
  'Czechia': 'Czech Republic',
  'Czech Republic': 'Czech Republic',
  'Türkiye': 'Turkey',
  'Turkey': 'Turkey',
  'Turkiye': 'Turkey',
  'Republic of Ireland': 'Ireland',
  'DR Congo': 'Congo DR',
  'Congo DR': 'Congo DR',
  'Curaçao': 'Curacao',
  'Curacao': 'Curacao',
};

export function standardizeTeamName(team: string): string {
  return TEAM_NAME_MAPPING[team] ?? team;
}

export class Predictor {
  private initialState: InitialState;
  private eloSystem: EloSystem;

  constructor(initialState: InitialState) {
    this.initialState = initialState;
    this.eloSystem = new EloSystem({
      elo_ratings: initialState.elo_ratings,
      match_counts: initialState.match_counts,
      constants: initialState.constants,
    });
  }

  /**
   * Get pre-computed prediction for a match
   */
  getPrecomputedPrediction(matchId: string): Probabilities | null {
    const prediction = this.initialState.predictions[matchId];
    if (prediction) {
      return prediction.probabilities;
    }
    return null;
  }

  /**
   * Compute prediction based on current ELO ratings
   * Uses a simplified logistic model based on ELO difference
   */
  predictMatch(
    homeTeam: string,
    awayTeam: string,
    isNeutral: boolean = true
  ): Probabilities {
    const homeTeamStd = standardizeTeamName(homeTeam);
    const awayTeamStd = standardizeTeamName(awayTeam);

    let homeElo = this.eloSystem.getElo(homeTeamStd);
    let awayElo = this.eloSystem.getElo(awayTeamStd);

    // Try original names if standardized didn't work
    if (homeElo === this.initialState.constants.initial_elo) {
      const origElo = this.eloSystem.getElo(homeTeam);
      if (origElo !== this.initialState.constants.initial_elo) {
        homeElo = origElo;
      }
    }
    if (awayElo === this.initialState.constants.initial_elo) {
      const origElo = this.eloSystem.getElo(awayTeam);
      if (origElo !== this.initialState.constants.initial_elo) {
        awayElo = origElo;
      }
    }

    // Apply home advantage if not neutral
    const homeEloAdjusted = homeElo + (isNeutral ? 0 : this.initialState.constants.home_advantage);
    const eloDiff = homeEloAdjusted - awayElo;

    // Convert ELO difference to probabilities using logistic model
    // These coefficients are calibrated to match the XGBoost model behavior
    const homeWinLogit = 0.004 * eloDiff + 0.3;
    const awayWinLogit = -0.004 * eloDiff + 0.1;

    // Apply softmax-like transformation
    const expHome = Math.exp(homeWinLogit);
    const expAway = Math.exp(awayWinLogit);
    const expDraw = Math.exp(0.2); // Base draw probability

    const total = expHome + expAway + expDraw;

    let homeWin = expHome / total;
    let awayWin = expAway / total;
    let draw = expDraw / total;

    // Adjust for close matches (higher draw probability)
    const closeness = 1.0 / (1.0 + Math.abs(eloDiff) / 100);
    const drawBoost = closeness * 0.15;
    
    draw = Math.min(0.4, draw + drawBoost);
    const remaining = 1 - draw;
    const homeRatio = homeWin / (homeWin + awayWin);
    homeWin = remaining * homeRatio;
    awayWin = remaining * (1 - homeRatio);

    return {
      home_win: Math.round(homeWin * 1000) / 1000,
      draw: Math.round(draw * 1000) / 1000,
      away_win: Math.round(awayWin * 1000) / 1000,
    };
  }

  /**
   * Update ELO after a match and return new prediction probabilities
   */
  updateAfterMatch(
    homeTeam: string,
    awayTeam: string,
    homeScore: number,
    awayScore: number,
    isNeutral: boolean = true
  ): void {
    this.eloSystem.updateAfterMatch(
      standardizeTeamName(homeTeam),
      standardizeTeamName(awayTeam),
      homeScore,
      awayScore,
      isNeutral,
      'FIFA World Cup'
    );
  }

  /**
   * Get current ELO for a team
   */
  getTeamElo(team: string): number {
    const stdName = standardizeTeamName(team);
    let elo = this.eloSystem.getElo(stdName);
    if (elo === this.initialState.constants.initial_elo) {
      elo = this.eloSystem.getElo(team);
    }
    return elo;
  }

  /**
   * Get FIFA ranking for a team
   */
  getFifaRanking(team: string): { rank: number; points: number } | null {
    const stdName = standardizeTeamName(team);
    return this.initialState.fifa_rankings[stdName] ?? 
           this.initialState.fifa_rankings[team] ?? 
           null;
  }

  /**
   * Get the most likely match outcome based on probabilities
   * For knockout matches, no draws - pick the likely winner
   */
  getMostLikelyOutcome(probs: Probabilities, isKnockout: boolean = false): 'home' | 'draw' | 'away' {
    if (isKnockout) {
      // No draws in knockout - pick the favorite
      return probs.home_win >= probs.away_win ? 'home' : 'away';
    }
    
    // For group stage, pick the most likely outcome
    if (probs.home_win >= probs.draw && probs.home_win >= probs.away_win) {
      return 'home';
    } else if (probs.away_win >= probs.draw && probs.away_win >= probs.home_win) {
      return 'away';
    }
    return 'draw';
  }

  /**
   * Simulate a match outcome based on probabilities (random)
   */
  simulateMatchOutcome(probs: Probabilities): 'home' | 'draw' | 'away' {
    const rand = Math.random();
    if (rand < probs.home_win) {
      return 'home';
    } else if (rand < probs.home_win + probs.draw) {
      return 'draw';
    }
    return 'away';
  }

  /**
   * Get a predicted score based on outcome
   */
  getPredictedScore(outcome: 'home' | 'draw' | 'away'): { homeScore: number; awayScore: number } {
    // Use typical scores for each outcome
    switch (outcome) {
      case 'home':
        return { homeScore: 2, awayScore: 1 };
      case 'away':
        return { homeScore: 0, awayScore: 1 };
      case 'draw':
        return { homeScore: 1, awayScore: 1 };
    }
  }

  /**
   * Simulate a likely score based on outcome (random variation)
   */
  simulateScore(outcome: 'home' | 'draw' | 'away'): { homeScore: number; awayScore: number } {
    const scores: Record<string, Array<[number, number]>> = {
      home: [[1, 0], [2, 0], [2, 1], [3, 1], [3, 0], [1, 0], [2, 1]],
      away: [[0, 1], [0, 2], [1, 2], [1, 3], [0, 3], [0, 1], [1, 2]],
      draw: [[0, 0], [1, 1], [2, 2], [1, 1], [0, 0], [1, 1]],
    };
    
    const options = scores[outcome];
    const [homeScore, awayScore] = options[Math.floor(Math.random() * options.length)];
    return { homeScore, awayScore };
  }

  /**
   * Clone the predictor for simulation purposes
   */
  clone(): Predictor {
    const cloned = new Predictor(JSON.parse(JSON.stringify(this.initialState)));
    // Copy current ELO state
    const allRatings = this.eloSystem.getAllRatings();
    for (const { team, elo } of allRatings) {
      cloned.setTeamEloDirectly(team, elo);
    }
    return cloned;
  }

  /**
   * Directly set ELO for a team (used for cloning)
   */
  setTeamEloDirectly(team: string, elo: number): void {
    this.eloSystem.setElo(team, elo);
  }

  get elo(): EloSystem {
    return this.eloSystem;
  }
}

