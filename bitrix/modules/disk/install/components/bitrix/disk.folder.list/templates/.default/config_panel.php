<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

/** @var array $configPanel */

use Bitrix\Disk\Internals\Grid\FolderListOptions;
use Bitrix\Main\Localization\Loc;

$componentId = htmlspecialcharsbx($configPanel['componentId']);
$sortingButtonId = "disk-folder-list-sorting-{$componentId}";
$sortingLabelId = "disk-folder-list-sorting-label-{$componentId}";

$isTileMode = $configPanel['viewMode'] === FolderListOptions::VIEW_MODE_TILE;
$viewButtons = [
	[
		'mode' => 'grid',
		'className' => 'disk-folder-list-view-item-lines',
		'label' => Loc::getMessage('DISK_FOLDER_LIST_VIEW_GRID'),
		'url' => $configPanel['urls']['grid'],
		'tileSize' => null,
		'isPressed' => !$isTileMode,
	],
	[
		'mode' => 'tile-m',
		'className' => 'disk-folder-list-view-item-grid',
		'label' => Loc::getMessage('DISK_FOLDER_LIST_VIEW_TILE_M'),
		'url' => $configPanel['urls']['tileM'],
		'tileSize' => FolderListOptions::VIEW_TILE_SIZE_M,
		'isPressed' => $isTileMode && $configPanel['viewSize'] === FolderListOptions::VIEW_TILE_SIZE_M,
	],
	[
		'mode' => 'tile-xl',
		'className' => 'disk-folder-list-view-item-grid-tile',
		'label' => Loc::getMessage('DISK_FOLDER_LIST_VIEW_TILE_XL'),
		'url' => $configPanel['urls']['tileXL'],
		'tileSize' => FolderListOptions::VIEW_TILE_SIZE_XL,
		'isPressed' => $isTileMode && $configPanel['viewSize'] === FolderListOptions::VIEW_TILE_SIZE_XL,
	],
];
?>
<div class="disk-folder-list-config">
	<?php if ($configPanel['trashcanNotice'] !== ''): ?>
		<div class="disk-folder-list-trashcan-info">
			<span class="disk-folder-list-trashcan-info-text"><?= htmlspecialcharsbx($configPanel['trashcanNotice']) ?></span>
		</div>
	<?php endif; ?>
	<div class="disk-folder-list-sorting">
		<span id="<?= $sortingLabelId ?>" hidden><?= htmlspecialcharsbx(Loc::getMessage('DISK_FOLDER_LIST_LABEL_SORT_BY')) ?></span>
		<button
			type="button"
			id="<?= $sortingButtonId ?>"
			class="disk-folder-list-sorting-text"
			data-role="disk-folder-list-sorting"
			data-testid="disk-folder-list-sorting"
			aria-haspopup="menu"
			aria-expanded="false"
			aria-labelledby="<?= $sortingLabelId ?> <?= $sortingButtonId ?>"
		><?= htmlspecialcharsbx($configPanel['sortLabel']) ?></button>
	</div>
	<div
		class="disk-folder-list-view"
		role="group"
		aria-label="<?= htmlspecialcharsbx(Loc::getMessage('DISK_FOLDER_LIST_VIEW_SWITCHER_LABEL')) ?>"
		data-testid="disk-folder-list-view-switcher"
	>
		<?php foreach ($viewButtons as $viewButton): ?>
			<button
				type="button"
				class="disk-folder-list-view-item <?= $viewButton['className'] ?> js-disk-change-view<?= $viewButton['isPressed'] ? ' disk-folder-list-view-item-active' : '' ?>"
				aria-label="<?= htmlspecialcharsbx($viewButton['label']) ?>"
				aria-pressed="<?= $viewButton['isPressed'] ? 'true' : 'false' ?>"
				data-view-mode="<?= $viewButton['mode'] ?>"
				data-view-url="?<?= htmlspecialcharsbx($viewButton['url']) ?>"
				<?php if ($viewButton['tileSize'] !== null): ?>
					data-view-tile-size="<?= htmlspecialcharsbx($viewButton['tileSize']) ?>"
				<?php endif; ?>
				data-testid="disk-folder-list-view-<?= $viewButton['mode'] ?>"
			></button>
		<?php endforeach; ?>
	</div>
</div>
