/**
 * ELO Rating System for football matches
 * Ported from Python feature_engineering.py
 */

export interface EloUpdate {
  homeEloAfter: number;
  awayEloAfter: number;
}

const TOURNAMENT_WEIGHTS: Record<string, number> = {
  'FIFA World Cup': 1.0,
  'FIFA World Cup qualification': 0.8,
  'UEFA Euro': 0.95,
  'Copa América': 0.95,
  'African Cup of Nations': 0.9,
  'AFC Asian Cup': 0.9,
  'CONCACAF Gold Cup': 0.85,
  'Friendly': 0.4,
};

export class EloSystem {
  private eloRatings: Map<string, number>;
  private matchCounts: Map<string, number>;
  private readonly initialElo: number;
  private readonly kFactorBase: number;
  private readonly homeAdvantage: number;

  constructor(
    initialState: {
      elo_ratings: Record<string, number>;
      match_counts: Record<string, number>;
      constants: {
        initial_elo: number;
        k_factor_base: number;
        home_advantage: number;
      };
    }
  ) {
    this.eloRatings = new Map(Object.entries(initialState.elo_ratings));
    this.matchCounts = new Map(Object.entries(initialState.match_counts));
    this.initialElo = initialState.constants.initial_elo;
    this.kFactorBase = initialState.constants.k_factor_base;
    this.homeAdvantage = initialState.constants.home_advantage;
  }

  getElo(team: string): number {
    return this.eloRatings.get(team) ?? this.initialElo;
  }

  setElo(team: string, elo: number): void {
    this.eloRatings.set(team, elo);
  }

  getMatchCount(team: string): number {
    return this.matchCounts.get(team) ?? 0;
  }

  private getTournamentWeight(tournament: string): number {
    const tournamentLower = tournament.toLowerCase();
    
    for (const [key, weight] of Object.entries(TOURNAMENT_WEIGHTS)) {
      if (tournamentLower.includes(key.toLowerCase())) {
        return weight;
      }
    }
    
    if (tournamentLower.includes('qualification') || tournamentLower.includes('qualifying')) {
      return 0.7;
    } else if (tournamentLower.includes('friendly')) {
      return 0.4;
    }
    
    return 0.6;
  }

  private calculateKFactor(team: string, tournamentWeight: number): number {
    const matchCount = this.getMatchCount(team);
    
    let experienceFactor: number;
    if (matchCount < 30) {
      experienceFactor = 1.5;
    } else if (matchCount < 100) {
      experienceFactor = 1.2;
    } else if (matchCount < 300) {
      experienceFactor = 1.0;
    } else {
      experienceFactor = 0.85;
    }
    
    return this.kFactorBase * experienceFactor * tournamentWeight;
  }

  private expectedScore(eloA: number, eloB: number): number {
    return 1 / (1 + Math.pow(10, (eloB - eloA) / 400));
  }

  /**
   * Update ELO ratings after a match result
   */
  updateAfterMatch(
    homeTeam: string,
    awayTeam: string,
    homeScore: number,
    awayScore: number,
    isNeutral: boolean = true,
    tournament: string = 'FIFA World Cup'
  ): EloUpdate {
    const tournamentWeight = this.getTournamentWeight(tournament);
    
    const homeElo = this.getElo(homeTeam);
    const awayElo = this.getElo(awayTeam);
    
    const homeEloAdjusted = homeElo + (isNeutral ? 0 : this.homeAdvantage);
    
    const kHome = this.calculateKFactor(homeTeam, tournamentWeight);
    const kAway = this.calculateKFactor(awayTeam, tournamentWeight);
    
    const expectedHome = this.expectedScore(homeEloAdjusted, awayElo);
    
    // Actual results (1 = win, 0.5 = draw, 0 = loss)
    let actualHome: number;
    let actualAway: number;
    
    if (homeScore > awayScore) {
      actualHome = 1.0;
      actualAway = 0.0;
    } else if (homeScore < awayScore) {
      actualHome = 0.0;
      actualAway = 1.0;
    } else {
      actualHome = 0.5;
      actualAway = 0.5;
    }
    
    const newHomeElo = homeElo + kHome * (actualHome - expectedHome);
    const newAwayElo = awayElo + kAway * (actualAway - (1 - expectedHome));
    
    // Update stored ratings
    this.eloRatings.set(homeTeam, newHomeElo);
    this.eloRatings.set(awayTeam, newAwayElo);
    
    // Update match counts
    this.matchCounts.set(homeTeam, this.getMatchCount(homeTeam) + 1);
    this.matchCounts.set(awayTeam, this.getMatchCount(awayTeam) + 1);
    
    return {
      homeEloAfter: newHomeElo,
      awayEloAfter: newAwayElo,
    };
  }

  /**
   * Get all current ELO ratings sorted by rating
   */
  getAllRatings(): Array<{ team: string; elo: number }> {
    return Array.from(this.eloRatings.entries())
      .map(([team, elo]) => ({ team, elo }))
      .sort((a, b) => b.elo - a.elo);
  }

  /**
   * Clone the current state for simulation
   */
  clone(): EloSystem {
    const cloned = new EloSystem({
      elo_ratings: Object.fromEntries(this.eloRatings),
      match_counts: Object.fromEntries(this.matchCounts),
      constants: {
        initial_elo: this.initialElo,
        k_factor_base: this.kFactorBase,
        home_advantage: this.homeAdvantage,
      },
    });
    return cloned;
  }
}

