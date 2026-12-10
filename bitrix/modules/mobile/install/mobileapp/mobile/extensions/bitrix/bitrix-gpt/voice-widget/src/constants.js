/**
 * @module bitrix-gpt/voice-widget/src/constants
 */
jn.define('bitrix-gpt/voice-widget/src/constants', (require, exports, module) => {
	const INITIAL_SHEET_HEIGHT = 580;
	const MAX_SHEET_SCREEN_RATIO = 0.88;
	const ACTION_SIZE = 52;
	const ACTION_RADIUS = ACTION_SIZE / 2;
	const ORB_SIZE = 320;
	const MAX_TRANSCRIPT_LINES = 10;

	module.exports = {
		INITIAL_SHEET_HEIGHT,
		MAX_SHEET_SCREEN_RATIO,
		ACTION_SIZE,
		ACTION_RADIUS,
		ORB_SIZE,
		MAX_TRANSCRIPT_LINES,
	};
});
