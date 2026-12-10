<?php

return [
	'extensions' => [
		'native/memorystore',
		'rest/transport',
	],
	'bundle' => [
		'./src/store',
		'./src/availability',
		'./src/journal',
		'./src/environment',
	],
];
