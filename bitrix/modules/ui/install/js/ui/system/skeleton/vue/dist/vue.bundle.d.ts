/* eslint-disable */
declare global {
	namespace BX.UI.System.Skeleton.Vue {
		const BLine: {
			props: {
				width: {
					type: NumberConstructor;
					default: undefined;
				};
				height: {
					type: NumberConstructor;
					default: undefined;
				};
				radius: {
					type: NumberConstructor;
					default: undefined;
				};
			};
			data(): {
				isMounted: boolean;
			};
			mounted(this: BLineInstance): void;
			updated(this: BLineInstance): void;
			methods: {
				render(this: BLineInstance): HTMLElement;
			};
			template: string;
		};

		const BCircle: {
			components: {
				BLine: {
					props: {
						width: {
							type: NumberConstructor;
							default: undefined;
						};
						height: {
							type: NumberConstructor;
							default: undefined;
						};
						radius: {
							type: NumberConstructor;
							default: undefined;
						};
					};
					data(): {
						isMounted: boolean;
					};
					mounted(this: {
						width?: number;
						height?: number;
						radius?: number;
						isMounted: boolean;
						line?: HTMLElement;
						$refs: {
							line: HTMLElement;
						};
						render(): HTMLElement;
					}): void;
					updated(this: {
						width?: number;
						height?: number;
						radius?: number;
						isMounted: boolean;
						line?: HTMLElement;
						$refs: {
							line: HTMLElement;
						};
						render(): HTMLElement;
					}): void;
					methods: {
						render(this: {
							width?: number;
							height?: number;
							radius?: number;
							isMounted: boolean;
							line?: HTMLElement;
							$refs: {
								line: HTMLElement;
							};
							render(): HTMLElement;
						}): HTMLElement;
					};
					template: string;
				};
			};
			props: {
				size: {
					type: NumberConstructor;
					default: number;
				};
			};
			template: string;
		};

		const Circle: typeof BCircle;
	}
}

type BLineInstance = {
	width?: number;
	height?: number;
	radius?: number;
	isMounted: boolean;
	line?: HTMLElement;
	$refs: {
		line: HTMLElement;
	};
	render(): HTMLElement;
};

export {};
