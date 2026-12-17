<?php

return [
	'extensions' => [
		'type',
		'native/media',
		'files/entry',
		'im:messenger/const',
		'im:messenger/loc',
		'im:messenger/lib/logger',
		'im:messenger/provider/rest',
		'im:messenger/view/dialog',
		'im:messenger/controller/dialog/lib/transcript-manager',
	],
	'bundle' => [
		'./src/draft',
		'./src/error',
		'./src/microphone-access',
		'./src/session',
	],
];
