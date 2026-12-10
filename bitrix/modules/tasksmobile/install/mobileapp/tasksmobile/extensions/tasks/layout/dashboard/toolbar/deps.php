<?php

return [
	'extensions' => [
		'layout/ui/kanban/toolbar',
		'require-lazy',
		'statemanager/redux/connect',
		'tasks:statemanager/redux/slices/stage-settings',
		'tasks:statemanager/redux/slices/stage-counters',
		'tasks:statemanager/redux/slices/kanban-settings',
	],
	'bundle' => [
		'./src/stage-dropdown',
	],
];
