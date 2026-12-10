<?php
use Bitrix\Main;
use Bitrix\Main\Localization\Loc;
use Bitrix\Main\Web\Uri;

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

$documentRoot = \Bitrix\Main\Application::getDocumentRoot();
$messages = Loc::loadLanguageFile(__FILE__);

CJSCore::Init([
	'clipboard',
	'ui.design-tokens',
	'ui.design-tokens.air',
	'ui.icon-set.outline',
	'ui.viewer',
	'ui.avatar',
	'disk.viewer.actions',
	'disk.viewer.document-item',
	'disk.viewer.board-item',
	'disk.document',
	'disk_information_popups',
	'sidepanel',
	'ui.buttons',
	'ui.system.menu',
	'disk.model.sharing-item',
	'disk.air-message-box',
]);

// A panel of the same file is injected into this document over the card, and both templates
// print the same names: every id of this surface is prefixed with the id of its own root.
$surfaceId = 'disk-detail-card-' . $arResult['FILE']['ID'];

$sortBpLog = false;
if(isset($_GET['log_sort']))
{
	$sortBpLog = true;
}

$bodyClass = $APPLICATION->GetPageProperty('BodyClass');
$APPLICATION->SetPageProperty('BodyClass', ($bodyClass ? $bodyClass.' ' : '').'no-all-paddings no-background');


$jsTemplates = new Main\IO\Directory($documentRoot.$templateFolder.'/js-templates');
/** @var Main\IO\File $jsTemplate */
foreach ($jsTemplates->getChildren() as $jsTemplate)
{
	include($jsTemplate->getPath());
}
?>

<div class="disk-detail" id="<?= $surfaceId ?>" data-testid="disk-detail-card">
	<div class="disk-detail-content">

		<div class="disk-detail-file">
			<div class="disk-detail-preview disk-detail-preview-with-border">
				<? if($arResult['FILE']['IS_IMAGE']) { ?>
					<div class="disk-detail-preview-image" data-role="disk-detail-preview-image">
						<a class="disk-detail-preview-link" data-testid="disk-detail-preview-link" href="<?= $arResult['FILE']['SHOW_FILE_URL'] ?>" target="_blank"><img src="<?= $arResult['FILE']['SHOW_PREVIEW_URL'] ?>" alt="<?= htmlspecialcharsbx($arResult['FILE']['NAME']) ?>" title="<?= htmlspecialcharsbx($arResult['FILE']['NAME']) ?>"></a>
					</div>
				<?  } elseif($arResult['FILE']['SHOW_PREVIEW_IMAGE_URL']) { ?>
					<div class="bx-shared-preview-document-image <?= $arResult['FILE']['ICON_CLASS'] ?>" style="position: relative">
						<img src="<?=$arResult['FILE']['SHOW_PREVIEW_IMAGE_URL'];?>" alt="<?= htmlspecialcharsbx($arResult['FILE']['NAME']) ?>" title="<?= htmlspecialcharsbx($arResult['FILE']['NAME']) ?>">
						<div class="bx-file-icon-label"></div>
					</div>
				<?  } elseif($arResult['FILE']['IS_VIDEO']) { ?>
					<?= $arResult['FILE']['VIEWER'] ?>
				<?  } else { ?>
					<div class="bx-file-icon-container-big <?= $arResult['FILE']['ICON_CLASS'] ?>">
						<div class="bx-file-icon-cover">
							<div class="bx-file-icon-corner"></div>
							<div class="bx-file-icon-corner-fix"></div>
							<div class="bx-file-icon-images"></div>
						</div>
						<div class="bx-file-icon-label"></div>
						<? if($arResult['FILE']['LOCK']['IS_LOCKED']){ ?>
							<div id="lock-anchor-created-<?= $component->getComponentId() ?>" class="disk-locked-document-block-icon-big js-disk-locked-document-tooltip" role="img" aria-label="<?= Loc::getMessage('DISK_FILE_VIEW_FILE_STATE_LOCKED') ?>"></div>
						<? } ?>
					</div>
				<?  } ?>
			</div>

			<script>
				BX.ready(
					function()
					{
						var filePreviewBlock = document.querySelector('[data-role="disk-detail-preview-image"]');
						var filePreviewBlockParent;

						if(BX.type.isDomNode(filePreviewBlock))
						{
							filePreviewBlockParent = filePreviewBlock.parentNode;
							filePreviewBlock.offsetWidth <= filePreviewBlockParent.offsetWidth - 25 ?
								filePreviewBlockParent.classList.add('disk-detail-preview-with-border') :
								filePreviewBlockParent.classList.remove('disk-detail-preview-with-border')
						}
					}
				)
			</script>
			<div class="disk-detail-file-info" data-testid="disk-detail-file-info">
				<h1 class="disk-detail-file-name" data-testid="disk-detail-file-name"><?= htmlspecialcharsbx($arResult['FILE']['NAME']) ?></h1>
				<table class="disk-detail-table" data-testid="disk-detail-file-params">
					<tr>
						<th class="disk-detail-table-param" scope="row"><?= Loc::getMessage('DISK_FILE_VIEW_FILE_SIZE') ?>:</th>
						<td class="disk-detail-table-value"><?= CFile::formatSize($arResult['FILE']['SIZE']) ?></td>
					</tr>
					<tr>
						<th class="disk-detail-table-param" scope="row"><?= Loc::getMessage('DISK_FILE_VIEW_FILE_UPDATE_TIME') ?>:</th>
						<td class="disk-detail-table-value"><?= $arResult['FILE']['UPDATE_TIME'] ?></td>
					</tr>
					<? if(!empty($arResult['EXTERNAL_LINK']['ID'])): ?>
					<tr>
						<th class="disk-detail-table-param" scope="row"><?= Loc::getMessage('DISK_FILE_VIEW_FILE_DOWNLOAD_COUNT_BY_EXT_LINK') ?>:</th>
						<td class="disk-detail-table-value"><?= $arResult['EXTERNAL_LINK']['DOWNLOAD_COUNT'] ?></td>
					</tr>
					<? endif; ?>
					<? if($arResult['FILE']['IS_DELETED'])
					{
						?>
						<tr>
							<th class="disk-detail-table-param" scope="row">
								<?= Loc::getMessage('DISK_FILE_VIEW_FILE_DELETE_TIME') ?>:
							</th>
							<td class="disk-detail-table-value">
								<?= $arResult['FILE']['DELETE_TIME'] ?>
							</td>
						</tr>
						<?
					}
					?>
				</table>

				<div class="disk-detail-sidebar-owner-title"><?= Loc::getMessage('DISK_FILE_VIEW_FILE_OWNER') ?>:</div>
				<div class="disk-detail-sidebar-owner">
					<?= $arResult['FILE']['CREATE_USER']['AVA_HTML'] ?>
					<div class="disk-detail-sidebar-owner-name">
						<a class="disk-detail-sidebar-owner-link" data-testid="disk-detail-file-owner-link" target="_top" href="<?= $arResult['FILE']['CREATE_USER']['LINK'] ?>"><?= htmlspecialcharsbx($arResult['FILE']['CREATE_USER']['NAME']) ?></a>
						<div class="disk-detail-sidebar-owner-position"><?= htmlspecialcharsbx($arResult['FILE']['CREATE_USER']['WORK_POSITION']) ?></div>
					</div>
				</div>
			</div>
		</div>

		<? if(!empty($arResult['USE_IN_ENTITIES'])){?>
		<div class="disk-file-info" data-testid="disk-detail-usage">
			<div class="disk-file-info-title"><?= Loc::getMessage('DISK_FILE_VIEW_USAGE') ?></div>
			<? foreach($arResult['ENTITIES'] as $entity){?>
				<div class="disk-file-info-item">
					<div class="disk-file-info-item-title">
					<?
						if(!empty($entity['DETAIL_URL']))
						{
							echo "<a class=\"disk-file-info-item-link\" data-testid=\"disk-detail-usage-link\" target='_blank' href=\"{$entity['DETAIL_URL']}\">" . htmlspecialcharsbx($entity['TITLE']) . "</a>";
						}
						elseif(!empty($entity['JS_OPEN_DETAIL']))
						{
							echo "<a class=\"disk-file-info-item-link\" data-testid=\"disk-detail-usage-link\" href=\"javascript:{$entity['JS_OPEN_DETAIL']}\">" . htmlspecialcharsbx($entity['TITLE']) . "</a>";
						}
						else
						{
							echo htmlspecialcharsbx($entity['TITLE']);
						}
					?>
					</div>
					<div class="disk-file-info-item-title"><?= htmlspecialcharsbx($entity['DESCRIPTION']) ?></div>
					<div class="disk-file-info-users">
						<div class="disk-file-info-users-title"><?= Loc::getMessage('DISK_FILE_VIEW_ENTITY_MEMBERS') ?></div>
						<? foreach($entity['MEMBERS'] as $member){?>
						<div class="disk-file-info-user">
							<div class="disk-file-info-user-avatar" <?= (!empty($member['AVATAR_SRC'])? "style=\"background-image: url('" . Uri::urnEncode($member['AVATAR_SRC']) . "');\"" : '') ?>></div>
							<? if(empty($member['LINK'])) {?>
							<div class="disk-file-info-user-name"><?= htmlspecialcharsbx($member['NAME']) ?></div>
							<? } else { ?>
							<a class="disk-file-info-user-name" target="_top" href="<?= $member['LINK'] ?>"><?= htmlspecialcharsbx($member['NAME']) ?></a>
							<? } ?>
						</div>
						<? } ?>
					</div>
				</div>
			<? }?>
		</div>
		<? } else { ?>
			<div class="disk-file-info" data-testid="disk-detail-usage">
				<div class="disk-file-info-title"><?= Loc::getMessage('DISK_FILE_VIEW_USAGE') ?></div>
				<div class="disk-file-info-item">
					<span class="disk-file-info-item-not-used"><?= Loc::getMessage('DISK_FILE_VIEW_NOT_USED_1') ?></span>
				</div>
			</div>
		<? } ?>
	</div>
	<div class="disk-detail-sidebar">

		<div class="disk-detail-sidebar-section">
			<div class="disk-detail-sidebar-editor" data-testid="disk-detail-editor-row">
				<? if ($arResult['FILE']['IS_DELETED'] && $arResult['CAN_RESTORE'])
				{
					?>
					<button type="button" class="disk-detail-sidebar-editor-item disk-detail-sidebar-editor-item-restore" data-testid="disk-detail-editor-restore">
						<span class="ui-icon-set --o-undo" aria-hidden="true"></span>
						<?= Loc::getMessage('DISK_FILE_VIEW_FILE_RESTORE') ?>
					</button>
					<?
				}
				?>
				<button type="button" class="disk-detail-sidebar-editor-item disk-detail-sidebar-editor-item-show" id="bx-disk-filepage-filename" data-testid="disk-detail-editor-show" <?= $arResult['FILE']['VIEWER_ATTRIBUTES'] ?>><span class="ui-icon-set --o-observer" aria-hidden="true"></span><?= Loc::getMessage("DISK_FILE_VIEW_FILE_RUN_VIEWER") ?></button>
				<? if (!$arResult['FILE']['IS_DELETED'] && !empty($arResult['CAN_UPDATE']) && (!$arResult['FILE']['LOCK']['IS_LOCKED'] || $arResult['FILE']['LOCK']['IS_LOCKED_BY_SELF']) && $arResult['FILE']['IS_EDITABLE'])
				{
					?><a class="disk-detail-sidebar-editor-item disk-detail-sidebar-editor-item-edit" data-testid="disk-detail-editor-edit" href="#edit" onclick="top.BX.UI.Viewer.Instance.runActionByNode(BX('bx-disk-filepage-filename'), 'edit', {
							modalWindow: BX.Disk.openBlankDocumentPopup()
						}); event.preventDefault(); return false;"><span class="ui-icon-set --edit-m" aria-hidden="true"></span><?= Loc::getMessage('DISK_FILE_VIEW_FILE_EDIT') ?></a><?
				}?>
				<? if ($arResult['CAN_DOWNLOAD'])
				{
					?><a class="disk-detail-sidebar-editor-item disk-detail-sidebar-editor-item-download" data-testid="disk-detail-editor-download" href="<?= $arResult['FILE']['DOWNLOAD_URL'] ?>"><span class="ui-icon-set --o-download" aria-hidden="true"></span><?= Loc::getMessage('DISK_FILE_VIEW_FILE_DOWNLOAD') ?></a><?
				}?>
				<? if (!$arResult['FILE']['IS_DELETED'] && !empty($arResult['CAN_UPDATE']) && (!$arResult['FILE']['LOCK']['IS_LOCKED'] || $arResult['FILE']['LOCK']['IS_LOCKED_BY_SELF']))
				{
					?>
					<a id="bx-disk-file-upload-btn" class="disk-detail-sidebar-editor-item disk-detail-sidebar-editor-item-update" data-testid="disk-detail-editor-update" href="javascript:void(0);">
						<span class="ui-icon-set --o-upload" aria-hidden="true"></span>
						<?= Loc::getMessage('DISK_FILE_VIEW_FILE_UPLOAD_VERSION') ?>
					</a>
					<?
				}
				?>
				<button type="button" class="disk-detail-sidebar-editor-item disk-detail-sidebar-editor-item-history" data-testid="disk-detail-editor-history">
					<span class="ui-icon-set --o-clock-back" aria-hidden="true"></span>
					<?= Loc::getMessage('DISK_FILE_VIEW_FILE_GO_TO_HISTORY') ?>
				</button>
				<? if ($arResult['FILE']['IS_LINK'] && !$arResult['FILE']['IS_DELETED'])
				{
					// A connected file is detached from the drive of the user, as in the folder list.
					if (!empty($arResult['CAN_MARK_DELETED']))
					{
						?>
						<button type="button" class="disk-detail-sidebar-editor-item disk-detail-sidebar-editor-item-detach" data-testid="disk-detail-editor-detach">
							<span class="ui-icon-set --o-unlink" aria-hidden="true"></span>
							<?= Loc::getMessage('DISK_FILE_VIEW_DETACH') ?>
						</button>
						<?
					}
				}
				elseif (!empty($arResult['CAN_DELETE']))
				{
					?>
					<button type="button" class="disk-detail-sidebar-editor-item disk-detail-sidebar-editor-item-remove" data-testid="disk-detail-editor-remove">
						<span class="ui-icon-set --o-trashcan" aria-hidden="true"></span>
						<?= Loc::getMessage('DISK_FILE_VIEW_DELETE') ?>
					</button>
					<?
				}
				?>
				<? if ($arResult['SHOW_USER_FIELDS'] || $arParams['STATUS_BIZPROC'])
				{
					?>
					<button type="button" class="disk-detail-sidebar-link-more js-disk-file-more-actions" data-testid="disk-detail-more-actions" aria-haspopup="menu" aria-expanded="false"><?= Loc::getMessage('DISK_FILE_VIEW_FILE_MORE_ACTIONS') ?></button>
					<?
				}
				?>
			</div>
		</div>

		<?php if(!$arResult['FILE']['IS_DELETED']){ ?>
		<div class="disk-detail-sidebar-section">
			<div class="disk-detail-sidebar-public-link" data-testid="disk-detail-internal-link">
				<div class="disk-detail-sidebar-public-link-copy-link" id="<?= $surfaceId ?>-internal-link-copy" data-entity="internal-link-copy" data-testid="disk-detail-copy-internal-link" role="button" tabindex="0" title="<?= Loc::getMessage('DISK_FILE_VIEW_INTERNAL_LINK_COPY_HINT') ?>"><span class="ui-icon-set --o-copy" aria-hidden="true"></span><?= Loc::getMessage('DISK_FILE_VIEW_INTERNAL_LINK') ?></div>
				<input class="bx-disk-sidebar-shared-inner-link-input" type="text" value="<?= $arResult['FILE']['SHOW_FILE_ABSOLUTE_URL'] ?>" id="<?= $surfaceId ?>-internal-link-input" data-entity="internal-link-input" data-testid="disk-detail-internal-link-input" aria-labelledby="<?= $surfaceId ?>-internal-link-copy" tabindex="-1">
			</div>
			<div data-entity="external-link-place"></div>
		</div>
		<?php } ?>

		<? if(!$arResult['FILE']['IS_DELETED'])
		{
			?>
			<div class="disk-detail-sidebar-section">
				<div class="disk-detail-sidebar-user-access-title disk-detail-sidebar-owner-title-double">
					<div class="disk-detail-sidebar-user-access-title-text"><?= Loc::getMessage('DISK_FILE_VIEW_TAB_SHARING') ?>:</div>
					<?php if($arResult['CAN_SHARE'] && $arResult['CAN_CHANGE_RIGHTS']) { ?>
					<div class="disk-detail-sidebar-user-access-title-add js-disk-file-add-sharing" id="<?= $surfaceId ?>-add-sharing" data-testid="disk-detail-sharing-add" role="button" tabindex="0" aria-haspopup="dialog"><?= Loc::getMessage('DISK_FILE_ADD_SHARING') ?></div>
					<?php } ?>
				</div>
				<div class="disk-detail-sidebar-user-access-section" data-testid="disk-detail-sharing-section"></div>
			</div>
			<?
		}
		?>
		<? if($arResult['SHOW_USER_FIELDS'])
		{
			?>
			<div class="disk-detail-sidebar-section">
				<div class="disk-detail-sidebar-user-access-title">
					<div class="disk-detail-sidebar-user-access-title-text"><?= Loc::getMessage('DISK_FILE_VIEW_TAB_USER_FIELDS') ?>:</div>
					<?php if($arResult['CAN_UPDATE']) { ?>
					<div class="disk-detail-sidebar-user-access-title-add js-disk-edit-uf" data-testid="disk-detail-uf-edit" role="button" tabindex="0"><?= Loc::getMessage('DISK_FILE_VIEW_LINK_EDIT_USER_FIELDS_SIDEBAR') ?></div>
					<?php } ?>
				</div>
				<?php include 'uf_sidebar.php'; ?>
			</div>
			<?
		}
		?>
	</div>
</div>

<?php if ($arParams['STATUS_BIZPROC'] && isset($arResult['WORKFLOW_TEMPLATES'])) { ?>
<div style="display:none;">
	<form id="parametersFormBp">
	<div id="divStartBizProc" class="bx-disk-form-bizproc-start-div">
		<table class="bx-disk-form-bizproc-start-table">
			<col class="bx-disk-col-table-left">
			<col class="bx-disk-col-table-right">
			<?php if ($arResult['BIZPROC_PARAMETERS']) { ?>
				<tr>
					<td class="bx-disk-form-bizproc-start-td-title" colspan="2">
						<?= Loc::getMessage('DISK_FILE_VIEW_BIZPROC_LABEL_START') ?>
					</td>
				</tr>
				<tr id="errorTr">
					<td id="errorTd" class="bx-disk-form-bizproc-start-td-error" colspan="2"></td>
				</tr>
				<?php }
				foreach ($arResult['WORKFLOW_TEMPLATES'] as $workflowTemplate)
				{
					if (!empty($workflowTemplate['PARAMETERS'])) { ?>
						<tr>
							<td class="bx-disk-form-bizproc-start-td-name-bizproc" colspan="2">
								<?= htmlspecialcharsbx($workflowTemplate['NAME']) ?>
								<input type="hidden" value="1" name="checkBp" />
								<input type="hidden" value="edit" name="autoExecute" />
							</td>
						</tr>
						<?php CBPDocument::StartWorkflowParametersShow(
							$workflowTemplate['ID'],
							$workflowTemplate['PARAMETERS'],
							'formAutoloadBizProc',
							false
						);
					} else { ?>
						<tr>
							<td class="bx-disk-form-bizproc-start-td-name-bizproc" colspan="2">
								<input type="hidden" value="1" name="checkBp" />
								<input type="hidden" value="edit" name="autoExecute" />
							</td>
						</tr>
					<?php }
				}
			?>
		</table>
	</div>
	</form>
</div>
<?php } ?>
<?
$APPLICATION->IncludeComponent(
	'bitrix:disk.file.upload',
	'',
	array(
		'STORAGE' => $arResult['STORAGE'],
		'FILE_ID' => $arResult['FILE']['ID'],
		'CID' => 'FolderList',
		'INPUT_CONTAINER' => 'BX("bx-disk-file-upload-btn")',
		'DROP_ZONE' => 'BX("bx-disk-file-upload-btn")'
	),
	$component,
	array("HIDE_ICONS" => "Y")
);?>
<script>
(function () {
// The card is opened in a slider over the current page, so a second panel can be in the same
// document: the mounting points of this card are looked up inside its own root, not across the
// document. The root is found by an id of its own, because an injected surface has its inline
// script evaluated from <head> and cannot reach itself through document.currentScript. The id
// names the surface and the file - getComponentId() is a constant of this component and tells
// nothing apart - so it also names the layers this shell puts into the body.
var surfaceId = '<?= $surfaceId ?>';
var shell = document.getElementById(surfaceId) || document;

BX(function () {
	BX.Disk['FileViewClass_<?= $component->getComponentId() ?>'] = new BX.Disk.FileViewClass({
		componentName: '<?= $this->getComponent()->getName() ?>',
		surfaceId: surfaceId,
		// the dialog of recipients caches its instances by id, and a panel of the same file is
		// injected into this document over the card: the id of the surface tells the two apart
		selectorDialogId: surfaceId + '-sharing-selector',
		object: {
			id: <?= $arResult['FILE']['ID'] ?>,
			uniqueCode: '<?= CUtil::JSEscape($arResult['FILE']['UNIQUE_CODE']) ?>',
			uls: '<?= CUtil::JSEscape($arResult['FILE']['ULS'] ?? '') ?>',
			name: '<?= CUtil::JSEscape($arResult['FILE']['NAME']) ?>',
			isDeleted: <?= $arResult['FILE']['IS_DELETED']? 'true' : 'false' ?>,
			isHistoryBlocked: <?= $arResult['HISTORY_BLOCKED_BY_FEATURE']? 'true' : 'false' ?>,
			hasUf: <?= $arResult['SHOW_USER_FIELDS']? 'true' : 'false' ?>,
			hasBp: <?= $arParams['STATUS_BIZPROC']? 'true' : 'false' ?>
		},
		isViewByUnifiedLink: <?= Main\Web\Json::encode($arResult['IS_VIEW_BY_UNIFIED_LINK']) ?>,
		canDelete: <?= $arResult['CAN_DELETE']? 'true' : 'false' ?>,
		urls: {
			trashcanList: '<?= CUtil::JSUrlEscape($arResult['PATH_TO_TRASHCAN_LIST']) ?>',
			fileHistory: '<?= CUtil::JSUrlEscape($arResult['PATH_TO_FILE_HISTORY']) ?>',
			fileShowBp: '?action=showBp',
			fileShowUf: '?action=showUserField',
			fileEditUf: '?action=editUserField'
		},
		layout: {
			sidebarUfValuesSection: BX(shell.querySelector('.disk-detail-sidebar-user-custom-field')),
			editUf: BX(shell.querySelector('.js-disk-edit-uf')),
			moreActionsButton: BX(shell.querySelector('.js-disk-file-more-actions')),
			restoreButton: BX(shell.querySelector('.disk-detail-sidebar-editor-item-restore')),
			historyButton: BX(shell.querySelector('.disk-detail-sidebar-editor-item-history')),
			deleteButton: BX(shell.querySelector('.disk-detail-sidebar-editor-item-remove')),
			detachButton: BX(shell.querySelector('.disk-detail-sidebar-editor-item-detach')),
			addSharingButton: BX(shell.querySelector('.js-disk-file-add-sharing')),
			externalLink: BX(shell.querySelector('[data-entity="external-link-place"]')),
			copyInternalLinkButton: BX(shell.querySelector('[data-entity="internal-link-copy"]')),
			internalLinkInput: BX(shell.querySelector('[data-entity="internal-link-input"]')),
			sharingSection: BX(shell.querySelector('.disk-detail-sidebar-user-access-section'))
		},
		externalLinkInfo: {
			id: <?= $arResult['EXTERNAL_LINK']['ID'] ?? 'null' ?>,
			objectId: <?= (int)($arResult['EXTERNAL_LINK']['OBJECT_ID'] ?? $arResult['FILE']['ID']) ?>,
			supportsSharingAccessPopup: <?= $arResult['EXTERNAL_LINK']['SUPPORTS_SHARING_ACCESS_POPUP']? 'true' : 'false'?>,
			<? if (isset($arResult['EXTERNAL_LINK']['ID'])) { ?>
				link: '<?= CUtil::JSEscape($arResult['EXTERNAL_LINK']['LINK'])?>',
				hasPassword: <?= $arResult['EXTERNAL_LINK']['HAS_PASSWORD']? 'true' : 'false'?>,
				canEditSettings: <?= $arResult['EXTERNAL_LINK']['CAN_EDIT_SETTINGS'] ? 'true' : 'false' ?>,
				availableEdit: <?= $arResult['EXTERNAL_LINK']['AVAILABLE_EDIT']? 'true' : 'false'?>,
				canEditDocument: <?= $arResult['EXTERNAL_LINK']['CAN_EDIT_DOCUMENT'] === null? 'null' : ($arResult['EXTERNAL_LINK']['CAN_EDIT_DOCUMENT']? 'true' : 'false')?>,
				isBoard: <?= $arResult['EXTERNAL_LINK']['IS_BOARD']? 'true' : 'false'?>,
				hasDeathTime: <?= $arResult['EXTERNAL_LINK']['HAS_DEATH_TIME']? 'true' : 'false'?>,
				deathTimeTimestamp: <?= $arResult['EXTERNAL_LINK']['DEATH_TIME_TIMESTAMP']?: 'null'?>,
				<? if ($arResult['EXTERNAL_LINK']['DEATH_TIME']) { ?>
				deathTime: '<?= CUtil::JSEscape($arResult['EXTERNAL_LINK']['DEATH_TIME']) ?>'
				<? } ?>
			<? } ?>
		},
		uf: {
			editButton: BX('bx-disk-link-edit-uf-values'),
			contentContainer: BX('bx-disk-file-uf-props-content')
		}
	});

	if('<?= $sortBpLog ?>')
	{
		BX.Disk['FileViewClass_<?= $component->getComponentId() ?>'].fixUrlForSort();
	}
});

BX.message(<?=Main\Web\Json::encode($messages)?>);
})();
</script>
<?
global $USER;
if(
	\Bitrix\Disk\Integration\Bitrix24Manager::isEnabled()
)
{
	?>
	<div id="bx-bitrix24-business-tools-info" style="display: none; width: 600px; margin: 9px;">
		<? $APPLICATION->IncludeComponent('bitrix:bitrix24.business.tools.info', '', array()); ?>
	</div>

	<script>
	BX.message({
		disk_restriction: <?= (!\Bitrix\Disk\Integration\Bitrix24Manager::checkAccessEnabled('disk', $USER->getId())? 'true' : 'false') ?>
	});
	</script>

<?
}
