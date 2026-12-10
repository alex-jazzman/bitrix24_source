/** Read on every render, not cached: the system setting can change during a call. */
export function isReducedMotion(): boolean
{
	return window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches === true;
}
