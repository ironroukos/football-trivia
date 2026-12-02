# Football Trivia

https://footyquiz.vercel.app

A Next.js pub quiz for two teams, with 13 football categories, a coin-flip start, a category draft, power-ups, and AI-powered answer verification via Claude.

## Game flow

1. **Team names**
2. **Coin flip** – each team guesses a number; the closest one wins.
3. **Category draft** – the coin-flip winner picks first, then teams alternate until 8 categories are chosen. Every category is a free pick. The coin-flip winner also plays first.
4. **Question draw** – 2 random questions are drawn for each chosen category (16 in total). If the multipliers of the 16 questions add up to an odd number, one question is swapped so the total is **even**, which means the points up for grabs can be split equally between the two teams.
5. **Play** – each category has 2 chips, and each chip shows the multiplier (1, 2 or 3 points) of the question behind it. Teams alternate turns.
   - **Pass** is available on every question: 0 points, the correct answer is shown.
   - **×2** (one per team): a correct answer gives double points. A wrong answer or a pass gives 0 and the ×2 is spent anyway.

## Getting Started

```
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to play.

## Environment Variables

Create a `.env.local` file. Each category reads one published Google Sheets CSV URL
(`File → Share → Publish to web → the tab → CSV`). A category without a URL (or with fewer than 2 valid rows) is greyed out in the draft.

```
ANTHROPIC_API_KEY=sk-ant-...      # fuzzy answer verification

SHEET_Coin_Flip=https://...
SHEET_History=https://...
SHEET_Geography=https://...
SHEET_Logo_Quiz=https://...
SHEET_Player_ID=https://...
SHEET_Manager_ID=https://...
SHEET_Whos_Missing=https://...
SHEET_Top_5=https://...
SHEET_Retro_Transfers=https://...
SHEET_Higher_Lower=https://...
SHEET_Club_Combo=https://...
SHEET_Lost_Files=https://...
SHEET_Guess_the_Score=https://...
SHEET_Mystery_Questions=https://...
```

## Sheet format

Headers are case-insensitive. One question per row. Avoid line breaks and double quotes inside cells, and avoid commas in the Coin Flip sheet (its parser is simpler than the others).
Use `|` to separate multiple values inside one cell.

### Difficulty: the `multiplier` column

Every tab except **Top 5**, **Who's Missing** and **Guess the Score** has a `multiplier` column with the points of each question: `1`, `2` or `3`. An empty or invalid cell falls back to the category default (2 for most categories, 1 for Logo Quiz and Higher/Lower). Top 5 and Who's Missing are always 3 and Guess the Score is always 1/2 (see below), so those tabs ignore the column. The old plural header `multipliers` is still accepted, but please use `multiplier`.

Keep a mix of values in the sheets. The even-total rule needs some questions with an odd value (1 or 3) and some with an even value (2), otherwise it cannot rebalance a draw.

| Tab | Columns | Notes |
|---|---|---|
| Coin Flip | `question`, `answer` | `answer` is a plain number, e.g. `11635` |
| History, Geography, Mystery Questions | `question`, `answer`, `multiplier` | `answer` may list alternatives, Greek first: `Τσάβι\|Xavi` |
| Logo Quiz, Player ID, Manager ID, Lost Files | `question`, `answer`, `img_url`, `multiplier` | `img_url` is a direct image link. A Lost Files answer written as a comma-separated list (e.g. `Πανιώνιος, Ηρακλής, ΟΦΗ`) must be given in that order |
| Who's Missing | `question`, `answer`, `img_url` | `answer` may list alternatives with `\|` |
| Top 5 | `question`, `answer` | exactly 5 answers separated by `\|`, **in ranking order** (1st place first) |
| Retro Transfers | `period`, `year`, `from`, `to`, `player`, `multiplier` | shown as "period year", then "from ▶ to"; `player` is the answer |
| Higher/Lower | `subject`, `values`, `answer`, `multiplier` | `values` = two options split by `&`, `\|` or `vs`; `answer` must be **exactly** the option with the higher value (the "higher" one, always) |
| Club Combo | `question`, `answer`, `multiplier` | `question` is the full question as it should be shown, e.g. `Ποιος ποδοσφαιριστής έχει αγωνιστεί σε Άρσεναλ και Ρόμα;`; `answer` is the list of players who played for both, separated by `\|`. Any one of them is correct, and after a wrong answer or a pass all of them are shown |
| Guess the Score | `question`, `answer`, `scorers` | `question` = the match; `answer` = score in the same order as the teams, e.g. `4-0`; `scorers` = the different scorers separated by `\|`, each name once even if he scored twice (empty for 0-0) |

### Guess the Score scoring

- Correct score → **1 point**
- Correct score **and** all the different scorers (none missing, none extra) → **2 points**
- Wrong score → 0 (scorers are not checked)

Only different scorers count: a player who scores a hat-trick is one name, in the sheet and in the answer. The player types the scorers in one field, separated by commas (or `/`, `;`, `και`). Spelling, Greek/Latin and nicknames are handled by the same matching as other categories.

## Project Structure

```
pages/
  index.js          — Game UI (all React components)
  api/
    questions.js    — Fetches the Google Sheets CSVs and returns the full question pool of every category
    coinflip.js     — Random question for the coin flip
    verify.js       — Claude-powered answer verification with local normalize fallback
lib/
  draw.js           — `multiplier` parsing and the random draw of 16 questions with an even total (tests: `npm test`)
  normalize.js      — Shared Greek/Latin transliteration + accent stripping (removes digits!)
  score.js          — Score parsing and scorer-list splitting for Guess the Score
  rateLimit.js      — Simple in-memory IP rate limiter for API routes
```

## Adding a category

1. Add it to `ALL_CATEGORIES` in `pages/index.js` (name, colors).
2. Add its type, default multiplier and `SHEET_...` env var in `pages/api/questions.js` (add it to `FIXED_MULTIPLIERS` too if its value must not come from the sheet).
3. If it needs a new question UI, add a component and a `case` in `QuestionModal`.
