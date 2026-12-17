import { Type } from 'main.core';
import { type OperationSelector, type ResetBody, type ResetResult, type Scope } from '../../const/types';
import { type ResetTransport } from './types';

export class ResetService
{
	constructor(private transport: ResetTransport)
	{}

	async reset(scope: Scope, body: ResetBody): Promise<ResetResult>
	{
		if (!validBody(body))
		{
			throw new Error('Invalid AI reset command');
		}

		return this.result(await this.transport.reset(scope, structuredClone(body)), scope);
	}

	async operation(scope: Scope, selector: OperationSelector): Promise<ResetResult>
	{
		const byOperation = uuid(selector.operationId) && selector.requestId === undefined
			&& selector.requestPortalKey === undefined;
		const byRequest = uuid(selector.requestId) && selector.operationId === undefined
			&& (selector.requestPortalKey === undefined || Type.isString(selector.requestPortalKey));
		if (!byOperation && !byRequest)
		{
			throw new Error('Invalid AI reset selector');
		}

		return this.result(await this.transport.operation(scope, selector), scope);
	}

	private result(value: unknown, scope: Scope): ResetResult
	{
		const data = value as ResetResult;
		if (!validResult(data, scope))
		{
			throw new Error('Invalid AI reset result');
		}

		return data;
	}
}

function uuid(value: unknown): value is string
{
	return Type.isString(value)
		&& /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/.test(value);
}

export function validBody(body: ResetBody): boolean
{
	const order = ['5h', 'day', 'week', 'month'];

	return body && uuid(body.requestId) && Array.isArray(body.expectedWindows)
		&& body.expectedWindows.length > 0 && body.expectedWindows.every((item, index, all) => {
		return order.includes(item) && (index === 0 || order.indexOf(all[index - 1]) < order.indexOf(item));
	})
		&& Type.isString(body.expectedRevision) && body.expectedRevision.trim().length > 0
		&& body.expectedRevision.length <= 512
		&& (body.requestPortalKey === undefined
			|| (Type.isString(body.requestPortalKey) && body.requestPortalKey.trim().length > 0));
}

function validResult(data: ResetResult, scope: Scope): boolean
{
	const op = data?.operation;
	const reset = data?.reset;
	if (!op || !uuid(op.operationId) || (op.requestId !== null && !uuid(op.requestId))
		|| op.kind !== (scope === 'personal' ? 'PERSONAL' : 'COMPANY')
		|| !validWindows(op.expectedWindows) || !nullableUuid(op.activeOperationId)
		|| !['NOT_REQUIRED', 'QUEUED', 'PUBLISHED', 'UNKNOWN'].includes(op.delivery?.state)
		|| !reset || !Type.isBoolean(reset.available) || !Type.isBoolean(reset.unlimited)
		|| !(reset.unlimited ? reset.left === null : reset.left !== null && Number.isInteger(reset.left) && reset.left >= 0)
		|| !nullableUuid(reset.activeOperationId) || !nullableDate(reset.validUntil))
	{
		return false;
	}
	const validState = (op.state === 'PROCESSING' && op.acceptedAt === null && op.completedAt === null
		&& op.decisionReason === null && op.pollAfterMs !== null && Number.isInteger(op.pollAfterMs) && op.pollAfterMs >= 0)
		|| (op.state === 'APPLIED' && date(op.acceptedAt) && date(op.completedAt)
			&& op.decisionReason === null && op.pollAfterMs === null)
		|| (op.state === 'REJECTED' && op.acceptedAt === null && date(op.completedAt)
			&& reason(op.decisionReason) && op.pollAfterMs === null);
	const offer = reset.offer;

	return validState && (reset.available
		? reset.reason === null && offer !== null && validWindows(offer.resetWindows)
			&& offer.resetWindows.length > 0 && Type.isString(offer.revision) && offer.revision.trim().length > 0
			&& nullableDate(offer.expiresAt)
		: reason(reset.reason) && offer === null);
}

export function matchesCommand(result: ResetResult, body: ResetBody, operationId: string | null): boolean
{
	const op = result.operation;

	return op.requestId === body.requestId && (operationId === null || op.operationId === operationId)
		&& op.expectedWindows.length === body.expectedWindows.length
		&& body.expectedWindows.every((window) => op.expectedWindows.includes(window));
}

function validWindows(value: unknown): value is string[]
{
	return Array.isArray(value) && new Set(value).size === value.length
		&& value.every((window) => ['5h', 'day', 'week', 'month'].includes(window));
}

function nullableUuid(value: unknown): boolean
{
	return value === null || uuid(value);
}

function date(value: unknown): boolean
{
	return Type.isString(value) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)
		&& Number.isFinite(Date.parse(value));
}

function nullableDate(value: unknown): boolean
{
	return value === null || date(value);
}

function reason(value: unknown): boolean
{
	return ['NO_RIGHT', 'NO_RESETS_LEFT', 'THRESHOLD_NOT_REACHED', 'LIMIT_NOT_EXHAUSTED',
		'NOTHING_TO_RESET', 'LEVEL_MISMATCH', 'DEMO_ACTIVE', 'NO_SUBSCRIPTION',
		'SUBSCRIPTION_UNCONFIRMED', 'BLOCKING_WINDOW_EXHAUSTED', 'MANUAL_BLOCK', 'OFFER_CHANGED',
		'NOT_LINKED', 'NO_SEAT'].includes(value as string);
}
