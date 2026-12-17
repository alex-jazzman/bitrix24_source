<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
    die();
}

return [
    'js' => './dist/grid.bundle.js',
    'css' => './dist/grid.bundle.css',
    'rel' => [
		'main.core',
		'ui.design-tokens.air',
		'ui.icon-set.api.vue',
		'ui.icon-set.outline',
		'ui.reaction.item',
		'ui.reaction.item.vue',
		'ui.switcher',
		'ui.vue3.components.switcher',
		'ui.vue3.directives.hint',
	],
    'skip_core' => false,
];
