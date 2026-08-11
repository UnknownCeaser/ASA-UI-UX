import { type ComponentChildren, type VNode } from "preact";
import { Client as StyletronClient } from "styletron-engine-atomic";
export declare function getBaseWebSpikeEngine(): StyletronClient;
export interface BaseWebPreactProviderProps {
    children: ComponentChildren;
    engine?: StyletronClient;
}
export declare function BaseWebPreactProvider({ children, engine }: BaseWebPreactProviderProps): VNode<any>;
export interface BaseWebPreactSpikeProps {
    includeDataTable?: boolean;
}
/** Compatibility experiment only. This is not an ASA component contract or production adapter. */
export declare function BaseWebPreactSpike(props: BaseWebPreactSpikeProps): VNode<any>;
//# sourceMappingURL=baseweb-preact-spike.d.ts.map