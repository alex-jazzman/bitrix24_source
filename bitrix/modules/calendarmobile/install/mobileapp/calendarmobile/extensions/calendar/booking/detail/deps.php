<?php

return [
	'extensions' => [
		'loc',
		'type',
		'tokens',
		'bottom-sheet',
		'in-app-url',
		'utils/skeleton',
		'toast',
		'notify-manager',
		'require-lazy',

		'layout/pure-component',
		'ui-system/blocks/avatar',
		'ui-system/blocks/icon',
		'ui-system/typography/text',

		'layout/ui/form',
		'layout/ui/fields/user',
		'layout/ui/fields/theme',

		'statemanager/redux/connect',
		'statemanager/redux/slices/users',

		'calendar:ajax/booking',
		'calendar:event-view-form',
		'calendar:booking/manager',
		'calendar:layout/user-field-air-theme',
	],
	'bundle' => [
		'./src/form',

		'./src/fields/client',
		'./src/fields/manager',
		'./src/fields/resources',
		'./src/fields/services',
		'./src/fields/note',
	],
];
