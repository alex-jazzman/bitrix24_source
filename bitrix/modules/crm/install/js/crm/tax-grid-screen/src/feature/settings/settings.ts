import { TaxGridApi } from '../../infrastructure/service/tax-grid-api';

export class Settings
{
	static async saveMode(mode: 'vat' | 'document'): Promise<void>
	{
		await TaxGridApi.setMode(mode);
	}

	static async saveUniform(value: boolean, revert: () => void): Promise<void>
	{
		try
		{
			await TaxGridApi.setProductRowTaxUniform(value ? 'Y' : 'N');
		}
		catch (error)
		{
			revert();
			throw error;
		}
	}
}
