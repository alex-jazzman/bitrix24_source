import { type FeaturePromoterShowOptions } from '../types/configurations';

export class BaseProvider
{
	show(code: string, params?: FeaturePromoterShowOptions): void
	{
		throw new Error('Must be implemented in a child class');
	}

	close(): void
	{
		throw new Error('Must be implemented in a child class');
	}
}
