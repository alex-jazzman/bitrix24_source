<?php

return [
	'extensions' => [
		'type',
		'im:messenger/const',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/helper',
		'im:messenger/lib/logger',
		'im:messenger/lib/params',
		'im:messenger/provider/rest',
		'im:messenger/provider/services/chat',
		'im:messenger/provider/data',
		'im:messenger/application/lib/chat-deletion-manager',
	],
	'bundle' => [
		'./src/service',
		'./src/dialog-resolver',
		'./src/finalizer',
		'./src/finalized-chats',
	],
];
