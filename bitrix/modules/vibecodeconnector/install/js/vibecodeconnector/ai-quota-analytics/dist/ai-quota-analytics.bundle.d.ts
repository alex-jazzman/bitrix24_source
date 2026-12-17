/* eslint-disable */
type AiQuotaEvent = AiQuotaContext & ({
	event: 'show';
	c_element?: never;
	status?: never;
} | {
	event: 'click';
	c_element: AiQuotaElement;
	status?: never;
} | {
	event: 'result';
	c_element: AiQuotaResultElement;
	status: 'success' | 'error';
});

type AiQuotaContext = {
	c_section: AiQuotaSection;
	c_sub_section: AiQuotaSubSection;
	source: AiQuotaSource;
	window?: AiQuotaWindow;
};

type AiQuotaSection = 'license_widget' | 'personal_popup' | 'company_screen' | 'company_usage' | 'cowork_embed';

type AiQuotaSubSection = 'balance' | 'personal_quota' | 'company_quota' | 'cowork' | 'cowork_help' | 'screen' | 'quota' | 'subscription' | 'usage' | 'admin' | 'personal';

type AiQuotaSource = 'widget' | 'profile' | 'link' | 'company' | 'personal' | 'portal' | 'unknown';

type AiQuotaWindow = 'day' | 'week' | 'month';

type AiQuotaElement = AiQuotaResultElement | 'purchase' | 'open_platform' | 'help' | 'open_personal' | 'open_company' | 'open_admin' | 'back' | 'confirm_reset' | 'cancel_reset' | 'check_reset_status' | 'open_menu' | 'change_plan' | 'cancel_subscription' | 'open_usage' | 'notify_admin' | 'settings' | 'top_up' | 'trial' | 'renew' | 'manage' | 'upgrade';

type AiQuotaResultElement = 'refresh' | 'retry' | 'request_top_up' | 'reset';

declare namespace BX.Vibecodeconnector {
	function isAiQuotaAnalyticsEnabled(): boolean;

	function sendAiQuotaEvent(event: AiQuotaEvent): void;
}
