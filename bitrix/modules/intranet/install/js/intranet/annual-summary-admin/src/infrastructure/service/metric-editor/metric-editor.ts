import { ajax, Type } from 'main.core';
import { type EditorData, type EditorField } from '../../../model/editor/editor';

export class MetricEditorService
{
	async load(userId: number): Promise<EditorData>
	{
		const data = await this.#run('getEditor', { userId });
		if (!Type.isPlainObject(data))
		{
			throw new TypeError('Invalid metric editor response.');
		}

		const dto = data as EditorData;
		if (
			!Type.isPlainObject(dto.user) || dto.user.id !== userId || !Type.isString(dto.user.name)
			|| !Type.isArray(dto.fields) || dto.fields.length !== 21
		)
		{
			throw new TypeError('Invalid metric editor response.');
		}

		const fields = dto.fields.map((field: EditorField) => {
			if (
				!Type.isPlainObject(field) || !Type.isStringFilled(field.code) || !Type.isStringFilled(field.label)
				|| !['count', 'month', 'minutes'].includes(field.unit)
				|| field.min !== 0
				|| field.max !== (field.unit === 'month' ? 12 : 2_147_483_647)
				|| (!Type.isNull(field.value) && (
					!Number.isSafeInteger(field.value) || field.value < field.min || field.value > field.max
				))
			)
			{
				throw new TypeError('Invalid metric editor field.');
			}

			return { ...field };
		});
		if (new Set(fields.map((field) => field.code)).size !== fields.length)
		{
			throw new TypeError('Duplicate metric editor fields.');
		}

		return { user: { id: dto.user.id, name: dto.user.name }, fields };
	}

	async save(userId: number, values: Record<string, string>): Promise<void>
	{
		if (Object.keys(values).length === 0)
		{
			return;
		}

		const data = await this.#run('saveMetrics', { userId, values });
		if (!Type.isPlainObject(data) || (data as { userId: number }).userId !== userId)
		{
			throw new TypeError('Invalid metric editor save response.');
		}
	}

	async #run(action: string, data: { userId: number, values?: Record<string, string> }): Promise<unknown>
	{
		const response = await ajax.runAction(`intranet.v2.AnnualSummaryAdmin.${action}`, {
			method: 'POST',
			data,
		});
		if (response.status !== 'success' || response.errors?.length > 0)
		{
			throw new Error('Metric editor request failed.');
		}

		return response.data;
	}
}
