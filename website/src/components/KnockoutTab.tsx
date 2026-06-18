import { useState } from 'react';
import type { Match, Probabilities } from '../types';
import { useTournament } from '../context/TournamentContext';
import './KnockoutTab.css';

interface BracketMatchProps {
  match: Match;
  round: string;
}

function BracketMatch({ match, round }: BracketMatchProps) {
  const { matchResults, getPrediction, getResolvedTeam, predictor } = useTournament();
  const [showTooltip, setShowTooltip] = useState(false);

  const result = matchResults.get(match.match_id);

  // Resolve team names
  const homeTeam = getResolvedTeam(match.home_team) ?? match.home_team;
  const awayTeam = getResolvedTeam(match.away_team) ?? match.away_team;

  const isPlaceholder = homeTeam.includes('Winner') || homeTeam.includes('Runner') || 
                        homeTeam.includes('Loser') || homeTeam.includes('Group') ||
                        awayTeam.includes('Winner') || awayTeam.includes('Runner') ||
                        awayTeam.includes('Loser') || awayTeam.includes('Group');

  // Get prediction if teams are resolved
  let probs: Probabilities | null = null;
  if (!isPlaceholder) {
    probs = getPrediction(match.match_id, homeTeam, awayTeam);
  }

  const getWinner = () => {
    if (!result) return null;
    if (result.home_score > result.away_score) return homeTeam;
    if (result.away_score > result.home_score) return awayTeam;
    return homeTeam; // Penalties go to home in simulation
  };

  const winner = getWinner();

  return (
    <div 
      className={`bracket-match ${round} ${result ? 'completed' : ''} ${isPlaceholder ? 'placeholder' : ''}`}
      onMouseEnter={() => setShowTooltip(true)}
      onMouseLeave={() => setShowTooltip(false)}
    >
      <div className={`bracket-team home ${winner === homeTeam ? 'winner' : ''}`}>
        <span className="team-name">{homeTeam}</span>
        {result && <span className="team-score">{result.home_score}</span>}
        {!result && predictor && !isPlaceholder && (
          <span className="team-elo">{Math.round(predictor.getTeamElo(homeTeam))}</span>
        )}
      </div>
      <div className={`bracket-team away ${winner === awayTeam ? 'winner' : ''}`}>
        <span className="team-name">{awayTeam}</span>
        {result && <span className="team-score">{result.away_score}</span>}
        {!result && predictor && !isPlaceholder && (
          <span className="team-elo">{Math.round(predictor.getTeamElo(awayTeam))}</span>
        )}
      </div>

      {/* Probability tooltip */}
      {showTooltip && probs && !isPlaceholder && (
        <div className="probability-tooltip">
          <div className="tooltip-header">Match Prediction</div>
          <div className="tooltip-probs">
            <div className="prob-row">
              <span className="prob-team">{homeTeam}</span>
              <span className="prob-value home">{Math.round(probs.home_win * 100)}%</span>
            </div>
            <div className="prob-row">
              <span className="prob-team">Draw</span>
              <span className="prob-value draw">{Math.round(probs.draw * 100)}%</span>
            </div>
            <div className="prob-row">
              <span className="prob-team">{awayTeam}</span>
              <span className="prob-value away">{Math.round(probs.away_win * 100)}%</span>
            </div>
          </div>
          <div className="tooltip-venue">{match.venue}</div>
        </div>
      )}
    </div>
  );
}

export function KnockoutTab() {
  const { matchCategories, isLoading } = useTournament();

  if (isLoading) {
    return <div className="loading">Loading knockout stage...</div>;
  }

  // Get knockout matches
  const knockoutCategory = matchCategories.find(
    cat => cat.category === 'World Cup 2026' && cat.sub_category === 'Knockout Stage'
  );

  if (!knockoutCategory) {
    return <div className="error">Knockout stage data not found</div>;
  }

  // Group matches by stage
  const stages: Record<string, Match[]> = {
    'Round of 32': [],
    'Round of 16': [],
    'Quarter-finals': [],
    'Semi-final': [],
    'Bronze Final': [],
    'Final': [],
  };

  knockoutCategory.matches.forEach(match => {
    if (match.stage && stages[match.stage]) {
      stages[match.stage].push(match);
    }
  });

  return (
    <div className="knockout-tab">
      <div className="tab-header">
        <h2>World Cup 2026 Knockout Stage</h2>
        <p>Hover over matches to see win probabilities</p>
      </div>

      <div className="bracket-container">
        {/* Round of 32 */}
        <div className="bracket-round round-32">
          <h3 className="round-title">Round of 32</h3>
          <div className="round-matches">
            {stages['Round of 32'].map(match => (
              <BracketMatch key={match.match_id} match={match} round="r32" />
            ))}
          </div>
        </div>

        {/* Round of 16 */}
        <div className="bracket-round round-16">
          <h3 className="round-title">Round of 16</h3>
          <div className="round-matches">
            {stages['Round of 16'].map(match => (
              <BracketMatch key={match.match_id} match={match} round="r16" />
            ))}
          </div>
        </div>

        {/* Quarter-finals */}
        <div className="bracket-round quarters">
          <h3 className="round-title">Quarter-finals</h3>
          <div className="round-matches">
            {stages['Quarter-finals'].map(match => (
              <BracketMatch key={match.match_id} match={match} round="qf" />
            ))}
          </div>
        </div>

        {/* Semi-finals */}
        <div className="bracket-round semis">
          <h3 className="round-title">Semi-finals</h3>
          <div className="round-matches">
            {stages['Semi-final'].map(match => (
              <BracketMatch key={match.match_id} match={match} round="sf" />
            ))}
          </div>
        </div>

        {/* Finals */}
        <div className="bracket-round finals">
          <h3 className="round-title">Finals</h3>
          <div className="round-matches finals-matches">
            <div className="bronze-final">
              <span className="final-label">Bronze Final</span>
              {stages['Bronze Final'].map(match => (
                <BracketMatch key={match.match_id} match={match} round="bronze" />
              ))}
            </div>
            <div className="grand-final">
              <span className="final-label">🏆 World Cup Final</span>
              {stages['Final'].map(match => (
                <BracketMatch key={match.match_id} match={match} round="final" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

