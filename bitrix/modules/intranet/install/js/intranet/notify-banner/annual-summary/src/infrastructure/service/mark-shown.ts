import { ajax, Type } from 'main.core';

export async function markShown(): Promise<boolean>
{
	const response = await ajax.runAction('intranet.v2.AnnualSummary.markShow', { data: {} });
	if (!Type.isBoolean(response.data))
	{
		throw new TypeError('Invalid annual summary shown mark');
	}

	return response.data;
}
