<?php

return [
	'extensions' => [
		'alert',
		'device/connection',
		'type',
		'im:messenger/loc',
		'im:messenger/const',
		'im:messenger/lib/logger',
		'im:messenger/lib/ui/notification',
		'im:messenger/controller/recent/service/lib/folder-composition',
		'im:messenger/provider/services/folder',
	],
	'bundle' => [
		'./extension',
	],
];
