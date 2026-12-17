// What Sema remembers about a web caller, and their reminders. Kept in this browser only.
// localStorage can be missing or full (private mode, old phones), so every call is wrapped.

const MEMORY_KEY = "sema.memory.v1";
const REMINDERS_KEY = "sema.reminders.v1";

export interface WebReminder {
  id: string;
  message: string;
  dueAt: string;
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage blocked: Sema just won't remember.
  }
}

export function getFacts(): string[] {
  return read<string[]>(MEMORY_KEY, []);
}

export function addFact(fact: string): string[] {
  const clean = fact.trim();
  const facts = getFacts().filter((f) => f.toLowerCase() !== clean.toLowerCase());
  const next = [...facts, clean].slice(-20);
  write(MEMORY_KEY, next);
  return next;
}

export function forgetAll() {
  write(MEMORY_KEY, []);
  write(REMINDERS_KEY, []);
}

export function getReminders(): WebReminder[] {
  return read<WebReminder[]>(REMINDERS_KEY, []).filter((r) => Date.parse(r.dueAt) > Date.now() - 60_000);
}

export function addReminder(r: WebReminder) {
  write(REMINDERS_KEY, [...getReminders().filter((x) => x.id !== r.id), r]);
}

export function removeReminder(id: string) {
  write(REMINDERS_KEY, getReminders().filter((r) => r.id !== id));
}
