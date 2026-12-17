import { ajax } from 'main.core';

export class VatGridApi
{
	static readonly controller = 'crm.v2.Tax.VatGrid';

	static async delete(id: number): Promise<void>
	{
		await ajax.runAction(`${VatGridApi.controller}.delete`, { method: 'POST', data: { id } });
	}
}
