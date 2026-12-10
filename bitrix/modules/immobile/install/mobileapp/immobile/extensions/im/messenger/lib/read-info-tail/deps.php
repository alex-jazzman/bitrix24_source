<?php

return [
	'extensions' => [
		'type',
		'im:messenger/const',
		'im:messenger/lib/rest',
		'im:messenger/lib/logger',
		'im:messenger/lib/di/service-locator',
	],
	'bundle' => [
		'./src/base-tail-service',
		'./src/viewers-tail-service',
		'./src/reactions-tail-service',
		'./src/mixed-tail-service',
	],
];
