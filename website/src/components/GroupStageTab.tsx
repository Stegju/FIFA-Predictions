import { useState } from 'react';
import { useTournament } from '../context/TournamentContext';
import { GroupCard } from './GroupCard';
import './GroupStageTab.css';

export function GroupStageTab() {
  const { matchCategories, isLoading } = useTournament();
  const [expandedGroup, setExpandedGroup] = useState<string | null>(null);

  if (isLoading) {
    return <div className="loading">Loading group stage...</div>;
  }

  // Get group stage matches
  const groupStageCategory = matchCategories.find(
    cat => cat.category === 'World Cup 2026' && cat.sub_category === 'Group Stage'
  );

  if (!groupStageCategory) {
    return <div className="error">Group stage data not found</div>;
  }

  // Group matches by group letter
  const groups = new Map<string, typeof groupStageCategory.matches>();
  groupStageCategory.matches.forEach(match => {
    if (match.group) {
      if (!groups.has(match.group)) {
        groups.set(match.group, []);
      }
      groups.get(match.group)!.push(match);
    }
  });

  // Sort groups alphabetically
  const sortedGroups = Array.from(groups.entries()).sort((a, b) => 
    a[0].localeCompare(b[0])
  );

  const handleGroupToggle = (group: string) => {
    setExpandedGroup(prev => prev === group ? null : group);
  };

  return (
    <div className="groupstage-tab">
      <div className="tab-header">
        <h2>World Cup 2026 Group Stage</h2>
        <p>12 groups, 48 teams competing for knockout stage spots</p>
      </div>

      <div className="groups-grid">
        {sortedGroups.map(([group, matches]) => (
          <GroupCard
            key={group}
            group={group}
            matches={matches}
            isExpanded={expandedGroup === group}
            onToggle={() => handleGroupToggle(group)}
          />
        ))}
      </div>
    </div>
  );
}

