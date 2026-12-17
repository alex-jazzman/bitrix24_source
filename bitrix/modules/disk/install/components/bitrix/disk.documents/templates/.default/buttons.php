<?php
if(!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED!==true) die();
/** @var array $arParams */
/** @var array $arResult */
/** @global CMain $APPLICATION */
/** @var CBitrixComponent $component */
/** @var CBitrixComponentTemplate $this */
use Bitrix\Disk\Internal\Ui\FilesTerminology;
use \Bitrix\Main\Localization\Loc;
use Bitrix\Main\Web\Json;
use \Bitrix\UI;
use \Bitrix\Disk;

$isBitrix24Template = (SITE_TEMPLATE_ID === 'bitrix24');
$isBitrix24Template && $this->setViewTarget('below_pagetitle');
$analytics = $arResult['ANALYTICS'] ?? [];
$analytics['p2'] = 'special_button';
$analytics = htmlspecialcharsbx(CUtil::JSEscape(Json::encode($analytics)));

if(!isset($arResult['HIDE_BUTTONS']) || !$arResult['HIDE_BUTTONS']) {
?>
<div class="disk-documents-control-panel-wrapper">
<div class="disk-documents-control-panel" id="disk-documents-control-panel" data-testid="disk-documents-create-panel">
	<?php // the group classes predate their labels: -panel-open holds "create", -panel-create holds "open" ?>
	<div class="disk-documents-control-panel-open" role="group" aria-labelledby="disk-documents-control-panel-open-label">
		<div class="disk-documents-control-panel-label">
			<div class="disk-documents-control-panel-label-item" id="disk-documents-control-panel-open-label"><?=Loc::getMessage('DISK_DOCUMENTS_TOOLBAR_CREATE')?></div>
		</div>
		<div class="disk-documents-control-panel-card-box">
			<button type="button" class="disk-documents-control-panel-card disk-documents-control-panel-card--doc" data-testid="disk-documents-create-doc-btn" onclick="BX.Disk.Documents.Toolbar.createDocx(null, this, null, '<?= $analytics ?>');">
				<span class="disk-documents-control-panel-card-icon" aria-hidden="true"></span>
				<span class="disk-documents-control-panel-card-btn" aria-hidden="true"></span>
				<span class="disk-documents-control-panel-card-name"><?=Loc::getMessage('DISK_DOCUMENTS_TOOLBAR_CREATE_DOC')?></span>
			</button>
		</div>
		<div class="disk-documents-control-panel-card-box">
			<button type="button" class="disk-documents-control-panel-card disk-documents-control-panel-card--xls" data-testid="disk-documents-create-xls-btn" onclick="BX.Disk.Documents.Toolbar.createXlsx(null, this, null, '<?= $analytics ?>');">
				<span class="disk-documents-control-panel-card-icon" aria-hidden="true"></span>
				<span class="disk-documents-control-panel-card-btn" aria-hidden="true"></span>
				<span class="disk-documents-control-panel-card-name"><?=Loc::getMessage('DISK_DOCUMENTS_TOOLBAR_CREATE_XLS')?></span>
			</button>
		</div>
		<div class="disk-documents-control-panel-card-box">
			<button type="button" class="disk-documents-control-panel-card disk-documents-control-panel-card--ppt" data-testid="disk-documents-create-ppt-btn" onclick="BX.Disk.Documents.Toolbar.createPptx(null, this, null, '<?= $analytics ?>');">
				<span class="disk-documents-control-panel-card-icon" aria-hidden="true"></span>
				<span class="disk-documents-control-panel-card-btn" aria-hidden="true"></span>
				<span class="disk-documents-control-panel-card-name"><?=Loc::getMessage('DISK_DOCUMENTS_TOOLBAR_CREATE_PPT')?></span>
			</button>
		</div>
		<?php
		if (\Bitrix\Main\Config\Option::get('disk', 'boards_enabled', 'N') === 'Y')
		{
			?>
			<div class="disk-documents-control-panel-card-box">
				<button type="button" class="disk-documents-control-panel-card disk-documents-control-panel-card--board" data-testid="disk-documents-create-board-btn" onclick="BX.Disk.Documents.Toolbar.createBoard('docs_page');">
					<span class="disk-documents-control-panel-card-icon" aria-hidden="true"></span>
					<span class="disk-documents-control-panel-card-btn" aria-hidden="true"></span>
					<span class="disk-documents-control-panel-card-name"><?=Loc::getMessage('DISK_DOCUMENTS_TOOLBAR_CREATE_BOARD')?></span>
				</button>
			</div>
			<?php
		}
		?>
	</div>
	<div class="disk-documents-control-panel-create" role="group" aria-labelledby="disk-documents-control-panel-create-label">
		<div class="disk-documents-control-panel-label">
			<div class="disk-documents-control-panel-label-item" id="disk-documents-control-panel-create-label"><?=Loc::getMessage('DISK_DOCUMENTS_TOOLBAR_OPEN')?></div>
		</div>
<?
if ($arResult['STORAGE'])
{
	?>
		<?php // the upload overlay of disk.file.upload lands in the box, next to the button, never inside it ?>
		<div class="disk-documents-control-panel-card-box disk-documents-control-panel-card-box--upload" data-testid="disk-documents-upload-local-box" onmouseenter="BX.Disk.Documents.Toolbar.openLocalUpload(this, false);">
			<button type="button" class="disk-documents-control-panel-card disk-documents-control-panel-card-icon--docs" data-testid="disk-documents-upload-local-btn" onclick="BX.Disk.Documents.Toolbar.openLocalUpload(this.parentNode, true);">
				<span class="disk-documents-control-panel-card-icon" aria-hidden="true"></span>
				<span class="disk-documents-control-panel-card-btn" aria-hidden="true"></span>
				<span class="disk-documents-control-panel-card-name"><?=Loc::getMessage('DISK_DOCUMENTS_TOOLBAR_OPEN_LOCAL')?></span>
			</button>
		</div>
	<?
	$APPLICATION->IncludeComponent(
		'bitrix:disk.file.upload',
		'',
		array(
			'STORAGE' => $arResult['STORAGE'],
			'FOLDER' => $arResult['STORAGE']->getRootObject(),
			'CID' => 'DiskDocuments'
		),
		$component,
		array("HIDE_ICONS" => "Y")
	);
}
?>
		<div class="disk-documents-control-panel-card-box disk-documents-control-panel-card-box--inactive">
			<div class="disk-documents-control-panel-card disk-documents-control-panel-card-icon--desktop">
				<div class="disk-documents-control-panel-card-icon" aria-hidden="true"></div>
				<div class="disk-documents-control-panel-card-btn" aria-hidden="true"></div>
				<div class="disk-documents-control-panel-card-name"><?=FilesTerminology::getMessage('DISK_DOCUMENTS_TOOLBAR_OPEN_DISK')?></div>
			</div>
		</div>
		<div class="disk-documents-control-panel-card-box disk-documents-control-panel-card-box--inactive">
			<div class="disk-documents-control-panel-card disk-documents-control-panel-card-icon--google-docs">
				<div class="disk-documents-control-panel-card-icon" aria-hidden="true"></div>
				<div class="disk-documents-control-panel-card-btn" aria-hidden="true"></div>
				<div class="disk-documents-control-panel-card-name"><?=Loc::getMessage('DISK_DOCUMENTS_TOOLBAR_OPEN_GOOGLE_DOCS')?></div>
			</div>
		</div>
		<div class="disk-documents-control-panel-card-box disk-documents-control-panel-card-box--inactive">
			<div class="disk-documents-control-panel-card disk-documents-control-panel-card-icon--dropbox">
				<div class="disk-documents-control-panel-card-icon" aria-hidden="true"></div>
				<div class="disk-documents-control-panel-card-btn" aria-hidden="true"></div>
				<div class="disk-documents-control-panel-card-name"><?=Loc::getMessage('DISK_DOCUMENTS_TOOLBAR_OPEN_DROPBOX')?></div>
			</div>
		</div>
		<div class="disk-documents-control-panel-card-box disk-documents-control-panel-card-box--inactive">
			<div class="disk-documents-control-panel-card disk-documents-control-panel-card-icon--office365">
				<div class="disk-documents-control-panel-card-icon" aria-hidden="true"></div>
				<div class="disk-documents-control-panel-card-btn" aria-hidden="true"></div>
				<div class="disk-documents-control-panel-card-name"><?=Loc::getMessage('DISK_DOCUMENTS_TOOLBAR_OPEN_OFFICE_365')?></div>
			</div>
		</div>
	</div>
</div>
</div>
<?
}
$isBitrix24Template && $this->endViewTarget();
