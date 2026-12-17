/**
 * @module im/messenger/lib/integration/mobile/vibecode
 */
jn.define('im/messenger/lib/integration/mobile/vibecode', (require, exports, module) => {
	const { serviceLocator } = require('im/messenger/lib/di/service-locator');
	const { Feature } = require('im/messenger/lib/feature');
	const { ChatEntityType, EventType } = require('im/messenger/const');
	const { Loc } = require('im/messenger/loc');
	const { getLogger } = require('im/messenger/lib/logger');
	const { requireLazy } = require('require-lazy');
	const { showErrorToast } = require('toast/error');
	const { RunActionExecutor } = require('rest/run-action-executor');

	const logger = getLogger('integration--vibecode');

	const BadgeCode = 'vibecode';
	const GET_NEW_APPS_COUNT_ACTION = 'vibecodeconnector.Catalog.getNewAppsCount';
	const RECOUNT_MIN_INTERVAL_MS = 60000;
	let VibeCodeAppSource;
	try
	{
		VibeCodeAppSource = require('vibecode/app-opener/source')?.VibeCodeAppSource;
	}
	catch
	{
		// Older mobile builds do not ship the source module.
	}

	VibeCodeAppSource ??= Object.freeze({
		CHAT_RECENT: Object.freeze({ section: 'chat', subSection: 'recent' }),
		FOLDER_APPS: Object.freeze({ section: 'folder', subSection: 'apps' }),
	});

	/**
	 * Single-flight guard for the recent item button: catalog item IDs whose open is
	 * already running. Row selection is throttled by the select service, the button tap
	 * is not, so without this a double tap opens the app twice and records two opens.
	 * @type {Set<number>}
	 */
	const openingCatalogItemIds = new Set();

	/**
	 * @param {*} value
	 * @return {?number}
	 */
	function normalizePositiveInteger(value)
	{
		const normalizedValue = Number(value);

		return Number.isFinite(normalizedValue) && Number.isInteger(normalizedValue) && normalizedValue > 0
			? normalizedValue
			: null
		;
	}

	/**
	 * @param {string} itemId
	 * @return {?RecentWidgetItemButton}
	 */
	function getRecentItemButton(itemId)
	{
		if (
			!Feature.isRecentItemButtonAvailable
			|| !Feature.isVibecodeButtonAvailable
			|| !Feature.isVibecodeRecentActionAvailable
		)
		{
			return null;
		}

		const store = serviceLocator.get('core')?.getStore();
		const dialog = store?.getters?.['dialoguesModel/getById']?.(itemId);
		if (!dialog || dialog.entityType !== ChatEntityType.vibecodeApp)
		{
			return null;
		}

		if (normalizePositiveInteger(dialog.entityId) === null)
		{
			return null;
		}

		return createRecentItemButton();
	}

	/**
	 * @param {string} itemId
	 * @param {{source?: {section: string, subSection: string}, loadAppOpener?: function}} [options]
	 * @return {Promise<void>}
	 */
	async function handleRecentItemButtonTap(
		itemId,
		{ loadAppOpener = () => requireLazy('vibecode/app-opener'), source = VibeCodeAppSource.CHAT_RECENT } = {},
	)
	{
		if (
			!Feature.isRecentItemButtonAvailable
			|| !Feature.isVibecodeButtonAvailable
			|| !Feature.isVibecodeRecentActionAvailable
		)
		{
			return;
		}

		if (typeof itemId !== 'string' || itemId.length === 0)
		{
			logger.error('handleRecentItemButtonTap: invalid itemId', itemId);

			return;
		}

		const store = serviceLocator.get('core')?.getStore();
		const dialog = store?.getters?.['dialoguesModel/getById']?.(itemId);
		if (!dialog || dialog.entityType !== ChatEntityType.vibecodeApp)
		{
			logger.error('handleRecentItemButtonTap: invalid dialog', itemId);

			return;
		}

		const catalogItemId = normalizePositiveInteger(dialog.entityId);
		if (catalogItemId === null)
		{
			logger.error('handleRecentItemButtonTap: invalid catalog item ID', dialog.entityId);

			return;
		}

		if (openingCatalogItemIds.has(catalogItemId))
		{
			logger.log('handleRecentItemButtonTap: open is already in flight', catalogItemId);

			return;
		}

		openingCatalogItemIds.add(catalogItemId);
		try
		{
			const { VibeCodeAppOpener } = await loadAppOpener();
			const outcome = await VibeCodeAppOpener.open({ catalogItemId, title: dialog.name, source });
			if (outcome?.isSuccess === true)
			{
				void recount({ bypassInterval: true });
			}
		}
		catch (error)
		{
			logger.error('handleRecentItemButtonTap: failed to open vibecode app', error);
		}
		finally
		{
			openingCatalogItemIds.delete(catalogItemId);
		}
	}

	/**
	 * @param {{section: string, subSection: string}} [source]
	 * @return {function(string): Promise<void>}
	 */
	function createRecentItemButtonTapHandler(source = VibeCodeAppSource.CHAT_RECENT)
	{
		return (itemId) => handleRecentItemButtonTap(itemId, { source });
	}

	/**
	 * @return {RecentWidgetItemButton}
	 */
	function createRecentItemButton()
	{
		return Object.freeze({
			id: 'open',
			text: Loc.getMessage('IMMOBILE_ELEMENT_RECENT_VIBECODE_OPEN'),
			size: 'm',
			design: 'primary',
			mode: 'solid',
			rounded: true,
			viewId: 'chat_recent_open_app_button',
		});
	}

	/** @type {number|null} */
	let newAppsCount = null;
	let recountInFlight = false;
	let recountPending = false;
	/** @type {number|null} */
	let lastRecountStartedAt = null;

	/**
	 * Button tap handler.
	 * @return {Promise<void>}
	 */
	async function onClick()
	{
		const parentWidget = serviceLocator.get('recent-manager')?.recentGetter?.getCurrentRecent() ?? PageManager;

		try
		{
			const { VibeCodeCatalogOpener } = await requireLazy('vibecode/catalog/opener');
			const widget = await VibeCodeCatalogOpener.open({ parentWidget });

			if (!widget)
			{
				logger.error('onClick: failed to open vibecode catalog');
				showErrorToast({}, parentWidget);

				return;
			}

			widget.on?.(EventType.view.show, () => {
				void recount();
			});
			widget.on?.(EventType.view.close, () => {
				void recount({ bypassInterval: true });
			});
		}
		catch (error)
		{
			logger.error('onClick: failed to open vibecode catalog', error);
			showErrorToast({}, parentWidget);
		}
	}

	/**
	 * ALG-01 badge lifecycle decision. Pure: no network or native side effects.
	 * @param {number|null} previousCount
	 * @param {number} count
	 * @return {{ shouldSetBadge: boolean, count: number }}
	 */
	function resolveBadgeUpdate(previousCount, count)
	{
		if (count === previousCount)
		{
			return { shouldSetBadge: false, count };
		}

		return { shouldSetBadge: true, count };
	}

	/**
	 * @return {Promise<number>}
	 */
	async function fetchNewAppsCount()
	{
		const executor = (new RunActionExecutor(GET_NEW_APPS_COUNT_ACTION, {})).setSkipDuplicateRequests();
		const response = await executor.call(false);
		const errors = Array.isArray(response?.errors) ? response.errors : [];
		if (errors.length > 0)
		{
			throw response;
		}

		const count = Number(response?.data?.count);

		return (Number.isInteger(count) && count > 0 ? count : 0);
	}

	/**
	 * @param {?number} lastRecountStartedAtMs
	 * @param {number} now
	 * @param {number} [minIntervalMs]
	 * @return {boolean}
	 */
	function canRecountNow(lastRecountStartedAtMs, now, minIntervalMs = RECOUNT_MIN_INTERVAL_MS)
	{
		if (typeof lastRecountStartedAtMs !== 'number')
		{
			return true;
		}

		return now < lastRecountStartedAtMs || now - lastRecountStartedAtMs >= minIntervalMs;
	}

	/**
	 * The badge lives only on a shown button and only while the connector lets the button carry
	 * the counter: with the app chats on, the messenger folder announces the new apps itself.
	 * @return {boolean}
	 */
	function isBadgeAvailable()
	{
		return Feature.isVibecodeButtonAvailable && Feature.isVibecodeNewAppsBadgeAvailable;
	}

	/**
	 * @param {object} [options]
	 * @param {boolean} [options.bypassInterval]
	 * @return {Promise<void>}
	 */
	async function recount({ bypassInterval = false } = {})
	{
		if (!isBadgeAvailable())
		{
			return;
		}

		if (recountInFlight)
		{
			if (bypassInterval)
			{
				recountPending = true;
			}

			return;
		}

		if (!bypassInterval && !canRecountNow(lastRecountStartedAt, Date.now()))
		{
			return;
		}

		recountInFlight = true;
		lastRecountStartedAt = Date.now();
		try
		{
			const count = await fetchNewAppsCount();
			const { shouldSetBadge } = resolveBadgeUpdate(newAppsCount, count);
			if (shouldSetBadge)
			{
				newAppsCount = count;
				Application.setBadges({ [BadgeCode]: count });
			}
		}
		catch (error)
		{
			logger.error('recount: failed to update vibecode badge', error);
		}
		finally
		{
			recountInFlight = false;
			if (recountPending)
			{
				recountPending = false;
				void recount({ bypassInterval: true });
			}
		}
	}

	if (isBadgeAvailable())
	{
		// Pull-to-refresh (and resume/reconnect refreshes) complete with this event,
		// so recount to keep the messenger badge in sync with the catalog.
		BX.addCustomEvent(EventType.messenger.afterRefreshSuccess, () => {
			void recount();
		});
		void recount();
	}

	module.exports = {
		VibeCodeAppSource,
		normalizePositiveInteger,
		getRecentItemButton,
		handleRecentItemButtonTap,
		createRecentItemButtonTapHandler,
		onClick,
		recount,
		canRecountNow,
		resolveBadgeUpdate,
	};
});
