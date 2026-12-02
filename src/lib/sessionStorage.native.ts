// Where Supabase keeps the session on a phone: Expo SQLite's localStorage (Expo's advice).
import 'expo-sqlite/localStorage/install';

export const sessionStorage = globalThis.localStorage;
