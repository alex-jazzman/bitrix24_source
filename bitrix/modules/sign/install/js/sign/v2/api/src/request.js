import { ajax, Dom, Event, Loc, Text, Type } from 'main.core';
import { UI } from 'ui.notification';
import { StubLinkType, StubNotAvailable, StubType } from 'ui.sidepanel-content';

import { getFileNameFromContentDisposition } from './content-disposition';
import { getErrorMessage } from './error/error-message';
import { getSortedErrors } from './error/sorted-errors';
import { type ControllerError } from './type';

const SIGN_CLIENT_CONNECTION_ERROR_CODE = 'SIGN_CLIENT_CONNECTION_ERROR';
const AJAX_CONTROLLER_URL = '/bitrix/services/main/ajax.php';
const DOWNLOAD_FRAME_TTL = 5 * 60 * 1000;
let downloadFrameSequence = 0;
// How many entities of the set the answer leaves out. It travels with the file so that the
// caller needs no second call to warn about them.
const SKIPPED_COUNT_HEADER = 'X-Sign-Skipped-Count';

export type FileResponse = {
	blob: Blob,
	fileName: string | null,
	skippedCount: number,
};

export type ErrorNotificationFilter = (error: { errors?: Array<ControllerError> }) => boolean;

function notify(content: string): void
{
	UI.Notification.Center.notify({
		content: Text.encode(content),
		autoHideDelay: 4000,
	});
}

function showClientConnectionError(): void
{
	const stub = new StubNotAvailable({
		title: Loc.getMessage('SIGN_JS_V2_API_ERROR_CLIENT_CONNECTION_TITLE'),
		desc: Loc.getMessage('SIGN_JS_V2_API_ERROR_CLIENT_CONNECTION_DESC'),
		type: StubType.noConnection,
		link: {
			text: Loc.getMessage('SIGN_JS_V2_API_ERROR_CLIENT_CONNECTION_LINK_TEXT'),
			value: '18740976',
			type: StubLinkType.helpdesk,
		},
	});
	stub.openSlider();
}

export async function request(
	method: string,
	endpoint: string,
	data: ?Object,
	notifyError: ?boolean = true,
	suppressErrorNotification: ?ErrorNotificationFilter = null,
): Promise<Object>
{
	const config: Parameters<typeof BX.ajax.runAction>[2] = { method };
	if (method === 'POST')
	{
		Object.assign(config, { data }, {
			preparePost: false,
			headers: [
				{
					name: 'Content-Type',
					value: 'application/json',
				},
			],
		});
	}

	try
	{
		const response = await ajax.runAction(endpoint, config);
		if (response.errors?.length > 0)
		{
			throw new Error(response.errors[0].message);
		}

		return response.data;
	}
	catch (ex)
	{
		if (!notifyError)
		{
			return ex;
		}

		if (suppressErrorNotification?.(ex) === true)
		{
			throw ex;
		}

		const { message = `Error in ${endpoint}`, errors = [] } = ex;
		const sortedErrors = getSortedErrors(errors, SIGN_CLIENT_CONNECTION_ERROR_CODE);
		const errorCode = sortedErrors[0]?.code ?? '';

		if (errorCode === SIGN_CLIENT_CONNECTION_ERROR_CODE)
		{
			showClientConnectionError();

			throw ex;
		}

		if (errorCode === 'LICENSE_LIMITATIONS')
		{
			top.BX.UI.InfoHelper.show('limit_office_e_signature_box');

			throw ex;
		}

		if (errorCode === 'SIGN_DOCUMENT_INCORRECT_STATUS')
		{
			const stub = new StubNotAvailable({
				title: Loc.getMessage('SIGN_DOCUMENT_INCORRECT_STATUS_STUB_TITLE'),
				desc: Loc.getMessage('SIGN_DOCUMENT_INCORRECT_STATUS_STUB_DESC'),
				type: StubType.notAvailable,
			});
			stub.openSlider();

			// close previous slider (with editor)
			const slider = BX.SidePanel.Instance.getTopSlider();
			const onSliderCloseHandler = (e: BX.SidePanel.Event): void => {
				if (slider !== e.getSlider())
				{
					return;
				}

				window.top.BX.removeCustomEvent(
					slider.getWindow(),
					'SidePanel.Slider:onClose',
					onSliderCloseHandler,
				);

				const sliders = window.top.BX.SidePanel.Instance.getOpenSliders();
				for (let i = sliders.length - 2; i >= 0; i--)
				{
					if (sliders[i].getUrl().startsWith('/sign/doc/'))
					{
						sliders[i].close();

						return;
					}
				}
			};

			window.top.BX.addCustomEvent(slider.getWindow(), 'SidePanel.Slider:onClose', onSliderCloseHandler);

			throw ex;
		}

		if (errorCode === 'B2E_RESTRICTED_ON_TARIFF' || errorCode === 'B2E_SIGNERS_LIMIT_REACHED_ON_TARIFF')
		{
			top.BX.UI.InfoHelper.show('limit_office_e_signature');

			throw ex;
		}

		notify(getErrorMessage(sortedErrors, Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON'), message));

		throw ex;
	}
}

export function post(
	endpoint: string,
	data: Object | null = null,
	notifyError: boolean = true,
	suppressErrorNotification: ?ErrorNotificationFilter = null,
): Promise<Object>
{
	return request('POST', endpoint, data, notifyError, suppressErrorNotification);
}

function createDownloadForm(endpoint: string, frameName: string): HTMLFormElement
{
	return Dom.create('form', {
		attrs: {
			method: 'post',
			action: `${AJAX_CONTROLLER_URL}?action=${encodeURIComponent(endpoint)}`,
			target: frameName,
		},
		style: {
			display: 'none',
		},
	});
}

export function postDownload(endpoint: string, data: Object): void
{
	downloadFrameSequence += 1;
	const frameName = `sign-download-${Date.now()}-${downloadFrameSequence}`;
	const frame = Dom.create('iframe', {
		attrs: {
			name: frameName,
			title: '',
			'aria-hidden': 'true',
		},
		style: {
			display: 'none',
		},
	});
	const form = createDownloadForm(endpoint, frameName);
	const appendField = (name: string, value: mixed): HTMLInputElement => {
		const field = Dom.create('input', {
			attrs: {
				type: 'hidden',
				name,
				value: String(value),
			},
		});
		Dom.append(field, form);

		return field;
	};

	const csrfField = appendField('sessid', Loc.getMessage('bitrix_sessid'));
	Object.entries(data).forEach(([name, value]) => {
		if (Type.isArray(value))
		{
			value.forEach((item) => appendField(`${name}[]`, item));

			return;
		}

		appendField(name, value);
	});

	let cleanupTimeout: number | null = null;
	const cleanup = (): void => {
		if (cleanupTimeout !== null)
		{
			clearTimeout(cleanupTimeout);
		}

		Event.unbind(frame, 'load', onFrameLoad);
		Dom.remove(form);
		Dom.remove(frame);
	};
	let csrfWasRetried = false;
	const onFrameLoad = () => {
		let responseText = '';
		try
		{
			responseText = frame.contentDocument?.body?.textContent?.trim() ?? '';
		}
		catch
		{
			responseText = 'unreadable response';
		}

		// The initial about:blank document and a successful attachment have no response body.
		if (responseText === '')
		{
			return;
		}

		let errors: Array<ControllerError> = [];
		try
		{
			const response = JSON.parse(responseText);
			errors = Type.isArray(response?.errors) ? response.errors : [];
		}
		catch
		{
			// A non-JSON response is still a failed download and needs a common error notification.
		}

		const rotatedCsrfToken = getRotatedCsrfToken(errors);
		if (!csrfWasRetried && rotatedCsrfToken !== null)
		{
			csrfWasRetried = true;
			Loc.setMessage('bitrix_sessid', rotatedCsrfToken);
			csrfField.value = rotatedCsrfToken;
			csrfField.setAttribute('value', rotatedCsrfToken);
			if (frame.contentDocument?.body)
			{
				frame.contentDocument.body.textContent = '';
			}
			form.submit();

			return;
		}

		const sortedErrors = getSortedErrors(errors, SIGN_CLIENT_CONNECTION_ERROR_CODE);
		notify(getErrorMessage(
			sortedErrors,
			Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON'),
			`Error in ${endpoint}`,
		));
		cleanup();
	};
	Event.bind(frame, 'load', onFrameLoad);

	Dom.append(frame, document.body);
	Dom.append(form, document.body);
	form.submit();
	cleanupTimeout = setTimeout(cleanup, DOWNLOAD_FRAME_TTL);
}

// The file of a successful answer always comes as an attachment: Content-Disposition is set by
// \CFile::viewByUser for every Engine\Response\File. Anything else - an error json, a page of an
// intermediate node, the output of a fatal error - is not the file that was asked for.
function isAttachment(response: Response): boolean
{
	return (response.headers.get('Content-Disposition') ?? '').trim().toLowerCase().startsWith('attachment');
}

function getSkippedCount(response: Response): number
{
	const count = Number.parseInt(response.headers.get(SKIPPED_COUNT_HEADER) ?? '', 10);

	return Number.isInteger(count) && count > 0 ? count : 0;
}

async function getResponseErrors(response: Response): Promise<Array<ControllerError>>
{
	try
	{
		const { errors } = await response.json();

		return Type.isArray(errors) ? errors : [];
	}
	catch
	{
		return [];
	}
}

async function fetchFile(endpoint: string, data: Object): Promise<Response>
{
	try
	{
		const headers = {
			'Content-Type': 'application/json',
			'X-Bitrix-Csrf-Token': Loc.getMessage('bitrix_sessid'),
		};

		// main/services/ajax.php reads the site out of this header before the prolog, so without it
		// a multisite portal answers in the context of its default site and the file arrives named
		// in another language. Sent only when the page really knows the site, exactly as
		// BX.ajax.runAction does: an absent message would travel as the string `undefined`.
		const siteId = Loc.getMessage('SITE_ID');
		if (Type.isStringFilled(siteId))
		{
			headers['X-Bitrix-Site-Id'] = siteId;
		}

		return await fetch(`${AJAX_CONTROLLER_URL}?action=${endpoint}`, {
			method: 'POST',
			credentials: 'same-origin',
			headers,
			body: JSON.stringify(data),
		});
	}
	catch
	{
		const content = Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON');
		notify(content);

		throw new Error(content);
	}
}

// The token of a rotated session travels back with the refusal, exactly as BX.ajax.runAction gets
// it: the caller stores the new one and repeats the request once.
function getRotatedCsrfToken(errors: Array<ControllerError>): string | null
{
	const csrf = errors.find((error) => error?.code === 'invalid_csrf')?.customData?.csrf;

	return Type.isStringFilled(csrf) ? csrf : null;
}

async function readFileBlob(response: Response): Promise<Blob>
{
	try
	{
		return await response.blob();
	}
	catch
	{
		const content = Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON');
		notify(content);

		throw new Error(content);
	}
}

export async function postFile(endpoint: string, data: Object): Promise<FileResponse>
{
	let response = await fetchFile(endpoint, data);
	let errors = [];

	if (!response.ok || !isAttachment(response))
	{
		errors = await getResponseErrors(response);
		const rotatedCsrf = getRotatedCsrfToken(errors);
		if (rotatedCsrf !== null)
		{
			Loc.setMessage('bitrix_sessid', rotatedCsrf);
			response = await fetchFile(endpoint, data);
			errors = response.ok && isAttachment(response) ? [] : await getResponseErrors(response);
		}
	}

	if (!response.ok || !isAttachment(response))
	{
		const sortedErrors = getSortedErrors(errors, SIGN_CLIENT_CONNECTION_ERROR_CODE);
		const content = getErrorMessage(
			sortedErrors,
			Loc.getMessage('SIGN_JS_V2_API_ERROR_COMMON'),
			`Error in ${endpoint}`,
		);
		notify(content);

		throw new Error(content);
	}

	// The body is read after the headers already promised a file, so a connection lost here throws
	// past the fetch above: without its own notification the failure would reach the user as a
	// download that never starts.
	const blob: Blob = await readFileBlob(response);

	return {
		blob,
		fileName: getFileNameFromContentDisposition(response.headers.get('Content-Disposition')),
		skippedCount: getSkippedCount(response),
	};
}
