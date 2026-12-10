<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/ai-agents-section.bundle.js',
    'css' => './dist/ai-agents-section.bundle.css',
    'rel' => [
		'biconnector.ai-agent-connection-status',
		'biconnector.apache-superset-analytics',
		'main.core',
		'ui.buttons',
		'ui.design-tokens.air',
		'ui.info-helper',
		'ui.system.chip',
		'ui.system.typography',
	],
    'skip_core' => false,
];
