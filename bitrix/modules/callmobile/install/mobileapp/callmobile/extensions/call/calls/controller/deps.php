<?php

return [
	'extensions' => [
		'analytics',
		'call:const',
		'call:calls/engine',
		'call:calls/monitoring',
		'call:calls/plain',
		'call:calls/menu',
		'call:calls/reaction-picker',
		'call:calls/reaction-service',
		'call:calls/stuck-call-finish-tracker',
		'call:calls/ringtone',
		'call:sync-only',
		'src/is-room-closed-error',
		'im:messenger/lib/ui/notification',
		'loc',
		'call:calls/qos',
		'debug/prism',
		'device/connection',
		'require-lazy',
	],
	'bundle' => [
		'./invite-mapping',
		'./error-toast-params',
		'./mute-all-confirmation',
		'./moderation-transport-probe',
		'./connection-error-status',
		'./call-id-analytics-param',
		'./empty-call-token-analytics-param',
	],
];
