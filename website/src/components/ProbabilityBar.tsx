import type { Probabilities } from '../types';
import './ProbabilityBar.css';

interface ProbabilityBarProps {
  probabilities: Probabilities;
  homeTeam: string;
  awayTeam: string;
  showLabels?: boolean;
  compact?: boolean;
}

export function ProbabilityBar({ 
  probabilities, 
  homeTeam, 
  awayTeam, 
  showLabels = true,
  compact = false 
}: ProbabilityBarProps) {
  const { home_win, draw, away_win } = probabilities;
  
  // Calculate percentages
  const homePercent = Math.round(home_win * 100);
  const drawPercent = Math.round(draw * 100);
  const awayPercent = Math.round(away_win * 100);

  return (
    <div className={`probability-bar ${compact ? 'compact' : ''}`}>
      {showLabels && (
        <div className="probability-labels">
          <span className="team-label home">{homeTeam}</span>
          <span className="draw-label">Draw</span>
          <span className="team-label away">{awayTeam}</span>
        </div>
      )}
      <div className="bar-container">
        <div 
          className="bar-segment home" 
          style={{ width: `${homePercent}%` }}
          title={`${homeTeam} win: ${homePercent}%`}
        >
          {homePercent >= 15 && <span>{homePercent}%</span>}
        </div>
        <div 
          className="bar-segment draw" 
          style={{ width: `${drawPercent}%` }}
          title={`Draw: ${drawPercent}%`}
        >
          {drawPercent >= 12 && <span>{drawPercent}%</span>}
        </div>
        <div 
          className="bar-segment away" 
          style={{ width: `${awayPercent}%` }}
          title={`${awayTeam} win: ${awayPercent}%`}
        >
          {awayPercent >= 15 && <span>{awayPercent}%</span>}
        </div>
      </div>
      {!compact && (
        <div className="probability-values">
          <span className="value home">{homePercent}%</span>
          <span className="value draw">{drawPercent}%</span>
          <span className="value away">{awayPercent}%</span>
        </div>
      )}
    </div>
  );
}

