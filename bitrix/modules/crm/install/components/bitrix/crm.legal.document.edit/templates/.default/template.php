<?php

declare(strict_types=1);

if (!defined('B_PROLOG_INCLUDED') || B_PROLOG_INCLUDED !== true || !isset($arResult['VIEW']))
{
	return;
}

\Bitrix\Main\UI\Extension::load('crm.legal-document');
$mountId = 'crm-legal-card-' . bin2hex(random_bytes(6));
$bootstrap = [
	'mountId' => $mountId,
	'view' => $arResult['VIEW'],
	'actions' => [
		'get' => 'crm.v2.LegalRegistry.Catalog.get',
		'schema' => 'crm.v2.LegalRegistry.Catalog.schema',
		'save' => 'crm.v2.LegalRegistry.Catalog.save',
		'list' => 'crm.v2.LegalRegistry.Catalog.list',
		'publish' => 'crm.v2.LegalRegistry.Catalog.publish',
		'archiveVersion' => 'crm.v2.LegalRegistry.Catalog.archiveVersion',
		'createDraft' => 'crm.v2.LegalRegistry.Catalog.createDraft',
	],
];
$json = json_encode($bootstrap, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE
	| JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_INVALID_UTF8_SUBSTITUTE);
?>
<div id="<?= htmlspecialcharsbx($mountId) ?>"></div>
<script>
BX.ready(function() {
	const bootstrap = <?= $json ?>;
	const container = document.getElementById(bootstrap.mountId);
	if (!container || !BX.Crm || !BX.Crm.LegalDocument) { return; }
	const current = {
		documentId: bootstrap.view.snapshot.documentId,
		versionId: bootstrap.view.snapshot.versionId,
		revision: bootstrap.view.snapshot.revision,
	};
	const onSaved = function(saved) {
		if (!saved || (current.documentId && current.documentId !== saved.documentId)) { return; }
		current.documentId = saved.documentId;
		current.versionId = saved.versionId;
		current.revision = saved.revision;
		const url = new URL(window.location.href);
		url.searchParams.set('documentId', String(saved.documentId));
		url.searchParams.set('versionId', String(saved.versionId));
		window.history.replaceState(window.history.state, '', url.toString());
	};
	const reportError = function(error) {
		window.alert(error && error.message ? error.message : BX.message('CRM_LEGAL_DOCUMENT_SAVE_ERROR_ARIA'));
	};
	const run = function(request, done) {
		request.then(function(result) {
			if (!result || !Array.isArray(result.errors) || result.errors.length > 0) {
				reportError(result && result.errors ? result.errors[0] : null);
				return;
			}
			done(result.data);
		}).catch(reportError);
	};
	const transition = function(operation) {
		if (!current.documentId || !current.versionId || !current.revision) { return; }
		const request = operation === 'publish'
			? BX.Crm.LegalDocument.publishCard(bootstrap.actions,
				current.documentId, current.versionId, current.revision)
			: BX.Crm.LegalDocument.archiveVersion(bootstrap.actions,
				current.documentId, current.versionId, current.revision);
		run(request, function() { window.location.reload(); });
	};
	BX.Crm.LegalDocument.mountCard(container, bootstrap.view, {
		actions: bootstrap.actions,
		onSaved: onSaved,
		onOpenVersion: function(versionId) {
			if (!current.documentId || !Number.isSafeInteger(versionId) || versionId <= 0
				|| !bootstrap.view.versions.some(function(version) { return version.id === versionId; })) { return; }
			const url = new URL(window.location.href);
			url.searchParams.set('documentId', String(current.documentId));
			url.searchParams.set('versionId', String(versionId));
			window.location.assign(url.toString());
		},
		onPublish: function() { transition('publish'); },
		onArchiveVersion: function() { transition('archive'); },
		onNewDraft: function() {
			if (!current.documentId || !current.versionId) { return; }
			run(BX.Crm.LegalDocument.createDraft(bootstrap.actions,
				current.documentId, current.versionId), function(data) {
				if (!data || !data.versionId) { return; }
				const url = new URL(window.location.href);
				url.searchParams.set('documentId', String(data.documentId));
				url.searchParams.set('versionId', String(data.versionId));
				window.location.assign(url.toString());
			});
		},
		closeSlider: function() {
			const slider = BX.SidePanel && BX.SidePanel.Instance.getSliderByWindow(window);
			if (slider) { slider.close(); }
		},
	});
});
</script>
