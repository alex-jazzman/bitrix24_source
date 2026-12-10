import { Dom, Loc } from 'main.core';
import { defineComponent, nextTick, type PropType } from 'ui.vue3';
import 'ui.icon-set.outline';

import { fitPreview } from '../behavior/fit-preview';
import { learnThumbRatio, ratioOfThumb } from '../behavior/thumb-ratio';
import { type TocEntry } from '../behavior/use-document-toc';
import { type TocPreview } from '../types';

import '../styles/document-toc-preview.css';

// A card that only passes over a tick does not start drawing a diagram for it.
const TOC_PREVIEW_DRAW_DELAY = 150;

// What a section without text holds, named where its text would be.
const HOLDS_MESSAGES: Record<'image' | 'video' | 'diagram', string> = {
	image: 'NOTE_UI_DOCUMENT_TOC_PREVIEW_HOLDS_IMAGE',
	video: 'NOTE_UI_DOCUMENT_TOC_PREVIEW_HOLDS_VIDEO',
	diagram: 'NOTE_UI_DOCUMENT_TOC_PREVIEW_HOLDS_DIAGRAM',
};

// The first frame, a little past the start: a frame at zero is often black.
const VIDEO_FRAME_AT = '#t=0.1';

// The body of a preview as fitted beside a picture of these proportions: shown again, it is put back as it was.
const fittedBodies: WeakMap<TocPreview, { ratio: number | null, nodes: Node[] }> = new WeakMap();

type PreviewState = {
	preview: TocPreview | null,
	appear: boolean,
	drawTimer: number | null,
	ratio: number | null,
};

function formatDuration(seconds: number): string
{
	const minutes = Math.floor(seconds / 60);

	return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * The preview of a section beside its tick, a few lines: its name on a line of its own, under it the beginning of
 * its text with the picture it begins with on the side. The card is for the eye only: the rail tells assistive
 * technology the name.
 */
export const DocumentTocPreview = defineComponent({
	name: 'NoteDocumentTocPreview',
	props: {
		entries: {
			type: Array as PropType<TocEntry[]>,
			required: true,
		},
		index: {
			type: Number,
			default: -1,
		},
		shown: {
			type: Boolean,
			default: false,
		},
		previewOf: {
			type: Function,
			default: null,
		},
	},
	emits: ['rendered'],
	data(): PreviewState
	{
		return {
			preview: null,
			drawTimer: null,
			// The picture arrived while the card was shown, so it comes in rather than being there.
			appear: false,
			ratio: null,
		};
	},
	computed: {
		entry(): TocEntry | null
		{
			return this.entries[this.index] ?? null;
		},
		text(): string
		{
			const preview = this.preview;
			if (preview && preview.leadKind !== 'none')
			{
				return preview.lead;
			}

			// The picture beside the text shows what the section holds by itself.
			if (preview && !preview.bare)
			{
				return preview.thumb ? '' : this.stand();
			}

			const children = this.directChildren();
			if (children.length === 0)
			{
				return Loc.getMessage('NOTE_UI_DOCUMENT_TOC_PREVIEW_EMPTY') ?? '';
			}

			return Loc.getMessage('NOTE_UI_DOCUMENT_TOC_PREVIEW_SUBSECTIONS', { '#LIST#': children.join(', ') }) ?? '';
		},
		rich(): boolean
		{
			return Boolean(this.preview?.content);
		},
		hint(): boolean
		{
			return !this.preview || this.preview.leadKind === 'none' || this.preview.leadKind === 'figure';
		},
		thumb(): TocPreview['thumb']
		{
			return this.preview?.thumb ?? null;
		},
		// A video with no poster shows its first frame, without sound, controls or playing.
		frameSrc(): string
		{
			const thumb = this.thumb;

			return thumb?.kind === 'video' && !thumb.src && thumb.video
				? `${thumb.video.split('#')[0]}${VIDEO_FRAME_AT}`
				: ''
			;
		},
		duration(): string
		{
			return this.thumb?.duration ? formatDuration(this.thumb.duration) : '';
		},
		thumbStyle(): Record<string, string>
		{
			return this.ratio === null ? {} : { '--note-toc-preview-thumb-ratio': String(this.ratio) };
		},
		more(): string
		{
			const more = this.thumb?.more ?? 0;

			return more > 0 ? `+${more}` : '';
		},
	},
	watch: {
		index(): void
		{
			this.appear = false;
			this.render();
		},
		shown(shown: boolean): void
		{
			if (shown)
			{
				this.appear = false;
				this.render();
			}
			else
			{
				this.cancelDraw();
			}
		},
		entries(): void
		{
			this.render();
		},
	},
	mounted(): void
	{
		this.render();
	},
	beforeUnmount(): void
	{
		this.cancelDraw();
	},
	methods: {
		// What a section without text holds instead, named where its text would be.
		stand(): string
		{
			const kind = this.preview?.thumb?.kind ?? this.preview?.holds;
			const code = kind ? HOLDS_MESSAGES[kind] : 'NOTE_UI_DOCUMENT_TOC_PREVIEW_EMPTY';

			return Loc.getMessage(code) ?? '';
		},
		directChildren(): string[]
		{
			const entry = this.entry;
			if (!entry)
			{
				return [];
			}

			const children: TocEntry[] = [];
			for (let index = this.index + 1; index < this.entries.length; index++)
			{
				const next = this.entries[index];
				if (next.depth <= entry.depth)
				{
					break;
				}

				children.push(next);
			}

			const nearest = Math.min(...children.map((child: TocEntry) => child.depth));

			return children.filter((child: TocEntry) => child.depth === nearest).map((child: TocEntry) => child.text);
		},
		render(): void
		{
			this.preview = this.entry && this.previewOf ? this.previewOf(this.entry.slug) : null;
			const ratio = ratioOfThumb(this.preview?.thumb ?? null);
			this.ratio = ratio;
			this.scheduleDraw();
			const preview = this.preview;
			void nextTick(() => {
				if (this.preview !== preview)
				{
					return;
				}

				const box = this.$refs.rich;
				if (box instanceof HTMLElement)
				{
					this.fillBody(box, preview, ratio);
				}

				this.$emit('rendered');
			});
		},
		fillBody(box: HTMLElement, preview: TocPreview | null, ratio: number | null): void
		{
			const fitted = preview ? fittedBodies.get(preview) : undefined;
			Dom.clean(box);
			if (fitted && fitted.ratio === ratio)
			{
				fitted.nodes.forEach((node: Node) => Dom.append(node as HTMLElement, box));

				return;
			}

			if (preview?.content)
			{
				Dom.append(preview.content.cloneNode(true) as HTMLElement, box);
			}

			fitPreview(box);
			if (preview && this.preview === preview && this.ratio === ratio)
			{
				fittedBodies.set(preview, { ratio, nodes: [...box.childNodes] });
			}
		},
		// A picture drawn after the card has moved on, or gone, is kept by the editor for the next time.
		scheduleDraw(): void
		{
			this.cancelDraw();
			const draw = this.preview?.thumb?.pending ? this.preview.thumb.draw : null;
			if (!this.shown || !draw)
			{
				return;
			}

			const index = this.index;
			this.drawTimer = window.setTimeout(() => {
				this.drawTimer = null;
				void draw().then(() => {
					if (this.shown && this.index === index)
					{
						this.appear = true;
						this.render();
					}
				});
			}, TOC_PREVIEW_DRAW_DELAY);
		},
		// A picture whose proportions were not known comes in once loaded, in them; the text is fitted again beside it.
		learnRatio(event: Event): void
		{
			const thumb = this.thumb;
			if (!thumb || this.ratio !== null)
			{
				return;
			}

			learnThumbRatio(thumb, event.target);
			if (ratioOfThumb(thumb) !== null)
			{
				this.appear = true;
				this.render();
			}
		},
		cancelDraw(): void
		{
			if (this.drawTimer !== null)
			{
				window.clearTimeout(this.drawTimer);
				this.drawTimer = null;
			}
		},
	},
	// language=Vue
	template: `
		<div class="note-document-toc-preview" :class="{ '--shown': shown }" aria-hidden="true">
			<div class="note-document-toc-preview__title">{{ entry?.text }}</div>
			<div class="note-document-toc-preview__body">
				<div v-show="rich" ref="rich" class="note-document-toc-preview__text --doc" inert></div>
				<div v-if="!rich && text" class="note-document-toc-preview__text" :class="{ '--hint': hint }">
					{{ text }}
				</div>
			</div>
			<div
				v-if="thumb"
				class="note-document-toc-preview__thumb"
				:class="['--' + thumb.kind, { '--unknown': ratio === null }]"
				:style="thumbStyle"
			>
				<div class="note-document-toc-preview__frame" :class="{ '--appear': appear }">
					<img
						v-if="thumb.src"
						class="note-document-toc-preview__image"
						:src="thumb.src"
						alt=""
						draggable="false"
						@load="learnRatio"
					>
					<video
						v-else-if="frameSrc"
						class="note-document-toc-preview__image"
						:src="frameSrc"
						muted
						playsinline
						preload="metadata"
						disablepictureinpicture
						disableremoteplayback
						tabindex="-1"
						@loadedmetadata="learnRatio"
					></video>
					<span v-if="thumb.kind === 'video'" class="note-document-toc-preview__play">
						<span class="ui-icon-set --play-l"></span>
					</span>
					<span v-if="duration" class="note-document-toc-preview__badge --duration">{{ duration }}</span>
					<span v-if="more" class="note-document-toc-preview__badge --more">{{ more }}</span>
				</div>
			</div>
		</div>
	`,
});
