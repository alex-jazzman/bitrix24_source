<?php
require($_SERVER['DOCUMENT_ROOT'] . '/mobile/headers.php');
require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/header.php');

if (!CModule::IncludeModule("crm"))
	return;

$page = (isset($_GET["page"])) ? $_GET["page"] : "list";

switch ($page)
{
	case "edit":
		$APPLICATION->IncludeComponent(
			'bitrix:mobile.crm.lead.edit',
			'',
			array(
				"RESTRICTED_MODE" => false,
				'PRODUCT_SELECTOR_URL_TEMPLATE' => SITE_DIR.'mobile/crm/product/?page=list&list_mode=selector',
				'LEAD_VIEW_URL_TEMPLATE' => SITE_DIR.'mobile/crm/lead/?page=view&lead_id=#lead_id#'
			)
		);
		break;
	case "view":
		$APPLICATION->IncludeComponent(
			'bitrix:mobile.crm.lead.edit',
			'',
			array(
				"RESTRICTED_MODE" => true,
				'LEAD_EDIT_URL_TEMPLATE' => SITE_DIR.'mobile/crm/lead/?page=edit&lead_id=#lead_id#',
				'CONTACT_SELECTOR_URL_TEMPLATE' => SITE_DIR.'mobile/crm/entity/?entity=contact',
				'COMPANY_SELECTOR_URL_TEMPLATE' => SITE_DIR.'mobile/crm/entity/?entity=company',
				'ACTIVITY_LIST_URL_TEMPLATE' => SITE_DIR.'mobile/crm/activity/list.php?entity_type_id=#entity_type_id#&entity_id=#entity_id#',
				'ACTIVITY_EDIT_URL_TEMPLATE' => SITE_DIR.'mobile/crm/activity/edit.php?owner_type=#owner_type#&owner_id=#owner_id#&type_id=#type_id#',
				'COMMUNICATION_LIST_URL_TEMPLATE' => SITE_DIR.'mobile/crm/comm/list.php?entity_type_id=#entity_type_id#&entity_id=#entity_id#&type_id=#type_id#',
				'EVENT_LIST_URL_TEMPLATE' => SITE_DIR.'mobile/crm/event/list.php?entity_type_id=#entity_type_id#&entity_id=#entity_id#',
			)
		);
		break;
}
?>

<?require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/footer.php');
