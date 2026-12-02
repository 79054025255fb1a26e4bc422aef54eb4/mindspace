// On the web the browser's own localStorage keeps the session.
export const sessionStorage = typeof window === 'undefined' ? undefined : window.localStorage;
