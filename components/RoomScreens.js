// components/RoomScreens.js
// Screens that only exist in a 2-player room. They reuse the look of the one-phone game
// (same colours, fonts and buttons); nothing here changes how the existing screens look.
import React, { useState, useRef } from 'react';
import { Beer, Check, X, Sparkles } from 'lucide-react';

const PAGE = 'min-h-screen bg-gradient-to-b from-amber-50 to-orange-50 px-4 flex flex-col items-center justify-center safe-bottom';
const PAGE_FONT = { fontFamily: "'Patrick Hand', cursive" };

// ----------------------------------------------------------------------------
// Waiting for the other player / connecting
// ----------------------------------------------------------------------------
export function RoomStatusScreen({ sharedStyle, message, onLeave }) {
  return (
    <div className={PAGE} style={PAGE_FONT}>
      <style>{sharedStyle}</style>
      <div className="max-w-md w-full text-center space-y-4">
        <p className="body-font text-stone-500 animate-pulse">{message}</p>
        {onLeave && (
          <button onClick={onLeave} className="body-font bg-white border-2 border-stone-300 text-stone-600 py-2.5 px-5 rounded-xl min-h-[44px]">
            Έξοδος
          </button>
        )}
      </div>
    </div>
  );
}

export function LobbyScreen({ sharedStyle, code, teamName, onLeave }) {
  const [copied, setCopied] = useState(false);
  const link = typeof window !== 'undefined' ? `${window.location.origin}/?room=${code}` : '';

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* clipboard may be blocked: the link is shown below anyway */ }
  };
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'Football Trivia', text: `Μπες στο παιχνίδι: ${code}`, url: link }); return; } catch { /* cancelled */ }
    }
    copy();
  };

  return (
    <div className={PAGE} style={PAGE_FONT}>
      <style>{sharedStyle}</style>
      <div className="max-w-md w-full text-center">
        <div className="flex items-center justify-center gap-3 mb-4">
          <Beer size={48} className="text-amber-500 flex-shrink-0" strokeWidth={2.5} />
          <h1 className="handwritten text-4xl sm:text-5xl font-bold text-stone-800">FOOTBALL TRIVIA</h1>
        </div>
        <div className="bg-white rounded-2xl p-5 card-shadow border-4 border-stone-800 mb-5 space-y-3">
          <p className="body-font text-stone-500 text-sm">🔴 {teamName} · περιμένουμε τον αντίπαλο</p>
          <p className="body-font text-stone-500 text-xs uppercase tracking-wide">Κωδικός δωματίου</p>
          <p className="handwritten text-6xl font-bold text-stone-800 tracking-widest" data-testid="room-code">{code}</p>
          <p className="body-font text-stone-500 text-sm break-all">{link}</p>
          <button onClick={share} className="body-font w-full bg-stone-800 text-white py-3 rounded-xl text-lg font-bold active:bg-stone-700 min-h-[52px]">
            {copied ? 'Αντιγράφηκε ✓' : 'Κοινοποίηση link'}
          </button>
          <p className="body-font text-stone-400 text-xs flex items-center justify-center gap-1">
            <Sparkles size={14} className="animate-spin text-amber-500" /> Το παιχνίδι ξεκινά μόλις μπει ο δεύτερος παίκτης
          </p>
        </div>
        <button onClick={onLeave} className="body-font bg-white border-2 border-stone-300 text-stone-600 py-2.5 px-5 rounded-xl min-h-[44px]">
          Ακύρωση
        </button>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Coin flip with hidden guesses: each phone locks its own guess, both are shown together
// ----------------------------------------------------------------------------
export function RoomCoinFlip({ sharedStyle, teamNames, side, coin, canContinue, onGuess, onContinue }) {
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const inputRef = useRef(null);
  const mine = side === 0 ? 'red' : 'blue';
  const opp = side === 0 ? 1 : 0;
  const myLocked = !!coin?.locked?.[side];
  const oppLocked = !!coin?.locked?.[opp];
  const winner = coin?.winner;

  const lock = async () => {
    if (!input.trim() || Number.isNaN(parseInt(input, 10)) || sending) return;
    inputRef.current?.blur();
    setSending(true);
    setFailed(false);
    const ok = await onGuess(parseInt(input, 10));
    setSending(false);
    if (!ok) setFailed(true);
  };

  const header = (
    <div className="text-center mb-5">
      <h2 className="handwritten text-3xl text-stone-800 font-bold mb-1">Ποιος ξεκινάει;</h2>
      <p className="body-font text-stone-500">{teamNames[0]} <span className="mx-2 text-stone-300">vs</span> {teamNames[1]}</p>
    </div>
  );

  if (!coin) {
    return (
      <div className={PAGE} style={PAGE_FONT}>
        <style>{sharedStyle}</style>
        <div className="max-w-md w-full">{header}<p className="body-font text-center text-stone-500 animate-pulse">Φόρτωση…</p></div>
      </div>
    );
  }

  if (coin.revealed) {
    const winnerBg = winner === 0 ? 'bg-red-600' : 'bg-blue-700';
    const correct = coin.answer ? parseInt(String(coin.answer).replace(/\D/g, ''), 10) : null;
    return (
      <div className={PAGE} style={PAGE_FONT}>
        <style>{sharedStyle}</style>
        <div className="max-w-md w-full space-y-3">
          {header}
          {coin.hasQuestion && coin.guesses && (
            <>
              <div className="bg-white rounded-2xl p-4 card-shadow text-center">
                <p className="body-font text-stone-500 text-sm mb-1">{coin.q}</p>
                <p className="body-font text-stone-500 text-xs">Σωστή απάντηση</p>
                <span className="handwritten text-5xl font-bold text-amber-600">{coin.answer}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {[0, 1].map((i) => {
                  const diff = Math.abs(coin.guesses[i] - correct);
                  const isWinner = i === winner;
                  return (
                    <div key={i} className={`rounded-xl p-3 text-center border-4 transition-all ${
                      isWinner ? (i === 0 ? 'bg-red-50 border-red-500' : 'bg-blue-50 border-blue-500') : 'bg-stone-100 border-stone-200 opacity-50'
                    }`}>
                      <p className={`body-font text-xs font-bold uppercase mb-1 ${i === 0 ? 'text-red-600' : 'text-blue-700'}`}>
                        {i === 0 ? '🔴' : '🔵'} {teamNames[i]}
                      </p>
                      <p className="handwritten text-3xl font-bold text-stone-800">{coin.guesses[i]}&apos;</p>
                      <p className="body-font text-xs text-stone-400">Δ {diff}&apos;</p>
                      {isWinner && <p className="handwritten text-base text-green-600 font-bold mt-1">✓ Επιλέγει!</p>}
                    </div>
                  );
                })}
              </div>
            </>
          )}
          <div className={`rounded-xl py-3 text-center ${winnerBg}`}>
            <span className="handwritten text-2xl text-white font-bold">
              {coin.hasQuestion ? `${teamNames[winner]} κερδίζει το coinflip!` : `${teamNames[winner]} ξεκινάει (κλήρωση)`}
            </span>
          </div>
          {canContinue ? (
            <button onClick={onContinue} className="body-font w-full bg-stone-800 text-white py-3 rounded-xl text-lg font-bold active:bg-stone-700 transition min-h-[52px]">
              Συνέχεια →
            </button>
          ) : (
            <p className="body-font text-center text-stone-500 animate-pulse">Περιμένουμε τον/την {teamNames[winner]}…</p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={PAGE} style={PAGE_FONT}>
      <style>{sharedStyle}</style>
      <div className="max-w-md w-full">
        {header}
        {myLocked ? (
          <div className="bg-white rounded-2xl p-5 card-shadow text-center space-y-3">
            <p className="body-font text-stone-500 text-xs uppercase tracking-wide">Ερώτηση νομίσματος</p>
            <p className="body-font text-stone-800 font-bold leading-snug">{coin.q}</p>
            <p className="handwritten text-2xl text-green-700 font-bold flex items-center justify-center gap-2"><Check size={24} /> Κλείδωσες</p>
            <p className="body-font text-stone-500 text-sm animate-pulse">
              {oppLocked ? 'Αποκάλυψη…' : `Περιμένουμε τον/την ${teamNames[opp]}…`}
            </p>
          </div>
        ) : (
          <div className={`${mine === 'red' ? 'bg-red-50 border-red-500' : 'bg-blue-50 border-blue-500'} border-4 rounded-2xl p-5 card-shadow space-y-4`}>
            <p className={`body-font font-bold text-center text-lg ${mine === 'red' ? 'text-red-600' : 'text-blue-700'}`}>
              {mine === 'red' ? '🔴' : '🔵'} {teamNames[side]}
            </p>
            <p className="body-font text-stone-800 font-bold text-center leading-snug">{coin.q}</p>
            <p className="body-font text-stone-500 text-sm text-center">Η εκτίμησή σου μένει κρυφή μέχρι να κλειδώσουν και οι δύο</p>
            <input
              ref={inputRef}
              type="number"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && lock()}
              placeholder="Εκτίμηση..."
              className={`body-font w-full border-2 ${mine === 'red' ? 'border-red-300 focus:border-red-500' : 'border-blue-300 focus:border-blue-500'} rounded-xl px-4 py-3 text-stone-900 focus:outline-none min-h-[52px]`}
            />
            {failed && <p className="body-font text-red-600 text-sm text-center">Δεν στάλθηκε. Δοκίμασε ξανά.</p>}
            <button
              onClick={lock}
              disabled={!input.trim() || sending}
              className={`body-font w-full ${mine === 'red' ? 'bg-red-600 active:bg-red-700' : 'bg-blue-700 active:bg-blue-800'} text-white py-3 rounded-xl text-lg font-bold disabled:opacity-40 transition min-h-[52px]`}
            >
              {sending ? 'Στέλνω…' : 'Κλείδωμα →'}
            </button>
            {oppLocked && <p className="body-font text-stone-500 text-xs text-center">Ο αντίπαλος έχει ήδη κλειδώσει</p>}
          </div>
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// The open question as seen by the team that is waiting: same frame, no answer field
// ----------------------------------------------------------------------------
export function WatchingQuestion({ question, playerName, resolved, result }) {
  const title = question.q || question.subject || '';
  const values = question.type === 'higherlower' ? String(question.values || '').split('|').map((s) => s.trim()).filter(Boolean) : [];
  return (
    <div className="fixed inset-0 bg-black/70 flex items-end sm:items-center justify-center z-50 backdrop-blur-sm" data-testid="watching-question">
      <div className="bg-gradient-to-b from-amber-50 to-orange-50 rounded-t-2xl sm:rounded-2xl w-full sm:max-w-md max-h-[95vh] flex flex-col border-t-4 sm:border-4 border-stone-800 safe-bottom">
        <div className="p-4 pb-2 flex-shrink-0">
          <div className="body-font text-xs text-stone-500 uppercase tracking-wider">{question.category}</div>
          <div className="handwritten text-xl text-amber-700 font-bold">Αξίζει ×{question.multiplier}</div>
        </div>
        <div className="flex-1 overflow-y-auto modal-scroll px-4 pb-4 space-y-3">
          {question.type === 'transfer' && (question.from || question.to) && (
            <p className="body-font text-stone-600 text-sm">{question.from} → {question.to} {question.year && `(${question.year})`}</p>
          )}
          <p className="body-font text-stone-800 text-lg font-bold leading-snug">{title}</p>
          {values.length > 0 && (
            <div className="grid grid-cols-2 gap-2">
              {values.map((v, i) => <div key={i} className="bg-white border-2 border-stone-300 rounded-xl p-3 text-center body-font">{v}</div>)}
            </div>
          )}
          {question.imageUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={question.imageUrl} alt="" className="w-full max-h-64 object-contain rounded-xl bg-white" />
          )}
          {!resolved ? (
            <p className="body-font text-center text-stone-500 animate-pulse flex items-center justify-center gap-2">
              <Sparkles size={16} className="animate-spin text-amber-500" /> Παίζει ο/η {playerName}…
            </p>
          ) : (
            <div className={`rounded-xl p-4 text-center ${result?.pts > 0 ? 'bg-green-100 border-2 border-green-600' : 'bg-red-100 border-2 border-red-600'}`}>
              <div className="flex items-center justify-center gap-2">
                {result?.pts > 0
                  ? <><Check size={26} className="text-green-700" /><span className="handwritten text-2xl text-green-700 font-bold">{playerName}: +{result.pts}</span></>
                  : <><X size={26} className="text-red-700" /><span className="handwritten text-2xl text-red-700 font-bold">{playerName}: 0 πόντοι</span></>}
              </div>
              <p className="body-font text-stone-500 text-sm mt-1">Συνεχίζει ο/η {playerName}…</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// Small notices under the header: opponent offline, connection lost, write errors
// ----------------------------------------------------------------------------
export function RoomNotice({ children }) {
  if (!children) return null;
  return (
    <div className="bg-amber-100 border-2 border-amber-500 rounded-xl py-1.5 px-3 mb-3 text-center" role="status">
      <span className="body-font text-sm text-amber-800 font-bold">{children}</span>
    </div>
  );
}
