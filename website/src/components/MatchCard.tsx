import { useState } from 'react';
import type { Match, Probabilities } from '../types';
import { ProbabilityBar } from './ProbabilityBar';
import { useTournament } from '../context/TournamentContext';
import './MatchCard.css';

interface MatchCardProps {
  match: Match;
  showVenue?: boolean;
  compact?: boolean;
}

export function MatchCard({ match, showVenue = true, compact = false }: MatchCardProps) {
  const { 
    getPrediction, 
    matchResults, 
    setMatchResult, 
    clearMatchResult,
    getResolvedTeam,
    predictor 
  } = useTournament();
  
  const [isEditing, setIsEditing] = useState(false);
  const [homeScore, setHomeScore] = useState('');
  const [awayScore, setAwayScore] = useState('');

  const result = matchResults.get(match.match_id);
  
  // Resolve team names if they're placeholders
  const homeTeam = match.home_team.includes('Winner') || match.home_team.includes('Runner')
    ? getResolvedTeam(match.home_team) ?? match.home_team
    : match.home_team;
  
  const awayTeam = match.away_team.includes('Winner') || match.away_team.includes('Runner')
    ? getResolvedTeam(match.away_team) ?? match.away_team
    : match.away_team;

  const teamsResolved = !homeTeam.includes('Winner') && !awayTeam.includes('Winner') &&
                        !homeTeam.includes('Runner') && !awayTeam.includes('Runner');

  // Get prediction
  let probabilities: Probabilities | null = null;
  if (teamsResolved) {
    probabilities = getPrediction(match.match_id, homeTeam, awayTeam);
  }

  // Get ELO ratings
  const homeElo = predictor?.getTeamElo(homeTeam);
  const awayElo = predictor?.getTeamElo(awayTeam);

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('en-US', { 
      weekday: 'short',
      month: 'short', 
      day: 'numeric',
      year: 'numeric'
    });
  };

  const handleSaveResult = () => {
    const home = parseInt(homeScore);
    const away = parseInt(awayScore);
    if (!isNaN(home) && !isNaN(away) && home >= 0 && away >= 0) {
      setMatchResult(match.match_id, home, away);
      setIsEditing(false);
    }
  };

  const handleClearResult = () => {
    clearMatchResult(match.match_id);
    setHomeScore('');
    setAwayScore('');
    setIsEditing(false);
  };

  return (
    <div className={`match-card ${compact ? 'compact' : ''} ${result ? 'has-result' : ''} ${result?.isSimulated ? 'simulated' : ''}`}>
      <div className="match-header">
        <span className="match-date">{formatDate(match.date)}</span>
        {match.notes && <span className="match-notes">{match.notes}</span>}
        {result && (
          <span className={`result-badge ${result.isSimulated ? 'simulated' : 'actual'}`}>
            {result.isSimulated ? 'Simulated' : 'Actual'}
          </span>
        )}
      </div>

      <div className="match-teams">
        <div className="team home">
          <span className="team-name">{homeTeam}</span>
          {teamsResolved && homeElo && (
            <span className="team-elo">{Math.round(homeElo)}</span>
          )}
        </div>
        
        {result ? (
          <div className="match-score">
            <span className="score">{result.home_score}</span>
            <span className="separator">-</span>
            <span className="score">{result.away_score}</span>
          </div>
        ) : (
          <div className="match-vs">VS</div>
        )}
        
        <div className="team away">
          <span className="team-name">{awayTeam}</span>
          {teamsResolved && awayElo && (
            <span className="team-elo">{Math.round(awayElo)}</span>
          )}
        </div>
      </div>

      {probabilities && teamsResolved && !result && (
        <div className="match-prediction">
          <ProbabilityBar 
            probabilities={probabilities} 
            homeTeam={homeTeam} 
            awayTeam={awayTeam}
            showLabels={!compact}
            compact={compact}
          />
        </div>
      )}

      {showVenue && match.venue && (
        <div className="match-venue">
          <span className="venue-icon">📍</span>
          {match.venue}
        </div>
      )}

      {/* Result entry controls */}
      {teamsResolved && (
        <div className="match-controls">
          {isEditing ? (
            <div className="score-input">
              <input
                type="number"
                min="0"
                max="20"
                value={homeScore}
                onChange={(e) => setHomeScore(e.target.value)}
                placeholder="H"
              />
              <span>-</span>
              <input
                type="number"
                min="0"
                max="20"
                value={awayScore}
                onChange={(e) => setAwayScore(e.target.value)}
                placeholder="A"
              />
              <button className="btn-save" onClick={handleSaveResult}>Save</button>
              <button className="btn-cancel" onClick={() => setIsEditing(false)}>Cancel</button>
            </div>
          ) : (
            <div className="control-buttons">
              <button 
                className="btn-edit" 
                onClick={() => {
                  setIsEditing(true);
                  if (result) {
                    setHomeScore(result.home_score.toString());
                    setAwayScore(result.away_score.toString());
                  }
                }}
              >
                {result ? 'Edit Result' : 'Enter Result'}
              </button>
              {result && (
                <button className="btn-clear" onClick={handleClearResult}>
                  Clear
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {!teamsResolved && (
        <div className="match-pending">
          Waiting for previous matches to complete
        </div>
      )}
    </div>
  );
}

