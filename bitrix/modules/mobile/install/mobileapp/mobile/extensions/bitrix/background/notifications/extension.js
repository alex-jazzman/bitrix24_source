/**
 * @module background/notifications
 */
jn.define('background/notifications', (require, exports, module) => {
	const { DemoWebNotification } = require('background/notifications/demo-web');
	const { OpenChatListNotification } = require('background/notifications/open-chat-list');
	const { OpenCopilotChatTabNotification } = require('background/notifications/open-copilot-chat-tab');
	const { OpenCrmDealCreateNotification } = require('background/notifications/open-crm-deal-create');
	const { OpenDesktopNotification } = require('background/notifications/open-desktop');
	const { OpenHelpdeskNotification } = require('background/notifications/open-helpdesk');
	const { OpenImplementationHelpNotification } = require('background/notifications/open-implementation-help');
	const { OpenMeetupNotification } = require('background/notifications/open-meetup');
	const { OpenReturnNotification } = require('background/notifications/open-return');
	const { OpenTaskCreateNotification } = require('background/notifications/open-task-create');
	const { OpenInviteNotification } = require('background/notifications/open-invite');
	const { OpenPromotionNotification } = require('background/notifications/promotion');
	const { SetNotificationsNotification } = require('background/notifications/set-notifications');

	module.exports = () => {
		new DemoWebNotification();
		new OpenChatListNotification();
		new OpenCopilotChatTabNotification();
		new OpenCrmDealCreateNotification();
		new OpenDesktopNotification();
		new OpenHelpdeskNotification();
		new OpenImplementationHelpNotification();
		new OpenMeetupNotification();
		new OpenReturnNotification();
		new OpenTaskCreateNotification();
		new OpenInviteNotification();
		new OpenPromotionNotification();
		new SetNotificationsNotification();
		OpenDesktopNotification.bindOpenDesktopEvent();
		OpenHelpdeskNotification.bindOpenHelpdeskEvent();
		OpenPromotionNotification.bindPromotionEvent();
	};
});
