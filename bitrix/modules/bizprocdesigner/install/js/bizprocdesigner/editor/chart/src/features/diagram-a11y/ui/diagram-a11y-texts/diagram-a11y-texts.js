import { Event } from 'main.core';
import { computed, type ComputedRef, onMounted, onUnmounted, watch } from 'ui.vue3';

import { announceSequence, cancelAnnounceSequence } from '../../../../shared/a11y/announce';
import {
	EDITOR_REGION_ID,
	getOrderedRegions,
	setRegionEnterHandler,
} from '../../../../shared/a11y/region-registry';
import { DIAGRAM_SUMMARY_DOM_ID } from '../../lib/node-dom-id';
import { type RelationEntry, useDiagramA11yStore } from '../../model/diagram-a11y-store';

type Props = {
	enabled: boolean,
};

type DiagramA11yTextsSetup = {
	summaryDomId: string,
	summaryText: ComputedRef<string>,
	relationEntries: ComputedRef<Array<RelationEntry>>,
};

/**
 * The texts of the diagram that live outside the canvas: the summary of the scheme, the first thing
 * a screen reader meets in the diagram region in the reading mode, and the hidden layer with the
 * description of the relations of every node the `aria-describedby` of the node points to.
 *
 * The layer is drawn next to the canvas rather than inside it, so a node the render optimization
 * unmounts leaves its description in place, and it is drawn whatever `enabled` says: a node on the
 * canvas never refers to a description that is missing. `enabled` only governs the summary - while
 * the scheme is loading or is not found there is nothing to sum up.
 *
 * The summary is also said once on every entry into the diagram region from the keyboard, through
 * the sequential announcement, so what is not said yet can be dropped. An entry is either the move
 * between regions landing on the diagram - its callback runs after the region name - or a focus
 * that `Tab` or `Shift+Tab` has brought into the region from outside it. A focus arriving on its own
 * - a click, a programmatic return, the cursor of VoiceOver - is not an entry. The rest of the
 * summary is dropped when the focus leaves for a node outside the region, when the summary is no
 * longer shown and when the texts are unmounted; a focus that goes nowhere (the window lost it) is
 * not a leave.
 */
// @vue/component
export const DiagramA11yTexts = {
	name: 'DiagramA11yTexts',
	props: {
		enabled: {
			type: Boolean,
			default: false,
		},
	},
	setup(props: Props): DiagramA11yTextsSetup
	{
		const diagramA11y = useDiagramA11yStore();

		// Read only when shown, so a scheme that is still loading builds no summary.
		const summaryText = computed((): string => (props.enabled ? diagramA11y.summaryText : ''));
		const relationEntries = computed((): Array<RelationEntry> => diagramA11y.relationEntries);

		// The focus a `Tab` moves arrives within the same task as the key: a focus of a later task is
		// no longer the work of the key.
		let tabPressed: boolean = false;
		let tabResetTimer: ?number = null;

		const getDiagramElement = (): ?HTMLElement => {
			const region = getOrderedRegions().find(({ id }) => id === EDITOR_REGION_ID.DIAGRAM);

			return region === undefined ? null : region.element;
		};

		const isInside = (element: HTMLElement, node: mixed): boolean => {
			return node instanceof Node && element.contains(node);
		};

		const onEnter = (): void => {
			if (props.enabled)
			{
				announceSequence(diagramA11y.summaryMessages);
			}
		};

		const clearTabPressed = (): void => {
			if (tabResetTimer !== null)
			{
				clearTimeout(tabResetTimer);
				tabResetTimer = null;
			}

			tabPressed = false;
		};

		const onKeydown = (event: KeyboardEvent): void => {
			if (event.key !== 'Tab' || event.ctrlKey || event.altKey || event.metaKey)
			{
				return;
			}

			clearTabPressed();
			tabPressed = true;
			tabResetTimer = setTimeout(clearTabPressed, 0);
		};

		const onFocusIn = (event: FocusEvent): void => {
			const element = getDiagramElement();

			if (
				tabPressed
				&& element !== null
				&& isInside(element, event.target)
				&& !isInside(element, event.relatedTarget)
			)
			{
				onEnter();
			}
		};

		const onFocusOut = (event: FocusEvent): void => {
			const element = getDiagramElement();

			if (
				element !== null
				&& isInside(element, event.target)
				&& event.relatedTarget instanceof Node
				&& !isInside(element, event.relatedTarget)
			)
			{
				cancelAnnounceSequence();
			}
		};

		watch(() => props.enabled, (enabled: boolean): void => {
			if (!enabled)
			{
				cancelAnnounceSequence();
			}
		});

		onMounted((): void => {
			setRegionEnterHandler(EDITOR_REGION_ID.DIAGRAM, onEnter);
			Event.bind(document, 'keydown', onKeydown, true);
			Event.bind(document, 'focusin', onFocusIn, true);
			Event.bind(document, 'focusout', onFocusOut, true);
		});

		onUnmounted((): void => {
			Event.unbind(document, 'keydown', onKeydown, true);
			Event.unbind(document, 'focusin', onFocusIn, true);
			Event.unbind(document, 'focusout', onFocusOut, true);
			clearTabPressed();
			setRegionEnterHandler(EDITOR_REGION_ID.DIAGRAM, null);
			cancelAnnounceSequence();
		});

		return {
			summaryDomId: DIAGRAM_SUMMARY_DOM_ID,
			summaryText,
			relationEntries,
		};
	},
	template: `
		<visually-hidden
			v-if="summaryText !== ''"
			:id="summaryDomId"
		>{{ summaryText }}</visually-hidden>
		<div
			class="editor-chart-diagram-a11y-relations"
			hidden
		>
			<span
				v-for="entry in relationEntries"
				:key="entry.domId"
				:id="entry.domId"
			>{{ entry.text }}</span>
		</div>
	`,
};
