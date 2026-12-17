import { Type, Loc, ajax, Event } from 'main.core';

// The outcome of ajax.runAction for a failure without an answer of the controller
function createNetworkError(reason): Object
{
	return {
		status: 'error',
		data: { ajaxRejectData: reason },
		errors: [{ code: 'NETWORK_ERROR', message: 'Network error' }],
	};
}

/**
 * Repeats ajax.runAction for a controller action over fetch: the same URL, headers and form body,
 * the same outcome objects, one repeat with the new token after invalid_csrf, onAjaxFailure on auth and status.
 * WebKit does not carry the click's user activation through an XMLHttpRequest callback, a fetch promise keeps it.
 */
export function fetchControllerAction(action: string, data: Object, isCsrfRetry: boolean = false): Promise
{
	const url = `/bitrix/services/main/ajax.php?action=${encodeURIComponent(action)}`;
	const headers = {
		'Bx-ajax': 'true',
		'Content-Type': 'application/x-www-form-urlencoded',
		'X-Bitrix-Csrf-Token': Loc.getMessage('bitrix_sessid') ?? '',
	};
	if (Loc.hasMessage('SITE_ID'))
	{
		headers['X-Bitrix-Site-Id'] = Loc.getMessage('SITE_ID');
	}

	const body = ajax.prepareData(data);
	const reportFailure = (reason, httpStatus) => {
		Event.EventEmitter.emit('onAjaxFailure', new Event.BaseEvent({
			compatData: [reason, httpStatus, { url, method: 'POST', data: body }],
		}));
	};

	return window.fetch(url, { method: 'POST', credentials: 'same-origin', headers, body })
		.then((response) => {
			let failed = true;
			if (!response.ok)
			{
				reportFailure('status', response.status);
			}
			else if (response.headers?.get('X-Bitrix-Ajax-Status') === 'Authorize')
			{
				reportFailure('auth', response.status);
			}
			else
			{
				failed = false;
			}

			return response.json().then((answer) => {
				if (failed)
				{
					throw answer;
				}

				return answer;
			});
		})
		.then((answer) => {
			const csrfError = Type.isPlainObject(answer) && Type.isArray(answer.errors)
				? answer.errors.find((error) => error?.code === 'invalid_csrf' && error.customData?.csrf)
				: null;
			if (csrfError && !isCsrfRetry)
			{
				Loc.setMessage('bitrix_sessid', csrfError.customData.csrf);

				return fetchControllerAction(action, data, true);
			}

			if (!Type.isPlainObject(answer) || answer.status !== 'success')
			{
				throw answer;
			}

			return answer;
		})
		.catch((reason) => {
			if (Type.isPlainObject(reason) && reason.status && Object.hasOwn(reason, 'data'))
			{
				throw reason;
			}

			throw createNetworkError(reason);
		});
}
