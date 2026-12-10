<?php

return [
	'components' => [
		'tasks:tasks.dashboard', // @keep
		'tasks:tasks.task.view-new', // @keep
	],
	'extensions' => [
		'feature-flag',
		'layout/ui/info-helper',
		'loc',
		'notify',
		'require-lazy',
		'settings/disabled-tools',
		'statemanager/redux/store',
		'tariff-plan-restriction',
		'toast',
		'tokens',
		'type',
		'utils/guid',
		'tasks:enum',
		'tasks:statemanager/redux/slices/tasks',
	],
];
