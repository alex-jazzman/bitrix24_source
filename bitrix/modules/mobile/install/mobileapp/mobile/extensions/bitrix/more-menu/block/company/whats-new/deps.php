<?php

return [
	'extensions' => [
		'debug/prism',
		'in-app-url',
		'loc',
		'layout/pure-component',
		'layout/polyfill',
		'layout/ui/safe-image',
		'layout/ui/whats-new/analytics',
		'statemanager/redux/connect',
		'statemanager/redux/store',
		'statemanager/redux/slices/whats-new',
		'tokens',
		'more-menu/analytics',
		'more-menu/block/company/card-border',
		// the cache of the carousel reads Application.storage, and utils/storage is what installs it
		'utils/storage', //@keep
		'utils/validation',
		'ui-system/layout/card',
		'ui-system/layout/swipe-slider',
		'ui-system/blocks/icon',
		'ui-system/blocks/chips/chip-status',
		'ui-system/typography/text',
		'ui-system/blocks/badges/counter',
	],
	'bundle' => [
		'./src/carousel-model',
		'./src/whats-new-button',
	],
];
