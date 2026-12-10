<?php

return [
	'extensions' => [
		'call:calls/bitrix-dev',
		'call:calls/logger',
		'call:calls/active-call-notification',
		'call:calls/incoming-call-hider',
		'call:calls/qos',
		'debug/prism',
		'call:calls/settings-manager',
		'call:calls/network-quality-evaluator',
		'call:const',
	],
	'bundle' => [
		'./moderation-payload',
		'./moderation-transport',
	],
];
