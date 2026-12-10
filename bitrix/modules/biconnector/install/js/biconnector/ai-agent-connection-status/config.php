<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/ai-agent-connection-status.bundle.js',
    'rel' => [
		'main.core',
		'main.date',
	],
    'skip_core' => false,
];
