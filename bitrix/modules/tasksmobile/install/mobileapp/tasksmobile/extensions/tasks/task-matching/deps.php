<?php

return [
	'extensions' => [
		'type',
		'layout/ui/field-filter/values',
		'statemanager/redux/store',
		'statemanager/redux/slices/users',
		'tasks:statemanager/redux/slices/groups',
		'tasks:statemanager/redux/slices/tasks-stages',
		'tasks:statemanager/redux/slices/tasks/selector',
	],
	'bundle' => [
		'./src/values',
		'./src/multi-value',
		'./src/state',
		'./src/date',
		'./src/fields',
		'./src/place',
		'./src/search',
	],
];
