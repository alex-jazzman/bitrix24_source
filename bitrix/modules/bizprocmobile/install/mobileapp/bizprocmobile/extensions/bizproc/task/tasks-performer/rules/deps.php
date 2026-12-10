<?php

return [
	'bundle' => [
		'./task-opener',
		'./inline-delegate-rule',
		'./inline-task-rule',
		'./rule',
		'./rules-chain',
		'./one-by-one-rule',
		'./task-hash-rule',
		'./sequential-task-rule',
	],
	'extensions' => [
		'apptheme',
		'alert',
		'event-emitter',
		'loc',
		'type',
		'toast',
		'utils/object',
		'utils/function',
		'require-lazy',

		'layout/pure-component',

		'bizproc:task/task-constants',
		'bizproc:task/buttons',
		'bizproc:task/tasks-performer/informers',
	],
];
