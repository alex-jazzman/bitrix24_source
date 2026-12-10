<?php

return [
	'extensions' => [
		'haptics',
		'require-lazy',
		'rest/run-action-executor',
		'statemanager/redux/store',
		'tasks:app-rating-client',
		'tasks:checklist/completion',
		'tasks:layout/dod',
		'tasks:layout/online',
		'tasks:loc',
		'tasks:statemanager/redux/slices/tasks',
		'toast',
	],
	'bundle' => [
		'./src/dod-completion-gate',
		'./src/task-completion-executor',
		'./src/task-completion-coordinator',
	],
];
