<?php

return [
	'bundle' => [
		'./item',
		'./bottom-panel',
	],
	'extensions' => [
		'apptheme',
		'error',
		'event-emitter',
		'loc',
		'type',
		'require-lazy',

		'utils/object',
		'utils/function',
		'utils/date/formats',

		'layout/pure-component',
		'layout/ui/simple-list',
		'layout/ui/simple-list/items',
		'layout/ui/simple-list/items/base',
		'layout/ui/bottom-toolbar',
		'layout/ui/friendly-date',

		'ui-system/form/checkbox',

		'layout/ui/counter-view',
		'bizproc:helper/network-error',
		'bizproc:workflow/faces',
		'bizproc:task/buttons',
		'bizproc:task/task-constants',
		'bizproc:workflow/list/view-mode',
		'bizproc:app-rating-client',
	],
];
