import { useTournament } from '../context/TournamentContext';
import './ProbabilityTab.css';

export function ProbabilityTab() {
  const { simulationStats, isLoading, runProbsSimulation } = useTournament();

  if (isLoading && simulationStats.length === 0) {
    return <div className="loading">Calculating tournament probabilities...</div>;
  }

  // Sort by win probability
  const sortedStats = [...simulationStats].sort((a, b) => b.winProb - a.winProb).slice(0, 32);

  return (
    <div className="probability-tab">
      <div className="tab-header">
        <h2>Tournament Win Probabilities</h2>
        <p>Based on 100+ simulations using the AI model</p>
        <button 
          className="btn-refresh" 
          onClick={() => runProbsSimulation(1000)}
          disabled={isLoading}
        >
          {isLoading ? 'Simulating...' : '🔄 Recalculate (1000 simulations)'}
        </button>
      </div>

      <div className="stats-container">
        <div className="stats-grid">
          {sortedStats.map((stats, idx) => (
            <div key={stats.team} className="team-prob-card">
              <div className="team-rank">#{idx + 1}</div>
              <div className="team-info">
                <span className="team-name">{stats.team}</span>
                <div className="prob-bars">
                  <div className="prob-item">
                    <div className="prob-label">
                      <span>Win Cup</span>
                      <span>{(stats.winProb * 100).toFixed(1)}%</span>
                    </div>
                    <div className="bar-bg">
                      <div className="bar-fill win" style={{ width: `${stats.winProb * 100}%` }}></div>
                    </div>
                  </div>
                  <div className="prob-item">
                    <div className="prob-label">
                      <span>Reach Final</span>
                      <span>{(stats.finalProb * 100).toFixed(1)}%</span>
                    </div>
                    <div className="bar-bg">
                      <div className="bar-fill final" style={{ width: `${stats.finalProb * 100}%` }}></div>
                    </div>
                  </div>
                  <div className="prob-item">
                    <div className="prob-label">
                      <span>Reach Semis</span>
                      <span>{(stats.sfProb * 100).toFixed(1)}%</span>
                    </div>
                    <div className="bar-bg">
                      <div className="bar-fill semis" style={{ width: `${stats.sfProb * 100}%` }}></div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

