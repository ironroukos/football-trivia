// lib/useRoom.js
// Client side of a 2-player room: creates / joins a room, remembers it in the browser (so a refresh or a
// closed tab comes back to the same room and team), polls the server every 1.5 s and sends the new game
// state when this phone changes it.
//
// onRemote(state) is called with the game state of the room whenever the other phone changed it.
import { useState, useEffect, useRef, useCallback } from 'react';

const STORAGE_KEY = 'ft-room';
const POLL_MS = 1500;
const PING_EVERY = 3;   // tell the server we are connected on every 3rd poll

function loadStored() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const v = raw ? JSON.parse(raw) : null;
    if (v && typeof v.code === 'string' && typeof v.token === 'string' && (v.side === 0 || v.side === 1)) return v;
  } catch { /* storage may be blocked */ }
  return null;
}
function saveStored(conn) {
  try {
    if (conn) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(conn));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch { /* ignore */ }
}

async function api(method, path, token, body) {
  const res = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { 'x-room-token': token } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

export function useRoom({ onRemote, onExpired }) {
  const [conn, setConn] = useState(null);          // { code, token, side }
  const [view, setView] = useState(null);          // last room view from the server
  const [error, setError] = useState(null);        // { kind: 'expired' | 'join' | 'create' | 'offline' | 'write', message }
  const [busy, setBusy] = useState(false);

  const connRef = useRef(null);
  const versionRef = useRef(0);
  const pendingRef = useRef(null);                 // latest game state waiting to be sent
  const sendingRef = useRef(false);
  const pollsRef = useRef(0);
  const onRemoteRef = useRef(onRemote);
  const onExpiredRef = useRef(onExpired);
  useEffect(() => { onRemoteRef.current = onRemote; onExpiredRef.current = onExpired; });

  const apply = useCallback((room) => {
    versionRef.current = room.version;
    setView({ version: room.version, coin: room.coin, joined: room.joined, present: room.present });
  }, []);

  const connect = useCallback((next) => {
    connRef.current = next;
    versionRef.current = 0;
    pendingRef.current = null;
    pollsRef.current = 0;
    setView(null);
    setConn(next);
    saveStored(next);
  }, []);

  const leave = useCallback(() => {
    connRef.current = null;
    pendingRef.current = null;
    setConn(null);
    setView(null);
    setError(null);
    saveStored(null);
  }, []);

  // come back to the room this browser was in
  useEffect(() => {
    const stored = loadStored();
    if (stored) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      connect(stored);
    }
  }, [connect]);

  // poll
  useEffect(() => {
    if (!conn) return undefined;
    let stopped = false;
    let failures = 0;

    const tick = async () => {
      if (stopped || connRef.current !== conn) return;
      // do not apply a server copy while a change of ours is on its way: it would be older
      if (sendingRef.current || pendingRef.current) return;
      pollsRef.current += 1;
      const ping = pollsRef.current % PING_EVERY === 1 ? '&ping=1' : '';
      try {
        const { status, data } = await api('GET', `/api/room/${conn.code}?since=${versionRef.current}${ping}`, conn.token);
        if (stopped || connRef.current !== conn) return;
        if (status === 404 || status === 403) {
          setError({ kind: 'expired', message: 'Το δωμάτιο έληξε ή δεν υπάρχει πια.' });
          connRef.current = null;
          setConn(null);
          setView(null);
          saveStored(null);
          if (onExpiredRef.current) onExpiredRef.current();
          return;
        }
        if (status !== 200) throw new Error(`status ${status}`);
        failures = 0;
        setError((e) => (e && e.kind === 'offline' ? null : e));
        if (sendingRef.current || pendingRef.current) return;
        if (data.changed) {
          if (data.version > versionRef.current) {
            apply(data);
            onRemoteRef.current(data.state);
          }
        } else {
          setView((v) => (v ? { ...v, joined: data.joined, present: data.present } : v));
        }
      } catch {
        failures += 1;
        if (failures >= 3) setError({ kind: 'offline', message: 'Χάθηκε η σύνδεση. Προσπαθούμε ξανά…' });
      }
    };

    tick();
    const id = setInterval(tick, POLL_MS);
    return () => { stopped = true; clearInterval(id); };
  }, [conn, apply]);

  const create = useCallback(async (name) => {
    setBusy(true);
    setError(null);
    try {
      const { status, data } = await api('POST', '/api/room', null, { name });
      if (status !== 200) throw new Error(data.error || 'error');
      connect({ code: data.code, token: data.token, side: data.side });
      return true;
    } catch (e) {
      setError({ kind: 'create', message: 'Δεν δημιουργήθηκε το δωμάτιο. Δοκίμασε ξανά.' });
      return false;
    } finally {
      setBusy(false);
    }
  }, [connect]);

  const join = useCallback(async (code, name) => {
    setBusy(true);
    setError(null);
    try {
      const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
      const { status, data } = await api('POST', `/api/room/${clean}/join`, null, { name });
      if (status === 404) { setError({ kind: 'join', message: 'Δεν βρέθηκε δωμάτιο με αυτόν τον κωδικό.' }); return false; }
      if (status === 409) { setError({ kind: 'join', message: 'Το δωμάτιο είναι ήδη γεμάτο.' }); return false; }
      if (status !== 200) throw new Error(data.error || 'error');
      connect({ code: data.code, token: data.token, side: data.side });
      return true;
    } catch {
      setError({ kind: 'join', message: 'Δεν έγινε η σύνδεση. Δοκίμασε ξανά.' });
      return false;
    } finally {
      setBusy(false);
    }
  }, [connect]);

  // Send the new game state. Only the latest state waiting is sent, one request at a time.
  const push = useCallback(async (game) => {
    const c = connRef.current;
    if (!c) return;
    pendingRef.current = game;
    if (sendingRef.current) return;
    sendingRef.current = true;
    try {
      while (pendingRef.current && connRef.current === c) {
        const state = pendingRef.current;
        pendingRef.current = null;
        let res;
        try {
          res = await api('PUT', `/api/room/${c.code}`, c.token, { baseVersion: versionRef.current, state });
        } catch {
          // network problem: keep the state and try again shortly
          pendingRef.current = pendingRef.current || state;
          setError({ kind: 'offline', message: 'Χάθηκε η σύνδεση. Προσπαθούμε ξανά…' });
          await new Promise((r) => setTimeout(r, 1500));
          continue;
        }
        if (res.status === 200) {
          apply(res.data);
          setError((e) => (e && (e.kind === 'offline' || e.kind === 'write') ? null : e));
        } else if (res.status === 409 && res.data.state) {
          // the room moved on without us: take the server copy and drop what we had queued
          pendingRef.current = null;
          apply(res.data);
          onRemoteRef.current(res.data.state);
          setError({ kind: 'write', message: 'Η κατάσταση άλλαξε από την άλλη συσκευή. Ξαναδοκίμασε.' });
        } else if (res.status === 404 || res.status === 403) {
          pendingRef.current = null;
          if (res.status === 404) {
            setError({ kind: 'expired', message: 'Το δωμάτιο έληξε ή δεν υπάρχει πια.' });
            connRef.current = null;
            setConn(null);
            setView(null);
            saveStored(null);
            if (onExpiredRef.current) onExpiredRef.current();
          } else {
            setError({ kind: 'write', message: 'Δεν είναι η σειρά σου.' });
          }
        }
      }
    } finally {
      sendingRef.current = false;
    }
  }, [apply]);

  // the guess is sent on its own: the server keeps it hidden until both teams have locked
  const guess = useCallback(async (value) => {
    const c = connRef.current;
    if (!c) return false;
    const { status, data } = await api('POST', `/api/room/${c.code}/guess`, c.token, { guess: value });
    if (status === 200) {
      apply(data);
      onRemoteRef.current(data.state);
      return true;
    }
    return false;
  }, [apply]);

  return { conn, view, error, busy, create, join, leave, push, guess, clearError: () => setError(null) };
}
