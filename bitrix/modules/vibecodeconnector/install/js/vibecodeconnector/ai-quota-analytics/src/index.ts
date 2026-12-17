import { Extension } from 'main.core';
import { sendData, type AnalyticsOptions } from 'ui.analytics';

export type AiQuotaSource = 'widget' | 'profile' | 'link' | 'company' | 'personal' | 'portal' | 'unknown';
export type AiQuotaWindow = 'day' | 'week' | 'month';
export type AiQuotaSection = 'license_widget' | 'personal_popup' | 'company_screen' | 'company_usage' | 'cowork_embed';
export type AiQuotaSubSection = 'balance' | 'personal_quota' | 'company_quota' | 'cowork' | 'cowork_help'
	| 'screen' | 'quota' | 'subscription' | 'usage' | 'admin' | 'personal';

export type AiQuotaResultElement = 'refresh' | 'retry' | 'request_top_up' | 'reset';
export type AiQuotaElement = AiQuotaResultElement
	| 'purchase' | 'open_platform' | 'help' | 'open_personal' | 'open_company' | 'open_admin' | 'back'
	| 'confirm_reset' | 'cancel_reset' | 'check_reset_status' | 'open_menu' | 'change_plan' | 'cancel_subscription'
	| 'open_usage' | 'notify_admin' | 'settings' | 'top_up' | 'trial' | 'renew' | 'manage' | 'upgrade';

type AiQuotaContext = {
	c_section: AiQuotaSection;
	c_sub_section: AiQuotaSubSection;
	source: AiQuotaSource;
	window?: AiQuotaWindow;
};

export type AiQuotaEvent = AiQuotaContext & (
	| { event: 'show'; c_element?: never; status?: never }
	| { event: 'click'; c_element: AiQuotaElement; status?: never }
	| { event: 'result'; c_element: AiQuotaResultElement; status: 'success' | 'error' }
);

export function isAiQuotaAnalyticsEnabled(): boolean
{
	return Extension.getSettings('vibecodeconnector.ai-quota-analytics').get('isCloud', false) === true;
}

export function sendAiQuotaEvent(event: AiQuotaEvent): void
{
	if (!isAiQuotaAnalyticsEnabled())
	{
		return;
	}

	const data: AnalyticsOptions = {
		event: event.event,
		tool: 'vibecodeconnector',
		category: 'ai_quota',
		c_section: event.c_section,
		c_sub_section: event.c_sub_section,
		p1: `source_${event.source}`,
	};

	if (event.window !== undefined)
	{
		data.p2 = `window_${event.window}`;
	}

	if (event.event !== 'show')
	{
		data.c_element = event.c_element;
	}

	if (event.event === 'result')
	{
		data.status = event.status;
	}

	try
	{
		sendData(data);
	}
	catch
	{
		// Analytics must not interrupt navigation or actions.
	}
}
