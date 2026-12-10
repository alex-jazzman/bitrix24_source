<?php

return [
	'extensions' => [
		'type',
		'utils/object',
		'im:messenger/const',
		'im:messenger/lib/counters/update-system/action/counter-map',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/emitter',
		'im:messenger/lib/helper',
		'im:messenger/lib/logger',
		'im:messenger/lib/mute',
	],
	'bundle' => [
		'./src/base',
		'./src/global',
		'./src/nested',
	],
];
