<?php

return [
	'bundle' => [
		'./content',
		'./src/observers-model',
		'./src/observers-block',
		'./src/observers-api',
		'./src/observers-selector',
		'./src/observers-scenario',
		'./src/observers-section',
	],
	'extensions' => [
		'apptheme',
		'alert',
		'error',
		'event-emitter',
		'in-app-url',
		'haptics',
		'loc',
		'toast',
		'tokens',

		'utils/random',

		'ui-system/typography/heading',
		'ui-system/typography/text',
		'ui-system/blocks/avatar',
		'ui-system/form/buttons/button',

		'layout/pure-component',
		'layout/ui/fields/focus-manager',
		'layout/ui/entity-editor/manager',
		'layout/ui/collapsible-text',

		'selector/widget/factory',

		'bizproc:helper/network-error',
		'bizproc:workflow/comments',
		'bizproc:skeleton',
	],
];
