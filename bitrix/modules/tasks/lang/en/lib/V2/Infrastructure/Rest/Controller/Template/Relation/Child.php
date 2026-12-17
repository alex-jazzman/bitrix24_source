<?php
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_ADD_DESCRIPTION'] = 'Links the templates in templateIds to the template in templateId as child templates. Requires read access to the template in templateId and edit access to each template in templateIds. Linking that creates a cycle returns an error. With noOverride: true, linking a template that already has a parent template also returns an error.';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_ADD_TITLE'] = 'Link child templates';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_DELETE_DESCRIPTION'] = 'Unlinks the templates in templateIds from their parent templates. The templates themselves are not deleted. Requires edit access to each template in templateIds.';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_DELETE_TITLE'] = 'Unlink child templates';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_IDS_DESCRIPTION'] = 'Returns child template IDs for each template in templateIds. Requires read access to each template. If any template is not found or not accessible, the method returns an error for the entire request.';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_IDS_TITLE'] = 'Child template IDs';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_LIST_BY_IDS_DESCRIPTION'] = 'Returns templates by the IDs in templateIds. Requires read access to each template. If any template is not found or not accessible, the method returns an error for the entire request.';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_LIST_BY_IDS_TITLE'] = 'Templates by IDs';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_LIST_DESCRIPTION'] = 'Returns child templates of the template specified in templateId. Requires read access to this template. Use the pagination parameter for paging. The filter and order parameters are not supported: if they are passed, the method returns an error.';
$MESS['TASKS_V2_REST_CONTROLLER_TEMPLATE_RELATION_CHILD_LIST_TITLE'] = 'Child templates';
