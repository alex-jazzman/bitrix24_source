import { optionService } from 'booking.infrastructure.service.option';

export class OptionFeature
{
	async set(optionName: string, value: string): Promise<void>
	{
		const [error] = await optionService.set(optionName, value);

		if (error !== null)
		{
			throw error;
		}
	}

	async setBool(optionName: string, value: boolean): Promise<void>
	{
		const [error] = await optionService.setBool(optionName, value);

		if (error !== null)
		{
			throw error;
		}
	}
}

export const optionFeature: OptionFeature = new OptionFeature();
