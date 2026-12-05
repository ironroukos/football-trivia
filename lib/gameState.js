// lib/gameState.js
// The whole state of one game in a single plain object, and a pure reducer for every change to it.
// The same reducer drives the local game (one phone) and the room game (two phones): in a room the
// resulting object is what gets saved on the server and shown on both phones.
//
// `actor` is the team (0 or 1) that is allowed to change the state next, or null when either may.
// The room server uses it to refuse writes from the wrong phone without knowing any game rule.

export const DRAFT_SIZE = 8;

export function initialGame(teamNames = ['RED team', 'BLUE team']) {
  return {
    phase: 'landing',        // landing | lobby | coinflip | draft | play | finished
    teamNames,
    scores: [0, 0],
    scoreBreakdown: { 0: {}, 1: {} },
    usedQuestions: {},
    turn: 0,
    powerUps: { 0: { x2: true }, 1: { x2: true } },
    activePowerUp: null,
    questionResolved: false,
    winnerIdx: null,         // coin flip winner
    picks: [],               // draft: [{ name, team }]
    activeCategoryNames: null,
    drawn: {},               // { [category]: [question with slotIndex] }
    activeSlot: null,        // { category, slotIndex } of the open question
    lastResult: null,        // { pts } of the open question once it is answered
    qView: null,             // what the playing phone shows of the open question (answer result, Top 5 reveals…), mirrored to the other phone
    actor: null,
  };
}

export function totalSlots(game) {
  return (game.activeCategoryNames || []).reduce((sum, name) => sum + (game.drawn[name] || []).length, 0);
}

export function activeQuestionOf(game) {
  if (!game.activeSlot) return null;
  const { category, slotIndex } = game.activeSlot;
  const question = (game.drawn[category] || [])[slotIndex];
  if (!question) return null;
  return {
    ...question,
    q: question.question,
    a: question.answer,
    imageUrl: question.image_url,
    category,
    multiplier: question.multiplier,
    slotKey: `${category}-${slotIndex}`,
  };
}

export function pointsFor(game, basePoints) {
  return game.activePowerUp === 'x2' ? basePoints * 2 : basePoints;
}

const other = (t) => (t === 0 ? 1 : 0);

export function gameReducer(game, action) {
  switch (action.type) {
    case 'replace':
      return action.game;

    case 'setNames':
      return { ...game, teamNames: action.names };

    case 'goto':
      return { ...game, phase: action.phase };

    case 'coinComplete':
      return { ...game, winnerIdx: action.winner, phase: 'draft', picks: [], actor: action.winner };

    case 'pick': {
      if (game.picks.length >= DRAFT_SIZE) return game;
      if (game.picks.some((p) => p.name === action.name)) return game;
      const first = game.winnerIdx ?? 0;
      const team = (first + game.picks.length) % 2;
      const picks = [...game.picks, { name: action.name, team }];
      const nextPicker = (first + picks.length) % 2;
      return { ...game, picks, actor: picks.length >= DRAFT_SIZE ? first : nextPicker };
    }

    case 'draftComplete': {
      const first = game.winnerIdx ?? 0;
      return {
        ...game,
        drawn: action.drawn,
        activeCategoryNames: action.names,
        phase: 'play',
        turn: first,
        actor: first,
      };
    }

    case 'open': {
      const key = `${action.category}-${action.slotIndex}`;
      if (game.usedQuestions[key] || game.activeSlot) return game;
      if (!(game.drawn[action.category] || [])[action.slotIndex]) return game;
      return { ...game, activeSlot: { category: action.category, slotIndex: action.slotIndex }, lastResult: null, qView: null };
    }

    case 'armX2':
      if (!game.powerUps[game.turn].x2 || game.activeSlot) return game;
      return { ...game, activePowerUp: 'x2' };

    case 'disarmX2':
      return { ...game, activePowerUp: null };

    case 'award': {
      // x2 is always spent once the question is answered: right = double points, wrong or pass = 0.
      const pts = pointsFor(game, action.base);
      const burn = game.activePowerUp === 'x2';
      const category = game.activeSlot?.category;
      const scores = [...game.scores];
      scores[game.turn] += pts;
      const breakdown = { ...game.scoreBreakdown };
      if (category) {
        breakdown[game.turn] = {
          ...breakdown[game.turn],
          [category]: (breakdown[game.turn][category] || 0) + pts,
        };
      }
      return {
        ...game,
        scores,
        scoreBreakdown: breakdown,
        powerUps: burn
          ? { ...game.powerUps, [game.turn]: { ...game.powerUps[game.turn], x2: false } }
          : game.powerUps,
        questionResolved: true,
        lastResult: { pts: (game.lastResult?.pts || 0) + pts },
      };
    }

    case 'resolved':
      return { ...game, questionResolved: true, lastResult: game.lastResult || { pts: 0 } };

    case 'finish': {
      if (!game.activeSlot) return game;
      if (!game.questionResolved) return { ...game, activeSlot: null, lastResult: null, qView: null };
      const key = `${game.activeSlot.category}-${game.activeSlot.slotIndex}`;
      const usedQuestions = { ...game.usedQuestions, [key]: true };
      const turn = other(game.turn);
      const next = {
        ...game,
        usedQuestions,
        activeSlot: null,
        questionResolved: false,
        lastResult: null,
        qView: null,
        activePowerUp: null,
        turn,
        actor: turn,
      };
      if (Object.keys(usedQuestions).length >= totalSlots(game)) {
        return { ...next, phase: 'finished', actor: null };
      }
      return next;
    }

    case 'view':
      return game.activeSlot ? { ...game, qView: action.view } : game;

    case 'reset':
      return { ...initialGame(game.teamNames), phase: action.phase || 'landing' };

    default:
      return game;
  }
}
