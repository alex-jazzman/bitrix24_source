import { Dom, Loc, Runtime, Tag, Type } from 'main.core';

import { ApiError, editorAPI } from '../api';
import { lockReadOnlySurface, releaseReadOnlySurface } from '../utils/read-only-surface';

type FormPayload = {
	id: string,
	documentType: Array<string>,
	activity: string,
	templateId?: number,
	workflow: {
		parameters: Array<{...}>,
		variables: Array<{...}>,
		template: Array<{...}>,
		constants: Array<{...}>
	},
	// The system template the form is viewed in: the settings page admits the view by it and refuses it
	// any save.
	viewTemplateId?: ?number,
	options?: {
		templateId?: number,
		draftId?: number,
		authoringDocumentType?: Array<string>,
		complexActivityName?: string,
	},
};

// Marker the inserted legacy form reads with element.closest() to stay non-editable.
const READ_ONLY_CLASS = '--js-bp-settings-readonly';

const renderPropertyDialog = async (
	contentContainer: HTMLElement,
	formData: FormData,
	isReadOnly: boolean = false,
	signal: ?AbortSignal = null,
	// Only a read-only view (a system template or a published version) locks the rendered form itself;
	// any other write lock leaves the form to the marker, as it always has.
	isSurfaceLocked: boolean = false,
): Promise<HTMLElement | null> => {
	if (Type.isUndefined(window.rootActivity))
	{
		return null;
	}

	const lang = Loc.getMessage('LANGUAGE_ID') ?? '';
	const contentUrl = `/bitrix/tools/bizproc_activity_settings.php?mode=public&bxpublic=Y&lang=${lang}&app=vue`;
	const content = await fetch(contentUrl, {
		method: 'POST',
		body: formData,
		signal,
	});
	if (content.ok === false)
	{
		throw new ApiError({
			errors: [{
				code: content.status === 403 ? 'ACCESS_DENIED' : 'REQUEST_FAILED',
				message: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BASE_SETTINGS_LOAD_ERROR'),
			}],
		});
	}

	// Runtime.html runs the <script> of the form right away, so the marker has to be in place before it:
	// the control of the form is raised before control returns to the caller.
	if (isReadOnly)
	{
		Dom.addClass(contentContainer, READ_ONLY_CLASS);
	}
	else
	{
		Dom.removeClass(contentContainer, READ_ONLY_CLASS);
	}

	if (!isSurfaceLocked)
	{
		releaseReadOnlySurface(contentContainer);
	}

	// Read before the form is inserted: an abort during the read must not leave an empty form behind.
	const html = await content.text();
	if (html.includes('data-bizprocdesigner-settings-access-denied'))
	{
		throw new ApiError({
			errors: [{
				code: 'ACCESS_DENIED',
				message: Loc.getMessage('BIZPROCDESIGNER_EDITOR_NODE_SETTINGS_BASE_SETTINGS_LOAD_ERROR'),
			}],
		});
	}

	const form = Tag.render`
		<form
			id="form-settings"
			class="bx-core-adm-dialog node-settings-form"
			name="bx_popup_form">
		</form>
	`;
	Dom.append(form, contentContainer);
	await Runtime.html(form, html);
	// Most of the legacy forms ignore the marker, so what they rendered is locked here, after their
	// scripts have run: a control those scripts add later is locked as it appears.
	if (isSurfaceLocked)
	{
		lockReadOnlySurface(contentContainer);
	}

	return form;
};

// In the view of a system template the server builds the controls from the stored row, so only the name
// of the node is sent and the scheme of the client stays out of the request.
const settingsRequestDecorators = new Set();

export function registerSettingsRequestDecorator(decorator: Object): () => void
{
	const registration = { decorator };
	settingsRequestDecorators.add(registration);

	return () => settingsRequestDecorators.delete(registration);
}

const requestSettingsControls = (
	data: Object,
	options: Object = {},
	viewTemplateId: ?number = null,
): Promise<?Object> => {
	if (viewTemplateId > 0)
	{
		return editorAPI.getViewNodeSettingsControls(
			{ templateId: viewTemplateId, activityName: data.activity?.Name ?? '' },
			options,
		);
	}

	const decorated = [...settingsRequestDecorators].reduce(
		(request, { decorator }) => decorator.decorateSettingsRequest?.(request) ?? request,
		data,
	);

	return editorAPI.getNodeSettingsControls(decorated, options);
};

const createFormData = ({
	id,
	documentType,
	activity,
	workflow,
	templateId = 0,
	viewTemplateId = null,
	options = {},
}: FormPayload): FormData => {
	const decorated = [...settingsRequestDecorators].reduce(
		(current, { decorator }) => decorator.decorateFormWorkflow?.(current) ?? current,
		workflow,
	);
	const { parameters, variables, template, constants, templateBlockInputs } = decorated;
	const postData = {
		id,
		decode: 'Y',
		module_id: documentType[0],
		entity: documentType[1],
		document_type: documentType[2],
		activity,
		arWorkflowParameters: JSON.stringify(parameters),
		arWorkflowVariables: JSON.stringify(variables),
		arWorkflowTemplate: JSON.stringify(template),
		arWorkflowConstants: JSON.stringify(constants),
		...(templateBlockInputs === null || templateBlockInputs === undefined
			? {} : { templateBlockInputs: JSON.stringify(templateBlockInputs) }),
		current_site_id: 's1',
		can_be_activated: 'Y',
		// eslint-disable-next-line @bitrix24/bitrix24-rules/no-bx
		sessid: BX.bitrix_sessid(),
		...(viewTemplateId > 0 ? { viewTemplateId } : {}),
	};
	const dialog = new BX.CDialog({ // temporary dialog
		content: '<div class="for-camp"></div>',
		width: 400,
		height: 200,
	});
	dialog.Show();
	const formData = new FormData();
	Object.entries(postData).forEach(([key, value]) => {
		formData.append(key, value);
	});
	if (templateId > 0 && options.templateId === undefined)
	{
		formData.append('options[templateId]', String(templateId));
	}
	['templateId', 'draftId'].forEach((name) => {
		if (options[name] !== undefined)
		{
			formData.append(`options[${name}]`, String(options[name]));
		}
	});
	options.authoringDocumentType?.forEach((value, index) => {
		formData.append(`options[authoringDocumentType][${index}]`, value);
	});
	if (Type.isStringFilled(options.complexActivityName))
	{
		formData.append('options[complexActivityName]', options.complexActivityName);
	}

	return formData;
};

type PropertyDialog = {
	createFormData: Function;
	renderPropertyDialog: Function;
	requestSettingsControls: Function;
};

export function usePropertyDialog(): PropertyDialog
{
	return {
		createFormData,
		renderPropertyDialog,
		requestSettingsControls,
	};
}
