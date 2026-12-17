<?php

return [
	'extensions' => [
		'type',
		'utils/color',
		'utils/function',
		'in-app-url',
		'im:lib/theme',
		'im:messenger/loc',
		'im:messenger/const',
		'im:messenger/loc',
		'im:messenger/lib/logger',
		'im:messenger/lib/helper',
		'im:messenger/lib/feature',
		'im:messenger/lib/parser',
		'im:messenger/lib/ui/notification',
		'im:messenger/lib/di/service-locator',
		'im:messenger/provider/services/analytics',
	],
	'bundle' => [
		'./src/limit-notification',
	],
];
