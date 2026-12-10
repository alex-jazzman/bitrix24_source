<?php

return [
	'extensions' => [
		'bitrix-gpt/onboarding/protocol',
		'bitrix-gpt/voice-preference',
		'utils/uuid',
		'bitrix-gpt/voice-session',
		'require-lazy',
	],
	'bundle' => [
		'./availability',
		'./broker',
		'./visibility',
	],
];
