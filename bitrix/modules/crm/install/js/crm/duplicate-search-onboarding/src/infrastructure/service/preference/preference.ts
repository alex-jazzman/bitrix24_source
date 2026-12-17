import type { AhaGroupKey } from '../../../model/state/state';

export type PreferenceField = 'ahaSeen' | 'tourStarted';

type UserOptionsApi = {
	userOptions: {
		save: (category: string, optionName: string, field: string, value: string, common: boolean) => void,
	},
};

const AhaOptionNames: Record<AhaGroupKey, string> = {
	deal: 'duplicate-search-onboarding-aha-deal',
	smartInvoice: 'duplicate-search-onboarding-aha-smart-invoice',
	quote: 'duplicate-search-onboarding-aha-quote',
	dynamic: 'duplicate-search-onboarding-aha-dynamic',
};

export class Preference
{
	save(field: PreferenceField, ahaGroupKey?: AhaGroupKey): void
	{
		if (field !== 'ahaSeen' && field !== 'tourStarted')
		{
			throw new TypeError('Unknown duplicate search onboarding preference');
		}

		const option = field === 'ahaSeen'
			? ahaGroupKey && ['crm.tour', AhaOptionNames[ahaGroupKey], 'closed'] as const
			: ['crm', 'duplicate-search-onboarding-tour', 'tourStarted'] as const;
		if (!option)
		{
			throw new TypeError('Aha group is required to save its preference');
		}

		const [category, optionName, optionField] = option;
		const { userOptions } = (window as unknown as { BX: UserOptionsApi }).BX;
		userOptions.save(category, optionName, optionField, 'Y', false);
	}
}
