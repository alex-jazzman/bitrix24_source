<?php

define('STOP_STATISTICS', true);

$siteId = '';
if (isset($_REQUEST['site_id']) && is_string($_REQUEST['site_id']))
{
	$siteId = mb_substr(preg_replace('/[^a-z0-9_]/i', '', $_REQUEST['site_id']), 0, 2);
}

if ($siteId !== '')
{
	define('SITE_ID', $siteId);
}

require($_SERVER['DOCUMENT_ROOT'] . '/bitrix/modules/main/include/prolog_before.php');

/**
 * The page is reachable on its own, so the guest is turned away here and not left to the access rules:
 * their answer for an anonymous user is a property of another module, while the protocol prints personal
 * data of every member of the document.
 */
if (!isset($USER) || !$USER->IsAuthorized())
{
	\Bitrix\Main\Context::getCurrent()->getResponse()->setStatus(401);
	// end() sends the headers and finishes the response; die() skips writeHeaders and would answer 200
	\Bitrix\Main\Application::getInstance()->end();
}

$request = \Bitrix\Main\Application::getInstance()->getContext()->getRequest();
$documentId = (int)($request->get('documentId') ?? $request->get('document_id'));

/**
 * The printable view walks the whole document, so it is asked for on purpose: the screen shows one page of
 * members at a time and is what a reader of the protocol gets by default. The three views are three templates
 * of their own - the screen is read, the printable one is fetched by the screen as a request of its own and
 * sent to the printer, and the list of the members is opened from the screen over it.
 */
$isPrintMode = $request->get('print') === 'Y';

/**
 * The list of the members is built of the grid of the portal, so it needs a page of the portal around it -
 * the wrapper of the side panel below. Without the module that owns both, the view is not offered at all and
 * the reader is answered by the screen, which serves itself.
 */
$isMembersView =
	!$isPrintMode
	&& $request->get('view') === 'members'
	&& \Bitrix\Main\Loader::includeModule('ui')
;

$componentParameters = [
	'DOCUMENT_ID' => $documentId,
	'IS_PRINT_MODE' => $isPrintMode,
	'VIEW' => $isMembersView ? 'members' : '',
	'PAGE' => (int)$request->get('page'),
];

$APPLICATION->RestartBuffer();

if ($isMembersView)
{
	/**
	 * What the list is missing and the two other views are not: the html of a page, the head carrying the
	 * assets the grid registers, and the epilog that prints them where the head stands. The wrapper answers
	 * the request whole and returns to nobody.
	 */
	$APPLICATION->IncludeComponent(
		'bitrix:ui.sidepanel.wrapper',
		'',
		[
			'POPUP_COMPONENT_NAME' => 'bitrix:sign.b2e.protocol.print',
			'POPUP_COMPONENT_TEMPLATE_NAME' => 'members',
			'POPUP_COMPONENT_PARAMS' => $componentParameters,
			// the view names itself on its own sheet, as the screen does, and the ear of the slider stays bare
			'HIDE_TOOLBAR' => true,
			/**
			 * The page is whole wherever it is opened: outside a slider it would otherwise be a fragment
			 * with no head at all, and the redirect that guards against that loops on a page which has no
			 * form of its own besides the slider one.
			 */
			'IFRAME_MODE' => true,
			'PREVENT_LOADING_WITHOUT_IFRAME' => false,
		],
	);
}
else
{
	$APPLICATION->IncludeComponent(
		'bitrix:sign.b2e.protocol.print',
		$isPrintMode ? 'print' : '',
		$componentParameters,
	);
}

// a view that serves itself is the whole answer: the portal epilog would append its markup after </html>
\Bitrix\Main\Application::getInstance()->end();
