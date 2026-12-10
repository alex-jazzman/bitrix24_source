<?php

return [
	'extensions' => [
		'type',
		'im:messenger/const',
		'im:messenger/lib/date-formatter',
		'im:messenger/lib/feature',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/permission-manager',
		'im:messenger/lib/open-chat-create',
		'im:messenger/lib/integration/mobile/vibecode',
		'im:messenger/lib/ui/notification',
		'im:messenger/controller/recent/service/*',
		'im:messenger/controller/recent/const',
		'im:messenger/controller/dialog-creator',
		'im:messenger/provider/services/chat',
	],
	'bundle' => [
		'./src/dummy',
		// lib
		'./src/lib/folder-scope',
		'./src/lib/item-button',
		'./src/lib/active-call',
		// global
		'./src/global/all',
		'./src/global/channel',
		'./src/global/chats',
		'./src/global/collab',
		'./src/global/copilot',
		'./src/global/folder',
		'./src/global/meeting',
		'./src/global/openlines',
		'./src/global/task',
		'./src/global/vibecode-app',
		// nested
		'./src/nested/calendar',
		'./src/nested/collab-chat',
		'./src/nested/collab-copilot',
		'./src/nested/collab-default',
		'./src/nested/tasks-tasks',
	],
];
