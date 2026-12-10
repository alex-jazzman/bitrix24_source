<?php
if(!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true) die();
/** @var array $arParams */
/** @var array $arResult */
/** @global CMain $APPLICATION */
/** @global CUser $USER */
/** @global CDatabase $DB */
/** @var CBitrixComponentTemplate $this */
/** @var string $templateName */
/** @var string $templateFile */
/** @var string $templateFolder */
/** @var string $componentPath */
/** @var \Bitrix\Disk\Internals\BaseComponent $component */

use Bitrix\Main\Localization\Loc;

Loc::loadMessages(__FILE__);

\Bitrix\Main\UI\Extension::load([
	'ui.fonts.opensans',
	'ui.a11y',
	'ui.design-tokens',
	'ui.design-tokens.air',
]);

array_unshift($arResult['BREADCRUMBS'], $arResult['BREADCRUMBS_ROOT']);
$showedItems = array_splice($arResult['BREADCRUMBS'], -$arParams['MAX_BREADCRUMBS_TO_SHOW'], $arParams['MAX_BREADCRUMBS_TO_SHOW']);
$collapsedItems = $arResult['BREADCRUMBS'];
$preparedToJs = array();
foreach($collapsedItems as $crumb)
{
	$preparedToJs[] = array(
		'title' => $crumb['NAME'],
		'text' => $crumb['NAME'],
		'href' => $component->encodeUrn($crumb['LINK']),
	);
}
unset($item);

$lastIndex = count($showedItems) - 1;
$enableDropdown = (bool)$arParams['ENABLE_DROPDOWN'];
$phrasesToJs = array(
	'DISK_BREADCRUMBS_SUBFOLDERS_LABEL' => Loc::getMessage('DISK_BREADCRUMBS_SUBFOLDERS_LABEL'),
	'DISK_BREADCRUMBS_FOLDER_OPENED' => Loc::getMessage('DISK_BREADCRUMBS_FOLDER_OPENED'),
);
?>
<nav class="disk-breadcrumbs js-disk-breadcrumbs <?= htmlspecialcharsbx($arParams['CLASS_NAME']) ?>" id="<?= $arResult['BREADCRUMBS_ID'] ?>" aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_BREADCRUMBS_NAV_LABEL')) ?>" data-testid="disk-breadcrumbs">
	<ol class="disk-breadcrumbs-list js-disk-breadcrumbs-list" data-testid="disk-breadcrumbs-list">
		<?php foreach($showedItems as $i => $crumb)
		{
			$isCurrent = ($i === $lastIndex);
			$isRoot = ($crumb['ID'] == $arResult['BREADCRUMBS_ROOT']['ID']);
			$arrowClass = 'disk-breadcrumbs-item-arrow js-disk-breadcrumbs-arrow' . ($isCurrent ? ' --hidden' : '');
		?>
			<li class="disk-breadcrumbs-item js-disk-breadcrumbs-folder" data-testid="disk-breadcrumbs-item" data-object-id="<?= (int)$crumb['ID'] ?>" data-object-name="<?= htmlspecialcharsbx($crumb['NAME']) ?>" data-is-root="<?= $isRoot ? 1 : '' ?>" data-object-parent-path="<?= htmlspecialcharsbx($component->encodeUrn($crumb['LINK'])) ?>">
				<a class="disk-breadcrumbs-item-title js-disk-breadcrumbs-folder-link" data-testid="disk-breadcrumbs-link" href="<?= htmlspecialcharsbx($crumb['ENCODED_LINK']) ?>" data-object-id="<?= (int)$crumb['ID'] ?>" data-unique-code="<?= htmlspecialcharsbx($crumb['UNIQUE_CODE'] ?? '') ?>" data-uls="<?= htmlspecialcharsbx($crumb['ULS'] ?? '') ?>"<?= $isCurrent ? ' aria-current="page"' : '' ?>><?= htmlspecialcharsbx($crumb['NAME']) ?></a>
				<?php if($isRoot): ?>
					<button type="button" class="disk-breadcrumbs-tree-button js-disk-breadcrumbs-tree" data-testid="disk-breadcrumbs-tree" hidden><?= htmlspecialcharsbx(Loc::getMessage('DISK_BREADCRUMBS_TREE_BUTTON')) ?></button>
				<?php endif; ?>
				<?php if($enableDropdown): ?>
					<button type="button" class="<?= $arrowClass ?>" data-testid="disk-breadcrumbs-arrow" aria-haspopup="menu" aria-expanded="false" aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_BREADCRUMBS_SUBFOLDERS_LABEL', array('#NAME#' => $crumb['NAME']))) ?>"></button>
				<?php else: ?>
					<span class="<?= $arrowClass ?>" aria-hidden="true"></span>
				<?php endif; ?>
			</li>
		<?php
		}
		?>
	</ol>
</nav>

<script>
	BX.message(<?= \Bitrix\Main\Web\Json::encode($phrasesToJs) ?>);
	BX.ready(function () {
		BX.Disk['BreadcrumbsClass_<?= $component->getComponentId() ?>'] = new BX.Disk.BreadcrumbsClass({
			storageId: <?= (int)$arResult['STORAGE_ID'] ?>,
			containerId: '<?= $arResult['BREADCRUMBS_ID'] ?>',
			collapsedCrumbs: <?= \Bitrix\Main\Web\Json::encode($preparedToJs) ?>,
			showOnlyDeleted: <?= (int)$arResult['SHOW_ONLY_DELETED'] ?>,
			enableDropdown: <?= (int)$arParams['ENABLE_DROPDOWN'] ?>
		});
	});
</script>
