<?php

return [
	'extensions' => [
		'im:messenger/lib/logger',
		'im:messenger/lib/utils',
		'im:messenger/lib/di/service-locator',
		'im:messenger/controller/recent/const',
	],
	'bundle' => [
		'./src/base',
		'./src/base-ui',
	]
];
