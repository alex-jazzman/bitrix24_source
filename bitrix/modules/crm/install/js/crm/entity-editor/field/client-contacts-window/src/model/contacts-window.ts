import { Text, Type } from 'main.core';

/**
 * The answer to the question on a change of the company and the contacts of the company in the order of the loader.
 */
export type CompanyChange = null | {
	mode: 'all' | 'window',
	contactIds: number[],
};

type ContactsWindowMeta = {
	ENABLED?: unknown,
	TOTAL?: unknown,
	IDS?: unknown,
};

type ClientInfo = {
	CONTACTS_WINDOW?: ContactsWindowMeta,
	CONTACT_DATA?: unknown,
};

/**
 * The window of the contacts of the "Client" field: the first contacts of the saved composition
 * and the total number of the bound contacts (CLIENT_INFO.CONTACTS_WINDOW of the server).
 */
export class ContactsWindow
{
	#total: number;
	#windowIds: number[];
	#loadedIds: number[];
	#knownBoundIds: Set<number> = new Set();
	#returnedBoundIds: number[] = [];
	#companyChange: CompanyChange = null;

	constructor(total: number, windowIds: number[], loadedIds: number[])
	{
		this.#total = total;
		this.#windowIds = windowIds;
		this.#loadedIds = loadedIds;
	}

	static fromClientInfo(clientInfo: Object | null): ContactsWindow | null
	{
		if (!Type.isPlainObject(clientInfo))
		{
			return null;
		}

		const info: ClientInfo = clientInfo;
		const meta = info.CONTACTS_WINDOW;
		if (!Type.isPlainObject(meta) || meta.ENABLED !== true)
		{
			return null;
		}

		const windowIds = ContactsWindow.#normalizeIds(meta.IDS);
		const contactData: unknown[] = Type.isArray(info.CONTACT_DATA) ? info.CONTACT_DATA : [];
		const dataIds: Set<number> = new Set();
		contactData.forEach((data: unknown) => {
			if (Type.isPlainObject(data))
			{
				dataIds.add(Text.toInteger(data.id));
			}
		});

		return new ContactsWindow(
			Math.max(Text.toInteger(meta.TOTAL), 0),
			windowIds,
			windowIds.filter((id) => dataIds.has(id)),
		);
	}

	static #normalizeIds(ids: unknown): number[]
	{
		if (!Type.isArray(ids))
		{
			return [];
		}

		// the set keeps the order of the first occurrence
		const result: Set<number> = new Set();
		ids.forEach((value: unknown) => {
			const id = Text.toInteger(value);
			if (id > 0)
			{
				result.add(id);
			}
		});

		return [...result];
	}

	getTotal(): number
	{
		return this.#total;
	}

	getWindowIds(): number[]
	{
		return [...this.#windowIds];
	}

	/**
	 * The window contacts the field has data for and shows (a deleted contact may have no data).
	 */
	getLoadedIds(): number[]
	{
		return [...this.#loadedIds];
	}

	hasInvisible(): boolean
	{
		return this.#total > this.#windowIds.length;
	}

	/**
	 * The server said the contact is bound to the card already; only contacts out of the window matter.
	 */
	markAlreadyBound(id: number): void
	{
		const contactId = Text.toInteger(id);
		if (contactId > 0 && !this.#windowIds.includes(contactId))
		{
			this.#knownBoundIds.add(contactId);
		}
	}

	getKnownBoundIds(): number[]
	{
		return [...this.#knownBoundIds];
	}

	/**
	 * The answer to the question on a change of the company: it replaces the previous one, so a repeated change
	 * starts again from the window and the total of the last load of the field.
	 * alreadyBoundIds - the contacts of the company bound to the card already (ALREADY_BOUND_IDS of the loader).
	 */
	applyCompanyChange(mode: 'all' | 'window', companyContactIds: number[], alreadyBoundIds: number[]): void
	{
		const contactIds = ContactsWindow.#normalizeIds(companyContactIds);
		const contactIdSet = new Set(contactIds);
		const boundIds = new Set(ContactsWindow.#normalizeIds(alreadyBoundIds));

		// the order of the answer of the loader, then the rest the server called bound
		const returnedIds = [
			...contactIds.filter((id) => boundIds.has(id)),
			...[...boundIds].filter((id) => !contactIdSet.has(id)),
		].filter((id) => !this.#windowIds.includes(id));

		returnedIds.forEach((id) => this.#knownBoundIds.add(id));
		this.#returnedBoundIds = returnedIds;
		this.#companyChange = {
			mode: (this.hasInvisible() && mode === 'all') ? 'all' : 'window',
			contactIds,
		};
	}

	/**
	 * The invisible contacts that came back with the company of the last answer.
	 */
	getReturnedBoundIds(): number[]
	{
		return [...this.#returnedBoundIds];
	}

	getCompanyChange(): CompanyChange
	{
		if (this.#companyChange === null)
		{
			return null;
		}

		return {
			mode: this.#companyChange.mode,
			contactIds: [...this.#companyChange.contactIds],
		};
	}
}
