import { useState } from 'react';
import { useTournament } from '../context/TournamentContext';
import { MatchCard } from './MatchCard';
import './QualifiersTab.css';

export function QualifiersTab() {
  const { matchCategories, isLoading } = useTournament();
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set(['Inter-confederation Play-offs', 'UEFA Play-offs']));

  if (isLoading) {
    return <div className="loading">Loading qualifiers...</div>;
  }

  // Get qualifier matches
  const qualifierCategories = matchCategories.filter(cat => cat.category === 'Qualifiers');

  const toggleSection = (section: string) => {
    setExpandedSections(prev => {
      const next = new Set(prev);
      if (next.has(section)) {
        next.delete(section);
      } else {
        next.add(section);
      }
      return next;
    });
  };

  return (
    <div className="qualifiers-tab">
      <div className="tab-header">
        <h2>World Cup 2026 Qualifiers</h2>
        <p>Play-off matches to determine final World Cup participants</p>
      </div>

      {qualifierCategories.map((category) => (
        <div key={category.sub_category} className="qualifier-section">
          <button 
            className={`section-header ${expandedSections.has(category.sub_category) ? 'expanded' : ''}`}
            onClick={() => toggleSection(category.sub_category)}
          >
            <span className="section-title">{category.sub_category}</span>
            <span className="section-count">{category.matches.length} matches</span>
            <span className="section-chevron">▼</span>
          </button>
          
          {expandedSections.has(category.sub_category) && (
            <div className="section-content">
              {/* Group matches by path/round */}
              {category.sub_category === 'UEFA Play-offs' ? (
                <div className="uefa-paths">
                  {['A', 'B', 'C', 'D'].map(path => {
                    const pathMatches = category.matches.filter(m => 
                      m.match_id.includes(`UEFA_${path}_`)
                    );
                    return (
                      <div key={path} className="path-group">
                        <h4 className="path-title">Path {path}</h4>
                        <div className="path-matches">
                          {pathMatches.map(match => (
                            <MatchCard key={match.match_id} match={match} />
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="matches-list">
                  {/* Semi-finals */}
                  <div className="round-group">
                    <h4 className="round-title">Semi-finals</h4>
                    {category.matches
                      .filter(m => m.match_id.includes('SF'))
                      .map(match => (
                        <MatchCard key={match.match_id} match={match} />
                      ))}
                  </div>
                  
                  {/* Finals */}
                  <div className="round-group">
                    <h4 className="round-title">Finals</h4>
                    {category.matches
                      .filter(m => m.match_id.includes('_F_'))
                      .map(match => (
                        <MatchCard key={match.match_id} match={match} />
                      ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

