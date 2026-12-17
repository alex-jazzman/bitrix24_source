/* eslint-disable */
declare global {
	namespace BX.Disk.DockedUploaderInternal.Component {
		type OverallView = {
			total: number;
			uploaded: number;
			remaining: number;
			status: string;
			running?: boolean;
			waiting?: boolean;
		};

		/**
		 * Byte-based aggregate progress with a short status. The byte numbers come live from
		 * the store (owner: transport bytes + committed; other tabs/restore: the contract
		 * aggregate) - progress is by data volume, not file count. The status token and the
		 * remaining count are widget-derived and passed in.
		 */
		const OverallProgress: BX.Vue3.DefineComponent<BX.Vue3.ExtractPropTypes<{
			overall: {
				type: BX.Vue3.PropType<OverallView>;
				required: true;
			};
			wordingInStrip: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>, {}, {}, {
			percent(): number;
			hasAlertFill(): boolean;
			hasAlertText(): boolean;
			isMoving(): boolean;
			isIndeterminate(): boolean;
			trackClass(): string;
			fillClass(): string;
			statusClass(): string;
			percentText(): string;
			onFillClip(): Record<string, string>;
			volumeText(): string;
			isWordingInStrip(): boolean;
			remainingText(): string;
			statusText(): string;
			overallProgress: () => import("disk.docked-uploader.internal.lib.progress").ByteProgress;
		}, {}, BX.Vue3.ComponentOptionsMixin, BX.Vue3.ComponentOptionsMixin, {}, string, BX.Vue3.PublicProps, Readonly<BX.Vue3.ExtractPropTypes<{
			overall: {
				type: BX.Vue3.PropType<OverallView>;
				required: true;
			};
			wordingInStrip: {
				type: BooleanConstructor;
				default: boolean;
			};
		}>> & Readonly<{}>, {
			wordingInStrip: boolean;
		}, {}, {
			TextXs: {
				extends: {
					name: string;
					inheritAttrs: boolean;
					props: {
						size: {
							type: StringConstructor;
							required: boolean;
							validator: (value: string) => boolean;
						};
						accent: {
							type: BooleanConstructor;
							default: boolean;
						};
						tag: {
							type: StringConstructor;
							default: string;
						};
						align: {
							type: StringConstructor;
							default: null;
							validator: (value: string | null) => boolean;
						};
						transform: {
							type: StringConstructor;
							default: null;
							validator: (value: string | null) => boolean;
						};
						wrap: {
							type: StringConstructor;
							default: null;
							validator: (value: string | null) => boolean;
						};
						className: {
							type: (ArrayConstructor | ObjectConstructor | StringConstructor)[];
							default: null;
						};
					};
					computed: {
						classes(this: any): Array<string | Record<string, unknown>>;
					};
					template: string;
				};
				props: {
					size: {
						default: string;
					};
				};
			};
		}, {}, string, BX.Vue3.ComponentProvideOptions, true, {}, any>;
	}
}

export {};
