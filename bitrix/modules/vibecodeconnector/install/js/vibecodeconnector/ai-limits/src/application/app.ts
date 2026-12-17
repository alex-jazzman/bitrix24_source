import { defineComponent, type PropType } from 'ui.vue3';
import {
	type AiQuotaElement,
	type AiQuotaResultElement,
	type AiQuotaWindow,
} from 'vibecodeconnector.ai-quota-analytics';
import { type LimitsView, type ResetOffer } from '../const/types';
import { type BillingLink } from '../feature/open-billing';
import { Personal } from '../component/personal';
import { Company } from '../component/company';
import { OpenCompanyUsage } from '../feature/open-company-usage';

export type AnalyticsBlock = 'quota' | 'subscription' | 'balance';
export type SubscriptionRead = 'refresh' | 'retry';
type TrackResult = (block: AnalyticsBlock, action: AiQuotaResultElement, status: 'success' | 'error') => void;

export const App = defineComponent({
	name: 'VibecodeconnectorAiLimitsApp',
	components: { Personal, Company },
	props: {
		scope: { type: String, default: 'personal' },
		openBilling: {
			type: Function as PropType<(link: BillingLink, view: LimitsView) => Promise<boolean>>,
			required: true,
		},
		refreshCompany: { type: Function as PropType<() => void>, default: null },
		refreshSubscription: { type: Function as PropType<(action: SubscriptionRead) => void>, default: null },
		openPersonalAccess: { type: Function as PropType<() => Promise<boolean>>, default: null },
		notifyAdmin: { type: Function as PropType<(requestId: string | null) => Promise<void>>, default: null },
		confirmReset: { type: Function as PropType<(offer: ResetOffer) => Promise<unknown>>, required: true },
		trackBlock: { type: Function as PropType<(block: AnalyticsBlock, element: Element) => void>, required: true },
		trackAction: {
			type: Function as PropType<(block: AnalyticsBlock, action: AiQuotaElement, window?: AiQuotaWindow) => void>,
			required: true,
		},
		trackResult: {
			type: Function as PropType<TrackResult>,
			required: true,
		},
		store: {
			type: Object as PropType<{ view: LimitsView | null; loading: boolean; resetPending: boolean; error: boolean }>,
			required: true,
		},
	},
	setup()
	{
		const usage = new OpenCompanyUsage();

		return { openUsage: (windowId: string, opener: HTMLElement) => usage.open(windowId, opener) };
	},
	template: `
		<Company v-if="scope === 'company'" :view="store.view" :loading="store.loading"
			:resetPending="store.resetPending" :refreshCompany="refreshCompany"
			:confirmReset="confirmReset" :openBilling="openBilling" :notifyAdmin="notifyAdmin" :openUsage="openUsage"
			@block-mounted="trackBlock" @quota-action="trackAction" @quota-result="trackResult"/>
		<Personal v-else :view="store.view" :loading="store.loading" :loadFailed="store.error"
			:resetPending="store.resetPending"
			:confirmReset="confirmReset" :openPersonalAccess="openPersonalAccess"
			:refreshSubscription="refreshSubscription" @block-mounted="trackBlock" @quota-action="trackAction"/>
	`,
});
