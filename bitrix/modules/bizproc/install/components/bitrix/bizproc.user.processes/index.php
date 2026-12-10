<?php

/**
 * The list of processes as a surface of its own, opened in a slider.
 *
 * The section page of the list (`/bizproc/userprocesses/`) includes the component with no parameters and
 * stays as it is. This entry point is what a group of similar processes is shown through: the pass hands
 * over the processes of the group, and the list opens limited to them, with the group actions already on
 * and every row of the group marked. A group put together out of tasks names those tasks as well, so that
 * a row shows the task of the group and not whichever task of its process the list leads with.
 */

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/header.php');

$request = \Bitrix\Main\Application::getInstance()->getContext()->getRequest();

global $APPLICATION;

$componentParams = [
	'WORKFLOW_IDS' => $request->get('workflowIds'),
	'TASK_IDS' => $request->get('taskIds'),
	'PRESELECT_ALL' => $request->get('preselectAll'),
	'GROUP_ACTION' => $request->get('groupAction'),
];

// The surface lives in a slider and nowhere else: the section page of the list already has an address of
// its own, and a second full-page way into the same list would be one nobody looks after. The kernel
// consumes the `IFRAME` parameter of the panel, so the surface is told apart by the type of the frame
// alone - the one parameter that survives the request.
if ($request->get('IFRAME_TYPE') === 'SIDE_SLIDER')
{
	$APPLICATION->IncludeComponent(
		'bitrix:ui.sidepanel.wrapper',
		'',
		[
			'USE_UI_TOOLBAR' => 'Y',
			'POPUP_COMPONENT_NAME' => 'bitrix:bizproc.user.processes',
			'POPUP_COMPONENT_TEMPLATE_NAME' => '.default',
			'POPUP_COMPONENT_PARAMS' => $componentParams,
			'POPUP_COMPONENT_USE_BITRIX24_THEME' => 'Y',
		]
	);
}

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/footer.php');
