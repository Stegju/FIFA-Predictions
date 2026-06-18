import { useState } from 'react';
import { TournamentProvider, useTournament } from './context/TournamentContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Tabs } from './components/Tabs';
import { QualifiersTab } from './components/QualifiersTab';
import { GroupStageTab } from './components/GroupStageTab';
import { KnockoutTab } from './components/KnockoutTab';
import { ProbabilityTab } from './components/ProbabilityTab';
import { NetherlandsTab } from './components/NetherlandsTab';
import type { TabType } from './types';
import './App.css';

function AppContent() {
  const [activeTab, setActiveTab] = useState<TabType>('qualifiers');
  const { isLoading, error, simulateTournament, resetTournament, matchResults } = useTournament();

  if (isLoading) {
    return (
      <div className="app loading-state">
        <div className="loading-message">
          <div className="loading-spinner">⚽</div>
          <h2>Loading World Cup 2026 Predictions</h2>
          <p>Preparing match data and ELO ratings...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="app error-state">
        <div className="error-message">
          <h2>Error Loading Data</h2>
          <p>{error}</p>
        </div>
      </div>
    );
  }

  const simulatedCount = Array.from(matchResults.values()).filter(r => r.isSimulated).length;
  const actualCount = Array.from(matchResults.values()).filter(r => !r.isSimulated).length;

  return (
    <div className="app">
      <header className="app-header">
        <div className="header-content">
          <div className="logo">
            <span className="logo-icon">⚽</span>
            <div className="logo-text">
              <h1>FIFA World Cup 2026</h1>
              <span className="logo-subtitle">AI Predictions</span>
            </div>
          </div>
          <div className="header-actions">
            <div className="results-counter">
              {actualCount > 0 && (
                <span className="counter actual">{actualCount} actual</span>
              )}
              {simulatedCount > 0 && (
                <span className="counter simulated">{simulatedCount} predicted</span>
              )}
            </div>
            <button 
              className="btn-simulate" 
              onClick={simulateTournament}
              disabled={isLoading}
              title="Re-run with random variation"
            >
              🎲 Randomize
            </button>
            <button 
              className="btn-reset" 
              onClick={resetTournament}
              disabled={isLoading}
              title="Reset to most likely predictions"
            >
              ↺ Reset to Predictions
            </button>
          </div>
        </div>
      </header>

      <main className="app-main">
        <Tabs activeTab={activeTab} onTabChange={setActiveTab} />
        
        <div className="tab-content">
          {activeTab === 'qualifiers' && <QualifiersTab />}
          {activeTab === 'groups' && <GroupStageTab />}
          {activeTab === 'knockout' && <KnockoutTab />}
          {activeTab === 'probabilities' && <ProbabilityTab />}
          {activeTab === 'netherlands' && <NetherlandsTab />}
        </div>
      </main>

      <footer className="app-footer">
        <p>
          Predictions powered by XGBoost ML model trained on historical football data
        </p>
        <p className="footer-note">
          ELO ratings and predictions update dynamically as results are entered
        </p>
      </footer>
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <TournamentProvider>
        <AppContent />
      </TournamentProvider>
    </ErrorBoundary>
  );
}

export default App;
