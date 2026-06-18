import type { TabType } from '../types';
import './Tabs.css';

interface TabsProps {
  activeTab: TabType;
  onTabChange: (tab: TabType) => void;
}

export function Tabs({ activeTab, onTabChange }: TabsProps) {
  const tabs: { id: TabType; label: string; icon: string }[] = [
    { id: 'qualifiers', label: 'Qualifiers', icon: '🎯' },
    { id: 'groups', label: 'Group Stage', icon: '⚽' },
    { id: 'knockout', label: 'Knockout', icon: '🏆' },
    { id: 'probabilities', label: 'Win Probabilities', icon: '📊' },
    { id: 'netherlands', label: 'Netherlands Path', icon: '🇳🇱' },
  ];

  return (
    <div className="tabs">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          className={`tab ${activeTab === tab.id ? 'active' : ''}`}
          onClick={() => onTabChange(tab.id)}
        >
          <span className="tab-icon">{tab.icon}</span>
          <span className="tab-label">{tab.label}</span>
        </button>
      ))}
    </div>
  );
}

