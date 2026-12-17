<?php

return [
	'extensions' => [
		'debug/prism',
		'type',
		'utils/array',
		'utils/uuid',
		'im:messenger/const',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/feature',
		'im:messenger/lib/logger',
		'im:messenger/lib/ui/notification',
		'im:messenger/lib/utils',
		'im:messenger/loc',
		'im:messenger/provider/services/analytics',
		'im:messenger/provider/services/sending',
		'im:messenger/view/dialog',
	],
	'bundle' => [
		'./src/service',
	],
];
