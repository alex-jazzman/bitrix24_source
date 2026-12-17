<?php

return [
	'extensions' => [
		'actions/go-to-web',
		'actions/intranet-invite',
		'analytics',
		'layout/ui/banner-slot/feature',
		'rest/run-action-executor',
		'tokens',
		'type',
		'utils/dismiss',
		'utils/uuid',
		'utils/url',
	],
	'bundle' => [
		'./src/actions',
		'./src/analytics',
		'./src/api',
		'./src/controller',
		'./src/normalizer',
		'./src/empty-answer-cache',
		'./src/metrics',
	],
];
