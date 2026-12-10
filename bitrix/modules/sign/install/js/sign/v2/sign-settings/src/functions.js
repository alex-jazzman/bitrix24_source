import { Loc, Tag, Text, Type } from 'main.core';
import { EventEmitter } from 'main.core.events';
import { DocumentMode } from 'sign.type';
import { type ValidatePlaceholdersResult } from 'sign.v2.api';
import { MessageBox, MessageBoxButtons } from 'ui.dialogs.messagebox';

type WizardLike = {
	toggleBtnActiveState: (buttonId: string, isDisabled: boolean) => void,
};

type PlaceholderValidationApi = {
	validatePlaceholders: (uid: string) => Promise<ValidatePlaceholdersResult>,
};

type DocumentPlaceholderValidationApi = {
	getDocumentPlaceholderValidationStatus: (uid: string) => Promise<{ ready: boolean }>,
};

type SingleDocumentPlaceholderValidationApi = PlaceholderValidationApi & DocumentPlaceholderValidationApi;

type PlaceholderValidationOptions = {
	isCancelled?: () => boolean,
	cancellation?: Promise<void>,
};

type PlaceholderWarningOptions = {
	cancellation?: Promise<void>,
};

type GroupPlaceholderValidationApi = {
	getDocumentGroupPlaceholderValidationStatus: (groupId: number) => Promise<{ ready: boolean }>,
};

type GroupPlaceholderValidationResultApi = {
	validateDocumentGroupPlaceholders: (groupId: number) => Promise<ValidatePlaceholdersResult>,
};

type B2ePlaceholderValidationApi = PlaceholderValidationApi
	& DocumentPlaceholderValidationApi
	& GroupPlaceholderValidationApi
	& GroupPlaceholderValidationResultApi
;

type GroupPlaceholderValidationWaitOptions = {
	wait?: (timeout: number) => Promise<void>,
	maxAttempts?: number,
	isCancelled?: () => boolean,
	cancellation?: Promise<void>,
	requestTimeout?: number,
};

type SingleDocumentPlaceholderValidationOptions = PlaceholderValidationOptions
	& GroupPlaceholderValidationWaitOptions
;

type B2ePlaceholderValidationOptions = PlaceholderValidationOptions & GroupPlaceholderValidationWaitOptions;

type GroupPlaceholderValidationOutcome =
	| { type: 'response', response: { ready: boolean } }
	| { type: 'error', error: mixed }
	| { type: 'timeout' }
	| { type: 'cancelled' }
;

type SidePanelCancellationOptions = {
	isCancelled: () => boolean,
	cancellation: Promise<void>,
};

type PlaceholderDocument = {
	uid: string,
	hasPlaceholders?: boolean,
};

type ValidatePlaceholdersReasonKey =
	| 'broken'
	| 'scenario_forbidden'
	| 'region_unavailable'
	| 'type_unsupported'
;

const reasonKeys: ValidatePlaceholdersReasonKey[] = [
	'broken',
	'scenario_forbidden',
	'region_unavailable',
	'type_unsupported',
];

function getUnsupportedCodes(result: ValidatePlaceholdersResult): string[]
{
	return [...new Set(
		reasonKeys.flatMap((reason) => result.reasons?.[reason] ?? []),
	)];
}

function getMessage(code: string, fallbackCode: ?string = null): string
{
	if (Loc.hasMessage(code))
	{
		const message = Loc.getMessage(code);
		if (Type.isStringFilled(message))
		{
			return message;
		}
	}

	if (fallbackCode !== null && Loc.hasMessage(fallbackCode))
	{
		return Loc.getMessage(fallbackCode) ?? '';
	}

	return '';
}

function createPlaceholderWarningMessage(result: ValidatePlaceholdersResult): HTMLElement
{
	const codeItems = getUnsupportedCodes(result).map((code) => Tag.render`
		<li class="sign-settings__placeholder-warning-item">
			<code class="sign-settings__placeholder-warning-code">${Text.encode(code)}</code>
		</li>
	`);

	return Tag.render`
		<div class="sign-settings__placeholder-warning">
			<p class="sign-settings__placeholder-warning-description">
				${Text.encode(getMessage('SIGN_SETTINGS_PLACEHOLDER_WARNING_DESCRIPTION'))}
			</p>
			<div
				class="sign-settings__placeholder-warning-list-title"
				id="sign-placeholder-warning-list-title"
			>
				${Text.encode(getMessage('SIGN_SETTINGS_PLACEHOLDER_WARNING_LIST_TITLE'))}
			</div>
			<ul
				class="sign-settings__placeholder-warning-list"
				role="list"
				tabindex="0"
				aria-labelledby="sign-placeholder-warning-list-title"
			>${codeItems}</ul>
			<p class="sign-settings__placeholder-warning-action">
				${Text.encode(getMessage('SIGN_SETTINGS_PLACEHOLDER_WARNING_ACTION'))}
			</p>
		</div>
	`;
}

export function showUnsupportedPlaceholdersWarning(
	result: ValidatePlaceholdersResult,
	options: PlaceholderWarningOptions = {},
): Promise<boolean>
{
	const { cancellation } = options;

	return new Promise((resolve) => {
		let settled = false;
		const finish = (decision: boolean, messageBox: MessageBox, shouldClose: boolean = true) => {
			if (settled)
			{
				return;
			}

			settled = true;
			if (shouldClose)
			{
				messageBox.close();
			}
			resolve(decision);
		};
		const messageBox = MessageBox.create({
			title: getMessage('SIGN_SETTINGS_PLACEHOLDER_WARNING_TITLE'),
			message: createPlaceholderWarningMessage(result),
			buttons: MessageBoxButtons.OK_CANCEL,
			okCaption: getMessage(
				'SIGN_SETTINGS_PLACEHOLDER_WARNING_CONTINUE',
				'UI_MESSAGE_BOX_OK_CAPTION',
			),
			cancelCaption: getMessage(
				'SIGN_SETTINGS_PLACEHOLDER_WARNING_BACK',
				'UI_MESSAGE_BOX_CANCEL_CAPTION',
			),
			useAirDesign: true,
			onOk: (currentMessageBox: MessageBox) => finish(true, currentMessageBox),
			onCancel: (currentMessageBox: MessageBox) => finish(false, currentMessageBox),
			popupOptions: {
				id: 'sign-placeholder-warning',
				closeIcon: false,
				closeByEsc: true,
				events: {
					onPopupClose: () => finish(false, messageBox, false),
					onPopupDestroy: () => finish(false, messageBox, false),
				},
			},
		});
		messageBox.show();
		cancellation?.then(() => finish(false, messageBox));
	});
}

function mergeValidationResults(results: ValidatePlaceholdersResult[]): ValidatePlaceholdersResult
{
	const reasons = {};
	for (const reason of reasonKeys)
	{
		const codes = [...new Set(results.flatMap((result) => result.reasons?.[reason] ?? []))];
		if (codes.length > 0)
		{
			reasons[reason] = codes;
		}
	}

	return {
		hasUnsupported: Object.keys(reasons).length > 0,
		reasons,
	};
}

export async function shouldContinueWithUnsupportedPlaceholders(
	api: PlaceholderValidationApi,
	documents: PlaceholderDocument[],
	options: PlaceholderValidationOptions = {},
): Promise<boolean>
{
	const { isCancelled = () => false, cancellation } = options;
	const validation = Promise.all(
		documents.map(async (document): Promise<?ValidatePlaceholdersResult> => {
			try
			{
				const result = await api.validatePlaceholders(document.uid);

				return result.hasUnsupported ? result : null;
			}
			catch (error)
			{
				console.error('Validate document placeholders error:', error);

				return null;
			}
		}),
	);
	const results = await Promise.race([
		validation,
		...(cancellation ? [cancellation.then(() => null)] : []),
	]);
	if (results === null || isCancelled())
	{
		return false;
	}

	const result = mergeValidationResults(results.filter(Boolean));

	return result.hasUnsupported
		? showUnsupportedPlaceholdersWarning(result, { cancellation })
		: true
	;
}

export async function shouldContinueWithUnsupportedGroupPlaceholders(
	api: GroupPlaceholderValidationResultApi,
	groupId: number,
	options: PlaceholderValidationOptions = {},
): Promise<boolean>
{
	const { isCancelled = () => false, cancellation } = options;
	let result: ?ValidatePlaceholdersResult = null;
	try
	{
		result = await Promise.race([
			api.validateDocumentGroupPlaceholders(groupId),
			...(cancellation ? [cancellation.then(() => null)] : []),
		]);
	}
	catch (error)
	{
		console.error('Validate document group placeholders error:', error);

		return true;
	}

	if (result === null || isCancelled())
	{
		return false;
	}

	return result.hasUnsupported
		? showUnsupportedPlaceholdersWarning(result, { cancellation })
		: true
	;
}

export async function shouldContinueWithUnsupportedSingleDocumentPlaceholders(
	api: SingleDocumentPlaceholderValidationApi,
	document: PlaceholderDocument,
	options: SingleDocumentPlaceholderValidationOptions = {},
): Promise<boolean>
{
	const { isCancelled = () => false } = options;
	const ready = await waitForDocumentPlaceholderValidation(api, document.uid, options);
	if (!ready && !isCancelled())
	{
		console.error('Document is not ready for placeholder validation');
	}

	if (isCancelled())
	{
		return false;
	}

	return shouldContinueWithUnsupportedPlaceholders(api, [document], options);
}

export async function shouldContinueWithUnsupportedB2ePlaceholders(
	api: B2ePlaceholderValidationApi,
	groupId: ?number,
	documents: PlaceholderDocument[],
	options: B2ePlaceholderValidationOptions = {},
): Promise<boolean>
{
	const { isCancelled = () => false } = options;
	if (groupId !== null)
	{
		const ready = await waitForGroupPlaceholderValidation(api, groupId, options);
		if (!ready && !isCancelled())
		{
			console.error('Document group is not ready for placeholder validation');
		}

		if (isCancelled())
		{
			return false;
		}

		return shouldContinueWithUnsupportedGroupPlaceholders(api, groupId, options);
	}

	if (documents.length > 1)
	{
		console.error('Cannot validate placeholders of multiple B2E documents without a group id');

		return true;
	}

	return documents.length === 1
		? shouldContinueWithUnsupportedSingleDocumentPlaceholders(api, documents[0], options)
		: true
	;
}

async function requestPlaceholderValidationStatus(
	request: () => Promise<{ ready: boolean }>,
	requestTimeout: number,
	cancellation?: Promise<void>,
): Promise<GroupPlaceholderValidationOutcome>
{
	let timeoutId = null;
	const statusRequest = request()
		.then(
			(response) => ({ type: 'response', response }),
			(error) => ({ type: 'error', error }),
		)
	;
	const timeout = new Promise((resolve) => {
		timeoutId = setTimeout(() => resolve({ type: 'timeout' }), requestTimeout);
	});
	const candidates = [statusRequest, timeout];
	if (cancellation)
	{
		candidates.push(cancellation.then(() => ({ type: 'cancelled' })));
	}

	const outcome = await Promise.race(candidates);
	clearTimeout(timeoutId);

	return outcome;
}

async function waitForNextPlaceholderValidationAttempt(
	wait: (timeout: number) => Promise<void>,
	cancellation?: Promise<void>,
): Promise<boolean>
{
	if (!cancellation)
	{
		await wait(1000);

		return true;
	}

	return Promise.race([
		wait(1000).then(() => true),
		cancellation.then(() => false),
	]);
}

function getPlaceholderValidationDecision(
	outcome: GroupPlaceholderValidationOutcome,
	requestName: string,
): ?boolean
{
	if (outcome.type === 'cancelled')
	{
		return false;
	}

	if (outcome.type === 'timeout')
	{
		console.error(`${requestName} timed out`);

		return false;
	}

	if (outcome.type === 'error')
	{
		console.error(`${requestName} error:`, outcome.error);

		return false;
	}

	if (!Type.isBoolean(outcome.response?.ready))
	{
		console.error(`${requestName} received an invalid response:`, outcome.response);

		return false;
	}

	return outcome.response.ready ? true : null;
}

async function waitForPlaceholderValidation(
	request: () => Promise<{ ready: boolean }>,
	requestName: string,
	options: GroupPlaceholderValidationWaitOptions = {},
): Promise<boolean>
{
	const {
		wait = (timeout) => new Promise((resolve) => {
			setTimeout(resolve, timeout);
		}),
		maxAttempts = 180,
		isCancelled = () => false,
		cancellation,
		requestTimeout = 10000,
	} = options;

	for (let attempt = 0; attempt < maxAttempts; attempt++)
	{
		if (isCancelled())
		{
			return false;
		}

		// eslint-disable-next-line no-await-in-loop
		const outcome = await requestPlaceholderValidationStatus(
			request,
			requestTimeout,
			cancellation,
		);
		const decision = getPlaceholderValidationDecision(outcome, requestName);
		if (decision !== null)
		{
			return decision;
		}

		if (attempt + 1 < maxAttempts)
		{
			// eslint-disable-next-line no-await-in-loop
			const shouldContinue = await waitForNextPlaceholderValidationAttempt(wait, cancellation);
			if (!shouldContinue)
			{
				return false;
			}
		}
	}

	return false;
}

export async function waitForGroupPlaceholderValidation(
	api: GroupPlaceholderValidationApi,
	groupId: number,
	options: GroupPlaceholderValidationWaitOptions = {},
): Promise<boolean>
{
	return waitForPlaceholderValidation(
		() => api.getDocumentGroupPlaceholderValidationStatus(groupId),
		'Get document group placeholder validation status',
		options,
	);
}

export async function waitForDocumentPlaceholderValidation(
	api: DocumentPlaceholderValidationApi,
	uid: string,
	options: GroupPlaceholderValidationWaitOptions = {},
): Promise<boolean>
{
	return waitForPlaceholderValidation(
		() => api.getDocumentPlaceholderValidationStatus(uid),
		'Get document placeholder validation status',
		options,
	);
}

export async function runWithSidePanelCancellation(
	currentSidePanel: mixed,
	callback: (options: SidePanelCancellationOptions) => Promise<boolean>,
): Promise<boolean>
{
	let cancelled = false;
	let resolveCancellation = () => {};
	const cancellation = new Promise((resolve) => {
		resolveCancellation = resolve;
	});
	const onSliderClose = () => {
		cancelled = true;
		resolveCancellation();
	};

	if (currentSidePanel)
	{
		EventEmitter.subscribe(currentSidePanel, 'SidePanel.Slider:onCloseStart', onSliderClose);
	}

	try
	{
		return await callback({
			isCancelled: () => cancelled,
			cancellation,
		});
	}
	finally
	{
		if (currentSidePanel)
		{
			EventEmitter.unsubscribe(currentSidePanel, 'SidePanel.Slider:onCloseStart', onSliderClose);
		}
	}
}

export function preventConcurrentExecution(
	callback: () => Promise<boolean>,
): () => Promise<boolean>
{
	let inProgress = false;

	return async (): Promise<boolean> => {
		if (inProgress)
		{
			return false;
		}

		inProgress = true;
		try
		{
			return await callback();
		}
		finally
		{
			inProgress = false;
		}
	};
}

export function decorateResultBeforeCompletion(
	innerCallback: () => Promise<boolean>,
	onSuccess: () => void | Promise<void>,
	onFail: () => void | Promise<void>,
): () => Promise<boolean>
{
	return async () => {
		let result = false;
		try
		{
			result = await innerCallback();
		}
		catch (e)
		{
			await onFail();
			throw e;
		}

		if (result)
		{
			await onSuccess();
		}
		else
		{
			await onFail();
		}

		return result;
	};
}

export function isTemplateMode(mode: string): boolean
{
	return mode === DocumentMode.template;
}

export function getFilledStringOrUndefined(value: string): string | undefined
{
	return Type.isStringFilled(value) ? value : undefined;
}

export function setInitialNextButtonState(wizard: WizardLike, uid?: string): void
{
	wizard.toggleBtnActiveState('next', !Type.isStringFilled(uid));
}
