<?php
define('STOP_STATISTICS', true);
define('BX_SECURITY_SHOW_MESSAGE', true);

require_once($_SERVER['DOCUMENT_ROOT'].'/bitrix/modules/main/include/prolog_before.php');

use Bitrix\Main\HttpRequest;
use Bitrix\Main\Localization\Loc;
use Bitrix\Sender\Connector;
use Bitrix\Sender\GroupTable;
use Bitrix\Sender\Internals\CommonAjax;
use Bitrix\Sender\Internals\QueryController as Controller;
use Bitrix\Sender\ListTable;
use Bitrix\Sender\Posting\SegmentDataBuilder;
use Bitrix\Sender\Posting\SegmentSnapshotState;
use Bitrix\Sender\Security;
use Bitrix\Sender\Segment\EndpointAccessGuard;
use Bitrix\Sender\Segment\SnapshotResponse;
use Bitrix\Sender\UI;
use Bitrix\Sender\Entity;

if (!Bitrix\Main\Loader::includeModule('sender'))
{
	return;
}

$addFirstError = static function (Controller\Content $content, Bitrix\Main\Result $result): void
{
	$error = $result->getErrors()[0];
	$content->addError($error->getMessage(), $error->getCode());
};

$actions = array();
$actions[] = Controller\Action::create('getCount')->setHandler(
	function (HttpRequest $request, Controller\Response $response) use ($addFirstError)
	{
		$content = $response->initContentJson();
		$content->set(array(
			'filterId' => '',
			'count' => Connector\DataCounter::getDefaultArray(),
		));

		$settings = $request->get('CONNECTOR_SETTING');
		if(!$settings || !is_array($settings))
		{
			return;
		}

		$endpoints = Connector\Manager::getEndpointFromFields($settings) ?? [];
		$access = EndpointAccessGuard::forUser((int)Security\User::current()->getId())->checkRead($endpoints);
		if (!$access->isSuccess())
		{
			$addFirstError($content, $access);

			return;
		}

		foreach ($endpoints as $endpoint)
		{
			$connector = Connector\Manager::getConnector($endpoint);
			if (!$connector)
			{
				continue;
			}

			$fieldValues = $endpoint['FIELDS'];
			if (!is_array($fieldValues))
			{
				$fieldValues = array();
			}

			$connector->setFieldValues($fieldValues);
			$content->add('count', $connector->getDataCounter()->getArray());
			break;
		}
	}
);
$actions[] = Controller\Action::create('getFilterData')->setHandler(
	function (HttpRequest $request, Controller\Response $response) use ($addFirstError)
	{
		$content = $response->initContentJson();
		$content->set(array(
			'filterId' => '',
			'data' => array(),
			'num' => 0,
			'count' => Connector\DataCounter::getDefaultArray(),
		));

		if (!Security\Access::getInstance()->canModifySegments())
		{
			Security\AccessChecker::addError(
				$content->getErrorCollection(),
				Security\AccessChecker::ERR_CODE_EDIT,
			);

			return;
		}

		$filterId = $request->get('filterId');
		$groupId = $request->get('groupId');
		if(!$filterId)
		{
			return;
		}

		$paths = explode('_', $filterId);
		$num = array_pop($paths);
		$moduleId = array_shift($paths);
		$code = implode('_', $paths);

		$connector = Connector\Manager::getConnector(array(
			'MODULE_ID' => $moduleId,
			'CODE' => $code
		));

		if (!$connector || !($connector instanceof Connector\BaseFilter))
		{
			$content->addError('Filter not found.');
			return;
		}

		$content->add('num', $num);

		$fields = $connector->getUiFilterData($filterId);

		$endpoint = [
			'CODE' => $code,
			'FIELDS' => $fields,
			'MODULE_ID' => $moduleId,
		];
		$content->add('data', $fields);

		$entitySegment = new Entity\Segment($groupId);
		$endpoints = $entitySegment->getData()['ENDPOINTS'];

		for ($i = 0; $i < count($endpoints); $i++)
		{
			if ($endpoints[$i]['FILTER_ID'] === $filterId)
			{
				unset($endpoints[$i]);
			}
		}

		$endpoint['FILTER_ID'] = $filterId;
		$endpoints[] = $endpoint;
		$sentKey = array_key_last($endpoints);
		$data = [
			'NAME' => trim($request->get('name')),
			'HIDDEN' => $request->get('hidden') == 'Y' ? 'Y' : 'N',
			'ENDPOINTS' => $endpoints,
		];
		$result = EndpointAccessGuard::forUser((int)Security\User::current()->getId())->save($entitySegment, $data);
		if (!$result->isSuccess())
		{
			$addFirstError($content, $result);

			return;
		}

		$endpoint = $result->getData()['ENDPOINTS_BY_SENT_KEY'][$sentKey];

		$connector->setDataTypeId(null);
		$connector->setFieldValues(is_array($endpoint['FIELDS'] ?? null) ? $endpoint['FIELDS'] : []);

		$dataBuilder = new SegmentDataBuilder($groupId, $filterId, $endpoint);
		if (!$dataBuilder->prepareForAgent(false))
		{
			$content->add('count', (
			$connector instanceof Connector\IncrementallyConnector
				? $dataBuilder->calculateCurrentFilterCount()->getArray()
				: $connector->getDataCounter()->getArray()
			));

			return;
		}

		$content->add(SnapshotResponse::KEY_WAITING, true);
	}
);
/**
 * State of the snapshot as the form renders it: the same block the component builds, asked for
 * again once a build has finished. Read only - it starts nothing and changes nothing.
 *
 * The date comes from the server rather than from the notification of the finished build: it is
 * formatted in the language and the time zone of whoever is looking at the form, and the build
 * that sends the notification runs in an agent, on behalf of nobody.
 */
$actions[] = Controller\Action::create('getSnapshotState')->setHandler(
	function (HttpRequest $request, Controller\Response $response)
	{
		$groupId = (int)$request->get('GROUP_ID');
		$content = $response->initContentJson();

		if ($groupId <= 0 || !GroupTable::getById($groupId)->fetch())
		{
			Security\AccessChecker::addError(
				$content->getErrorCollection(),
				Security\AccessChecker::ERR_CODE_NOT_FOUND,
			);

			return;
		}

		$content->set(
			(new SegmentSnapshotState($groupId))
				->toDto(Security\Access::getInstance()->canModifySegments())
				->toArray()
		);
	}
);
$actions[] = Controller\Action::create('getContactSets')->setHandler(
	function (HttpRequest $request, Controller\Response $response)
	{
		$view = UI\TileView::create()->addSection(UI\TileView::SECTION_ALL);

		$list = ListTable::getList([
			'select' => ['ID', 'NAME'],
			'order' => ['ID' => 'DESC']
		]);
		foreach ($list as $item)
		{
			$view->addTile($item['ID'], $item['NAME'], []);
		}

		// get response
		$response->initContentJson()->set(array(
			'list' => $view->get(),
		));
	}
);

// API-01: the refusal codes of the segment refresh and the text each of them answers with
$actualizeRefusalMessages = [
	Security\AccessChecker::ERR_CODE_EDIT =>
		Security\AccessChecker::getMessage(Security\AccessChecker::ERR_CODE_EDIT),
	Security\AccessChecker::ERR_CODE_NOT_FOUND =>
		Security\AccessChecker::getMessage(Security\AccessChecker::ERR_CODE_NOT_FOUND),
	SnapshotResponse::REFUSED_IN_QUEUE => Loc::getMessage('SENDER_SEGMENT_EDIT_AJAX_ERR_IN_QUEUE'),
	SnapshotResponse::REFUSED_BUILDING => Loc::getMessage('SENDER_SEGMENT_EDIT_AJAX_ERR_BUILDING'),
	SnapshotResponse::REFUSED_NOTHING_TO_REBUILD =>
		Loc::getMessage('SENDER_SEGMENT_EDIT_AJAX_ERR_NOTHING_TO_REBUILD'),
];

// starts the forced rebuild of the segment snapshot, or names the code it is refused with
$actualizeSegment = static function (int $groupId): ?string
{
	if (!Security\Access::getInstance()->canModifySegments())
	{
		return Security\AccessChecker::ERR_CODE_EDIT;
	}

	if (!$groupId || !GroupTable::getById($groupId)->fetch())
	{
		return Security\AccessChecker::ERR_CODE_NOT_FOUND;
	}

	$snapshotState = new SegmentSnapshotState($groupId);
	if ($snapshotState->isHeldByQueue())
	{
		return SnapshotResponse::REFUSED_IN_QUEUE;
	}

	if ($snapshotState->isBuilding())
	{
		return SnapshotResponse::REFUSED_BUILDING;
	}

	$outcome = SegmentDataBuilder::forceActualize($groupId);
	if ($outcome === SegmentDataBuilder::FORCE_LOCKED)
	{
		return SnapshotResponse::REFUSED_BUILDING;
	}

	// The queue took the segment between the check above and the force itself: the user is
	// refused for the very same reason, so the very same code answers it.
	if ($outcome === SegmentDataBuilder::FORCE_HELD_BY_QUEUE)
	{
		return SnapshotResponse::REFUSED_IN_QUEUE;
	}

	if ($outcome === SegmentDataBuilder::FORCE_NOTHING_TO_REBUILD)
	{
		return SnapshotResponse::REFUSED_NOTHING_TO_REBUILD;
	}

	return null;
};

$actions[] = Controller\Action::create('actualizeSegment')->setHandler(
	function (HttpRequest $request, Controller\Response $response) use ($actualizeSegment, $actualizeRefusalMessages)
	{
		$content = $response->initContentJson();

		$refusalCode = $actualizeSegment((int)$request->get('GROUP_ID'));
		if ($refusalCode !== null)
		{
			$content->addError($actualizeRefusalMessages[$refusalCode], $refusalCode);

			return;
		}

		$content->add(SnapshotResponse::KEY_WAITING, true);
	}
);

$checker = CommonAjax\Checker::getViewSegmentPermissionChecker();
Controller\Listener::create()->addChecker($checker)->setActions($actions)->run();
