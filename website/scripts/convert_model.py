"""
Convert XGBoost model to ONNX format and export initial team state.
This script prepares all data needed for the browser-based prediction website.
"""

import pickle
import json
import numpy as np
import pandas as pd
from pathlib import Path
import sys
import shutil

# Add parent directories to path
project_root = Path(__file__).parent.parent.parent
sys.path.insert(0, str(project_root))
sys.path.insert(0, str(project_root / "model"))

# Import feature engineering class
from feature_engineering import OptimizedFootballFeatureEngineering


def load_model():
    """Load the trained XGBoost model"""
    model_path = project_root / "model" / "final_model.pkl"
    
    print(f"Loading model from {model_path}...")
    with open(model_path, 'rb') as f:
        model_data = pickle.load(f)
    
    return model_data['model'], model_data['feature_cols']


def process_historical_data():
    """Process all historical matches and get current team states"""
    data_path = project_root / "data"
    
    print("Loading historical data...")
    df = pd.read_csv(data_path / "results.csv")
    
    print("Initializing feature engineering...")
    fe = OptimizedFootballFeatureEngineering(
        initial_elo=1500,
        k_factor_base=40,
        home_advantage=100,
        fifa_rankings_path=str(data_path / "fifa_ranking-2024-06-20.csv"),
        market_values_path=str(data_path / "market_value.csv")
    )
    
    print("Processing historical matches (this may take a minute)...")
    df_processed = fe.process_matches_chronologically(df)
    
    return fe, df_processed


def compute_match_features(fe, home_team, away_team, is_neutral=True, tournament_weight=1.0):
    """Compute features for a match prediction"""
    
    # Standardize team names
    home_team_std = fe._standardize_team_name(home_team)
    away_team_std = fe._standardize_team_name(away_team)
    
    # Get current date (use a future date)
    match_date = pd.Timestamp('2026-06-01')
    
    # Get ELO ratings
    home_elo = fe._get_elo_at_date(home_team_std, match_date)
    away_elo = fe._get_elo_at_date(away_team_std, match_date)
    
    # Also try original names if standardized didn't work
    if home_elo == fe.initial_elo and home_team != home_team_std:
        home_elo_orig = fe._get_elo_at_date(home_team, match_date)
        if home_elo_orig != fe.initial_elo:
            home_elo = home_elo_orig
            
    if away_elo == fe.initial_elo and away_team != away_team_std:
        away_elo_orig = fe._get_elo_at_date(away_team, match_date)
        if away_elo_orig != fe.initial_elo:
            away_elo = away_elo_orig
    
    home_elo_adjusted = home_elo + (0 if is_neutral else fe.home_advantage)
    
    # FIFA rankings
    home_fifa_rank, home_fifa_points = fe._get_fifa_ranking(home_team, match_date)
    away_fifa_rank, away_fifa_points = fe._get_fifa_ranking(away_team, match_date)
    
    # Market values
    home_market_value = fe._get_market_value(home_team)
    away_market_value = fe._get_market_value(away_team)
    
    # Team stats (simplified - use defaults if not found)
    home_matches = fe.match_counts.get(home_team_std, fe.match_counts.get(home_team, 0))
    away_matches = fe.match_counts.get(away_team_std, fe.match_counts.get(away_team, 0))
    
    # Build feature vector in the correct order
    features = {
        'elo_diff': home_elo_adjusted - away_elo,
        'elo_closeness': 1.0 / (1.0 + abs(home_elo_adjusted - away_elo)),
        'home_elo_before': home_elo,
        'away_elo_before': away_elo,
        'market_value_diff': (home_market_value - away_market_value) if (home_market_value and away_market_value) else 0.0,
        'fifa_rank_diff': (away_fifa_rank - home_fifa_rank) if (home_fifa_rank and away_fifa_rank) else 0.0,
        'fifa_points_diff': (home_fifa_points - away_fifa_points) if (home_fifa_points and away_fifa_points) else 0.0,
        'home_goal_diff_avg_20': 0.5,  # Default values
        'away_goal_diff_avg_20': 0.5,
        'home_goals_conceded_avg_10': 1.2,
        'away_goals_conceded_avg_10': 1.2,
        'tournament_weight': tournament_weight,
        'is_neutral': 1 if is_neutral else 0,
        'away_matches_played': away_matches,
        'days_since_away_last_match': 30.0,  # Default
        'combined_defensive_strength': 1.2,
        'low_scoring_indicator': 0
    }
    
    return features


def predict_match(model, feature_cols, features):
    """Make a prediction for a match"""
    # Create feature vector in correct order
    X = np.array([[features[col] for col in feature_cols]])
    
    # Get probabilities
    proba = model.predict_proba(X)[0]
    
    return {
        'away_win': float(proba[0]),
        'draw': float(proba[1]),
        'home_win': float(proba[2])
    }


def export_initial_state(fe):
    """Export initial team state to JSON"""
    
    # Extract final ELO ratings
    final_elos = {}
    for team, history in fe.elo_history.items():
        if history:
            final_elos[team] = round(history[-1][1], 1)
    
    # Match counts
    match_counts = dict(fe.match_counts)
    
    # FIFA rankings
    fifa_rankings = {}
    for _, row in fe.fifa_rankings.iterrows():
        team = row['country_full']
        if team not in fifa_rankings:
            fifa_rankings[team] = {
                'rank': int(row['rank']),
                'points': float(row['total_points'])
            }
    
    # Get latest rankings only
    latest_date = fe.fifa_rankings['rank_date'].max()
    latest = fe.fifa_rankings[fe.fifa_rankings['rank_date'] == latest_date]
    fifa_rankings = {}
    for _, row in latest.iterrows():
        if pd.notna(row['rank']) and pd.notna(row['total_points']):
            fifa_rankings[row['country_full']] = {
                'rank': int(row['rank']),
                'points': float(row['total_points'])
            }
    
    # Market values
    market_values = dict(fe.market_values)
    
    # Team name mapping
    team_name_mapping = dict(fe.team_name_mapping)
    
    initial_state = {
        'elo_ratings': final_elos,
        'match_counts': match_counts,
        'fifa_rankings': fifa_rankings,
        'market_values': market_values,
        'team_name_mapping': team_name_mapping,
        'constants': {
            'initial_elo': 1500,
            'k_factor_base': 40,
            'home_advantage': 100
        }
    }
    
    return initial_state


def precompute_predictions(fe, model, feature_cols):
    """Pre-compute predictions for all matches in matches.json"""
    
    matches_path = project_root / "data" / "matches.json"
    with open(matches_path, 'r') as f:
        matches_data = json.load(f)
    
    predictions = {}
    
    for category in matches_data:
        cat_name = category['category']
        sub_cat = category['sub_category']
        
        print(f"\nProcessing {cat_name} - {sub_cat}...")
        
        for match in category['matches']:
            match_id = match['match_id']
            home_team = match['home_team']
            away_team = match['away_team']
            
            # Skip matches with placeholder teams (Winner of X, etc.)
            if 'Winner' in home_team or 'Winner' in away_team or \
               'Loser' in home_team or 'Loser' in away_team or \
               'Runner-up' in home_team or 'Runner-up' in away_team or \
               '3rd' in home_team or '3rd' in away_team:
                print(f"  Skipping {match_id}: {home_team} vs {away_team} (placeholder)")
                continue
            
            # Determine if neutral venue (World Cup matches are neutral except for host countries)
            is_neutral = True
            if cat_name == "World Cup 2026":
                # USA, Mexico, Canada are hosts
                if home_team in ['USA', 'United States', 'Mexico', 'Canada']:
                    is_neutral = False
            
            # Tournament weight
            if cat_name == "World Cup 2026":
                if sub_cat == "Knockout Stage":
                    tournament_weight = 1.0
                else:
                    tournament_weight = 1.0
            else:
                tournament_weight = 0.8  # Qualifiers
            
            try:
                features = compute_match_features(fe, home_team, away_team, is_neutral, tournament_weight)
                probs = predict_match(model, feature_cols, features)
                
                predictions[match_id] = {
                    'home_team': home_team,
                    'away_team': away_team,
                    'probabilities': probs,
                    'features': {
                        'home_elo': features['home_elo_before'],
                        'away_elo': features['away_elo_before'],
                        'elo_diff': features['elo_diff']
                    }
                }
                
                print(f"  {match_id}: {home_team} ({probs['home_win']:.1%}) vs {away_team} ({probs['away_win']:.1%}), Draw: {probs['draw']:.1%}")
                
            except Exception as e:
                print(f"  Error predicting {match_id}: {e}")
    
    return predictions


def main():
    print("="*70)
    print("WORLD CUP 2026 PREDICTION WEBSITE - DATA PREPARATION")
    print("="*70)
    
    output_dir = Path(__file__).parent.parent / "public"
    output_dir.mkdir(parents=True, exist_ok=True)
    
    # Step 1: Load model
    model, feature_cols = load_model()
    print(f"\n✓ Model loaded with {len(feature_cols)} features")
    
    # Step 2: Process historical data
    fe, df_processed = process_historical_data()
    
    # Step 3: Export initial state
    print("\n" + "="*70)
    print("Exporting initial state...")
    initial_state = export_initial_state(fe)
    
    # Step 4: Pre-compute predictions
    print("\n" + "="*70)
    print("Pre-computing match predictions...")
    predictions = precompute_predictions(fe, model, feature_cols)
    
    # Add predictions to initial state
    initial_state['predictions'] = predictions
    initial_state['feature_cols'] = feature_cols
    
    # Save initial state
    state_path = output_dir / "initial_state.json"
    with open(state_path, 'w', encoding='utf-8') as f:
        json.dump(initial_state, f, indent=2, ensure_ascii=False)
    print(f"\n✓ Initial state saved to {state_path}")
    
    # Step 5: Copy matches.json
    src = project_root / "data" / "matches.json"
    dst = output_dir / "matches.json"
    shutil.copy(src, dst)
    print(f"✓ Copied matches.json to {dst}")
    
    # Summary
    print("\n" + "="*70)
    print("DATA PREPARATION COMPLETE!")
    print("="*70)
    print(f"  - {len(initial_state['elo_ratings'])} teams with ELO ratings")
    print(f"  - {len(predictions)} match predictions")
    print(f"  - Files saved to {output_dir}")
    
    # Show top 10 teams
    print("\nTop 10 teams by current ELO:")
    sorted_elos = sorted(initial_state['elo_ratings'].items(), key=lambda x: x[1], reverse=True)[:10]
    for i, (team, elo) in enumerate(sorted_elos, 1):
        print(f"  {i:2d}. {team:25s} {elo:.1f}")


if __name__ == "__main__":
    main()
