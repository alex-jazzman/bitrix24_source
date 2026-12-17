import { Type } from 'main.core';

import { type CompanyChange, type ContactsWindow } from '../model/contacts-window';

export type { CompanyChange };

/**
 * A contact shown in the field: id <= 0 for a contact being created,
 * index - its position in the submitted CONTACT_DATA.
 */
export type ShownContact = {
	id: number,
	index: number,
};

export type Counters = {
	total: number,
	hidden: number,
};

export type ContactChanges = {
	removed: number[],
	added: Array<number | string>,
	companyChange: null | {
		mode: 'all' | 'window',
		contactIds: number[],
		windowIds: number[],
	},
};

type SearchBox = {
	getEntity(): { getId(): number } | null,
};

/**
 * The same selection and order as prepareEntitySubmitData() of the field: the boxes with an entity.
 */
export function collectShownContacts(boxes: SearchBox[]): ShownContact[]
{
	if (!Type.isArray(boxes))
	{
		return [];
	}

	const result: ShownContact[] = [];
	const seenIds: Set<number> = new Set();
	let index = 0;
	boxes.forEach((box) => {
		const entity = box.getEntity();
		if (!entity)
		{
			return;
		}

		const id = entity.getId();
		if (id <= 0 || !seenIds.has(id))
		{
			result.push({ id, index });
			if (id > 0)
			{
				seenIds.add(id);
			}
		}

		index++;
	});

	return result;
}

function getAddedContacts(contactsWindow: ContactsWindow, shown: ShownContact[]): ShownContact[]
{
	const windowIds = new Set(contactsWindow.getWindowIds());

	return shown.filter((contact) => !windowIds.has(contact.id));
}

function getRemovedIds(contactsWindow: ContactsWindow, shown: ShownContact[]): number[]
{
	const shownIds = new Set(shown.map((contact) => contact.id));

	return contactsWindow.getLoadedIds().filter((id) => !shownIds.has(id));
}

/**
 * The order of the contacts after a change of the company: the contacts of the company in the order of the loader,
 * then, with "Only the visible 10", the invisible ones shown before it the server called bound (PRD Q-084 (m)).
 */
export function resolveCompanyShownIds(contactsWindow: ContactsWindow, shownBefore: ShownContact[]): number[]
{
	const companyChange = contactsWindow.getCompanyChange();
	if (companyChange === null)
	{
		return [];
	}

	const result = [...companyChange.contactIds];
	if (companyChange.mode === 'window')
	{
		const knownBoundIds = new Set(contactsWindow.getKnownBoundIds());
		const resultIds = new Set(result);
		shownBefore.forEach((contact) => {
			if (knownBoundIds.has(contact.id) && !resultIds.has(contact.id))
			{
				result.push(contact.id);
				resultIds.add(contact.id);
			}
		});
	}

	return result;
}

type CompanyChangeState = {
	mode: 'all' | 'window',
	contactIds: number[],
	removed: number[],
	added: ShownContact[],
	hidden: number,
};

/**
 * The links after a change of the company: the contacts of the company still shown keep the order of the loader,
 * the ones added after the change are "added"; with "Only the visible 10" the invisible ones stay, except
 * the returned with the company the user removed from the block - they are unbound (PRD Q-084 (zh)).
 */
function getCompanyChangeState(
	contactsWindow: ContactsWindow,
	shown: ShownContact[],
	companyChange: { mode: 'all' | 'window', contactIds: number[] },
): CompanyChangeState
{
	const shownIds = new Set(shown.filter((contact) => contact.id > 0).map((contact) => contact.id));
	const knownBoundIds = new Set(contactsWindow.getKnownBoundIds());
	const isWindowMode = companyChange.mode === 'window';
	const contactIds = companyChange.contactIds.filter((id) => shownIds.has(id));
	const contactIdSet = new Set(contactIds);
	const removed = isWindowMode ? contactsWindow.getReturnedBoundIds().filter((id) => !shownIds.has(id)) : [];
	const added = shown.filter((contact) => {
		return !contactIdSet.has(contact.id) && !(isWindowMode && knownBoundIds.has(contact.id));
	});

	let hidden = 0;
	if (isWindowMode)
	{
		const shownKnownBound = [...shownIds].filter((id) => knownBoundIds.has(id));
		const invisibleCount = contactsWindow.getTotal() - contactsWindow.getWindowIds().length;
		hidden = invisibleCount - shownKnownBound.length - removed.length;
	}

	return { mode: companyChange.mode, contactIds, removed, added, hidden };
}

function toAddedValues(added: ShownContact[]): Array<number | string>
{
	return added.map((contact) => {
		return contact.id > 0 ? contact.id : `new:${contact.index}`;
	});
}

export function computeCounters(
	contactsWindow: ContactsWindow,
	shown: ShownContact[],
	companyChange: CompanyChange,
): Counters
{
	if (companyChange !== null)
	{
		const { hidden } = getCompanyChangeState(contactsWindow, shown, companyChange);

		return { total: shown.length + hidden, hidden };
	}

	const knownBoundIds = new Set(contactsWindow.getKnownBoundIds());
	const added = getAddedContacts(contactsWindow, shown);
	const newlyBound = added.filter((contact) => !knownBoundIds.has(contact.id));
	const shownKnownBound = added.filter((contact) => contact.id > 0 && knownBoundIds.has(contact.id));

	return {
		total: contactsWindow.getTotal() - getRemovedIds(contactsWindow, shown).length + newlyBound.length,
		hidden: (contactsWindow.getTotal() - contactsWindow.getWindowIds().length) - shownKnownBound.length,
	};
}

export function buildContactChanges(
	contactsWindow: ContactsWindow,
	shown: ShownContact[],
	companyChange: CompanyChange,
): ContactChanges
{
	if (companyChange !== null)
	{
		const state = getCompanyChangeState(contactsWindow, shown, companyChange);

		return {
			removed: state.removed,
			added: toAddedValues(state.added),
			companyChange: {
				mode: state.mode,
				contactIds: state.contactIds,
				windowIds: contactsWindow.getWindowIds(),
			},
		};
	}

	return {
		removed: getRemovedIds(contactsWindow, shown),
		added: toAddedValues(getAddedContacts(contactsWindow, shown)),
		companyChange: null,
	};
}
