import { Type, ajax } from 'main.core';
import { UI } from 'ui.notification';
import { type BaseEvent } from 'main.core.events';

import { VoteApplication, SNAPSHOT_READ_TIMEOUT_MS } from 'vote.application';
import { DeadlineType, calculateDeadline, isCustomDeadlineValid, toRfc3339 } from 'vote.lib.deadline';
import { SnapshotKind, SnapshotStatus, type SnapshotKindType, type SnapshotResult } from 'vote.store.vote';
import {
	type BackendVote,
	type LifecycleAction,
	type LifecycleError,
	type LifecycleOperation,
	type LifecyclePendingOperation,
	type LifecycleResult,
	type ResumeDeadlineChoice,
} from './type';

export const BackendModuleId = 'im';
export const BackendEntityType = 'Bitrix\\Vote\\Attachment\\ImMessageConnector';

export type EntityAuthParams = {
	moduleId: string,
	entityType: string,
};

type SnapshotTicket = {
	requestEpoch: number,
	requestId: number,
};

type SendingOperation = {
	operationId: string,
	request: Promise<LifecycleResult>,
};

type PendingOperation = {
	operationId: string,
	expectedCycleVersion: number,
	action: LifecycleAction,
	deadline: ?string,
	deadlineType: ?string,
	customDate: ?Date,
	requestEpoch: number,
	lifecycleEnabled: ?boolean,
	entityId: number,
	voteId: number,
};

const LifecycleActionName = Object.freeze({
	stop: 'stop',
	resume: 'resume',
});

// The server has decided on these: the same operation is not sent again, a new action takes a new one.
const SETTLING_ERROR_CODES = new Set([
	'ACCESS_DENIED',
	'DEADLINE_INVALID',
	'POLL_CYCLE_CONFLICT',
	'POLL_LIFECYCLE_DISABLED',
	'POLL_OPERATION_CONFLICT',
	'POLL_OPERATION_INVALID',
	'POLL_STATE_CONFLICT',
]);
const RELOADING_ERROR_CODES = new Set(['POLL_CYCLE_CONFLICT', 'POLL_LIFECYCLE_DISABLED', 'POLL_STATE_CONFLICT']);
const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
const PENDING_ERROR_CODE = 'POLL_OPERATION_PENDING';
const DEADLINE_INVALID_ERROR_CODE = 'DEADLINE_INVALID';
const UNAVAILABLE_ERROR_CODE = 'POLL_LIFECYCLE_DISABLED';

export class ImVoteService
{
	static instance: ImVoteService;
	#app: VoteApplication = null;
	#requestSequence: number = 0;
	#unversionedReloads: Set<number> = new Set();
	#pendingOperations: Map<number, PendingOperation> = new Map();
	#sendingOperations: Map<number, SendingOperation> = new Map();
	#confirmedOperationIds: Set<string> = new Set();
	#unknownOutcomeIds: Set<string> = new Set();
	#reconciledRevisions: Map<string, string> = new Map();

	static init(): ImVoteService
	{
		return ImVoteService.getInstance();
	}

	static getInstance(): ImVoteService
	{
		if (!ImVoteService.instance)
		{
			ImVoteService.instance = new ImVoteService();
		}

		return ImVoteService.instance;
	}

	constructor()
	{
		this.#app = VoteApplication.init();
		// The application waits for the read to end: a poll has one read of its card on the way.
		this.#app.subscribe('loadVotes', ({ data }: BaseEvent): Promise<void> => {
			const { entityIds, voteIds, isReload = false } = data;

			return this.#load(entityIds, voteIds, isReload);
		});
	}

	async #load(entityIds: Array<number>, voteIds: Array<string>, isReload: boolean = false): Promise<void>
	{
		const tickets = new Map();
		voteIds.forEach((voteId) => {
			tickets.set(Number(voteId), this.#createTicket(voteId));
		});
		const fallbackTicket = { requestEpoch: 0, requestId: this.#nextRequestId() };

		try
		{
			const response = await this.#getManyVotes(entityIds, isReload);
			if (!response?.data?.items)
			{
				this.#setLoading(voteIds, false);

				return;
			}

			await Promise.all(response.data.items.map((item) => {
				const ticket = tickets.get(Number(item?.VOTE_ID)) ?? fallbackTicket;

				return this.#updateStore(item, ticket, SnapshotKind.read);
			}));
		}
		catch (ex)
		{
			// The application repeats a failed reload for the pulls it has taken over.
			if (isReload)
			{
				throw ex;
			}

			this.#app.handleLoadError(entityIds);
			this.#notifyAjaxError(ex);
			this.#setLoading(voteIds, false);
		}
	}

	recordAuthorResultView(entityId: number): Promise
	{
		return ajax.runAction('vote.AttachedVote.recordAuthorResultView', {
			data: {
				...this.#getEntityParams(),
				entityId,
			},
		});
	}

	async reloadVote(entityId: number, voteId: string): Promise<boolean>
	{
		this.#setLoading([voteId], true);
		try
		{
			const response = await this.#getManyVotes([entityId]);
			const item = response?.data?.items?.find((attach) => {
				return Number(attach.voteId ?? attach.VOTE_ID) === Number(voteId);
			});
			if (!item)
			{
				return false;
			}

			this.#updateStore(item);

			return true;
		}
		catch
		{
			return false;
		}
		finally
		{
			this.#setLoading([voteId], false);
		}
	}

	#notifyAjaxError(ex): void
	{
		if (Type.isObject(ex) && Type.isArrayFilled(ex.errors))
		{
			const content = ex?.errors[0]?.message ?? 'Unexpected error';
			UI.Notification.Center.notify({
				content,
				autoHideDelay: 4000,
			});
		}
		else
		{
			console.error(ex);
		}
	}

	// A reload ends its request by the time the application stops waiting for it: no read is left hanging.
	#getManyVotes(entityIds: Array<number>, isReload: boolean = false): Promise
	{
		const config = {
			data: {
				...this.#getEntityParams(),
				entityIds,
			},
		};
		if (isReload)
		{
			config.timeout = SNAPSHOT_READ_TIMEOUT_MS / 1000;
		}

		return ajax.runAction('vote.AttachedVote.getMany', config);
	}

	#setLoading(voteIds: Array<string>, isLoading: boolean): void
	{
		voteIds.forEach((voteId) => {
			this.#app.getStore().dispatch('vote/setLoadingStatus', {
				isLoading,
				voteId,
			});
		});
	}

	async sendVote(
		ballot: { [questionId: number]: number[] },
		voteId: string,
		entityId: number,
		message: { [questionId: number]: { [answerId: number]: string } } = {},
	): Promise<void>
	{
		this.#setLoading([voteId], true);
		const expectedCycleVersion = this.#getCycleVersion(voteId);
		this.#invalidateReads(voteId);
		const ticket = this.#createTicket(voteId);
		try
		{
			const response = await this.#sendBackendVote(ballot, entityId, message, expectedCycleVersion);
			if (!response?.data?.attach)
			{
				this.#setLoading([voteId], false);

				return;
			}

			await this.#applyMutationSnapshot(response.data.attach, ticket, voteId);
		}
		catch (ex)
		{
			this.#setLoading([voteId], false);
			await this.#applyErrorSnapshot(ex, ticket);
			throw ex;
		}
	}

	async revokeVote(entityId: number, voteId: string): Promise<boolean>
	{
		this.#setLoading([voteId], true);
		const expectedCycleVersion = this.#getCycleVersion(voteId);
		this.#invalidateReads(voteId);
		const ticket = this.#createTicket(voteId);
		try
		{
			const response = await this.#sendVoteRevokeRequest(entityId, expectedCycleVersion);
			if (response?.data?.attach)
			{
				await this.#applyMutationSnapshot(response.data.attach, ticket, voteId);
			}

			return true;
		}
		catch (response)
		{
			this.#setLoading([voteId], false);
			await this.#applyErrorSnapshot(response, ticket);
			console.error(response.errors[0].code);
			throw response;
		}
	}

	// The request of the old clients: neither an operation nor a cycle are sent.
	completeVote(entityId: number): Promise<boolean>
	{
		const voteId = this.#findVoteId(entityId);
		const ticket = this.#createTicket(voteId);

		return new Promise((resolve, reject) => {
			this.#sendVoteStopRequest(entityId)
				.then(async (response) => {
					if (response?.data?.attach)
					{
						await this.#applyMutationSnapshot(response.data.attach, ticket, voteId);
					}
					resolve(response?.data?.isStoppedByDeadline !== true);
				})
				.catch((response) => {
					console.error(response.errors[0].code);
					reject(response);
				});
		});
	}

	stopVote(entityId: number, voteId: string | number): Promise<LifecycleResult>
	{
		return this.#startOperation(LifecycleActionName.stop, entityId, Number(voteId), null);
	}

	resumeVote(entityId: number, voteId: string | number, choice: ResumeDeadlineChoice): Promise<LifecycleResult>
	{
		return this.#startOperation(LifecycleActionName.resume, entityId, Number(voteId), choice);
	}

	// Sends the unresolved operation again with all its tokens: the server replays it if it has been done.
	retryOperation(entityId: number): Promise<LifecycleResult>
	{
		const pending = this.#pendingOperations.get(entityId);
		if (!pending)
		{
			return Promise.reject(this.#createLifecycleError([{ code: PENDING_ERROR_CODE }], false, null));
		}

		return this.#sendOperation(pending);
	}

	// An operation of an unknown outcome, outdated by a new cycle or mode, is checked by the same request once
	// per revision of the card: the server replays or refuses it, a new operation is never made of it.
	// While the card is in the old mode nothing is sent: the check waits for the mode to be on again.
	reconcileOperation(entityId: number): ?Promise<LifecycleResult>
	{
		const pending = this.#pendingOperations.get(entityId);
		if (
			!pending
			|| !this.#unknownOutcomeIds.has(pending.operationId)
			|| !this.#isSuperseded(pending)
			|| this.#sendingOperations.has(entityId)
			|| this.#app.getStore().getters['vote/getRevision'](pending.voteId)?.lifecycleEnabled !== true
		)
		{
			return null;
		}

		const revisionKey = this.#getRevisionKey(pending.voteId);
		if (this.#reconciledRevisions.get(pending.operationId) === revisionKey)
		{
			return null;
		}
		this.#reconciledRevisions.set(pending.operationId, revisionKey);

		return this.#sendOperation(pending);
	}

	getPendingOperation(entityId: number): ?LifecyclePendingOperation
	{
		const pending = this.#pendingOperations.get(entityId);

		return pending ? this.#describePending(pending) : null;
	}

	#startOperation(
		action: LifecycleAction,
		entityId: number,
		voteId: number,
		choice: ?ResumeDeadlineChoice,
	): Promise<LifecycleResult>
	{
		const pending = this.#pendingOperations.get(entityId);
		if (pending && !this.#isSuperseded(pending))
		{
			if (this.#isSameIntent(pending, action, choice))
			{
				return this.#sendOperation(pending);
			}

			return Promise.reject(
				this.#createLifecycleError([{ code: PENDING_ERROR_CODE }], false, this.#describePending(pending)),
			);
		}

		// A new operation needs the cycle of a card in the new mode; it never falls back to the old request.
		const revision = this.#app.getStore().getters['vote/getRevision'](voteId);
		const expectedCycleVersion = this.#getCycleVersion(voteId);
		if (!Type.isNumber(expectedCycleVersion) || revision.lifecycleEnabled !== true)
		{
			return Promise.reject(this.#createLifecycleError([{ code: UNAVAILABLE_ERROR_CODE }], false, null));
		}

		const deadline = action === LifecycleActionName.resume ? this.#calculateResumeDeadline(choice) : null;
		if (deadline === undefined)
		{
			return Promise.reject(this.#createLifecycleError([{ code: DEADLINE_INVALID_ERROR_CODE }], false, null));
		}

		const operation: PendingOperation = {
			operationId: this.#createOperationId(),
			expectedCycleVersion,
			action,
			deadline,
			deadlineType: choice?.type ?? null,
			customDate: choice?.type === DeadlineType.custom ? new Date(choice.customDate.getTime()) : null,
			requestEpoch: this.#app.getStore().getters['vote/getRequestEpoch'](voteId),
			lifecycleEnabled: revision.lifecycleEnabled,
			entityId,
			voteId,
		};
		this.#pendingOperations.set(entityId, operation);

		return this.#sendOperation(operation);
	}

	// The absolute moment is fixed once, when the author confirms the choice; undefined marks an invalid choice.
	#calculateResumeDeadline(choice: ResumeDeadlineChoice): ?string | void
	{
		const now = new Date();
		const date = calculateDeadline(choice.type, now, choice.customDate ?? null);
		const isKnownType = Object.values(DeadlineType).includes(choice.type);
		if (!isKnownType || (choice.type === DeadlineType.custom && !isCustomDeadlineValid(date, now)))
		{
			return undefined;
		}

		return date ? toRfc3339(date) : null;
	}

	#isSameIntent(pending: PendingOperation, action: LifecycleAction, choice: ?ResumeDeadlineChoice): boolean
	{
		if (pending.action !== action)
		{
			return false;
		}

		if (action !== LifecycleActionName.resume)
		{
			return true;
		}

		if (pending.deadlineType !== choice?.type)
		{
			return false;
		}

		return choice.type !== DeadlineType.custom
			|| (Type.isDate(choice.customDate) && choice.customDate.getTime() === pending.customDate?.getTime())
		;
	}

	// A new cycle or mode of the card outdates the operation: it is only checked against the journal then.
	#isSuperseded(pending: PendingOperation): boolean
	{
		const revision = this.#app.getStore().getters['vote/getRevision'](pending.voteId);
		if (!Type.isNumber(revision?.cycleVersion))
		{
			return false;
		}

		return revision.cycleVersion !== pending.expectedCycleVersion
			|| (pending.lifecycleEnabled !== null && revision.lifecycleEnabled !== pending.lifecycleEnabled)
		;
	}

	#getRevisionKey(voteId: number): string
	{
		const revision = this.#app.getStore().getters['vote/getRevision'](voteId);

		return `${revision?.cycleVersion}:${revision?.stateVersion}:${revision?.lifecycleEnabled}`;
	}

	#describePending(pending: PendingOperation): LifecyclePendingOperation
	{
		return {
			operationId: pending.operationId,
			expectedCycleVersion: pending.expectedCycleVersion,
			action: pending.action,
			deadline: pending.deadline,
			deadlineType: pending.deadlineType,
			customDate: pending.customDate ? new Date(pending.customDate.getTime()) : null,
			requestEpoch: pending.requestEpoch,
			lifecycleEnabled: pending.lifecycleEnabled,
			isOutcomeUnknown: this.#unknownOutcomeIds.has(pending.operationId),
			isSuperseded: this.#isSuperseded(pending),
		};
	}

	// A busy operation is not sent twice: the callers that join it get no confirmation of their own.
	// Another operation of the poll on the way is waited for, so that each one gets its own outcome.
	#sendOperation(pending: PendingOperation): Promise<LifecycleResult>
	{
		const sending = this.#sendingOperations.get(pending.entityId);
		if (sending?.operationId === pending.operationId)
		{
			return sending.request.then((result: LifecycleResult) => ({ ...result, isFirstConfirmation: false }));
		}

		const execute = () => this.#executeOperation(pending);
		const request = (sending ? sending.request.then(execute, execute) : execute()).finally(() => {
			if (this.#sendingOperations.get(pending.entityId)?.request === request)
			{
				this.#sendingOperations.delete(pending.entityId);
			}
		});
		this.#sendingOperations.set(pending.entityId, { operationId: pending.operationId, request });

		return request;
	}

	async #executeOperation(pending: PendingOperation): Promise<LifecycleResult>
	{
		const ticket = this.#createTicket(pending.voteId);
		let response = null;
		try
		{
			response = await this.#sendLifecycleRequest(pending);
		}
		catch (failure)
		{
			throw await this.#handleOperationFailure(pending, failure, ticket);
		}

		const operation: ?LifecycleOperation = response?.data?.operation;
		const attach = response?.data?.attach;
		const isConfirmed = operation?.applied === true
			&& String(operation.id).toLowerCase() === pending.operationId
		;
		if (attach)
		{
			await this.#applyMutationSnapshot(attach, ticket, pending.voteId, isConfirmed);
		}

		if (!isConfirmed)
		{
			this.#unknownOutcomeIds.add(pending.operationId);
			this.#reloadSnapshot(pending.entityId, pending.voteId);

			throw this.#createLifecycleError([], true, this.#describePending(pending));
		}

		this.#settlePending(pending);
		const isFirstConfirmation = !this.#confirmedOperationIds.has(pending.operationId);
		this.#confirmedOperationIds.add(pending.operationId);
		const currentCycleVersion = this.#getCycleVersion(pending.voteId);

		return {
			operation: { ...operation },
			isFirstConfirmation,
			isCurrentCycle: currentCycleVersion === operation.resultCycleVersion,
			isStoppedByDeadline: response.data.isStoppedByDeadline === true,
		};
	}

	async #handleOperationFailure(
		pending: PendingOperation,
		failure: any,
		ticket: SnapshotTicket,
	): Promise<LifecycleError>
	{
		const errors = Type.isArray(failure?.errors) ? failure.errors : [];
		const [firstError] = errors;
		const code = firstError?.code;
		const isApplied = await this.#applyErrorSnapshot(failure, ticket);
		if (SETTLING_ERROR_CODES.has(code))
		{
			this.#settlePending(pending);
			if (!isApplied && RELOADING_ERROR_CODES.has(code))
			{
				this.#reloadSnapshot(pending.entityId, pending.voteId);
			}

			return this.#createLifecycleError(errors, false, null);
		}

		const isOutcomeUnknown = !code || code === NETWORK_ERROR_CODE;
		if (isOutcomeUnknown)
		{
			this.#unknownOutcomeIds.add(pending.operationId);
		}
		else
		{
			this.#unknownOutcomeIds.delete(pending.operationId);
		}

		return this.#createLifecycleError(errors, isOutcomeUnknown, this.#describePending(pending));
	}

	#settlePending(pending: PendingOperation): void
	{
		this.#unknownOutcomeIds.delete(pending.operationId);
		this.#reconciledRevisions.delete(pending.operationId);
		if (this.#pendingOperations.get(pending.entityId) === pending)
		{
			this.#pendingOperations.delete(pending.entityId);
		}
	}

	#createLifecycleError(
		errors: Array<{ code: string }>,
		isOutcomeUnknown: boolean,
		operation: ?LifecyclePendingOperation,
	): LifecycleError
	{
		return { errors, isOutcomeUnknown, operation };
	}

	#sendLifecycleRequest(pending: PendingOperation): Promise
	{
		const data = {
			...this.#getEntityParams(),
			entityId: pending.entityId,
			operationId: pending.operationId,
			expectedCycleVersion: pending.expectedCycleVersion,
		};
		if (pending.deadline !== null)
		{
			data.deadline = pending.deadline;
		}

		return ajax.runAction(`vote.AttachedVote.${pending.action}`, { data });
	}

	#createOperationId(): string
	{
		const bytes = crypto.getRandomValues(new Uint8Array(16));
		bytes[6] = (bytes[6] & 0x0F) | 0x40;
		bytes[8] = (bytes[8] & 0x3F) | 0x80;
		const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');

		return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
	}

	#sendVoteStopRequest(entityId: number): Promise<{ data?: { isStoppedByDeadline?: boolean } }>
	{
		return ajax.runAction('vote.AttachedVote.stop', {
			data: {
				...this.#getEntityParams(),
				entityId,
			},
		});
	}

	#sendVoteRevokeRequest(entityId: number, expectedCycleVersion: ?number): Promise
	{
		const data = {
			...this.#getEntityParams(),
			entityId,
		};
		if (Type.isNumber(expectedCycleVersion))
		{
			data.expectedCycleVersion = expectedCycleVersion;
		}

		return ajax.runAction('vote.AttachedVote.recall', { data });
	}

	#sendBackendVote(
		ballot: { [questionId: number]: number[] },
		entityId: number,
		message: { [questionId: number]: { [answerId: number]: string } },
		expectedCycleVersion: ?number,
	): Promise
	{
		const data = {
			...this.#getEntityParams(),
			entityId,
			ballot,
		};
		if (Type.isPlainObject(message) && Object.keys(message).length > 0)
		{
			data.message = message;
		}

		if (Type.isNumber(expectedCycleVersion))
		{
			data.expectedCycleVersion = expectedCycleVersion;
		}

		return ajax.runAction('vote.AttachedVote.vote', { data });
	}

	#getEntityParams(): EntityAuthParams
	{
		return {
			moduleId: BackendModuleId,
			entityType: BackendEntityType,
		};
	}

	#nextRequestId(): number
	{
		this.#requestSequence++;

		return this.#requestSequence;
	}

	#createTicket(voteId: ?(string | number)): SnapshotTicket
	{
		const requestEpoch = Type.isNil(voteId) ? 0 : this.#app.getStore().getters['vote/getRequestEpoch'](voteId);

		return { requestEpoch, requestId: this.#nextRequestId() };
	}

	#invalidateReads(voteId: string | number): void
	{
		this.#app.getStore().dispatch('vote/invalidateReads', { voteId: Number(voteId) });
	}

	#getCycleVersion(voteId: string | number): ?number
	{
		const cycleVersion = this.#app.getStore().getters['vote/getRevision'](voteId)?.cycleVersion;

		return Type.isNumber(cycleVersion) ? cycleVersion : null;
	}

	#findVoteId(entityId: number): ?number
	{
		const revisions = this.#app.getStore().state.vote?.revisionCollection ?? {};
		const found = Object.entries(revisions).find(([, revision]) => revision.entityId === entityId);

		return found ? Number(found[0]) : null;
	}

	// A committed change is a barrier for the reads started before it, whether its own answer is fresh or not.
	async #applyMutationSnapshot(
		attach: BackendVote,
		ticket: SnapshotTicket,
		voteId: ?(string | number),
		barrier: boolean = true,
	): Promise<boolean>
	{
		const result = await this.#updateStore(attach, ticket, SnapshotKind.mutation, barrier);
		if (result?.status !== SnapshotStatus.applied && !Type.isNil(voteId))
		{
			this.#setLoading([voteId], false);
		}

		return result?.status === SnapshotStatus.applied;
	}

	// The refusal of the server may bring the card it has checked the request against.
	async #applyErrorSnapshot(failure: any, ticket: SnapshotTicket): Promise<boolean>
	{
		const attach = Type.isArray(failure?.errors) ? failure.errors[0]?.customData?.attach : null;
		if (!Type.isPlainObject(attach))
		{
			return false;
		}

		const result = await this.#updateStore(attach, ticket, SnapshotKind.mutation);

		return result?.status === SnapshotStatus.applied;
	}

	#reloadSnapshot(entityId: number, voteId: number): void
	{
		void this.#load([entityId], [voteId], true);
	}

	async #updateStore(
		payload: ?BackendVote,
		ticket: SnapshotTicket = this.#createTicket(payload?.VOTE_ID),
		kind: SnapshotKindType = SnapshotKind.read,
		barrier: boolean = false,
	): Promise<?SnapshotResult>
	{
		if (!payload)
		{
			return null;
		}

		const result: ?SnapshotResult = await this.#app.getStore().dispatch('vote/applySnapshot', {
			attach: payload,
			requestEpoch: ticket.requestEpoch,
			requestId: ticket.requestId,
			kind,
			barrier,
		});
		const voteId = result?.voteId;
		if (Type.isNil(voteId))
		{
			return result;
		}

		if (result.status === SnapshotStatus.reload)
		{
			if (!this.#unversionedReloads.has(voteId))
			{
				this.#unversionedReloads.add(voteId);
				const entityId = this.#app.getStore().getters['vote/getRevision'](voteId)?.entityId;
				this.#reloadSnapshot(entityId || Number(payload.entityId), voteId);
			}
		}
		else if (result.status === SnapshotStatus.applied)
		{
			this.#unversionedReloads.delete(voteId);
		}

		return result;
	}
}
