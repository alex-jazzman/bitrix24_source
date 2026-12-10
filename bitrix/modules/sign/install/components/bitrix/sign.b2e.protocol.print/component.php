<?php

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true)
{
	die();
}

use Bitrix\Main\Context;
use Bitrix\Main\Engine\CurrentUser;
use Bitrix\Main\Loader;
use Bitrix\Sign\Access\AccessController;
use Bitrix\Sign\Access\ActionDictionary;
use Bitrix\Sign\Config\Feature;
use Bitrix\Sign\Item\Protocol\ProtocolCursor;
use Bitrix\Sign\Item\Protocol\ProtocolPagination;
use Bitrix\Sign\Item\Protocol\ProtocolReadOptions;
use Bitrix\Sign\Service\Container;

if (!Loader::includeModule('sign'))
{
	return;
}

/**
 * The three views of the protocol read the document differently. The screen and the list of the members show
 * one page at a time, so a document of any size costs one page of reading. Paper knows no paging: the
 * printable view walks the whole document in one request, and there the walk needs a limit of its own - a
 * protocol of thousands of members is not a document anybody prints.
 */
// a card of a member is tall, and a page of them is scrolled through rather than looked over
$screenPageSize = 25;
// a member of the list is a row, and a page of rows is looked over rather than scrolled through
$membersPageSize = 50;
$printChunkSize = 200;

/**
 * The printable view builds the whole protocol as one document in the dom of the browser, and the browser then
 * lays every sheet of it out before the print dialog opens. Five hundred members are about fifty sheets - a
 * document a human still prints, and a page the browser lays out without holding the interface. A protocol of
 * thousands of members is read on screen page by page, or through the json endpoint.
 */
$maxRows = 500;

$request = Context::getCurrent()->getRequest();
$response = Context::getCurrent()->getResponse();
$documentId = (int)($arParams['DOCUMENT_ID'] ?? 0);
$isPrintMode = (bool)($arParams['IS_PRINT_MODE'] ?? false);
$isMembersView = ($arParams['VIEW'] ?? '') === 'members';
$requestedPage = (int)($arParams['PAGE'] ?? 1);
$pageSize = $isMembersView ? $membersPageSize : $screenPageSize;

/**
 * Addresses of the views are built here from values the component knows - the id of the document and the
 * site - and not from the query string of the reader: the page prints them back into its own markup. A page
 * of the list is walked inside the list, so its addresses carry the view they belong to.
 */
$baseUrl = (string)$request->getRequestedPage() . '?documentId=' . $documentId . '&site_id=' . urlencode(SITE_ID);
$membersUrl = $baseUrl . '&view=members';
$pageUrlBase = $isMembersView ? $membersUrl : $baseUrl;

$arResult = [
	'ERROR' => null,
	'HEADER' => null,
	'ROWS' => [],
	'LIMIT_EXCEEDED' => false,
	'SIGNATURE_DATA_AVAILABLE' => true,
	'MAX_ROWS' => $maxRows,
	'IS_PRINT_MODE' => $isPrintMode,
	'PAGE' => 1,
	'TOTAL_PAGES' => 1,
	'PRINT_URL' => $baseUrl . '&print=Y',
	'MEMBERS_URL' => $membersUrl,
	'PAGE_URL_TEMPLATE' => $pageUrlBase . '&page=#PAGE#',
];

if (!Feature::instance()->isSigningProtocolEnabled())
{
	$response->setStatus(404);
	$arResult['ERROR'] = 'DISABLED';
	$this->includeComponentTemplate();

	return;
}

if ($documentId < 1)
{
	$response->setStatus(404);
	$arResult['ERROR'] = 'DOCUMENT_NOT_FOUND';
	$this->includeComponentTemplate();

	return;
}

/**
 * The ajax endpoint of the same protocol is closed by the IntranetUser filter, and this page prints the
 * same personal data, so it holds the same line: an extranet guest of the portal has no business here.
 * The check goes before the document is read: otherwise the difference between "not found" and "no
 * access" tells such a guest which document ids exist.
 */
if (Loader::includeModule('intranet') && !\Bitrix\Intranet\Util::isIntranetUser())
{
	$response->setStatus(403);
	$arResult['ERROR'] = 'ACCESS_DENIED';
	$this->includeComponentTemplate();

	return;
}

$container = Container::instance();
$document = $container->getDocumentRepository()->getById($documentId);
$accessController = new AccessController((int)CurrentUser::get()->getId());

/**
 * A document nobody is allowed to read is answered exactly like one that does not exist: told apart, the two
 * answers would let anyone walk the addresses and learn which document ids the portal holds. The right is
 * asked about before anything else is said about the document, for the same reason.
 */
if ($document === null || !$accessController->checkByItem(ActionDictionary::ACTION_B2E_SIGNING_PROTOCOL_READ, $document))
{
	$response->setStatus(404);
	$arResult['ERROR'] = 'DOCUMENT_NOT_FOUND';
	$this->includeComponentTemplate();

	return;
}

/**
 * A document signed before the portal learned to capture the requisites has no snapshot of them, so its
 * protocol would describe the people as they are today and pass that off as the moment of the signature. The
 * page refuses such a document - the menu item of the grid refuses it too, and the address alone must not be
 * a way around that.
 */
if (!$container->getProtocolAvailabilityService()->isAvailableForDocument($document))
{
	$response->setStatus(404);
	/**
	 * Each refusal names its own cause: told that the protocol is only for the new documents, the reader of a
	 * draft would look for a document old enough to blame, and told that it is turned off would wait for it to
	 * be turned on.
	 */
	$arResult['ERROR'] = \Bitrix\Sign\Type\DocumentStatus::isEditableByDocument($document)
		? 'SIGNING_NOT_STARTED'
		: 'ONLY_FOR_NEW_DOCUMENTS'
	;
	$this->includeComponentTemplate();

	return;
}

/**
 * Facts of the head that belong to the document itself and not to the composition of its members, so the
 * reading service does not answer for them. Each is read on its own: a fact that could not be read stays
 * empty, and the block it fills is not drawn at all - a head that refuses to be built would otherwise cost
 * the whole protocol.
 */
$readFact = static function (callable $read) use ($container, $documentId): mixed {
	try
	{
		return $read();
	}
	catch (\Throwable $exception)
	{
		$container->getLogger('Protocol')->warning(
			'Head of the protocol of document {documentId} lost a fact: {exceptionClass}',
			[
				'documentId' => $documentId,
				'exceptionClass' => $exception::class,
			],
		);

		return null;
	}
};

$initiatorName = $readFact(static function () use ($container, $document): ?string {
	$initiatorId = (int)($document->createdById ?? 0);
	$userService = $container->getUserService();
	$initiator = $initiatorId > 0 ? $userService->getUserById($initiatorId) : null;

	return $initiator !== null ? $userService->getFixedOrderFullName($initiator) : null;
});

$signingSince = $readFact(static function () use ($document): ?string {
	/**
	 * When the signing of this document started. The moment the status last changed is the closer answer;
	 * a document whose status never changed is dated by its creation.
	 */
	$moment = $document->dateStatusChanged ?? $document->dateCreate;

	return $moment instanceof \Bitrix\Main\Type\DateTime ? gmdate('c', $moment->getTimestamp()) : null;
});

$hcmLinkCompanyId = $readFact(static function () use ($container, $document): ?int {
	$companyId = (int)($document->hcmLinkCompanyId ?? 0);

	return $companyId > 0 && $container->getHcmLinkService()->isAvailable() ? $companyId : null;
});

$headerFacts = [
	'documentUid' => (string)($document->uid ?? ''),
	'providerCode' => (string)($document->providerCode ?? ''),
	'previewUrl' => $readFact(
		static fn(): ?string => $container->getSignBlankService()->getPreviewUrl((int)$document->blankId),
	),
	'initiatorName' => $initiatorName,
	'signingSince' => $signingSince,
	'has1C' => $hcmLinkCompanyId !== null,
	'hcmLinkCompanyId' => $hcmLinkCompanyId,
];

$readService = $container->getProtocolReadService();
$pagesRead = 0;

/**
 * Two limits guard the walk of the printable view. The pass limit does not depend on the data: the barrier
 * on the number of members counts visible ones only, so a document stuffed with hidden members would
 * otherwise be walked whole. The requisites deadline covers a service that answers slowly instead of
 * failing, and a page of members costs a call per chunk. The deadline is absolute and shared by every page:
 * the provider looks at it before each page, so the budget bounds the reading instead of being noticed once
 * a page has already been paid for.
 */
$maxPasses = (int)ceil($maxRows / $printChunkSize) + 1;
$signatureDataDeadline = microtime(true) + 15;

// the whole read is guarded: a failure of the header costs the same page of refusal as a failure of a row
try
{
	$headerPage = $readService->getByDocument(
		$document,
		new ProtocolReadOptions(includeRows: false),
	);
	$arResult['HEADER'] = $headerPage->header->toArray() + $headerFacts;
	$membersTotal = (int)($arResult['HEADER']['membersTotal'] ?? 0);

	if (!$isPrintMode)
	{
		/**
		 * Every member of the document is reachable in the interface: the screen folds the employees into a
		 * row of faces, and the list behind it is walked page by page. The limit of the print bounds one
		 * sheet of paper and must not bound the digital protocol: a member the interface never shows is a
		 * member missing from a legally meaningful document.
		 */
		$pagination = new ProtocolPagination($membersTotal, $pageSize, $requestedPage);
		$arResult['PAGE'] = $pagination->page;
		$arResult['TOTAL_PAGES'] = $pagination->totalPages;

		$page = $readService->getByDocument(
			$document,
			new ProtocolReadOptions(
				limit: $pageSize,
				/**
				 * On screen a member is recognised by their face, as everywhere else on the portal. The cost
				 * is bounded by the page: an avatar is a resize per member, and the screen holds one page of
				 * them.
				 */
				includeAvatars: true,
				signatureDataDeadline: $signatureDataDeadline,
				offset: $pagination->offset,
			),
		);

		$arResult['SIGNATURE_DATA_AVAILABLE'] = $page->header->signatureDataAvailable;
		$arResult['HEADER'] = $page->header->toArray() + $headerFacts;
		$arResult['HEADER']['signatureDataAvailable'] = $arResult['SIGNATURE_DATA_AVAILABLE'];
		foreach ($page->rows as $row)
		{
			$arResult['ROWS'][] = $row->toArray()
				+ ['signatureDataAvailable' => $arResult['SIGNATURE_DATA_AVAILABLE']]
			;
		}

		$this->includeComponentTemplate();

		return;
	}

	// a document of this size is not printed at all, so its members are not walked either
	$arResult['LIMIT_EXCEEDED'] = $membersTotal > $maxRows;

	/**
	 * Paper walks the document by the position of the last row it read, and not by an offset: the walk takes
	 * several chunks, and a member who signs between two of them moves inside the order of the protocol - an
	 * offset would then leave that member unprinted or print them twice.
	 */
	$cursor = null;
	$walkedToTheEnd = false;

	while (!$arResult['LIMIT_EXCEEDED'])
	{
		$page = $readService->getByDocument(
			$document,
			new ProtocolReadOptions(
				cursor: $cursor,
				limit: $printChunkSize,
				// paper names the members and does not show their faces, so no avatar is resolved for it
				includeAvatars: false,
				signatureDataDeadline: $signatureDataDeadline,
			),
		);
		$pagesRead++;
		$cursor = ProtocolCursor::tryDecode($page->nextCursor);
		// a page that hands no position on is the last one, and nothing is left behind the walk
		$walkedToTheEnd = $cursor === null;

		// the sheet is marked once a chunk fails, and the mark is never taken back by a chunk that answered
		if (!$page->header->signatureDataAvailable)
		{
			$arResult['SIGNATURE_DATA_AVAILABLE'] = false;
		}

		$arResult['HEADER'] = $page->header->toArray() + $headerFacts;
		$arResult['HEADER']['signatureDataAvailable'] = $arResult['SIGNATURE_DATA_AVAILABLE'];

		/**
		 * Availability is remembered per row and not for the whole page: a page read while the service was
		 * answering carries trustworthy requisites, and an empty certificate in it means "there was none" -
		 * for a simple electronic signature, for instance. A later failure must not turn those rows into
		 * "requisites unavailable".
		 */
		foreach ($page->rows as $row)
		{
			$arResult['ROWS'][] = $row->toArray()
				+ ['signatureDataAvailable' => $page->header->signatureDataAvailable]
			;
		}

		if (
			$walkedToTheEnd
			|| ProtocolPagination::walkReachedTheLimit(
				rowsRead: count($arResult['ROWS']),
				maxRows: $maxRows,
				passesRead: $pagesRead,
				maxPasses: $maxPasses,
			)
		)
		{
			break;
		}
	}
}
catch (\Throwable $exception)
{
	Container::instance()->getLogger('Protocol')->error(
		'Printable protocol of document {documentId} failed: {exceptionClass}',
		[
			'documentId' => $documentId,
			'exceptionClass' => $exception::class,
		],
	);

	// a failure of the portal is answered as one: the rest of the refusals already carry a status of their own
	$response->setStatus(500);
	$arResult['ERROR'] = 'READ_FAILED';
	$arResult['ROWS'] = [];
	$this->includeComponentTemplate();

	return;
}

/**
 * A walk that stopped before the members ran out stopped on a limit - on the pass limit or on the row limit,
 * whichever came first. A walk that ended by itself is refused too once it carried more rows than allowed: the
 * header counts visible members of the moment the header was read, so a member added during the walk arrives
 * after that count. The page says so instead of printing more rows than it allows or passing the mismatch
 * between the counter and the selection silently.
 */
if (
	!$arResult['LIMIT_EXCEEDED']
	&& ProtocolPagination::walkRefusesThePrint(
		rowsRead: count($arResult['ROWS']),
		maxRows: $maxRows,
		walkedToTheEnd: $walkedToTheEnd,
	)
)
{
	$arResult['LIMIT_EXCEEDED'] = true;
}

$this->includeComponentTemplate();
