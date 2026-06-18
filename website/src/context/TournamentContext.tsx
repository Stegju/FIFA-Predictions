import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type { Match, MatchCategory, MatchResult, InitialState, Probabilities, TeamProbabilityStats } from '../types';
import { Predictor } from '../lib/predictor';
import { simulateAllMatches, predictAllMatches, resolveTeamPlaceholder, runMultiSimulation } from '../lib/simulator';

interface TournamentContextType {
  // Data
  matchCategories: MatchCategory[];
  predictor: Predictor | null;
  isLoading: boolean;
  error: string | null;
  
  // Results
  matchResults: Map<string, MatchResult>;
  simulationStats: TeamProbabilityStats[];
  
  // Actions
  setMatchResult: (matchId: string, homeScore: number, awayScore: number) => void;
  clearMatchResult: (matchId: string) => void;
  simulateTournament: () => void;
  resetTournament: () => void;
  runProbsSimulation: (iterations?: number) => void;
  
  // Helpers
  getPrediction: (matchId: string, homeTeam?: string, awayTeam?: string) => Probabilities | null;
  getResolvedTeam: (placeholder: string) => string | null;
  getAllMatches: () => Match[];
}

const TournamentContext = createContext<TournamentContextType | null>(null);

export function TournamentProvider({ children }: { children: React.ReactNode }) {
  const [matchCategories, setMatchCategories] = useState<MatchCategory[]>([]);
  const [initialState, setInitialState] = useState<InitialState | null>(null);
  const [predictor, setPredictor] = useState<Predictor | null>(null);
  const [matchResults, setMatchResults] = useState<Map<string, MatchResult>>(new Map());
  const [simulationStats, setSimulationStats] = useState<TeamProbabilityStats[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const getAllMatches = useCallback((): Match[] => {
    return matchCategories.flatMap(cat => cat.matches);
  }, [matchCategories]);

  // Load data on mount and auto-predict tournament
  useEffect(() => {
    async function loadData() {
      try {
        setIsLoading(true);
        console.log('Loading match data...');
        
        // Load matches
        const matchesResponse = await fetch('/matches.json');
        if (!matchesResponse.ok) {
          throw new Error(`Failed to load matches: ${matchesResponse.status}`);
        }
        const matchesData: MatchCategory[] = await matchesResponse.json();
        console.log('Matches loaded:', matchesData.length, 'categories');
        setMatchCategories(matchesData);
        
        // Load initial state
        console.log('Loading initial state...');
        const stateResponse = await fetch('/initial_state.json');
        if (!stateResponse.ok) {
          throw new Error(`Failed to load initial state: ${stateResponse.status}`);
        }
        const stateData: InitialState = await stateResponse.json();
        console.log('Initial state loaded:', Object.keys(stateData.elo_ratings).length, 'teams');
        setInitialState(stateData);
        
        // Create predictor
        console.log('Creating predictor...');
        const pred = new Predictor(stateData);
        
        // Auto-predict entire tournament using most likely outcomes
        console.log('Predicting tournament...');
        const allMatches = matchesData.flatMap(cat => cat.matches);
        const predictions = predictAllMatches(allMatches, pred, new Map());
        console.log('Predicted', predictions.size, 'matches');
        
        setMatchResults(predictions);
        setPredictor(pred);

        // Run an initial batch of simulations for stats
        console.log('Running initial simulations for distribution...');
        const stats = runMultiSimulation(allMatches, pred, 500);
        setSimulationStats(stats);
        
        console.log('Data loading complete!');
        setIsLoading(false);
      } catch (err) {
        console.error('Error loading data:', err);
        setError(err instanceof Error ? err.message : 'Failed to load data');
        setIsLoading(false);
      }
    }
    
    loadData();
  }, []);

  const runProbsSimulation = useCallback((iterations: number = 1000) => {
    if (!predictor) return;
    setIsLoading(true);
    // Use setTimeout to allow UI to show loading state
    setTimeout(() => {
      const stats = runMultiSimulation(getAllMatches(), predictor, iterations);
      setSimulationStats(stats);
      setIsLoading(false);
    }, 100);
  }, [predictor, getAllMatches]);

  const setMatchResult = useCallback((matchId: string, homeScore: number, awayScore: number) => {
    setMatchResults(prev => {
      const next = new Map(prev);
      next.set(matchId, {
        match_id: matchId,
        home_score: homeScore,
        away_score: awayScore,
        isSimulated: false,
      });
      return next;
    });

    // Update predictor ELO if we have actual teams
    if (predictor) {
      const match = getAllMatches().find(m => m.match_id === matchId);
      if (match && !match.home_team.includes('Winner') && !match.away_team.includes('Winner')) {
        predictor.updateAfterMatch(match.home_team, match.away_team, homeScore, awayScore, true);
      }
    }
  }, [predictor, getAllMatches]);

  const clearMatchResult = useCallback((matchId: string) => {
    setMatchResults(prev => {
      const next = new Map(prev);
      next.delete(matchId);
      return next;
    });
  }, []);

  const simulateTournament = useCallback(() => {
    if (!predictor || !initialState) return;

    // Clone predictor for simulation
    const simPredictor = new Predictor(initialState);
    
    // Apply existing manual results first
    const manualResults = new Map<string, MatchResult>();
    matchResults.forEach((result, id) => {
      if (!result.isSimulated) {
        manualResults.set(id, result);
      }
    });

    // Simulate all matches with random variation
    const allResults = simulateAllMatches(getAllMatches(), simPredictor, manualResults);
    
    setMatchResults(allResults);
    setPredictor(simPredictor);
  }, [predictor, initialState, matchResults, getAllMatches]);

  const resetTournament = useCallback(() => {
    if (initialState) {
      // Reset and re-predict using most likely outcomes
      const newPredictor = new Predictor(initialState);
      const allMatches = matchCategories.flatMap(cat => cat.matches);
      const predictions = predictAllMatches(allMatches, newPredictor, new Map());
      
      setMatchResults(predictions);
      setPredictor(newPredictor);
    }
  }, [initialState, matchCategories]);

  const getPrediction = useCallback((
    matchId: string, 
    homeTeam?: string, 
    awayTeam?: string
  ): Probabilities | null => {
    if (!predictor) return null;

    // Try pre-computed prediction first
    const precomputed = predictor.getPrecomputedPrediction(matchId);
    if (precomputed) return precomputed;

    // Calculate on the fly if teams are provided
    if (homeTeam && awayTeam) {
      return predictor.predictMatch(homeTeam, awayTeam, true);
    }

    return null;
  }, [predictor]);

  const getResolvedTeam = useCallback((placeholder: string): string | null => {
    return resolveTeamPlaceholder(placeholder, matchResults, getAllMatches());
  }, [matchResults, getAllMatches]);

  const value: TournamentContextType = {
    matchCategories,
    predictor,
    isLoading,
    error,
    matchResults,
    simulationStats,
    setMatchResult,
    clearMatchResult,
    simulateTournament,
    resetTournament,
    runProbsSimulation,
    getPrediction,
    getResolvedTeam,
    getAllMatches,
  };

  return (
    <TournamentContext.Provider value={value}>
      {children}
    </TournamentContext.Provider>
  );
}

export function useTournament() {
  const context = useContext(TournamentContext);
  if (!context) {
    throw new Error('useTournament must be used within a TournamentProvider');
  }
  return context;
}

