import { Loc, Text, Type } from 'main.core';
import { NoteRequestError } from 'note.client';
import { notify, notifyError, notifyWithAction } from 'note.ui.notify';

import { TemplateDocumentService } from '../infrastructure/service/template-document-service';
import { TemplateService } from '../infrastructure/service/template-service';
import { type TemplateItem } from '../model/template-list';

const TITLE_MAX_LENGTH = 255;

// Reads again what the caller shows of the templates.
export type ReloadTemplates = () => Promise<unknown>;

export type RenameTemplateParams = {
	item: TemplateItem,
	title: string,
	reload: ReloadTemplates,
	service?: TemplateDocumentService,
};

export type DeleteTemplateParams = {
	item: TemplateItem,
	// The heading names the template; the message tells where it goes.
	confirm: (message: string, heading: string) => Promise<boolean>,
	reload: ReloadTemplates,
	service?: TemplateDocumentService,
};

export type SetTemplateVisibilityParams = {
	item: TemplateItem,
	isPublic: boolean,
	reload: ReloadTemplates,
	service?: TemplateService,
};

function message(code: string, title: string = ''): string
{
	return Loc.getMessage(code, { '#TITLE#': title }) ?? '';
}

function showError(content: string, retry: (() => void) | null = null): void
{
	if (retry === null)
	{
		notifyError({ content, position: 'top-right' });

		return;
	}

	notifyWithAction({ content, action: 'retry', error: true, onAction: retry });
}

/**
 * A refusal of the server (rights taken away, the template gone) is told in its own words, and the
 * list is read again so that it shows what is true now; a template no longer there is told as removed.
 * A request that never got an answer offers to try again.
 */
async function handleFailure(
	error: unknown,
	item: TemplateItem,
	reload: ReloadTemplates,
	retry: () => void,
): Promise<void>
{
	const failure = NoteRequestError.fromRejection(error);
	if (failure.isRequestFailure)
	{
		showError(message('NOTE_TEMPLATES_REQUEST_ERROR'), retry);

		return;
	}

	await reload().catch(() => null);
	// The list holds a page of the templates only: whether this one is still there is asked of it alone.
	let present = true;
	try
	{
		present = await new TemplateService().get(item.id) !== null;
	}
	catch
	{
		// It could not be read either: the refusal itself is what is left to tell.
	}

	if (!present)
	{
		showError(message('NOTE_TEMPLATES_REMOVED'));

		return;
	}

	// The balloon renders HTML: the words of the server are escaped like any other text.
	showError(
		Type.isStringFilled(failure.message) ? Text.encode(failure.message) : message('NOTE_TEMPLATES_REQUEST_ERROR'),
	);
}

/**
 * The name of a template is never empty (AC-029): an empty or unchanged name is not sent, and the
 * template keeps the one it had. True once the server has taken the new name.
 */
export async function renameTemplate(params: RenameTemplateParams): Promise<boolean>
{
	const { item, reload, service = new TemplateDocumentService() } = params;
	const title = String(params.title ?? '').trim().slice(0, TITLE_MAX_LENGTH);
	if (title === '' || title === item.title)
	{
		return false;
	}

	try
	{
		await service.rename(item.id, title);
	}
	catch (error)
	{
		await handleFailure(error, item, reload, () => {
			void renameTemplate(params);
		});

		return false;
	}

	await reload().catch(() => []);

	return true;
}

/**
 * Makes the template public or hides it again at once (AC-026). Answers the visibility the server set,
 * or null when it refused.
 */
export async function setTemplateVisibility(params: SetTemplateVisibilityParams): Promise<boolean | null>
{
	const { item, isPublic, reload, service = new TemplateService() } = params;
	let answer: { isPublic?: boolean } | null = null;
	try
	{
		answer = await service.setVisibility(item.id, isPublic);
	}
	catch (error)
	{
		await handleFailure(error, item, reload, () => {
			void setTemplateVisibility(params);
		});

		return null;
	}

	const nowPublic = answer?.isPublic === undefined ? isPublic : answer.isPublic === true;
	await reload().catch(() => []);
	notify({
		content: message(nowPublic ? 'NOTE_TEMPLATES_NOW_PUBLIC' : 'NOTE_TEMPLATES_NOW_PRIVATE', Text.encode(item.title)),
		position: 'top-right',
	});

	return nowPublic;
}

/**
 * Asks first, then sends the template to the recycle bin; the message about it can take
 * the template back from there.
 */
export async function deleteTemplate(params: DeleteTemplateParams): Promise<boolean>
{
	const { item, confirm, reload, service = new TemplateDocumentService() } = params;
	const asked = await confirm(
		message('NOTE_TEMPLATES_DELETE_CONFIRM_MSGVER_1'),
		message('NOTE_TEMPLATES_DELETE_CONFIRM_TITLE', item.title),
	);
	if (!asked)
	{
		return false;
	}

	return removeTemplate(item, reload, service);
}

async function removeTemplate(
	item: TemplateItem,
	reload: ReloadTemplates,
	service: TemplateDocumentService,
): Promise<boolean>
{
	try
	{
		await service.remove(item.id);
	}
	catch (error)
	{
		await handleFailure(error, item, reload, () => {
			void removeTemplate(item, reload, service);
		});

		return false;
	}

	await reload().catch(() => []);
	notifyWithAction({
		content: message('NOTE_TEMPLATES_DELETED', Text.encode(item.title)),
		action: 'undo',
		onAction: () => {
			void restoreTemplate(item, reload, service);
		},
	});

	return true;
}

async function restoreTemplate(
	item: TemplateItem,
	reload: ReloadTemplates,
	service: TemplateDocumentService,
): Promise<void>
{
	try
	{
		await service.restore(item.id);
	}
	catch (error)
	{
		const failure = NoteRequestError.fromRejection(error);
		const content = !failure.isRequestFailure && Type.isStringFilled(failure.message)
			? Text.encode(failure.message)
			: message('NOTE_TEMPLATES_REQUEST_ERROR');
		showError(content, failure.isRequestFailure ? () => {
			void restoreTemplate(item, reload, service);
		} : null);

		return;
	}

	await reload().catch(() => []);
}
