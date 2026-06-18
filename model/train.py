# PART 2 - Training Script (save as train_phase3.py)

import pandas as pd
import numpy as np
import xgboost as xgb
from sklearn.metrics import accuracy_score, log_loss, confusion_matrix, classification_report
import matplotlib.pyplot as plt
import seaborn as sns
from typing import Dict, Tuple
import pickle
from datetime import datetime
import json

class OptimizedFootballPredictor:
    """
    Phase 3: Optimized model with feature selection and hyperparameter tuning.
    """
    
    def __init__(self, model_params: Dict = None):
        if model_params is None:
            # Optimized hyperparameters to reduce overfitting
            self.model_params = {
                'objective': 'multi:softprob',
                'num_class': 3,
                'max_depth': 5,              # Reduced from 6
                'learning_rate': 0.08,        # Reduced from 0.1
                'n_estimators': 250,          # Increased
                'min_child_weight': 5,        # Increased from 3
                'subsample': 0.75,            # Reduced from 0.8
                'colsample_bytree': 0.75,     # Reduced from 0.8
                'reg_alpha': 0.05,            # Increased L1
                'reg_lambda': 1.5,            # Increased L2
                'random_state': 42,
                'n_jobs': -1,
                'early_stopping_rounds': 30,  # More patience
            }
        else:
            self.model_params = model_params
        
        self.model = None
        self.feature_cols = None
        self.training_history = {}
        
    def prepare_data(self, df: pd.DataFrame, 
                     train_end_date: str,
                     val_end_date: str,
                     test_start_date: str = None) -> Tuple:
        """Prepare data splits"""
        df = df.copy()
        df['date'] = pd.to_datetime(df['date'])
        
        exclude_cols = [
            'date', 'home_team', 'away_team', 'home_score', 'away_score',
            'tournament', 'city', 'country', 'neutral', 'result'
        ]
        self.feature_cols = [col for col in df.columns if col not in exclude_cols]
        
        print(f"\n{'='*80}")
        print(f"PHASE 3: USING {len(self.feature_cols)} OPTIMIZED FEATURES")
        print(f"{'='*80}")
        for f in self.feature_cols:
            print(f"  - {f}")
        
        # Time-based split
        train_df = df[df['date'] < train_end_date].copy()
        val_df = df[(df['date'] >= train_end_date) & (df['date'] < val_end_date)].copy()
        
        if test_start_date is None:
            test_start_date = val_end_date
        test_df = df[df['date'] >= test_start_date].copy()
        
        X_train = train_df[self.feature_cols].fillna(0)
        y_train = train_df['result']
        
        X_val = val_df[self.feature_cols].fillna(0)
        y_val = val_df['result']
        
        X_test = test_df[self.feature_cols].fillna(0)
        y_test = test_df['result']
        
        print(f"\n{'='*80}")
        print("DATA SPLIT:")
        print(f"{'='*80}")
        print(f"Training:   {len(train_df):,} matches")
        print(f"Validation: {len(val_df):,} matches")
        print(f"Test:       {len(test_df):,} matches")
        
        return X_train, X_val, X_test, y_train, y_val, y_test, train_df, val_df, test_df
    
    def train(self, X_train: pd.DataFrame, y_train: pd.Series,
              X_val: pd.DataFrame, y_val: pd.Series,
              verbose: bool = True) -> None:
        """Train optimized model"""
        
        print(f"\n{'='*80}")
        print("TRAINING OPTIMIZED MODEL")
        print(f"{'='*80}")
        
        class_counts = y_train.value_counts().sort_index()
        print(f"\nClass distribution:")
        print(f"  Away Win: {class_counts[0]:,} ({class_counts[0]/len(y_train)*100:.1f}%)")
        print(f"  Draw:     {class_counts[1]:,} ({class_counts[1]/len(y_train)*100:.1f}%)")
        print(f"  Home Win: {class_counts[2]:,} ({class_counts[2]/len(y_train)*100:.1f}%)")
        
        self.model = xgb.XGBClassifier(**self.model_params)
        
        self.model.fit(
            X_train, y_train,
            eval_set=[(X_train, y_train), (X_val, y_val)],
            verbose=verbose if verbose else 0
        )
        
        self.training_history = {
            'train_mlogloss': self.model.evals_result()['validation_0']['mlogloss'],
            'val_mlogloss': self.model.evals_result()['validation_1']['mlogloss']
        }
        
        best_idx = np.argmin(self.training_history['val_mlogloss'])
        best_score = self.training_history['val_mlogloss'][best_idx]
        
        print(f"\n✓ Training completed")
        print(f"  Best iteration: {best_idx}")
        print(f"  Best validation mlogloss: {best_score:.4f}")
    
    def evaluate(self, X: pd.DataFrame, y: pd.Series, 
                 dataset_name: str = "Test") -> Dict:
        """Evaluate model"""
        
        y_pred = self.model.predict(X)
        y_proba = self.model.predict_proba(X)
        
        accuracy = accuracy_score(y, y_pred)
        logloss = log_loss(y, y_proba)
        cm = confusion_matrix(y, y_pred)
        class_accuracies = cm.diagonal() / cm.sum(axis=1)
        
        print(f"\n{'='*80}")
        print(f"{dataset_name.upper()} SET RESULTS:")
        print(f"{'='*80}")
        print(f"Overall Accuracy:  {accuracy:.4f} ({accuracy*100:.2f}%)")
        print(f"Log Loss:          {logloss:.4f}")
        
        print(f"\nPer-Class Accuracy:")
        print(f"  Away Win: {class_accuracies[0]:.4f} ({class_accuracies[0]*100:.1f}%)")
        print(f"  Draw:     {class_accuracies[1]:.4f} ({class_accuracies[1]*100:.1f}%)")
        print(f"  Home Win: {class_accuracies[2]:.4f} ({class_accuracies[2]*100:.1f}%)")
        
        print(f"\nConfusion Matrix:")
        print(f"              Away Draw Home")
        print(f"  Away   {cm[0,0]:4d} {cm[0,1]:4d} {cm[0,2]:4d}")
        print(f"  Draw   {cm[1,0]:4d} {cm[1,1]:4d} {cm[1,2]:4d}")
        print(f"  Home   {cm[2,0]:4d} {cm[2,1]:4d} {cm[2,2]:4d}")
        
        return {
            'accuracy': accuracy,
            'log_loss': logloss,
            'confusion_matrix': cm,
            'predictions': y_pred,
            'probabilities': y_proba
        }
    
    def plot_feature_importance(self, save_path: str = None):
        """Plot feature importance"""
        importance = self.model.feature_importances_
        feature_df = pd.DataFrame({
            'feature': self.feature_cols,
            'importance': importance
        }).sort_values('importance', ascending=False)
        
        plt.figure(figsize=(10, 8))
        sns.barplot(data=feature_df, y='feature', x='importance')
        plt.title('Feature Importance - Phase 3 Optimized Model')
        plt.tight_layout()
        
        if save_path:
            plt.savefig(save_path, dpi=300)
            print(f"✓ Saved to {save_path}")
        
        plt.show()
        return feature_df
    
    def save_model(self, filepath: str):
        """Save model"""
        with open(filepath, 'wb') as f:
            pickle.dump({
                'model': self.model,
                'feature_cols': self.feature_cols,
                'model_params': self.model_params
            }, f)
        print(f"✓ Model saved to {filepath}")


def main():
    """Phase 3 training pipeline"""
    
    print("="*80)
    print("PHASE 3: OPTIMIZED MODEL TRAINING")
    print("="*80)
    
    # Load
    df = pd.read_csv('model/football_matches_optimized_features.csv')
    
    # Prepare
    predictor = OptimizedFootballPredictor()
    X_train, X_val, X_test, y_train, y_val, y_test, train_df, val_df, test_df = \
        predictor.prepare_data(df, '2024-01-01', '2025-01-01')
    
    # Train
    predictor.train(X_train, y_train, X_val, y_val, verbose=True)
    
    # Evaluate
    val_metrics = predictor.evaluate(X_val, y_val, "Validation")
    test_metrics = predictor.evaluate(X_test, y_test, "Test")
    
    # Feature importance
    feature_importance = predictor.plot_feature_importance('model/feature_importance.png')
    
    # Save
    predictor.save_model('model/final_model.pkl')
    
    # Summary
    summary = {
        'phase': 3,
        'num_features': len(predictor.feature_cols),
        'val_accuracy': float(val_metrics['accuracy']),
        'test_accuracy': float(test_metrics['accuracy']),
        'timestamp': datetime.now().isoformat()
    }
    
    with open('model/final_results.json', 'w') as f:
        json.dump(summary, f, indent=2)
    
    print(f"\n{'='*80}")
    print("PHASE 3 COMPLETE - FINAL MODEL READY!")
    print(f"{'='*80}")
    print(f"Test Accuracy: {test_metrics['accuracy']*100:.2f}%")
    print(f"\nTop 5 Features:")
    for i, row in feature_importance.head(5).iterrows():
        print(f"  {i+1}. {row['feature']:30s} {row['importance']:.4f}")
    
    print(f"\n🎯 MODEL IS READY FOR WORLD CUP 2026 PREDICTIONS!")
    print(f"Next step: Build the visualization website!")


if __name__ == "__main__":
    main()