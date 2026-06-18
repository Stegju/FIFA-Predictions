import type { Match } from '../types';
import { useTournament } from '../context/TournamentContext';
import { calculateGroupStandings } from '../lib/simulator';
import './GroupCard.css';

interface GroupCardProps {
  group: string;
  matches: Match[];
  isExpanded: boolean;
  onToggle: () => void;
}

export function GroupCard({ group, matches, isExpanded, onToggle }: GroupCardProps) {
  const { matchResults, getPrediction, predictor, getResolvedTeam, getAllMatches } = useTournament();

  const allMatches = getAllMatches();

  // Get teams in group (resolved)
  const teams = new Set<string>();
  matches.forEach(m => {
    const home = getResolvedTeam(m.home_team) || m.home_team;
    const away = getResolvedTeam(m.away_team) || m.away_team;
    if (home) teams.add(home);
    if (away) teams.add(away);
  });

  // Calculate standings
  const standings = calculateGroupStandings(matches, matchResults, allMatches);

  // Count completed matches
  const completedMatches = matches.filter(m => matchResults.has(m.match_id)).length;

  return (
    <div className={`group-card ${isExpanded ? 'expanded' : ''}`}>
      <button className="group-header" onClick={onToggle}>
        <span className="group-name">Group {group}</span>
        <div className="group-teams">
          {Array.from(teams).slice(0, 4).map(team => (
            <span key={team} className="team-badge">{team}</span>
          ))}
        </div>
        <div className="group-meta">
          <span className="group-progress">
            {completedMatches}/{matches.length}
          </span>
          <span className="group-chevron">▼</span>
        </div>
      </button>

      {isExpanded && (
        <div className="group-content">
          {/* Standings Table */}
          <div className="standings-section">
            <h4 className="section-label">Standings</h4>
            <div className="table-container">
              <table className="standings-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Team</th>
                    <th>P</th>
                    <th>W</th>
                    <th>D</th>
                    <th>L</th>
                    <th>GF</th>
                    <th>GA</th>
                    <th>GD</th>
                    <th>Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {standings.map((standing, idx) => (
                    <tr 
                      key={standing.team} 
                      className={idx < 2 ? 'qualified' : idx === 2 ? 'playoff' : ''}
                    >
                      <td className="position">{idx + 1}</td>
                      <td className="team-cell">
                        <span className="team-name">{standing.team}</span>
                        {predictor && (
                          <span className="team-elo">
                            {Math.round(predictor.getTeamElo(standing.team))}
                          </span>
                        )}
                      </td>
                      <td>{standing.played}</td>
                      <td>{standing.won}</td>
                      <td>{standing.drawn}</td>
                      <td>{standing.lost}</td>
                      <td>{standing.goalsFor}</td>
                      <td>{standing.goalsAgainst}</td>
                      <td className={standing.goalDiff > 0 ? 'positive' : standing.goalDiff < 0 ? 'negative' : ''}>
                        {standing.goalDiff > 0 ? '+' : ''}{standing.goalDiff}
                      </td>
                      <td className="points">{standing.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="standings-legend">
              <span className="legend-item qualified">Top 2: Advance</span>
              <span className="legend-item playoff">Best 3rd place</span>
            </div>
          </div>

          {/* Matches */}
          <div className="matches-section">
            <h4 className="section-label">Predicted Results</h4>
            <div className="group-matches">
              {matches.map(match => {
                const result = matchResults.get(match.match_id);
                const homeTeam = getResolvedTeam(match.home_team) || match.home_team;
                const awayTeam = getResolvedTeam(match.away_team) || match.away_team;
                
                return (
                  <div key={match.match_id} className={`group-match ${result ? 'completed' : ''}`}>
                    <div className="match-time">
                      {new Date(match.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </div>
                    <div className="match-main">
                      <div className="match-team home">
                        <span className="name">{homeTeam}</span>
                        {result && <span className="score">{result.home_score}</span>}
                      </div>
                      <div className="match-vs-score">
                        {result ? ":" : "vs"}
                      </div>
                      <div className="match-team away">
                        {result && <span className="score">{result.away_score}</span>}
                        <span className="name">{awayTeam}</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

