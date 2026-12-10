import { Loader } from 'main.loader';
import { Router } from 'crm.router';
import { LocMixin } from 'sign.v2.b2e.vue-util';
import './style.css';

const defaultLoaderSize = 40;
const compactLoaderSize = 28;

// @vue/component
export const DocumentPreview = {
	name: 'DocumentPreview',
	mixins: [LocMixin],
	props: {
		previewSrc: {
			type: String,
			required: true,
		},
		title: {
			type: String,
			required: false,
			default: '',
		},
		documentId: {
			type: Number,
			required: true,
		},
		previewImageClass: {
			type: String,
			required: false,
			default: '',
		},
		isIconVisible: {
			type: Boolean,
			required: false,
			default: false,
		},
		isExternalPreview: {
			type: Boolean,
			required: false,
			default: false,
		},
		isLoading: {
			type: Boolean,
			required: false,
			default: false,
		},
		loaderSize: {
			type: Number,
			required: false,
			default: defaultLoaderSize,
		},
	},
	emits: ['preview'],
	data(): Object
	{
		return {
			loader: null,
		};
	},
	watch: {
		isLoading(isLoading: boolean): void
		{
			this.syncLoader(isLoading);
		},
		loaderSize(size: number): void
		{
			this.loader?.setOptions({ size });
		},
	},
	mounted(): void
	{
		this.loader = new Loader({
			target: this.$refs.loaderHost,
			size: this.loaderSize > 0 ? this.loaderSize : defaultLoaderSize,
		});
		this.syncLoader(this.isLoading);
	},
	beforeUnmount(): void
	{
		this.loader?.destroy();
		this.loader = null;
	},
	methods: {
		syncLoader(isLoading: boolean): void
		{
			if (!this.loader || !this.$refs.loaderHost)
			{
				return;
			}

			if (isLoading)
			{
				void this.loader.show(this.$refs.loaderHost);

				return;
			}

			void this.loader.hide();
		},
		previewDocument(): Promise
		{
			if (this.isLoading)
			{
				return Promise.resolve();
			}

			if (this.isExternalPreview)
			{
				this.$emit('preview');

				return Promise.resolve();
			}

			if (this.documentId < 1)
			{
				return Promise.resolve();
			}

			return Router.openSlider(
				`/sign/b2e/preview/0/?documentId=${this.documentId}&noRedirect=Y`,
				{ width: 800, cacheable: false },
			);
		},
	},
	template: `
		<div
			class="sign-b2e_document_preview_container"
			:class="{ '--loading': isLoading }"
			:aria-busy="isLoading ? 'true' : 'false'"
			data-testid="sign-b2e-document-preview"
		>
			<button
				v-if="isIconVisible && !isLoading"
				type="button"
				@click="previewDocument()"
				class="sign-b2e_document_preview_icon"
				:aria-label="loc('SIGN_V2_B2E_DOCUMENT_PREVIEW_OPEN_TITLE')"
				data-testid="sign-b2e-document-preview-open-btn"
			></button>
			<img
				v-if="previewSrc"
				@click="previewDocument()"
				:class="previewImageClass"
				:src="previewSrc"
				:alt="title"
				data-testid="sign-b2e-document-preview-image"
			>
			<span
				ref="loaderHost"
				class="sign-b2e_document_preview_loader"
				:class="{ '--visible': isLoading }"
				aria-hidden="true"
				data-testid="sign-b2e-document-preview-loader"
			></span>
		</div>	
	`,
};

export { compactLoaderSize };
