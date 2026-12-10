import { ajax, Type } from 'main.core';

import { type HtmlEditorSource } from '../../../editor-application';

export type AiLockSnapshot = {
	operationId: string,
	expiresAt: string,
};

export type AiHistorySnapshot = { diskVersionId: number, expectedVersion: string };

export type AiLockState = {
	historySnapshot?: AiHistorySnapshot,
	aiLock: AiLockSnapshot | null,
	session: {
		status: 'active' | 'expired', expiresAt: string,
		globalContentVersion: number, currentGlobalContentVersion: number,
	} | null,
};

type RunAction = (action: string, options: { data: Record<string, unknown> }) => Promise<{ data: unknown }>;

export class AiLockService
{
	#runAction: RunAction;

	constructor(runAction: RunAction = ajax.runAction.bind(ajax))
	{
		this.#runAction = runAction;
	}

	async read(
		source: HtmlEditorSource,
		sessionHash: string,
		includeHistorySnapshot: boolean = false,
	): Promise<AiLockState>
	{
		const response = await this.#runAction('disk.api.file.getHtmlAiLockState', {
			data: {
				fileId: source.fileId,
				attachedObjectId: source.attachedObjectId,
				...(source.uniqueCode ? { uniqueCode: source.uniqueCode } : {}),
				sessionHash,
				...(includeHistorySnapshot ? { includeHistorySnapshot: true } : {}),
			},
		});
		const value = response.data;
		if (!Type.isPlainObject(value) || !Object.hasOwn(value, 'aiLock') || !Object.hasOwn(value, 'session'))
		{
			throw new TypeError('HTML AI lock state is invalid.');
		}
		const lock = value.aiLock;
		const session = value.session;
		if (
			(lock !== null && (!Type.isPlainObject(lock)
				|| !Type.isStringFilled(lock.operationId)
				|| !Type.isStringFilled(lock.expiresAt)
				|| !Number.isFinite(Date.parse(lock.expiresAt))))
			|| (session !== null && (!Type.isPlainObject(session)
				|| !['active', 'expired'].includes(String(session.status))
				|| !Type.isStringFilled(session.expiresAt)
				|| !Number.isFinite(Date.parse(session.expiresAt))
				|| !isVersion(session.globalContentVersion) || !isVersion(session.currentGlobalContentVersion)))
		)
		{
			throw new TypeError('HTML AI lock state is invalid.');
		}

		const state = { aiLock: lock, session } as AiLockState;
		if (includeHistorySnapshot && isHistorySnapshot(value.historySnapshot))
		{
			state.historySnapshot = value.historySnapshot;
		}

		return state;
	}
}

function isVersion(value: unknown): value is number
{
	return Type.isNumber(value) && Number.isSafeInteger(value) && value >= 0;
}

export function isHistorySnapshot(value: unknown): value is AiHistorySnapshot
{
	return Type.isPlainObject(value) && isVersion(value.diskVersionId) && value.diskVersionId > 0
		&& Type.isString(value.expectedVersion) && /^[\da-f]{12}$/.test(value.expectedVersion);
}
