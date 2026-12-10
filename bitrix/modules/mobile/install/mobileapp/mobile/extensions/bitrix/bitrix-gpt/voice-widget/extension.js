/**
 * @module bitrix-gpt/voice-widget
 */
jn.define('bitrix-gpt/voice-widget', (require, exports, module) => {
	const { VoiceWidgetPresenter } = require('bitrix-gpt/voice-widget/src/presenter');
	const { VoiceWidget, phrase } = require('bitrix-gpt/voice-widget/src/view');
	const { requireLazy } = require('require-lazy');
	const { showToast } = require('toast');

	/**
	 * @param {string} dialogId
	 * @param {function(): boolean} isCurrent
	 * @param {?VoiceWidgetLabels} [analytics] labels of the widget for the open_chat event of the messenger
	 */
	async function openVoiceChat(dialogId, isCurrent, analytics = null)
	{
		const { DialogOpener } = await requireLazy('im:messenger/api/dialog-opener');
		if (isCurrent())
		{
			await DialogOpener.open(analytics ? { dialogId, analytics } : { dialogId });
		}
	}

	function showRecognitionFallback({ stage, layoutWidget, onOpenChat, isCurrent })
	{
		if (!['delayed', 'unavailable'].includes(stage) || !isCurrent())
		{
			return null;
		}

		const openChat = () => {
			if (isCurrent())
			{
				onOpenChat();
			}
		};

		return showToast({
			message: phrase(stage === 'delayed' ? 'RECOGNITION_DELAYED' : 'RECOGNITION_UNAVAILABLE'),
			buttonText: phrase('TO_CHAT'),
			onTap: openChat,
			onButtonTap: openChat,
		}, layoutWidget);
	}

	module.exports = { VoiceWidgetPresenter, VoiceWidget, phrase, openVoiceChat, showRecognitionFallback };
});
