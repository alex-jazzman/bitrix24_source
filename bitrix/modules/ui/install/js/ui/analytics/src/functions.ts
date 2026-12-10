import { ajax as Ajax, Extension, Type } from 'main.core';
import { type AnalyticsOptions } from './types';

function isValidAnalyticsData(analytics: AnalyticsOptions): boolean
{
	if (!Type.isPlainObject(analytics))
	{
		console.error('BX.UI.Analytics: {analytics} must be an object.');

		return false;
	}

	const requiredFields: Array<keyof AnalyticsOptions> = ['event', 'tool', 'category'];
	for (const field of requiredFields)
	{
		if (!Type.isStringFilled(analytics[field]))
		{
			console.error(
				`BX.UI.Analytics: The "${field}" property in the "analytics" object must be a non-empty string.`,
			);

			return false;
		}
	}

	const additionalFields: Array<keyof AnalyticsOptions> = ['p1', 'p2', 'p3', 'p4', 'p5'];
	for (const field of additionalFields)
	{
		if (Type.isNil(analytics[field]))
		{
			continue;
		}

		// check the text that goes into the request, so a non-string value cannot bypass the rule
		const value = String(analytics[field]);
		if (value.split('_').length > 2)
		{
			console.error(
				`BX.UI.Analytics: The "${field}" property (${value}) in the "analytics" object`
				+ ' must be a string containing a single underscore.',
			);

			return false;
		}
	}

	return true;
}

// PHP decodes %5B/%5D in a parameter name before parsing brackets, so such keys would nest arrays in st[...]
const KEY_WITH_BRACKETS = /[[\]]/;

function isSafeKey(key: string): boolean
{
	return key !== '' && !KEY_WITH_BRACKETS.test(key);
}

// Matches a surrogate pair (kept) or a lone surrogate, which makes encodeURIComponent throw URIError
const SURROGATE = /([\uD800-\uDBFF][\uDC00-\uDFFF])|[\uD800-\uDFFF]/g;

function encode(text: string): string
{
	return encodeURIComponent(text.replaceAll(SURROGATE, (match: string, pair?: string): string => pair ?? '\uFFFD'));
}

function pickSendableFields(analytics: AnalyticsOptions): Array<[string, string]>
{
	const fields: Array<[string, string]> = [];
	for (const [key, value] of Object.entries(analytics))
	{
		if (Type.isNil(value) || value === '')
		{
			continue;
		}

		if (!isSafeKey(key))
		{
			console.error(
				`BX.UI.Analytics: The property name "${key}" in the "analytics" object is not allowed, skipped.`,
			);

			continue;
		}

		fields.push([key, String(value)]);
	}

	return fields;
}

function buildUrlByFields(fields: Array<[string, string]>): string
{
	const url = new URL('/_analytics/', window.location.origin);
	url.search = fields.map(([key, value]) => `st[${encode(key)}]=${encode(value)}`).join('&');

	return url.toString();
}

export function sendAnalyticsData(analytics: AnalyticsOptions): void
{
	if (!isValidAnalyticsData(analytics))
	{
		return;
	}

	const fields = pickSendableFields(analytics);

	const settings = Extension.getSettings('ui.analytics');
	const collectData = settings.get('collectData', false);
	if (!collectData)
	{
		return;
	}

	void Ajax({
		method: 'GET',
		url: buildUrlByFields(fields),
	});
}
