export const PAGE_SIZE = 50;

// The two modes of the favorites section (STATE-01). Each one draws a list of its own.
export const FAVORITES_MODE_FAVORITES = 'favorites';
export const FAVORITES_MODE_NOTIFICATIONS = 'notifications';

// Delay of a re-read a push asks for while its section is on screen: 1-3 s, so the clients that got
// the same push do not all read in the same instant. See createRefreshCoordinator.
export const REFRESH_DELAY_MIN_MS = 1000;
export const REFRESH_DELAY_JITTER_MS = 2000;
