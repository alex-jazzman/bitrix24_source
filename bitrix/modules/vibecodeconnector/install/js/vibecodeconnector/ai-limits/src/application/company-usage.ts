import { Type } from 'main.core';
import { BitrixVue, reactive, type App } from 'ui.vue3';
import { sendAiQuotaEvent } from 'vibecodeconnector.ai-quota-analytics';

import { CompanyUsage } from '../component/company-usage';
import { type CompanyUsage as CompanyUsageDto, type CompanyUsageState, type CompanyWindowId } from '../const/types';
import { LoadCompanyUsage } from '../feature/load-company-usage';
import { COMPANY_USAGE_SOURCE_KEY } from '../feature/open-company-usage';
import { getPageSlider, observeVisiblePage } from './visible-page';

type Disposer = () => void;
const pages = new WeakMap<HTMLElement, Disposer>();
const shownDocuments = new WeakSet<Document>();
const screenShownKey = 'vibecodeconnector.ai-limits.usage-screen-shown';

type CompanyUsageInput = Omit<CompanyUsageDto, 'groups'> & {
	groups: { id: string; usedPercent: number; title?: string }[];
};

export function mountCompanyUsagePage(
	container: HTMLElement,
	windowId: CompanyWindowId,
	initialUsage?: CompanyUsageInput | string | null,
): () => void
{
	if (!Type.isDomNode(container) || !['day', 'week', 'month'].includes(windowId))
	{
		throw new Error('Invalid company usage page');
	}

	pages.get(container)?.();
	const state = reactive<CompanyUsageState>({
		status: 'idle', refreshing: false, selectedWindow: null, usage: null,
	});
	const loader = new LoadCompanyUsage(state);
	const hasInitialUsage = initialUsage !== undefined && !Type.isString(initialUsage)
		&& !missingGroupTitles(initialUsage);
	if (hasInitialUsage)
	{
		loader.hydrate(windowId, initialUsage);
	}
	const pageDocument = container.ownerDocument;
	const slider = getPageSlider(container);
	const sliderData = slider?.getData();
	const source = sliderData?.get(COMPANY_USAGE_SOURCE_KEY) === 'company' ? 'company' : 'unknown';
	const context = { c_section: 'company_usage', source, window: windowId } as const;
	let app: App | null = null;
	const show = () => {
		if (sliderData)
		{
			if (sliderData.get(screenShownKey) === true)
			{
				return;
			}
			sliderData.set(screenShownKey, true);
		}
		else
		{
			if (shownDocuments.has(pageDocument))
			{
				return;
			}
			shownDocuments.add(pageDocument);
		}
		sendAiQuotaEvent({ ...context, event: 'show', c_sub_section: 'screen' });
	};

	const page = observeVisiblePage(container, slider, show, () => {
		loader.dispose();
		app?.unmount();
		pages.delete(container);
	});
	pages.set(container, page.dispose);
	page.mount(() => {
		app = BitrixVue.createApp(CompanyUsage, {
			state,
			windowId,
			retry: (action: 'refresh' | 'retry') => {
				if (loader.canRetry())
				{
					sendAiQuotaEvent({ ...context, event: 'click', c_sub_section: 'usage', c_element: action });
					void loader.retry((status) => {
						sendAiQuotaEvent({ ...context, event: 'result', c_sub_section: 'usage', c_element: action, status });
					});
				}
			},
		});
		app.mount(container);
		if (!hasInitialUsage)
		{
			// Preserve the initial read for legacy callers without a presented DTO.
			void loader.open(windowId);
		}
	});

	return page.dispose;
}

function missingGroupTitles(usage: CompanyUsageInput | string | null | undefined): boolean
{
	if (!usage || Type.isString(usage) || usage.availability === 'unavailable' || !Array.isArray(usage.groups))
	{
		return false;
	}

	return usage.groups.some((group) => !Type.isString(group?.title)
		|| group.title.trim() === '' || group.title.trim() === group.id);
}
