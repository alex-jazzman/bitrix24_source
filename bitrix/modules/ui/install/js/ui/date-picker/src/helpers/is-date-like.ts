import { Type } from 'main.core';

export function isDateLike(date: unknown): boolean
{
	return Type.isStringFilled(date) || Type.isNumber(date) || Type.isDate(date);
}
