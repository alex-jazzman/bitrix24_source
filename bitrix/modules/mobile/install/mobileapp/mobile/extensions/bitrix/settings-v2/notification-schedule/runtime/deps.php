<?php

return [
	'extensions' => [
		'loc',
		'rest/run-action-executor',
		'settings-v2/notification-schedule/vacation-runtime',
		'type',
		'utils/object',
	],
	'bundle' => [
		'./src/rule-metadata',
		'./src/scoped-service',
		'./src/service',
		'./src/state',
		'./src/storage',
	],
];
