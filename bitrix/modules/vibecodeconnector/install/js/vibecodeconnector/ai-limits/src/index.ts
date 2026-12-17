export { CompanyRow } from './component/company-row';
export { Onboarding } from './feature/onboarding';
export { PersonalRow } from './component/personal-row';
export { useLimitsStore } from './model/limits-store';
export { LoadLimits } from './feature/load-limits';
export { LimitsService } from './infrastructure/service/limits-service';
export type { Scope, LimitsView, ResetOffer, ResetOutcome, ResetConfirmationOutcome } from './const/types';
export { Window } from './component/window';
export { PersonalWindows } from './component/windows';
export { AiLimits } from './application/ai-limits';
export { AiLimitsWidget } from './application/ai-limits-widget';
export { mountCompanyUsagePage } from './application/company-usage';

import { type Slider } from 'main.sidepanel';
import { sendAiQuotaEvent, type AiQuotaSource } from 'vibecodeconnector.ai-quota-analytics';

import { AiLimits, COMPANY_ANALYTICS_SOURCE_KEY, type ShownAnalyticsBlocks } from './application/ai-limits';
import { getPageSlider, observeVisiblePage } from './application/visible-page';
import { type LimitsView } from './const/types';

type Disposer = () => void;
type CompanyAnalyticsState = { screenShown?: true; blocks: ShownAnalyticsBlocks };
const pages = new WeakMap<HTMLElement, Disposer>();
const directCompanyAnalytics = new WeakMap<Document, CompanyAnalyticsState>();
const companyAnalyticsKey = 'vibecodeconnector.ai-limits.company-analytics';
const sources: readonly AiQuotaSource[] = ['widget', 'profile', 'link', 'company', 'personal', 'portal', 'unknown'];

export function mountCompanyPage(
	container: HTMLElement,
	view: LimitsView,
	personalUrl: string,
	companyUrl: string,
): () => void
{
	if (view.scope !== 'company')
	{
		throw new Error('Invalid AI company limits view');
	}

	pages.get(container)?.();
	const pageDocument = container.ownerDocument;
	const slider = getPageSlider(container);
	const sourceValue = slider?.getData().get(COMPANY_ANALYTICS_SOURCE_KEY);
	const source = sources.find((value) => value === sourceValue) ?? 'unknown';
	const facade = new AiLimits({ personalUrl, companyUrl, source });
	const analytics = getCompanyAnalytics(pageDocument, slider);
	const show = () => {
		if (!analytics.screenShown)
		{
			analytics.screenShown = true;
			sendAiQuotaEvent({ event: 'show', c_section: 'company_screen', c_sub_section: 'screen', source });
		}
		facade.activateAnalytics(analytics.blocks);
	};

	const page = observeVisiblePage(container, slider, show, () => {
		facade.destroy();
		pages.delete(container);
	});
	pages.set(container, page.dispose);
	page.mount(() => {
		facade.renderCompany(view);
		facade.mount('company', container);
	});

	return page.dispose;
}

function getCompanyAnalytics(pageDocument: Document, slider: Slider | null): CompanyAnalyticsState
{
	if (slider)
	{
		const data = slider.getData();
		const state = data.get(companyAnalyticsKey) as CompanyAnalyticsState | undefined;
		if (state)
		{
			return state;
		}
		const analytics: CompanyAnalyticsState = { blocks: {} };
		data.set(companyAnalyticsKey, analytics);

		return analytics;
	}

	const analytics = directCompanyAnalytics.get(pageDocument) ?? { blocks: {} };
	directCompanyAnalytics.set(pageDocument, analytics);

	return analytics;
}
