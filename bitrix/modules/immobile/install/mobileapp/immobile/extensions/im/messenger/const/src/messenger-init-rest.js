/**
 * @module im/messenger/const/messenger-init-rest
 */
jn.define('im/messenger/const/messenger-init-rest', (require, exports, module) => {
	const MessengerInitRestMethod = Object.freeze({
		recentList: 'recentList',
		userData: 'userData',
		portalCounters: 'portalCounters',
		imCounters: 'imCounters',
		mobileRevision: 'mobileRevision',
		serverTime: 'serverTime',
		desktopStatus: 'desktopStatus',
		promotion: 'promotion',
		departmentColleagues: 'departmentColleagues',
		tariffRestriction: 'tariffRestriction',
		activeCalls: 'activeCalls',
		anchors: 'anchors',

		chatsList: 'chatsList',
		copilotList: 'copilotList',
		channelList: 'channelList',
		collabList: 'collabList',
		taskList: 'taskList',
		openlinesList: 'openlinesList',
		nestedList: 'nestedList',
		folderList: 'folderList',
		folderRecentList: 'folderRecentList',

		// Light fragments of the chats tab: the short form of the first page and the page of the
		// acquaintance section. Either one may be missing from the answer - the server decides for
		// itself whether it hands a fragment over.
		recentShape: 'recentShape',
		portalRecentList: 'portalRecentList',

		// Light fragment of a folder tab, "All" included: the short form of the folder page. One
		// fragment is enough there - the server merges the acquaintance stream into the tail of the
		// page itself.
		folderRecentShape: 'folderRecentShape',
	});

	module.exports = {
		MessengerInitRestMethod,
	};
});
