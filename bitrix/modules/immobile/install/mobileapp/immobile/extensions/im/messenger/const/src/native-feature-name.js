/**
 * @module im/messenger/const/native-feature-name
 */
jn.define('im/messenger/const/native-feature-name', (require, exports, module) => {
	/**
	 * Names of native capability flags read by more than one consumer.
	 * A capability whose name is duplicated as a literal silently desynchronizes
	 * its readers on a rename or a typo, so the shared ones live here.
	 */
	const NativeFeatureName = Object.freeze({
		chatRecentItemButton: 'chat_recent_item_button',
		chatDictationPanel: 'chat_dictation_panel',
		mediaVoiceRecorder: 'media_voice_recorder',
		chatTextSelection: 'chat_text_selection',
	});

	module.exports = { NativeFeatureName };
});
