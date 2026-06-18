# FIFA World Cup 2026: AI Match Predictions

This project pairs a machine learning model with an interactive website to predict how World Cup 2026 will unfold (Predictions made on Jan 1 2026). The model is built on XGBoost and trained on roughly 49,000 historical international matches stretching from 1872 to 2025. The website, built in React, visualises the predicted path through the tournament: qualifiers, group stage, knockouts, win probabilities, and a dedicated view just for the Netherlands.

On the most recent matches, which were held back entirely from training, the model reaches about 63% accuracy across three possible outcomes (home win, draw, or away win). For comparison, simply guessing the home team every time would get you to about 49%. Under the hood it combines a custom Elo rating engine with FIFA rankings and squad market values.

***

## How to view it

The website comes with predictions already computed and stored in `website/public/`, so you can run it without touching any Python.

You'll need [Node.js](https://nodejs.org) 20.19+ (or 22.12+).

```bash
cd website
npm install
npm run dev
```

Then open the URL that Vite prints in your terminal (by default <http://localhost:5173>).

To build a static production bundle and preview it locally:

```bash
npm run build      # outputs to website/dist/
npm run preview
```

Everything in `website/dist/` is plain static files, so it can be deployed to any static host such as GitHub Pages, Netlify, or Vercel.

### Using the site

* **🎲 Randomize**: reruns the tournament sampling using the model's probabilities.
* **↺ Reset to Predictions**: returns to the single most likely outcome.
* You can also enter actual results as they happen. Elo ratings and every downstream prediction update on the fly, since the whole simulation runs entirely in the browser.

***

## The data science

### 1. Problem framing

Each match is treated as a classification problem with three possible outcomes: `result ∈ {0: away win, 1: draw, 2: home win}`. That's deliberately harder than just picking a favourite. Draws make up only about 23% of historical matches and are notoriously difficult to call, so a model that simply learns "the stronger team wins" leaves a lot of accuracy on the table.

The data itself is strongly skewed toward home wins (49% home, 23% draw, 28% away across the full history, largely a reflection of home advantage). That sets the bar for what counts as useful: a trivial model that always predicts a home win already scores around 49%, so the goal is to beat that by a wide margin while still picking up some draws and away wins along the way.

### 2. The Elo rating engine, the core signal

Raw team names carry no predictive power on their own, so the heart of the feature engineering (`model/feature_engineering.py`) is a chronological Elo system. It replays every match in date order and keeps a live strength rating for each nation. Processing matches in strict time order is what prevents data leakage: every feature for a given match is computed using only information that was available before kickoff.

* **Expected result**, the probability the home side "wins" the Elo exchange:

  `E_home = 1 / (1 + 10^((Elo_away − Elo_home_adjusted) / 400))`

* **Rating update** after the match:

  `Elo' = Elo + K · (S − E)`, where `S ∈ {1 win, 0.5 draw, 0 loss}`

* **Home advantage**: 100 Elo points are added to the home side's rating whenever the venue isn't neutral (World Cup matches are treated as neutral except for the host nation).

* **Adaptive K factor**, controlling how fast ratings move. Rather than using a fixed K, the engine scales a base value of 40 by three multipliers:
  * _Experience_: newer teams with fewer caps move faster (anywhere from ×1.5 down to ×0.85 as caps grow), so established sides end up with more stable ratings.
  * _Layoff_: teams returning after a long break (more than 180 or 365 days away) move more (×1.2 or ×1.4) so they can find their true level again quickly.
  * _Tournament weight_: a World Cup result (1.0) shifts ratings more than a friendly does (0.4), so matches that actually matter count for more.

Elo ratings start at 1500 and are seeded using the full history from 1872 through 2025, so by 2026 they encode each nation's accumulated strength along with its recent trajectory.

### 3. Feature set (17 features)

Earlier iterations of this model tried far more features. The final version keeps only the 17 that carried real signal, meaning they had an importance above roughly 0.015 in prior experiments. They fall into four groups.

**Elo**: `elo_diff`, `elo_closeness`, `home_elo_before`, and `away_elo_before`. This is relative strength, by far the dominant signal; `elo_diff` alone accounts for roughly a quarter of the model's total feature importance.

**External ratings**: `market_value_diff`, `fifa_rank_diff`, and `fifa_points_diff`. Squad market value and FIFA ranking add information that Elo misses, such as emerging talent that hasn't shown up in results yet.

**Recent form**: `home/away_goal_diff_avg_20` and `home/away_goals_conceded_avg_10`. Rolling goal difference over the last 20 matches and goals conceded over the last 10 capture momentum and defensive solidity.

**Context and the draw class**: `tournament_weight`, `is_neutral`, `away_matches_played`, `days_since_away_last_match`, `combined_defensive_strength`, and `low_scoring_indicator`. These cover match importance, venue, and rest, plus two engineered flags aimed specifically at improving predictions for the notoriously difficult draw class.

All of these features are differences or rolling aggregates rather than raw values for any single team. That keeps them comparable across different eras and stops the model from simply memorising specific teams.

### 4. The model

The model itself is a gradient boosted tree ensemble, XGBoost, configured for three class classification (`multi:softprob`) and trained in `model/train.py`. The hyperparameters are tuned mainly to guard against overfitting, the biggest risk when you're growing thousands of trees on tabular data:

* shallow trees (`max_depth=5`) and slow learning (`learning_rate=0.08`, up to 250 trees), with early stopping after 30 rounds of no improvement on the validation log loss;
* row and column subsampling (`subsample=0.75`, `colsample_bytree=0.75`) to reduce variance;
* L1 and L2 regularisation (`reg_alpha=0.05`, `reg_lambda=1.5`).

**Splitting by time, not at random**: the data is always split chronologically, training on matches before 2024, validating on 2024, and testing on 2025 onward. This mirrors the real task of predicting the future from the past, and it's far more honest than a random split, which would let the model peek at matches it shouldn't know about yet.

### 5. How it performs (and where it doesn't)

On the test set covering 2025 onward, which the model never saw during training (`model/final_results.json`), the headline numbers look like this: test accuracy of 63.1%, validation accuracy of 59.9%, a majority class baseline of about 49%, three possible classes (away, draw, home), and 17 features in total.

A few honest caveats worth keeping in mind:

* **Draws are the weak spot.** Like almost every football model, this one tends to predict too few draws. They have the lowest accuracy of any of the three classes, which you can see in the confusion matrix that `train.py` prints out. The `combined_defensive_strength` and `low_scoring_indicator` features were added specifically to try to claw some of that back.
* **63% is good, not magic.** Football is genuinely unpredictable. A large share of results are upsets that no feature available before kickoff could ever anticipate. The right benchmark here is the majority baseline of about 49% and the accuracy implied by bookmaker odds, not 100%.
* **Tournament predictions compound uncertainty.** A single match at roughly 63% accuracy is one thing, but a full bracket multiplies many uncertain matches together, so the probabilities for reaching the later rounds are inherently soft. The website's probability view reflects this honestly by sampling outcomes rather than asserting a single result.

***

## From model to browser

The browser itself never runs XGBoost. Instead, `website/scripts/convert_model.py` exports two files into `website/public/`:

1. **`initial_state.json`**: the final Elo ratings, FIFA rankings, market values, mappings between team names, the model's feature columns, and probabilities that were already computed offline by running the real XGBoost model over every fixed 2026 fixture.
2. **`matches.json`**: the tournament structure itself, including groups, bracket, and fixtures.

Inside the app:

* For the default predictions, it simply serves up those precomputed XGBoost probabilities directly.
* When you enter your own results, the client updates Elo on the fly (`src/lib/eloSystem.ts`) and predicts downstream matches again using a logistic approximation of the model (`src/lib/predictor.ts`). Its coefficients were calibrated by hand to track XGBoost's actual behaviour, with an extra boost applied to draw probabilities for evenly matched sides. This keeps everything instant and fully offline, at the cost of being an approximation rather than the full tree ensemble.
* The Win Probabilities tab runs a Monte Carlo simulation (`src/lib/simulator.ts`, about 500 tournament rollouts), sampling each match from its probabilities to estimate how often each nation reaches the round of 32, the round of 16, the quarterfinals, the semifinals, the final, or the title itself.

***

## Reproducing the model from scratch

Everything needed to regenerate the features, retrain the model, and export the website's prediction files again is included here.

You'll need Python 3.10+.

```bash
# 1. Install dependencies
pip install -r requirements.txt

# Run the following from the project root.

# 2. Feature engineering: replays all ~49k matches, builds Elo + features,
#    writes model/football_matches_optimized_features.csv
python model/feature_engineering.py

# 3. Train: fits XGBoost using a split based on time, writes model/final_model.pkl,
#    model/final_results.json and model/feature_importance.png
python model/train.py

# 4. Export for the website: runs the model over the 2026 fixtures and writes
#    website/public/initial_state.json and website/public/matches.json
python website/scripts/convert_model.py
```

After step 4, restart the dev server so the website picks up your freshly trained model.

## Project structure

```
.
├── data/                # Raw datasets (see Data sources below)
│   ├── results.csv                  # ~49k historical international results (1872 to 2025)
│   ├── goalscorers.csv              # Goalscorer records
│   ├── shootouts.csv                # Penalty shootout outcomes
│   ├── fifa_ranking-2024-06-20.csv  # FIFA world rankings (time series)
│   ├── market_value.csv             # Squad market values by nation
│   ├── former_names.csv             # Historical team name mapping
│   └── matches.json                 # World Cup 2026 fixtures and bracket
│
├── model/               # Machine learning pipeline
│   ├── feature_engineering.py       # Chronological Elo system and feature construction
│   ├── train.py                     # XGBoost training, time based split, and evaluation
│   ├── final_model.pkl              # Trained model (can be regenerated)
│   ├── final_results.json           # Accuracy and other metrics
│   └── feature_importance.png       # Feature importance chart
│
├── website/             # React, TypeScript, and Vite front end
│   ├── src/lib/                     # eloSystem.ts, predictor.ts, simulator.ts
│   ├── src/                         # Components and tournament context
│   ├── public/                      # Precomputed predictions consumed at runtime
│   └── scripts/convert_model.py     # Exports model output for the site
│
├── requirements.txt     # Python dependencies
└── README.md
```

## Data sources

The historical match data (`results.csv`, `goalscorers.csv`, `shootouts.csv`) comes from the public International football results dataset, which covers every recognised men's international match from 1872 onward. FIFA rankings and squad market values are snapshots taken at specific points in time and used as model features.

## Disclaimer

This is a hobby and educational project. Predictions are probabilistic estimates produced by a statistical model, not betting advice.