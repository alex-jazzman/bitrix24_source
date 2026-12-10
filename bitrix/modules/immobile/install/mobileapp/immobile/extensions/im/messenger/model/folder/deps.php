<?php

return [
	'extensions' => [
		'type',
		'utils/object',
		'im:messenger/const',
		'im:messenger/lib/feature',
		'im:messenger/lib/logger',
	],
	'bundle' => [
		'./src/default-element',
		'./src/normalizer',
		'./src/model',
	],
];
