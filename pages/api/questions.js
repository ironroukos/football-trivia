// pages/api/questions.js
// Returns the FULL pool of valid questions of every category. The client draws the 16 questions of a
// game after the category draft (see lib/draw.js), so that the points up for grabs add up to an even number.
import { parseMultiplier } from '../../lib/draw';

const CATEGORY_MULTIPLIERS = {
  'History': 2,
  'Geography': 2,
  'Logo Quiz': 1,
  'Retro Transfers': 2,
  'Player ID': 2,
  'Manager ID': 2,
  'Higher/Lower': 1,
  "Who's Missing": 3,
  'Top 5': 3,
  'Club Combo': 2,
  'Lost Files': 2,
  'Guess the Score': 2,
  'Mystery Questions': 2,
};

// Categories whose value does not depend on the `multiplier` column.
// Guess the Score pays 1 point for the score and 2 with the scorers, so 2 is its maximum.
const FIXED_MULTIPLIERS = {
  "Who's Missing": 3,
  'Top 5': 3,
  'Guess the Score': 2,
};

const CATEGORY_TYPES = {
  'History':          'text',
  'Geography':        'text',
  'Logo Quiz':        'logo',
  'Retro Transfers':  'transfer',
  'Player ID':        'imageText',
  'Manager ID':       'imageText',
  'Higher/Lower':     'higherlower',
  "Who's Missing":    'whomissing',
  'Top 5':            'top5',
  'Club Combo':        'clubcombo',
  'Lost Files':        'imageText',
  'Guess the Score':   'guessscore',
  'Mystery Questions': 'text',
};

const CATEGORY_ENVS = [
  { name: 'History',          url: process.env.SHEET_History },
  { name: 'Geography',        url: process.env.SHEET_Geography },
  { name: 'Logo Quiz',        url: process.env.SHEET_Logo_Quiz },
  { name: 'Retro Transfers',  url: process.env.SHEET_Retro_Transfers },
  { name: 'Player ID',        url: process.env.SHEET_Player_ID },
  { name: 'Manager ID',       url: process.env.SHEET_Manager_ID },
  { name: 'Higher/Lower',     url: process.env.SHEET_Higher_Lower },
  { name: "Who's Missing",    url: process.env.SHEET_Whos_Missing },
  { name: 'Top 5',            url: process.env.SHEET_Top_5 },
  { name: 'Club Combo',       url: process.env.SHEET_Club_Combo },
  { name: 'Lost Files',       url: process.env.SHEET_Lost_Files },
  { name: 'Guess the Score',  url: process.env.SHEET_Guess_the_Score },
  { name: 'Mystery Questions', url: process.env.SHEET_Mystery_Questions },
];

function parseCsv(csvText) {
  const lines = csvText.trim().replace(/\r/g, '').split('\n');
  if (lines.length < 2) return [];

  const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
  return lines.slice(1).map(line => {
    const cols = [];
    let current = '';
    let inQuotes = false;
    for (const char of line) {
      if (char === '"') { inQuotes = !inQuotes; continue; }
      if (char === ',' && !inQuotes) { cols.push(current.trim()); current = ''; continue; }
      current += char;
    }
    cols.push(current.trim());

    const row = {};
    headers.forEach((h, i) => { row[h] = cols[i] || ''; });
    return row;
  }).filter(row => {
    return (row.question || row.subject || row.period) && (row.answer || row.player || row.values);
  });
}

// Difficulty of one question: the `multiplier` column (1, 2 or 3), or the category default
// when the cell is empty or invalid. The old plural header `multipliers` is accepted as well.
function resolveMultiplier(row, name) {
  if (FIXED_MULTIPLIERS[name]) return FIXED_MULTIPLIERS[name];
  const fallback = CATEGORY_MULTIPLIERS[name] || 1;
  return parseMultiplier(row.multiplier || row.multipliers, fallback);
}

function buildQuestion(row, name) {
  const type = CATEGORY_TYPES[name] || 'text';
  const multiplier = resolveMultiplier(row, name);

  switch (type) {

    case 'transfer':
      return {
        type,
        category: name,
        multiplier,
        question: row.period  || row.question || '',
        answer:   row.player  || row.answer   || '',
        from:     row.from    || '',
        to:       row.to      || '',
        year:     row.year    || '',
        image_url: null,
      };

    case 'logo':
      return {
        type,
        category: name,
        multiplier,
        question:  row.question    || '',
        answer:    row.answer      || '',
        image_url: row['img_url']  || null,
      };

    case 'imageText':
      return {
        type,
        category: name,
        multiplier,
        question:  row.question    || '',
        answer:    row.answer      || '',
        image_url: row['img_url']  || null,
      };

    case 'whomissing':
      return {
        type,
        category: name,
        multiplier,
        question:   row.question      || '',
        answer:     row.answer        || '',
        image_url:  row['img_url']    || null,
      };

    case 'guessscore':
      return {
        type,
        category: name,
        multiplier,
        question:  row.question || '',
        answer:    row.answer   || '',
        scorers:   row.scorers  || '',
        image_url: null,
      };

    case 'higherlower':
      return {
        type,
        category: name,
        multiplier,
        subject:  row.subject || '',
        values:   row.values  || '',
        answer:   row.answer  || '',
        image_url: null,
      };

    case 'clubcombo':
    case 'top5':
    case 'text':
    default:
      return {
        type,
        category: name,
        multiplier,
        question:  row.question || '',
        answer:    row.answer   || '',
        image_url: null,
      };
  }
}

export default async function handler(req, res) {
  try {
    const tabs = CATEGORY_ENVS.filter(c => c.url);

    if (tabs.length === 0) {
      return res.status(500).json({ error: 'No category URLs set — check env variables' });
    }

    const fetchTab = async ({ name, url }) => {
      for (let attempt = 1; attempt <= 3; attempt++) {
        try {
          const response = await fetch(url);
          const csv = await response.text();
          const questions = parseCsv(csv).map((row) => buildQuestion(row, name));
          return { name, questions };
        } catch (err) {
          console.error(`Failed to fetch ${name} (attempt ${attempt}):`, err.message);
          if (attempt < 3) await new Promise(r => setTimeout(r, 200 * attempt));
        }
      }
      return { name, questions: [] };
    };

    const results = await Promise.all(tabs.map(fetchTab));

    const questions = {};
    results.forEach(({ name, questions: qs }) => {
      questions[name] = qs;
    });

    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json(questions);
  } catch (err) {
    console.error('questions API error:', err);
    res.status(500).json({ error: 'Failed to load questions' });
  }
}
