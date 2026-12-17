/**
 * @module qrauth/src/go-to-web-mark
 */
jn.define('qrauth/src/go-to-web-mark', (require, exports, module) => {
	const { isBannerSlotEnabled } = require('layout/ui/banner-slot/feature');
	const { RunActionExecutor } = require('rest/run-action-executor');

	const ACTION = 'mobile.v2.Marketing.recordGoToWebOpened';
	const MARKED_SECTIONS = new Set(['menu', 'banner']);

	/**
	 * Marketing is a JsonController: its prefilter lets a JSON body through only. The answer is not cached.
	 *
	 * @return {Promise<unknown>}
	 */
	const sendMark = () => new RunActionExecutor(ACTION).enableJson().setCacheId('').call(false);

	/**
	 * Records that the section «Log in from a computer» was opened from the More menu or from a banner, while
	 * the banner slots are on. The opening never waits for it: the promise is only for those who want to know
	 * the attempt is over, and it never rejects. The flag comes from the tiny extension of the slot flag, so
	 * qrauth, which many modules load, never takes the core of the slots.
	 *
	 * @param {string} [analyticsSection]
	 * @param {{ isEnabled?: () => Promise<boolean>, send?: () => Promise<unknown> }} [options]
	 * @return {Promise<void>}
	 */
	const markGoToWebOpened = async (analyticsSection, { isEnabled = isBannerSlotEnabled, send = sendMark } = {}) => {
		if (!MARKED_SECTIONS.has(analyticsSection))
		{
			return;
		}

		try
		{
			if ((await isEnabled()) === true)
			{
				await send();
			}
		}
		catch (error)
		{
			console.error(error);
		}
	};

	module.exports = { markGoToWebOpened };
});
