<?php

return [
	'extensions' => [
		'feature-flag',
		'loc',
		'require-lazy',
		'tariff-plan-restriction',
	],
	'bundle' => [
		'./src/open-route-component',
		'./src/project-routes',
	],
	'components' => [
		'tasks:tasks.project.list', // @keep
		'tasks:tasks.project.list.v2', // @keep
		'tasks:tasks.flow.list', // @keep
	],
];
