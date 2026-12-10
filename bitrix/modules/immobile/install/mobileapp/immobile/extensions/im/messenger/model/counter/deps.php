<?php

return [
	'extensions' => [
		'type',
		'utils/array',
		'im:messenger/const',
		'im:messenger/lib/logger',
		'im:messenger/lib/mute',
	],
	'bundle' => [
		'./src/default-element',
		'./src/model',
		'./src/normalizer',
		'./src/validator',
	],
];
