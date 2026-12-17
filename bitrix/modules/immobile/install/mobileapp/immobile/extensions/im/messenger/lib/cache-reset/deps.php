<?php

return [
	'extensions' => [
		'type',
		'im:messenger/const',
		'im:messenger/db/connection',
		'im:messenger/lib/database-epoch',
		'im:messenger/lib/logger',
	],
	'bundle' => [
		'./src/classification',
		'./src/signal',
		'./src/intent-storage',
		'./src/applier',
	],
];
