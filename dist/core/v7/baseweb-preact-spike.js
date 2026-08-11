import { h } from "preact";
import { useState } from "preact/hooks";
import BaseProvider from "baseui/helpers/base-provider.js";
import { LightTheme } from "baseui/themes/index.js";
import { Button } from "baseui/button/index.js";
import { FormControl } from "baseui/form-control/index.js";
import { Input } from "baseui/input/index.js";
import { StatefulMenu } from "baseui/menu/index.js";
import { StatefulSelect } from "baseui/select/index.js";
import { Modal, ModalBody, ModalButton, ModalFooter, ModalHeader } from "baseui/modal/index.js";
import { StatefulPopover } from "baseui/popover/index.js";
import { StatefulTooltip } from "baseui/tooltip/index.js";
import { StatefulDataTable, StringColumn } from "baseui/data-table/index.js";
import { Provider as StyletronProvider } from "styletron-react";
import { Client as StyletronClient } from "styletron-engine-atomic";
const baseProviderInterop = BaseProvider;
const BWBaseProvider = (typeof baseProviderInterop.default === "object"
    ? baseProviderInterop.default.default
    : baseProviderInterop.default) ?? BaseProvider;
const BWStyletronProvider = StyletronProvider;
const BWButton = Button;
const BWFormControl = FormControl;
const BWInput = Input;
const BWMenu = StatefulMenu;
const BWSelect = StatefulSelect;
const BWModal = Modal;
const BWModalBody = ModalBody;
const BWModalButton = ModalButton;
const BWModalFooter = ModalFooter;
const BWModalHeader = ModalHeader;
const BWPopover = StatefulPopover;
const BWTooltip = StatefulTooltip;
const BWDataTable = StatefulDataTable;
let browserEngine;
export function getBaseWebSpikeEngine() {
    browserEngine ??= new StyletronClient({ prefix: "asa-bw-" });
    return browserEngine;
}
export function BaseWebPreactProvider({ children, engine = getBaseWebSpikeEngine() }) {
    return h(BWStyletronProvider, { value: engine, children: h(BWBaseProvider, { theme: LightTheme, children }) });
}
const menuItems = [{ label: "Compose" }, { label: "Compile" }, { label: "Verify" }];
const selectOptions = [{ id: "Swiss" }, { id: "Brutalist" }, { id: "Deco" }];
const columns = [
    StringColumn({ title: "Component", mapDataToValue: (data) => data[0] }),
    StringColumn({ title: "Status", mapDataToValue: (data) => data[1] }),
];
const rows = [
    { id: 0, data: ["Hero", "compatible"] },
    { id: 1, data: ["Modal", "under test"] },
    { id: 2, data: ["DataTable", "under test"] },
];
function section(title, id, child) {
    return h("section", { class: "asa-v7-baseweb-spike-section", "data-spike": id }, [h("h2", {}, title), child]);
}
function SpikeContents({ includeDataTable = true }) {
    const [count, setCount] = useState(0);
    const [name, setName] = useState("");
    const [modalOpen, setModalOpen] = useState(false);
    const [menuChoice, setMenuChoice] = useState("None");
    const sections = [
        section("Button", "button", h("div", {}, [
            h(BWButton, { onClick: () => setCount((value) => value + 1), children: `Activation count ${count}` }),
        ])),
        section("Input + FormControl", "input", h(BWFormControl, {
            label: "Workspace name",
            children: h(BWInput, {
                value: name,
                onChange: (event) => setName(event.target.value),
                placeholder: "Atlas",
            }),
        })),
        section("Menu", "menu", h("div", {}, [
            h(BWMenu, {
                items: menuItems,
                onItemSelect: ({ item }) => setMenuChoice(item.label),
                overrides: { List: { style: { height: "150px" } } },
            }),
            h("output", { "data-testid": "menu-choice" }, `Selected: ${menuChoice}`),
        ])),
        section("Select", "select", h(BWSelect, {
            "aria-label": "Select an archetype",
            options: selectOptions,
            labelKey: "id",
            valueKey: "id",
        })),
        section("Modal", "modal", h("div", {}, [
            h(BWButton, { onClick: () => setModalOpen(true), children: "Open compatibility modal" }),
            h(BWModal, { isOpen: modalOpen, onClose: () => setModalOpen(false), children: [
                    h(BWModalHeader, { children: "Portal and focus gate" }),
                    h(BWModalBody, { children: "Focus must enter, remain operable, and return to the trigger." }),
                    h(BWModalFooter, { children: h(BWModalButton, { autoFocus: true, onClick: () => setModalOpen(false), children: "Confirm compatibility" }) }),
                ] }),
        ])),
        section("Popover + Tooltip", "popover", h("div", { style: "display:flex;gap:12px;align-items:center" }, [
            h(BWPopover, { accessibilityType: "tooltip", content: h("p", {}, "Popover portal is visible."), children: h(BWButton, { children: "Open popover" }) }),
            h(BWTooltip, { accessibilityType: "tooltip", content: "Tooltip portal is visible.", children: h("span", { tabIndex: 0, style: "text-decoration:underline" }, "Focus tooltip") }),
        ])),
    ];
    if (includeDataTable) {
        sections.push(section("DataTable", "data-table", h("div", { class: "asa-v7-baseweb-table" }, h(BWDataTable, { columns, rows, searchable: false }))));
    }
    return h("div", { class: "asa-v7-baseweb-spike", "data-testid": "baseweb-preact-spike" }, [
        h("style", {}, `.asa-v7-baseweb-spike{font-family:Arial,sans-serif;padding:24px;display:grid;gap:20px;background:#f6f6f6;color:#111}.asa-v7-baseweb-spike>h1{margin:0}.asa-v7-baseweb-spike-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}.asa-v7-baseweb-spike-section{min-width:0;padding:16px;background:#fff;border:1px solid #bbb}.asa-v7-baseweb-spike-section h2{font-size:16px;margin:0 0 12px}.asa-v7-baseweb-table{height:300px}`),
        h("h1", {}, "Base Web 18.2.0 / Preact compatibility gate"),
        h("div", { class: "asa-v7-baseweb-spike-grid" }, sections),
    ]);
}
/** Compatibility experiment only. This is not an ASA component contract or production adapter. */
export function BaseWebPreactSpike(props) {
    return h(BaseWebPreactProvider, { children: h(SpikeContents, props) });
}
//# sourceMappingURL=baseweb-preact-spike.js.map