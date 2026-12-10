/**
 * @module im/messenger/const/copilot-regenerate
 */
jn.define('im/messenger/const/copilot-regenerate', (require, exports, module) => {
	/**
	 * The decision of the subscriber of the repeat command, answered by
	 * im.v2.Copilot.Message.regenerate: the command was taken into work, was dropped as
	 * needless, or was refused.
	 */
	const CopilotRegenerateDecision = {
		accepted: 'accepted',
		ignored: 'ignored',
		error: 'error',
	};

	module.exports = { CopilotRegenerateDecision };
});
