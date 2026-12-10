<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\UI\Typography\Headline;

/** @var array $workflow */
?>
		<div class="bp-workflow-info__title">
			<?= Headline::render(
				size: 'lg',
				wrap: 'truncate',
				className: 'bp-workflow-info__title-text',
				content: (string)($workflow['typeName'] ?? ''),
			) ?>
		</div>
