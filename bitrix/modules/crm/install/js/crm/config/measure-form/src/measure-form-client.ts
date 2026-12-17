import { ajax, Type } from 'main.core';

export type MeasureField = 'CODE' | 'MEASURE_TITLE' | 'SYMBOL_RUS' | 'SYMBOL_INTL' | 'SYMBOL_LETTER_INTL';
export type MeasureFields = Record<MeasureField, string> & { IS_DEFAULT: 'Y' | 'N' };
export type MeasureFormBootstrap = {
	mode: 'create' | 'edit' | null,
	measureId: string | null,
	fields: MeasureFields | null,
	listUrl: string,
	loadError: { code: string, message: string } | null,
};
export type SaveResult = {
	success: boolean,
	id?: number,
	fieldErrors: Partial<Record<MeasureField, string>>,
	formErrors: string[],
};

const FIELDS = new Set(['CODE', 'MEASURE_TITLE', 'SYMBOL_RUS', 'SYMBOL_INTL', 'SYMBOL_LETTER_INTL']);

function failure(errors: unknown): SaveResult
{
	const fieldErrors: SaveResult['fieldErrors'] = {};
	const formErrors: string[] = [];
	for (const error of Array.isArray(errors) ? errors : [])
	{
		const message = Type.isString(error?.message) ? error.message : '';
		const field = error?.customData?.field;
		if (message === '')
		{
			continue;
		}

		if (FIELDS.has(field))
		{
			fieldErrors[field as MeasureField] = message;
		}
		else
		{
			formErrors.push(message);
		}
	}

	return { success: false, fieldErrors, formErrors };
}

export async function saveMeasure(measureId: string, fields: MeasureFields): Promise<SaveResult>
{
	try
	{
		const response = await ajax.runComponentAction('bitrix:crm.config.measure.form', 'save', {
			mode: 'class',
			data: { measureId, fields },
		});
		if (
			response?.status === 'success'
			&& response.data?.status === 'success'
			&& Number.isInteger(response.data?.id)
			&& response.data.id > 0
		)
		{
			return { success: true, id: response.data.id, fieldErrors: {}, formErrors: [] };
		}

		return failure(response?.errors);
	}
	catch (error: unknown)
	{
		return failure((error as { errors?: unknown } | null)?.errors);
	}
}
