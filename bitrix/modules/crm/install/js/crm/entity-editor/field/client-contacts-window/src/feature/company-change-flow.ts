import { Text, Type } from 'main.core';

import { type ContactsWindow } from '../model/contacts-window';

export type CompanyContactsLoadResult = {
	entityInfos: Object[],
	alreadyBoundIds: number[],
};

export type CompanyChangeFlowOptions = {
	window: ContactsWindow,
	ask: () => Promise<'all' | 'window' | null>,
	load: (companyId: number) => Promise<CompanyContactsLoadResult>,
};

export type CompanyChangeResult = { status: 'applied', entityInfos: Object[] }
	| { status: 'cancelled' | 'stale' | 'failed' };

/**
 * A change of the company in the field: the question about the invisible contacts (only when there are any),
 * the contacts of the company, then the answer goes to the window. Every start makes the previous unfinished one
 * stale; a failed load changes neither the contacts nor the decision.
 */
export class CompanyChangeFlow
{
	#window: ContactsWindow;
	#ask: () => Promise<'all' | 'window' | null>;
	#load: (companyId: number) => Promise<CompanyContactsLoadResult>;
	#attempt: number = 0;

	constructor(options: CompanyChangeFlowOptions)
	{
		this.#window = options.window;
		this.#ask = options.ask;
		this.#load = options.load;
	}

	getWindow(): ContactsWindow
	{
		return this.#window;
	}

	async start(companyId: number): Promise<CompanyChangeResult>
	{
		this.#attempt++;
		const attempt = this.#attempt;
		const isStale = (): boolean => attempt !== this.#attempt;

		let mode: 'all' | 'window' = 'window';
		if (this.#window.hasInvisible())
		{
			const answer = await this.#ask();
			if (isStale())
			{
				return { status: 'stale' };
			}

			if (answer === null)
			{
				return { status: 'cancelled' };
			}

			mode = answer;
		}

		let result: CompanyContactsLoadResult | null = null;
		try
		{
			result = await this.#load(companyId);
		}
		catch
		{
			return { status: isStale() ? 'stale' : 'failed' };
		}

		if (isStale())
		{
			return { status: 'stale' };
		}

		const entityInfos = Type.isArray(result?.entityInfos) ? result.entityInfos : [];
		const contactIds = entityInfos.map((info: Object) => {
			return Type.isPlainObject(info) ? Text.toInteger(info.id) : 0;
		});
		this.#window.applyCompanyChange(
			mode,
			contactIds,
			Type.isArray(result?.alreadyBoundIds) ? result.alreadyBoundIds : [],
		);

		return { status: 'applied', entityInfos };
	}
}
