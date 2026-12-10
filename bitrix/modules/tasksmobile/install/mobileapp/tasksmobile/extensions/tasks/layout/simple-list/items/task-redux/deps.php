<?php

return [
	'extensions' => [
		'animation',
		'tokens',
		'loc',
		'utils/color',
		'utils/date/dynamic-date-formatter',
		'utils/date/formats',
		'utils/date/moment',
		'utils/object',
		'layout/pure-component',
		'layout/ui/counter-view',
		'layout/ui/simple-list/items/base',
		'ui-system/blocks/icon',
		'ui-system/blocks/avatar',
		'ui-system/typography/text',
		'statemanager/redux/store',
		'statemanager/redux/connect',
		'tasks:enum',
		'tasks:layout/deadline-pill',
		'tasks:statemanager/redux/slices/tasks',
		'tasks:layout/fields/time-tracking/timer',
		'tasks:onboarding',
	],
	'bundle' => [
		'./src/task-content',
	],
];
