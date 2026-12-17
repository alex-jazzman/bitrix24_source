/**
 * @module im/messenger/controller/dialog/lib/assistant-button-manager/src/const/type
 */
jn.define('im/messenger/controller/dialog/lib/assistant-button-manager/src/const/type', (require, exports, module) => {
	const AssistantButtonType = {
		reasoning: 'reasoning',
		research: 'research',
		mcp: 'mcp',
		search: 'search',
		menu: 'menu',
		agent: 'agent',
		market: 'market',
		requestTemplate: 'requestTemplate',
	};

	const AssistantButtonDesign = {
		primary: 'primary',
		success: 'success',
		alert: 'alert',
		black: 'black',
		grey: 'grey',
		disabledAlike: 'disabled-alike',
		bitrixGpt: 'bitrix-gpt',
	};

	const AssistantButtonSize = {
		S: 'S',
		M: 'M',
	};

	const AssistantButtonMode = {
		solid: 'solid',
		outline: 'outline',
	};

	// id of the native input-panel button that starts dictation (right side, before "send")
	const DICTATION_INPUT_BUTTON_ID = 'dictation';

	module.exports = { AssistantButtonType, AssistantButtonDesign, AssistantButtonSize, AssistantButtonMode, DICTATION_INPUT_BUTTON_ID };
});
