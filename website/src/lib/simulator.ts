/**
 * Tournament Simulator
 * Handles match resolution, group standings, and knockout progression
 */

import type { Match, MatchResult, GroupStanding, Probabilities, TeamProbabilityStats } from '../types';
import { Predictor } from './predictor';

export interface SimulatedMatch extends Match {
  resolvedHomeTeam?: string;
  resolvedAwayTeam?: string;
  probabilities?: Probabilities;
  result?: MatchResult;
}

/**
 * Run multiple simulations to get probability distribution
 */
export function runMultiSimulation(
  matches: Match[],
  predictor: Predictor,
  iterations: number = 500
): TeamProbabilityStats[] {
  const statsMap = new Map<string, {
    winCount: number;
    finalCount: number;
    sfCount: number;
    qfCount: number;
    r16Count: number;
    r32Count: number;
  }>();

  // Initialize stats for all teams
  const allTeams = new Set<string>();
  matches.forEach(m => {
    const home = m.home_team;
    const away = m.away_team;
    if (!home.includes('Winner') && !home.includes('Runner') && !home.includes('3rd') && !home.includes('Group')) allTeams.add(home);
    if (!away.includes('Winner') && !away.includes('Runner') && !away.includes('3rd') && !away.includes('Group')) allTeams.add(away);
  });

  allTeams.forEach(team => {
    statsMap.set(team, {
      winCount: 0,
      finalCount: 0,
      sfCount: 0,
      qfCount: 0,
      r16Count: 0,
      r32Count: 0,
    });
  });

  for (let i = 0; i < iterations; i++) {
    // Clone predictor to avoid mutating the main one
    const simPredictor = predictor.clone();
    const results = simulateAllMatches(matches, simPredictor, new Map());
    
    // Determine which teams reached which stages
    const knockoutMatches = matches.filter(m => m.stage);
    
    // Final
    const finalMatch = knockoutMatches.find(m => m.stage === 'Final');
    if (finalMatch) {
      const result = results.get(finalMatch.match_id);
      if (result) {
        const home = resolveTeamPlaceholder(finalMatch.home_team, results, matches);
        const away = resolveTeamPlaceholder(finalMatch.away_team, results, matches);
        const winner = result.home_score > result.away_score ? home : away;
        
        if (winner && statsMap.has(winner)) statsMap.get(winner)!.winCount++;
        if (home && statsMap.has(home)) statsMap.get(home)!.finalCount++;
        if (away && statsMap.has(away)) statsMap.get(away)!.finalCount++;
      }
    }

    // Process all stages
    knockoutMatches.forEach(m => {
      const result = results.get(m.match_id);
      if (!result) return;

      const home = resolveTeamPlaceholder(m.home_team, results, matches);
      const away = resolveTeamPlaceholder(m.away_team, results, matches);

      const updateCount = (team: string | null, stage: string) => {
        if (!team || !statsMap.has(team)) return;
        const stats = statsMap.get(team)!;
        if (stage === 'Semi-final') stats.sfCount++;
        if (stage === 'Quarter-finals') stats.qfCount++;
        if (stage === 'Round of 16') stats.r16Count++;
        if (stage === 'Round of 32') stats.r32Count++;
      };

      updateCount(home, m.stage!);
      updateCount(away, m.stage!);
    });
  }

  return Array.from(statsMap.entries()).map(([team, counts]) => ({
    team,
    winProb: counts.winCount / iterations,
    finalProb: counts.finalCount / iterations,
    sfProb: counts.sfCount / iterations,
    qfProb: counts.qfCount / iterations,
    r16Prob: counts.r16Count / iterations,
    r32Prob: counts.r32Count / iterations,
  })).sort((a, b) => b.winProb - a.winProb);
}

/**
 * Resolve placeholder team names (e.g., "Winner of UEFA_A_Final", "Winner Group A")
 */
export function resolveTeamPlaceholder(
  placeholder: string,
  matchResults: Map<string, MatchResult>,
  matches: Match[]
): string | null {
  // Check if it's a placeholder
  if (!placeholder.includes('Winner') && 
      !placeholder.includes('Loser') && 
      !placeholder.includes('Runner-up') &&
      !placeholder.includes('3rd') &&
      !placeholder.includes('Group')) {
    return placeholder; // It's a real team name
  }

  // Handle "Winner Group X" pattern
  const winnerGroup = placeholder.match(/Winner Group ([A-L])/);
  if (winnerGroup) {
    const group = winnerGroup[1];
    const groupMatches = matches.filter(m => m.group === group);
    const standings = calculateGroupStandings(groupMatches, matchResults, matches);
    return standings[0]?.team ?? null;
  }

  // Handle "Runner-up Group X" pattern
  const runnerUpGroup = placeholder.match(/Runner-up Group ([A-L])/);
  if (runnerUpGroup) {
    const group = runnerUpGroup[1];
    const groupMatches = matches.filter(m => m.group === group);
    const standings = calculateGroupStandings(groupMatches, matchResults, matches);
    return standings[1]?.team ?? null;
  }

  // Handle "3rd Group X/Y/Z" pattern - pick best 3rd place team from listed groups
  const thirdPlace = placeholder.match(/3rd Group ([A-L\/]+)/);
  if (thirdPlace) {
    const groups = thirdPlace[1].split('/');
    let bestThird: { team: string; points: number; goalDiff: number } | null = null;
    
    for (const group of groups) {
      const groupMatches = matches.filter(m => m.group === group);
      const standings = calculateGroupStandings(groupMatches, matchResults, matches);
      const third = standings[2];
      
      if (third) {
        if (!bestThird || 
            third.points > bestThird.points || 
            (third.points === bestThird.points && third.goalDiff > bestThird.goalDiff)) {
          bestThird = { team: third.team, points: third.points, goalDiff: third.goalDiff };
        }
      }
    }
    
    return bestThird?.team ?? null;
  }

  // Handle "Winner of X" pattern (for qualifiers like UEFA_A_Final)
  const winnerMatch = placeholder.match(/Winner of (\w+)/);
  if (winnerMatch) {
    const matchId = winnerMatch[1];
    const result = matchResults.get(matchId);
    const match = matches.find(m => m.match_id === matchId);
    
    if (result && match) {
      // Recursively resolve team names if they are also placeholders
      let homeTeam = match.home_team;
      let awayTeam = match.away_team;
      
      if (homeTeam.includes('Winner') || homeTeam.includes('Runner')) {
        const resolved = resolveTeamPlaceholder(homeTeam, matchResults, matches);
        if (resolved) homeTeam = resolved;
      }
      if (awayTeam.includes('Winner') || awayTeam.includes('Runner')) {
        const resolved = resolveTeamPlaceholder(awayTeam, matchResults, matches);
        if (resolved) awayTeam = resolved;
      }
      
      if (result.home_score > result.away_score) {
        return homeTeam;
      } else if (result.away_score > result.home_score) {
        return awayTeam;
      }
      // If draw in knockout, home team wins on penalties
      return homeTeam;
    }
    return null;
  }

  // Handle "Winner Match X" pattern
  const winnerMatchNum = placeholder.match(/Winner Match (\d+)/);
  if (winnerMatchNum) {
    const matchId = winnerMatchNum[1];
    const result = matchResults.get(matchId);
    const match = matches.find(m => m.match_id === matchId);
    
    if (result && match) {
      // Recursively resolve the teams in this match
      let homeTeam = match.home_team;
      let awayTeam = match.away_team;
      
      if (homeTeam.includes('Winner') || homeTeam.includes('Runner') || 
          homeTeam.includes('Group') || homeTeam.includes('3rd')) {
        const resolved = resolveTeamPlaceholder(homeTeam, matchResults, matches);
        if (resolved) homeTeam = resolved;
      }
      if (awayTeam.includes('Winner') || awayTeam.includes('Runner') || 
          awayTeam.includes('Group') || awayTeam.includes('3rd')) {
        const resolved = resolveTeamPlaceholder(awayTeam, matchResults, matches);
        if (resolved) awayTeam = resolved;
      }

      if (result.home_score > result.away_score) {
        return homeTeam;
      } else if (result.away_score > result.home_score) {
        return awayTeam;
      }
      return homeTeam; // Penalties - home wins
    }
    return null;
  }

  // Handle "Loser Match X" pattern
  const loserMatchNum = placeholder.match(/Loser Match (\d+)/);
  if (loserMatchNum) {
    const matchId = loserMatchNum[1];
    const result = matchResults.get(matchId);
    const match = matches.find(m => m.match_id === matchId);
    
    if (result && match) {
      let homeTeam = match.home_team;
      let awayTeam = match.away_team;
      
      if (homeTeam.includes('Winner') || homeTeam.includes('Runner') || 
          homeTeam.includes('Group') || homeTeam.includes('3rd')) {
        const resolved = resolveTeamPlaceholder(homeTeam, matchResults, matches);
        if (resolved) homeTeam = resolved;
      }
      if (awayTeam.includes('Winner') || awayTeam.includes('Runner') || 
          awayTeam.includes('Group') || awayTeam.includes('3rd')) {
        const resolved = resolveTeamPlaceholder(awayTeam, matchResults, matches);
        if (resolved) awayTeam = resolved;
      }

      if (result.home_score < result.away_score) {
        return homeTeam;
      } else if (result.away_score < result.home_score) {
        return awayTeam;
      }
      return awayTeam; // Penalties - away loses
    }
    return null;
  }

  return null;
}

/**
 * Calculate group standings from match results
 */
export function calculateGroupStandings(
  groupMatches: Match[],
  matchResults: Map<string, MatchResult>,
  allMatches: Match[]
): GroupStanding[] {
  const standings = new Map<string, GroupStanding>();

  // Helper to get resolved team name for a match
  const getResolved = (placeholder: string) => {
    return resolveTeamPlaceholder(placeholder, matchResults, allMatches) || placeholder;
  };

  // Initialize standings for all teams in the group
  for (const match of groupMatches) {
    const homeTeam = getResolved(match.home_team);
    const awayTeam = getResolved(match.away_team);

    for (const team of [homeTeam, awayTeam]) {
      if (team && !standings.has(team)) {
        standings.set(team, {
          team,
          played: 0,
          won: 0,
          drawn: 0,
          lost: 0,
          goalsFor: 0,
          goalsAgainst: 0,
          goalDiff: 0,
          points: 0,
        });
      }
    }
  }

  // Process match results
  for (const match of groupMatches) {
    const result = matchResults.get(match.match_id);
    if (!result) continue;

    const homeTeam = getResolved(match.home_team);
    const awayTeam = getResolved(match.away_team);
    
    const homeStanding = standings.get(homeTeam);
    const awayStanding = standings.get(awayTeam);

    if (homeStanding && awayStanding) {
      homeStanding.played++;
      awayStanding.played++;
      homeStanding.goalsFor += result.home_score;
      homeStanding.goalsAgainst += result.away_score;
      awayStanding.goalsFor += result.away_score;
      awayStanding.goalsAgainst += result.home_score;

      if (result.home_score > result.away_score) {
        homeStanding.won++;
        homeStanding.points += 3;
        awayStanding.lost++;
      } else if (result.away_score > result.home_score) {
        awayStanding.won++;
        awayStanding.points += 3;
        homeStanding.lost++;
      } else {
        homeStanding.drawn++;
        awayStanding.drawn++;
        homeStanding.points++;
        awayStanding.points++;
      }

      homeStanding.goalDiff = homeStanding.goalsFor - homeStanding.goalsAgainst;
      awayStanding.goalDiff = awayStanding.goalsFor - awayStanding.goalsAgainst;
    }
  }

  // Sort by points, then goal difference, then goals scored
  return Array.from(standings.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.goalDiff !== a.goalDiff) return b.goalDiff - a.goalDiff;
    return b.goalsFor - a.goalsFor;
  });
}

/**
 * Simulate all matches in order using random outcomes
 */
export function simulateAllMatches(
  matches: Match[],
  predictor: Predictor,
  existingResults: Map<string, MatchResult>
): Map<string, MatchResult> {
  return runTournamentSimulation(matches, predictor, existingResults, false);
}

/**
 * Predict all matches using most likely outcomes (deterministic)
 */
export function predictAllMatches(
  matches: Match[],
  predictor: Predictor,
  existingResults: Map<string, MatchResult>
): Map<string, MatchResult> {
  return runTournamentSimulation(matches, predictor, existingResults, true);
}

/**
 * Run tournament simulation
 * @param useMostLikely - if true, use most likely outcome; if false, use random simulation
 */
function runTournamentSimulation(
  matches: Match[],
  predictor: Predictor,
  existingResults: Map<string, MatchResult>,
  useMostLikely: boolean
): Map<string, MatchResult> {
  const results = new Map(existingResults);
  const allMatches = [...matches];

  // Sort matches by date
  allMatches.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

  // Multiple passes to resolve dependencies
  let resolved = true;
  let maxIterations = 10;
  
  while (resolved && maxIterations > 0) {
    resolved = false;
    maxIterations--;

    for (const match of allMatches) {
      // Skip if we already have a result
      if (results.has(match.match_id)) continue;

      // Resolve team names
      let homeTeam = match.home_team;
      let awayTeam = match.away_team;

      // Check if this is a knockout match
      const isKnockout = match.stage !== undefined || 
                         match.home_team.includes('Winner') || 
                         match.home_team.includes('Loser');

      if (homeTeam.includes('Winner') || homeTeam.includes('Runner') || 
          homeTeam.includes('Loser') || homeTeam.includes('3rd') || homeTeam.includes('Group')) {
        const resolvedTeam = resolveTeamPlaceholder(homeTeam, results, allMatches);
        if (!resolvedTeam) continue; // Can't resolve yet
        homeTeam = resolvedTeam;
      }

      if (awayTeam.includes('Winner') || awayTeam.includes('Runner') || 
          awayTeam.includes('Loser') || awayTeam.includes('3rd') || awayTeam.includes('Group')) {
        const resolvedTeam = resolveTeamPlaceholder(awayTeam, results, allMatches);
        if (!resolvedTeam) continue; // Can't resolve yet
        awayTeam = resolvedTeam;
      }

      // Get prediction
      const probs = predictor.predictMatch(homeTeam, awayTeam, true);
      
      // Determine outcome
      let outcome: 'home' | 'draw' | 'away';
      let homeScore: number;
      let awayScore: number;

      if (useMostLikely) {
        outcome = predictor.getMostLikelyOutcome(probs, isKnockout);
        const score = predictor.getPredictedScore(outcome);
        homeScore = score.homeScore;
        awayScore = score.awayScore;
      } else {
        outcome = predictor.simulateMatchOutcome(probs);
        const score = predictor.simulateScore(outcome);
        homeScore = score.homeScore;
        awayScore = score.awayScore;
      }

      // Store result
      results.set(match.match_id, {
        match_id: match.match_id,
        home_score: homeScore,
        away_score: awayScore,
        isSimulated: true,
      });

      // Update ELO
      predictor.updateAfterMatch(homeTeam, awayTeam, homeScore, awayScore, true);
      
      resolved = true; // We resolved at least one match
    }
  }

  return results;
}

/**
 * Get group winner and runner-up
 */
export function getGroupPositions(
  _group: string,
  groupMatches: Match[],
  matchResults: Map<string, MatchResult>,
  allMatches: Match[]
): { winner: string | null; runnerUp: string | null; third: string | null } {
  const standings = calculateGroupStandings(groupMatches, matchResults, allMatches);
  
  return {
    winner: standings[0]?.team ?? null,
    runnerUp: standings[1]?.team ?? null,
    third: standings[2]?.team ?? null,
  };
}

