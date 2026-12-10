/**
 * @module my-company/analytics/src/events
 */
jn.define('my-company/analytics/src/events', (require, exports, module) => {
	const TOOL = 'intranet';
	const CATEGORY = 'my_company';

	const Section = Object.freeze({
		MY_COMPANY: 'my_company',
		MORE_MENU: 'more_menu',
	});

	const EntryPoint = Object.freeze({
		MORE_MENU: 'moremenu',
		AHA_MOMENT: 'ahamoment',
	});

	const AhaType = Object.freeze({
		MIGRATION: 'migration',
		BANNER_GONE: 'bannergone',
	});

	const HrFlowType = Object.freeze({
		SALARY: 'salary',
		VACATION: 'vacation',
	});

	const HrResultStatus = Object.freeze({
		SUCCESS: 'success',
		ERROR_INVALID_CODE: 'error_invalid_code',
		ERROR_CODE_EXPIRED: 'error_code_expired',
		ERROR_DATA_NOT_READY: 'error_data_not_ready',
		ERROR_API_UNAVAILABLE: 'error_api_unavailable',
		ERROR_CODE_SEND: 'error_code_send',
		ERROR_OTHER: 'error_other',
	});

	const Element = Object.freeze({
		EMPLOYEES: 'employees',
		INVITE_BANNER: 'invite_banner',
		TARIFF_PLATE: 'tariff_plate',
		TARIFF_PROMO: 'tariff_promo',
		SUBSCRIPTION_PLATE: 'subscription_plate',
		SUBSCRIPTION_PROMO: 'subscription_promo',
		PURCHASES: 'purchases',
		HR_FLOW: 'hr_flow',
		AHA_MOMENT: 'aha_moment',
	});

	const Event = Object.freeze({
		VIEW_MY_COMPANY: 'view_my_company',
		CLICK_EMPLOYEES: 'click_employees',
		CLICK_INVITE_BANNER: 'click_invite_banner',
		CLICK_TARIFF: 'click_tariff',
		CLICK_SUBSCRIPTION: 'click_subscription',
		CLICK_PURCHASES: 'click_purchases',
		START_HR_FLOW: 'start_hr_flow',
		REQUEST_HR_DATA: 'request_hr_data',
		VIEW_HR_RESULT: 'view_hr_result',
		VIEW_INVITE_BANNER: 'view_invite_banner',
		VIEW_AHA_MOMENT: 'view_aha_moment',
	});

	const TARIFF_ELEMENTS_BY_SECTION = {
		[Section.MY_COMPANY]: [Element.TARIFF_PLATE, Element.TARIFF_PROMO],
		[Section.MORE_MENU]: [Element.TARIFF_PLATE, Element.TARIFF_PROMO],
	};

	const SUBSCRIPTION_ELEMENTS = new Set([Element.SUBSCRIPTION_PLATE, Element.SUBSCRIPTION_PROMO]);

	const HR_FLOWS = {
		[HrFlowType.SALARY]: { startElement: 'payslip', p1: 'hrFlow_payslip' },
		[HrFlowType.VACATION]: { startElement: 'vacation_balance', p1: 'hrFlow_vacationbalance' },
	};

	const isOneOf = (values, value) => Object.values(values).includes(value);

	/**
	 * Unfilled parameters are left out of the event rather than sent empty.
	 *
	 * @param {string} event
	 * @param {object} params
	 * @return {AnalyticsDTO}
	 */
	const createEvent = (event, params) => {
		const dto = { tool: TOOL, category: CATEGORY, event };

		Object.entries(params).forEach(([key, value]) => {
			if (value !== undefined && value !== null)
			{
				dto[key] = value;
			}
		});

		return dto;
	};

	/**
	 * @param {{ entryPoint: string, ahaType?: string }} entry
	 * @return {?AnalyticsDTO}
	 */
	const buildViewMyCompany = ({ entryPoint, ahaType } = {}) => {
		if (!isOneOf(EntryPoint, entryPoint))
		{
			return null;
		}

		const isAhaEntry = entryPoint === EntryPoint.AHA_MOMENT;
		if (isAhaEntry && !isOneOf(AhaType, ahaType))
		{
			return null;
		}

		return createEvent(Event.VIEW_MY_COMPANY, {
			c_section: Section.MORE_MENU,
			p1: `entryPoint_${entryPoint}`,
			p2: isAhaEntry ? `ahaType_${ahaType}` : undefined,
		});
	};

	const buildClickEmployees = () => createEvent(Event.CLICK_EMPLOYEES, {
		c_section: Section.MY_COMPANY,
		c_element: Element.EMPLOYEES,
	});

	/**
	 * @param {string} section
	 * @param {string} element
	 * @return {?AnalyticsDTO}
	 */
	const buildClickTariff = (section, element) => {
		if (!TARIFF_ELEMENTS_BY_SECTION[section]?.includes(element))
		{
			return null;
		}

		return createEvent(Event.CLICK_TARIFF, { c_section: section, c_element: element });
	};

	/**
	 * @param {string} section
	 * @param {string} element
	 * @return {?AnalyticsDTO}
	 */
	const buildClickSubscription = (section, element) => {
		if (!isOneOf(Section, section) || !SUBSCRIPTION_ELEMENTS.has(element))
		{
			return null;
		}

		return createEvent(Event.CLICK_SUBSCRIPTION, { c_section: section, c_element: element });
	};

	const buildClickPurchases = () => createEvent(Event.CLICK_PURCHASES, {
		c_section: Section.MY_COMPANY,
		c_element: Element.PURCHASES,
	});

	/**
	 * @param {string} flowType
	 * @return {?AnalyticsDTO}
	 */
	const buildStartHrFlow = (flowType) => {
		const flow = HR_FLOWS[flowType];
		if (!flow)
		{
			return null;
		}

		return createEvent(Event.START_HR_FLOW, {
			c_section: Section.MY_COMPANY,
			c_element: flow.startElement,
			p1: flow.p1,
		});
	};

	/**
	 * @param {string} flowType
	 * @return {?AnalyticsDTO}
	 */
	const buildRequestHrData = (flowType) => {
		const flow = HR_FLOWS[flowType];
		if (!flow)
		{
			return null;
		}

		return createEvent(Event.REQUEST_HR_DATA, {
			c_section: Section.MY_COMPANY,
			c_element: Element.HR_FLOW,
			p1: flow.p1,
		});
	};

	/**
	 * @param {string} flowType
	 * @param {string} status
	 * @return {?AnalyticsDTO}
	 */
	const buildViewHrResult = (flowType, status) => {
		const flow = HR_FLOWS[flowType];
		if (!flow || !isOneOf(HrResultStatus, status))
		{
			return null;
		}

		return createEvent(Event.VIEW_HR_RESULT, {
			c_section: Section.MY_COMPANY,
			c_element: Element.HR_FLOW,
			p1: flow.p1,
			status,
		});
	};

	const buildViewInviteBanner = () => createEvent(Event.VIEW_INVITE_BANNER, {
		c_section: Section.MORE_MENU,
		c_element: Element.INVITE_BANNER,
	});

	const buildClickInviteBanner = () => createEvent(Event.CLICK_INVITE_BANNER, {
		c_section: Section.MORE_MENU,
		c_element: Element.INVITE_BANNER,
	});

	/**
	 * @param {string} ahaType
	 * @return {?AnalyticsDTO}
	 */
	const buildViewAhaMoment = (ahaType) => {
		if (!isOneOf(AhaType, ahaType))
		{
			return null;
		}

		return createEvent(Event.VIEW_AHA_MOMENT, {
			c_section: Section.MORE_MENU,
			c_element: Element.AHA_MOMENT,
			p1: `type_${ahaType}`,
		});
	};

	module.exports = {
		Section,
		EntryPoint,
		AhaType,
		HrFlowType,
		HrResultStatus,
		Element,
		buildViewMyCompany,
		buildClickEmployees,
		buildClickTariff,
		buildClickSubscription,
		buildClickPurchases,
		buildStartHrFlow,
		buildRequestHrData,
		buildViewHrResult,
		buildViewInviteBanner,
		buildClickInviteBanner,
		buildViewAhaMoment,
	};
});
