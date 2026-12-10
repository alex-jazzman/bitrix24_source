import { type SectionId } from './types';

// Sections this build of the page can draw. A name outside the list is left out of the composition:
// the rail would have no title for it and the page no section behind it.
const KNOWN_SECTIONS: ReadonlySet<string> = new Set<SectionId>(['formats', 'quota']);

/**
 * Sections of the restrictions page: the composition the server allowed and the one that is open.
 * Opening another section is a state of the page - the address stays as it is and nothing is read
 * anew.
 *
 * Fields are plain on purpose - the page holds the instance in the data of its Vue component,
 * and a native private field is unreadable once Vue wraps the instance in a reactive proxy.
 */
export class Sections
{
	available: SectionId[];
	current: SectionId | null;

	/**
	 * @param rawSections Sections the server allowed, in the order the page shows them.
	 * @param rawInitialSection Section the page opens on; the first allowed one answers for a name
	 * the page cannot draw.
	 */
	constructor(rawSections: string[], rawInitialSection: string | null = null)
	{
		this.available = rawSections.filter((section): section is SectionId => KNOWN_SECTIONS.has(section));

		const requested = this.available.find((sectionId) => sectionId === rawInitialSection);
		this.current = requested ?? this.available[0] ?? null;
	}

	// A section outside the allowed composition is not opened: the portal does not apply it.
	select(sectionId: SectionId): void
	{
		if (!this.available.includes(sectionId))
		{
			return;
		}

		this.current = sectionId;
	}
}
