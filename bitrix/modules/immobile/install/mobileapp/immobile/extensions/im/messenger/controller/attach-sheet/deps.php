<?php

return [
	'extensions' => [
		'debug/prism',
		'module',
		'tokens',
		'bottom-sheet',
		'assets/icons',
		'layout/pure-component',
		'ui-system/blocks/entity-cell',
		'ui-system/layout/area',
		'ui-system/layout/box',
		'ui-system/layout/card',
		'ui-system/layout/card-list',
		'ui-system/typography/text',
		'utils/test',
		'im:messenger/assets',
		'im:messenger/const',
		'im:messenger/lib/feature',
		'im:messenger/lib/helper',
		'im:messenger/loc',
		'im:messenger/provider/services/analytics',
		// the action rows read the phrases of today's native menu, and their lang lives here
		'im:messenger/view/dialog',
	],
	'bundle' => [
		'./src/sheet',
		'./src/tile',
	],
];
