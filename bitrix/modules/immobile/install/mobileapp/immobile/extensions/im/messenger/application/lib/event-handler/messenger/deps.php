<?php

return [
	'extensions' => [
		'type',
		'im:messenger/const',
		'im:messenger/lib/feature',
		'im:messenger/lib/logger',
		'im:messenger/lib/di/service-locator',
		'im:messenger/controller/dialog/chat',
		'im:messenger/application/lib/dialog-manager',
		'im:messenger/provider/services/openline',
		'im:messenger/controller/vote/result',
		'im:messenger/lib/clear-database-handler',
		'im:messenger/application/lib/component-request-handler',
	],
];
