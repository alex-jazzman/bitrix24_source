<?if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true) die();

global $APPLICATION;
\Bitrix\Main\UI\Extension::load(['ui.fonts.opensans', 'intranet.old-interface.intranet-common']);
$APPLICATION->SetAdditionalCSS('/bitrix/js/crm/css/crm.css');

$isSettingsHub = ($arParams['IS_SETTINGS_HUB'] ?? false) === true;
$useSliderNavigation = $isSettingsHub || ($arParams['USE_SLIDER_NAVIGATION'] ?? false) === true;

$arResult['GRID_DATA'] = $arColumns = array();
foreach ($arResult['HEADERS'] as $arHead)
{
	$arColumns[$arHead['id']] = false;
}
foreach($arResult['TAXIES'] as $key => &$arTax)
{
	$arActions = array();
	/*
	$arActions[] =  array(
		'ICONCLASS' => 'view',
		'TITLE' => GetMessage('CRM_TAX_SHOW_TITLE'),
		'TEXT' => GetMessage('CRM_TAX_SHOW'),
		'ONCLICK' => 'jsUtils.Redirect([], \''.CUtil::JSEscape($arTax['PATH_TO_TAX_SHOW']).'\');',
		'DEFAULT' => true
	);
	*/
	if($arResult['CAN_EDIT'])
	{
		$arActions[] =  array(
			'ICONCLASS' => 'view',
			'TITLE' => GetMessage('CRM_TAX_EDIT_TITLE'),
			'TEXT' => GetMessage('CRM_TAX_EDIT'),
			'ONCLICK' => $useSliderNavigation
				? 'BX.SidePanel.Instance.open(\'' . CUtil::JSEscape($arTax['PATH_TO_TAX_EDIT']) . '\');'
				: 'jsUtils.Redirect([], \'' . CUtil::JSEscape($arTax['PATH_TO_TAX_EDIT']) . '\');',
			'DEFAULT' => true
		);
	}

	if ($arResult['CAN_DELETE'])
	{
		$arActions[] = array('SEPARATOR' => true);
		$arActions[] =  array(
			'ICONCLASS' => 'delete',
			'TITLE' => GetMessage('CRM_TAX_DELETE_TITLE'),
			'TEXT' => GetMessage('CRM_TAX_DELETE'),
			'ONCLICK' => $useSliderNavigation
				? 'BX.Crm.TaxGridScreen.confirmDocumentDelete(\''
					. CUtil::JSEscape(GetMessage('CRM_TAX_DELETE_TITLE')) . '\', \''
					. CUtil::JSEscape(sprintf(GetMessage('CRM_TAX_DELETE_CONFIRM'), $arTax['NAME'])) . '\', \''
					. CUtil::JSEscape($arTax['PATH_TO_TAX_DELETE']) . '\')'
				: 'crm_tax_delete_grid(\''
					. CUtil::JSEscape(GetMessage('CRM_TAX_DELETE_TITLE')) . '\', \''
					. CUtil::JSEscape(sprintf(
						GetMessage('CRM_TAX_DELETE_CONFIRM'),
						htmlspecialcharsbx($arTax['NAME']),
					)) . '\', \''
					. CUtil::JSEscape(GetMessage('CRM_TAX_DELETE')) . '\', \''
					. CUtil::JSEscape($arTax['PATH_TO_TAX_DELETE']) . '\')'
		);
	}

	$arResult['GRID_DATA'][] = array(
		'id' => $key,
		'actions' => $arActions,
		'data' => $arTax,
		'editable' => $arResult['CAN_EDIT'] ? true : $arColumns,
		'columns' => array(
				'NAME' => '<a data-testid="crm-config-tax-list-edit-link-' . (int)$arTax['ID'] . '" href="'
					. htmlspecialcharsbx($arTax['PATH_TO_TAX_EDIT']) . '">'
					. htmlspecialcharsbx($arTax['NAME']) . '</a>',
			'TIMESTAMP_X' => $arTax['TIMESTAMP_X'],
			'LID' => $arTax['LID'],
			'CODE' => $arTax['CODE'],
			'STAV' => $arTax['STAV']
		)
	);
}
unset($arTax);

$APPLICATION->IncludeComponent(
	'bitrix:main.interface.grid',
	'',
	array(
		'GRID_ID' => $arResult['GRID_ID'],
		'HEADERS' => $arResult['HEADERS'],
		'SORT' => $arResult['SORT'],
		'SORT_VARS' => $arResult['SORT_VARS'],
		'ROWS' => $arResult['GRID_DATA'],
		'FOOTER' =>
		array(
			array(
				'title' => GetMessage('CRM_ALL'),
				'value' => $arResult['ROWS_COUNT']
			)
		),
		'EDITABLE' => $arResult['CAN_EDIT'],
		'ACTIONS' =>
			array(
				'delete' => $arResult['CAN_DELETE'],
				'list' => array()
			),
		'ACTION_ALL_ROWS'=>true,
		'NAV_OBJECT' => $arResult['TAXIES'],
		'FORM_ID' => $arResult['FORM_ID'],
		'TAB_ID' => $arResult['TAB_ID'],
		'AJAX_MODE' => 'N'
	),
	$component
);

?>

<script>

<?if(!CCrmLocations::isLocationsCreated()):?>
	crmShowSetLocationsDialog();
<?endif;?>

	function crm_tax_delete_grid(title, message, btnTitle, path)
	{
		var d =
			new BX.CDialog(
				{
					title: title,
					head: '',
					content: message,
					resizable: false,
					draggable: true,
					height: 70,
					width: 300
				}
			);

		var _BTN = [
			{
				title: btnTitle,
				id: 'crmOk',
				'action': function ()
				{
					window.location.href = path;
					BX.WindowManager.Get().Close();
				}
			},
			BX.CDialog.btnCancel
		];
		d.ClearButtons();
		d.SetButtons(_BTN);
		d.Show();
	}

	function crmShowSetLocationsDialog()
	{
		var d =
			new BX.CDialog(
				{
					title: "<?=GetMessage('CRM_TAX_LOCATIONS')?>",
					head: "",
					content: "<?=GetMessage('CRM_TAX_LOCATIONS_CONTENT')?>",
					resizable: false,
					draggable: true,
					height: 70,
					width: 350
				}
			);

		var _BTN = [

			{
				title: "<?=GetMessage('CRM_TAX_LOCATIONS_REDIRECT')?>",
				id: "crmLocCreate",
				"action": function()
				{
					window.location.href = "/crm/configs/locations/";
					BX.WindowManager.Get().Close();
				}
			},

			BX.CDialog.btnCancel
		];
		d.ClearButtons();
		d.SetButtons(_BTN);
		d.Show();
	}

</script>
