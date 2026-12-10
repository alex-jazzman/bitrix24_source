<?php
if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true) die();
/** @var bool $isBoardsPage */

use \Bitrix\Main\Localization\Loc;

if ($isBoardsPage)
{
	?>
	<div class="disk-documents-flipchart-empty-block" data-testid="disk-documents-boards-empty-stub">
		<div class="disk-documents-flipchart-empty-icon" aria-hidden="true"></div>
		<h2 class="disk-documents-flipchart-empty-title"><?=Loc::getMessage('DISK_DOCUMENTS_GRID_TILE_EMPTY_FLIPCHART')?></h2>
		<div class="disk-documents-flipchart-emptys-description"><?=Loc::getMessage('DISK_DOCUMENTS_GRID_DESCRIPTION_EMPTY_FLIPCHART')?></div>
	</div>
	<?php
}
else
{
	?>
	<div class="disk-documents-grid-empty-block" data-testid="disk-documents-grid-empty-stub">
		<div class="ui-icon ui-icon-common-info disk-documents-grid-empty-icon" aria-hidden="true"><i></i></div>
		<h2 class="main-grid-empty-block-title"><?=Loc::getMessage('DISK_DOCUMENTS_GRID_STUB_TITLE_MSGVER_1')?></h2>
		<div class="main-grid-empty-block-description"><?=Loc::getMessage('DISK_DOCUMENTS_GRID_STUB_DESCRIPTION')?></div>
	</div>
	<?php
}
