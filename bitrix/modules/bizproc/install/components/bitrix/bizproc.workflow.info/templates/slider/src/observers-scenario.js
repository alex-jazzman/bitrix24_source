import { Loc, Type } from 'main.core';
import { type ObserversApi, type ObserversPayload, type ObserverItem } from './observers-api';
import { type SelectUsers } from './observers-selector';

// Full keys keep the phrases findable by the localization tools.
const ERROR_PHRASES = Object.freeze({
	ACCESS_DENIED: 'BPWFI_SLIDER_OBSERVERS_ERROR_ACCESS_DENIED',
	USER_NOT_FOUND: 'BPWFI_SLIDER_OBSERVERS_ERROR_USER_NOT_FOUND',
	WORKFLOW_NOT_FOUND: 'BPWFI_SLIDER_OBSERVERS_ERROR_WORKFLOW_NOT_FOUND',
	LIMIT_EXCEEDED: 'BPWFI_SLIDER_OBSERVERS_ERROR_LIMIT_EXCEEDED',
});

export const OWN_ERROR_CODES = Object.keys(ERROR_PHRASES);

export type ObserversState = {
	items: Array<ObserverItem>,
	canEdit: boolean,
	busy: boolean,
	error: ?string,
	// a polite announcement of a done change for a screen reader
	notice: ?string,
};

type ObserversScenarioOptions = {
	workflowId: string,
	viewedUserId: number,
	initial: ObserversPayload,
	api: ObserversApi,
	selectUsers: SelectUsers,
	onChange: (state: ObserversState) => void,
};

/** The phrase follows the first code only: an own phrase for an own code, the common one for anything else. */
export function getErrorPhrase(codes: Array<string>): string
{
	const code = Type.isArray(codes) ? codes[0] : null;

	if (OWN_ERROR_CODES.includes(code))
	{
		return Loc.getMessage(ERROR_PHRASES[code]);
	}

	return Loc.getMessage('BPWFI_SLIDER_OBSERVERS_ERROR_COMMON');
}

function getCodes(failure: any): Array<string>
{
	return Type.isArray(failure?.codes) ? failure.codes : [];
}

function uniqueItems(items: Array<ObserverItem>): Array<ObserverItem>
{
	const seen = new Set();

	return items.filter((item) => {
		if (seen.has(item.id))
		{
			return false;
		}
		seen.add(item.id);

		return true;
	});
}

export class ObserversScenario
{
	#workflowId: string;
	#viewedUserId: number;
	#api: ObserversApi;
	#selectUsers: SelectUsers;
	#onChange: (state: ObserversState) => void;
	#state: ObserversState;
	// Covers the selection too, which does not show as busy: a redraw would take the target of the dialog away.
	#isPending: boolean = false;

	constructor(options: ObserversScenarioOptions)
	{
		this.#workflowId = options.workflowId;
		this.#viewedUserId = options.viewedUserId;
		this.#api = options.api;
		this.#selectUsers = options.selectUsers;
		this.#onChange = options.onChange;
		this.#state = {
			items: uniqueItems(options.initial.items),
			canEdit: options.initial.canEdit === true,
			busy: false,
			error: null,
			notice: null,
		};
	}

	getState(): ObserversState
	{
		return { ...this.#state, items: [...this.#state.items] };
	}

	async add(target: HTMLElement): Promise<void>
	{
		if (this.#isPending)
		{
			return;
		}

		this.#isPending = true;
		try
		{
			const userIds = await this.#selectUsers({
				target,
				selectedIds: this.#state.items.map((item) => item.id),
			});

			if (Type.isArrayFilled(userIds))
			{
				await this.#write(
					() => this.#api.add(this.#workflowId, userIds),
					Loc.getMessage('BPWFI_SLIDER_OBSERVERS_ADDED_ARIA'),
				);
			}
		}
		finally
		{
			this.#isPending = false;
		}
	}

	async remove(userId: number): Promise<void>
	{
		if (this.#isPending)
		{
			return;
		}

		this.#isPending = true;
		try
		{
			await this.#write(
				() => this.#api.remove(this.#workflowId, userId),
				Loc.getMessage('BPWFI_SLIDER_OBSERVERS_REMOVED_ARIA'),
			);
		}
		finally
		{
			this.#isPending = false;
		}
	}

	async #write(request: () => Promise<ObserversPayload>, notice: string): Promise<void>
	{
		this.#update({ busy: true, error: null, notice: null });

		try
		{
			this.#update({ ...this.#fromPayload(await request()), busy: false, error: null, notice });
		}
		catch (failure)
		{
			const error = getErrorPhrase(getCodes(failure));

			try
			{
				const actual = await this.#api.list(this.#workflowId, this.#viewedUserId);
				this.#update({ ...this.#fromPayload(actual), busy: false, error });
			}
			catch
			{
				this.#update({ busy: false, error: getErrorPhrase([]) });
			}
		}
	}

	#fromPayload(payload: ObserversPayload): { items: Array<ObserverItem>, canEdit: boolean }
	{
		return {
			items: uniqueItems(payload.items),
			canEdit: payload.canEdit === true,
		};
	}

	#update(changes: Object): void
	{
		this.#state = { ...this.#state, ...changes };
		this.#onChange(this.getState());
	}
}
