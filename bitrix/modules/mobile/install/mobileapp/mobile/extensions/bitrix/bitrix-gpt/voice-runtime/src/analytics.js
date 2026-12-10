/**
 * @module bitrix-gpt/voice-runtime/src/analytics
 */
jn.define('bitrix-gpt/voice-runtime/src/analytics', (require, exports, module) => {
	const {
		Event,
		ORIGIN,
		OpenType,
		SUGGEST_SET,
		State,
		buildVoiceEvent,
		parseElementUrl,
		resolveVoiceSection,
		resolveVoiceState,
	} = require('bitrix-gpt/voice-runtime/src/analytics-events');

	/**
	 * The only place the events of the voice widget are sent from. `analytics` is required on the call so that
	 * the catalog and the tracker stay free of it.
	 *
	 * @param {?AnalyticsDTO} dto
	 */
	const sendVoiceEvent = (dto) => {
		if (!dto)
		{
			return;
		}

		const { AnalyticsEvent } = require('analytics');

		new AnalyticsEvent(dto).send();
	};

	/**
	 * Sends the events of the voice widget (ADR, 3.3). A "show" is the interval between `show` and `hide`; it keeps
	 * the screen the widget was opened from, and every action in the sheet is reported with that screen.
	 * An error of the builder or the sender never reaches the caller: analytics must not change the widget.
	 *
	 * @class VoiceAnalytics
	 */
	class VoiceAnalytics
	{
		/**
		 * @param {object} [params]
		 * @param {function(?AnalyticsDTO): void} [params.send]
		 */
		constructor({ send = sendVoiceEvent } = {})
		{
			this.send = send;
			this.shown = false;
			this.screen = {};
		}

		/**
		 * @param {object} params
		 * @param {?object} params.context the context of the screen the widget is opened from
		 * @param {object} params.snapshot the state of the widget after it is prepared for the show
		 * @param {string} [params.type] how the widget is opened
		 * @param {string} [params.dialogId] the chat bound to the widget
		 */
		show({ context, snapshot, type = OpenType.BUTTON, dialogId } = {})
		{
			this.shown = true;
			this.screen = this.resolveScreen(context);
			const state = resolveVoiceState(snapshot);
			this.track(Event.OPEN_WIDGET, {
				type,
				state,
				hasContext: Boolean(context?.screen || context?.pageContext),
				suggestSet: state === State.SILENT && !snapshot?.chatOnly ? SUGGEST_SET : '',
				dialogId,
			});
		}

		hide()
		{
			this.shown = false;
		}

		/**
		 * @param {?object} context
		 * @return {{ section?: string, subSection?: string }}
		 */
		resolveScreen(context)
		{
			try
			{
				return resolveVoiceSection(context);
			}
			catch
			{
				return {};
			}
		}

		/**
		 * @param {string} event
		 * @param {VoiceEventParams & { snapshot?: object }} [params] `state` is taken from `snapshot` when omitted
		 */
		track(event, { snapshot, ...params } = {})
		{
			try
			{
				const state = params.state ?? (snapshot ? resolveVoiceState(snapshot) : undefined);
				const dto = buildVoiceEvent(event, { ...params, state, ...this.screen });
				if (dto)
				{
					this.send(dto);
				}
			}
			catch (error)
			{
				console.error('VoiceAnalytics: event is not sent', event, error);
			}
		}

		/**
		 * A link of an answer that leads to an entity; other links are not reported.
		 *
		 * @param {string} url
		 * @param {{ snapshot?: object, dialogId?: string }} [params]
		 */
		trackElementOpen(url, params = {})
		{
			try
			{
				const element = parseElementUrl(url);
				if (element)
				{
					this.track(Event.OPEN_ELEMENT, { ...params, type: element.type, elementId: element.id });
				}
			}
			catch (error)
			{
				console.error('VoiceAnalytics: event is not sent', Event.OPEN_ELEMENT, error);
			}
		}

		/**
		 * Labels of the widget for a server request that creates a chat or sends a question (ADR, 3.4).
		 *
		 * @param {'voice'|'suggest'|'chat'|'chatAfterError'} requestSource
		 * @return {VoiceWidgetLabels}
		 */
		getRequestLabels(requestSource)
		{
			return { origin: ORIGIN, requestSource, ...this.screen };
		}

		/**
		 * Labels of the widget for the open_chat event of the messenger (ADR, 3.4).
		 *
		 * @param {object} snapshot the state of the widget when "To chat" is pressed
		 * @return {VoiceWidgetLabels}
		 */
		getChatOpenLabels(snapshot)
		{
			return { origin: ORIGIN, openSource: 'drawer', state: resolveVoiceState(snapshot), ...this.screen };
		}
	}

	module.exports = { VoiceAnalytics, sendVoiceEvent };
});
