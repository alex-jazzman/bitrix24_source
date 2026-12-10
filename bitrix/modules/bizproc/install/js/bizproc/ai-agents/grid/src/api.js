import { ajax, Type } from 'main.core';

import { ACCESS_STATE, GRID_API_ACTION } from './constants';
import {
	type AccessState,
	type AccessStateResponse,
	type GridApiAction,
	type BaseAjaxError,
	type BaseAjaxResponse,
	type ChangeOwnerResponse,
	type CheckExistingRunsResponse,
	type CopyAndStartActionResponse,
	type ExistingRunsDecision,
	type FetchAiAgentRowResponse,
	type SetupTemplateData,
	type VersionChangelogData,
} from './types';
import { AjaxErrorHandler } from './handler/ajax-error-handler';
import { ErrorCode } from './handler/error/error-codes';

const EXISTING_RUNS_CHECK_TIMEOUT = 8000;

// The changelog only decorates the upgrade dialog, and the dialog waits for it: an answer that
// never arrives must not keep the dialog closed, so the wait is bounded the same way the other
// pre-flight call of the extension bounds its own.
const VERSION_CHANGELOG_TIMEOUT = 8000;

const NO_WARNING_DECISION: ExistingRunsDecision = Object.freeze({ showWarning: false, systemCode: null });

const KNOWN_ACCESS_STATES: Set<string> = new Set(Object.values(ACCESS_STATE));

/**
 * The only place where a value becomes a state of access: the state is counted by the server, and
 * the client neither computes nor guesses it. A value outside the list - an older client against a
 * newer server, an answer that carries no state - means the row has no state of access at all.
 */
const toAccessState = (value: mixed): AccessState => {
	return KNOWN_ACCESS_STATES.has(value) ? value : ACCESS_STATE.NONE;
};

const toAccessStateResponse = (data: ?{ accessState?: mixed }): ?AccessStateResponse => {
	return data ? { accessState: toAccessState(data.accessState) } : null;
};

/**
 * The shared handler reports refusals before onRefusal runs. The observer may preserve a refusal as
 * a rejection when the caller must stop its cycle; otherwise a refusal answers with null.
 */
const post = async (
	action: GridApiAction,
	data: Object,
	onRefusal: ?(error: BaseAjaxResponse) => void = null,
): Promise => {
	try
	{
		const response: BaseAjaxResponse = await ajax.runAction(`bizproc.v2.${action}`, {
			method: 'POST',
			json: data || {},
		});

		return response.data;
	}
	catch (error)
	{
		const ajaxErrorHandler = new AjaxErrorHandler();
		const errorResponse = action === GRID_API_ACTION.CHANGE_OWNER && Type.isArray(error?.errors)
			? { ...error, errors: error.errors.filter((item: ?BaseAjaxError): boolean => item !== null) }
			: error
		;

		ajaxErrorHandler.handle(action, errorResponse);

		onRefusal?.(error);
	}

	return null;
};

const isOwnershipRefreshRefusal = (error: ?BaseAjaxResponse): boolean => {
	return (error?.errors ?? []).some((item: BaseAjaxError): boolean => {
		if (item?.code === ErrorCode.TEMPLATE_STALE)
		{
			return true;
		}

		if (item?.code === ErrorCode.COMMIT_UNKNOWN)
		{
			return true;
		}

		return item?.code === ErrorCode.POST_COMMIT_FAILED;
	});
};

const isAccessDeniedRefusal = (error: ?BaseAjaxResponse): boolean => {
	return (error?.errors ?? []).some(
		(item: BaseAjaxError): boolean => item?.code === 'accessDenied',
	);
};

const withTimeout = async (request: Promise, timeout: number): Promise => {
	let timeoutId = null;

	try
	{
		return await Promise.race([
			request,
			new Promise((resolve, reject) => {
				timeoutId = setTimeout(() => reject(new Error('timeout')), timeout);
			}),
		]);
	}
	finally
	{
		clearTimeout(timeoutId);
	}
};

/**
 * The only place where the raw pre-flight answer becomes a decision: "show" requires
 * showWarning === true together with a non-empty systemCode, anything else means "do not show".
 */
const toExistingRunsDecision = (response: ?CheckExistingRunsResponse): ExistingRunsDecision => {
	const data = response?.data;

	if (data?.showWarning !== true || !Type.isStringFilled(data?.systemCode))
	{
		return { ...NO_WARNING_DECISION };
	}

	return { showWarning: true, systemCode: data.systemCode };
};

/**
 * The only place where the payload of the changelog answer becomes a list: the lines go into the
 * dialog as they are, so the whole answer is taken only when every element really is a string, and
 * anything else - a missing key, a wrong shape, a refusal - becomes an empty list.
 */
const toChangelogItems = (data: ?VersionChangelogData): Array<string> => {
	const items = data?.items;

	return Type.isArray(items) && items.every((item: mixed): boolean => Type.isString(item)) ? items : [];
};

/**
 * The payload of the abandon answer (API-02) becomes a yes only for a copy the server reports deleted.
 */
const isLaunchAbandoned = (response: ?{ data: ?{ deleted?: mixed } }): boolean => response?.data?.deleted === true;

const gridApi: { ... } = {
	startTemplate: (templateId: number): Promise<void> => {
		return post(GRID_API_ACTION.START_TEMPLATE, { templateId });
	},
	/**
	 * Launches a copy of the template (API-01). awaitSetupConfirmation tells the server that the grid
	 * reports back once the setup wizard of the copy is closed: until then the copy is not an agent of
	 * the grid, and afterwards the grid asks the server whether it became one.
	 */
	copyAndStartTemplate: (templateId: number): Promise<CopyAndStartActionResponse> => {
		return post(
			GRID_API_ACTION.COPY_AND_START_TEMPLATE,
			{ templateId, awaitSetupConfirmation: true },
			(error: BaseAjaxResponse): void => {
				if (isAccessDeniedRefusal(error))
				{
					throw error;
				}
			},
		);
	},
	fetchRow: (templateId: number): Promise<FetchAiAgentRowResponse> => {
		return post(GRID_API_ACTION.FETCH_ROW, { templateId });
	},

	/**
	 * Hands back a launched copy whose setup wizard was left without the final step (API-02): the
	 * server deletes the copy in the same request. Deliberately bypasses post(): the user left the
	 * wizard and asked for nothing, so a failure is not reported - the server cleanup by age removes
	 * the copy instead. Resolves whether the copy was deleted and never rejects.
	 */
	abandonLaunch: async (templateId: number): Promise<boolean> => {
		try
		{
			const response = await ajax.runAction(
				`bizproc.v2.${GRID_API_ACTION.ABANDON_LAUNCH}`,
				{
					method: 'POST',
					json: { templateId },
				},
			);

			return isLaunchAbandoned(response);
		}
		catch
		{
			return false;
		}
	},

	/**
	 * Changes of the version the agent can move to (API-02), asked for when the upgrade dialog
	 * opens. Deliberately bypasses post(): the list only decorates the dialog, so a failure of it
	 * must neither be reported to the user nor keep the dialog closed - a refusal, a shape that
	 * does not match the contract and an answer that never arrives all come back as an empty list,
	 * and the dialog then opens without the block, exactly as it does today.
	 */
	fetchVersionChangelog: async (templateId: number): Promise<Array<string>> => {
		try
		{
			const response = await withTimeout(
				ajax.runAction(`bizproc.v2.${GRID_API_ACTION.FETCH_VERSION_CHANGELOG}`, {
					method: 'POST',
					json: { templateId },
				}),
				VERSION_CHANGELOG_TIMEOUT,
			);

			return toChangelogItems(response?.data);
		}
		catch
		{
			return [];
		}
	},

	/**
	 * Hands a launched copy over to another employee. expectedOwnerId is the owner the grid was
	 * rendered with: the server refuses the write as templateStale instead of transferring the copy
	 * on top of an ownership that changed meanwhile, so it is passed as seen and never recomputed here.
	 *
	 * onStaleData requests a reread after templateStale, commitUnknown or postCommitFailed.
	 * Every refusal returns null; these three outcomes require the list to catch up with the server.
	 */
	changeOwner: (
		templateId: number,
		expectedOwnerId: number,
		newOwnerId: number,
		onStaleData: ?() => void = null,
	): Promise<?ChangeOwnerResponse> => {
		return post(
			GRID_API_ACTION.CHANGE_OWNER,
			{ templateId, expectedOwnerId, newOwnerId },
			(error: BaseAjaxResponse): void => {
				if (isOwnershipRefreshRefusal(error))
				{
					onStaleData?.();
				}
			},
		);
	},

	/**
	 * Asks the owner of a foreign launched copy for access to the agent (C2) and leaves the
	 * composition of its members (C3). Both answer with the state the row goes to, so the row
	 * switches without reloading the list; a refusal is answered with nothing and reported by the
	 * shared handler of post().
	 */
	requestAccess: async (templateId: number): Promise<?AccessStateResponse> => {
		return toAccessStateResponse(await post(GRID_API_ACTION.REQUEST_ACCESS, { templateId }));
	},
	leaveAgent: async (templateId: number): Promise<?AccessStateResponse> => {
		return toAccessStateResponse(await post(GRID_API_ACTION.LEAVE_AGENT, { templateId }));
	},

	/**
	 * The form of the wizard of settings of one launched copy (C4), asked for when the address of the
	 * page names that copy. The answer carries the same payload the launch of a copy carries, so the
	 * wizard opens by the very same call; a refusal - a member of the composition has no right to the
	 * wizard - is answered with nothing and reported by the shared handler.
	 */
	fetchSetupData: async (templateId: number): Promise<?SetupTemplateData> => {
		const data = await post(GRID_API_ACTION.FETCH_SETUP_DATA, { templateId });

		return data?.setupTemplateData ?? null;
	},

	/**
	 * Pre-flight check before launching a system template (API-01). Deliberately bypasses post():
	 * network, contract or timeout failures degrade to "do not show the warning". An explicit access
	 * refusal is reported by the shared handler and rejects to stop the launch cycle.
	 *
	 * A positive answer spends the personal right to see the warning on the server, so the method
	 * must not be replayed "just in case".
	 */
	checkExistingRuns: async (templateId: number): Promise<ExistingRunsDecision> => {
		try
		{
			const response: CheckExistingRunsResponse = await withTimeout(
				ajax.runAction(`bizproc.v2.${GRID_API_ACTION.CHECK_EXISTING_RUNS}`, {
					method: 'POST',
					json: { templateId },
				}),
				EXISTING_RUNS_CHECK_TIMEOUT,
			);

			return toExistingRunsDecision(response);
		}
		catch (error)
		{
			if (isAccessDeniedRefusal(error))
			{
				new AjaxErrorHandler().handle(GRID_API_ACTION.CHECK_EXISTING_RUNS, error);

				throw error;
			}

			return { ...NO_WARNING_DECISION };
		}
	},
};

export {
	gridApi,
	post,
	isAccessDeniedRefusal,
	toAccessState,
	withTimeout,
};
