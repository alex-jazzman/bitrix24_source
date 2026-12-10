<?php

return [
	'extensions' => [
		'type',
		'im:messenger/const',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/logger',
		'im:messenger/lib/rest',
		'im:messenger/lib/uuid-manager',
		'im:messenger/model/scheduled-message',
	],
	'bundle' => [
		'./src/service',
	],
];
