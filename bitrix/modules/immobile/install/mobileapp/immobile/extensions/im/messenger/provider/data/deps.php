<?php

return [
	'extensions' => [
		'type',
		'utils/object',
		'im:messenger/lib/di/service-locator',
		'im:messenger/lib/helper',
		'im:messenger/lib/logger',
		'im:messenger/model/dialogues',
		'im:messenger/model/folder',
	],
	'bundle' => [
		'./src/base',
		'./src/chat',
		'./src/chat/deleter',
		'./src/chat/getter',
		'./src/message',
		'./src/message/deleter',
		'./src/reaction',
		'./src/reaction/deleter',
		'./src/reaction/setter',
		'./src/recent',
		'./src/recent/deleter',
		'./src/result',
		'./src/sticker',
		'./src/folder',
	],
];
