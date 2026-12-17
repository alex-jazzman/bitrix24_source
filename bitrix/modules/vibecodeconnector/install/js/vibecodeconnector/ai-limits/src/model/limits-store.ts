import { defineStore } from 'ui.vue3.pinia';
import { type LimitsView, type Scope } from '../const/types';

export const useLimitsStore = defineStore('vibecodeconnectorAiLimits', {
	state: () => ({
		scope: 'personal' as Scope,
		view: null as LimitsView | null,
		loading: false,
		resetPending: false,
		error: false,
	}),
	actions: {
		updateCompanyBalance(result: { balance: string; lastFetchedAt: number; balanceAlert: string }): void
		{
			if (this.view?.companyBilling)
			{
				Object.assign(this.view.companyBilling.vibeBalance, result);
			}
		},
	},
});
