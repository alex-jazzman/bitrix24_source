<?php

return [
	'extensions' => [
		'type',
		'im:messenger/const',
		'im:messenger/lib/copilot',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/element/dialog',
		'im:messenger/lib/feature',
		'im:messenger/lib/helper',
		'im:messenger/lib/parser',
		'im:messenger/lib/permission-manager',
	],
	'bundle' => [
		'./src/message-type-rules'
	]
];
