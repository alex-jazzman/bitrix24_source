import { ajax, Type } from 'main.core';

import { ACTION } from '../../../const/approval';
import {
	type ApprovalRulesState,
	type RuleSet,
	type RuleSuggestion,
	type SuggestionBatch,
	type SuggestionStatus,
} from '../../../const/types';
import { mapRuleFromDto, mapSetFromDto, mapSetToDto, mapStateFromDto, mapUserIdsFromDto } from './mappers';
import {
	type ApprovalRulesStateDto,
	type DraftHashDto,
	type DraftResponseDto,
	type ReconcileResponseDto,
	type RuleDto,
	type SaveResponseDto,
	type ServerError,
	type SuggestionDto,
	type SuggestResponseDto,
	type SwitchResponseDto,
	type UserIdsDto,
} from './types';

/**
 * The only place the editor talks to the server from. Every action of `bizproc.ApprovalRules` is asked
 * for by name: the own set is addressed by its owner, so no action of the set takes an id.
 */

type AjaxResponse<T> = {
	data?: T,
	errors?: ServerError[],
};

/** A refusal of the server, with the errors it named. */
export class BackendError extends Error
{
	errors: ServerError[];

	constructor(errors: ServerError[])
	{
		super(errors[0]?.message ?? '');
		this.name = 'BackendError';
		this.errors = errors;
	}
}

/**
 * A refusal arrives as the answer itself (`errors` of a rejected `runAction`) or as a broken
 * connection, and the caller gets one shape either way.
 */
function toBackendError(error: unknown): BackendError
{
	const errors = (error as AjaxResponse<unknown>)?.errors;
	if (Array.isArray(errors) && errors.length > 0)
	{
		return new BackendError(errors);
	}

	if (error instanceof BackendError)
	{
		return error;
	}

	return new BackendError([{
		code: '',
		message: error instanceof Error ? error.message : String(error ?? ''),
	}]);
}

/**
 * The one way a write leaves the editor. The payload goes as ordinary form fields (`data`) and never
 * as a json body (`json`): the actions of the controller declare their parameters, and the binder of
 * the kernel fills a declared parameter out of POST and QUERY alone. A json body reaches no parameter,
 * and the action refuses with «Could not find value for parameter» before a line of it runs.
 *
 * Nested payloads travel in the bracket notation of php, so the rules of a set arrive whole. What the
 * form cannot spell is an empty list: a key whose value is an empty array leaves no field behind at
 * all, and an action that declares such a parameter without a default sees nothing arrive.
 */
async function post<T>(action: string, data: Record<string, unknown>): Promise<AjaxResponse<T>>
{
	try
	{
		return await ajax.runAction(action, { method: 'POST', data });
	}
	catch (error)
	{
		throw toBackendError(error);
	}
}

/** Handing the set out and taking it back are written the same way and answer with the ids they touched. */
async function writeAssignment(action: string, setId: number, userIds: number[]): Promise<number[]>
{
	const response = await post<UserIdsDto>(action, { setId, userIds });

	return mapUserIdsFromDto(response?.data?.userIds);
}

/** Both personal switches are written the same way and answer with the state they were left in. */
async function setSwitch(action: string, enabled: boolean): Promise<boolean>
{
	const response = await post<SwitchResponseDto>(action, { enabled });

	return response?.data?.enabled !== false;
}

/**
 * Suggested rules as the editor keeps them. A suggestion is a new rule whatever the server sent: it
 * gets its own `clientId` and no id, so a save can only add it. The basis is a whole number of decisions.
 */
function mapSuggestionsFromDto(dtos: SuggestionDto[] | undefined): RuleSuggestion[]
{
	return (Type.isArray(dtos) ? dtos : [])
		.filter((dto: SuggestionDto): dto is SuggestionDto & { rule: RuleDto } => {
			return Type.isPlainObject(dto?.rule);
		})
		.map((dto: SuggestionDto & { rule: RuleDto }, index: number) => {
			const basis = Math.trunc(Number(dto.basis ?? 0));

			return {
				rule: { ...mapRuleFromDto(dto.rule, index), id: null },
				basis: Number.isFinite(basis) && basis > 0 ? basis : 0,
			};
		})
	;
}

function readSuggestionStatus(status: string | undefined): SuggestionStatus
{
	return status === 'not_enough_history' ? 'not_enough_history' : 'ok';
}

function readOptionalString(value: string | null | undefined): string | null
{
	const read = String(value ?? '');

	return read === '' ? null : read;
}

export const Backend = {
	/**
	 * @param documentType signed document type the fields are asked for; without it the answer carries
	 *                     no fields and the employee picks the type first
	 */
	async get(documentType: string | null = null): Promise<ApprovalRulesState>
	{
		try
		{
			const response: AjaxResponse<ApprovalRulesStateDto> = await ajax.runAction(ACTION.GET, {
				data: documentType === null ? {} : { documentType },
			});

			return mapStateFromDto(response?.data ?? null);
		}
		catch (error)
		{
			throw toBackendError(error);
		}
	},

	async save(set: RuleSet): Promise<number>
	{
		const response = await post<SaveResponseDto>(ACTION.SAVE, mapSetToDto(set));

		return Number(response?.data?.setId ?? 0);
	},

	/**
	 * Sends a description of the approval habits of the employee to the model. The draft is not the
	 * answer of this call: the question goes into the queue of the `ai` module, and the hash it answers
	 * with is what the answer of the model is recognized by on the pull channel.
	 */
	async draftFromText(text: string, documentType: string): Promise<string>
	{
		const response = await post<DraftHashDto>(ACTION.DRAFT_FROM_TEXT, { text, documentType });

		const hash = String(response?.data?.hash ?? '');
		if (hash === '')
		{
			throw new BackendError([{ code: '', message: '' }]);
		}

		return hash;
	},

	/**
	 * Reads the answer the model sent into a draft of a set. The reading belongs to the server: the
	 * closed lists and the limits of a set live there, and an answer of a model is trusted no further
	 * than what the employee types by hand. Nothing is written - the draft is saved by the usual save.
	 */
	async normalizeDraft(answer: unknown, documentType: string): Promise<RuleSet>
	{
		const response = await post<DraftResponseDto>(ACTION.NORMALIZE_DRAFT, { answer, documentType });

		const draft = response?.data?.draft ?? null;
		if (draft === null)
		{
			throw new BackendError([{ code: '', message: '' }]);
		}

		return mapSetFromDto(draft);
	},

	/**
	 * Asks for the rules the decisions of the employee on the opened type suggest. The answer is no set:
	 * it carries neither a name nor a switch, and nothing is written. When the model was asked too, the
	 * hash names its queue job and the package is what its answer is reconciled against.
	 */
	async suggest(documentType: string): Promise<SuggestionBatch>
	{
		const response = await post<SuggestResponseDto>(ACTION.SUGGEST, { documentType });
		const data = response?.data ?? {};

		return {
			status: readSuggestionStatus(data.status),
			suggestions: mapSuggestionsFromDto(data.rules),
			package: readOptionalString(data.package),
			hash: readOptionalString(data.hash),
		};
	},

	/**
	 * Reads the answer of the model into rules against the signed candidates of `suggest`. An empty list
	 * means the answer reduced to nothing, and the rules of the statistics stay.
	 */
	async reconcileSuggestions(answer: unknown, documentType: string, pkg: string): Promise<RuleSuggestion[]>
	{
		const response = await post<ReconcileResponseDto>(
			ACTION.RECONCILE_SUGGESTIONS,
			{ answer, documentType, package: pkg },
		);

		return mapSuggestionsFromDto(response?.data?.rules);
	},

	/**
	 * The direct subordinates the set may be handed to. The server decides who they are, and it
	 * decides again when a task of theirs is parsed - the editor only shows the list of the moment.
	 */
	async getAssignable(): Promise<number[]>
	{
		try
		{
			const response: AjaxResponse<UserIdsDto> = await ajax.runAction(ACTION.GET_ASSIGNABLE, {});

			return mapUserIdsFromDto(response?.data?.userIds);
		}
		catch (error)
		{
			throw toBackendError(error);
		}
	},

	async assign(setId: number, userIds: number[]): Promise<number[]>
	{
		return writeAssignment(ACTION.ASSIGN, setId, userIds);
	},

	async unassign(setId: number, userIds: number[]): Promise<number[]>
	{
		return writeAssignment(ACTION.UNASSIGN, setId, userIds);
	},

	async setUserSwitch(enabled: boolean): Promise<boolean>
	{
		return setSwitch(ACTION.SET_USER_SWITCH, enabled);
	},

	async setNotifySwitch(enabled: boolean): Promise<boolean>
	{
		return setSwitch(ACTION.SET_NOTIFY_SWITCH, enabled);
	},
};
