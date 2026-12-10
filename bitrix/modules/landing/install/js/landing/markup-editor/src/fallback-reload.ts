// the parameter the component landing.landing_view reads: N turns the retouch editor off for that render only
export const DECLINE_PARAM = 'markup_editor';
export const DECLINE_VALUE = 'N';

function parseUrl(href: string): URL | null
{
	try
	{
		return new URL(href);
	}
	catch
	{
		return null;
	}
}

/**
 * The address of the preview document that shows the page without the retouch editor: the carrier
 * of that render prints the payload of its source again, and landing.customcode mounts its frame.
 * Null for an address that already declines the editor, so a failure never reloads twice.
 */
export function buildDeclinedUrl(href: string): string | null
{
	const url = parseUrl(href);
	if (url === null || url.searchParams.get(DECLINE_PARAM) === DECLINE_VALUE)
	{
		return null;
	}

	url.searchParams.set(DECLINE_PARAM, DECLINE_VALUE);

	return url.toString();
}

/**
 * Reloads the preview document without the retouch editor. The frame of the preview stays in the
 * editor of landing: only its document starts over, as it does on a reload after a chat edit.
 * An object, so the tests replace the navigation itself.
 */
export const PreviewReload = {
	navigate(view: Window, url: string): void
	{
		view.location.replace(url);
	},

	// the same document again, with the editor: a new editor has no cycle of the agent
	restart(view: Window | null): void
	{
		if (view !== null)
		{
			PreviewReload.navigate(view, view.location.href);
		}
	},

	reloadWithoutEditor(view: Window | null): boolean
	{
		if (view === null)
		{
			return false;
		}

		const url = buildDeclinedUrl(view.location.href);
		if (url === null)
		{
			return false;
		}

		PreviewReload.navigate(view, url);

		return true;
	},
};
