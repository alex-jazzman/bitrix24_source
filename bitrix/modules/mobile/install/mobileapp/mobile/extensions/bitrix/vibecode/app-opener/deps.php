<?php

return [
	'extensions' => [
		'analytics',
		'feature',
		'rest/run-action-executor',
		'tokens',
		'utils/random',
		'vibecode/app-opener/source',
	],
	'components' => [
		'vibecode-app-page', //@keep
	],
	'bundle' => [
		'./src/analytics',
		'./src/app-page',
		'./src/open-in-app',
	],
];
