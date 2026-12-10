<?php

return [
	'extensions' => [
		'feature',
		'loc',
		'native/memorystore',
		'utils/guid',
		'require-lazy',
		'rest/run-action-executor',
	],
	'bundle' => [
		'./src/claim-client',
		'./src/journal-adapter',
		'./src/legacy-claim-reader',
		'./src/vacation-journal',
		'./src/vacation-coordinator',
		'./src/popup-presenter',
		'./src/popup-screen',
		'./src/cooldown-store',
	],
];
