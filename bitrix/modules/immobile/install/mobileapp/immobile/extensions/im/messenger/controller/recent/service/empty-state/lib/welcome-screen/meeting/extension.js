/**
 * @module im/messenger/controller/recent/service/empty-state/lib/welcome-screen/meeting
 */
jn.define('im/messenger/controller/recent/service/empty-state/lib/welcome-screen/meeting', (require, exports, module) => {
	const { Loc } = require('im/messenger/loc');
	const { IconType } = require('im/messenger/assets/icon');

	const { WelcomeScreen } = require('im/messenger/lib/widget/chat-recent/welcome-screen');
	const { ZefirWelcomeScreen } = require('im/messenger/controller/recent/service/empty-state/lib/layout/zefir');

	/**
	 * @implements IWelcomeScreen
	 * @class MeetingWelcomeScreen
	 */
	class MeetingWelcomeScreen
	{
		toChatRecentWidgetItem()
		{
			return WelcomeScreen.create()
				.setUpperText(Loc.getMessage('IMMOBILE_RECENT_SERVICE_EMPTY_STATE_MEETING_TITLE'))
				.setLowerText(Loc.getMessage('IMMOBILE_RECENT_SERVICE_EMPTY_STATE_MEETING_TEXT'))
				.setIconName('ws_channels')
				.toChatRecentWidgetItem()
			;
		}

		isLayoutComponentSupported()
		{
			return true;
		}

		toLayoutComponent()
		{
			return new ZefirWelcomeScreen({
				title: Loc.getMessage('IMMOBILE_RECENT_SERVICE_EMPTY_STATE_MEETING_TITLE_V2'),
				description: Loc.getMessage('IMMOBILE_RECENT_SERVICE_EMPTY_STATE_MEETING_TEXT_V2'),
				iconType: IconType.calendarEmptyState,
				// the tab has no floating button: a meeting chat is born with a calendar event,
				// so there is nothing for the arrow to point at
				showArrow: false,
			});
		}
	}

	module.exports = MeetingWelcomeScreen;
});
