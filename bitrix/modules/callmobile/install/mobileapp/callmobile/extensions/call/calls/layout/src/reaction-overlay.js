/**
 * @module src/reaction-overlay
 */
jn.define('src/reaction-overlay', (require, exports, module) => {
	const { ReactionIcon, ReactionIconView } = require('ui-system/blocks/reaction/icon');

	// Share of the shorter side of the video taken by the emoji.
	const REACTION_SIZE_RATIO = 0.38;
	const REACTION_MIN_SIZE = 24;
	// Keeps the emoji reasonable on a full-screen 1:1 video.
	const REACTION_MAX_SIZE = 96;
	// Some grids report size in percent of a container unknown here.
	const REACTION_FALLBACK_SIZE = 48;

	/**
	 * @param {number} [width] - width of the video in points
	 * @param {number} [height] - height of the video in points
	 * @return {number}
	 */
	function getReactionSize(width, height)
	{
		if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
		{
			return REACTION_FALLBACK_SIZE;
		}

		const side = Math.round(Math.min(width, height) * REACTION_SIZE_RATIO);

		return Math.min(REACTION_MAX_SIZE, Math.max(REACTION_MIN_SIZE, side));
	}

	/**
	 * Reaction centered over a video. Not clickable, so a tap reaches the video; an id outside the catalog draws nothing.
	 *
	 * @param {object} params
	 * @param {?string} params.reactionId
	 * @param {number} [params.width] - width of the video the reaction is centered in
	 * @param {number} [params.height] - height of that video
	 * @param {string} params.testId
	 * @param {string} params.iconTestId
	 * @param {number} [params.zIndex]
	 * @return {?object}
	 */
	function renderCenteredReaction({ reactionId, width, height, testId, iconTestId, zIndex = 20 })
	{
		const icon = reactionId ? ReactionIcon.getIconByReactionId(reactionId) : null;
		if (!icon)
		{
			return null;
		}

		return View(
			{
				testId,
				clickable: false,
				style: {
					position: 'absolute',
					width: '100%',
					height: '100%',
					alignItems: 'center',
					justifyContent: 'center',
					zIndex,
				},
			},
			ReactionIconView({
				icon,
				size: getReactionSize(width, height),
				testId: iconTestId,
			}),
		);
	}

	module.exports = {
		renderCenteredReaction,
		getReactionSize,
	};
});
