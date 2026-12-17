<?php

return [
	'extensions' => [
		'type',
		'im:messenger/const',
		'im:messenger/lib/logger',
		'im:messenger/lib/params',
		'im:messenger/lib/ui/notification',
		'im:messenger/loc',
		'im:messenger/provider/services/analytics',
	],
	'bundle' => [
		'./src/link',
		'./src/native-api',
		'./src/session',
	],
];
