<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/vue.bundle.js',
    'namespace' => 'BX.UI.System.Tooltip.Vue',
    'rel' => [
		'main.core',
		'ui.system.tooltip',
		'ui.vue3',
	],
    'skip_core' => false,
];
