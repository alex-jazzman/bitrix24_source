type EmptySettingsControls = {
	brokenLinks: Array<empty>,
	controls: null,
	useDocumentContext: boolean,
};

// An empty getSettingsControls response is a function of the action type alone, so within one page
// of the editor the same type never has to be asked twice. Only empty responses live here: a
// response with controls carries per-node values, and an error carries nothing worth keeping.
// The document type joins the key even though the response does not depend on it: the server checks
// the rights on that document type, and a panel does mix document types — an action reading a
// selected source stands in the document of that source, not in the document of the template.
const emptyByKey: Map<string, boolean> = new Map();

type TemplateContext = {
	templateId?: number,
	draftId?: number,
	authoringDocumentType?: Array<string>,
};

function buildKey(activityType: ?string, documentType: ?Array<string>, context: TemplateContext): ?string
{
	if (!activityType || !Array.isArray(documentType) || documentType.length === 0)
	{
		return null;
	}

	return JSON.stringify([
		activityType,
		documentType,
		context.templateId,
		context.draftId,
		context.authoringDocumentType,
	]);
}

export const settingsControlsMemory = {
	remember(
		activityType: ?string,
		documentType: ?Array<string>,
		response: ?Object,
		context: TemplateContext = {},
	): void
	{
		const key = buildKey(activityType, documentType, context);
		// SetupTemplateActivity changes from the legacy dialog to the new form when an AI trigger is connected.
		// Its empty response must not survive that change: the template id and draft id stay the same while the
		// in-memory scheme changes, so the next open has to ask the server again.
		if (!key || response?.controls !== null || activityType === 'SetupTemplateActivity')
		{
			return;
		}

		emptyByKey.set(key, Boolean(response.useDocumentContext));
	},

	get(
		activityType: ?string,
		documentType: ?Array<string>,
		context: TemplateContext = {},
	): EmptySettingsControls | null
	{
		const key = buildKey(activityType, documentType, context);
		if (!key || !emptyByKey.has(key))
		{
			return null;
		}

		return {
			brokenLinks: [],
			controls: null,
			useDocumentContext: Boolean(emptyByKey.get(key)),
		};
	},
};
