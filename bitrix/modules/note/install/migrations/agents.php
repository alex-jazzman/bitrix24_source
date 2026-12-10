<?php

use Bitrix\Main\UpdateSystem\Migration;
use Bitrix\Note\Infrastructure\Agent\Access\AccessRequestCleanupAgent;
use Bitrix\Note\Infrastructure\Agent\Document\JournalCompactionAgent;
use Bitrix\Note\Infrastructure\Agent\Freshness\DerivedProjectionAgent;
use Bitrix\Note\Infrastructure\Agent\Link\DocumentLinkBackfillAgent;
use Bitrix\Note\Infrastructure\Agent\Notification\NotificationDrainAgent;
use Bitrix\Note\Infrastructure\Agent\RecycleBin\RecycleBinCleanupAgent;
use Bitrix\Note\Infrastructure\Agent\Template\TemplatesCollectionAgent;
use Bitrix\Note\Infrastructure\Agent\Version\VersionCleanupAgent;

$agent = Migration::getInstance()->agent();

$agent->add([AccessRequestCleanupAgent::class, 'run'], 7200, false);
$agent->add([RecycleBinCleanupAgent::class, 'run'], 7200, false);
$agent->add([VersionCleanupAgent::class, 'run'], 7200, false);

// Permanent freshness agent: drains the IS_DERIVED_STALE dirty queue and rebuilds search +
// link indexes for the touched documents. Registered unconditionally (no kill-switch) like the drainer.
$agent->add([DerivedProjectionAgent::class, 'run'], 300, false);
// SubtreeAclReconcileAgent and OwnedMoveContinuationAgent are deliberately absent: each registers
// itself on demand - a grant above the widen threshold, a move of my own documents that did not fit
// into one request - and drops its row as soon as the work is done. Adding either here would
// resurrect a background tick that has nothing to do on an idle portal.

// Literal 300 = NotificationDrainAgent::AGENT_INTERVAL, spelled out rather than read: migrations
// run before the module is loaded, so note lib classes aren't autoloadable yet. The
// note:activity_enabled kill-switch is checked inside the tick, so registration is unconditional.
$agent->add([NotificationDrainAgent::class, 'run'], 300, false);

// One-time pass filling the link index for content written before the feature; it removes
// itself as soon as the scan reaches the end. On a fresh install that is the very first tick — there
// is nothing to index — so the row costs one empty scan and disappears. An already installed portal
// never replays install migrations, so the same registration is repeated in the updater.
$agent->add([DocumentLinkBackfillAgent::class, 'run'], 300, false);

// One-time creation of the hidden base of templates; removes itself once the base exists.
$agent->add([TemplatesCollectionAgent::class, 'run'], 60, false);
// Literal 86400: one pass a day over the journals nobody folds, a full batch asks for the next one sooner itself.
// RestContentEdit is checked inside the run, so the registration is unconditional.
$agent->add([JournalCompactionAgent::class, 'run'], 86400, false);
