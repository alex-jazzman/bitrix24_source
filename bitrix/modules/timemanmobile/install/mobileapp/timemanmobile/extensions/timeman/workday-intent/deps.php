<?php

return [
	'components' => [
		'timeman:workday-intent-box-v3', // @keep
	],
	'extensions' => [
		'background/ui-manager',
		'helpers/component',
		'require-lazy',
		'rest', // @keep
		'rest/run-action-executor',
		'storage-cache',
		'im:messenger/api/dialog-opener',
		'stafftrack:feature',
	],
	'bundle' => [
		'./src/check-log',
		'./src/check-record',
		'./src/check-wait',
	],
];
