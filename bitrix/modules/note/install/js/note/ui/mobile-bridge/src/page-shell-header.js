import { NoteShellFeatures } from './shell-features';
import { NoteShellHeader } from './shell-header';

type PageHeader = {
	title: string,
	buttons: Array<Object>,
};

type PageShellHeaderSources = {
	features: { get: () => Object, subscribe: (handler: () => void) => () => void },
	header: { set: (owner: string, header: Object) => void, clear: (owner: string) => void },
};

const DEFAULT_SOURCES: PageShellHeaderSources = {
	features: NoteShellFeatures,
	header: NoteShellHeader,
};

/**
 * The header of a list page goes to the native header only when the shell confirmed it; otherwise the page keeps
 * its own web header and nothing is set, so the row of the browser never doubles it.
 */
export function createPageShellHeader(
	owner: string,
	sources: PageShellHeaderSources = DEFAULT_SOURCES,
): { apply: (header: PageHeader) => void, release: () => void }
{
	let last: ?PageHeader = null;
	let released = false;

	function isConfirmed(): boolean
	{
		const features = sources.features.get();

		return features.settled === true && features.header === true;
	}

	function setLast(): void
	{
		if (last !== null)
		{
			sources.header.set(owner, { title: last.title, buttons: last.buttons });
		}
	}

	let confirmed = isConfirmed();
	const unsubscribe = sources.features.subscribe(() => {
		const next = isConfirmed();
		if (next === confirmed)
		{
			return;
		}

		confirmed = next;
		if (confirmed)
		{
			setLast();
		}
		else
		{
			sources.header.clear(owner);
		}
	});

	return {
		apply(header: PageHeader): void
		{
			if (released)
			{
				return;
			}

			last = { title: header.title, buttons: header.buttons };
			if (confirmed)
			{
				setLast();
			}
		},

		release(): void
		{
			if (released)
			{
				return;
			}

			released = true;
			unsubscribe();
			sources.header.clear(owner);
		},
	};
}
