<?php

return [
	'extensions' => [
		'assets/icons',
		'bitrix-gpt/voice-preference',
		'require-lazy',
		'type',
		'utils/validation',
	],
	'bundle' => [
		'./src/type-enum',
		'./src/voice-button-adapter',
	],
];
