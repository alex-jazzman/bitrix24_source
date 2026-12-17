<?php

return [
	'bundle' => [
		'./accept-button',
		'./button',
		'./buttons-wrapper',
		'./decline-button',
		'./detail-button',
		'./start-button',
		'./src/answer',
		'./src/more',
		'./delegate-button',
	],
	'extensions' => [
		'error',
		'apptheme',
		'event-emitter',
		'loc',
		'rest',
		'require-lazy',
		'type',
		'haptics',

		'utils/object',
		'utils/function',

		'layout/ui/buttons/primary',
		'layout/ui/buttons/cancel',
		'layout/ui/context-menu',
		'selector/widget/factory',

		'bizproc:helper/network-error',
		'bizproc:task/task-constants',
	],
];
