import { Type } from 'main.core';
import { sendData, type AnalyticsOptions } from 'ui.analytics';

export type CallAnalyticsPayload = {
	tool: string;
	category: string;
	event: string;
	type?: string;
	c_section?: string;
	c_sub_section?: string;
	c_element?: string;
	status?: string;
	p1?: string;
	p2?: string;
	p3?: string;
	p4?: string;
	p5?: string;
};

export type CallAnalyticsParamKey = Exclude<keyof CallAnalyticsPayload, 'tool' | 'category' | 'event'>;

export type CallIdentifier = string | number;

type EmptyValue = undefined | null | '';

function isEmptyValue(value: unknown): value is EmptyValue
{
	return Type.isNil(value) || value === '';
}

/**
 * The only way out to ui.analytics. It puts every own key of the payload into the query string,
 * an empty one included (`st[p4]=undefined`), so the keys without a value are left out of a copy.
 * `AnalyticsOptions` narrows the status to its own few values and knows nothing of the statuses
 * of a call, which is why the payload has a type of its own and meets that one here alone.
 */
export function sendCallAnalytics(payload: CallAnalyticsPayload): void
{
	const filledFields = Object.entries(payload).filter(([, value]) => !isEmptyValue(value));

	sendData(Object.fromEntries(filledFields) as AnalyticsOptions);
}

export function buildOptionalParam<K extends CallAnalyticsParamKey>(
	key: K,
	value?: string | null,
): Partial<Record<K, string>>
{
	return isEmptyValue(value) ? {} : buildParam(key, value);
}

// Zero is a value here: `attemptCount_0` is a count, not a missing one.
export function buildPrefixedParam<K extends CallAnalyticsParamKey>(
	key: K,
	prefix: string,
	value?: string | number | null,
): Partial<Record<K, string>>
{
	return isEmptyValue(value) ? {} : buildParam(key, `${prefix}_${value}`);
}

/**
 * An entry that failed before the call existed has no identifier, and a placeholder one
 * (`callId_0`, `callId_null`) links the event to nothing. Omit the key instead of passing
 * undefined: ui.analytics puts every own key of the object into the query string.
 */
export function buildCallIdParam(callId?: CallIdentifier | null): { p5?: string }
{
	// `0` and `''` are the shapes a missing identifier takes on its way here, not calls of their own.
	const hasIdentifier = !Type.isNil(callId) && callId !== '' && callId !== 0;

	return hasIdentifier ? { p5: `callId_${callId}` } : {};
}

function buildParam<K extends CallAnalyticsParamKey>(key: K, value: string): Partial<Record<K, string>>
{
	// A literal with a computed key of a generic type widens to an index signature, so the key is written.
	const param: Partial<Record<K, string>> = {};
	param[key] = value;

	return param;
}
