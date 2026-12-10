/**
 * @module im/messenger/provider/services/analytics/src/request-template-library
 */
jn.define('im/messenger/provider/services/analytics/src/request-template-library', (require, exports, module) => {
	const { AnalyticsEvent } = require('analytics');
	const { Analytics } = require('im/messenger/const');
	const { getLoggerWithContext } = require('im/messenger/lib/logger');

	class RequestTemplateLibraryAnalytics
	{
		constructor()
		{
			this.logger = getLoggerWithContext('analytics-service', this);
		}

		sendOpenQuickPick()
		{
			this.#send(Analytics.Event.requestTemplateOpenQuickPick);
		}

		sendOpenWindow()
		{
			this.#send(Analytics.Event.requestTemplateOpenWindow);
		}

		sendSearch()
		{
			this.#send(Analytics.Event.requestTemplateSearch);
		}

		sendSelectSection()
		{
			this.#send(Analytics.Event.requestTemplateSelectSection);
		}

		sendLaunch()
		{
			this.#send(Analytics.Event.requestTemplateLaunch);
		}

		sendCreate()
		{
			this.#send(Analytics.Event.requestTemplateCreate);
		}

		sendUpdate()
		{
			this.#send(Analytics.Event.requestTemplateUpdate);
		}

		sendRemove()
		{
			this.#send(Analytics.Event.requestTemplateRemove);
		}

		sendToggleFavorite()
		{
			this.#send(Analytics.Event.requestTemplateToggleFavorite);
		}

		#send(event)
		{
			try
			{
				new AnalyticsEvent()
					.setTool(Analytics.Tool.ai)
					.setCategory(Analytics.Category.requestTemplateLibrary)
					.setEvent(event)
					.setSection(Analytics.Section.chatMobile)
					.send()
				;
			}
			catch (error)
			{
				this.logger.error('send request template library event failed', error);
			}
		}
	}

	module.exports = { RequestTemplateLibraryAnalytics };
});
