import { Type } from 'main.core';

const MAX_MS = 2_147_483_647;
const CODES = new Set([
	'api-js-load-failed', 'editor-create-failed', 'invalid-open-config', 'refresh-fetch-failed',
	'session-dead', 'recovery-failed', 'ds-error', 'save-refused', 'no-capacity',
	'reopened-unsaved-lost', 'reopened-unsaved-risk', 'app-ready-missing', 'timeout', 'unknown-error',
]);
const STAGES = new Set(['api-create', 'ready', 'document-ready', 'refresh', 'validate-config', 'apply-config']);

/** @param {unknown} value */
function record(value)
{
	return Type.isObjectLike(value) && !Array.isArray(value);
}

/** @param {unknown} value
 * @param {number} min
 * @param {number} max
 * @returns {number | null}
 */
function integer(value, min, max)
{
	return Type.isNumber(value) && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

/** @param {unknown} value
 * @param {string[]} allowed
 * @param {string | null} fallback
 * @returns {string | null}
 */
function enumeration(value, allowed, fallback = null)
{
	return Type.isString(value) && allowed.includes(value) ? value : fallback;
}

/** @param {unknown} value */
function failure(value)
{
	if (!record(value))
	{
		return null;
	}

	return {
		code: Type.isString(value.code) && CODES.has(value.code) ? value.code : 'unknown-error',
		stage: value.stage === 'create' ? 'api-create'
			: (Type.isString(value.stage) && STAGES.has(value.stage) ? value.stage : 'unknown'),
		engineCode: integer(value.engineCode, -2_147_483_648, MAX_MS),
		httpStatus: integer(value.httpStatus, 100, 599),
	};
}

/** @param {unknown} value */
export function normalizeFirstLoadDiagnostic(value)
{
	if (!record(value) || value.version !== 1
		|| !Type.isBoolean(value.appReadyReached) || !Type.isBoolean(value.documentReadyReached)
		|| !Type.isString(value.trigger)
		|| !['first_failure', 'no_signal', 'terminal', 'recovered'].includes(value.trigger))
	{
		return null;
	}

	return {
		version: 1,
		trigger: value.trigger,
		initialFailure: failure(value.initialFailure),
		lastFailure: failure(value.lastFailure),
		appReadyReached: value.appReadyReached,
		documentReadyReached: value.documentReadyReached,
		apiJsFailure: enumeration(value.apiJsFailure, [
			'load_error', 'timeout', 'api_missing', 'append_failed', 'canceled', 'unknown',
		]),
		apiJsDurationMs: Type.isNumber(value.apiJsDurationMs)
			&& Number.isFinite(value.apiJsDurationMs) && value.apiJsDurationMs >= 0
			? Math.min(MAX_MS, Math.floor(value.apiJsDurationMs)) : null,
		sseStatus: enumeration(value.sseStatus, ['connecting', 'retrying', 'checking', 'connected', 'stopped', 'closed']),
		sseReason: enumeration(value.sseReason, [
			'transport-failure', 'connect-timeout', 'probe-unconfirmed', 'budget-exhausted', 'attempts-exhausted',
			'endpoint-rejected', 'first-load-recovery', 'session-closed', 'destroyed', 'cancelled',
		]),
		online: Type.isBoolean(value.online) ? value.online : null,
		visibility: enumeration(value.visibility, ['visible', 'hidden', 'unknown'], 'unknown'),
	};
}
