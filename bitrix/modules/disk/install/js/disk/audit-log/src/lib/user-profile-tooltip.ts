type RuntimeWindow = Window & {
	BX?: { Runtime?: { loadExtension?: (name: string) => Promise<unknown> } },
};

// The card can be rendered into the document of a parent window, and the profile shown on
// hover over a person listens to the document of the window that loaded it, so the tooltip
// is loaded by that window, not by the journal.
export function ensureUserProfileTooltip(targetDocument: Document = document): void
{
	const runtime = (targetDocument.defaultView as RuntimeWindow | null)?.BX?.Runtime;
	runtime?.loadExtension?.('ui.tooltip')?.catch(() => {});
}
