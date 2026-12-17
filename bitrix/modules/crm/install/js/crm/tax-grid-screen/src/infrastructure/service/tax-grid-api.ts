import { ajax } from 'main.core';

export class TaxGridApi
{
	static async setMode(mode: 'vat' | 'document'): Promise<void>
	{
		await ajax.runAction('crm.v2.Tax.VatGrid.setMode', { data: { mode } });
	}

	static async setProductRowTaxUniform(value: 'Y' | 'N'): Promise<void>
	{
		await ajax.runAction('crm.v2.Tax.VatGrid.setProductRowTaxUniform', { data: { value } });
	}
}
