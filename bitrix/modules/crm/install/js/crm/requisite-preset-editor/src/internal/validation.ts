import { Loc, Type } from 'main.core';

import { type SaveValues } from '../types';

const KEY = 'CRM_REQUISITE_PRESET_EDITOR_';
const SORT_PATTERN = /^-?(?:0|[1-9]\d*)$/;

export function validate(values: SaveValues): Record<string, string>
{
	const errors: Record<string, string> = {};
	const name = Type.isString(values.name) ? values.name.trim() : '';
	const nameLength = [...name].length;
	if (nameLength === 0 || nameLength > 255)
	{
		errors.name = Loc.getMessage(`${KEY}NAME_ERROR`) ?? '';
	}

	if (!Type.isBoolean(values.active))
	{
		errors.active = Loc.getMessage(`${KEY}ACTIVE_ERROR`) ?? '';
	}

	const sort = Type.isString(values.sort) ? values.sort.trim() : '';
	const number = Number(sort);
	if (!SORT_PATTERN.test(sort) || !Number.isInteger(number) || number < -2_147_483_648 || number > 2_147_483_647)
	{
		errors.sort = Loc.getMessage(`${KEY}SORT_ERROR`) ?? '';
	}

	return errors;
}
