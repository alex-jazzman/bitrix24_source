import { Tag, Type } from 'main.core';

import { getRequestKey, RequestKey } from '../const';
import { type BatchAnswer, type BatchResult, type CrmEntityDto } from '../types';

export function throwFirstError(result: BatchResult): void
{
	const errors = Object.values(result)
		.map((answer: BatchAnswer): string | undefined => answer.answer.error?.error_description)
		.filter((error: string | undefined): boolean => Boolean(error))
	;

	if (Type.isArrayFilled(errors))
	{
		throw new Error(String(Tag.render`<span>${errors[0]}</span>`.textContent));
	}
}

export function readFormattedName(result: BatchResult): CrmEntityDto | null
{
	return result[getRequestKey(RequestKey.AddFormattedName)].data() as CrmEntityDto | null;
}
