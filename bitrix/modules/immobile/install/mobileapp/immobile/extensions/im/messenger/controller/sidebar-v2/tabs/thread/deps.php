<?php

return [
	'extensions' => [
		'type',
		'tokens',
		'device/connection',
		'ui-system/form/buttons',
		'ui-system/typography',
		'ui-system/blocks/badges/counter',
		'im:messenger/const',
		'im:messenger/lib/emitter',
		'im:messenger/lib/helper',
		'im:messenger/lib/parser',
		'im:messenger/lib/date-formatter',
		'im:messenger/lib/ui/notification',
		'im:messenger/controller/sidebar-v2/const',
		'im:messenger/controller/sidebar-v2/loc',
		'im:messenger/controller/sidebar-v2/tabs/base',
		'im:messenger/controller/sidebar-v2/ui/layout/list-item',
		'im:messenger/controller/sidebar-v2/services/thread-list-service',
		'im:messenger/provider/services/analytics',
		'im:messenger/provider/services/chat',
	],
	'bundle' => [
		'./src/content',
		'./src/list-item-model',
		'./src/row',
	],
];
