<?php

return [
	'extensions' => [
		'type',
		'alert',
		'assets/icons',
		'device/connection',
		'layout/ui/menu',
		'require-lazy',
		'im:messenger/loc',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/feature',
		'im:messenger/lib/helper',
		'im:messenger/lib/logger',
		'im:messenger/lib/permission-manager',
		'im:messenger/lib/ui/notification',
		'im:messenger/provider/rest',
		'im:messenger/provider/services/openline',
	],
	'bundle' => [
		'./src/items',
		'./src/lines-loader',
		'./src/controller',
	],
];
