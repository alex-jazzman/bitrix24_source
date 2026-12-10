<?php

return [
	'extensions' => [
		'layout/ui/field-filter/entry',
		'layout/ui/search-bar',
		'require-lazy',
		'rest/run-action-executor',
		'utils/function',
		'tasks:layout/presetList',
		'tasks:unified-filter',
	],
	'bundle' => [
		'./src/values',
		'./src/config',
		'./src/preset',
		'./src/unified',
	],
];
