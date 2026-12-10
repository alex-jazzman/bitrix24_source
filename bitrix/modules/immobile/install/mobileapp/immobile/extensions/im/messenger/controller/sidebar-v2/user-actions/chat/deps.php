<?php

return [
    'extensions' => [
		'type',
		'im:messenger/const',
		'im:messenger/application/lib/chat-deletion-manager',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/logger',
		'im:messenger/lib/ui/alert',
		'im:messenger/lib/ui/notification',
		'im:messenger/lib/clear-history',
		'im:messenger/provider/services/chat',
		'im:messenger/provider/services/analytics',
		'im:messenger/controller/sidebar-v2/user-actions/alerts',
		'im:messenger/controller/sidebar-v2/const',
    ],
    'bundle' => [],
];
