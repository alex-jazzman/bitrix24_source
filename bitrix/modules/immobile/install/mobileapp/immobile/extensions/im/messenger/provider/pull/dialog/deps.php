<?php

return [
	'bundle' => ['./src/copilot-title'],
	'extensions' => [
		'type',
		'utils/object',
		'utils/array',
		'im:messenger/const',
		'im:messenger/application/lib/chat-deletion-manager',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/logger',
		'im:messenger/lib/feature',
		'im:messenger/lib/helper',
		'im:messenger/lib/params',
		'im:messenger/lib/clear-history',
		'im:messenger/provider/pull/base',
		'im:messenger/provider/pull/lib/input-action-listener',
	],
];
