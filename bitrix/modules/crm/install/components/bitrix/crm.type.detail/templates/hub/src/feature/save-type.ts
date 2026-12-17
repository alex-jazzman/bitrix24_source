import {
	type TypeFormAdapter,
	type TypeFormFieldError,
	type TypeFormSaveError,
} from '../infrastructure/service/type-form-adapter';
import { createSaveRequest } from '../lib/save-request/save-request';
import { type TypeHubValues } from '../model/type-hub-store';

declare const BX: any;

export type SaveTypeDeps = {
	adapter: Pick<TypeFormAdapter, 'save'>;
	getValues: () => TypeHubValues;
	// Brings free-text fields to their stored form before the payload is read, so the snapshot committed
	// below matches what the server receives.
	normalizeValues: () => void;
	commitSnapshot: (values: TypeHubValues) => void;
	getTypeId: () => number;
	isRestricted: boolean;
	isWaiting: () => boolean;
	sendAnalytics: (status: 'attempt' | 'success' | 'error', id?: number) => void;
	showRestriction: () => void;
	afterSave: (response: Awaited<ReturnType<TypeFormAdapter['save']>>) => void;
	setWaiting: (waiting: boolean) => void;
	// The refusal of the save itself; other flows of the screen keep their own list of texts.
	showSaveErrors: (error: TypeFormSaveError) => void;
	// Suppresses the duplicate cancel analytics after a successful save (prod #isCancelEventRegistered).
	markCancelEventRegistered: () => void;
};

// Save flow with full parity to prod: restriction gate before reading state, double-click
// guard, panel wait state, single request through crm.type-model, afterSave (setUrlTemplates, then
// resolveAfterSaveAction decides whether the screen stays, goes to the created type or closes), errors to
// the shared banner, analytics attempt/success/error.
export class SaveType
{
	#deps: SaveTypeDeps;
	#inProgress: boolean = false;

	constructor(deps: SaveTypeDeps)
	{
		this.#deps = deps;
	}

	execute(): void
	{
		const deps = this.#deps;

		if (deps.isRestricted)
		{
			deps.showRestriction();

			return;
		}

		if (this.#inProgress || deps.isWaiting())
		{
			return;
		}

		this.#inProgress = true;
		deps.normalizeValues();
		const request = createSaveRequest(deps.getValues, deps.commitSnapshot);
		deps.setWaiting(true);

		deps.sendAnalytics('attempt');

		deps.adapter.save(request.values).then((response) => {
			deps.sendAnalytics('success', deps.getTypeId());

			deps.markCancelEventRegistered();
			request.commit();
			this.#inProgress = false;
			deps.setWaiting(false);
			deps.afterSave(response);
		}).catch((reason: unknown) => {
			deps.sendAnalytics('error', deps.getTypeId());

			deps.showSaveErrors(toTypeFormSaveError(reason));
			this.#inProgress = false;
			deps.setWaiting(false);
		});
	}
}

// The field of the page address the server binds its errors to (customData.field).
export const PAGE_CODE_FIELD = 'CUSTOM_SECTION_PAGE_CODE';
const ADDRESS_ERROR_CODES: ReadonlySet<string> = new Set(['INVALID_ADDRESS', 'ADDRESS_ALREADY_EXISTS', 'ADDRESS_BUSY']);

export type SaveErrorsView = {
	// Under the field of the page address.
	pageCodeError: string,
	// The common alert of the screen.
	messages: string[],
};

export function isPageCodeError(error: TypeFormFieldError): boolean
{
	return error.customData?.field === PAGE_CODE_FIELD && ADDRESS_ERROR_CODES.has(error.code);
}

// The address errors of the page go under its field while the field is offered, the rest stay in the alert, so no
// message is shown twice. A message is matched to its server error by position: both lists are made of the same
// answer. A local refusal of the model has no server errors, and all its messages go to the alert.
export function routeSaveErrors(error: TypeFormSaveError, isPageCodeOffered: boolean): SaveErrorsView
{
	const isAligned = error.fieldErrors.length === error.messages.length;
	const pageCodeIndexes = isPageCodeOffered && isAligned
		? error.fieldErrors.flatMap((fieldError, index) => (isPageCodeError(fieldError) ? [index] : []))
		: [];

	return {
		pageCodeError: pageCodeIndexes.length > 0 ? error.messages[pageCodeIndexes[0]] : '',
		messages: error.messages.filter((message, index) => !pageCodeIndexes.includes(index)),
	};
}

// The adapter rejects with TypeFormSaveError; anything else that ends up here (an exception thrown after the
// answer) is shown as text, the way the list of texts showed it before.
export function toTypeFormSaveError(reason: unknown): TypeFormSaveError
{
	if (isTypeFormSaveError(reason))
	{
		return reason;
	}

	return {
		messages: Array.isArray(reason) ? reason.map(String) : [String(reason)],
		fieldErrors: [],
	};
}

function isTypeFormSaveError(reason: unknown): reason is TypeFormSaveError
{
	return reason instanceof Object
		&& 'messages' in reason
		&& 'fieldErrors' in reason
		&& Array.isArray(reason.messages)
		&& Array.isArray(reason.fieldErrors)
	;
}

export function getCurrentSlider(): any
{
	return BX.SidePanel?.Instance?.getSliderByWindow(window);
}
