<?php

return [
	'extensions' => [
		'debug/prism',
		'type',
		'utils/object',
		'syncconnector-loader',
		'im:messenger/loc',
		'im:messenger/const',
		'im:messenger/lib/element/chat-title',
		'im:messenger/lib/element/chat-avatar',
		'im:messenger/lib/helper',
		'im:messenger/lib/uuid-manager',
		'im:messenger/lib/notifier',
		'im:messenger/lib/mute',
		'im:messenger/lib/params',
		'im:messenger/lib/parser',
		'im:messenger/lib/emitter',
		'im:messenger/lib/utils',
		'im:messenger/lib/converter/data/message',
		'im:messenger/lib/feature',
		'im:messenger/lib/di/service-locator',
		'im:messenger/provider/pull/base',
		'im:messenger/provider/pull/lib/file',
		'im:messenger/provider/data',
		'im:messenger/provider/pull/lib/new-message-manager',
		'im:messenger/provider/pull/lib/input-action-listener',
	],
	'bundle' => [
		'./src/handler',
	],
];
