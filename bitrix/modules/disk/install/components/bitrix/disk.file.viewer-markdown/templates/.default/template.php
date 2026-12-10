<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\UI\Extension;
use Bitrix\Main\Web\Json;

/** @var array $arResult */

$rootId = (string)$arResult['ROOT_ID'];

Extension::load([
	'ui.design-tokens',
	'ui.fonts.opensans',
	'disk.viewer.markdown-page',
]);
?>
<div class="disk-md-viewer-page" id="<?= htmlspecialcharsbx($rootId) ?>" data-testid="disk-md-viewer-page">
	<div class="disk-document-header-container" role="banner"></div>
	<main class="disk-md-viewer-page__content" data-testid="disk-md-viewer-content"></main>
</div>
<script>
	BX.ready(function() {
		var root = document.getElementById(<?= Json::encode($rootId) ?>);
		new BX.Disk.Viewer.MarkdownPage(root, <?= Json::encode($arResult['OPTIONS']) ?>).mount();
	});
</script>
