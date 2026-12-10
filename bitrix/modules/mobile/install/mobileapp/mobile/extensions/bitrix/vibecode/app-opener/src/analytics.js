/**
 * @module vibecode/app-opener/src/analytics
 */
jn.define('vibecode/app-opener/src/analytics', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');
	const { Random } = require('utils/random');
	const {
		CATALOG_SOURCE_SECTION,
		CATALOG_SOURCE_SUB_SECTIONS,
		VibeCodeAppSource,
	} = require('vibecode/app-opener/source');

	const UNKNOWN_SOURCE = Object.freeze({ section: 'unknown', subSection: 'unknown' });
	const sources = Object.freeze({
		[CATALOG_SOURCE_SECTION]: CATALOG_SOURCE_SUB_SECTIONS,
		...Object.values(VibeCodeAppSource).reduce((result, { section, subSection }) => ({
			...result,
			[section]: Object.freeze([...(result[section] ?? []), subSection]),
		}), {}),
		[UNKNOWN_SOURCE.section]: Object.freeze([UNKNOWN_SOURCE.subSection]),
	});
	const sessionId = Random.getString(32);
	const finished = new WeakSet();

	/**
	 * @param {CatalogSourceV1} [source]
	 * @return {CatalogSourceV1}
	 */
	function normalizeCatalogSource(source)
	{
		return source && sources[source.section]?.includes(source.subSection)
			? { section: source.section, subSection: source.subSection }
			: { ...UNKNOWN_SOURCE }
		;
	}

	/**
	 * @param {string} selection
	 * @return {CatalogSourceV1}
	 */
	function catalogSource(selection)
	{
		return normalizeCatalogSource({
			section: CATALOG_SOURCE_SECTION,
			subSection: selection === 'search_archive' ? 'search' : selection,
		});
	}

	/**
	 * @param {string} event
	 * @param {'attempt'|'success'|'error'} status
	 * @param {CatalogSourceV1} [source]
	 * @param {number} [appId]
	 * @param {string} [launchId]
	 */
	function sendCatalogEvent(event, status, source, appId, launchId)
	{
		const normalizedSource = normalizeCatalogSource(source);

		try
		{
			const analytics = new AnalyticsEvent()
				.setTool('intranet')
				.setCategory('vibecode_catalog')
				.setEvent(event)
				.setStatus(status)
				.setSection(normalizedSource.section)
				.setSubSection(normalizedSource.subSection)
				.setP2('platform_mobile')
				.setP3(`session_${sessionId}`)
			;

			if (Number.isInteger(appId) && appId > 0)
			{
				analytics.setP1(`appId_${appId}`);
			}

			if (typeof launchId === 'string' && launchId.length > 0)
			{
				analytics.setP4(`launch_${launchId}`);
			}

			analytics.send();
		}
		catch
		{
			// Analytics must not interrupt navigation.
		}
	}

	/**
	 * @param {number} appId
	 * @param {CatalogSourceV1} [source]
	 * @param {'app_open'|'chat_open'} [event]
	 * @return {CatalogLaunchV1}
	 */
	function startCatalogLaunch(appId, source, event = 'app_open')
	{
		const launch = {
			appId,
			source: normalizeCatalogSource(source),
			id: Random.getString(32),
			event,
		};
		sendCatalogEvent(event, 'attempt', launch.source, appId, launch.id);

		return launch;
	}

	/**
	 * @param {CatalogLaunchV1} launch
	 * @param {'success'|'error'} status
	 */
	function finishCatalogLaunch(launch, status)
	{
		if (!finished.has(launch))
		{
			finished.add(launch);
			sendCatalogEvent(launch.event, status, launch.source, launch.appId, launch.id);
		}
	}

	module.exports = {
		catalogSource,
		finishCatalogLaunch,
		normalizeCatalogSource,
		sendCatalogEvent,
		startCatalogLaunch,
	};
});
