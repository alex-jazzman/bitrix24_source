<?php

return [
	'extensions' => [
		'debug/prism',
		'type',
		'utils/object',
		'utils/uuid',
		'im:messenger/const',
		'im:messenger/controller/dialog/lib/app-rating-client',
		'im:messenger/lib/converter/data/recent',
		'im:messenger/lib/copilot/file-validator',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/feature',
		'im:messenger/lib/helper',
		'im:messenger/lib/logger',
		'im:messenger/lib/params',
		'im:messenger/lib/ui/notification',
		'im:messenger/lib/utils',
		'im:messenger/provider/rest',
		'im:messenger/provider/services/analytics',
		'im:messenger/provider/services/sending',
	],
	'bundle' => [
		'./src/event-handler',
		'./src/forward-result',
		'./src/forwarding-message-builder',
		'./src/manual-send',
		'./src/outgoing-message-builder',
		'./src/preparer',
		'./src/recent-message-updater',
	],
];
