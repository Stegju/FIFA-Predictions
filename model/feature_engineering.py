import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from typing import Dict, Tuple, Optional, List
import warnings
warnings.filterwarnings('ignore')

class OptimizedFootballFeatureEngineering:
    """
    Phase 3: Streamlined feature engineering keeping only high-value features.
    Focus on quality over quantity.
    """
    
    def __init__(self, 
                 initial_elo: float = 1500,
                 k_factor_base: float = 40,
                 home_advantage: float = 100,
                 fifa_rankings_path: str = 'data/fifa_ranking-2024-06-20.csv',
                 market_values_path: str = 'data/market_value.csv'):
        
        self.initial_elo = initial_elo
        self.k_factor_base = k_factor_base
        self.home_advantage = home_advantage
        
        # ELO tracking
        self.elo_history = {}
        self.match_counts = {}
        self.tournament_weights = self._get_tournament_weights()
        
        # Load external data
        print("Loading FIFA rankings...")
        self.fifa_rankings = self._load_fifa_rankings(fifa_rankings_path)
        print(f"✓ Loaded {len(self.fifa_rankings)} FIFA ranking records")
        
        print("Loading market values...")
        self.market_values = self._load_market_values(market_values_path)
        print(f"✓ Loaded {len(self.market_values)} market values")
        
        self.team_name_mapping = self._create_team_name_mapping()
        
    def _load_fifa_rankings(self, path: str) -> pd.DataFrame:
        """Load FIFA rankings"""
        df = pd.read_csv(path)
        df['rank_date'] = pd.to_datetime(df['rank_date'])
        df = df.sort_values(['country_full', 'rank_date'])
        return df
    
    def _load_market_values(self, path: str) -> pd.DataFrame:
        """Load market values"""
        df = pd.read_csv(path)
        return dict(zip(df['Country'], df['Value']))
    
    def _create_team_name_mapping(self) -> Dict[str, str]:
        """Team name standardization"""
        mapping = {
            'USA': 'United States',
            'United States': 'United States',
            'Korea Republic': 'South Korea',
            'South Korea': 'South Korea',
            'Korea DPR': 'North Korea',
            'IR Iran': 'Iran',
            'China PR': 'China',
            'Côte d\'Ivoire': 'Ivory Coast',
            'Ivory Coast': 'Ivory Coast',
            'Czechia': 'Czech Republic',
            'Czech Republic': 'Czech Republic',
            'Türkiye': 'Turkey',
            'Turkey': 'Turkey',
            'Turkiye': 'Turkey',
            'Czechoslovakia': 'Czech Republic',
            'Yugoslavia': 'Serbia',
            'Serbia and Montenegro': 'Serbia',
            'Soviet Union': 'Russia',
            'West Germany': 'Germany',
            'East Germany': 'Germany',
            'Republic of Ireland': 'Ireland',
        }
        return mapping
    
    def _standardize_team_name(self, team: str) -> str:
        """Standardize team name"""
        return self.team_name_mapping.get(team, team)
    
    def _get_fifa_ranking(self, team: str, match_date: pd.Timestamp) -> Tuple[float, float]:
        """Get FIFA ranking and points"""
        team_std = self._standardize_team_name(team)
        
        team_rankings = self.fifa_rankings[
            (self.fifa_rankings['country_full'] == team_std) |
            (self.fifa_rankings['country_full'] == team)
        ]
        
        team_rankings = team_rankings[team_rankings['rank_date'] <= match_date]
        
        if len(team_rankings) == 0:
            return None, None
        
        latest = team_rankings.sort_values('rank_date').iloc[-1]
        return float(latest['rank']), float(latest['total_points'])
    
    def _get_market_value(self, team: str) -> float:
        """Get market value"""
        team_std = self._standardize_team_name(team)
        
        if team_std in self.market_values:
            return self.market_values[team_std]
        elif team in self.market_values:
            return self.market_values[team]
        
        return None
    
    def _get_tournament_weights(self) -> Dict[str, float]:
        """Tournament importance weights"""
        weights = {
            'FIFA World Cup': 1.0,
            'FIFA World Cup qualification': 0.8,
            'UEFA Euro': 0.95,
            'UEFA Euro qualification': 0.75,
            'Copa América': 0.95,
            'Copa América qualification': 0.75,
            'African Cup of Nations': 0.9,
            'African Cup of Nations qualification': 0.7,
            'AFC Asian Cup': 0.9,
            'AFC Asian Cup qualification': 0.7,
            'CONCACAF Championship': 0.9,
            'CONCACAF Gold Cup': 0.85,
            'Confederations Cup': 0.85,
            'Friendly': 0.4,
        }
        return weights
    
    def _get_tournament_weight(self, tournament: str) -> float:
        """Get tournament weight"""
        tournament_lower = tournament.lower()
        
        for key, weight in self.tournament_weights.items():
            if key.lower() in tournament_lower:
                return weight
        
        if 'qualification' in tournament_lower or 'qualifying' in tournament_lower:
            return 0.7
        elif 'friendly' in tournament_lower:
            return 0.4
        else:
            return 0.6
    
    def _calculate_k_factor(self, team: str, match_date: pd.Timestamp, 
                           tournament_weight: float) -> float:
        """Adaptive K-factor"""
        match_count = self.match_counts.get(team, 0)
        
        if match_count < 30:
            experience_factor = 1.5
        elif match_count < 100:
            experience_factor = 1.2
        elif match_count < 300:
            experience_factor = 1.0
        else:
            experience_factor = 0.85
        
        if team in self.elo_history and len(self.elo_history[team]) > 0:
            last_match_date = self.elo_history[team][-1][0]
            days_since_last = (match_date - last_match_date).days
            
            if days_since_last > 365:
                break_factor = 1.4
            elif days_since_last > 180:
                break_factor = 1.2
            else:
                break_factor = 1.0
        else:
            break_factor = 1.0
        
        k = self.k_factor_base * experience_factor * break_factor * tournament_weight
        return k
    
    def _expected_score(self, elo_a: float, elo_b: float) -> float:
        """Expected score calculation"""
        return 1 / (1 + 10 ** ((elo_b - elo_a) / 400))
    
    def _get_elo_at_date(self, team: str, date: pd.Timestamp) -> float:
        """Get ELO at specific date"""
        if team not in self.elo_history:
            return self.initial_elo
        
        team_history = self.elo_history[team]
        
        for i in range(len(team_history) - 1, -1, -1):
            if team_history[i][0] < date:
                return team_history[i][1]
        
        return self.initial_elo
    
    def _update_elo(self, team: str, new_elo: float, date: pd.Timestamp):
        """Update ELO"""
        if team not in self.elo_history:
            self.elo_history[team] = []
        self.elo_history[team].append((date, new_elo))
    
    def _get_match_result(self, home_score: int, away_score: int, is_home: bool) -> float:
        """Convert match result to score"""
        if home_score > away_score:
            return 1.0 if is_home else 0.0
        elif home_score < away_score:
            return 0.0 if is_home else 1.0
        else:
            return 0.5
    
    # Helper methods for statistics
    def _calculate_form(self, history: list, n: int) -> float:
        if len(history) == 0:
            return 1.5
        recent = history[-n:] if len(history) >= n else history
        total_points = sum(3 if m['result'] == 1.0 else (1 if m['result'] == 0.5 else 0) for m in recent)
        return total_points / len(recent)
    
    def _calculate_avg_goals_scored(self, history: list, n: int) -> float:
        if len(history) == 0:
            return 1.5
        recent = history[-n:] if len(history) >= n else history
        return np.mean([m['goals_scored'] for m in recent])
    
    def _calculate_avg_goals_conceded(self, history: list, n: int) -> float:
        if len(history) == 0:
            return 1.5
        recent = history[-n:] if len(history) >= n else history
        return np.mean([m['goals_conceded'] for m in recent])
    
    def _calculate_goal_diff_avg(self, history: list, n: int) -> float:
        if len(history) == 0:
            return 0.0
        recent = history[-n:] if len(history) >= n else history
        goal_diffs = [m['goals_scored'] - m['goals_conceded'] for m in recent]
        return np.mean(goal_diffs)
    
    def _days_since_last_match(self, history: list, current_date: pd.Timestamp) -> float:
        if len(history) == 0:
            return 365.0
        last_match_date = history[-1]['date']
        days = (current_date - last_match_date).days
        return float(days)
    
    def process_matches_chronologically(self, df: pd.DataFrame) -> pd.DataFrame:
        """
        Process matches with OPTIMIZED feature set.
        Only keeping features that showed importance > 0.015 in Phase 2.
        """
        df = df.sort_values('date').reset_index(drop=True)
        df['date'] = pd.to_datetime(df['date'])
        
        # OPTIMIZED FEATURE SET (based on Phase 2 analysis)
        features = {
            # Core ELO features (most important)
            'elo_diff': [],                    # 0.2453 importance
            'elo_closeness': [],               # 0.0667 importance
            'home_elo_before': [],             # Keep for context
            'away_elo_before': [],             # 0.0200 importance
            
            # Top external features
            'market_value_diff': [],           # 0.0326 importance
            'fifa_rank_diff': [],              # 0.0209 importance
            'fifa_points_diff': [],            # Keep for consistency
            
            # Top historical features
            'home_goal_diff_avg_20': [],       # 0.0226 importance
            'away_goal_diff_avg_20': [],       # 0.0202 importance
            'home_goals_conceded_avg_10': [],  # Important for defense
            'away_goals_conceded_avg_10': [],  # 0.0191 importance
            
            # Context features
            'tournament_weight': [],           # 0.0192 importance
            'is_neutral': [],                  # 0.0188 importance
            'away_matches_played': [],         # 0.0213 importance
            'days_since_away_last_match': [],  # 0.0169 importance
            
            # Draw prediction
            'combined_defensive_strength': [], # Helps with draws
            'low_scoring_indicator': [],       # Helps with draws
            
            # Target
            'result': [],
        }
        
        team_history = {}
        
        print(f"Processing {len(df)} matches with optimized features...")
        print(f"Using {len(features)-1} carefully selected features")
        
        for idx, row in df.iterrows():
            if idx % 5000 == 0:
                print(f"  Processed {idx}/{len(df)} matches...")
            
            home_team = row['home_team']
            away_team = row['away_team']
            match_date = row['date']
            home_score = row['home_score']
            away_score = row['away_score']
            is_neutral = row['neutral']
            tournament = row['tournament']
            
            tournament_weight = self._get_tournament_weight(tournament)
            
            # Get team histories
            home_hist = team_history.get(home_team, [])
            away_hist = team_history.get(away_team, [])
            
            # ELO ratings
            home_elo = self._get_elo_at_date(home_team, match_date)
            away_elo = self._get_elo_at_date(away_team, match_date)
            home_elo_adjusted = home_elo + (0 if is_neutral else self.home_advantage)
            
            features['home_elo_before'].append(home_elo)
            features['away_elo_before'].append(away_elo)
            features['elo_diff'].append(home_elo_adjusted - away_elo)
            features['elo_closeness'].append(1.0 / (1.0 + abs(home_elo_adjusted - away_elo)))
            
            # External data
            home_fifa_rank, home_fifa_points = self._get_fifa_ranking(home_team, match_date)
            away_fifa_rank, away_fifa_points = self._get_fifa_ranking(away_team, match_date)
            
            features['fifa_rank_diff'].append(
                (away_fifa_rank - home_fifa_rank) if (home_fifa_rank and away_fifa_rank) else 0.0
            )
            features['fifa_points_diff'].append(
                (home_fifa_points - away_fifa_points) if (home_fifa_points and away_fifa_points) else 0.0
            )
            
            home_market_value = self._get_market_value(home_team)
            away_market_value = self._get_market_value(away_team)
            features['market_value_diff'].append(
                (home_market_value - away_market_value) if (home_market_value and away_market_value) else 0.0
            )
            
            # Historical performance
            features['home_goal_diff_avg_20'].append(self._calculate_goal_diff_avg(home_hist, 20))
            features['away_goal_diff_avg_20'].append(self._calculate_goal_diff_avg(away_hist, 20))
            features['home_goals_conceded_avg_10'].append(self._calculate_avg_goals_conceded(home_hist, 10))
            features['away_goals_conceded_avg_10'].append(self._calculate_avg_goals_conceded(away_hist, 10))
            
            # Context
            features['tournament_weight'].append(tournament_weight)
            features['is_neutral'].append(1 if is_neutral else 0)
            features['away_matches_played'].append(self.match_counts.get(away_team, 0))
            features['days_since_away_last_match'].append(self._days_since_last_match(away_hist, match_date))
            
            # Draw prediction features
            features['combined_defensive_strength'].append(
                (self._calculate_avg_goals_conceded(home_hist, 10) +
                 self._calculate_avg_goals_conceded(away_hist, 10)) / 2
            )
            features['low_scoring_indicator'].append(
                1 if (self._calculate_avg_goals_scored(home_hist, 10) < 1.2 and
                      self._calculate_avg_goals_scored(away_hist, 10) < 1.2) else 0
            )
            
            # Target
            if home_score > away_score:
                result = 2
            elif home_score < away_score:
                result = 0
            else:
                result = 1
            features['result'].append(result)
            
            # Update ELO and history
            k_home = self._calculate_k_factor(home_team, match_date, tournament_weight)
            k_away = self._calculate_k_factor(away_team, match_date, tournament_weight)
            
            expected_home = self._expected_score(home_elo_adjusted, away_elo)
            actual_home = self._get_match_result(home_score, away_score, is_home=True)
            actual_away = self._get_match_result(home_score, away_score, is_home=False)
            
            new_home_elo = home_elo + k_home * (actual_home - expected_home)
            new_away_elo = away_elo + k_away * (actual_away - (1 - expected_home))
            
            self._update_elo(home_team, new_home_elo, match_date)
            self._update_elo(away_team, new_away_elo, match_date)
            
            self.match_counts[home_team] = self.match_counts.get(home_team, 0) + 1
            self.match_counts[away_team] = self.match_counts.get(away_team, 0) + 1
            
            # Update histories
            if home_team not in team_history:
                team_history[home_team] = []
            team_history[home_team].append({
                'date': match_date,
                'opponent': away_team,
                'is_home': True,
                'goals_scored': home_score,
                'goals_conceded': away_score,
                'result': actual_home,
                'tournament_weight': tournament_weight
            })
            
            if away_team not in team_history:
                team_history[away_team] = []
            team_history[away_team].append({
                'date': match_date,
                'opponent': home_team,
                'is_home': False,
                'goals_scored': away_score,
                'goals_conceded': home_score,
                'result': actual_away,
                'tournament_weight': tournament_weight
            })
        
        print(f"✓ Processed all {len(df)} matches")
        
        # Add features to dataframe
        for feature_name, feature_values in features.items():
            df[feature_name] = feature_values
        
        return df


def main():
    """Phase 3 feature engineering"""
    
    print("="*80)
    print("PHASE 3: OPTIMIZED FEATURE ENGINEERING")
    print("="*80)
    
    # Load data
    print("\nLoading match data...")
    df = pd.read_csv('data/results.csv')
    
    # Initialize
    print("\nInitializing optimized feature engineering...")
    feature_engineer = OptimizedFootballFeatureEngineering(
        initial_elo=1500,
        k_factor_base=40,
        home_advantage=100,
        fifa_rankings_path='data/fifa_ranking-2024-06-20.csv',
        market_values_path='data/market_value.csv'
    )
    
    # Process
    print("\nProcessing matches...")
    df_features = feature_engineer.process_matches_chronologically(df)
    
    # Save
    print("\nSaving optimized features...")
    df_features.to_csv('model/football_matches_optimized_features.csv', index=False)
    print("✓ Saved to 'model/football_matches_optimized_features.csv'")
    
    # Statistics
    print("\n" + "="*80)
    print("OPTIMIZED FEATURE SUMMARY:")
    print("="*80)
    print(f"Total matches: {len(df_features):,}")
    print(f"Total features: {len([c for c in df_features.columns if c not in ['date', 'home_team', 'away_team', 'home_score', 'away_score', 'tournament', 'city', 'country', 'neutral', 'result']])}")
    print(f"Date range: {df_features['date'].min()} to {df_features['date'].max()}")
    
    print("\n" + "="*80)
    print("Top 10 teams by current ELO:")
    print("="*80)
    final_elos = {
        team: history[-1][1] 
        for team, history in feature_engineer.elo_history.items()
    }
    top_teams = sorted(final_elos.items(), key=lambda x: x[1], reverse=True)[:10]
    for rank, (team, elo) in enumerate(top_teams, 1):
        print(f"{rank:2d}. {team:30s} {elo:7.1f}")
    
    return df_features


if __name__ == "__main__":
    df_features = main()