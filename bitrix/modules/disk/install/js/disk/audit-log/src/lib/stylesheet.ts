const STYLESHEET_PATH = '/bitrix/js/disk/audit-log/dist/audit-log.bundle.css';
const STYLESHEET_MARKER_SELECTOR = '.disk-audit-log-event-card__section';

// The card can be rendered into the document of a parent window: when the journal itself
// lives inside a slider, the event card is opened by the outer page. That document loads
// the icon sets, 3D illustrations, skeletons, text styles and buttons only if it happens to be a
// Disk page, so they come along with the card's own stylesheet.
// Library stylesheets keep their plain address, so the browser cache serves them again.
const ICON_SET_PATHS = [
	'/bitrix/js/ui/icon-set/dist/icon-set.bundle.css',
	'/bitrix/js/ui/icon-set/disk/dist/disk.bundle.css',
	'/bitrix/js/ui/icon-set/outline/dist/outline.bundle.css',
	'/bitrix/js/ui/system/illustration/dist/illustration.bundle.css',
	'/bitrix/js/ui/system/skeleton/dist/skeleton.bundle.css',
	'/bitrix/js/ui/avatar/dist/avatar.bundle.css',
	'/bitrix/js/ui/system/typography/dist/typography.bundle.css',
	'/bitrix/js/ui/buttons/dist/ui.buttons.bundle.css',
];

function getStylesheetPaths(targetDocument: Document): Set<string>
{
	const paths = new Set<string>();
	for (const stylesheet of targetDocument.styleSheets)
	{
		if (stylesheet.href === null)
		{
			continue;
		}

		paths.add(new URL(stylesheet.href, targetDocument.baseURI).pathname);
	}

	return paths;
}

function hasCurrentStylesheet(targetDocument: Document): boolean
{
	return [...targetDocument.styleSheets].some((stylesheet) => {
		if (stylesheet.href === null
			|| new URL(stylesheet.href, targetDocument.baseURI).pathname !== STYLESHEET_PATH)
		{
			return false;
		}

		try
		{
			return [...stylesheet.cssRules].some((rule) => {
				return (rule as CSSStyleRule).selectorText === STYLESHEET_MARKER_SELECTOR;
			});
		}
		catch
		{
			return false;
		}
	});
}

function createStylesheet(targetDocument: Document, href: string): HTMLLinkElement
{
	const link = targetDocument.createElement('link');
	link.rel = 'stylesheet';
	link.href = href;

	return link;
}

const LIBRARY_MARKER = 'diskAuditLogLibrary';

// Library styles the card added itself are marked: a link that is still loading is not in
// styleSheets yet, and a card opened again quickly must not add it twice.
function getAddedLibraryPaths(targetDocument: Document): Set<string>
{
	return new Set(
		[...targetDocument.querySelectorAll<HTMLLinkElement>('link[data-disk-audit-log-library]')]
			.map((link) => link.dataset[LIBRARY_MARKER] ?? ''),
	);
}

export function ensureAuditLogStylesheet(targetDocument: Document = document): void
{
	// Library styles go to the very start of the head: the page keeps its own rules over them,
	// even where it already has the same library merged into a file of its own, and the card
	// keeps its colours over them. The journal's own page loads them with its extensions.
	if (targetDocument !== document)
	{
		const presentPaths = getStylesheetPaths(targetDocument);
		const addedPaths = getAddedLibraryPaths(targetDocument);
		const missingPaths = ICON_SET_PATHS.filter((path) => !presentPaths.has(path) && !addedPaths.has(path));
		const links = missingPaths.map((path) => {
			const link = createStylesheet(targetDocument, path);
			link.dataset[LIBRARY_MARKER] = path;

			return link;
		});
		targetDocument.head.prepend(...links);
	}

	if (!hasCurrentStylesheet(targetDocument))
	{
		targetDocument.head.append(createStylesheet(targetDocument, `${STYLESHEET_PATH}?fallback=${Date.now()}`));
	}
}
