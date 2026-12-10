// Same breakpoint as the editor's narrow layout. On a narrow window only one section stays open.
const NARROW_VIEWPORT_QUERY = '(max-width: 600px)';

export function isNarrowViewport(): boolean
{
	return typeof window.matchMedia === 'function' && window.matchMedia(NARROW_VIEWPORT_QUERY).matches;
}
