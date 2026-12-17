<?php
if(!defined("B_PROLOG_INCLUDED") || B_PROLOG_INCLUDED!==true)die();

use Bitrix\Main\Page\Asset;
use Bitrix\Main\Web\Json;

Asset::getInstance()->addJs($this->GetFolder().'/drag_and_drop.js');
CUtil::InitJSCore(array("amcharts", "amcharts_funnel", "amcharts_serial"));

\Bitrix\Main\UI\Extension::load([
	"popup",
	'intranet.old-interface.intranet-common',
	'crm.stage.color',
	'ui.notification',
]);
Asset::getInstance()->addJs($this->GetFolder().'/stage-editor-integration.js');

global $APPLICATION;
$APPLICATION->SetAdditionalCSS('/bitrix/themes/.default/crm-entity-show.css');

if($arResult['ENABLE_CONTROL_PANEL'])
{
	$APPLICATION->IncludeComponent(
		'bitrix:crm.control_panel',
		'',
		array(
			'ID' => 'CONFIG',
			'ACTIVE_ITEM_ID' => '',
			'PATH_TO_COMPANY_LIST' => isset($arParams['PATH_TO_COMPANY_LIST']) ? $arParams['PATH_TO_COMPANY_LIST'] : '',
			'PATH_TO_COMPANY_EDIT' => isset($arParams['PATH_TO_COMPANY_EDIT']) ? $arParams['PATH_TO_COMPANY_EDIT'] : '',
			'PATH_TO_CONTACT_LIST' => isset($arParams['PATH_TO_CONTACT_LIST']) ? $arParams['PATH_TO_CONTACT_LIST'] : '',
			'PATH_TO_CONTACT_EDIT' => isset($arParams['PATH_TO_CONTACT_EDIT']) ? $arParams['PATH_TO_CONTACT_EDIT'] : '',
			'PATH_TO_DEAL_LIST' => isset($arParams['PATH_TO_DEAL_LIST']) ? $arParams['PATH_TO_DEAL_LIST'] : '',
			'PATH_TO_DEAL_EDIT' => isset($arParams['PATH_TO_DEAL_EDIT']) ? $arParams['PATH_TO_DEAL_EDIT'] : '',
			'PATH_TO_LEAD_LIST' => isset($arParams['PATH_TO_LEAD_LIST']) ? $arParams['PATH_TO_LEAD_LIST'] : '',
			'PATH_TO_LEAD_EDIT' => isset($arParams['PATH_TO_LEAD_EDIT']) ? $arParams['PATH_TO_LEAD_EDIT'] : '',
			'PATH_TO_QUOTE_LIST' => isset($arResult['PATH_TO_QUOTE_LIST']) ? $arResult['PATH_TO_QUOTE_LIST'] : '',
			'PATH_TO_QUOTE_EDIT' => isset($arResult['PATH_TO_QUOTE_EDIT']) ? $arResult['PATH_TO_QUOTE_EDIT'] : '',
			'PATH_TO_INVOICE_LIST' => isset($arResult['PATH_TO_INVOICE_LIST']) ? $arResult['PATH_TO_INVOICE_LIST'] : '',
			'PATH_TO_INVOICE_EDIT' => isset($arResult['PATH_TO_INVOICE_EDIT']) ? $arResult['PATH_TO_INVOICE_EDIT'] : '',
			'PATH_TO_REPORT_LIST' => isset($arParams['PATH_TO_REPORT_LIST']) ? $arParams['PATH_TO_REPORT_LIST'] : '',
			'PATH_TO_DEAL_FUNNEL' => isset($arParams['PATH_TO_DEAL_FUNNEL']) ? $arParams['PATH_TO_DEAL_FUNNEL'] : '',
			'PATH_TO_EVENT_LIST' => isset($arParams['PATH_TO_EVENT_LIST']) ? $arParams['PATH_TO_EVENT_LIST'] : '',
			'PATH_TO_PRODUCT_LIST' => isset($arParams['PATH_TO_PRODUCT_LIST']) ? $arParams['PATH_TO_PRODUCT_LIST'] : ''
		),
		$component
	);
}

if($arResult['NEED_FOR_FIX_STATUSES']): ?>
	<div id="fixStatusesMsg" class="crm-view-message">
		<?=GetMessage('CRM_STATUS_FIX_STATUSES', array('#ID#' => 'fixStatusesLink', '#URL#' => '#'))?>
	</div>
<? endif;
$tabActive = 'status_tab_active';
$jsClass = 'CrmConfigStatusClass_'.$arResult['RAND_STRING'];
$instanceId = $arResult['RAND_STRING'];
$seedJson = Json::encode($arResult['CONFIG_STATUS_SEED']);

$initialFields = $arResult['INITIAL_FIELDS'];
$extraFields = $arResult['EXTRA_FIELDS'];
$finalFields = $arResult['FINAL_FIELDS'];
$extraFinalFields = $arResult['EXTRA_FINAL_FIELDS'];
$successFields = $arResult['SUCCESS_FIELDS'];
$unSuccessFields = $arResult['UNSUCCESS_FIELDS'];
// Other rendered entities get their script models from the seed, so legacy data is printed for the active one only.
$activeEntityKey = [$arResult['ACTIVE_ENTITY_ID'] => true];
$totalNumberFields = 0;
foreach(array_intersect_key($arResult["ROWS"], $activeEntityKey) as $rows)
{
	$totalNumberFields = $totalNumberFields + count($rows);
}

$footerOption = current(CUserOptions::GetOption('crm', 'crm_config_status', array('fix_footer' => 'on')));
$blockFixed = $footerOption == 'on' ? true : false;

if($blockFixed)
	$titleFooterPin = GetMessage('CRM_STATUS_FOOTER_PIN_OFF');
else
	$titleFooterPin = GetMessage('CRM_STATUS_FOOTER_PIN_ON');
?>

<form name="crmStatusForm" method="POST" onsubmit="return BX['<?=$jsClass?>'].confirmSubmit();">
<input type="hidden" name="ACTION" value="save" id="ACTION">
<input type="hidden" name="ACTIVE_TAB" value="<?=htmlspecialcharsbx($arResult['ACTIVE_TAB'])?>" id="ACTIVE_TAB">
<?=bitrix_sessid_post()?>

<div id="crm-container" class="crm-container">

	<div id="status_box" class="crm-transaction-menu">
		<? foreach($arResult['HEADERS'] as $entityId => $headerName): ?>
			<?$headerName = htmlspecialcharsbx($headerName);?>
			<? $tabActive = ('status_tab_'.$entityId == $arResult['ACTIVE_TAB']) ? 'status_tab_active':'' ?>
			<a href="javascript:void(0)" id="status_tab_<?=$entityId?>" class="status_tab <?=$tabActive?>"
			   onclick="BX['<?=$jsClass?>'].selectTab('<?=$entityId ?>');" title="<?=$headerName?>">
				<span><?=$headerName?></span>
			</a>
		<? endforeach; ?>
	</div>

	<div class="crm-transaction-stage">
		<? foreach($arResult['HEADERS'] as $entityId => $headerName): ?>
			<? if (isset($arResult['CONFIG_STATUS_SEED']['entities'][$entityId])): ?>
				<? require __DIR__ . '/entity.php'; ?>
			<? else: ?>
				<div id="content_<?=htmlspecialcharsbx($entityId)?>"
					 class="crm-status-content"
					 data-entity-id="<?=htmlspecialcharsbx($entityId)?>"
					 data-load-state="unloaded"></div>
			<? endif; ?>
		<? endforeach; ?>
		<div id="crm-configs-footer" class="webform-buttons webform-buttons-fixed">
			<span class="crm-fixedbtn <?if($blockFixed):?>crm-fixedbtn-pin<?endif?>"
				  onclick="BX['<?=$jsClass?>'].fixFooter(this);" title="<?=$titleFooterPin?>"></span>
			<input type="submit" value="<?=GetMessage('CRM_STATUS_BUTTONS_SAVE');?>"
				   class="webform-small-button webform-small-button-accept">
			<input type="button" value="<?=GetMessage('CRM_STATUS_BUTTONS_CANCEL');?>"
				   class="webform-small-button webform-small-button-cancel" onclick="BX['<?=$jsClass?>'].statusReset()">
		</div>
	</div>

</div>

</form>

<script>
	BX.ready(function(){

		BX.message(
			{
				CRM_STATUS_LOAD_ERROR: '<?= GetMessageJS('CRM_STATUS_LOAD_ERROR') ?>',
				CRM_STATUS_NEW: '<?= GetMessageJS('CRM_STATUS_NEW') ?>',
				CRM_STATUS_EDIT_NAME: '<?= GetMessageJS('CRM_STATUS_EDIT_NAME') ?>',
				CRM_STATUS_FINAL_TITLE: '<?= GetMessageJS('CRM_STATUS_FINAL_TITLE') ?>',
				CRM_STATUS_CONFIRMATION_DELETE_TITLE: '<?= GetMessageJS('CRM_STATUS_CONFIRMATION_DELETE_TITLE') ?>',
				CRM_STATUS_CONFIRMATION_DELETE_SAVE_BUTTON: '<?= GetMessageJS('CRM_STATUS_CONFIRMATION_DELETE_SAVE_BUTTON') ?>',
				CRM_STATUS_CONFIRMATION_DELETE_CANCEL_BUTTON: '<?= GetMessageJS('CRM_STATUS_CONFIRMATION_DELETE_CANCEL_BUTTON') ?>',
				CRM_STATUS_DELETE_FIELD_QUESTION: '<?= GetMessageJS('CRM_STATUS_DELETE_FIELD_QUESTION') ?>',
				CRM_STATUS_CHECK_CHANGES: '<?= GetMessageJS('CRM_STATUS_CHECK_CHANGES') ?>',
				CRM_STATUS_REMOVE_ERROR: '<?= GetMessageJS('CRM_STATUS_REMOVE_ERROR') ?>',
				CRM_STATUS_CLOSE_POPUP_REMOVE_ERROR: '<?= GetMessageJS('CRM_STATUS_CLOSE_POPUP_REMOVE_ERROR') ?>',
				CRM_STATUS_FOOTER_PIN_ON: '<?= GetMessageJS('CRM_STATUS_FOOTER_PIN_ON') ?>',
				CRM_STATUS_FOOTER_PIN_OFF: '<?= GetMessageJS('CRM_STATUS_FOOTER_PIN_OFF') ?>',
			}
		);

		BX.CrmConfigStatusClass.semanticEntityTypes = <?=CUtil::PhpToJsObject(array_keys($arResult["ENTITY"]))?>;
		BX.CrmConfigStatusClass.entityInfos = <?=CUtil::PhpToJsObject($arResult["ENTITY"])?>;

		BX['<?=$jsClass?>'] = new BX.CrmConfigStatusClass({
			randomString: '<?= $arResult['RAND_STRING'] ?>',
			instanceId: '<?=CUtil::JSEscape($instanceId)?>',
			// Composite inserts this block via BX.processHTML, which evaluates non-JS inline scripts as code.
			seed: <?=$seedJson?>,
			tabs: <?=CUtil::PhpToJsObject(array_keys($arResult['HEADERS']))?>,
			ajaxUrl: "<?=SITE_DIR?>bitrix/components/bitrix/crm.config.status/ajax.php?&<?=bitrix_sessid_get()?>",
			rendererUrl: "<?=SITE_DIR?>bitrix/components/bitrix/crm.config.status/ajax.php",
			sessid: '<?=CUtil::JSEscape(bitrix_sessid())?>',
			entityId: "<?=CUtil::JSEscape($arResult['ACTIVE_ENTITY_ID'])?>",
			hasSemantics: <?=isset($arResult['ENTITY'][$arResult['ACTIVE_ENTITY_ID']]) ? 'true' : 'false'?>,
			data: <?=CUtil::PhpToJsObject(array_intersect_key($arResult["ROWS"], $activeEntityKey))?>,
			totalNumberFields: <?=$totalNumberFields?>,
			successFields: <?=CUtil::PhpToJSObject(array_intersect_key($successFields, $activeEntityKey))?>,
			unSuccessFields: <?=CUtil::PhpToJSObject(array_intersect_key($unSuccessFields, $activeEntityKey))?>,
			initialFields: <?=CUtil::PhpToJSObject(array_intersect_key($initialFields, $activeEntityKey))?>,
			extraFields: <?=CUtil::PhpToJSObject(array_intersect_key($extraFields, $activeEntityKey))?>,
			finalFields: <?=CUtil::PhpToJSObject(array_intersect_key($finalFields, $activeEntityKey))?>,
			extraFinalFields: <?=CUtil::PhpToJSObject(array_intersect_key($extraFinalFields, $activeEntityKey))?>,
			blockFixed: '<?=$blockFixed?>'
		});

		<? if($arResult['NEED_FOR_FIX_STATUSES']): ?>
			var fixStatusesLink = BX("fixStatusesLink");
			if(fixStatusesLink)
			{
				BX.bind(fixStatusesLink, "click", function(e) {
					BX['<?=$jsClass?>'].fixStatuses();
					return BX.PreventDefault(e);
				});
			}
		<? endif; ?>

		DragManager.onDragStart = function(dragObject) {
			BX['<?=$jsClass?>'].cancelStageEditor();
			BX['<?=$jsClass?>'].setDragStartParentElement(dragObject.avatar.parentElement);
		};

		DragManager.onDragMove = function(dragObject, overElem, e) {
			BX['<?=$jsClass?>'].showPlaceToInsert(overElem, e);
		};

		DragManager.onDragCancel = function(dragObject) {
			BX['<?=$jsClass?>'].deleteSpaceToInsert();
			dragObject.avatar.rollback();
		};

		DragManager.onDragEnd = function(dragObject, dropElem, overElem) {
			var element = dragObject.avatar;
			dragObject.avatar.styleback();
			var result = BX['<?=$jsClass?>'].putDomElement(element, dropElem, overElem);
			if(result)
			{
				BX['<?=$jsClass?>'].recalculateSort();
			}
			else
			{
				dragObject.avatar.rollback();
			}

			BX['<?=$jsClass?>'].deleteSpaceToInsert();
		};

		window.onbeforeunload = function() {
			return BX['<?=$jsClass?>'].checkChanges();
		};

	});
</script>
