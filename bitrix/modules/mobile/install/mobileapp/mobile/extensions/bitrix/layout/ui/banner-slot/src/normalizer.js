/**
 * @module layout/ui/banner-slot/src/normalizer
 */
jn.define('layout/ui/banner-slot/src/normalizer', (require, exports, module) => {
	const { Type } = require('type');
	const { URL } = require('utils/url');

	const BannerSlotKind = {
		TEXT: 'text',
		IMAGE: 'image',
	};

	const DismissMode = {
		DAY: 'day',
		FOREVER: 'forever',
	};

	const KNOWN_ACTIONS = new Set(['tasks.create', 'intranet.invite', 'more.goToWeb']);

	/**
	 * @param {unknown} value
	 * @return {string|null} the trimmed string, null for anything empty or not a string
	 */
	const normalizeString = (value) => {
		if (!Type.isString(value))
		{
			return null;
		}

		const normalizedValue = value.trim();

		return Type.isStringFilled(normalizedValue) ? normalizedValue : null;
	};

	/**
	 * @param {unknown} value
	 * @param {number} min
	 * @return {number|null}
	 */
	const normalizeInteger = (value, min) => (Type.isInteger(value) && value >= min ? value : null);

	/**
	 * @param {unknown} value
	 * @return {string|null} the address of an image served over https, null for any other
	 */
	const normalizeImageUrl = (value) => {
		const imageUrl = normalizeString(value);

		return imageUrl !== null && /^https:\/\/[^\s#/?]+(?:[#/?]\S*)?$/i.test(imageUrl) ? imageUrl : null;
	};

	/**
	 * @param {Record<string, unknown>} content
	 * @return {BannerSlotTextContent|null}
	 */
	const normalizeTextContent = (content) => {
		const title = normalizeString(content.title);
		const button = normalizeString(content.button);
		if (title === null || button === null)
		{
			return null;
		}

		const description = normalizeString(content.description);

		return description === null ? { title, button } : { title, description, button };
	};

	/**
	 * @param {Record<string, unknown>} content
	 * @return {BannerSlotImageContent|null}
	 */
	const normalizeImageContent = (content) => {
		const imageUrl = normalizeImageUrl(content.imageUrl);
		const accessibilityDescription = normalizeString(content.accessibilityDescription);

		return imageUrl === null || accessibilityDescription === null
			? null
			: { imageUrl, accessibilityDescription }
		;
	};

	/**
	 * @param {BannerSlotKindValue} kind
	 * @param {unknown} content
	 * @return {BannerSlotTextContent|BannerSlotImageContent|null}
	 */
	const normalizeContent = (kind, content) => {
		if (!Type.isPlainObject(content))
		{
			return null;
		}

		return kind === BannerSlotKind.TEXT ? normalizeTextContent(content) : normalizeImageContent(content);
	};

	/**
	 * @param {unknown} analytics
	 * @return {BannerSlotAnalyticsData|null}
	 */
	const normalizeAnalytics = (analytics) => {
		if (!Type.isPlainObject(analytics))
		{
			return null;
		}

		const tool = normalizeString(analytics.tool);
		const category = normalizeString(analytics.category);
		const section = normalizeString(analytics.section);
		if (tool === null || category === null || section === null)
		{
			return null;
		}

		// The server leaves the step empty for a banner without steps and the day empty while the creation of
		// the portal is unknown: both are kept as they are, not counted as a broken banner.
		return {
			tool,
			category,
			section,
			step: normalizeInteger(analytics.step, 1),
			day: normalizeInteger(analytics.day, 0),
		};
	};

	/**
	 * @param {unknown} action
	 * @return {BannerSlotAction|null} a known action code, or a link the client may open; null for anything else
	 */
	const normalizeAction = (action) => {
		if (KNOWN_ACTIONS.has(action))
		{
			return action;
		}

		if (!Type.isPlainObject(action) || action.type !== 'external')
		{
			return null;
		}

		const { url } = action;
		if (!Type.isStringFilled(url) || url.length > 2048 || /[\x00-\x20\x7f\\]/.test(url))
		{
			return null;
		}

		const authority = url.match(/^https?:\/\/([^/?#]+)/i)?.[1];
		if (!authority || authority.includes('@'))
		{
			return null;
		}

		try
		{
			const parsed = URL(url);
			if (
				parsed.host?.toLowerCase() !== authority.toLowerCase()
				|| !/^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?$/i.test(parsed.hostname ?? '')
			)
			{
				return null;
			}
		}
		catch
		{
			return null;
		}

		return { type: 'external', url };
	};

	/**
	 * @param {unknown} banner
	 * @return {BannerSlotBanner|null}
	 */
	const normalizeBanner = (banner) => {
		if (!Type.isPlainObject(banner))
		{
			return null;
		}

		const { kind, dismiss, countShows } = banner;
		const action = normalizeAction(banner.action);
		if (
			!Object.values(BannerSlotKind).includes(kind)
			|| action === null
			|| !Object.values(DismissMode).includes(dismiss)
		)
		{
			return null;
		}

		const code = normalizeString(banner.code);
		const placement = normalizeString(banner.placement);
		const content = normalizeContent(kind, banner.content);
		const dismissCode = normalizeString(banner.dismissCode);
		const analytics = normalizeAnalytics(banner.analytics);

		// A refusal for good is kept by utils/dismiss under its own code: without one it could not be kept at all.
		if (
			code === null
			|| placement === null
			|| content === null
			|| analytics === null
			|| (dismiss === DismissMode.FOREVER && dismissCode === null)
		)
		{
			return null;
		}

		return {
			code,
			placement,
			kind,
			content,
			action,
			dismiss,
			dismissCode,
			// Whether the server counts the showings; null from an old server that does not say.
			countShows: Type.isBoolean(countShows) ? countShows : null,
			analytics,
		};
	};

	/**
	 * Reads the answer of `mobile.v2.Marketing.getBanner`. A banner the client cannot show or act on gives
	 * no banner. A `frequency` an old server may still send is dropped: how often to show is decided on the
	 * server. The day of the portal and the start of the next one are read for compatibility only. The server
	 * moment and the moment an empty answer may change (UTC seconds) are null when an old server sends neither.
	 *
	 * @param {unknown} raw
	 * @return {BannerSlotResponse}
	 */
	const normalizeBannerResponse = (raw) => {
		if (!Type.isPlainObject(raw))
		{
			return { banner: null, day: null, nextDayAt: null, now: null, retryAt: null };
		}

		return {
			banner: normalizeBanner(raw.banner),
			day: normalizeString(raw.day),
			nextDayAt: normalizeInteger(raw.nextDayAt, 1),
			now: normalizeInteger(raw.now, 1),
			retryAt: normalizeInteger(raw.retryAt, 1),
		};
	};

	module.exports = {
		BannerSlotKind,
		normalizeBannerResponse,
		normalizeAction,
	};
});
