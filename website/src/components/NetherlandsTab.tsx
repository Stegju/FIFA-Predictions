import { useTournament } from '../context/TournamentContext';
import './NetherlandsTab.css';

export function NetherlandsTab() {
  const { simulationStats, isLoading } = useTournament();

  const stats = simulationStats.find(s => s.team === 'Netherlands');

  if (isLoading && !stats) {
    return <div className="loading">Analyzing Netherlands' path...</div>;
  }

  if (!stats) {
    return <div className="error">Netherlands stats not found in simulation.</div>;
  }

  const stages = [
    { label: 'Round of 32', prob: stats.r32Prob },
    { label: 'Round of 16', prob: stats.r16Prob },
    { label: 'Quarter-finals', prob: stats.qfProb },
    { label: 'Semi-finals', prob: stats.sfProb },
    { label: 'Final', prob: stats.finalProb },
    { label: 'Winner', prob: stats.winProb },
  ];

  return (
    <div className="netherlands-tab">
      <div className="tab-header">
        <div className="flag-banner">🇳🇱</div>
        <h2>Netherlands: Tournament Path</h2>
        <p>Predicted probability of reaching each knockout stage</p>
      </div>

      <div className="path-visualization">
        {stages.map((stage, idx) => (
          <div key={stage.label} className="path-stage">
            <div className="stage-info">
              <span className="stage-label">{stage.label}</span>
              <span className="stage-prob">{(stage.prob * 100).toFixed(1)}%</span>
            </div>
            <div className="stage-progress-container">
              <div 
                className="stage-progress-bar" 
                style={{ width: `${stage.prob * 100}%`, opacity: 0.3 + (stage.prob * 0.7) }}
              ></div>
            </div>
            {idx < stages.length - 1 && (
              <div className="path-connector">
                <div className="connector-line"></div>
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="analysis-card">
        <h3>Expert Analysis</h3>
        <p>
          The Netherlands currently have a <strong>{(stats.winProb * 100).toFixed(1)}%</strong> chance of winning the tournament 
          according to the model. Their probability of reaching the final is <strong>{(stats.finalProb * 100).toFixed(1)}%</strong>.
        </p>
        <div className="info-grid">
          <div className="info-item">
            <label>ELO Rating</label>
            <span>High Tier</span>
          </div>
          <div className="info-item">
            <label>Group Status</label>
            <span>Favorites</span>
          </div>
        </div>
      </div>
    </div>
  );
}

