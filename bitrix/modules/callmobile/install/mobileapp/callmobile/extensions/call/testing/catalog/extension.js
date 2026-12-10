/**
 * @module call/testing/catalog
 */
jn.define('call/testing/catalog', (require, exports, module) => {
	const { testingCatalog } = require('testing/catalog');

	const featureTitles = {
		'call.call-list-search': 'Call list search',
		'call.controller': 'Call controller',
		'call.layout': 'Call layout',
		'call.monitoring': 'Call monitoring',
		'call.call-list-analytics': 'Call list analytics',
		'call.ringtone': 'Ringtone',
		'call.analytics': 'Call analytics',
	};

	const tests = [
		[
			'call.call-list-search.base',
			'call:testing/tests/callList/searchController',
			'call.call-list-search',
			'Call list search',
		],
		[
			'call.call-list-search.recent',
			'call:testing/tests/callList/recentSearchController',
			'call.call-list-search',
			'Recent call list search',
		],
		[
			'call.controller.ringtone',
			'call:testing/tests/calls/controller',
			'call.controller',
			'Ringtone controller',
		],
		[
			'call.controller.room-closed-error',
			'call:testing/tests/calls/is-room-closed-error',
			'call.controller',
			'Room closed error',
		],
		[
			'call.controller.stuck-call-finish-tracker',
			'call:testing/tests/calls/stuck-call-finish-tracker',
			'call.controller',
			'Stuck call finish tracker',
		],
		[
			'call.layout.comparators',
			'call:testing/tests/calls/layout/comparators',
			'call.layout',
			'Layout comparators',
		],
		[
			'call.monitoring.base',
			'call:testing/tests/calls/monitoring',
			'call.monitoring',
			'Call monitoring',
		],
		[
			'call.call-list-analytics.get-call-type',
			'call:testing/tests/call-list-analytics-controller',
			'call.call-list-analytics',
			'Call type analytics',
		],
		['call.ringtone.base', 'call:testing/tests/ringtone', 'call.ringtone', 'Ringtone'],
		[
			'call.analytics.constants',
			'call:testing/tests/const/analytics',
			'call.analytics',
			'Analytics constants',
		],
		[
			'call.controller.declined-call-guard',
			'call:testing/tests/calls/declined-call-guard',
			'call.controller',
			'Declined call guard',
		],
		[
			'call.controller.device-scoped-decline',
			'call:testing/tests/calls/device-scoped-decline',
			'call.controller',
			'Device-scoped decline',
		],
		[
			'call.controller.error-toast-params',
			'call:testing/tests/calls/controller/error-toast-params',
			'call.controller',
			'Error toast parameters',
		],
		[
			'call.controller.invite-mapping',
			'call:testing/tests/calls/controller/invite-mapping',
			'call.controller',
			'Invite mapping',
		],
		[
			'call.controller.moderation-payload',
			'call:testing/tests/calls/bitrix-jwt/moderation-payload',
			'call.controller',
			'Moderation payload',
		],
		[
			'call.controller.moderation-transport',
			'call:testing/tests/calls/bitrix-jwt/moderation-transport',
			'call.controller',
			'Moderation transport',
		],
		[
			'call.controller.moderation-transport-probe',
			'call:testing/tests/calls/controller/moderation-transport-probe',
			'call.controller',
			'Moderation transport probe',
		],
		[
			'call.controller.settings-manager',
			'call:testing/tests/calls/settings-manager',
			'call.controller',
			'Call settings manager',
		],
		[
			'call.layout.batch-snapshot',
			'call:testing/tests/calls/layout/batch-snapshot',
			'call.layout',
			'Batch snapshot',
		],
		['call.layout.lente-order', 'call:testing/tests/lente-order', 'call.layout', 'Lente ordering'],
		['call.layout.manage-tab', 'call:testing/tests/calls/layout/manage-tab', 'call.layout', 'Manage tab'],
		['call.layout.monotonic-clock', 'call:testing/tests/monotonic-clock', 'call.layout', 'Monotonic clock'],
		[
			'call.layout.participants-list',
			'call:testing/tests/calls/layout/participants-list',
			'call.layout',
			'Participants list',
		],
		['call.layout.ranker', 'call:testing/tests/ranker', 'call.layout', 'Ranker'],
		['call.layout.rerank-delta', 'call:testing/tests/rerank-delta', 'call.layout', 'Rerank delta'],
		[
			'call.layout.rerank-window',
			'call:testing/tests/calls/layout/rerank-window',
			'call.layout',
			'Rerank window',
		],
		['call.layout.util', 'call:testing/tests/calls/layout/util', 'call.layout', 'Layout utilities'],
		['call.layout.view-mode', 'call:testing/tests/calls/layout/view-mode', 'call.layout', 'View mode'],
	].map(([id, extensionName, featureId, title], index) => ({
		id,
		title,
		extensionName,
		featureIds: [featureId],
		basic: false,
		sortOrder: (index + 1) * 10,
	}));

	testingCatalog.registerManifest({
		module: {
			id: 'call',
			title: 'Video calls',
			sortOrder: 400,
		},
		features: Object.entries(featureTitles).map(([id, title], index) => ({
			id,
			title,
			sortOrder: (index + 1) * 10,
		})),
		tests,
	});

	module.exports = {};
});
