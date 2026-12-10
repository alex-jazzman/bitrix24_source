<?php

return [
	'extensions' => [
		'bitrix-gpt/voice-session',
		'bitrix-gpt/voice-preference',
		'analytics',
		'feature-flag',
		'files/entry',
		'rest/transport',
		'utils/uuid',
		'utils/object',
	],
	'bundle' => [
		'./src/analytics-events',
		'./src/analytics',
		'./src/availability',
		'./src/state',
		'./src/recording',
		'./src/transcription',
		'./src/chat',
		'./src/session-service',
	],
];
