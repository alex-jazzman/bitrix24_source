import { ajax, Loc, Text, Type } from 'main.core';

import { type EntryContext, type FormEmbedDto, type FormEmbedFailure } from './types';

const ACTION = 'crm.api.startCatalog.getFormEmbed';

type EmbedAnswer = {
	data?: {
		html?: string,
		ticket?: string,
		formId?: number | string,
	},
};

type ErrorAnswer = {
	errors?: Array<{
		message?: string,
		customData?: {
			url?: string,
		} | null,
	}>,
};

export class FormEmbedService
{
	async get(entityTypeId: number, context: EntryContext = {}): Promise<FormEmbedDto>
	{
		let answer: EmbedAnswer = {};
		try
		{
			answer = await ajax.runAction(ACTION, { data: { entityTypeId, context } }) as EmbedAnswer;
		}
		catch (reason)
		{
			return Promise.reject(toFailure(reason));
		}

		const ticket = answer.data?.ticket;

		return {
			html: answer.data?.html ?? '',
			ticket: Type.isStringFilled(ticket) ? ticket : '',
			formId: Text.toInteger(answer.data?.formId),
		};
	}
}

/**
 * The answer of a refused action carries what the layer shows instead of the form: the reason and,
 * when the module knows one, the page the employee goes to on his own.
 */
const toFailure = (reason: unknown): FormEmbedFailure => {
	const error = (reason as ErrorAnswer)?.errors?.[0];
	const message = Type.isStringFilled(error?.message)
		? error.message
		: Loc.getMessage('CRM_START_CATALOG_FORM_EMBED_FAILED') ?? ''
	;

	return {
		message,
		url: Type.isStringFilled(error?.customData?.url) ? error.customData.url : null,
	};
};
