import { Loc } from 'main.core';
import { type Item } from 'ui.entity-selector';
import { defineComponent } from 'ui.vue3';
import { mapActions, mapState } from 'ui.vue3.pinia';

import { DOCUMENT_ENTITY_ID, DOCUMENT_SET_ENTITY_TYPE } from '../const';
import { type DocumentEntry, useHandOutStore } from '../store';
import { SelectorField, type SelectorFieldChip } from './selector-field';

const TEST_ID = 'sign-b2e-hand-out-documents';
const SELECTOR_CONTEXT = 'sign_b2e_hand_out_documents';
const ENTITIES = [{ id: DOCUMENT_ENTITY_ID }];

/**
 * What is handed out: templates and the sets they are grouped into (API-06). A template the officer may
 * not hand out never reaches the selector, so the field has no locked entries.
 */
export const DocumentsField = defineComponent({
	name: 'SignB2eHandOutDocumentsField',
	components: {
		SelectorField,
	},
	setup(): Object
	{
		return { TEST_ID, SELECTOR_CONTEXT, ENTITIES };
	},
	computed: {
		...mapState(useHandOutStore, ['documents', 'preselectedDocuments']),
		chips(): SelectorFieldChip[]
		{
			return this.documents.map((document: DocumentEntry): SelectorFieldChip => ({
				key: String(document.id),
				text: getChipText(document),
				itemId: [DOCUMENT_ENTITY_ID, document.id],
			}));
		},
	},
	methods: {
		...mapActions(useHandOutStore, ['setDocuments']),
		handleChange(items: Item[]): void
		{
			this.setDocuments(items.map((item: Item): DocumentEntry => toDocumentEntry(item)));
		},
	},
	template: `
		<SelectorField
			:test-id="TEST_ID"
			:selector-context="SELECTOR_CONTEXT"
			:entities="ENTITIES"
			:preselected="preselectedDocuments"
			:chips="chips"
			label-phrase="SIGN_B2E_HAND_OUT_DOCUMENTS_LABEL"
			selector-aria-phrase="SIGN_B2E_HAND_OUT_DOCUMENTS_SELECTOR_ARIA"
			select-aria-phrase="SIGN_B2E_HAND_OUT_DOCUMENTS_SELECT_ARIA"
			add-aria-phrase="SIGN_B2E_HAND_OUT_DOCUMENTS_ADD_ARIA"
			@change="handleChange"
		/>
	`,
});

/** A set says how many documents stand behind it; a single template speaks for itself. */
function getChipText(document: DocumentEntry): string
{
	if (!document.isSet)
	{
		return document.title;
	}

	return Loc.getMessage('SIGN_B2E_HAND_OUT_DOCUMENT_SET', {
		'#TITLE#': document.title,
		'#COUNT#': String(document.templateCount),
	}) ?? document.title;
}

/**
 * A set is one chip and many templates: the identifiers it stands for come with the item, so the field
 * never asks the server what a set consists of.
 */
function toDocumentEntry(item: Item): DocumentEntry
{
	const customData = item.getCustomData();
	const templateIds = (customData.get('templateIds') as number[] | undefined) ?? [];

	return {
		id: item.getId(),
		title: item.getTitle(),
		templateIds,
		templateCount: (customData.get('templateCount') as number | undefined) ?? templateIds.length,
		isSet: item.getEntityType() === DOCUMENT_SET_ENTITY_TYPE,
	};
}
