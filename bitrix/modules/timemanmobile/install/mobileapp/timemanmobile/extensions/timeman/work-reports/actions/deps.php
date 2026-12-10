<?php

return [
	'extensions' => [
		'feature-flag',
		'helpers/component',
		'im:messenger/api/dialog-opener',
		'tokens',
		'type',
		'timeman:work-reports/api',
		'timeman:work-reports/loc',
		'timeman:work-reports/utils',
		'statemanager/redux/slices/users',
		'statemanager/redux/store',
		'timeman:selector/entity/full-report-user',
	],
	'bundle' => [
		'./src/discuss-chat',
		'./src/month-picker',
		'./src/open-report',
		'./src/user-selector',
	],
];
