/**
 * @module bizproc/workflow/comments/src/legacy-entry
 */
jn.define('bizproc/workflow/comments/src/legacy-entry', (require, exports, module) => {
	const AppTheme = require('apptheme');
	const { Loc } = require('loc');

	const TEST_ID = 'WORKFLOW_DETAILS_LEGACY_COMMENTS';

	/**
	 * The way to the comments a process accumulated before the discussion moved to the chat. The screen of
	 * a process carries no menu of its own, so the entry stands where that screen keeps its other secondary
	 * entry - the row of the protocol - and repeats its look: an outlined row of the same height.
	 *
	 * It lives beside the button of comments and not inside the screen so that the discussion keeps both of
	 * its ways in one place, and so that a showcase can draw the real row instead of a copy of it.
	 *
	 * @param {{ onClick: Function }} props
	 * @return {object}
	 */
	function LegacyCommentsEntry(props)
	{
		return View(
			{
				style: {
					marginHorizontal: 10,
					marginTop: 8,
					height: 36,
					flexDirection: 'row',
					alignItems: 'flex-end',
				},
			},
			View(
				{
					style: {
						paddingHorizontal: 10,
						height: 36,
						borderRadius: 8,
						borderWidth: 1,
						borderColor: AppTheme.colors.base5,
						justifyContent: 'center',
					},
					onClick: props.onClick,
				},
				Text({
					testId: TEST_ID,
					style: {
						fontWeight: '500',
						fontSize: 14,
						color: AppTheme.colors.base2,
					},
					text: Loc.getMessage('M_BP_WORKFLOW_DETAILS_LEGACY_COMMENTS_BTN'),
				}),
			),
		);
	}

	module.exports = { LegacyCommentsEntry };
});
