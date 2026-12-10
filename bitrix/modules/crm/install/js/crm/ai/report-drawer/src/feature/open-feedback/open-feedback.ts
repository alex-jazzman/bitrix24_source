import { Extension, Runtime, Type } from 'main.core';

import { AiAssistantFormsV2, AiAssistantFormsLegacy } from '../../const/feedback-forms';

type FeedbackNamespace = {
	UI: {
		Feedback: {
			Form: {
				open: (options: { id: string; forms: typeof AiAssistantFormsV2 }) => void;
			};
		};
	};
};

export async function openFeedback(): Promise<void>
{
	try
	{
		const settings = Extension.getSettings('crm.ai.report-drawer');
		const isBitrixGptV2Available = settings.get('isBitrixGptV2Available');
		if (!Type.isBoolean(isBitrixGptV2Available))
		{
			throw new TypeError('crm.ai.report-drawer: isBitrixGptV2Available must be a boolean');
		}

		const forms = isBitrixGptV2Available ? AiAssistantFormsV2 : AiAssistantFormsLegacy;
		await Runtime.loadExtension('ui.feedback.form');
		(BX as unknown as FeedbackNamespace).UI.Feedback.Form.open({
			id: 'crm.ai.report-drawer.feedback',
			forms,
		});
	}
	catch (error)
	{
		console.error(error);
	}
}
