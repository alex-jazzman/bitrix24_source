import { Loc, Type } from 'main.core';

import { type Purpose } from 'bizprocdesigner.editor.chart';

const TYPE_LABEL_FALLBACKS = {
	rag_knowledge_base: '\u0411\u0430\u0437\u0430 \u0437\u043d\u0430\u043d\u0438\u0439 RAG',
	project: '\u041f\u0440\u043e\u0435\u043a\u0442',
};

export function purposeLabel(purpose: Purpose): string
{
	return Loc.getMessage(`BIZPROCDESIGNER_EDITOR_PROCESS_DATA_PURPOSE_${purpose.toUpperCase()}`) ?? '';
}

// A template older than the window may carry a type the form does not offer; its own name says more
// than an empty cell.
export function typeLabel(type: ?string): string
{
	if (!Type.isStringFilled(type))
	{
		return '';
	}

	const normalizedType = type.toLowerCase();
	const messageId = `BIZPROCDESIGNER_EDITOR_PROCESS_DATA_FORM_TYPE_${type.toUpperCase()}`;
	const message = Loc.getMessage(messageId);

	return message && message !== messageId
		? message
		: TYPE_LABEL_FALLBACKS[normalizedType] ?? type;
}
