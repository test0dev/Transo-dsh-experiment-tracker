import { responsibleKey, withResponsible } from "../sampleResponsible.ts";
import registrationStyles from "../registration.module.css";
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import * as P from "@deepseek-ai/dsh-client-ui-primitives";
import { Button, Checkbox, Input, Menu, Modal, PathLabel, Pill, StateDot, Tag, Toast } from "@deepseek-ai/dsh-client-ui-primitives";
import { createPortal } from "react-dom";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
// src/client/copy/en.ts
const enCopy = {
	"equipment.all": "All",
	"equipment.barcode": "Barcode",
	"equipment.barcode-blank-automatic": "Barcode (blank = automatic)",
	"equipment.cancel": "Cancel",
	"equipment.cancel-reservation": "Cancel reservation",
	"equipment.cancelled": "Cancelled",
	"equipment.category": "Category",
	"equipment.cost": "Cost",
	"equipment.current-use": "Current use",
	"equipment.edit": "Edit",
	"equipment.edit-equipment": "Edit equipment",
	"equipment.end": "End",
	"equipment.end-maintenance": "End maintenance",
	"equipment.end-use": "End use",
	"equipment.equipment-status": "Equipment status",
	"equipment.id": "ID",
	"equipment.in-use": "in use",
	"equipment.kind": "Kind",
	"equipment.label": "Label",
	"equipment.location": "Location",
	"equipment.maintain": "Maintain",
	"equipment.maintenance": "Maintenance",
	"equipment.maintenance-2": "Maintenance",
	"equipment.model": "Model",
	"equipment.name": "Name",
	"equipment.next": "Next",
	"equipment.no-equipment-yet-register-one": "No equipment yet: register one",
	"equipment.no-records-yet": "No records yet",
	"equipment.no-reservations": "No reservations",
	"equipment.note": "Note",
	"equipment.ongoing": "ongoing",
	"equipment.owner": "Owner",
	"equipment.purpose": "Purpose",
	"equipment.reason": "Reason",
	"equipment.register": "Register",
	"equipment.register-2": "Register",
	"equipment.register-equipment": "Register equipment",
	"equipment.registered": "Registered",
	"equipment.reservations": "Reservations",
	"equipment.reserve": "Reserve",
	"equipment.reserve-equipment": "Reserve equipment",
	"equipment.reserved": "Reserved",
	"equipment.reserved-by": "Reserved by",
	"equipment.result": "Result",
	"equipment.retire": "Retire",
	"equipment.retire-equipment": "Retire equipment",
	"equipment.retire-reason": "Retire reason",
	"equipment.retry": "Retry",
	"equipment.samples-ids-comma-separated": "Samples (ids, comma separated)",
	"equipment.save": "Save",
	"equipment.saved": "Saved",
	"equipment.search-equipment": "Search equipment",
	"equipment.search-equipment-enter-to-scan": "Search equipment, Enter to scan",
	"equipment.serial": "Serial",
	"equipment.service-calibration-repair": "service / calibration / repair",
	"equipment.start": "Start",
	"equipment.start-2": "Start",
	"equipment.start-use": "Start use",
	"equipment.usage": "Usage",
	"equipment.user": "User",
	"error.conflict": "Conflict",
	"error.internal": "Internal error",
	"error.invalid": "Invalid input",
	"error.io": "Read/write failed",
	"error.locked": "Data directory busy",
	"error.not-found": "Not found",
	"error.state": "Not allowed in this state",
	"label.approval-requested": "Approval requested",
	"label.approve": "Approve",
	"label.available": "Available",
	"label.beaker": "Beaker",
	"label.biohazard": "Biohazard",
	"label.booked": "Booked",
	"label.cabinet": "Cabinet",
	"label.cancel": "Cancel",
	"label.cell": "Cell",
	"label.compound": "Compound",
	"label.derive": "Derive",
	"label.derived-children": "Derived children",
	"label.discard": "Discard",
	"label.discarded": "Discarded",
	"label.dispense": "Dispense",
	"label.dispensed": "Dispensed",
	"label.drop": "Drop",
	"label.drops": "Drops",
	"label.flask": "Flask",
	"label.fridge": "Fridge",
	"label.in-stock": "In stock",
	"label.in-transit": "In transit",
	"label.in-use": "In use",
	"label.issue": "Issue",
	"label.maintenance": "Maintenance",
	"label.microscope": "Microscope",
	"label.molecule": "Molecule",
	"label.overridden-reservation": "Overridden reservation",
	"label.pending": "Pending",
	"label.pipette": "Pipette",
	"label.rack": "Rack",
	"label.reject": "Reject",
	"label.remove": "Remove",
	"label.retired": "Retired",
	"label.return": "Return",
	"label.return-2": "Return",
	"label.returned": "Returned",
	"label.ring": "Ring",
	"label.scrap": "Scrap",
	"label.shelf": "Shelf",
	"label.start-maintenance": "Start maintenance",
	"label.stocktake": "Stocktake",
	"label.store": "Store",
	"label.syringe": "Syringe",
	"label.thermometer": "Thermometer",
	"label.tissue": "Tissue",
	"label.transfer": "Transfer",
	"label.vial": "Vial",
	"label.virus": "Virus",
	"materials.active": "Active",
	"materials.active-2": "Active",
	"materials.alerts-and-to-dos": "Alerts and to-dos",
	"materials.allow-an-expired-batch": "Allow an expired batch",
	"materials.approval": "Approval",
	"materials.approve": "Approve",
	"materials.approved": "Approved",
	"materials.balance": "Balance",
	"materials.base-unit": "Base unit",
	"materials.batches": "Batches",
	"materials.blank-computed-from-shelf-life": "Blank = computed from shelf life",
	"materials.code": "Code",
	"materials.counted-quantity": "Counted quantity",
	"materials.create": "Create",
	"materials.created": "Created",
	"materials.critical": "Critical",
	"materials.critical-2": "Critical",
	"materials.critical-issue-needs-approval": "Critical (issue needs approval)",
	"materials.depleted": "Depleted",
	"materials.e-g-box-12-case": "e.g. box=12, case=144",
	"materials.edit-material": "Edit material",
	"materials.expired": "Expired",
	"materials.expiring": "Expiring",
	"materials.expiry": "Expiry",
	"materials.expiry-2": "Expiry",
	"materials.inactive": "Inactive",
	"materials.location": "Location",
	"materials.lot": "Lot",
	"materials.lot-no": "Lot no.",
	"materials.low": "Low",
	"materials.low-stock": "Low stock",
	"materials.manufactured": "Manufactured",
	"materials.material-filter": "Material filter",
	"materials.min-stock": "Min stock",
	"materials.min-stock-base-unit": "Min stock (base unit)",
	"materials.new-material": "New material",
	"materials.next-expiry": "Next expiry",
	"materials.no-batches-yet-receive-stock": "No batches yet; receive stock first",
	"materials.no-materials-yet-create-the": "No materials yet: create the master data first",
	"materials.now": "now",
	"materials.on-hand": "On hand",
	"materials.quantity": "Quantity",
	"materials.quantity-blank-all": "Quantity (blank = all)",
	"materials.reason": "Reason",
	"materials.reason-2": "Reason",
	"materials.receive": "Receive",
	"materials.received": "Received",
	"materials.reference": "Reference",
	"materials.reject": "Reject",
	"materials.rejected": "Rejected",
	"materials.scrapped": "Scrapped",
	"materials.search-material-lot-enter-to": "Search material/lot, Enter to scan",
	"materials.search-materials": "Search materials",
	"materials.shelf-life-days": "Shelf life (days)",
	"materials.status": "Status",
	"materials.stock": "Stock",
	"materials.submitted-for-approval": "Submitted for approval",
	"materials.supplier": "Supplier",
	"materials.transactions": "Transactions",
	"materials.unit": "Unit",
	"materials.units": "Units",
	"materials.units-name-base-units-comma": "Units (name=base units, comma separated)",
	"page.lab-materials": "Lab materials",
	"panel.cannot-reach-the-plugin-host": "Cannot reach the plugin host (is it loaded?)",
	"panel.equipment": "Equipment",
	"panel.lab-materials": "Lab materials",
	"panel.materials": "Materials",
	"panel.samples": "Samples",
	"panel.settings": "Settings",
	"samples.all-types": "All types",
	"samples.circulation-log": "Circulation log",
	"samples.clear": "Clear",
	"samples.clear-position-filter": "Clear position filter",
	"samples.count": "Count",
	"samples.count-bulk-register": "Count (bulk register)",
	"samples.delete-current-view": "Delete current view",
	"samples.derived": "derived",
	"samples.discard-reason": "Discard reason",
	"samples.edit-sample": "Edit sample",
	"samples.holder": "Holder",
	"samples.labels": "Labels",
	"samples.lineage": "Lineage",
	"samples.more": "More",
	"samples.more-derived": "{count} more derived samples",
	"samples.name-blank-numbered": "Name (blank = numbered)",
	"samples.no-samples-match": "No samples match",
	"samples.none": "None",
	"samples.not-enough-free-positions": "Not enough free positions",
	"samples.or-into-position": "Or into position",
	"samples.parent": "parent",
	"samples.position": "Position",
	"samples.position-only-when-count-is": "Position (only when count is 1)",
	"samples.position-when-count-is-1": "Position (when count is 1)",
	"samples.project": "Project",
	"samples.quantity": "Quantity",
	"samples.reason": "Reason",
	"samples.recipient": "Recipient",
	"samples.refresh": "Refresh",
	"samples.register-samples": "Register samples",
	"samples.return-into-position-optional": "Return into position (optional)",
	"samples.samples-view": "Samples view",
	"samples.save-filter-as-view": "Save filter as view",
	"samples.save-filter-view": "Save filter view",
	"samples.saved-views": "Saved views",
	"samples.search-name-barcode-enter-to": "Search name/barcode, Enter to scan",
	"samples.search-samples": "Search samples",
	"samples.select": "Select",
	"samples.selected-count": "{count} selected",
	"samples.showing-count": "Showing {shown} of {total}",
	"samples.some-failed": "Some failed",
	"samples.start-position-filled-in-order": "Start position (filled in order)",
	"samples.storage": "Storage",
	"samples.tags-comma-separated": "Tags (comma separated)",
	"samples.to-person": "To (person)",
	"samples.type": "Type",
	"samples.view-deleted": "View deleted",
	"samples.view-name": "View name",
	"samples.view-saved": "View saved",
	"settings.add": "Add",
	"settings.add-field": "Add field",
	"settings.add-preset-fields": "Add preset fields",
	"settings.add-sample-type": "Add sample type",
	"settings.applies-to": "Applies to",
	"settings.apply-to-sample-types-materials": "Apply to sample types, materials, batches, documents and equipment; deleting a field does not migrate existing data.",
	"settings.batch": "Batch",
	"settings.batches-close-to-expiry-are": "Batches close to expiry are flagged on the Materials tab.",
	"settings.change-it-with-the-datadir": "Change it with the dataDir plugin option or the LAB_MATERIALS_DATA_DIR environment variable.",
	"settings.check": "Check",
	"settings.check-and-fix": "Check and fix",
	"settings.check-file-integrity-repair-indexes": "Check file integrity, repair indexes or export everything.",
	"settings.check-integrity": "Check integrity",
	"settings.choice": "Choice",
	"settings.command-line": "Command line",
	"settings.custom-fields": "Custom fields",
	"settings.data-directory": "Data directory",
	"settings.data-location": "Data location",
	"settings.data-tools": "Data tools",
	"settings.date": "Date",
	"settings.days-ahead": "Days ahead",
	"settings.delete": "Delete",
	"settings.document": "Document",
	"settings.download-one-json-file-with": "Download one JSON file with every record.",
	"settings.each-sample-type-can-carry": "Each sample type can carry its own fields. Edit a row to change its icon.",
	"settings.edit-sample-type": "Edit sample type",
	"settings.everything-is-stored-as-local": "Everything is stored as local JSON files; back it up or use the CLI to read and write it.",
	"settings.expiry-alert": "Expiry alert",
	"settings.expiry-warning-days": "Warn {days} days before a batch expires",
	"settings.export-data": "Export data",
	"settings.export-json": "Export JSON",
	"settings.fields": "Fields",
	"settings.fixed": "fixed",
	"settings.fixes-whatever-can-be-repaired": "Fixes whatever can be repaired safely.",
	"settings.for-scripts-and-agents-prints": "For scripts and agents; prints a uniform JSON envelope.",
	"settings.general": "General",
	"settings.icon": "Icon",
	"settings.key": "Key",
	"settings.key-letters-digits-underscore": "Key (letters, digits, underscore)",
	"settings.label": "Label",
	"settings.label-2": "Label",
	"settings.material": "Material",
	"settings.name": "Name",
	"settings.no-custom-fields-yet": "No custom fields yet",
	"settings.no-permission-checks-stored-in": "No permission checks; stored in this browser only.",
	"settings.no-problems-found": "No problems found",
	"settings.no-sample-types": "No sample types",
	"settings.not-configured": "Not configured",
	"settings.number": "Number",
	"settings.operator": "Operator",
	"settings.operator-name": "Operator name",
	"settings.options-comma-separated": "Options (comma separated)",
	"settings.options-for-sample-holders-equipment": "Options for sample holders, equipment users and similar pickers.",
	"settings.people": "People",
	"settings.plugin-info-is-unavailable": "Plugin info is unavailable",
	"settings.preset-types-and-fields-added": "Preset types and fields added (nothing overwritten)",
	"settings.problems": "Problems",
	"settings.project-code": "Project code",
	"settings.project-codes-tag-the-owner": "Project codes tag the owner of samples, stock issues and equipment use.",
	"settings.projects": "Projects",
	"settings.read-only-lists-broken-references": "Read-only: lists broken references, duplicate numbers and similar problems.",
	"settings.reference-data": "Reference data",
	"settings.remove": "Remove",
	"settings.required": "Required",
	"settings.result": "Result",
	"settings.sample": "Sample",
	"settings.sample-types": "Sample types",
	"settings.settings-categories": "Settings categories",
	"settings.skills": "Skills",
	"settings.storage-index": "Storage index",
	"settings.text": "Text",
	"settings.the-fridge-cabinet-shelf-position": "The fridge / cabinet / shelf / position tree is maintained under Samples → Storage.",
	"settings.unit-choices": "Unit / choices",
	"settings.unknown-sample-type": "Unknown sample type",
	"settings.warning-lead-time": "Warning lead time",
	"settings.written-to-the-audit-trail": "Written to the audit trail to tell who did what.",
	"settings.yes": "Yes",
	"settings.yes-no": "Yes/No",
	"shell.lab": "Lab",
	"shell.local-management-of-samples-materials": "Local management of samples, materials and equipment",
	"storage.add-positions-in-bulk": "Add positions in bulk",
	"storage.added": "Added",
	"storage.all-fridges": "All fridges",
	"storage.capacity": "Capacity {capacity}",
	"storage.capacity-each": "Capacity each",
	"storage.capacity-items": "Capacity (items)",
	"storage.children-count": "{count} {kind}(s)",
	"storage.delete-empty-it-first": "Delete (empty it first)",
	"storage.delete-holds-samples": "Delete (holds samples)",
	"storage.delete-node": "Delete node",
	"storage.deleted": "Deleted",
	"storage.edit-name-and-capacity": "Edit name and capacity",
	"storage.fridges": "Fridges",
	"storage.more-actions": "More actions",
	"storage.name-prefix": "Name prefix",
	"storage.no-cabinet-in-this-fridge": "No cabinet in this fridge yet. Add one, then shelves inside it.",
	"storage.no-fridge-yet-add-a": "No fridge yet. Add a fridge first, then cabinets, shelves and positions.",
	"storage.no-position-on-this-shelf": "No position on this shelf yet. A position is where a sample actually sits; add several at once.",
	"storage.no-shelf-in-this-cabinet": "No shelf in this cabinet yet. Add one, then positions on it.",
	"storage.occupied": "Occupied",
	"storage.open": "Open",
	"storage.rename": "Rename",
	"storage.storage-path": "Storage path",
	"storage.total-count-hint": "{count} in total · open one to manage cabinets, shelves and positions",
	"storage.view-samples": "View samples",
	"type.sample-type-icons": "Sample type icons",
	"ui.close": "Close",
	"ui.loading": "Loading",
	"ui.print": "Print",
	"ui.select": "Select"
};
// src/client/copy/zh.ts
/**
* 中文 copy for the lab plugin. Single source for all UI text;
* keys are domain-scoped and the English-derived slug is only a stable name, not the copy.
* Keep this file and en.ts in the same key order; the typed `CopyKey` enforces parity.
*/
const zhCopy = {
	"equipment.all": "全部",
	"equipment.barcode": "条码",
	"equipment.barcode-blank-automatic": "条码（留空自动生成）",
	"equipment.cancel": "取消预约",
	"equipment.cancel-reservation": "取消预约",
	"equipment.cancelled": "已取消",
	"equipment.category": "分类",
	"equipment.cost": "费用",
	"equipment.current-use": "当前使用",
	"equipment.edit": "编辑",
	"equipment.edit-equipment": "编辑设备",
	"equipment.end": "结束",
	"equipment.end-maintenance": "结束维护",
	"equipment.end-use": "结束使用",
	"equipment.equipment-status": "设备状态",
	"equipment.id": "编号",
	"equipment.in-use": "使用中",
	"equipment.kind": "类型",
	"equipment.label": "标签",
	"equipment.location": "位置",
	"equipment.maintain": "维护/校准",
	"equipment.maintenance": "维护记录",
	"equipment.maintenance-2": "维护/校准",
	"equipment.model": "型号",
	"equipment.name": "名称",
	"equipment.next": "下次预约",
	"equipment.no-equipment-yet-register-one": "没有设备：点击“登记设备”",
	"equipment.no-records-yet": "暂无记录",
	"equipment.no-reservations": "没有预约",
	"equipment.note": "备注",
	"equipment.ongoing": "进行中",
	"equipment.owner": "负责人",
	"equipment.purpose": "用途",
	"equipment.reason": "停用原因",
	"equipment.register": "登记设备",
	"equipment.register-2": "登记",
	"equipment.register-equipment": "登记设备",
	"equipment.registered": "已登记",
	"equipment.reservations": "预约",
	"equipment.reserve": "预约",
	"equipment.reserve-equipment": "预约设备",
	"equipment.reserved": "已预约",
	"equipment.reserved-by": "预约人",
	"equipment.result": "结果",
	"equipment.retire": "停用",
	"equipment.retire-equipment": "停用设备",
	"equipment.retire-reason": "停用原因",
	"equipment.retry": "重试",
	"equipment.samples-ids-comma-separated": "关联样品（编号，逗号分隔）",
	"equipment.save": "保存",
	"equipment.saved": "已保存",
	"equipment.search-equipment": "搜索设备",
	"equipment.search-equipment-enter-to-scan": "搜索设备，回车扫码",
	"equipment.serial": "序列号",
	"equipment.service-calibration-repair": "保养 / 校准 / 维修",
	"equipment.start": "开始",
	"equipment.start-2": "开始维护",
	"equipment.start-use": "开始使用",
	"equipment.usage": "使用记录",
	"equipment.user": "使用人",
	"error.conflict": "冲突",
	"error.internal": "内部错误",
	"error.invalid": "参数有误",
	"error.io": "读写失败",
	"error.locked": "数据目录被占用",
	"error.not-found": "未找到",
	"error.state": "状态不允许",
	"label.approval-requested": "提交审批",
	"label.approve": "通过",
	"label.available": "可用",
	"label.beaker": "烧杯",
	"label.biohazard": "生物危害",
	"label.booked": "已预约",
	"label.cabinet": "柜",
	"label.cancel": "取消",
	"label.cell": "细胞",
	"label.compound": "化合物",
	"label.derive": "衍生",
	"label.derived-children": "已衍生子样品",
	"label.discard": "废弃",
	"label.discarded": "已废弃",
	"label.dispense": "分发",
	"label.dispensed": "已分发",
	"label.drop": "液滴",
	"label.drops": "多液滴",
	"label.flask": "锥形瓶",
	"label.fridge": "冰箱",
	"label.in-stock": "在库",
	"label.in-transit": "流转中",
	"label.in-use": "使用中",
	"label.issue": "领用",
	"label.maintenance": "维护中",
	"label.microscope": "显微镜",
	"label.molecule": "分子",
	"label.overridden-reservation": "冲突预约被取消",
	"label.pending": "待审批",
	"label.pipette": "移液器",
	"label.rack": "试管架",
	"label.reject": "退回",
	"label.remove": "删除",
	"label.retired": "已停用",
	"label.return": "退库",
	"label.return-2": "归还",
	"label.returned": "已归还",
	"label.ring": "环状",
	"label.scrap": "报废",
	"label.shelf": "层架",
	"label.start-maintenance": "开始维护",
	"label.stocktake": "盘点",
	"label.store": "入库存放",
	"label.syringe": "注射器",
	"label.thermometer": "温度计",
	"label.tissue": "组织",
	"label.transfer": "转移",
	"label.vial": "样品管",
	"label.virus": "病毒",
	"materials.active": "在用",
	"materials.active-2": "启用",
	"materials.alerts-and-to-dos": "预警与待办",
	"materials.allow-an-expired-batch": "允许领用过期批次",
	"materials.approval": "审批",
	"materials.approve": "批准",
	"materials.approved": "已批准",
	"materials.balance": "结存",
	"materials.base-unit": "基础单位",
	"materials.batches": "批次",
	"materials.blank-computed-from-shelf-life": "留空则按保质期推算",
	"materials.code": "编码",
	"materials.counted-quantity": "盘点数量",
	"materials.create": "创建",
	"materials.created": "已创建",
	"materials.critical": "关键物料",
	"materials.critical-2": "关键",
	"materials.critical-issue-needs-approval": "关键物料（领用需审批）",
	"materials.depleted": "已用完",
	"materials.e-g-box-12-case": "例：盒=12, 箱=144",
	"materials.edit-material": "编辑物料",
	"materials.expired": "已过期",
	"materials.expiring": "临期",
	"materials.expiry": "效期",
	"materials.expiry-2": "有效期至",
	"materials.inactive": "停用",
	"materials.location": "存放位置",
	"materials.lot": "批号",
	"materials.lot-no": "批号",
	"materials.low": "低库存",
	"materials.low-stock": "低库存",
	"materials.manufactured": "生产日期",
	"materials.material-filter": "物料筛选",
	"materials.min-stock": "安全库存",
	"materials.min-stock-base-unit": "安全库存（基础单位）",
	"materials.new-material": "新建物料",
	"materials.next-expiry": "最近效期",
	"materials.no-batches-yet-receive-stock": "还没有批次，先入库",
	"materials.no-materials-yet-create-the": "没有物料：点击“新建物料”建立主数据",
	"materials.now": "当前",
	"materials.on-hand": "在库",
	"materials.quantity": "数量",
	"materials.quantity-blank-all": "数量（留空为全部）",
	"materials.reason": "报废原因",
	"materials.reason-2": "驳回原因",
	"materials.receive": "入库",
	"materials.received": "已入库",
	"materials.reference": "单据号",
	"materials.reject": "驳回",
	"materials.rejected": "已驳回",
	"materials.scrapped": "已报废",
	"materials.search-material-lot-enter-to": "搜索物料/批号，回车扫码",
	"materials.search-materials": "搜索物料",
	"materials.shelf-life-days": "保质期（天）",
	"materials.status": "状态",
	"materials.stock": "库存",
	"materials.submitted-for-approval": "已提交审批",
	"materials.supplier": "供应商",
	"materials.transactions": "出入库记录",
	"materials.unit": "单位",
	"materials.units": "换算单位",
	"materials.units-name-base-units-comma": "换算单位（名称=基础单位数，逗号分隔）",
	"page.lab-materials": "实验室物料",
	"panel.cannot-reach-the-plugin-host": "无法连接插件服务（host 未加载？）",
	"panel.equipment": "设备",
	"panel.lab-materials": "实验室物料管理",
	"panel.materials": "物料",
	"panel.samples": "样品",
	"panel.settings": "设置",
	"samples.all-types": "全部类型",
	"samples.circulation-log": "流转记录",
	"samples.clear": "清除",
	"samples.clear-position-filter": "清除位置筛选",
	"samples.count": "数量",
	"samples.count-bulk-register": "数量（批量登记）",
	"samples.delete-current-view": "删除当前视图",
	"samples.derived": "衍生",
	"samples.discard-reason": "废弃原因",
	"samples.edit-sample": "编辑样品",
	"samples.holder": "持有人",
	"samples.labels": "标签",
	"samples.lineage": "衍生关系",
	"samples.more": "更多",
	"samples.more-derived": "另有 {count} 个衍生样品",
	"samples.name-blank-numbered": "名称（留空则自动编号）",
	"samples.no-samples-match": "没有符合条件的样品",
	"samples.none": "无",
	"samples.not-enough-free-positions": "可用位置不足",
	"samples.or-into-position": "或转入位置",
	"samples.parent": "上游",
	"samples.position": "位置",
	"samples.position-only-when-count-is": "位置（仅数量为 1 时）",
	"samples.position-when-count-is-1": "存放位置（数量为 1 时）",
	"samples.project": "项目",
	"samples.quantity": "数量/体积",
	"samples.reason": "废弃原因",
	"samples.recipient": "领用人",
	"samples.refresh": "刷新",
	"samples.register-samples": "登记样品",
	"samples.return-into-position-optional": "归还入位置（可选）",
	"samples.samples-view": "样品视图",
	"samples.save-filter-as-view": "保存当前筛选为视图",
	"samples.save-filter-view": "保存筛选视图",
	"samples.saved-views": "筛选视图",
	"samples.search-name-barcode-enter-to": "搜索名称/条码，回车扫码",
	"samples.search-samples": "搜索样品",
	"samples.select": "选择",
	"samples.selected-count": "已选 {count} 个",
	"samples.showing-count": "仅显示前 {shown} 条，共 {total} 条",
	"samples.some-failed": "部分失败",
	"samples.start-position-filled-in-order": "起始位置（按顺序自动排位）",
	"samples.storage": "存储",
	"samples.tags-comma-separated": "标签（逗号分隔）",
	"samples.to-person": "转给（人员）",
	"samples.type": "类型",
	"samples.view-deleted": "已删除视图",
	"samples.view-name": "视图名称",
	"samples.view-saved": "已保存视图",
	"settings.add": "添加",
	"settings.add-field": "新增字段",
	"settings.add-preset-fields": "补全预设字段",
	"settings.add-sample-type": "新增样品类型",
	"settings.applies-to": "适用对象",
	"settings.apply-to-sample-types-materials": "适用于样品类型、物料、批次、单据和设备；删除字段不会迁移已有数据。",
	"settings.batch": "批次",
	"settings.batches-close-to-expiry-are": "批次临近到期时在物料页提醒。",
	"settings.change-it-with-the-datadir": "在插件配置中设置 dataDir，或设置环境变量 LAB_MATERIALS_DATA_DIR 可更换位置。",
	"settings.check": "检查",
	"settings.check-and-fix": "检查并修复",
	"settings.check-file-integrity-repair-indexes": "检查文件完整性、修复索引，或导出全部数据。",
	"settings.check-integrity": "检查完整性",
	"settings.choice": "选项",
	"settings.command-line": "命令行",
	"settings.custom-fields": "自定义字段",
	"settings.data-directory": "数据目录",
	"settings.data-location": "数据位置",
	"settings.data-tools": "数据维护",
	"settings.date": "日期",
	"settings.days-ahead": "提前天数",
	"settings.delete": "删除",
	"settings.document": "单据",
	"settings.download-one-json-file-with": "下载包含全部记录的 JSON 文件。",
	"settings.each-sample-type-can-carry": "每种样品类型可以有自己的字段。点一行的编辑可以更换图标。",
	"settings.edit-sample-type": "编辑样品类型",
	"settings.everything-is-stored-as-local": "所有数据以 JSON 文件保存在本机，可直接备份或用命令行读写。",
	"settings.expiry-alert": "效期预警",
	"settings.expiry-warning-days": "批次到期前 {days} 天开始预警",
	"settings.export-data": "导出数据",
	"settings.export-json": "导出 JSON",
	"settings.fields": "字段数",
	"settings.fixed": "已修复",
	"settings.fixes-whatever-can-be-repaired": "自动修复能安全修复的问题。",
	"settings.for-scripts-and-agents-prints": "供脚本与 Agent 调用，输出统一的 JSON。",
	"settings.general": "通用",
	"settings.icon": "图标",
	"settings.key": "标识",
	"settings.key-letters-digits-underscore": "标识（字母数字下划线）",
	"settings.label": "名称",
	"settings.label-2": "显示名称",
	"settings.material": "物料",
	"settings.name": "姓名",
	"settings.no-custom-fields-yet": "还没有自定义字段",
	"settings.no-permission-checks-stored-in": "不做权限控制；只保存在本机浏览器。",
	"settings.no-problems-found": "数据完整，没有发现问题",
	"settings.no-sample-types": "尚无样品类型",
	"settings.not-configured": "尚未配置",
	"settings.number": "数字",
	"settings.operator": "操作人",
	"settings.operator-name": "操作人姓名",
	"settings.options-comma-separated": "选项（逗号分隔）",
	"settings.options-for-sample-holders-equipment": "用于样品持有人、设备使用人等下拉选择。",
	"settings.people": "人员",
	"settings.plugin-info-is-unavailable": "无法读取插件信息",
	"settings.preset-types-and-fields-added": "已补全预设类型与字段（不覆盖已有）",
	"settings.problems": "发现问题",
	"settings.project-code": "项目代码",
	"settings.project-codes-tag-the-owner": "项目代码用于标记样品、领用与设备使用的归属。",
	"settings.projects": "项目",
	"settings.read-only-lists-broken-references": "只读检查，列出引用丢失、重复编号等问题。",
	"settings.reference-data": "基础数据",
	"settings.remove": "移除",
	"settings.required": "必填",
	"settings.result": "检查结果",
	"settings.sample": "样品",
	"settings.sample-types": "样品类型",
	"settings.settings-categories": "设置分类",
	"settings.skills": "技能",
	"settings.storage-index": "存放位置索引",
	"settings.text": "文本",
	"settings.the-fridge-cabinet-shelf-position": "冰箱 / 柜 / 层架 / 位置 四级树，在「样品 → 存放位置」中维护。",
	"settings.unit-choices": "单位 / 选项",
	"settings.unknown-sample-type": "样品类型不存在",
	"settings.warning-lead-time": "提前预警天数",
	"settings.written-to-the-audit-trail": "写入审计记录，用来区分谁做了什么。",
	"settings.yes": "是",
	"settings.yes-no": "是/否",
	"shell.lab": "实验室",
	"shell.local-management-of-samples-materials": "样品、物料与设备的本地管理",
	"storage.add-positions-in-bulk": "批量添加位置",
	"storage.added": "已添加",
	"storage.all-fridges": "全部冰箱",
	"storage.capacity": "容量 {capacity}",
	"storage.capacity-each": "每位容量",
	"storage.capacity-items": "容量（个）",
	"storage.children-count": "{count} 个{kind}",
	"storage.delete-empty-it-first": "删除（需先清空下级）",
	"storage.delete-holds-samples": "删除（位置上有样品）",
	"storage.delete-node": "删除节点",
	"storage.deleted": "已删除",
	"storage.edit-name-and-capacity": "编辑名称与容量",
	"storage.fridges": "冰箱",
	"storage.more-actions": "更多操作",
	"storage.name-prefix": "名称前缀",
	"storage.no-cabinet-in-this-fridge": "这台冰箱里还没有柜。添加柜后，再往里加层架。",
	"storage.no-fridge-yet-add-a": "还没有冰箱。先添加一台冰箱，再逐级添加柜、层架和位置。",
	"storage.no-position-on-this-shelf": "这个层架上还没有位置。位置是样品实际存放的最小单位，可以批量添加。",
	"storage.no-shelf-in-this-cabinet": "这个柜里还没有层架。添加层架后，再往里加位置。",
	"storage.occupied": "已占用",
	"storage.open": "进入",
	"storage.rename": "重命名",
	"storage.storage-path": "存放位置层级",
	"storage.total-count-hint": "共 {count} 台 · 进入冰箱后可管理柜、层架与位置",
	"storage.view-samples": "查看样品",
	"type.sample-type-icons": "样品类型图标",
	"ui.close": "关闭",
	"ui.loading": "加载中",
	"ui.print": "打印",
	"ui.select": "请选择"
};
// src/client/i18n.ts
/**
* The one entry point for lab UI copy and language-dependent formatting.
*
* All copy lives in `copy/zh.ts` and `copy/en.ts`. Components call {@link t} with a
* {@link CopyKey}; the key set is type-checked against both dictionaries. The active
* language is Transo's own UI language (the `locale` service), never the OS or browser
* language. React roots that render copy call {@link useLabLocale} so they re-render on switch.
*/
/** Set by {@link bindLabLocale}; until then copy is read from the English dictionary. */
let translate;
/** Transo's active locale id; English until the host reports one. */
let activeLocale = "en";
const listeners = /* @__PURE__ */ new Set();
/** Whether the active Transo locale is Chinese (any `zh*` id). */
function isZhActive() {
	return activeLocale.toLowerCase().startsWith("zh");
}
function interpolate(template, params) {
	if (params === void 0) return template;
	return template.replace(/\{(\w+)\}/g, (match, name) => name in params ? String(params[name]) : match);
}
/**
* Translate a lab copy key in the active Transo locale.
* @param key - a key from the copy dictionaries.
* @param params - values for `{name}` placeholders in the copy.
* @returns the localized string.
*/
function t(key, params) {
	if (translate !== void 0) return translate(key, params);
	return interpolate(enCopy[key], params);
}
function applyActive(active) {
	if (active === activeLocale) return;
	activeLocale = active;
	for (const fn of listeners) fn();
}
/** Embedded bundles follow their owner without registering a duplicate locale namespace. */
function followLabLanguage(locale) {
	const refresh = () => applyActive(locale.getSnapshot().active);
	translate = (key, params) => interpolate((isZhActive() ? zhCopy : enCopy)[key], params);
	refresh();
	const unsubscribe = locale.subscribe(refresh);
	return () => {
		unsubscribe();
		translate = void 0;
	};
}
function subscribeLabLocale(fn) {
	listeners.add(fn);
	return () => {
		listeners.delete(fn);
	};
}
/**
* Subscribe a React component to the active Transo locale. Call it in each root that
* renders lab copy so the subtree re-renders when the user switches language.
* @returns the active locale id.
*/
function useLabLocale() {
	return useSyncExternalStore(subscribeLabLocale, () => activeLocale);
}
const sampleStatusLabel = (s) => ({
	registered: t("equipment.registered"),
	in_stock: t("label.in-stock"),
	dispensed: t("label.dispensed"),
	in_transit: t("label.in-transit"),
	returned: t("label.returned"),
	discarded: t("label.discarded")
})[s] ?? s;
const equipmentStatusLabel = (s) => ({
	available: t("label.available"),
	in_use: t("label.in-use"),
	maintenance: t("label.maintenance"),
	retired: t("label.retired")
})[s] ?? s;
const typeIconLabel = (s) => ({
	vial: t("label.vial"),
	droplet: t("label.drop"),
	droplets: t("label.drops"),
	microscope: t("label.microscope"),
	cell: t("label.cell"),
	dna: "DNA",
	pipette: t("label.pipette"),
	molecule: t("label.molecule"),
	flask: t("label.flask"),
	beaker: t("label.beaker"),
	rack: t("label.rack"),
	syringe: t("label.syringe"),
	virus: t("label.virus"),
	brain: t("label.tissue"),
	biohazard: t("label.biohazard"),
	pill: t("label.compound"),
	ring: t("label.ring"),
	thermometer: t("label.thermometer")
})[s] ?? s;
const txLabel = (s) => ({
	receive: t("materials.receive"),
	issue: t("label.issue"),
	return: t("label.return"),
	stocktake: t("label.stocktake"),
	scrap: t("label.scrap")
})[s] ?? s;
const storageKindLabel = (s) => ({
	fridge: t("label.fridge"),
	cabinet: t("label.cabinet"),
	shelf: t("label.shelf"),
	position: t("samples.position")
})[s] ?? s;
const actionLabel = (s) => ({
	register: t("equipment.register-2"),
	store: t("label.store"),
	dispense: t("label.dispense"),
	transfer: t("label.transfer"),
	return: t("label.return-2"),
	discard: t("label.discard"),
	derive: t("label.derive"),
	update: t("equipment.edit"),
	create: t("materials.create"),
	"derive-parent": t("label.derived-children"),
	approve: t("label.approve"),
	reject: t("label.reject"),
	cancel: t("label.cancel"),
	reserve: t("equipment.reserve"),
	"override-cancel": t("label.overridden-reservation"),
	request: t("label.approval-requested"),
	add: t("settings.add"),
	remove: t("label.remove"),
	"use-start": t("equipment.start-use"),
	"use-end": t("equipment.end-use"),
	"maintain-start": t("label.start-maintenance"),
	"maintain-end": t("equipment.end-maintenance"),
	retire: t("equipment.retire"),
	receive: t("materials.receive"),
	issue: t("label.issue"),
	stocktake: t("label.stocktake"),
	scrap: t("label.scrap")
})[s] ?? s;
/** Status label from any entity's status vocabulary. */
const anyStatusLabel = (s) => {
	for (const f of [sampleStatusLabel, equipmentStatusLabel]) {
		const label = f(s);
		if (label !== s) return label;
	}
	return {
		pending: t("label.pending"),
		approved: t("materials.approved"),
		rejected: t("materials.rejected"),
		booked: t("label.booked")
	}[s] ?? s;
};
const CODE_LABELS = {
	invalid: "error.invalid",
	not_found: "error.not-found",
	conflict: "error.conflict",
	state: "error.state",
	locked: "error.locked",
	io: "error.io",
	internal: "error.internal"
};
/** Localized lead line for an error code; the server message follows as detail. */
function errorLead(code) {
	const key = CODE_LABELS[code];
	return key === void 0 ? code : t(key);
}
function formatDateTime(iso) {
	if (iso === void 0 || iso === "") return "";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toLocaleString(isZhActive() ? "zh-CN" : "en-US", {
		hour12: false,
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit"
	});
}
function formatDate(iso) {
	if (iso === void 0 || iso === "") return "";
	return iso.slice(0, 10);
}
function formatQty(n) {
	return Number(n.toFixed(6)).toLocaleString(isZhActive() ? "zh-CN" : "en-US", { maximumFractionDigits: 6 });
}
// src/shared/protocol.ts
const API_PREFIX = "/api/transo-lab-materials";
const ROUTES = {
	command: `${API_PREFIX}/cmd`,
	info: `${API_PREFIX}/info`,
	events: `${API_PREFIX}/events`
};
// src/client/api.ts
/** Fetch + SSE helpers for the lab routes (work over browser HTTP and the Electron fetch bridge). */
/**
* Run one lab command through the host route.
* @param command - registry key such as `samples.list`.
* @param params - command parameters.
* @param operator - audit label for this call.
* @param signal - optional abort signal.
* @returns the unwrapped data or a structured error; network failures become `io` errors.
*/
async function callCommand(command, params, operator, signal) {
	try {
		const response = await fetch(ROUTES.command, {
			method: "POST",
			credentials: "same-origin",
			headers: {
				"content-type": "application/json",
				accept: "application/json"
			},
			body: JSON.stringify({
				command,
				params,
				operator
			}),
			signal: signal ?? null
		});
		const text = await response.text();
		let envelope;
		try {
			envelope = JSON.parse(text);
		} catch {
			envelope = void 0;
		}
		if (envelope === void 0) return {
			ok: false,
			error: {
				code: "io",
				message: `HTTP ${String(response.status)}`
			}
		};
		if (envelope.ok) return {
			ok: true,
			data: envelope.data
		};
		return {
			ok: false,
			error: envelope.error ?? {
				code: "internal",
				message: `HTTP ${String(response.status)}`
			}
		};
	} catch (error) {
		if (error instanceof DOMException && error.name === "AbortError") return {
			ok: false,
			error: {
				code: "aborted",
				message: "aborted"
			}
		};
		return {
			ok: false,
			error: {
				code: "io",
				message: error instanceof Error ? error.message : String(error)
			}
		};
	}
}
async function fetchInfo(signal) {
	try {
		const response = await fetch(ROUTES.info, {
			credentials: "same-origin",
			signal: signal ?? null
		});
		return response.ok ? await response.json() : void 0;
	} catch {
		return;
	}
}
/** Read the SSE stream until it ends or aborts; resolves when the stream closes. */
async function consumeEvents(signal, onEvent) {
	const response = await fetch(ROUTES.events, {
		credentials: "same-origin",
		headers: { accept: "text/event-stream" },
		signal
	});
	if (!response.ok || response.body === null) throw new Error(`events HTTP ${String(response.status)}`);
	const reader = response.body.getReader();
	const decoder = new TextDecoder();
	let buffer = "";
	try {
		for (;;) {
			const { value, done } = await reader.read();
			if (done) break;
			buffer += decoder.decode(value, { stream: true });
			let boundary = buffer.indexOf("\n\n");
			while (boundary !== -1) {
				const frame = buffer.slice(0, boundary);
				buffer = buffer.slice(boundary + 2);
				const data = frame.split(/\r?\n/).filter((line) => line.startsWith("data:")).map((line) => line.slice(5).trimStart()).join("\n");
				if (data !== "") try {
					onEvent(JSON.parse(data));
				} catch {}
				boundary = buffer.indexOf("\n\n");
			}
		}
	} finally {
		await reader.cancel().catch(() => void 0);
	}
}
// src/core/enums.ts
/** Status enums shared by the core and the browser client; must stay free of Node imports. */
const SAMPLE_STATUSES = [
	"registered",
	"in_stock",
	"dispensed",
	"in_transit",
	"returned",
	"discarded"
];
const EQUIPMENT_STATUSES = [
	"available",
	"in_use",
	"maintenance",
	"retired"
];
/** Icon keys a sample type may carry. The browser draws each from the vendored Lucide science set. */
const SAMPLE_TYPE_ICONS = [
	"vial",
	"droplet",
	"droplets",
	"microscope",
	"cell",
	"dna",
	"pipette",
	"molecule",
	"flask",
	"beaker",
	"rack",
	"syringe",
	"virus",
	"brain",
	"biohazard",
	"pill",
	"ring",
	"thermometer"
];
/** Type-key fragment to icon, so a category keeps its own glyph even when no icon was saved. */
const ICON_BY_KEYWORD = [
	["general", "vial"],
	["serum", "droplet"],
	["blood", "droplet"],
	["plasma", "droplets"],
	["tissue", "microscope"],
	["organ", "brain"],
	["cell", "cell"],
	["plasmid", "ring"],
	["dna", "dna"],
	["rna", "pipette"],
	["protein", "molecule"],
	["peptide", "molecule"],
	["antibody", "syringe"],
	["virus", "virus"],
	["reagent", "flask"],
	["chemical", "flask"]
];
/** Icon for a sample type that has none, or whose saved icon is no longer in the set. */
function defaultTypeIcon(key) {
	const k = key.toLowerCase();
	const hit = ICON_BY_KEYWORD.find(([word]) => k.includes(word));
	if (hit !== void 0) return hit[1];
	let h = 0;
	for (const ch of k) h = h * 31 + ch.charCodeAt(0) >>> 0;
	const pool = SAMPLE_TYPE_ICONS.filter((i) => i !== "vial");
	return pool[h % pool.length];
}
function isSampleTypeIcon(value) {
	return typeof value === "string" && SAMPLE_TYPE_ICONS.includes(value);
}
// src/client/formKit.ts
/** Field builders that adapt to the configured reference data (projects, people). */
const NONE = {
	value: "",
	label: "—"
};
/** Project picker when projects are configured, free text otherwise. */
// Tracker supplies the canonical project IDs and labels for the embedded Lab view.
export const TrackerProjects = createContext([]);
function projectField(schema, extra = {}) {
  const projects = schema?.trackerProjects ?? [];
  const options = [NONE, ...projects.map(p => ({value:p.id, label:p.name + " · " + p.id.slice(0,8)}))];
  if (extra.initial && !options.some(o => o.value === extra.initial))
    options.push({value: extra.initial, label: extra.initial});
  return {key:"project", label:t("samples.project"), kind:"select", options, ...extra};
}
/** Person picker when people are configured, free text otherwise. */
function personField(schema, key, label, extra = {}) {
	const people = schema?.people ?? [];
	const base = {
		key,
		label
	};
	if (people.length === 0) return {
		...base,
		...extra
	};
	return {
		...base,
		kind: "select",
		options: [NONE, ...people.map((p) => ({
			value: p,
			label: p
		}))],
		...extra
	};
}
function tagsOf(v) {
	return Array.isArray(v) ? v.join(", ") : "";
}
// src/client/model.ts
/** Shared client model: the LabApi handed to every view, the schema payload and the query hook. */
function formatError(error) {
	return `${errorLead(error.code)}: ${error.message}`;
}
/**
* Fetch a read command and keep it fresh as `lab.rev` changes. Previous data stays visible during refetch.
* @param lab - the shared api.
* @param command - read command key.
* @param params - parameters; `undefined` skips the fetch.
*/
function useQuery(lab, command, params) {
	const key = JSON.stringify(params ?? null);
	const [data, setData] = useState(void 0);
	const [error, setError] = useState(void 0);
	const [loading, setLoading] = useState(params !== void 0);
	const [tick, setTick] = useState(0);
	const operator = useRef(lab.operator);
	operator.current = lab.operator;
	useEffect(() => {
		if (params === void 0) {
			setLoading(false);
			return;
		}
		const controller = new AbortController();
		callCommand(command, params, operator.current, controller.signal).then((result) => {
			if (controller.signal.aborted) return;
			if (result.ok) {
				setData(result.data);
				setError(void 0);
			} else setError(result.error);
			setLoading(false);
		});
		return () => {
			controller.abort();
		};
	}, [
		command,
		key,
		lab.rev,
		tick
	]);
	return {
		data,
		error,
		loading,
		reload: useCallback(() => {
			setTick((n) => n + 1);
		}, [])
	};
}
/** Custom field definitions that apply to a sample type. */
function sampleFieldDefs(schema, type) {
	return ((schema?.customFields.sampleTypes ?? {})[type ?? "general"]?.fields ?? []).filter(f => f.key !== responsibleKey);
}
// src/client/primitives.ts
/**
* Single import point for every Transo Reasona UI primitive this plugin composes.
* The host provides the real module at runtime; the installed typings may lag the host, so
* primitives that newer hosts add are resolved by name with a primitive-only fallback.
*/
const exported = P;
typeof exported.InlineEditor === "function" && exported.InlineEditor;
/** Resolve a product icon by its export name; missing names render nothing instead of crashing. */
function icon(name, size = 16) {
	const Component = exported[name];
	if (typeof Component !== "function") return null;
	return createElement(Component, { size });
}
const ICON = {
	plus: "IconPlusOutlineRegular",
	search: "IconSearchOutlineRegular",
	refresh: "IconRefreshOutlineRegular",
	trash: "IconTrashOutlineRegular",
	edit: "IconEditOutlineRegular",
	close: "IconCloseOutlineRegular",
	check: "IconCheckOutlineRegular",
	folder: "IconFolderCloseRegular",
	folderOpen: "IconFolderOpenRegular",
	link: "IconLinkOutlineRegular",
	list: "IconFlatListOutlineRegular",
	data: "IconDatabaseOutlineRegular",
	settings: "IconSettingsOutlineRegular",
	checklist: "IconChecklistOutlineRegular",
	warning: "IconWarningOutlineRegular",
	clock: "IconClockOutlineRegular",
	user: "IconUserOutlineRegular",
	download: "IconDownloadOutlineRegular",
	copy: "IconCopyOutlineRegular",
	tree: "IconWorkspaceTreeOutlineRegular",
	more: "IconEllipsisOutlineRegular",
	info: "IconInfoOutlineRegular",
	archive: "IconArchiveOutlineRegular"
};
// node_modules/.pnpm/qrcode-generator@2.0.4/node_modules/qrcode-generator/dist/qrcode.mjs
/**
* qrcode
* @param typeNumber 1 to 40
* @param errorCorrectionLevel 'L','M','Q','H'
*/
const qrcode = function(typeNumber, errorCorrectionLevel) {
	const PAD0 = 236;
	const PAD1 = 17;
	let _typeNumber = typeNumber;
	const _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
	let _modules = null;
	let _moduleCount = 0;
	let _dataCache = null;
	const _dataList = [];
	const _this = {};
	const makeImpl = function(test, maskPattern) {
		_moduleCount = _typeNumber * 4 + 17;
		_modules = function(moduleCount) {
			const modules = new Array(moduleCount);
			for (let row = 0; row < moduleCount; row += 1) {
				modules[row] = new Array(moduleCount);
				for (let col = 0; col < moduleCount; col += 1) modules[row][col] = null;
			}
			return modules;
		}(_moduleCount);
		setupPositionProbePattern(0, 0);
		setupPositionProbePattern(_moduleCount - 7, 0);
		setupPositionProbePattern(0, _moduleCount - 7);
		setupPositionAdjustPattern();
		setupTimingPattern();
		setupTypeInfo(test, maskPattern);
		if (_typeNumber >= 7) setupTypeNumber(test);
		if (_dataCache == null) _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
		mapData(_dataCache, maskPattern);
	};
	const setupPositionProbePattern = function(row, col) {
		for (let r = -1; r <= 7; r += 1) {
			if (row + r <= -1 || _moduleCount <= row + r) continue;
			for (let c = -1; c <= 7; c += 1) {
				if (col + c <= -1 || _moduleCount <= col + c) continue;
				if (0 <= r && r <= 6 && (c == 0 || c == 6) || 0 <= c && c <= 6 && (r == 0 || r == 6) || 2 <= r && r <= 4 && 2 <= c && c <= 4) _modules[row + r][col + c] = true;
				else _modules[row + r][col + c] = false;
			}
		}
	};
	const getBestMaskPattern = function() {
		let minLostPoint = 0;
		let pattern = 0;
		for (let i = 0; i < 8; i += 1) {
			makeImpl(true, i);
			const lostPoint = QRUtil.getLostPoint(_this);
			if (i == 0 || minLostPoint > lostPoint) {
				minLostPoint = lostPoint;
				pattern = i;
			}
		}
		return pattern;
	};
	const setupTimingPattern = function() {
		for (let r = 8; r < _moduleCount - 8; r += 1) {
			if (_modules[r][6] != null) continue;
			_modules[r][6] = r % 2 == 0;
		}
		for (let c = 8; c < _moduleCount - 8; c += 1) {
			if (_modules[6][c] != null) continue;
			_modules[6][c] = c % 2 == 0;
		}
	};
	const setupPositionAdjustPattern = function() {
		const pos = QRUtil.getPatternPosition(_typeNumber);
		for (let i = 0; i < pos.length; i += 1) for (let j = 0; j < pos.length; j += 1) {
			const row = pos[i];
			const col = pos[j];
			if (_modules[row][col] != null) continue;
			for (let r = -2; r <= 2; r += 1) for (let c = -2; c <= 2; c += 1) if (r == -2 || r == 2 || c == -2 || c == 2 || r == 0 && c == 0) _modules[row + r][col + c] = true;
			else _modules[row + r][col + c] = false;
		}
	};
	const setupTypeNumber = function(test) {
		const bits = QRUtil.getBCHTypeNumber(_typeNumber);
		for (let i = 0; i < 18; i += 1) {
			const mod = !test && (bits >> i & 1) == 1;
			_modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
		}
		for (let i = 0; i < 18; i += 1) {
			const mod = !test && (bits >> i & 1) == 1;
			_modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
		}
	};
	const setupTypeInfo = function(test, maskPattern) {
		const data = _errorCorrectionLevel << 3 | maskPattern;
		const bits = QRUtil.getBCHTypeInfo(data);
		for (let i = 0; i < 15; i += 1) {
			const mod = !test && (bits >> i & 1) == 1;
			if (i < 6) _modules[i][8] = mod;
			else if (i < 8) _modules[i + 1][8] = mod;
			else _modules[_moduleCount - 15 + i][8] = mod;
		}
		for (let i = 0; i < 15; i += 1) {
			const mod = !test && (bits >> i & 1) == 1;
			if (i < 8) _modules[8][_moduleCount - i - 1] = mod;
			else if (i < 9) _modules[8][15 - i - 1 + 1] = mod;
			else _modules[8][15 - i - 1] = mod;
		}
		_modules[_moduleCount - 8][8] = !test;
	};
	const mapData = function(data, maskPattern) {
		let inc = -1;
		let row = _moduleCount - 1;
		let bitIndex = 7;
		let byteIndex = 0;
		const maskFunc = QRUtil.getMaskFunction(maskPattern);
		for (let col = _moduleCount - 1; col > 0; col -= 2) {
			if (col == 6) col -= 1;
			while (true) {
				for (let c = 0; c < 2; c += 1) if (_modules[row][col - c] == null) {
					let dark = false;
					if (byteIndex < data.length) dark = (data[byteIndex] >>> bitIndex & 1) == 1;
					if (maskFunc(row, col - c)) dark = !dark;
					_modules[row][col - c] = dark;
					bitIndex -= 1;
					if (bitIndex == -1) {
						byteIndex += 1;
						bitIndex = 7;
					}
				}
				row += inc;
				if (row < 0 || _moduleCount <= row) {
					row -= inc;
					inc = -inc;
					break;
				}
			}
		}
	};
	const createBytes = function(buffer, rsBlocks) {
		let offset = 0;
		let maxDcCount = 0;
		let maxEcCount = 0;
		const dcdata = new Array(rsBlocks.length);
		const ecdata = new Array(rsBlocks.length);
		for (let r = 0; r < rsBlocks.length; r += 1) {
			const dcCount = rsBlocks[r].dataCount;
			const ecCount = rsBlocks[r].totalCount - dcCount;
			maxDcCount = Math.max(maxDcCount, dcCount);
			maxEcCount = Math.max(maxEcCount, ecCount);
			dcdata[r] = new Array(dcCount);
			for (let i = 0; i < dcdata[r].length; i += 1) dcdata[r][i] = 255 & buffer.getBuffer()[i + offset];
			offset += dcCount;
			const rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
			const modPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1).mod(rsPoly);
			ecdata[r] = new Array(rsPoly.getLength() - 1);
			for (let i = 0; i < ecdata[r].length; i += 1) {
				const modIndex = i + modPoly.getLength() - ecdata[r].length;
				ecdata[r][i] = modIndex >= 0 ? modPoly.getAt(modIndex) : 0;
			}
		}
		let totalCodeCount = 0;
		for (let i = 0; i < rsBlocks.length; i += 1) totalCodeCount += rsBlocks[i].totalCount;
		const data = new Array(totalCodeCount);
		let index = 0;
		for (let i = 0; i < maxDcCount; i += 1) for (let r = 0; r < rsBlocks.length; r += 1) if (i < dcdata[r].length) {
			data[index] = dcdata[r][i];
			index += 1;
		}
		for (let i = 0; i < maxEcCount; i += 1) for (let r = 0; r < rsBlocks.length; r += 1) if (i < ecdata[r].length) {
			data[index] = ecdata[r][i];
			index += 1;
		}
		return data;
	};
	const createData = function(typeNumber, errorCorrectionLevel, dataList) {
		const rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);
		const buffer = qrBitBuffer();
		for (let i = 0; i < dataList.length; i += 1) {
			const data = dataList[i];
			buffer.put(data.getMode(), 4);
			buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber));
			data.write(buffer);
		}
		let totalDataCount = 0;
		for (let i = 0; i < rsBlocks.length; i += 1) totalDataCount += rsBlocks[i].dataCount;
		if (buffer.getLengthInBits() > totalDataCount * 8) throw "code length overflow. (" + buffer.getLengthInBits() + ">" + totalDataCount * 8 + ")";
		if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) buffer.put(0, 4);
		while (buffer.getLengthInBits() % 8 != 0) buffer.putBit(false);
		while (true) {
			if (buffer.getLengthInBits() >= totalDataCount * 8) break;
			buffer.put(PAD0, 8);
			if (buffer.getLengthInBits() >= totalDataCount * 8) break;
			buffer.put(PAD1, 8);
		}
		return createBytes(buffer, rsBlocks);
	};
	_this.addData = function(data, mode) {
		mode = mode || "Byte";
		let newData = null;
		switch (mode) {
			case "Numeric":
				newData = qrNumber(data);
				break;
			case "Alphanumeric":
				newData = qrAlphaNum(data);
				break;
			case "Byte":
				newData = qr8BitByte(data);
				break;
			case "Kanji":
				newData = qrKanji(data);
				break;
			default: throw "mode:" + mode;
		}
		_dataList.push(newData);
		_dataCache = null;
	};
	_this.isDark = function(row, col) {
		if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) throw row + "," + col;
		return _modules[row][col];
	};
	_this.getModuleCount = function() {
		return _moduleCount;
	};
	_this.make = function() {
		if (_typeNumber < 1) {
			let typeNumber = 1;
			for (; typeNumber < 40; typeNumber++) {
				const rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
				const buffer = qrBitBuffer();
				for (let i = 0; i < _dataList.length; i++) {
					const data = _dataList[i];
					buffer.put(data.getMode(), 4);
					buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber));
					data.write(buffer);
				}
				let totalDataCount = 0;
				for (let i = 0; i < rsBlocks.length; i++) totalDataCount += rsBlocks[i].dataCount;
				if (buffer.getLengthInBits() <= totalDataCount * 8) break;
			}
			_typeNumber = typeNumber;
		}
		makeImpl(false, getBestMaskPattern());
	};
	_this.createTableTag = function(cellSize, margin) {
		cellSize = cellSize || 2;
		margin = typeof margin == "undefined" ? cellSize * 4 : margin;
		let qrHtml = "";
		qrHtml += "<table style=\"";
		qrHtml += " border-width: 0px; border-style: none;";
		qrHtml += " border-collapse: collapse;";
		qrHtml += " padding: 0px; margin: " + margin + "px;";
		qrHtml += "\">";
		qrHtml += "<tbody>";
		for (let r = 0; r < _this.getModuleCount(); r += 1) {
			qrHtml += "<tr>";
			for (let c = 0; c < _this.getModuleCount(); c += 1) {
				qrHtml += "<td style=\"";
				qrHtml += " border-width: 0px; border-style: none;";
				qrHtml += " border-collapse: collapse;";
				qrHtml += " padding: 0px; margin: 0px;";
				qrHtml += " width: " + cellSize + "px;";
				qrHtml += " height: " + cellSize + "px;";
				qrHtml += " background-color: ";
				qrHtml += _this.isDark(r, c) ? "#000000" : "#ffffff";
				qrHtml += ";";
				qrHtml += "\"/>";
			}
			qrHtml += "</tr>";
		}
		qrHtml += "</tbody>";
		qrHtml += "</table>";
		return qrHtml;
	};
	_this.createSvgTag = function(cellSize, margin, alt, title) {
		let opts = {};
		if (typeof arguments[0] == "object") {
			opts = arguments[0];
			cellSize = opts.cellSize;
			margin = opts.margin;
			alt = opts.alt;
			title = opts.title;
		}
		cellSize = cellSize || 2;
		margin = typeof margin == "undefined" ? cellSize * 4 : margin;
		alt = typeof alt === "string" ? { text: alt } : alt || {};
		alt.text = alt.text || null;
		alt.id = alt.text ? alt.id || "qrcode-description" : null;
		title = typeof title === "string" ? { text: title } : title || {};
		title.text = title.text || null;
		title.id = title.text ? title.id || "qrcode-title" : null;
		const size = _this.getModuleCount() * cellSize + margin * 2;
		let c, mc, r, mr, qrSvg = "", rect;
		rect = "l" + cellSize + ",0 0," + cellSize + " -" + cellSize + ",0 0,-" + cellSize + "z ";
		qrSvg += "<svg version=\"1.1\" xmlns=\"http://www.w3.org/2000/svg\"";
		qrSvg += !opts.scalable ? " width=\"" + size + "px\" height=\"" + size + "px\"" : "";
		qrSvg += " viewBox=\"0 0 " + size + " " + size + "\" ";
		qrSvg += " preserveAspectRatio=\"xMinYMin meet\"";
		qrSvg += title.text || alt.text ? " role=\"img\" aria-labelledby=\"" + escapeXml([title.id, alt.id].join(" ").trim()) + "\"" : "";
		qrSvg += ">";
		qrSvg += title.text ? "<title id=\"" + escapeXml(title.id) + "\">" + escapeXml(title.text) + "</title>" : "";
		qrSvg += alt.text ? "<description id=\"" + escapeXml(alt.id) + "\">" + escapeXml(alt.text) + "</description>" : "";
		qrSvg += "<rect width=\"100%\" height=\"100%\" fill=\"white\" cx=\"0\" cy=\"0\"/>";
		qrSvg += "<path d=\"";
		for (r = 0; r < _this.getModuleCount(); r += 1) {
			mr = r * cellSize + margin;
			for (c = 0; c < _this.getModuleCount(); c += 1) if (_this.isDark(r, c)) {
				mc = c * cellSize + margin;
				qrSvg += "M" + mc + "," + mr + rect;
			}
		}
		qrSvg += "\" stroke=\"transparent\" fill=\"black\"/>";
		qrSvg += "</svg>";
		return qrSvg;
	};
	_this.createDataURL = function(cellSize, margin) {
		cellSize = cellSize || 2;
		margin = typeof margin == "undefined" ? cellSize * 4 : margin;
		const size = _this.getModuleCount() * cellSize + margin * 2;
		const min = margin;
		const max = size - margin;
		return createDataURL(size, size, function(x, y) {
			if (min <= x && x < max && min <= y && y < max) {
				const c = Math.floor((x - min) / cellSize);
				const r = Math.floor((y - min) / cellSize);
				return _this.isDark(r, c) ? 0 : 1;
			} else return 1;
		});
	};
	_this.createImgTag = function(cellSize, margin, alt) {
		cellSize = cellSize || 2;
		margin = typeof margin == "undefined" ? cellSize * 4 : margin;
		const size = _this.getModuleCount() * cellSize + margin * 2;
		let img = "";
		img += "<img";
		img += " src=\"";
		img += _this.createDataURL(cellSize, margin);
		img += "\"";
		img += " width=\"";
		img += size;
		img += "\"";
		img += " height=\"";
		img += size;
		img += "\"";
		if (alt) {
			img += " alt=\"";
			img += escapeXml(alt);
			img += "\"";
		}
		img += "/>";
		return img;
	};
	const escapeXml = function(s) {
		let escaped = "";
		for (let i = 0; i < s.length; i += 1) {
			const c = s.charAt(i);
			switch (c) {
				case "<":
					escaped += "&lt;";
					break;
				case ">":
					escaped += "&gt;";
					break;
				case "&":
					escaped += "&amp;";
					break;
				case "\"":
					escaped += "&quot;";
					break;
				default: escaped += c;
			}
		}
		return escaped;
	};
	const _createHalfASCII = function(margin) {
		const cellSize = 1;
		margin = typeof margin == "undefined" ? 2 : margin;
		const size = _this.getModuleCount() * cellSize + margin * 2;
		const min = margin;
		const max = size - margin;
		let y, x, r1, r2, p;
		const blocks = {
			"██": "█",
			"█ ": "▀",
			" █": "▄",
			"  ": " "
		};
		const blocksLastLineNoMargin = {
			"██": "▀",
			"█ ": "▀",
			" █": " ",
			"  ": " "
		};
		let ascii = "";
		for (y = 0; y < size; y += 2) {
			r1 = Math.floor((y - min) / cellSize);
			r2 = Math.floor((y + 1 - min) / cellSize);
			for (x = 0; x < size; x += 1) {
				p = "█";
				if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) p = " ";
				if (min <= x && x < max && min <= y + 1 && y + 1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) p += " ";
				else p += "█";
				ascii += margin < 1 && y + 1 >= max ? blocksLastLineNoMargin[p] : blocks[p];
			}
			ascii += "\n";
		}
		if (size % 2 && margin > 0) return ascii.substring(0, ascii.length - size - 1) + Array(size + 1).join("▀");
		return ascii.substring(0, ascii.length - 1);
	};
	_this.createASCII = function(cellSize, margin) {
		cellSize = cellSize || 1;
		if (cellSize < 2) return _createHalfASCII(margin);
		cellSize -= 1;
		margin = typeof margin == "undefined" ? cellSize * 2 : margin;
		const size = _this.getModuleCount() * cellSize + margin * 2;
		const min = margin;
		const max = size - margin;
		let y, x, r, p;
		const white = Array(cellSize + 1).join("██");
		const black = Array(cellSize + 1).join("  ");
		let ascii = "";
		let line = "";
		for (y = 0; y < size; y += 1) {
			r = Math.floor((y - min) / cellSize);
			line = "";
			for (x = 0; x < size; x += 1) {
				p = 1;
				if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) p = 0;
				line += p ? white : black;
			}
			for (r = 0; r < cellSize; r += 1) ascii += line + "\n";
		}
		return ascii.substring(0, ascii.length - 1);
	};
	_this.renderTo2dContext = function(context, cellSize) {
		cellSize = cellSize || 2;
		const length = _this.getModuleCount();
		for (let row = 0; row < length; row++) for (let col = 0; col < length; col++) {
			context.fillStyle = _this.isDark(row, col) ? "black" : "white";
			context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
		}
	};
	return _this;
};
qrcode.stringToBytes = function(s) {
	const bytes = [];
	for (let i = 0; i < s.length; i += 1) {
		const c = s.charCodeAt(i);
		bytes.push(c & 255);
	}
	return bytes;
};
/**
* @param unicodeData base64 string of byte array.
* [16bit Unicode],[16bit Bytes], ...
* @param numChars
*/
qrcode.createStringToBytes = function(unicodeData, numChars) {
	const unicodeMap = function() {
		const bin = base64DecodeInputStream(unicodeData);
		const read = function() {
			const b = bin.read();
			if (b == -1) throw "eof";
			return b;
		};
		let count = 0;
		const unicodeMap = {};
		while (true) {
			const b0 = bin.read();
			if (b0 == -1) break;
			const b1 = read();
			const b2 = read();
			const b3 = read();
			const k = String.fromCharCode(b0 << 8 | b1);
			unicodeMap[k] = b2 << 8 | b3;
			count += 1;
		}
		if (count != numChars) throw count + " != " + numChars;
		return unicodeMap;
	}();
	const unknownChar = "?".charCodeAt(0);
	return function(s) {
		const bytes = [];
		for (let i = 0; i < s.length; i += 1) {
			const c = s.charCodeAt(i);
			if (c < 128) bytes.push(c);
			else {
				const b = unicodeMap[s.charAt(i)];
				if (typeof b == "number") {
					if ((b & 255) == b) bytes.push(b);
					else {
						bytes.push(b >>> 8);
						bytes.push(b & 255);
					}
				} else bytes.push(unknownChar);
			}
		}
		return bytes;
	};
};
const QRMode = {
	MODE_NUMBER: 1,
	MODE_ALPHA_NUM: 2,
	MODE_8BIT_BYTE: 4,
	MODE_KANJI: 8
};
const QRErrorCorrectionLevel = {
	L: 1,
	M: 0,
	Q: 3,
	H: 2
};
const QRMaskPattern = {
	PATTERN000: 0,
	PATTERN001: 1,
	PATTERN010: 2,
	PATTERN011: 3,
	PATTERN100: 4,
	PATTERN101: 5,
	PATTERN110: 6,
	PATTERN111: 7
};
const QRUtil = function() {
	const PATTERN_POSITION_TABLE = [
		[],
		[6, 18],
		[6, 22],
		[6, 26],
		[6, 30],
		[6, 34],
		[
			6,
			22,
			38
		],
		[
			6,
			24,
			42
		],
		[
			6,
			26,
			46
		],
		[
			6,
			28,
			50
		],
		[
			6,
			30,
			54
		],
		[
			6,
			32,
			58
		],
		[
			6,
			34,
			62
		],
		[
			6,
			26,
			46,
			66
		],
		[
			6,
			26,
			48,
			70
		],
		[
			6,
			26,
			50,
			74
		],
		[
			6,
			30,
			54,
			78
		],
		[
			6,
			30,
			56,
			82
		],
		[
			6,
			30,
			58,
			86
		],
		[
			6,
			34,
			62,
			90
		],
		[
			6,
			28,
			50,
			72,
			94
		],
		[
			6,
			26,
			50,
			74,
			98
		],
		[
			6,
			30,
			54,
			78,
			102
		],
		[
			6,
			28,
			54,
			80,
			106
		],
		[
			6,
			32,
			58,
			84,
			110
		],
		[
			6,
			30,
			58,
			86,
			114
		],
		[
			6,
			34,
			62,
			90,
			118
		],
		[
			6,
			26,
			50,
			74,
			98,
			122
		],
		[
			6,
			30,
			54,
			78,
			102,
			126
		],
		[
			6,
			26,
			52,
			78,
			104,
			130
		],
		[
			6,
			30,
			56,
			82,
			108,
			134
		],
		[
			6,
			34,
			60,
			86,
			112,
			138
		],
		[
			6,
			30,
			58,
			86,
			114,
			142
		],
		[
			6,
			34,
			62,
			90,
			118,
			146
		],
		[
			6,
			30,
			54,
			78,
			102,
			126,
			150
		],
		[
			6,
			24,
			50,
			76,
			102,
			128,
			154
		],
		[
			6,
			28,
			54,
			80,
			106,
			132,
			158
		],
		[
			6,
			32,
			58,
			84,
			110,
			136,
			162
		],
		[
			6,
			26,
			54,
			82,
			110,
			138,
			166
		],
		[
			6,
			30,
			58,
			86,
			114,
			142,
			170
		]
	];
	const G15 = 1335;
	const G18 = 7973;
	const G15_MASK = 21522;
	const _this = {};
	const getBCHDigit = function(data) {
		let digit = 0;
		while (data != 0) {
			digit += 1;
			data >>>= 1;
		}
		return digit;
	};
	_this.getBCHTypeInfo = function(data) {
		let d = data << 10;
		while (getBCHDigit(d) - getBCHDigit(G15) >= 0) d ^= G15 << getBCHDigit(d) - getBCHDigit(G15);
		return (data << 10 | d) ^ G15_MASK;
	};
	_this.getBCHTypeNumber = function(data) {
		let d = data << 12;
		while (getBCHDigit(d) - getBCHDigit(G18) >= 0) d ^= G18 << getBCHDigit(d) - getBCHDigit(G18);
		return data << 12 | d;
	};
	_this.getPatternPosition = function(typeNumber) {
		return PATTERN_POSITION_TABLE[typeNumber - 1];
	};
	_this.getMaskFunction = function(maskPattern) {
		switch (maskPattern) {
			case QRMaskPattern.PATTERN000: return function(i, j) {
				return (i + j) % 2 == 0;
			};
			case QRMaskPattern.PATTERN001: return function(i, j) {
				return i % 2 == 0;
			};
			case QRMaskPattern.PATTERN010: return function(i, j) {
				return j % 3 == 0;
			};
			case QRMaskPattern.PATTERN011: return function(i, j) {
				return (i + j) % 3 == 0;
			};
			case QRMaskPattern.PATTERN100: return function(i, j) {
				return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 == 0;
			};
			case QRMaskPattern.PATTERN101: return function(i, j) {
				return i * j % 2 + i * j % 3 == 0;
			};
			case QRMaskPattern.PATTERN110: return function(i, j) {
				return (i * j % 2 + i * j % 3) % 2 == 0;
			};
			case QRMaskPattern.PATTERN111: return function(i, j) {
				return (i * j % 3 + (i + j) % 2) % 2 == 0;
			};
			default: throw "bad maskPattern:" + maskPattern;
		}
	};
	_this.getErrorCorrectPolynomial = function(errorCorrectLength) {
		let a = qrPolynomial([1], 0);
		for (let i = 0; i < errorCorrectLength; i += 1) a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0));
		return a;
	};
	_this.getLengthInBits = function(mode, type) {
		if (1 <= type && type < 10) switch (mode) {
			case QRMode.MODE_NUMBER: return 10;
			case QRMode.MODE_ALPHA_NUM: return 9;
			case QRMode.MODE_8BIT_BYTE: return 8;
			case QRMode.MODE_KANJI: return 8;
			default: throw "mode:" + mode;
		}
		else if (type < 27) switch (mode) {
			case QRMode.MODE_NUMBER: return 12;
			case QRMode.MODE_ALPHA_NUM: return 11;
			case QRMode.MODE_8BIT_BYTE: return 16;
			case QRMode.MODE_KANJI: return 10;
			default: throw "mode:" + mode;
		}
		else if (type < 41) switch (mode) {
			case QRMode.MODE_NUMBER: return 14;
			case QRMode.MODE_ALPHA_NUM: return 13;
			case QRMode.MODE_8BIT_BYTE: return 16;
			case QRMode.MODE_KANJI: return 12;
			default: throw "mode:" + mode;
		}
		else throw "type:" + type;
	};
	_this.getLostPoint = function(qrcode) {
		const moduleCount = qrcode.getModuleCount();
		let lostPoint = 0;
		for (let row = 0; row < moduleCount; row += 1) for (let col = 0; col < moduleCount; col += 1) {
			let sameCount = 0;
			const dark = qrcode.isDark(row, col);
			for (let r = -1; r <= 1; r += 1) {
				if (row + r < 0 || moduleCount <= row + r) continue;
				for (let c = -1; c <= 1; c += 1) {
					if (col + c < 0 || moduleCount <= col + c) continue;
					if (r == 0 && c == 0) continue;
					if (dark == qrcode.isDark(row + r, col + c)) sameCount += 1;
				}
			}
			if (sameCount > 5) lostPoint += 3 + sameCount - 5;
		}
		for (let row = 0; row < moduleCount - 1; row += 1) for (let col = 0; col < moduleCount - 1; col += 1) {
			let count = 0;
			if (qrcode.isDark(row, col)) count += 1;
			if (qrcode.isDark(row + 1, col)) count += 1;
			if (qrcode.isDark(row, col + 1)) count += 1;
			if (qrcode.isDark(row + 1, col + 1)) count += 1;
			if (count == 0 || count == 4) lostPoint += 3;
		}
		for (let row = 0; row < moduleCount; row += 1) for (let col = 0; col < moduleCount - 6; col += 1) if (qrcode.isDark(row, col) && !qrcode.isDark(row, col + 1) && qrcode.isDark(row, col + 2) && qrcode.isDark(row, col + 3) && qrcode.isDark(row, col + 4) && !qrcode.isDark(row, col + 5) && qrcode.isDark(row, col + 6)) lostPoint += 40;
		for (let col = 0; col < moduleCount; col += 1) for (let row = 0; row < moduleCount - 6; row += 1) if (qrcode.isDark(row, col) && !qrcode.isDark(row + 1, col) && qrcode.isDark(row + 2, col) && qrcode.isDark(row + 3, col) && qrcode.isDark(row + 4, col) && !qrcode.isDark(row + 5, col) && qrcode.isDark(row + 6, col)) lostPoint += 40;
		let darkCount = 0;
		for (let col = 0; col < moduleCount; col += 1) for (let row = 0; row < moduleCount; row += 1) if (qrcode.isDark(row, col)) darkCount += 1;
		const ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
		lostPoint += ratio * 10;
		return lostPoint;
	};
	return _this;
}();
const QRMath = function() {
	const EXP_TABLE = new Array(256);
	const LOG_TABLE = new Array(256);
	for (let i = 0; i < 8; i += 1) EXP_TABLE[i] = 1 << i;
	for (let i = 8; i < 256; i += 1) EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
	for (let i = 0; i < 255; i += 1) LOG_TABLE[EXP_TABLE[i]] = i;
	const _this = {};
	_this.glog = function(n) {
		if (n < 1) throw "glog(" + n + ")";
		return LOG_TABLE[n];
	};
	_this.gexp = function(n) {
		while (n < 0) n += 255;
		while (n >= 256) n -= 255;
		return EXP_TABLE[n];
	};
	return _this;
}();
const qrPolynomial = function(num, shift) {
	if (typeof num.length == "undefined") throw num.length + "/" + shift;
	const _num = function() {
		let offset = 0;
		while (offset < num.length && num[offset] == 0) offset += 1;
		const _num = new Array(num.length - offset + shift);
		for (let i = 0; i < num.length - offset; i += 1) _num[i] = num[i + offset];
		return _num;
	}();
	const _this = {};
	_this.getAt = function(index) {
		return _num[index];
	};
	_this.getLength = function() {
		return _num.length;
	};
	_this.multiply = function(e) {
		const num = new Array(_this.getLength() + e.getLength() - 1);
		for (let i = 0; i < _this.getLength(); i += 1) for (let j = 0; j < e.getLength(); j += 1) num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i)) + QRMath.glog(e.getAt(j)));
		return qrPolynomial(num, 0);
	};
	_this.mod = function(e) {
		if (_this.getLength() - e.getLength() < 0) return _this;
		const ratio = QRMath.glog(_this.getAt(0)) - QRMath.glog(e.getAt(0));
		const num = new Array(_this.getLength());
		for (let i = 0; i < _this.getLength(); i += 1) num[i] = _this.getAt(i);
		for (let i = 0; i < e.getLength(); i += 1) num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i)) + ratio);
		return qrPolynomial(num, 0).mod(e);
	};
	return _this;
};
const QRRSBlock = function() {
	const RS_BLOCK_TABLE = [
		[
			1,
			26,
			19
		],
		[
			1,
			26,
			16
		],
		[
			1,
			26,
			13
		],
		[
			1,
			26,
			9
		],
		[
			1,
			44,
			34
		],
		[
			1,
			44,
			28
		],
		[
			1,
			44,
			22
		],
		[
			1,
			44,
			16
		],
		[
			1,
			70,
			55
		],
		[
			1,
			70,
			44
		],
		[
			2,
			35,
			17
		],
		[
			2,
			35,
			13
		],
		[
			1,
			100,
			80
		],
		[
			2,
			50,
			32
		],
		[
			2,
			50,
			24
		],
		[
			4,
			25,
			9
		],
		[
			1,
			134,
			108
		],
		[
			2,
			67,
			43
		],
		[
			2,
			33,
			15,
			2,
			34,
			16
		],
		[
			2,
			33,
			11,
			2,
			34,
			12
		],
		[
			2,
			86,
			68
		],
		[
			4,
			43,
			27
		],
		[
			4,
			43,
			19
		],
		[
			4,
			43,
			15
		],
		[
			2,
			98,
			78
		],
		[
			4,
			49,
			31
		],
		[
			2,
			32,
			14,
			4,
			33,
			15
		],
		[
			4,
			39,
			13,
			1,
			40,
			14
		],
		[
			2,
			121,
			97
		],
		[
			2,
			60,
			38,
			2,
			61,
			39
		],
		[
			4,
			40,
			18,
			2,
			41,
			19
		],
		[
			4,
			40,
			14,
			2,
			41,
			15
		],
		[
			2,
			146,
			116
		],
		[
			3,
			58,
			36,
			2,
			59,
			37
		],
		[
			4,
			36,
			16,
			4,
			37,
			17
		],
		[
			4,
			36,
			12,
			4,
			37,
			13
		],
		[
			2,
			86,
			68,
			2,
			87,
			69
		],
		[
			4,
			69,
			43,
			1,
			70,
			44
		],
		[
			6,
			43,
			19,
			2,
			44,
			20
		],
		[
			6,
			43,
			15,
			2,
			44,
			16
		],
		[
			4,
			101,
			81
		],
		[
			1,
			80,
			50,
			4,
			81,
			51
		],
		[
			4,
			50,
			22,
			4,
			51,
			23
		],
		[
			3,
			36,
			12,
			8,
			37,
			13
		],
		[
			2,
			116,
			92,
			2,
			117,
			93
		],
		[
			6,
			58,
			36,
			2,
			59,
			37
		],
		[
			4,
			46,
			20,
			6,
			47,
			21
		],
		[
			7,
			42,
			14,
			4,
			43,
			15
		],
		[
			4,
			133,
			107
		],
		[
			8,
			59,
			37,
			1,
			60,
			38
		],
		[
			8,
			44,
			20,
			4,
			45,
			21
		],
		[
			12,
			33,
			11,
			4,
			34,
			12
		],
		[
			3,
			145,
			115,
			1,
			146,
			116
		],
		[
			4,
			64,
			40,
			5,
			65,
			41
		],
		[
			11,
			36,
			16,
			5,
			37,
			17
		],
		[
			11,
			36,
			12,
			5,
			37,
			13
		],
		[
			5,
			109,
			87,
			1,
			110,
			88
		],
		[
			5,
			65,
			41,
			5,
			66,
			42
		],
		[
			5,
			54,
			24,
			7,
			55,
			25
		],
		[
			11,
			36,
			12,
			7,
			37,
			13
		],
		[
			5,
			122,
			98,
			1,
			123,
			99
		],
		[
			7,
			73,
			45,
			3,
			74,
			46
		],
		[
			15,
			43,
			19,
			2,
			44,
			20
		],
		[
			3,
			45,
			15,
			13,
			46,
			16
		],
		[
			1,
			135,
			107,
			5,
			136,
			108
		],
		[
			10,
			74,
			46,
			1,
			75,
			47
		],
		[
			1,
			50,
			22,
			15,
			51,
			23
		],
		[
			2,
			42,
			14,
			17,
			43,
			15
		],
		[
			5,
			150,
			120,
			1,
			151,
			121
		],
		[
			9,
			69,
			43,
			4,
			70,
			44
		],
		[
			17,
			50,
			22,
			1,
			51,
			23
		],
		[
			2,
			42,
			14,
			19,
			43,
			15
		],
		[
			3,
			141,
			113,
			4,
			142,
			114
		],
		[
			3,
			70,
			44,
			11,
			71,
			45
		],
		[
			17,
			47,
			21,
			4,
			48,
			22
		],
		[
			9,
			39,
			13,
			16,
			40,
			14
		],
		[
			3,
			135,
			107,
			5,
			136,
			108
		],
		[
			3,
			67,
			41,
			13,
			68,
			42
		],
		[
			15,
			54,
			24,
			5,
			55,
			25
		],
		[
			15,
			43,
			15,
			10,
			44,
			16
		],
		[
			4,
			144,
			116,
			4,
			145,
			117
		],
		[
			17,
			68,
			42
		],
		[
			17,
			50,
			22,
			6,
			51,
			23
		],
		[
			19,
			46,
			16,
			6,
			47,
			17
		],
		[
			2,
			139,
			111,
			7,
			140,
			112
		],
		[
			17,
			74,
			46
		],
		[
			7,
			54,
			24,
			16,
			55,
			25
		],
		[
			34,
			37,
			13
		],
		[
			4,
			151,
			121,
			5,
			152,
			122
		],
		[
			4,
			75,
			47,
			14,
			76,
			48
		],
		[
			11,
			54,
			24,
			14,
			55,
			25
		],
		[
			16,
			45,
			15,
			14,
			46,
			16
		],
		[
			6,
			147,
			117,
			4,
			148,
			118
		],
		[
			6,
			73,
			45,
			14,
			74,
			46
		],
		[
			11,
			54,
			24,
			16,
			55,
			25
		],
		[
			30,
			46,
			16,
			2,
			47,
			17
		],
		[
			8,
			132,
			106,
			4,
			133,
			107
		],
		[
			8,
			75,
			47,
			13,
			76,
			48
		],
		[
			7,
			54,
			24,
			22,
			55,
			25
		],
		[
			22,
			45,
			15,
			13,
			46,
			16
		],
		[
			10,
			142,
			114,
			2,
			143,
			115
		],
		[
			19,
			74,
			46,
			4,
			75,
			47
		],
		[
			28,
			50,
			22,
			6,
			51,
			23
		],
		[
			33,
			46,
			16,
			4,
			47,
			17
		],
		[
			8,
			152,
			122,
			4,
			153,
			123
		],
		[
			22,
			73,
			45,
			3,
			74,
			46
		],
		[
			8,
			53,
			23,
			26,
			54,
			24
		],
		[
			12,
			45,
			15,
			28,
			46,
			16
		],
		[
			3,
			147,
			117,
			10,
			148,
			118
		],
		[
			3,
			73,
			45,
			23,
			74,
			46
		],
		[
			4,
			54,
			24,
			31,
			55,
			25
		],
		[
			11,
			45,
			15,
			31,
			46,
			16
		],
		[
			7,
			146,
			116,
			7,
			147,
			117
		],
		[
			21,
			73,
			45,
			7,
			74,
			46
		],
		[
			1,
			53,
			23,
			37,
			54,
			24
		],
		[
			19,
			45,
			15,
			26,
			46,
			16
		],
		[
			5,
			145,
			115,
			10,
			146,
			116
		],
		[
			19,
			75,
			47,
			10,
			76,
			48
		],
		[
			15,
			54,
			24,
			25,
			55,
			25
		],
		[
			23,
			45,
			15,
			25,
			46,
			16
		],
		[
			13,
			145,
			115,
			3,
			146,
			116
		],
		[
			2,
			74,
			46,
			29,
			75,
			47
		],
		[
			42,
			54,
			24,
			1,
			55,
			25
		],
		[
			23,
			45,
			15,
			28,
			46,
			16
		],
		[
			17,
			145,
			115
		],
		[
			10,
			74,
			46,
			23,
			75,
			47
		],
		[
			10,
			54,
			24,
			35,
			55,
			25
		],
		[
			19,
			45,
			15,
			35,
			46,
			16
		],
		[
			17,
			145,
			115,
			1,
			146,
			116
		],
		[
			14,
			74,
			46,
			21,
			75,
			47
		],
		[
			29,
			54,
			24,
			19,
			55,
			25
		],
		[
			11,
			45,
			15,
			46,
			46,
			16
		],
		[
			13,
			145,
			115,
			6,
			146,
			116
		],
		[
			14,
			74,
			46,
			23,
			75,
			47
		],
		[
			44,
			54,
			24,
			7,
			55,
			25
		],
		[
			59,
			46,
			16,
			1,
			47,
			17
		],
		[
			12,
			151,
			121,
			7,
			152,
			122
		],
		[
			12,
			75,
			47,
			26,
			76,
			48
		],
		[
			39,
			54,
			24,
			14,
			55,
			25
		],
		[
			22,
			45,
			15,
			41,
			46,
			16
		],
		[
			6,
			151,
			121,
			14,
			152,
			122
		],
		[
			6,
			75,
			47,
			34,
			76,
			48
		],
		[
			46,
			54,
			24,
			10,
			55,
			25
		],
		[
			2,
			45,
			15,
			64,
			46,
			16
		],
		[
			17,
			152,
			122,
			4,
			153,
			123
		],
		[
			29,
			74,
			46,
			14,
			75,
			47
		],
		[
			49,
			54,
			24,
			10,
			55,
			25
		],
		[
			24,
			45,
			15,
			46,
			46,
			16
		],
		[
			4,
			152,
			122,
			18,
			153,
			123
		],
		[
			13,
			74,
			46,
			32,
			75,
			47
		],
		[
			48,
			54,
			24,
			14,
			55,
			25
		],
		[
			42,
			45,
			15,
			32,
			46,
			16
		],
		[
			20,
			147,
			117,
			4,
			148,
			118
		],
		[
			40,
			75,
			47,
			7,
			76,
			48
		],
		[
			43,
			54,
			24,
			22,
			55,
			25
		],
		[
			10,
			45,
			15,
			67,
			46,
			16
		],
		[
			19,
			148,
			118,
			6,
			149,
			119
		],
		[
			18,
			75,
			47,
			31,
			76,
			48
		],
		[
			34,
			54,
			24,
			34,
			55,
			25
		],
		[
			20,
			45,
			15,
			61,
			46,
			16
		]
	];
	const qrRSBlock = function(totalCount, dataCount) {
		const _this = {};
		_this.totalCount = totalCount;
		_this.dataCount = dataCount;
		return _this;
	};
	const _this = {};
	const getRsBlockTable = function(typeNumber, errorCorrectionLevel) {
		switch (errorCorrectionLevel) {
			case QRErrorCorrectionLevel.L: return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
			case QRErrorCorrectionLevel.M: return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
			case QRErrorCorrectionLevel.Q: return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
			case QRErrorCorrectionLevel.H: return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
			default: return;
		}
	};
	_this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {
		const rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);
		if (typeof rsBlock == "undefined") throw "bad rs block @ typeNumber:" + typeNumber + "/errorCorrectionLevel:" + errorCorrectionLevel;
		const length = rsBlock.length / 3;
		const list = [];
		for (let i = 0; i < length; i += 1) {
			const count = rsBlock[i * 3 + 0];
			const totalCount = rsBlock[i * 3 + 1];
			const dataCount = rsBlock[i * 3 + 2];
			for (let j = 0; j < count; j += 1) list.push(qrRSBlock(totalCount, dataCount));
		}
		return list;
	};
	return _this;
}();
const qrBitBuffer = function() {
	const _buffer = [];
	let _length = 0;
	const _this = {};
	_this.getBuffer = function() {
		return _buffer;
	};
	_this.getAt = function(index) {
		const bufIndex = Math.floor(index / 8);
		return (_buffer[bufIndex] >>> 7 - index % 8 & 1) == 1;
	};
	_this.put = function(num, length) {
		for (let i = 0; i < length; i += 1) _this.putBit((num >>> length - i - 1 & 1) == 1);
	};
	_this.getLengthInBits = function() {
		return _length;
	};
	_this.putBit = function(bit) {
		const bufIndex = Math.floor(_length / 8);
		if (_buffer.length <= bufIndex) _buffer.push(0);
		if (bit) _buffer[bufIndex] |= 128 >>> _length % 8;
		_length += 1;
	};
	return _this;
};
const qrNumber = function(data) {
	const _mode = QRMode.MODE_NUMBER;
	const _data = data;
	const _this = {};
	_this.getMode = function() {
		return _mode;
	};
	_this.getLength = function(buffer) {
		return _data.length;
	};
	_this.write = function(buffer) {
		const data = _data;
		let i = 0;
		while (i + 2 < data.length) {
			buffer.put(strToNum(data.substring(i, i + 3)), 10);
			i += 3;
		}
		if (i < data.length) {
			if (data.length - i == 1) buffer.put(strToNum(data.substring(i, i + 1)), 4);
			else if (data.length - i == 2) buffer.put(strToNum(data.substring(i, i + 2)), 7);
		}
	};
	const strToNum = function(s) {
		let num = 0;
		for (let i = 0; i < s.length; i += 1) num = num * 10 + chatToNum(s.charAt(i));
		return num;
	};
	const chatToNum = function(c) {
		if ("0" <= c && c <= "9") return c.charCodeAt(0) - "0".charCodeAt(0);
		throw "illegal char :" + c;
	};
	return _this;
};
const qrAlphaNum = function(data) {
	const _mode = QRMode.MODE_ALPHA_NUM;
	const _data = data;
	const _this = {};
	_this.getMode = function() {
		return _mode;
	};
	_this.getLength = function(buffer) {
		return _data.length;
	};
	_this.write = function(buffer) {
		const s = _data;
		let i = 0;
		while (i + 1 < s.length) {
			buffer.put(getCode(s.charAt(i)) * 45 + getCode(s.charAt(i + 1)), 11);
			i += 2;
		}
		if (i < s.length) buffer.put(getCode(s.charAt(i)), 6);
	};
	const getCode = function(c) {
		if ("0" <= c && c <= "9") return c.charCodeAt(0) - "0".charCodeAt(0);
		else if ("A" <= c && c <= "Z") return c.charCodeAt(0) - "A".charCodeAt(0) + 10;
		else switch (c) {
			case " ": return 36;
			case "$": return 37;
			case "%": return 38;
			case "*": return 39;
			case "+": return 40;
			case "-": return 41;
			case ".": return 42;
			case "/": return 43;
			case ":": return 44;
			default: throw "illegal char :" + c;
		}
	};
	return _this;
};
const qr8BitByte = function(data) {
	const _mode = QRMode.MODE_8BIT_BYTE;
	const _bytes = qrcode.stringToBytes(data);
	const _this = {};
	_this.getMode = function() {
		return _mode;
	};
	_this.getLength = function(buffer) {
		return _bytes.length;
	};
	_this.write = function(buffer) {
		for (let i = 0; i < _bytes.length; i += 1) buffer.put(_bytes[i], 8);
	};
	return _this;
};
const qrKanji = function(data) {
	const _mode = QRMode.MODE_KANJI;
	const stringToBytes = qrcode.stringToBytes;
	(function(c, code) {
		const test = stringToBytes(c);
		if (test.length != 2 || (test[0] << 8 | test[1]) != code) throw "sjis not supported.";
	})("友", 38726);
	const _bytes = stringToBytes(data);
	const _this = {};
	_this.getMode = function() {
		return _mode;
	};
	_this.getLength = function(buffer) {
		return ~~(_bytes.length / 2);
	};
	_this.write = function(buffer) {
		const data = _bytes;
		let i = 0;
		while (i + 1 < data.length) {
			let c = (255 & data[i]) << 8 | 255 & data[i + 1];
			if (33088 <= c && c <= 40956) c -= 33088;
			else if (57408 <= c && c <= 60351) c -= 49472;
			else throw "illegal char at " + (i + 1) + "/" + c;
			c = (c >>> 8 & 255) * 192 + (c & 255);
			buffer.put(c, 13);
			i += 2;
		}
		if (i < data.length) throw "illegal char at " + (i + 1);
	};
	return _this;
};
const byteArrayOutputStream = function() {
	const _bytes = [];
	const _this = {};
	_this.writeByte = function(b) {
		_bytes.push(b & 255);
	};
	_this.writeShort = function(i) {
		_this.writeByte(i);
		_this.writeByte(i >>> 8);
	};
	_this.writeBytes = function(b, off, len) {
		off = off || 0;
		len = len || b.length;
		for (let i = 0; i < len; i += 1) _this.writeByte(b[i + off]);
	};
	_this.writeString = function(s) {
		for (let i = 0; i < s.length; i += 1) _this.writeByte(s.charCodeAt(i));
	};
	_this.toByteArray = function() {
		return _bytes;
	};
	_this.toString = function() {
		let s = "";
		s += "[";
		for (let i = 0; i < _bytes.length; i += 1) {
			if (i > 0) s += ",";
			s += _bytes[i];
		}
		s += "]";
		return s;
	};
	return _this;
};
const base64EncodeOutputStream = function() {
	let _buffer = 0;
	let _buflen = 0;
	let _length = 0;
	let _base64 = "";
	const _this = {};
	const writeEncoded = function(b) {
		_base64 += String.fromCharCode(encode(b & 63));
	};
	const encode = function(n) {
		if (n < 0) throw "n:" + n;
		else if (n < 26) return 65 + n;
		else if (n < 52) return 97 + (n - 26);
		else if (n < 62) return 48 + (n - 52);
		else if (n == 62) return 43;
		else if (n == 63) return 47;
		else throw "n:" + n;
	};
	_this.writeByte = function(n) {
		_buffer = _buffer << 8 | n & 255;
		_buflen += 8;
		_length += 1;
		while (_buflen >= 6) {
			writeEncoded(_buffer >>> _buflen - 6);
			_buflen -= 6;
		}
	};
	_this.flush = function() {
		if (_buflen > 0) {
			writeEncoded(_buffer << 6 - _buflen);
			_buffer = 0;
			_buflen = 0;
		}
		if (_length % 3 != 0) {
			const padlen = 3 - _length % 3;
			for (let i = 0; i < padlen; i += 1) _base64 += "=";
		}
	};
	_this.toString = function() {
		return _base64;
	};
	return _this;
};
const base64DecodeInputStream = function(str) {
	const _str = str;
	let _pos = 0;
	let _buffer = 0;
	let _buflen = 0;
	const _this = {};
	_this.read = function() {
		while (_buflen < 8) {
			if (_pos >= _str.length) {
				if (_buflen == 0) return -1;
				throw "unexpected end of file./" + _buflen;
			}
			const c = _str.charAt(_pos);
			_pos += 1;
			if (c == "=") {
				_buflen = 0;
				return -1;
			} else if (c.match(/^\s$/)) continue;
			_buffer = _buffer << 6 | decode(c.charCodeAt(0));
			_buflen += 6;
		}
		const n = _buffer >>> _buflen - 8 & 255;
		_buflen -= 8;
		return n;
	};
	const decode = function(c) {
		if (65 <= c && c <= 90) return c - 65;
		else if (97 <= c && c <= 122) return c - 97 + 26;
		else if (48 <= c && c <= 57) return c - 48 + 52;
		else if (c == 43) return 62;
		else if (c == 47) return 63;
		else throw "c:" + c;
	};
	return _this;
};
const gifImage = function(width, height) {
	const _width = width;
	const _height = height;
	const _data = new Array(width * height);
	const _this = {};
	_this.setPixel = function(x, y, pixel) {
		_data[y * _width + x] = pixel;
	};
	_this.write = function(out) {
		out.writeString("GIF87a");
		out.writeShort(_width);
		out.writeShort(_height);
		out.writeByte(128);
		out.writeByte(0);
		out.writeByte(0);
		out.writeByte(0);
		out.writeByte(0);
		out.writeByte(0);
		out.writeByte(255);
		out.writeByte(255);
		out.writeByte(255);
		out.writeString(",");
		out.writeShort(0);
		out.writeShort(0);
		out.writeShort(_width);
		out.writeShort(_height);
		out.writeByte(0);
		const lzwMinCodeSize = 2;
		const raster = getLZWRaster(lzwMinCodeSize);
		out.writeByte(lzwMinCodeSize);
		let offset = 0;
		while (raster.length - offset > 255) {
			out.writeByte(255);
			out.writeBytes(raster, offset, 255);
			offset += 255;
		}
		out.writeByte(raster.length - offset);
		out.writeBytes(raster, offset, raster.length - offset);
		out.writeByte(0);
		out.writeString(";");
	};
	const bitOutputStream = function(out) {
		const _out = out;
		let _bitLength = 0;
		let _bitBuffer = 0;
		const _this = {};
		_this.write = function(data, length) {
			if (data >>> length != 0) throw "length over";
			while (_bitLength + length >= 8) {
				_out.writeByte(255 & (data << _bitLength | _bitBuffer));
				length -= 8 - _bitLength;
				data >>>= 8 - _bitLength;
				_bitBuffer = 0;
				_bitLength = 0;
			}
			_bitBuffer = data << _bitLength | _bitBuffer;
			_bitLength = _bitLength + length;
		};
		_this.flush = function() {
			if (_bitLength > 0) _out.writeByte(_bitBuffer);
		};
		return _this;
	};
	const getLZWRaster = function(lzwMinCodeSize) {
		const clearCode = 1 << lzwMinCodeSize;
		const endCode = (1 << lzwMinCodeSize) + 1;
		let bitLength = lzwMinCodeSize + 1;
		const table = lzwTable();
		for (let i = 0; i < clearCode; i += 1) table.add(String.fromCharCode(i));
		table.add(String.fromCharCode(clearCode));
		table.add(String.fromCharCode(endCode));
		const byteOut = byteArrayOutputStream();
		const bitOut = bitOutputStream(byteOut);
		bitOut.write(clearCode, bitLength);
		let dataIndex = 0;
		let s = String.fromCharCode(_data[dataIndex]);
		dataIndex += 1;
		while (dataIndex < _data.length) {
			const c = String.fromCharCode(_data[dataIndex]);
			dataIndex += 1;
			if (table.contains(s + c)) s = s + c;
			else {
				bitOut.write(table.indexOf(s), bitLength);
				if (table.size() < 4095) {
					if (table.size() == 1 << bitLength) bitLength += 1;
					table.add(s + c);
				}
				s = c;
			}
		}
		bitOut.write(table.indexOf(s), bitLength);
		bitOut.write(endCode, bitLength);
		bitOut.flush();
		return byteOut.toByteArray();
	};
	const lzwTable = function() {
		const _map = {};
		let _size = 0;
		const _this = {};
		_this.add = function(key) {
			if (_this.contains(key)) throw "dup key:" + key;
			_map[key] = _size;
			_size += 1;
		};
		_this.size = function() {
			return _size;
		};
		_this.indexOf = function(key) {
			return _map[key];
		};
		_this.contains = function(key) {
			return typeof _map[key] != "undefined";
		};
		return _this;
	};
	return _this;
};
const createDataURL = function(width, height, getPixel) {
	const gif = gifImage(width, height);
	for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) gif.setPixel(x, y, getPixel(x, y));
	const b = byteArrayOutputStream();
	gif.write(b);
	const base64 = base64EncodeOutputStream();
	const bytes = b.toByteArray();
	for (let i = 0; i < bytes.length; i += 1) base64.writeByte(bytes[i]);
	base64.flush();
	return "data:image/gif;base64," + base64;
};
qrcode.stringToBytes;
// src/client/labels.ts
/**
* Barcode (Code 128-B) and QR generation plus label printing.
* Scanner-readable images need a fixed black-on-white palette; these literal colors are the
* documented exception to the theme-token rule and live only in the generated SVG / print document.
*/
const CODE128_PATTERNS = [
	"212222",
	"222122",
	"222221",
	"121223",
	"121322",
	"131222",
	"122213",
	"122312",
	"132212",
	"221213",
	"221312",
	"231212",
	"112232",
	"122132",
	"122231",
	"113222",
	"123122",
	"123221",
	"223211",
	"221132",
	"221231",
	"213212",
	"223112",
	"312131",
	"311222",
	"321122",
	"321221",
	"312212",
	"322112",
	"322211",
	"212123",
	"212321",
	"232121",
	"111323",
	"131123",
	"131321",
	"112313",
	"132113",
	"132311",
	"211313",
	"231113",
	"231311",
	"112133",
	"112331",
	"132131",
	"113123",
	"113321",
	"133121",
	"313121",
	"211331",
	"231131",
	"213113",
	"213311",
	"213131",
	"311123",
	"311321",
	"331121",
	"312113",
	"312311",
	"332111",
	"314111",
	"221411",
	"431111",
	"111224",
	"111422",
	"121124",
	"121421",
	"141122",
	"141221",
	"112214",
	"112412",
	"122114",
	"122411",
	"142112",
	"142211",
	"241211",
	"221114",
	"413111",
	"241112",
	"134111",
	"111242",
	"121142",
	"121241",
	"114212",
	"124112",
	"124211",
	"411212",
	"421112",
	"421211",
	"212141",
	"214121",
	"412121",
	"111143",
	"111341",
	"131141",
	"114113",
	"114311",
	"411113",
	"411311",
	"113141",
	"114131",
	"311141",
	"411131",
	"211412",
	"211214",
	"211232"
];
const CODE128_STOP = "2331112";
const START_B = 104;
/** Code 128-B symbol values for a text (characters outside printable ASCII become "?"), including start, checksum and stop. */
function code128Values(text) {
	const values = [...text].map((ch) => {
		const code = ch.charCodeAt(0);
		return code >= 32 && code <= 126 ? code - 32 : "?".charCodeAt(0) - 32;
	});
	const checksum = values.reduce((sum, v, i) => sum + v * (i + 1), START_B) % 103;
	return [
		START_B,
		...values,
		checksum
	];
}
/** Bar/space widths (modules) of the full symbol, starting with a bar. */
function code128Widths(text) {
	const widths = [];
	for (const v of code128Values(text)) for (const w of CODE128_PATTERNS[v] ?? "") widths.push(Number(w));
	for (const w of CODE128_STOP) widths.push(Number(w));
	return widths;
}
const WHITE = "#ffffff";
const BLACK = "#000000";
function barcodeSvg(text, height = 36) {
	const quiet = 10;
	const widths = code128Widths(text);
	const total = widths.reduce((a, b) => a + b, 0);
	let x = quiet;
	let bars = "";
	widths.forEach((w, i) => {
		if (i % 2 === 0) bars += `M${String(x)} 0h${String(w)}v${String(height)}h-${String(w)}z`;
		x += w;
	});
	const width = total + 20;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(width)} ${String(height)}" role="img" aria-label="${escapeHtml(text)}" preserveAspectRatio="xMidYMid meet"><rect width="${String(width)}" height="${String(height)}" fill="${WHITE}"/><path d="${bars}" fill="${BLACK}"/></svg>`;
}
function qrSvg(text) {
	const qr = qrcode(0, "M");
	qr.addData(text, "Byte");
	qr.make();
	const n = qr.getModuleCount();
	const quiet = 3;
	let path = "";
	for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) path += `M${String(c + quiet)} ${String(r + quiet)}h1v1h-1z`;
	const size = n + 6;
	return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(size)} ${String(size)}" role="img" aria-label="${escapeHtml(text)}" shape-rendering="crispEdges"><rect width="${String(size)}" height="${String(size)}" fill="${WHITE}"/><path d="${path}" fill="${BLACK}"/></svg>`;
}
function escapeHtml(s) {
	return s.replace(/[&<>"']/g, (ch) => ({
		"&": "&amp;",
		"<": "&lt;",
		">": "&gt;",
		"\"": "&quot;",
		"'": "&#39;"
	})[ch] ?? ch);
}
function labelHtml(spec) {
	return `<div class="label"><div class="top"><div class="qr">${qrSvg(spec.code)}</div><div class="text"><b>${escapeHtml(spec.title)}</b>${spec.subtitle === void 0 ? "" : `<span>${escapeHtml(spec.subtitle)}</span>`}<code>${escapeHtml(spec.code)}</code></div></div><div class="bar">${barcodeSvg(spec.code)}</div></div>`;
}
const PRINT_CSS = `
@page { margin: 8mm; }
body { margin: 0; font-family: sans-serif; color: ${BLACK}; background: ${WHITE}; }
.sheet { display: flex; flex-wrap: wrap; gap: 4mm; }
.label { width: 62mm; padding: 2.5mm; border: 0.3mm solid ${BLACK}; box-sizing: border-box; break-inside: avoid; }
.top { display: flex; gap: 2.5mm; align-items: center; }
.qr { width: 20mm; height: 20mm; flex: none; }
.qr svg, .bar svg { display: block; width: 100%; height: 100%; }
.text { display: flex; flex-direction: column; gap: 0.6mm; min-width: 0; font-size: 8.5pt; line-height: 1.25; }
.text b { font-size: 9.5pt; overflow-wrap: anywhere; }
.text code { font-family: monospace; font-size: 7.5pt; overflow-wrap: anywhere; }
.bar { height: 9mm; margin-top: 1.5mm; }
`;
/** Full HTML document for printing labels (self-contained, no app styles). */
function labelDocument(specs) {
	return `<!doctype html><html><head><meta charset="utf-8"><title>Labels</title><style>${PRINT_CSS}</style></head><body><div class="sheet">${specs.map(labelHtml).join("")}</div></body></html>`;
}
/** Print labels through a hidden iframe so the app UI and its theme never reach the paper. */
function printLabels(specs) {
	const frame = document.createElement("iframe");
	frame.setAttribute("aria-hidden", "true");
	frame.tabIndex = -1;
	frame.style.position = "fixed";
	frame.style.width = "0";
	frame.style.height = "0";
	frame.style.border = "0";
	frame.srcdoc = labelDocument(specs);
	frame.onload = () => {
		const win = frame.contentWindow;
		if (win === null) return;
		win.focus();
		win.print();
		setTimeout(() => {
			frame.remove();
		}, 6e4);
	};
	document.body.appendChild(frame);
}
// src/client/layout.ts
/** Where the panel is mounted: the right-sidebar pane, or the main-column page with a heading and a detail column. */
const LayoutContext = createContext({
	page: false,
	actionHost: null,
	detailHost: null,
	setDetailOpen: () => void 0
});
/** False for views kept mounted behind another tab, so they contribute nothing to the shared page chrome. */
const ActiveContext = createContext(true);
// \0lab-css:src/client/type-icons.module.css.mjs
const css$5 = ".labEmbedded_C2My8a_palette{flex-wrap:wrap;gap:6px;min-width:0;margin:4px 0 8px;display:flex}.labEmbedded_C2My8a_cell{border-radius:var(--dsw-radius-md);width:68px;color:var(--dsw-alias-label-secondary);background:0 0;border:1px solid #0000;flex-direction:column;align-items:center;gap:4px;padding:8px 4px 6px;display:flex;position:relative}.labEmbedded_C2My8a_cellButton{font:inherit;cursor:pointer}@media (hover:hover){.labEmbedded_C2My8a_cellButton:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}.labEmbedded_C2My8a_cellChosen{border-color:var(--dsw-alias-state-business-primary);background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}.labEmbedded_C2My8a_glyph{justify-content:center;align-items:center;height:22px;display:flex}.labEmbedded_C2My8a_caption{text-overflow:ellipsis;white-space:nowrap;max-width:100%;font-size:11px;line-height:14px;overflow:hidden}.labEmbedded_C2My8a_mark{color:var(--dsw-alias-state-business-primary);display:flex;position:absolute;top:3px;right:3px}";
const tagId$5 = "@transo/transo-lab-materials/labEmbedded/type-icons.module.css";
if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$5) + "]") === null) {
	const tag = document.createElement("style");
	tag.dataset.plugin = "@transo/transo-lab-materials";
	tag.dataset.pluginCss = tagId$5;
	tag.textContent = css$5;
	document.head.appendChild(tag);
}
var type_icons_module_css_default = {
	"caption": "labEmbedded_C2My8a_caption",
	"cell": "labEmbedded_C2My8a_cell",
	"cellButton": "labEmbedded_C2My8a_cellButton",
	"cellChosen": "labEmbedded_C2My8a_cellChosen",
	"glyph": "labEmbedded_C2My8a_glyph",
	"mark": "labEmbedded_C2My8a_mark",
	"palette": "labEmbedded_C2My8a_palette"
};
// src/client/type-icons.tsx
const BODY = {
	vial: "<path d=\"M14.5 2v17.5c0 1.4-1.1 2.5-2.5 2.5s-2.5-1.1-2.5-2.5V2\" /> <path d=\"M8.5 2h7\" /> <path d=\"M14.5 16h-5\" />",
	droplet: "<path d=\"M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5S5 13 5 15a7 7 0 0 0 7 7\" />",
	droplets: "<path d=\"M7 16.3c2.2 0 4-1.83 4-4.05 0-1.16-.57-2.26-1.71-3.19S7.29 6.75 7 5.3c-.29 1.45-1.14 2.84-2.29 3.76S3 11.1 3 12.25c0 2.22 1.8 4.05 4 4.05\" /> <path d=\"M12.56 6.6A11 11 0 0 0 14 3.02c.5 2.5 2 4.9 4 6.5s3 3.5 3 5.5a6.98 6.98 0 0 1-11.91 4.97\" />",
	microscope: "<path d=\"M6 18h8\" /> <path d=\"M3 22h18\" /> <path d=\"M14 22a7 7 0 1 0 0-14h-1\" /> <path d=\"M9 14h2\" /> <path d=\"M9 12a2 2 0 0 1-2-2V6h6v4a2 2 0 0 1-2 2Z\" /> <path d=\"M12 6V3a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v3\" />",
	cell: "<path d=\"m11 2 .925 1.848\" /> <path d=\"M13 15h.01\" /> <path d=\"m16 21-1-2.472\" /> <path d=\"m19 2-1 1.804\" /> <path d=\"m2 19 2.746-1.373\" /> <path d=\"m22 16-2.474-2.13\" /> <path d=\"m22 5-1.804 1\" /> <path d=\"m3 10 2 2\" /> <path d=\"M9 16h.01\" /> <path d=\"M9 20v2\" /> <path d=\"M9.33 7.035c-.51 1.478-1.786 2.93-3.09 3.794A5 5 0 0 0 9 20a12.1 12.1 0 0 0 11.902-9.916A6 6 0 0 0 9.33 7.035\" /> <circle cx=\"15\" cy=\"9\" r=\"2\" />",
	dna: "<path d=\"m10 16 1.5 1.5\" /> <path d=\"m14 8-1.5-1.5\" /> <path d=\"M15 2c-1.798 1.998-2.518 3.995-2.807 5.993\" /> <path d=\"m16.5 10.5 1 1\" /> <path d=\"m17 6-2.891-2.891\" /> <path d=\"M2 15c6.667-6 13.333 0 20-6\" /> <path d=\"m20 9 .891.891\" /> <path d=\"M3.109 14.109 4 15\" /> <path d=\"m6.5 12.5 1 1\" /> <path d=\"m7 18 2.891 2.891\" /> <path d=\"M9 22c1.798-1.998 2.518-3.995 2.807-5.993\" />",
	pipette: "<path d=\"m12 9-8.414 8.414A2 2 0 0 0 3 18.828v1.344a2 2 0 0 1-.586 1.414A2 2 0 0 1 3.828 21h1.344a2 2 0 0 0 1.414-.586L15 12\" /> <path d=\"m18 9 .4.4a1 1 0 1 1-3 3l-3.8-3.8a1 1 0 1 1 3-3l.4.4 3.4-3.4a1 1 0 1 1 3 3z\" /> <path d=\"m2 22 .414-.414\" />",
	molecule: "<circle cx=\"12\" cy=\"12\" r=\"1\" /> <path d=\"M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5\" /> <path d=\"M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5\" />",
	flask: "<path d=\"M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2\" /> <path d=\"M6.453 15h11.094\" /> <path d=\"M8.5 2h7\" />",
	beaker: "<path d=\"M4.5 3h15\" /> <path d=\"M6 3v16a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V3\" /> <path d=\"M6 14h12\" />",
	rack: "<path d=\"M9 2v17.5A2.5 2.5 0 0 1 6.5 22 2.5 2.5 0 0 1 4 19.5V2\" /> <path d=\"M20 2v17.5a2.5 2.5 0 0 1-2.5 2.5 2.5 2.5 0 0 1-2.5-2.5V2\" /> <path d=\"M3 2h7\" /> <path d=\"M14 2h7\" /> <path d=\"M9 16H4\" /> <path d=\"M20 16h-5\" />",
	syringe: "<path d=\"m18 2 4 4\" /> <path d=\"m17 7 3-3\" /> <path d=\"M19 9 8.7 19.3c-1 1-2.5 1-3.4 0l-.6-.6c-1-1-1-2.5 0-3.4L15 5\" /> <path d=\"m9 11 4 4\" /> <path d=\"m5 19-3 3\" /> <path d=\"m14 4 6 6\" />",
	virus: "<path d=\"M12 14.991h.01\" /> <path d=\"M12 22v-3\" /> <path d=\"M12 2v3\" /> <path d=\"M13 22h-2\" /> <path d=\"M13 2h-2\" /> <path d=\"M13.99 10H14\" /> <path d=\"m16.5 19.794-1-1.733\" /> <path d=\"m16.5 4.205-1 1.732\" /> <path d=\"m19.794 16.5-1.732-1\" /> <path d=\"m19.794 7.5-1.732 1\" /> <path d=\"M2 12h3\" /> <path d=\"M2 13v-2\" /> <path d=\"M22 12h-3\" /> <path d=\"M22 13v-2\" /> <path d=\"m4.206 16.5 1.732-1\" /> <path d=\"m4.206 7.5 1.732 1\" /> <path d=\"m7.5 19.794 1-1.733\" /> <path d=\"m7.5 4.205 1 1.732\" /> <path d=\"M9 12h.01\" /> <circle cx=\"12\" cy=\"12\" r=\"7\" />",
	brain: "<path d=\"M12 18V5\" /> <path d=\"M15 13a4.17 4.17 0 0 1-3-4 4.17 4.17 0 0 1-3 4\" /> <path d=\"M17.707 6.294A3 3 0 1 0 12 5a3 3 0 1 0-5.707 1.294\" /> <path d=\"M17.996 5.125a4 4 0 0 1 2.526 5.77\" /> <path d=\"M18 18a4 4 0 0 0 2-7.465\" /> <path d=\"M19.967 17.482a4 4 0 1 1-7.967.517 4 4 0 1 1-7.967-.517\" /> <path d=\"M6 18a4 4 0 0 1-2-7.465\" /> <path d=\"M6.004 5.125a4 4 0 0 0-2.526 5.77\" />",
	biohazard: "<circle cx=\"12\" cy=\"11.9\" r=\"2\" /> <path d=\"M6.7 3.4c-.9 2.5 0 5.2 2.2 6.7C6.5 9 3.7 9.6 2 11.6\" /> <path d=\"m8.9 10.1 1.4.8\" /> <path d=\"M17.3 3.4c.9 2.5 0 5.2-2.2 6.7 2.4-1.2 5.2-.6 6.9 1.5\" /> <path d=\"m15.1 10.1-1.4.8\" /> <path d=\"M16.7 20.8c-2.6-.4-4.6-2.6-4.7-5.3-.2 2.6-2.1 4.8-4.7 5.2\" /> <path d=\"M12 13.9v1.6\" /> <path d=\"M13.5 5.4q-1.5-.3-3 0\" /> <path d=\"M17 16.4c.7-.7 1.2-1.6 1.5-2.5\" /> <path d=\"M5.5 13.9c.3.9.8 1.8 1.5 2.5\" />",
	pill: "<path d=\"m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7\" /> <path d=\"m8.5 8.5 7 7\" />",
	ring: "<path d=\"M20.341 6.484A10 10 0 0 1 10.266 21.85\" /> <path d=\"M3.659 17.516A10 10 0 0 1 13.74 2.152\" /> <circle cx=\"12\" cy=\"12\" r=\"3\" /> <circle cx=\"19\" cy=\"5\" r=\"2\" /> <circle cx=\"5\" cy=\"19\" r=\"2\" />",
	thermometer: "<path d=\"M14 4v10.54a4 4 0 1 1-4 0V4a2 2 0 0 1 4 0\" />"
};
/** Draw a type's icon. A saved name from the previous icon set is ignored and the category's own glyph is used. */
function sampleTypeIcon(iconKey, typeKey = "", size = 16) {
	const name = isSampleTypeIcon(iconKey) ? iconKey : defaultTypeIcon(typeKey);
	return /* @__PURE__ */ jsx("svg", {
		width: size,
		height: size,
		viewBox: "0 0 24 24",
		fill: "none",
		stroke: "currentColor",
		strokeWidth: 2,
		strokeLinecap: "round",
		strokeLinejoin: "round",
		"aria-hidden": "true",
		dangerouslySetInnerHTML: { __html: BODY[name] }
	});
}
/** The whole icon set as a single-choice picker; the chosen cell is marked. */
function IconPalette({ value, onChange }) {
	return /* @__PURE__ */ jsx("div", {
		className: type_icons_module_css_default.palette,
		role: "radiogroup",
		"aria-label": t("type.sample-type-icons"),
		children: SAMPLE_TYPE_ICONS.map((key) => {
			const chosen = value === key;
			return /* @__PURE__ */ jsxs("button", {
				type: "button",
				role: "radio",
				"aria-checked": chosen,
				className: chosen ? `${type_icons_module_css_default.cell} ${type_icons_module_css_default.cellButton} ${type_icons_module_css_default.cellChosen}` : `${type_icons_module_css_default.cell} ${type_icons_module_css_default.cellButton}`,
				onClick: () => {
					onChange(key);
				},
				children: [
					/* @__PURE__ */ jsx("span", {
						className: type_icons_module_css_default.glyph,
						children: sampleTypeIcon(key, key, 22)
					}),
					/* @__PURE__ */ jsx("span", {
						className: type_icons_module_css_default.caption,
						children: typeIconLabel(key)
					}),
					chosen && /* @__PURE__ */ jsx("span", {
						className: type_icons_module_css_default.mark,
						children: icon(ICON.check, 12)
					})
				]
			}, key);
		})
	});
}
// \0lab-css:src/client/ui.module.css.mjs
const css$4 = ".labEmbedded_dFofva_view{flex-direction:column;gap:16px;min-width:0;display:flex}.labEmbedded_dFofva_toolbar{flex-wrap:wrap;align-items:center;gap:8px;min-width:0;display:flex}.labEmbedded_dFofva_grow{flex:160px;min-width:0}.labEmbedded_dFofva_chips{flex-wrap:wrap;gap:6px;min-width:0;display:flex}.labEmbedded_dFofva_section{flex-direction:column;gap:8px;min-width:0;display:flex}.labEmbedded_dFofva_sectionHead{min-width:0;color:var(--dsw-alias-label-primary);justify-content:space-between;align-items:center;gap:8px;font-weight:500;display:flex}.labEmbedded_dFofva_sectionTitle{text-overflow:ellipsis;white-space:nowrap;min-width:0;overflow:hidden}.labEmbedded_dFofva_list{flex-direction:column;gap:2px;min-width:0;display:flex}.labEmbedded_dFofva_row{border-radius:var(--dsw-radius-lg);min-width:0;color:inherit;text-align:start;background:0 0;border:none;align-items:center;gap:12px;padding:8px;display:flex}.labEmbedded_dFofva_rowButton{cursor:pointer}@media (hover:hover){.labEmbedded_dFofva_rowButton:hover{background:var(--dsw-alias-interactive-bg-hover)}}.labEmbedded_dFofva_rowGlyph{color:var(--dsw-alias-label-tertiary);flex:none;align-items:center;display:flex}.labEmbedded_dFofva_rowMain{flex-direction:row;flex:auto;align-items:baseline;gap:8px;min-width:0;display:flex}.labEmbedded_dFofva_rowTitle{text-overflow:ellipsis;white-space:nowrap;flex:0 160px;font-weight:500;line-height:23px;overflow:hidden}.labEmbedded_dFofva_metaInline{color:var(--dsw-alias-label-tertiary);white-space:nowrap;font-size:13px}.labEmbedded_dFofva_rowTitleOnly{flex-basis:100%}.labEmbedded_dFofva_rowMeta{min-width:0;color:var(--dsw-alias-label-tertiary);text-overflow:ellipsis;white-space:nowrap;flex:1 1 0;font-size:13px;line-height:21px;overflow:hidden}.labEmbedded_dFofva_rowEnd{color:var(--dsw-alias-label-tertiary);flex:none;align-items:center;gap:8px;font-size:13px;display:flex}.labEmbedded_dFofva_rowWrap{flex-wrap:wrap}.labEmbedded_dFofva_filters,.labEmbedded_dFofva_filterTabs{flex-wrap:wrap;align-items:center;gap:8px 12px;display:flex}.labEmbedded_dFofva_filterTab{height:28px;color:var(--dsw-alias-label-tertiary);font:inherit;white-space:nowrap;cursor:pointer;background:0 0;border:0;border-radius:14px;flex:none;align-items:center;padding:0 10px;line-height:22px;display:inline-flex}@media (hover:hover){.labEmbedded_dFofva_filterTab:hover{background:var(--dsw-alias-interactive-bg-hover)}}.labEmbedded_dFofva_filterTabActive{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}.labEmbedded_dFofva_filterDivider{border-left:.5px solid var(--dsw-alias-border-l3);width:0;height:16px}.labEmbedded_dFofva_searchRow{align-items:center;gap:8px;min-width:0;display:flex}.labEmbedded_dFofva_catalogMore{flex:none;width:36px;height:36px;padding:0}.labEmbedded_dFofva_searchField{box-sizing:border-box;border:.5px solid var(--dsw-alias-border-l3);min-width:0;height:36px;color:var(--dsw-alias-label-tertiary);border-radius:12px;flex:1;align-items:center;margin:0;padding:0 10px;transition:border-color .15s;display:flex}@media (hover:hover){.labEmbedded_dFofva_searchField:hover{border-color:var(--dsw-alias-border-l2)}}.labEmbedded_dFofva_searchField:focus-within{border-color:var(--dsw-alias-state-business-primary)}.labEmbedded_dFofva_searchField>:first-child{background:0 0;border:0;border-radius:0;flex:1;min-width:0;height:100%;padding:0}.labEmbedded_dFofva_searchField>:first-child:focus-within{border-color:#0000}.labEmbedded_dFofva_searchField input::placeholder{color:var(--dsw-alias-label-caption)}.labEmbedded_dFofva_searchField input:focus-visible{outline:none}.labEmbedded_dFofva_searchField input::-webkit-search-cancel-button{display:none}.labEmbedded_dFofva_searchClear{width:28px;height:28px;color:var(--dsw-alias-label-tertiary);flex:none;margin-right:-6px;padding:0}.labEmbedded_dFofva_headerAction{border-radius:16px;height:32px;padding:0 12px;font-size:13px;line-height:20px}.labEmbedded_dFofva_paneAction{justify-content:flex-end;display:flex}.labEmbedded_dFofva_detail{--detail-gutter:24px;flex-direction:column;flex:auto;min-width:0;height:100%;min-height:0;display:flex}.labEmbedded_dFofva_detailBar{height:44px;min-height:44px;padding:0 calc(var(--detail-gutter) - 8px) 0 var(--detail-gutter);border-bottom:.5px solid var(--dsw-alias-border-l3);flex-shrink:0;justify-content:flex-end;align-items:center;display:flex}.labEmbedded_dFofva_detailIconButton{width:28px;height:28px;color:var(--dsw-alias-label-tertiary);flex:none;padding:0}.labEmbedded_dFofva_detailScroll{min-height:0;padding:24px var(--detail-gutter) 28px;scrollbar-gutter:stable;flex-direction:column;flex:1;gap:20px;display:flex;overflow:auto}.labEmbedded_dFofva_detailHeader{flex-direction:column;gap:4px;min-width:0;display:flex}.labEmbedded_dFofva_detailTitle{overflow-wrap:anywhere;margin:0;font-size:20px;font-weight:500;line-height:28px}.labEmbedded_dFofva_detailDescription{color:var(--dsw-alias-label-tertiary);font-size:13px;line-height:20px}.labEmbedded_dFofva_actions{flex-wrap:wrap;gap:6px;min-width:0;display:flex}.labEmbedded_dFofva_form{flex-direction:column;gap:12px;min-width:0;display:flex}.labEmbedded_dFofva_formGrid{grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:12px;min-width:0;display:grid}.labEmbedded_dFofva_field{flex-direction:column;gap:4px;min-width:0;display:flex}.labEmbedded_dFofva_fieldWide{grid-column:1/-1}.labEmbedded_dFofva_fieldLabel{color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xxs-12)}.labEmbedded_dFofva_required{color:var(--dsw-alias-state-error-primary)}.labEmbedded_dFofva_hint{color:var(--dsw-alias-label-tertiary);font:var(--dsw-font-xxs-12)}.labEmbedded_dFofva_notice{border:.5px solid var(--dsw-alias-border-l3);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-2);min-width:0;color:var(--dsw-alias-label-secondary);font:var(--dsw-font-xs-13);align-items:flex-start;gap:8px;padding:8px 12px;display:flex}.labEmbedded_dFofva_noticeText{overflow-wrap:anywhere;flex:auto;min-width:0}.labEmbedded_dFofva_center{color:var(--dsw-alias-label-tertiary);font:var(--dsw-font-xs-13);justify-content:center;align-items:center;padding:24px 0;display:flex}.labEmbedded_dFofva_kv{font:var(--dsw-font-xs-13);grid-template-columns:minmax(72px,max-content) minmax(0,1fr);gap:4px 12px;display:grid}.labEmbedded_dFofva_kvPair{display:contents}.labEmbedded_dFofva_kvKey{color:var(--dsw-alias-label-tertiary)}.labEmbedded_dFofva_kvValue{overflow-wrap:anywhere;min-width:0}.labEmbedded_dFofva_timelineItem{border-bottom:.5px solid var(--dsw-alias-border-l2);font:var(--dsw-font-xs-13);flex-direction:column;gap:2px;padding:6px 0;display:flex}.labEmbedded_dFofva_timelineHead{flex-wrap:wrap;align-items:baseline;gap:4px 8px;display:flex}.labEmbedded_dFofva_timelineTime{color:var(--dsw-alias-label-tertiary);font:var(--dsw-font-xxs-12)}.labEmbedded_dFofva_timelineNote{color:var(--dsw-alias-label-tertiary);font:var(--dsw-font-xxs-12);overflow-wrap:anywhere}.labEmbedded_dFofva_modalBody{flex-direction:column;gap:16px;min-width:0;display:flex}.labEmbedded_dFofva_mono{overflow-wrap:anywhere}.labEmbedded_dFofva_indent{padding-inline-start:16px}.labEmbedded_dFofva_labelPreview{flex-wrap:wrap;align-items:center;gap:12px;display:flex}.labEmbedded_dFofva_qrBox{flex:none;width:112px;height:112px}.labEmbedded_dFofva_barBox{width:min(100%,280px);height:56px}.labEmbedded_dFofva_qrBox svg,.labEmbedded_dFofva_barBox svg{width:100%;height:100%;display:block}.labEmbedded_dFofva_checkCell{flex:none}.labEmbedded_dFofva_checkOnly{gap:0;position:relative}.labEmbedded_dFofva_checkOnly span{clip-path:inset(50%);white-space:nowrap;width:1px;height:1px;position:absolute;overflow:hidden}.labEmbedded_dFofva_steps{color:var(--dsw-alias-label-tertiary);font:var(--dsw-font-xxs-12);flex-wrap:wrap;gap:6px 12px;display:flex}.labEmbedded_dFofva_step{align-items:center;gap:4px;display:inline-flex}.labEmbedded_dFofva_stepActive{color:var(--dsw-alias-label-primary)}@container (width<=480px){.labEmbedded_dFofva_filterDivider{display:none}}@container (width<=340px){.labEmbedded_dFofva_row{flex-wrap:wrap}.labEmbedded_dFofva_rowEnd{flex-wrap:wrap;flex-basis:100%}}";
const tagId$4 = "@transo/transo-lab-materials/labEmbedded/ui.module.css";
if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$4) + "]") === null) {
	const tag = document.createElement("style");
	tag.dataset.plugin = "@transo/transo-lab-materials";
	tag.dataset.pluginCss = tagId$4;
	tag.textContent = css$4;
	document.head.appendChild(tag);
}
var ui_module_css_default = {
	"actions": "labEmbedded_dFofva_actions",
	"barBox": "labEmbedded_dFofva_barBox",
	"catalogMore": "labEmbedded_dFofva_catalogMore",
	"center": "labEmbedded_dFofva_center",
	"checkCell": "labEmbedded_dFofva_checkCell",
	"checkOnly": "labEmbedded_dFofva_checkOnly",
	"chips": "labEmbedded_dFofva_chips",
	"detail": "labEmbedded_dFofva_detail",
	"detailBar": "labEmbedded_dFofva_detailBar",
	"detailDescription": "labEmbedded_dFofva_detailDescription",
	"detailHeader": "labEmbedded_dFofva_detailHeader",
	"detailIconButton": "labEmbedded_dFofva_detailIconButton",
	"detailScroll": "labEmbedded_dFofva_detailScroll",
	"detailTitle": "labEmbedded_dFofva_detailTitle",
	"field": "labEmbedded_dFofva_field",
	"fieldLabel": "labEmbedded_dFofva_fieldLabel",
	"fieldWide": "labEmbedded_dFofva_fieldWide",
	"filterDivider": "labEmbedded_dFofva_filterDivider",
	"filterTab": "labEmbedded_dFofva_filterTab",
	"filterTabActive": "labEmbedded_dFofva_filterTabActive",
	"filterTabs": "labEmbedded_dFofva_filterTabs",
	"filters": "labEmbedded_dFofva_filters",
	"form": "labEmbedded_dFofva_form",
	"formGrid": "labEmbedded_dFofva_formGrid",
	"grow": "labEmbedded_dFofva_grow",
	"headerAction": "labEmbedded_dFofva_headerAction",
	"hint": "labEmbedded_dFofva_hint",
	"indent": "labEmbedded_dFofva_indent",
	"kv": "labEmbedded_dFofva_kv",
	"kvKey": "labEmbedded_dFofva_kvKey",
	"kvPair": "labEmbedded_dFofva_kvPair",
	"kvValue": "labEmbedded_dFofva_kvValue",
	"labelPreview": "labEmbedded_dFofva_labelPreview",
	"list": "labEmbedded_dFofva_list",
	"metaInline": "labEmbedded_dFofva_metaInline",
	"modalBody": "labEmbedded_dFofva_modalBody",
	"mono": "labEmbedded_dFofva_mono",
	"notice": "labEmbedded_dFofva_notice",
	"noticeText": "labEmbedded_dFofva_noticeText",
	"paneAction": "labEmbedded_dFofva_paneAction",
	"qrBox": "labEmbedded_dFofva_qrBox",
	"required": "labEmbedded_dFofva_required",
	"row": "labEmbedded_dFofva_row",
	"rowButton": "labEmbedded_dFofva_rowButton",
	"rowEnd": "labEmbedded_dFofva_rowEnd",
	"rowGlyph": "labEmbedded_dFofva_rowGlyph",
	"rowMain": "labEmbedded_dFofva_rowMain",
	"rowMeta": "labEmbedded_dFofva_rowMeta",
	"rowTitle": "labEmbedded_dFofva_rowTitle",
	"rowTitleOnly": "labEmbedded_dFofva_rowTitleOnly",
	"rowWrap": "labEmbedded_dFofva_rowWrap",
	"searchClear": "labEmbedded_dFofva_searchClear",
	"searchField": "labEmbedded_dFofva_searchField",
	"searchRow": "labEmbedded_dFofva_searchRow",
	"section": "labEmbedded_dFofva_section",
	"sectionHead": "labEmbedded_dFofva_sectionHead",
	"sectionTitle": "labEmbedded_dFofva_sectionTitle",
	"step": "labEmbedded_dFofva_step",
	"stepActive": "labEmbedded_dFofva_stepActive",
	"steps": "labEmbedded_dFofva_steps",
	"timelineHead": "labEmbedded_dFofva_timelineHead",
	"timelineItem": "labEmbedded_dFofva_timelineItem",
	"timelineNote": "labEmbedded_dFofva_timelineNote",
	"timelineTime": "labEmbedded_dFofva_timelineTime",
	"toolbar": "labEmbedded_dFofva_toolbar",
	"view": "labEmbedded_dFofva_view"
};
// src/client/ui.tsx
/** Layout compositions of Transo Reasona primitives shared by every view. No visual style is defined here. */
const cx = (...names) => names.filter(Boolean).join(" ");
const S = ui_module_css_default;
function Loading() {
	return /* @__PURE__ */ jsx("div", {
		className: ui_module_css_default.center,
		role: "status",
		"aria-label": t("ui.loading"),
		children: /* @__PURE__ */ jsx(StateDot, {
			state: "ongoing",
			size: 16
		})
	});
}
function Empty({ text }) {
	return /* @__PURE__ */ jsx("div", {
		className: ui_module_css_default.center,
		children: text
	});
}
function Notice({ text, action, onAction }) {
	return /* @__PURE__ */ jsxs("div", {
		className: ui_module_css_default.notice,
		role: "alert",
		children: [/* @__PURE__ */ jsx("span", {
			className: ui_module_css_default.noticeText,
			children: text
		}), action !== void 0 && onAction !== void 0 && /* @__PURE__ */ jsx(Button, {
			size: "sm",
			variant: "outline",
			onClick: onAction,
			children: action
		})]
	});
}
function Section({ title, actions, children }) {
	return /* @__PURE__ */ jsxs("section", {
		className: ui_module_css_default.section,
		children: [/* @__PURE__ */ jsxs("div", {
			className: ui_module_css_default.sectionHead,
			children: [/* @__PURE__ */ jsx("span", {
				className: ui_module_css_default.sectionTitle,
				children: title
			}), actions !== void 0 && /* @__PURE__ */ jsx("span", {
				className: ui_module_css_default.actions,
				children: actions
			})]
		}), children]
	});
}
function Row({ title, meta, end, onClick, lead, glyph, label }) {
	const body = /* @__PURE__ */ jsxs(Fragment, { children: [
		lead !== void 0 && /* @__PURE__ */ jsx("span", {
			className: ui_module_css_default.checkCell,
			onClick: (event) => {
				event.stopPropagation();
			},
			children: lead
		}),
		glyph !== void 0 && /* @__PURE__ */ jsx("span", {
			className: ui_module_css_default.rowGlyph,
			"aria-hidden": "true",
			children: glyph
		}),
		/* @__PURE__ */ jsxs("span", {
			className: ui_module_css_default.rowMain,
			title: [title, meta].filter((x) => typeof x === "string" && x !== "").join("  ·  ") || void 0,
			children: [/* @__PURE__ */ jsx("span", {
				className: cx(ui_module_css_default.rowTitle, (meta === void 0 || meta === "") && ui_module_css_default.rowTitleOnly),
				children: title
			}), meta !== void 0 && meta !== "" && /* @__PURE__ */ jsx("span", {
				className: ui_module_css_default.rowMeta,
				children: meta
			})]
		}),
		end !== void 0 && /* @__PURE__ */ jsx("span", {
			className: ui_module_css_default.rowEnd,
			onClick: (event) => {
				if (event.target instanceof Element && event.target.closest("button") !== null) event.stopPropagation();
			},
			children: end
		})
	] });
	if (onClick === void 0) return /* @__PURE__ */ jsx("div", {
		className: ui_module_css_default.row,
		children: body
	});
	const onKeyDown = (event) => {
		if (event.target !== event.currentTarget) return;
		if (event.key === "Enter" || event.key === " ") {
			event.preventDefault();
			onClick();
		}
	};
	return /* @__PURE__ */ jsx("div", {
		className: cx(ui_module_css_default.row, ui_module_css_default.rowButton),
		role: "button",
		tabIndex: 0,
		"aria-label": label,
		onClick,
		onKeyDown,
		children: body
	});
}
/** Filter chips: the Tasks page's borderless 28px capsules, the selected one on the hover fill. */
function FilterTabs({ value, options, onChange, label }) {
	return /* @__PURE__ */ jsx("div", {
		className: ui_module_css_default.filterTabs,
		role: "group",
		"aria-label": label,
		children: options.map((o) => /* @__PURE__ */ jsx("button", {
			type: "button",
			className: cx(ui_module_css_default.filterTab, value === o.value && ui_module_css_default.filterTabActive),
			"aria-pressed": value === o.value,
			onClick: () => {
				onChange(o.value);
			},
			children: o.label
		}, o.value))
	});
}
/** The Tasks page's search field: a 36px hairline box around the Input primitive, with an inline clear button. */
function SearchField({ value, onChange, placeholder, label, onEnter, more }) {
	return /* @__PURE__ */ jsxs("div", {
		className: ui_module_css_default.searchRow,
		children: [/* @__PURE__ */ jsxs("div", {
			className: ui_module_css_default.searchField,
			children: [/* @__PURE__ */ jsx(Input, {
				type: "search",
				icon: icon(ICON.search, 14),
				"aria-label": label,
				placeholder,
				value,
				onChange: (event) => {
					onChange(event.currentTarget.value);
				},
				onKeyDown: (event) => {
					if (onEnter !== void 0 && event.key === "Enter" && !event.nativeEvent.isComposing) onEnter();
				}
			}), value !== "" && /* @__PURE__ */ jsx(Button, {
				size: "sm",
				variant: "ghost",
				className: ui_module_css_default.searchClear,
				"aria-label": t("samples.clear"),
				icon: icon(ICON.close, 14),
				onClick: () => {
					onChange("");
				}
			})]
		}), more]
	});
}
/**
* The view's one creation action: in the page it sits in the heading beside the title (as on the Tasks page);
* in the sidebar pane it leads the view on its own right-aligned line.
*/
function PrimaryAction({ label, onClick }) {
	const layout = useContext(LayoutContext);
	const active = useContext(ActiveContext);
	const button = /* @__PURE__ */ jsx(Button, {
		variant: "primary",
		size: "sm",
		className: ui_module_css_default.headerAction,
		icon: icon(ICON.plus, 13),
		onClick,
		children: label
	});
	if (!layout.page) return /* @__PURE__ */ jsx("div", {
		className: ui_module_css_default.paneAction,
		children: button
	});
	if (!active || layout.actionHost === null) return null;
	return createPortal(button, layout.actionHost);
}
/**
* The open record. In the page it fills the right-hand column beside the list (as the Tasks page's detail);
* in the narrow sidebar pane it is a dialog.
*/
function DetailShell({ title, description, onClose, children }) {
	const layout = useContext(LayoutContext);
	const active = useContext(ActiveContext);
	const inPage = layout.page && layout.detailHost !== null;
	const { setDetailOpen } = layout;
	useEffect(() => {
		if (!inPage || !active) return void 0;
		setDetailOpen(true);
		return () => {
			setDetailOpen(false);
		};
	}, [
		inPage,
		active,
		setDetailOpen
	]);
	if (!inPage) return /* @__PURE__ */ jsx(Modal, {
		open: true,
		title,
		...description === void 0 ? {} : { description },
		closeLabel: t("ui.close"),
		onClose,
		children
	});
	if (!active || layout.detailHost === null) return null;
	return createPortal(/* @__PURE__ */ jsxs("section", {
		className: ui_module_css_default.detail,
		"aria-label": title,
		onKeyDown: (event) => {
			if (event.key === "Escape" && !event.defaultPrevented) {
				event.preventDefault();
				onClose();
			}
		},
		children: [/* @__PURE__ */ jsx("div", {
			className: ui_module_css_default.detailBar,
			children: /* @__PURE__ */ jsx(Button, {
				variant: "ghost",
				size: "sm",
				className: ui_module_css_default.detailIconButton,
				"aria-label": t("ui.close"),
				icon: icon(ICON.close, 14),
				onClick: onClose
			})
		}), /* @__PURE__ */ jsxs("div", {
			className: ui_module_css_default.detailScroll,
			children: [/* @__PURE__ */ jsxs("div", {
				className: ui_module_css_default.detailHeader,
				children: [/* @__PURE__ */ jsx("h2", {
					className: ui_module_css_default.detailTitle,
					children: title
				}), description !== void 0 && /* @__PURE__ */ jsx("div", {
					className: ui_module_css_default.detailDescription,
					children: description
				})]
			}), children]
		})]
	}), layout.detailHost);
}
function Kv({ rows }) {
	const visible = rows.filter(([, v]) => v !== void 0 && v !== "" && v !== null);
	return /* @__PURE__ */ jsx("div", {
		className: ui_module_css_default.kv,
		children: visible.map(([k, v]) => /* @__PURE__ */ jsxs("span", {
			className: ui_module_css_default.kvPair,
			children: [/* @__PURE__ */ jsx("span", {
				className: ui_module_css_default.kvKey,
				children: k
			}), /* @__PURE__ */ jsx("span", {
				className: ui_module_css_default.kvValue,
				children: v
			})]
		}, k))
	});
}
function statusTone(status) {
	switch (status) {
		case "in_stock":
		case "available":
		case "completed":
		case "approved":
		case "active":
		case "pass":
		case "done": return "success";
		case "dispensed":
		case "in_use":
		case "executing":
		case "in_transit":
		case "assigned":
		case "reviewing":
		case "reported": return "info";
		case "maintenance":
		case "returned":
		case "rejected":
		case "pending":
		case "urgent": return "warning";
		case "discarded":
		case "retired":
		case "cancelled":
		case "fail":
		case "expired":
		case "scrapped": return "danger";
		default: return "neutral";
	}
}
function StatusTag({ status, label }) {
	return /* @__PURE__ */ jsx(Tag, {
		tone: statusTone(status),
		children: label
	});
}
const EMPTY = "__empty";
function SelectMenu({ value, options, onChange, label, placeholder, disabled }) {
	const [open, setOpen] = useState(false);
	const shown = options.find((o) => o.value === value)?.label ?? placeholder ?? t("ui.select");
	return /* @__PURE__ */ jsx(Menu, {
		open,
		portal: true,
		dense: true,
		selectedId: value === "" ? EMPTY : value,
		onClose: () => {
			setOpen(false);
		},
		onSelect: (id) => {
			onChange(id === EMPTY ? "" : id);
			setOpen(false);
		},
		items: options.map((o) => ({
			id: o.value === "" ? EMPTY : o.value,
			label: o.label
		})),
		anchor: /* @__PURE__ */ jsx(Button, {
			variant: "outline",
			size: "sm",
			disabled,
			"aria-label": label,
			"aria-haspopup": "listbox",
			"aria-expanded": open,
			onClick: () => {
				setOpen((o) => !o);
			},
			children: jsx("span", { children: shown })
		})
	});
}
/** The Tasks page's "more" control beside the search field: a 36px outlined ellipsis button with a menu. */
function MoreMenu({ label, items, onSelect }) {
	const [open, setOpen] = useState(false);
	return /* @__PURE__ */ jsx(Menu, {
		open,
		portal: true,
		dense: true,
		align: "end",
		onClose: () => {
			setOpen(false);
		},
		onSelect: (id) => {
			setOpen(false);
			onSelect(id);
		},
		items,
		anchor: /* @__PURE__ */ jsx(Button, {
			variant: "outline",
			className: ui_module_css_default.catalogMore,
			"aria-label": label,
			"aria-haspopup": "menu",
			"aria-expanded": open,
			icon: icon(ICON.more, 16),
			onClick: () => {
				setOpen((o) => !o);
			}
		})
	});
}
/** Small "more actions" menu used on dense rows. */
function ActionMenu({ label, items, onSelect }) {
	const [open, setOpen] = useState(false);
	return /* @__PURE__ */ jsx(Menu, {
		open,
		portal: true,
		dense: true,
		align: "end",
		onClose: () => {
			setOpen(false);
		},
		onSelect: (id) => {
			setOpen(false);
			onSelect(id);
		},
		items,
		anchor: /* @__PURE__ */ jsx(Button, {
			variant: "ghost",
			size: "sm",
			"aria-label": label,
			"aria-haspopup": "menu",
			"aria-expanded": open,
			icon: icon(ICON.more, 16),
			onClick: () => {
				setOpen((o) => !o);
			}
		})
	});
}
function Timeline({ events }) {
	if (events.length === 0) return /* @__PURE__ */ jsx(Empty, { text: t("equipment.no-records-yet") });
	return /* @__PURE__ */ jsx("div", {
		className: ui_module_css_default.list,
		children: events.map((e) => /* @__PURE__ */ jsxs("div", {
			className: ui_module_css_default.timelineItem,
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: ui_module_css_default.timelineHead,
					children: [
						/* @__PURE__ */ jsx("span", { children: actionLabel(e.action) }),
						e.toStatus !== void 0 && /* @__PURE__ */ jsx("span", {
							className: ui_module_css_default.timelineTime,
							children: e.fromStatus === void 0 ? anyStatusLabel(e.toStatus) : `${anyStatusLabel(e.fromStatus)} → ${anyStatusLabel(e.toStatus)}`
						}),
						e.toLocation !== void 0 && /* @__PURE__ */ jsx("span", {
							className: ui_module_css_default.timelineTime,
							children: e.toLocation
						})
					]
				}),
				/* @__PURE__ */ jsxs("div", {
					className: ui_module_css_default.timelineTime,
					children: [
						formatDateTime(e.ts),
						" · ",
						e.operator
					]
				}),
				e.note !== void 0 && e.note !== "" && /* @__PURE__ */ jsx("div", {
					className: ui_module_css_default.timelineNote,
					children: e.note
				})
			]
		}, e.id))
	});
}
function defaultValue(f) {
	return f.initial ?? (f.kind === "bool" ? false : f.kind === "select" ? f.options?.[0]?.value ?? "" : "");
}
/** Current value of every field: edited value when present, otherwise its default. */
function resolveValues(fields, values) {
	const out = {};
	for (const f of fields) out[f.key] = values[f.key] ?? defaultValue(f);
	return out;
}
/** Convert form values to command params: empty strings are dropped, `f.` / `d.` prefixed keys nest under `fields` / `docFields`. */
function formParams(values, fields) {
	const params = {};
	const nested = {};
	for (const f of fields) {
		const raw = values[f.key];
		let value;
		if (typeof raw === "boolean") value = raw;
		else {
			const text = (raw ?? "").trim();
			if (text === "") continue;
			value = f.kind === "number" ? Number(text) : f.kind === "datetime" ? new Date(text).toISOString() : text;
		}
		const nest = f.key.startsWith("f.") ? "fields" : f.key.startsWith("d.") ? "docFields" : void 0;
		if (nest === void 0) params[f.key] = value;
		else (nested[nest] ??= {})[f.key.slice(2)] = value;
	}
	for (const [k, v] of Object.entries(nested)) params[k] = v;
	return params;
}
/** Form fields for a list of custom field definitions (keys prefixed so formParams nests them). */
function customFormFields(defs, prefix, current) {
	return defs.map((d) => {
		const base = {
			key: `${prefix}${d.key}`,
			label: d.unit === void 0 ? d.label : `${d.label} (${d.unit})`,
			required: d.required === true
		};
		const cur = current?.[d.key];
		if (d.type === "select") return {
			...base,
			kind: "select",
			options: [{
				value: "",
				label: "—"
			}, ...(d.options ?? []).map((o) => ({
				value: o,
				label: o
			}))],
			initial: typeof cur === "string" ? cur : ""
		};
		if (d.type === "bool") return {
			...base,
			kind: "bool",
			initial: cur === true
		};
		const kind = d.type === "number" ? "number" : d.type === "date" ? "date" : "text";
		return {
			...base,
			kind,
			initial: cur === void 0 || cur === null ? "" : String(cur)
		};
	});
}
function FormModal({ title, description, registration = false, fields: fieldSource, submitLabel, onSubmit, onClose, children }) {
	const [edited, setValues] = useState({});
	const fields = typeof fieldSource === "function" ? fieldSource(edited) : fieldSource;
	const values = resolveValues(fields, edited);
	const [error, setError] = useState(void 0);
	const [busy, setBusy] = useState(false);
	const missing = fields.some((f) => f.required === true && f.kind !== "bool" && String(values[f.key] ?? "").trim() === "");
	const set = (key, value) => {
		setValues((v) => ({
			...v,
			[key]: value
		}));
	};
	const submit = async () => {
		if (busy || missing) return;
		setBusy(true);
		setError(void 0);
		const message = await onSubmit(values, fields);
		setBusy(false);
		if (message === void 0) onClose();
		else setError(message);
	};
	const onEnter = (event) => {
		if (event.key === "Enter" && !event.nativeEvent.isComposing) {
			event.preventDefault();
			submit();
		}
	};
	const control = (f) => {
		const value = values[f.key];
		const kind = f.kind ?? "text";
		if (kind === "bool") return /* @__PURE__ */ jsx(Checkbox, {
			checked: value === true,
			label: f.label,
			onChange: (next) => {
				set(f.key, next);
			}
		});
		if (kind === "icons") return /* @__PURE__ */ jsx(IconPalette, {
			value: String(value ?? ""),
			onChange: (next) => {
				set(f.key, next);
			}
		});
		if (kind === "select") return /* @__PURE__ */ jsx(SelectMenu, {
			value: String(value ?? ""),
			options: f.options ?? [],
			label: f.label,
			onChange: (next) => {
				set(f.key, next);
			}
		});
		return /* @__PURE__ */ jsx(Input, {
			type: kind === "number" ? "number" : kind === "date" ? "date" : kind === "datetime" ? "datetime-local" : "text",
			step: kind === "number" ? "any" : void 0,
			value: String(value ?? ""),
			placeholder: f.placeholder,
			"aria-label": f.label,
			onChange: (event) => {
				set(f.key, event.currentTarget.value);
			},
			onKeyDown: onEnter
		});
	};
	return /* @__PURE__ */ jsx(Modal, {
		open: true,
		className: registration ? registrationStyles.dialog : undefined,
		contentClassName: registration ? registrationStyles.content : undefined,
		title,
		description,
		closeLabel: t("ui.close"),
		onClose,
		footer: /* @__PURE__ */ jsxs("div", {
			className: ui_module_css_default.actions,
			children: [/* @__PURE__ */ jsx(Button, {
				variant: "ghost",
				onClick: onClose,
				children: t("label.cancel")
			}), /* @__PURE__ */ jsx(Button, {
				variant: "primary",
				disabled: busy || missing,
				onClick: () => {
					submit();
				},
				children: submitLabel
			})]
		}),
		children: /* @__PURE__ */ jsxs("div", {
			className: ui_module_css_default.form,
			children: [
				children,
				/* @__PURE__ */ jsx("div", {
					className: registration ? registrationStyles.grid : ui_module_css_default.formGrid,
					children: fields.map((f) => /* @__PURE__ */ jsxs("div", {
						className: cx(ui_module_css_default.field, (f.wide === true || f.kind === "bool") && ui_module_css_default.fieldWide),
						children: [
							f.kind !== "bool" && /* @__PURE__ */ jsxs("span", {
								className: ui_module_css_default.fieldLabel,
								children: [f.label, f.required === true && /* @__PURE__ */ jsx("span", {
									className: ui_module_css_default.required,
									children: " *"
								})]
							}),
							control(f),
							f.hint !== void 0 && /* @__PURE__ */ jsx("span", {
								className: ui_module_css_default.hint,
								children: f.hint
							})
						]
					}, f.key))
				}),
				error !== void 0 && /* @__PURE__ */ jsx(Notice, { text: error })
			]
		})
	});
}
/** Confirmation dialog: a FormModal without fields. */
function ConfirmModal({ title, text, submitLabel, onConfirm, onClose }) {
	return /* @__PURE__ */ jsx(FormModal, {
		title,
		description: text,
		fields: [],
		submitLabel,
		onSubmit: onConfirm,
		onClose
	});
}
function LabelModal({ specs, onClose }) {
	return /* @__PURE__ */ jsx(Modal, {
		open: true,
		title: t("samples.labels"),
		closeLabel: t("ui.close"),
		onClose,
		footer: /* @__PURE__ */ jsxs("div", {
			className: ui_module_css_default.actions,
			children: [/* @__PURE__ */ jsx(Button, {
				variant: "ghost",
				onClick: onClose,
				children: t("ui.close")
			}), /* @__PURE__ */ jsx(Button, {
				variant: "primary",
				onClick: () => {
					printLabels(specs);
				},
				children: t("ui.print")
			})]
		}),
		children: /* @__PURE__ */ jsx("div", {
			className: ui_module_css_default.modalBody,
			children: specs.map((spec) => /* @__PURE__ */ jsxs("div", {
				className: ui_module_css_default.section,
				children: [
					/* @__PURE__ */ jsxs("div", { children: [spec.title, spec.subtitle !== void 0 && /* @__PURE__ */ jsxs("span", {
						className: ui_module_css_default.metaInline,
						children: [" · ", spec.subtitle]
					})] }),
					/* @__PURE__ */ jsxs("div", {
						className: ui_module_css_default.labelPreview,
						children: [/* @__PURE__ */ jsx("div", {
							className: ui_module_css_default.qrBox,
							dangerouslySetInnerHTML: { __html: qrSvg(spec.code) }
						}), /* @__PURE__ */ jsx("div", {
							className: ui_module_css_default.barBox,
							dangerouslySetInnerHTML: { __html: barcodeSvg(spec.code) }
						})]
					}),
					/* @__PURE__ */ jsx("span", {
						className: ui_module_css_default.hint,
						children: spec.code
					})
				]
			}, spec.code))
		})
	});
}
// src/client/EquipmentView.tsx
/** Equipment: ledger with live status, usage, reservations (conflict-free) and maintenance. */
function EquipmentDetail({ id, lab, onClose }) {
	const query = useQuery(lab, "equipment.get", { id });
	const [dialog, setDialog] = useState(void 0);
	const close = () => {
		setDialog(void 0);
	};
	const eq = query.data?.equipment;
	const schema = lab.schema;
	const submit = async (command, params, success) => {
		const result = await lab.exec(command, params);
		if (!result.ok) return formatError(result.error);
		lab.toast(success);
	};
	const body = () => {
		if (query.error !== void 0 && eq === void 0) return /* @__PURE__ */ jsx(Notice, {
			text: formatError(query.error),
			action: t("equipment.retry"),
			onAction: query.reload
		});
		if (eq === void 0 || query.data === void 0) return /* @__PURE__ */ jsx(Loading, {});
		const { usage, maintenance, reservations } = query.data;
		const open = usage.find((u) => u.id === eq.currentUsageId);
		return /* @__PURE__ */ jsxs("div", {
			className: S.modalBody,
			children: [
				/* @__PURE__ */ jsx("div", {
					className: S.actions,
					children: /* @__PURE__ */ jsx(StatusTag, {
						status: eq.status,
						label: equipmentStatusLabel(eq.status)
					})
				}),
				/* @__PURE__ */ jsx(Kv, { rows: [
					[t("equipment.id"), eq.id],
					[t("equipment.barcode"), eq.barcode],
					[t("equipment.model"), eq.model],
					[t("equipment.serial"), eq.serial],
					[t("equipment.category"), eq.category],
					[t("equipment.location"), eq.locationText],
					[t("equipment.owner"), eq.owner],
					[t("equipment.current-use"), open === void 0 ? "" : `${open.user}${open.projectId === void 0 ? "" : ` · ${open.projectId}`} · ${formatDateTime(open.startedAt)}`],
					[t("equipment.retire-reason"), eq.retireReason],
					[t("equipment.note"), eq.note],
					...(schema?.customFields.equipment ?? []).map((d) => [d.label, eq.fields[d.key] === void 0 ? "" : String(eq.fields[d.key])])
				] }),
				/* @__PURE__ */ jsxs("div", {
					className: S.actions,
					children: [
						eq.status === "available" && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "primary",
							onClick: () => {
								setDialog("use");
							},
							children: t("equipment.start-use")
						}),
						eq.status === "in_use" && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "primary",
							onClick: () => {
								setDialog("end-use");
							},
							children: t("equipment.end-use")
						}),
						eq.status === "maintenance" && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "primary",
							onClick: () => {
								setDialog("end-maintain");
							},
							children: t("equipment.end-maintenance")
						}),
						eq.status !== "retired" && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								setDialog("reserve");
							},
							children: t("equipment.reserve")
						}),
						(eq.status === "available" || eq.status === "in_use") && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								setDialog("maintain");
							},
							children: t("equipment.maintain")
						}),
						eq.status !== "retired" && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								setDialog("edit");
							},
							children: t("equipment.edit")
						}),
						eq.status !== "retired" && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								setDialog("retire");
							},
							children: t("equipment.retire")
						}),
						/* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "ghost",
							onClick: () => {
								setDialog("label");
							},
							children: t("equipment.label")
						})
					]
				}),
				/* @__PURE__ */ jsxs(Section, {
					title: t("equipment.reservations"),
					children: [reservations.length === 0 && /* @__PURE__ */ jsx(Empty, { text: t("equipment.no-reservations") }), /* @__PURE__ */ jsx("div", {
						className: S.list,
						children: reservations.map((r) => /* @__PURE__ */ jsx(Row, {
							title: `${formatDateTime(r.start)} → ${formatDateTime(r.end)}`,
							meta: `${r.user}${r.projectId === void 0 ? "" : ` · ${r.projectId}`}`,
							end: /* @__PURE__ */ jsx(Button, {
								size: "sm",
								variant: "ghost",
								onClick: () => {
									setDialog({ cancel: r });
								},
								children: t("equipment.cancel")
							})
						}, r.id))
					})]
				}),
				/* @__PURE__ */ jsxs(Section, {
					title: t("equipment.usage"),
					children: [usage.length === 0 && /* @__PURE__ */ jsx(Empty, { text: t("equipment.no-records-yet") }), /* @__PURE__ */ jsx("div", {
						className: S.list,
						children: usage.map((u) => /* @__PURE__ */ jsx(Row, {
							title: `${u.user}${u.projectId === void 0 ? "" : ` · ${u.projectId}`}`,
							meta: `${formatDateTime(u.startedAt)} → ${u.endedAt === void 0 ? t("equipment.in-use") : formatDateTime(u.endedAt)}${u.purpose === void 0 ? "" : ` · ${u.purpose}`}`
						}, u.id))
					})]
				}),
				/* @__PURE__ */ jsxs(Section, {
					title: t("equipment.maintenance"),
					children: [maintenance.length === 0 && /* @__PURE__ */ jsx(Empty, { text: t("equipment.no-records-yet") }), /* @__PURE__ */ jsx("div", {
						className: S.list,
						children: maintenance.map((m) => /* @__PURE__ */ jsx(Row, {
							title: m.kind,
							meta: `${formatDateTime(m.startedAt)} → ${m.endedAt === void 0 ? t("equipment.ongoing") : formatDateTime(m.endedAt)}${m.result === void 0 ? "" : ` · ${m.result}`}`
						}, m.id))
					})]
				})
			]
		});
	};
	const note = {
		key: "note",
		label: t("equipment.note"),
		wide: true
	};
	const simple = (title, fields, command, submitLabel, extra = {}) => /* @__PURE__ */ jsx(FormModal, {
		title,
		description: eq?.name,
		fields,
		submitLabel,
		onClose: close,
		onSubmit: (values) => submit(command, {
			id,
			...extra,
			...formParams(values, fields)
		}, submitLabel)
	});
	return /* @__PURE__ */ jsxs(Fragment, { children: [
		/* @__PURE__ */ jsx(DetailShell, {
			title: eq?.name ?? id,
			description: eq === void 0 ? void 0 : eq.id,
			onClose,
			children: body()
		}),
		eq !== void 0 && dialog === "label" && /* @__PURE__ */ jsx(LabelModal, {
			specs: [{
				code: eq.barcode,
				title: eq.name,
				subtitle: eq.id
			}],
			onClose: close
		}),
		eq !== void 0 && dialog === "use" && simple(t("equipment.start-use"), [
			personField(schema, "user", t("equipment.user"), { required: true }),
			projectField(schema),
			{
				key: "purpose",
				label: t("equipment.purpose")
			},
			{
				key: "sampleIds",
				label: t("equipment.samples-ids-comma-separated"),
				wide: true
			},
			note
		], "equipment.use-start", t("equipment.start-use")),
		eq !== void 0 && dialog === "end-use" && simple(t("equipment.end-use"), [note], "equipment.use-end", t("equipment.end-use")),
		eq !== void 0 && dialog === "reserve" && (() => {
			const fields = [
				personField(schema, "user", t("equipment.reserved-by"), { required: true }),
				projectField(schema),
				{
					key: "start",
					label: t("equipment.start"),
					kind: "datetime",
					required: true
				},
				{
					key: "end",
					label: t("equipment.end"),
					kind: "datetime",
					required: true
				},
				note
			];
			return /* @__PURE__ */ jsx(FormModal, {
				title: t("equipment.reserve-equipment"),
				description: eq.name,
				fields,
				submitLabel: t("equipment.reserve"),
				onClose: close,
				onSubmit: (values) => submit("reservations.create", {
					equipment: id,
					...formParams(values, fields)
				}, t("equipment.reserved"))
			});
		})(),
		eq !== void 0 && dialog === "maintain" && simple(t("equipment.maintenance-2"), [{
			key: "kind",
			label: t("equipment.kind"),
			required: true,
			placeholder: t("equipment.service-calibration-repair")
		}, note], "equipment.maintain-start", t("equipment.start-2")),
		eq !== void 0 && dialog === "end-maintain" && simple(t("equipment.end-maintenance"), [
			{
				key: "result",
				label: t("equipment.result")
			},
			{
				key: "cost",
				label: t("equipment.cost"),
				kind: "number"
			},
			note
		], "equipment.maintain-end", t("equipment.end-maintenance")),
		eq !== void 0 && dialog === "retire" && simple(t("equipment.retire-equipment"), [{
			key: "reason",
			label: t("equipment.reason"),
			required: true,
			wide: true
		}], "equipment.retire", t("equipment.retire")),
		eq !== void 0 && dialog === "edit" && (() => {
			const fields = [
				{
					key: "name",
					label: t("equipment.name"),
					initial: eq.name,
					required: true
				},
				{
					key: "model",
					label: t("equipment.model"),
					initial: eq.model ?? ""
				},
				{
					key: "serial",
					label: t("equipment.serial"),
					initial: eq.serial ?? ""
				},
				{
					key: "category",
					label: t("equipment.category"),
					initial: eq.category ?? ""
				},
				{
					key: "location",
					label: t("equipment.location"),
					initial: eq.locationText ?? ""
				},
				personField(schema, "owner", t("equipment.owner"), { initial: eq.owner ?? "" }),
				{
					...note,
					initial: eq.note ?? ""
				},
				...customFormFields(schema?.customFields.equipment ?? [], "f.", eq.fields)
			];
			return /* @__PURE__ */ jsx(FormModal, {
				title: t("equipment.edit-equipment"),
				fields,
				submitLabel: t("equipment.save"),
				onClose: close,
				onSubmit: (values) => submit("equipment.update", {
					id,
					...formParams(values, fields)
				}, t("equipment.saved"))
			});
		})(),
		typeof dialog === "object" && /* @__PURE__ */ jsx(ConfirmModal, {
			title: t("equipment.cancel-reservation"),
			text: `${formatDateTime(dialog.cancel.start)} → ${formatDateTime(dialog.cancel.end)} · ${dialog.cancel.user}`,
			submitLabel: t("equipment.cancel-reservation"),
			onClose: close,
			onConfirm: () => submit("reservations.cancel", { id: dialog.cancel.id }, t("equipment.cancelled"))
		})
	] });
}
function EquipmentView({ lab }) {
	const [search, setSearch] = useState("");
	const [q, setQ] = useState("");
	const [status, setStatus] = useState("");
	const [detail, setDetail] = useState(void 0);
	const [creating, setCreating] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => {
			setQ(search.trim());
		}, 250);
		return () => {
			clearTimeout(timer);
		};
	}, [search]);
	const list = useQuery(lab, "equipment.list", {
		q: q === "" ? void 0 : q,
		status: status === "" ? void 0 : status,
		limit: 200
	});
	const items = list.data?.items ?? [];
	const schema = lab.schema;
	const scanOrFilter = async () => {
		if (search.trim() === "") return;
		const result = await lab.exec("scan", { code: search.trim() });
		if (result.ok && result.data.entity === "equipment") {
			setDetail(result.data.id);
			setSearch("");
		}
	};
	const createFields = [
		{
			key: "name",
			label: t("equipment.name"),
			required: true
		},
		{
			key: "model",
			label: t("equipment.model")
		},
		{
			key: "serial",
			label: t("equipment.serial")
		},
		{
			key: "category",
			label: t("equipment.category")
		},
		{
			key: "location",
			label: t("equipment.location")
		},
		personField(schema, "owner", t("equipment.owner")),
		{
			key: "barcode",
			label: t("equipment.barcode-blank-automatic")
		},
		{
			key: "note",
			label: t("equipment.note"),
			wide: true
		},
		...customFormFields(schema?.customFields.equipment ?? [], "f.")
	];
	const listBody = () => {
		if (list.error !== void 0 && list.data === void 0) return /* @__PURE__ */ jsx(Notice, {
			text: formatError(list.error),
			action: t("equipment.retry"),
			onAction: list.reload
		});
		if (list.loading && list.data === void 0) return /* @__PURE__ */ jsx(Loading, {});
		if (items.length === 0) return /* @__PURE__ */ jsx(Empty, { text: t("equipment.no-equipment-yet-register-one") });
		return /* @__PURE__ */ jsx("div", {
			className: S.list,
			children: items.map((e) => /* @__PURE__ */ jsx(Row, {
				glyph: icon(ICON.settings, 16),
				title: e.name,
				meta: [
					e.id,
					e.model,
					e.locationText,
					e.currentUser === void 0 ? void 0 : `${t("equipment.user")} ${e.currentUser}`,
					e.nextReservation === void 0 ? void 0 : `${t("equipment.next")} ${formatDateTime(e.nextReservation.start)}`
				].filter(Boolean).join(" · "),
				end: /* @__PURE__ */ jsx(StatusTag, {
					status: e.status,
					label: equipmentStatusLabel(e.status)
				}),
				onClick: () => {
					setDetail(e.id);
				},
				label: e.name
			}, e.id))
		});
	};
	return /* @__PURE__ */ jsxs("div", {
		className: S.view,
		children: [
			/* @__PURE__ */ jsx(PrimaryAction, {
				label: t("equipment.register"),
				onClick: () => {
					setCreating(true);
				}
			}),
			/* @__PURE__ */ jsx("div", {
				className: S.filters,
				children: /* @__PURE__ */ jsx(FilterTabs, {
					label: t("equipment.equipment-status"),
					value: status,
					onChange: setStatus,
					options: [{
						value: "",
						label: t("equipment.all")
					}, ...EQUIPMENT_STATUSES.map((s) => ({
						value: s,
						label: equipmentStatusLabel(s)
					}))]
				})
			}),
			/* @__PURE__ */ jsx(SearchField, {
				value: search,
				onChange: setSearch,
				placeholder: t("equipment.search-equipment-enter-to-scan"),
				label: t("equipment.search-equipment"),
				onEnter: () => {
					scanOrFilter();
				}
			}),
			listBody(),
			detail !== void 0 && /* @__PURE__ */ jsx(EquipmentDetail, {
				id: detail,
				lab,
				onClose: () => {
					setDetail(void 0);
				}
			}),
			creating && /* @__PURE__ */ jsx(FormModal, {
				title: t("equipment.register-equipment"),
				registration: true,
				fields: createFields,
				submitLabel: t("equipment.register-2"),
				onClose: () => {
					setCreating(false);
				},
				onSubmit: async (values) => {
					const result = await lab.exec("equipment.register", formParams(values, createFields));
					if (!result.ok) return formatError(result.error);
					lab.toast(t("equipment.registered"));
				}
			})
		]
	});
}
// src/client/MaterialsView.tsx
/** Materials: stock list, alerts, approvals, scan, material detail with batch operations. */
function unitOptions(m) {
	return [m.baseUnit, ...m.units.map((u) => u.name)].map((u) => ({
		value: u,
		label: u
	}));
}
function parseUnitsText(text) {
	return text.split(",").map((s) => s.trim()).filter(Boolean).map((part) => {
		const [name = "", factor = ""] = part.split("=");
		return {
			name: name.trim(),
			factor: Number(factor)
		};
	});
}
function unitsText(m) {
	return m.units.map((u) => `${u.name}=${String(u.factor)}`).join(", ");
}
function expiryTag(batch, days) {
	if (batch.expiry === void 0 || batch.status !== "active") return null;
	const day = batch.expiry.slice(0, 10);
	if (day < (/* @__PURE__ */ new Date()).toISOString().slice(0, 10)) return /* @__PURE__ */ jsx(Tag, {
		tone: "danger",
		children: t("materials.expired")
	});
	if (day <= new Date(Date.now() + days * 864e5).toISOString().slice(0, 10)) return /* @__PURE__ */ jsx(Tag, {
		tone: "warning",
		children: t("materials.expiring")
	});
	return null;
}
function MaterialDetail({ id, lab, expiringDays, onClose }) {
	const query = useQuery(lab, "materials.get", { id });
	const [dialog, setDialog] = useState(void 0);
	const close = () => {
		setDialog(void 0);
	};
	const material = query.data?.material;
	const schema = lab.schema;
	const submit = async (command, params, success) => {
		const result = await lab.exec(command, params);
		if (!result.ok) return formatError(result.error);
		const data = result.data;
		lab.toast(data?.status === "pending_approval" ? t("materials.submitted-for-approval") : success);
	};
	const batchFormFields = (m, batch, kind) => {
		const unit = {
			key: "unit",
			label: t("materials.unit"),
			kind: "select",
			options: unitOptions(m),
			initial: m.baseUnit
		};
		const note = {
			key: "note",
			label: t("equipment.note"),
			wide: true
		};
		switch (kind) {
			case "issue": return [
				{
					key: "qty",
					label: t("materials.quantity"),
					kind: "number",
					required: true
				},
				unit,
				projectField(schema),
				note,
				...customFormFields(schema?.customFields.document ?? [], "d."),
				{
					key: "allowExpired",
					label: t("materials.allow-an-expired-batch"),
					kind: "bool"
				}
			];
			case "return": return [
				{
					key: "qty",
					label: t("materials.quantity"),
					kind: "number",
					required: true
				},
				unit,
				projectField(schema),
				note
			];
			case "stocktake": return [
				{
					key: "counted",
					label: `${t("materials.counted-quantity")} (${t("materials.now")} ${formatQty(batch.qty)} ${m.baseUnit})`,
					kind: "number",
					required: true
				},
				unit,
				note
			];
			case "scrap": return [
				{
					key: "qty",
					label: t("materials.quantity-blank-all"),
					kind: "number"
				},
				unit,
				{
					key: "reason",
					label: t("materials.reason"),
					required: true,
					wide: true
				}
			];
		}
	};
	const body = () => {
		if (query.error !== void 0 && material === void 0) return /* @__PURE__ */ jsx(Notice, {
			text: formatError(query.error),
			action: t("equipment.retry"),
			onAction: query.reload
		});
		if (material === void 0 || query.data === void 0) return /* @__PURE__ */ jsx(Loading, {});
		const { batches, transactions } = query.data;
		const stock = batches.filter((b) => b.status === "active").reduce((sum, b) => sum + b.qty, 0);
		return /* @__PURE__ */ jsxs("div", {
			className: S.modalBody,
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: S.actions,
					children: [
						material.critical && /* @__PURE__ */ jsx(Tag, {
							tone: "warning",
							children: t("materials.critical")
						}),
						material.status === "inactive" && /* @__PURE__ */ jsx(Tag, {
							tone: "neutral",
							children: t("materials.inactive")
						}),
						material.minStock > 0 && stock < material.minStock && /* @__PURE__ */ jsx(Tag, {
							tone: "danger",
							children: t("materials.low-stock")
						})
					]
				}),
				/* @__PURE__ */ jsx(Kv, { rows: [
					[t("materials.code"), material.code],
					[t("materials.stock"), `${formatQty(stock)} ${material.baseUnit}`],
					[t("equipment.category"), material.category],
					[t("materials.units"), unitsText(material)],
					[t("materials.min-stock"), material.minStock > 0 ? `${formatQty(material.minStock)} ${material.baseUnit}` : ""],
					[t("materials.shelf-life-days"), material.shelfLifeDays === void 0 ? "" : String(material.shelfLifeDays)],
					[t("materials.supplier"), material.supplier],
					[t("equipment.note"), material.note],
					...(schema?.customFields.material ?? []).map((d) => [d.label, material.fields[d.key] === void 0 ? "" : String(material.fields[d.key])])
				] }),
				/* @__PURE__ */ jsxs("div", {
					className: S.actions,
					children: [/* @__PURE__ */ jsx(Button, {
						size: "sm",
						variant: "primary",
						icon: icon(ICON.plus, 16),
						onClick: () => {
							setDialog({ kind: "receive" });
						},
						children: t("materials.receive")
					}), /* @__PURE__ */ jsx(Button, {
						size: "sm",
						variant: "outline",
						onClick: () => {
							setDialog({ kind: "edit" });
						},
						children: t("equipment.edit")
					})]
				}),
				/* @__PURE__ */ jsxs(Section, {
					title: t("materials.batches"),
					children: [batches.length === 0 && /* @__PURE__ */ jsx(Empty, { text: t("materials.no-batches-yet-receive-stock") }), /* @__PURE__ */ jsx("div", {
						className: S.list,
						children: batches.map((b) => /* @__PURE__ */ jsxs("div", {
							className: S.row,
							children: [/* @__PURE__ */ jsxs("span", {
								className: S.rowMain,
								children: [
									/* @__PURE__ */ jsxs("span", {
										className: S.rowTitle,
										children: [
											b.lotNo,
											" · ",
											formatQty(b.qty),
											" ",
											material.baseUnit
										]
									}),
									/* @__PURE__ */ jsx("span", {
										className: S.rowMeta,
										children: [
											b.id,
											b.expiry === void 0 ? void 0 : `${t("materials.expiry")} ${formatDate(b.expiry)}`,
											b.locationText
										].filter(Boolean).join(" · ")
									}),
									/* @__PURE__ */ jsxs("span", {
										className: S.actions,
										children: [b.status === "active" && /* @__PURE__ */ jsxs(Fragment, { children: [
											/* @__PURE__ */ jsx(Button, {
												size: "sm",
												variant: "outline",
												onClick: () => {
													setDialog({
														kind: "issue",
														batch: b
													});
												},
												children: txLabel("issue")
											}),
											/* @__PURE__ */ jsx(Button, {
												size: "sm",
												variant: "outline",
												onClick: () => {
													setDialog({
														kind: "return",
														batch: b
													});
												},
												children: txLabel("return")
											}),
											/* @__PURE__ */ jsx(Button, {
												size: "sm",
												variant: "outline",
												onClick: () => {
													setDialog({
														kind: "stocktake",
														batch: b
													});
												},
												children: txLabel("stocktake")
											}),
											/* @__PURE__ */ jsx(Button, {
												size: "sm",
												variant: "outline",
												onClick: () => {
													setDialog({
														kind: "scrap",
														batch: b
													});
												},
												children: txLabel("scrap")
											})
										] }), /* @__PURE__ */ jsx(Button, {
											size: "sm",
											variant: "ghost",
											onClick: () => {
												setDialog({
													kind: "label",
													batch: b
												});
											},
											children: t("equipment.label")
										})]
									})
								]
							}), /* @__PURE__ */ jsxs("span", {
								className: S.rowEnd,
								children: [expiryTag(b, expiringDays), /* @__PURE__ */ jsx(StatusTag, {
									status: b.status === "active" ? "active" : b.status,
									label: b.status === "active" ? t("materials.active") : b.status === "depleted" ? t("materials.depleted") : t("materials.scrapped")
								})]
							})]
						}, b.id))
					})]
				}),
				/* @__PURE__ */ jsxs(Section, {
					title: t("materials.transactions"),
					children: [transactions.length === 0 && /* @__PURE__ */ jsx(Empty, { text: t("equipment.no-records-yet") }), /* @__PURE__ */ jsx("div", {
						className: S.list,
						children: transactions.map((tx) => /* @__PURE__ */ jsx(Row, {
							title: `${txLabel(tx.type)} ${tx.qty > 0 ? "+" : ""}${formatQty(tx.qty)} ${material.baseUnit}`,
							meta: `${formatDateTime(tx.createdAt)} · ${tx.createdBy}${tx.projectId === void 0 ? "" : ` · ${tx.projectId}`}${tx.note === void 0 ? "" : ` · ${tx.note}`}`,
							end: /* @__PURE__ */ jsxs("span", {
								className: S.metaInline,
								children: [
									t("materials.balance"),
									" ",
									formatQty(tx.balanceAfter)
								]
							})
						}, tx.id))
					})]
				})
			]
		});
	};
	return /* @__PURE__ */ jsxs(Fragment, { children: [
		/* @__PURE__ */ jsx(DetailShell, {
			title: material === void 0 ? id : `${material.name}`,
			description: material === void 0 ? void 0 : `${material.code} · ${material.id}`,
			onClose,
			children: body()
		}),
		material !== void 0 && dialog?.kind === "receive" && (() => {
			const fields = [
				{
					key: "lotNo",
					label: t("materials.lot-no"),
					required: true
				},
				{
					key: "qty",
					label: t("materials.quantity"),
					kind: "number",
					required: true
				},
				{
					key: "unit",
					label: t("materials.unit"),
					kind: "select",
					options: unitOptions(material),
					initial: material.baseUnit
				},
				{
					key: "supplier",
					label: t("materials.supplier"),
					initial: material.supplier ?? ""
				},
				{
					key: "mfgDate",
					label: t("materials.manufactured"),
					kind: "date"
				},
				{
					key: "expiry",
					label: t("materials.expiry-2"),
					kind: "date",
					hint: material.shelfLifeDays === void 0 ? void 0 : t("materials.blank-computed-from-shelf-life")
				},
				{
					key: "location",
					label: t("materials.location")
				},
				projectField(schema),
				{
					key: "ref",
					label: t("materials.reference")
				},
				{
					key: "note",
					label: t("equipment.note"),
					wide: true
				},
				...customFormFields(schema?.customFields.batch ?? [], "f."),
				...customFormFields(schema?.customFields.document ?? [], "d.")
			];
			return /* @__PURE__ */ jsx(FormModal, {
				title: `${t("materials.receive")} · ${material.name}`,
				fields,
				submitLabel: t("materials.receive"),
				onClose: close,
				onSubmit: (values) => submit("batches.receive", {
					material: material.id,
					...formParams(values, fields)
				}, t("materials.received"))
			});
		})(),
		material !== void 0 && dialog?.kind === "edit" && (() => {
			const fields = [
				{
					key: "name",
					label: t("equipment.name"),
					initial: material.name,
					required: true
				},
				{
					key: "category",
					label: t("equipment.category"),
					initial: material.category ?? ""
				},
				{
					key: "units",
					label: t("materials.units-name-base-units-comma"),
					initial: unitsText(material),
					wide: true
				},
				{
					key: "minStock",
					label: `${t("materials.min-stock")} (${material.baseUnit})`,
					kind: "number",
					initial: String(material.minStock)
				},
				{
					key: "shelfLifeDays",
					label: t("materials.shelf-life-days"),
					kind: "number",
					initial: material.shelfLifeDays === void 0 ? "" : String(material.shelfLifeDays)
				},
				{
					key: "supplier",
					label: t("materials.supplier"),
					initial: material.supplier ?? ""
				},
				{
					key: "critical",
					label: t("materials.critical-issue-needs-approval"),
					kind: "bool",
					initial: material.critical
				},
				{
					key: "status",
					label: t("materials.status"),
					kind: "select",
					options: [{
						value: "active",
						label: t("materials.active-2")
					}, {
						value: "inactive",
						label: t("materials.inactive")
					}],
					initial: material.status
				},
				{
					key: "note",
					label: t("equipment.note"),
					initial: material.note ?? "",
					wide: true
				},
				...customFormFields(schema?.customFields.material ?? [], "f.", material.fields)
			];
			return /* @__PURE__ */ jsx(FormModal, {
				title: t("materials.edit-material"),
				fields,
				submitLabel: t("equipment.save"),
				onClose: close,
				onSubmit: (values) => {
					const p = formParams(values, fields);
					if (typeof p.units === "string") p.units = parseUnitsText(p.units);
					return submit("materials.update", {
						id: material.id,
						...p
					}, t("equipment.saved"));
				}
			});
		})(),
		material !== void 0 && dialog !== void 0 && (dialog.kind === "issue" || dialog.kind === "return" || dialog.kind === "stocktake" || dialog.kind === "scrap") && (() => {
			const kind = dialog.kind;
			const batch = dialog.batch;
			const fields = batchFormFields(material, batch, kind);
			const command = kind === "issue" ? "stock.issue" : kind === "return" ? "stock.return" : kind === "stocktake" ? "stock.stocktake" : "stock.scrap";
			return /* @__PURE__ */ jsx(FormModal, {
				title: `${txLabel(kind)} · ${batch.lotNo}`,
				description: `${t("materials.on-hand")} ${formatQty(batch.qty)} ${material.baseUnit}`,
				fields,
				submitLabel: txLabel(kind),
				onClose: close,
				onSubmit: (values) => submit(command, {
					batch: batch.id,
					...formParams(values, fields)
				}, txLabel(kind))
			});
		})(),
		material !== void 0 && dialog?.kind === "label" && /* @__PURE__ */ jsx(LabelModal, {
			specs: [{
				code: dialog.batch.barcode,
				title: material.name,
				subtitle: `${t("materials.lot")} ${dialog.batch.lotNo}`
			}],
			onClose: close
		})
	] });
}
function MaterialsView({ lab }) {
	const [search, setSearch] = useState("");
	const [q, setQ] = useState("");
	const [mode, setMode] = useState("");
	const [detail, setDetail] = useState(void 0);
	const [creating, setCreating] = useState(false);
	const [rejecting, setRejecting] = useState(void 0);
	useEffect(() => {
		const timer = setTimeout(() => {
			setQ(search.trim());
		}, 250);
		return () => {
			clearTimeout(timer);
		};
	}, [search]);
	const list = useQuery(lab, "materials.list", {
		q: q === "" ? void 0 : q,
		low: mode === "low" ? true : void 0,
		critical: mode === "critical" ? true : void 0,
		limit: 200
	});
	const alerts = useQuery(lab, "alerts", {});
	const items = list.data?.items ?? [];
	const a = alerts.data;
	const submit = async (command, params, success) => {
		const result = await lab.exec(command, params);
		if (!result.ok) return formatError(result.error);
		lab.toast(success);
	};
	const scanOrFilter = async () => {
		if (search.trim() === "") return;
		const result = await lab.exec("scan", { code: search.trim() });
		if (!result.ok) return;
		if (result.data.entity === "material") setDetail(result.data.id);
		else if (result.data.entity === "batch") {
			const batch = await lab.exec("batches.get", { id: result.data.id });
			if (batch.ok) setDetail(batch.data.batch.materialId);
		} else return;
		setSearch("");
	};
	const createFields = [
		{
			key: "code",
			label: t("materials.code"),
			required: true
		},
		{
			key: "name",
			label: t("equipment.name"),
			required: true
		},
		{
			key: "baseUnit",
			label: t("materials.base-unit"),
			required: true,
			placeholder: "mL / g / pcs"
		},
		{
			key: "category",
			label: t("equipment.category")
		},
		{
			key: "units",
			label: t("materials.units-name-base-units-comma"),
			placeholder: t("materials.e-g-box-12-case"),
			wide: true
		},
		{
			key: "minStock",
			label: t("materials.min-stock-base-unit"),
			kind: "number"
		},
		{
			key: "shelfLifeDays",
			label: t("materials.shelf-life-days"),
			kind: "number"
		},
		{
			key: "supplier",
			label: t("materials.supplier")
		},
		{
			key: "critical",
			label: t("materials.critical-issue-needs-approval"),
			kind: "bool"
		},
		{
			key: "note",
			label: t("equipment.note"),
			wide: true
		},
		...customFormFields(lab.schema?.customFields.material ?? [], "f.")
	];
	const listBody = () => {
		if (list.error !== void 0 && list.data === void 0) return /* @__PURE__ */ jsx(Notice, {
			text: formatError(list.error),
			action: t("equipment.retry"),
			onAction: list.reload
		});
		if (list.loading && list.data === void 0) return /* @__PURE__ */ jsx(Loading, {});
		if (items.length === 0) return /* @__PURE__ */ jsx(Empty, { text: t("materials.no-materials-yet-create-the") });
		return /* @__PURE__ */ jsx("div", {
			className: S.list,
			children: items.map((m) => /* @__PURE__ */ jsx(Row, {
				glyph: icon(ICON.archive, 16),
				title: m.name,
				meta: [
					m.code,
					m.category,
					m.nextExpiry === void 0 ? void 0 : `${t("materials.next-expiry")} ${formatDate(m.nextExpiry)}`
				].filter(Boolean).join(" · "),
				end: /* @__PURE__ */ jsxs(Fragment, { children: [
					m.critical && /* @__PURE__ */ jsx(Tag, {
						tone: "warning",
						children: t("materials.critical-2")
					}),
					m.low && /* @__PURE__ */ jsx(Tag, {
						tone: "danger",
						children: t("materials.low")
					}),
					/* @__PURE__ */ jsxs("span", { children: [
						formatQty(m.stock),
						" ",
						m.baseUnit
					] })
				] }),
				onClick: () => {
					setDetail(m.id);
				},
				label: m.name
			}, m.id))
		});
	};
	return /* @__PURE__ */ jsxs("div", {
		className: S.view,
		children: [
			/* @__PURE__ */ jsx(PrimaryAction, {
				label: t("materials.new-material"),
				onClick: () => {
					setCreating(true);
				}
			}),
			/* @__PURE__ */ jsx("div", {
				className: S.filters,
				children: /* @__PURE__ */ jsx(FilterTabs, {
					label: t("materials.material-filter"),
					value: mode,
					onChange: setMode,
					options: [
						{
							value: "",
							label: t("equipment.all")
						},
						{
							value: "low",
							label: `${t("materials.low-stock")}${a !== void 0 && a.lowStock.length > 0 ? ` ${String(a.lowStock.length)}` : ""}`
						},
						{
							value: "critical",
							label: t("materials.critical")
						}
					]
				})
			}),
			/* @__PURE__ */ jsx(SearchField, {
				value: search,
				onChange: setSearch,
				placeholder: t("materials.search-material-lot-enter-to"),
				label: t("materials.search-materials"),
				onEnter: () => {
					scanOrFilter();
				}
			}),
			a !== void 0 && (a.expired.length > 0 || a.expiring.length > 0 || a.pendingApprovals.length > 0) && /* @__PURE__ */ jsx(Section, {
				title: t("materials.alerts-and-to-dos"),
				children: /* @__PURE__ */ jsxs("div", {
					className: S.list,
					children: [
						a.pendingApprovals.map((ap) => /* @__PURE__ */ jsx(Row, {
							title: `${t("materials.approval")} ${ap.id}: ${formatQty(ap.inputQty)} ${ap.unit}`,
							meta: `${ap.materialId} · ${ap.batchId} · ${ap.createdBy}${ap.projectId === void 0 ? "" : ` · ${ap.projectId}`}`,
							end: /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Button, {
								size: "sm",
								variant: "primary",
								onClick: () => {
									submit("approvals.approve", { id: ap.id }, t("materials.approved"));
								},
								children: t("materials.approve")
							}), /* @__PURE__ */ jsx(Button, {
								size: "sm",
								variant: "outline",
								onClick: () => {
									setRejecting(ap);
								},
								children: t("materials.reject")
							})] })
						}, ap.id)),
						a.expired.map((b) => /* @__PURE__ */ jsx(Row, {
							title: `${b.lotNo} · ${b.id}`,
							meta: `${t("materials.expired")} ${formatDate(b.expiry)} · ${b.materialId}`,
							end: /* @__PURE__ */ jsx(StatusTag, {
								status: "expired",
								label: t("materials.expired")
							}),
							onClick: () => {
								setDetail(b.materialId);
							}
						}, b.id)),
						a.expiring.map((b) => /* @__PURE__ */ jsx(Row, {
							title: `${b.lotNo} · ${b.id}`,
							meta: `${t("materials.expiry")} ${formatDate(b.expiry)} · ${b.materialId}`,
							end: /* @__PURE__ */ jsx(Tag, {
								tone: "warning",
								children: t("materials.expiring")
							}),
							onClick: () => {
								setDetail(b.materialId);
							}
						}, b.id))
					]
				})
			}),
			listBody(),
			detail !== void 0 && /* @__PURE__ */ jsx(MaterialDetail, {
				id: detail,
				lab,
				expiringDays: a?.expiringDays ?? 30,
				onClose: () => {
					setDetail(void 0);
				}
			}),
			creating && /* @__PURE__ */ jsx(FormModal, {
				title: t("materials.new-material"),
				registration: true,
				fields: createFields,
				submitLabel: t("materials.create"),
				onClose: () => {
					setCreating(false);
				},
				onSubmit: (values) => {
					const p = formParams(values, createFields);
					if (typeof p.units === "string") p.units = parseUnitsText(p.units);
					return submit("materials.create", p, t("materials.created"));
				}
			}),
			rejecting !== void 0 && /* @__PURE__ */ jsx(FormModal, {
				title: `${t("materials.reject")} ${rejecting.id}`,
				fields: [{
					key: "reason",
					label: t("materials.reason-2"),
					required: true,
					wide: true
				}],
				submitLabel: t("materials.reject"),
				onClose: () => {
					setRejecting(void 0);
				},
				onSubmit: (values) => submit("approvals.reject", {
					id: rejecting.id,
					reason: values.reason
				}, t("materials.rejected"))
			})
		]
	});
}
// \0lab-css:src/client/panel.module.css.mjs
const css$3 = ".labEmbedded_BuiYtW_root{box-sizing:border-box;overscroll-behavior:contain;background:var(--dsw-alias-bg-layer-1);width:100%;min-width:0;height:100%;min-height:0;color:var(--dsw-alias-label-primary);font:var(--dsw-font-xs-13);flex-direction:column;gap:16px;padding:12px;display:flex;overflow-y:auto;container:labEmbedded_BuiYtW_lab-panel/inline-size}.labEmbedded_BuiYtW_page{height:auto;font:inherit;background:0 0;padding:0;overflow:visible}.labEmbedded_BuiYtW_nav{border-bottom:.5px solid var(--dsw-alias-border-l3);scrollbar-width:none;flex:none;gap:28px;min-width:0;padding-bottom:1px;display:flex;overflow-x:auto}.labEmbedded_BuiYtW_nav::-webkit-scrollbar{display:none}.labEmbedded_BuiYtW_tab{color:var(--dsw-alias-label-tertiary);font:inherit;white-space:nowrap;cursor:pointer;background:0 0;border:none;flex:none;padding:0 0 11px;font-weight:500;line-height:20px;position:relative}.labEmbedded_BuiYtW_tab:after{content:\"\";background:0 0;border-radius:2px;height:2px;position:absolute;bottom:-1px;left:0;right:0}@media (hover:hover){.labEmbedded_BuiYtW_tab:hover{color:var(--dsw-alias-label-primary)}}.labEmbedded_BuiYtW_tabActive{color:var(--dsw-alias-state-business-primary)}.labEmbedded_BuiYtW_tabActive:after{background:var(--dsw-alias-state-business-primary)}.labEmbedded_BuiYtW_body{flex-direction:column;flex:auto;min-width:0;display:flex}.labEmbedded_BuiYtW_hidden{display:none}@container labEmbedded_BuiYtW_lab-panel (width<=380px){.labEmbedded_BuiYtW_root{gap:12px;padding:8px}.labEmbedded_BuiYtW_nav{gap:20px}}";
const tagId$3 = "@transo/transo-lab-materials/labEmbedded/panel.module.css";
if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$3) + "]") === null) {
	const tag = document.createElement("style");
	tag.dataset.plugin = "@transo/transo-lab-materials";
	tag.dataset.pluginCss = tagId$3;
	tag.textContent = css$3;
	document.head.appendChild(tag);
}
var panel_module_css_default = {
	"body": "labEmbedded_BuiYtW_body",
	"hidden": "labEmbedded_BuiYtW_hidden",
	"lab-panel": "labEmbedded_BuiYtW_lab-panel",
	"nav": "labEmbedded_BuiYtW_nav",
	"page": "labEmbedded_BuiYtW_page",
	"root": "labEmbedded_BuiYtW_root",
	"tab": "labEmbedded_BuiYtW_tab",
	"tabActive": "labEmbedded_BuiYtW_tabActive"
};
// \0lab-css:src/client/storage.module.css.mjs
const css$2 = ".labEmbedded_bN91AG_tree{flex-direction:column;gap:16px;min-width:0;display:flex}.labEmbedded_bN91AG_crumbs{flex-wrap:wrap;align-items:center;gap:2px 4px;min-width:0;display:flex}.labEmbedded_bN91AG_crumbItem{align-items:center;gap:4px;min-width:0;display:inline-flex}.labEmbedded_bN91AG_crumbSep{color:var(--dsw-alias-label-tertiary)}.labEmbedded_bN91AG_crumb{border-radius:var(--dsw-radius-sm);max-width:100%;color:var(--dsw-alias-label-tertiary);font:inherit;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;background:0 0;border:none;padding:2px 6px;overflow:hidden}@media (hover:hover){.labEmbedded_bN91AG_crumb:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}}.labEmbedded_bN91AG_crumbCurrent{color:var(--dsw-alias-label-primary);font-weight:500}.labEmbedded_bN91AG_levelHead{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px 16px;min-width:0;display:flex}.labEmbedded_bN91AG_levelText{flex-direction:column;flex:200px;gap:2px;min-width:0;display:flex}.labEmbedded_bN91AG_levelTitle{overflow-wrap:anywhere;margin:0;font-size:15px;font-weight:500;line-height:22px}.labEmbedded_bN91AG_levelMeta{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.labEmbedded_bN91AG_levelActions{flex-wrap:wrap;align-items:center;gap:8px;display:flex}.labEmbedded_bN91AG_guide{border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary);text-align:center;text-wrap:balance;padding:24px 12px}";
const tagId$2 = "@transo/transo-lab-materials/labEmbedded/storage.module.css";
if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$2) + "]") === null) {
	const tag = document.createElement("style");
	tag.dataset.plugin = "@transo/transo-lab-materials";
	tag.dataset.pluginCss = tagId$2;
	tag.textContent = css$2;
	document.head.appendChild(tag);
}
var storage_module_css_default = {
	"crumb": "labEmbedded_bN91AG_crumb",
	"crumbCurrent": "labEmbedded_bN91AG_crumbCurrent",
	"crumbItem": "labEmbedded_bN91AG_crumbItem",
	"crumbSep": "labEmbedded_bN91AG_crumbSep",
	"crumbs": "labEmbedded_bN91AG_crumbs",
	"guide": "labEmbedded_bN91AG_guide",
	"levelActions": "labEmbedded_bN91AG_levelActions",
	"levelHead": "labEmbedded_bN91AG_levelHead",
	"levelMeta": "labEmbedded_bN91AG_levelMeta",
	"levelText": "labEmbedded_bN91AG_levelText",
	"levelTitle": "labEmbedded_bN91AG_levelTitle",
	"tree": "labEmbedded_bN91AG_tree"
};
// src/client/storage.tsx
/** Four-level storage tree (fridge > cabinet > shelf > position) and the location picker built from it. */
/** Positions with remaining capacity, in tree order. */
function freeSlots(tree) {
	const out = [];
	const walk = (nodes) => {
		for (const n of nodes) if (n.kind === "position") {
			const free = (n.capacity ?? 1) - n.occupied;
			if (free > 0) out.push({
				id: n.id,
				path: n.path,
				free
			});
		} else walk(n.children);
	};
	walk(tree);
	return out;
}
function slotOptions(tree, allowNone = true) {
	const slots = freeSlots(tree).map((s) => ({
		value: s.id,
		label: s.free > 1 ? `${s.path} (${String(s.free)})` : s.path
	}));
	return allowNone ? [{
		value: "",
		label: "—"
	}, ...slots] : slots;
}
const CHILD_KIND = {
	fridge: "cabinet",
	cabinet: "shelf",
	shelf: "position"
};
/** The node at the end of an id trail, plus the trail trimmed to the nodes that still exist. */
function resolveTrail(tree, trail) {
	const out = [];
	let level = tree;
	for (const id of trail) {
		const node = level.find((n) => n.id === id);
		if (node === void 0) break;
		out.push(node);
		level = node.children;
	}
	return out;
}
const occupancyOf = (n) => `${String(n.occupied)}/${String(n.capacityTotal)}`;
/** Child-level hint shown in the empty state: what to add and why. */
const emptyHint = (parent) => {
	if (parent === void 0) return t("storage.no-fridge-yet-add-a");
	if (parent.kind === "fridge") return t("storage.no-cabinet-in-this-fridge");
	if (parent.kind === "cabinet") return t("storage.no-shelf-in-this-cabinet");
	return t("storage.no-position-on-this-shelf");
};
function StorageTree({ tree, lab, onPick }) {
	const [dialog, setDialog] = useState(void 0);
	const [trail, setTrail] = useState([]);
	const close = () => {
		setDialog(void 0);
	};
	const nameField = {
		key: "name",
		label: t("equipment.name"),
		required: true
	};
	const run = async (command, params, success) => {
		const result = await lab.exec(command, params);
		if (!result.ok) return `${result.error.message}`;
		lab.toast(success);
	};
	const chain = resolveTrail(tree, trail);
	const current = chain[chain.length - 1];
	const children = current === void 0 ? tree : current.children;
	const childKind = current === void 0 ? "fridge" : CHILD_KIND[current.kind] ?? "position";
	const childLabel = storageKindLabel(childKind);
	const goTo = (depth) => {
		setTrail(chain.slice(0, depth).map((n) => n.id));
	};
	const rowMenu = (node) => /* @__PURE__ */ jsx(ActionMenu, {
		label: `${node.name} ${t("storage.more-actions")}`,
		items: [{
			id: "edit",
			label: node.kind === "position" ? t("storage.edit-name-and-capacity") : t("storage.rename")
		}, {
			id: "remove",
			label: node.children.length > 0 ? t("storage.delete-empty-it-first") : node.occupied > 0 ? t("storage.delete-holds-samples") : t("settings.delete"),
			danger: true,
			disabled: node.children.length > 0 || node.occupied > 0
		}],
		onSelect: (id) => {
			setDialog({
				kind: id === "edit" ? "rename" : "remove",
				node
			});
		}
	});
	return /* @__PURE__ */ jsxs("div", {
		className: storage_module_css_default.tree,
		children: [
			/* @__PURE__ */ jsxs("nav", {
				className: storage_module_css_default.crumbs,
				"aria-label": t("storage.storage-path"),
				children: [/* @__PURE__ */ jsx("button", {
					type: "button",
					className: cx(storage_module_css_default.crumb, current === void 0 && storage_module_css_default.crumbCurrent),
					"aria-current": current === void 0 ? "location" : void 0,
					onClick: () => {
						goTo(0);
					},
					children: t("storage.all-fridges")
				}), chain.map((n, i) => /* @__PURE__ */ jsxs("span", {
					className: storage_module_css_default.crumbItem,
					children: [/* @__PURE__ */ jsx("span", {
						className: storage_module_css_default.crumbSep,
						"aria-hidden": "true",
						children: "/"
					}), /* @__PURE__ */ jsx("button", {
						type: "button",
						className: cx(storage_module_css_default.crumb, i === chain.length - 1 && storage_module_css_default.crumbCurrent),
						"aria-current": i === chain.length - 1 ? "location" : void 0,
						onClick: () => {
							goTo(i + 1);
						},
						children: n.name
					})]
				}, n.id))]
			}),
			/* @__PURE__ */ jsxs("div", {
				className: storage_module_css_default.levelHead,
				children: [/* @__PURE__ */ jsxs("div", {
					className: storage_module_css_default.levelText,
					children: [/* @__PURE__ */ jsx("h2", {
						className: storage_module_css_default.levelTitle,
						children: current === void 0 ? t("storage.fridges") : current.name
					}), /* @__PURE__ */ jsx("span", {
						className: storage_module_css_default.levelMeta,
						children: current === void 0 ? t("storage.total-count-hint", { count: tree.length }) : `${storageKindLabel(current.kind)} · ${t("storage.occupied")} ${occupancyOf(current)}`
					})]
				}), /* @__PURE__ */ jsxs("div", {
					className: storage_module_css_default.levelActions,
					children: [
						current !== void 0 && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								onPick(current.id, current.path);
							},
							children: t("storage.view-samples")
						}),
						current?.kind === "shelf" && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								setDialog({
									kind: "positions",
									parent: current
								});
							},
							children: t("storage.add-positions-in-bulk")
						}),
						/* @__PURE__ */ jsxs(Button, {
							size: "sm",
							variant: children.length === 0 ? "primary" : "outline",
							icon: icon(ICON.plus, 16),
							onClick: () => {
								setDialog({
									kind: "add",
									parent: current
								});
							},
							children: [t("settings.add"), childLabel]
						}),
						current !== void 0 && rowMenu(current)
					]
				})]
			}),
			children.length === 0 && /* @__PURE__ */ jsx("div", {
				className: storage_module_css_default.guide,
				children: emptyHint(current)
			}),
			/* @__PURE__ */ jsx("div", {
				className: S.list,
				children: children.map((n) => {
					const leaf = n.kind === "position";
					const below = CHILD_KIND[n.kind];
					return /* @__PURE__ */ jsx(Row, {
						glyph: icon(leaf ? ICON.archive : ICON.folder, 16),
						title: n.name,
						meta: leaf ? [n.note, n.capacityTotal > 1 ? t("storage.capacity", { capacity: n.capacityTotal }) : void 0].filter(Boolean).join(" · ") : [below === void 0 ? void 0 : t("storage.children-count", {
							count: n.children.length,
							kind: storageKindLabel(below).toLowerCase()
						}), n.note].filter(Boolean).join(" · "),
						onClick: () => {
							if (leaf) onPick(n.id, n.path);
							else setTrail([...chain.map((c) => c.id), n.id]);
						},
						label: leaf ? `${t("storage.view-samples")} ${n.name}` : `${t("storage.open")} ${n.name}`,
						end: /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Tag, {
							tone: n.occupied >= n.capacityTotal && n.capacityTotal > 0 ? "warning" : "neutral",
							children: `${t("storage.occupied")} ${occupancyOf(n)}`
						}), rowMenu(n)] })
					}, n.id);
				})
			}),
			dialog?.kind === "add" && (() => {
				const kind = dialog.parent === void 0 ? "fridge" : CHILD_KIND[dialog.parent.kind] ?? "position";
				const fields = [
					nameField,
					...kind === "position" ? [{
						key: "capacity",
						label: t("storage.capacity-items"),
						kind: "number",
						initial: "1"
					}] : [],
					{
						key: "note",
						label: t("equipment.note")
					}
				];
				return /* @__PURE__ */ jsx(FormModal, {
					title: `${t("settings.add")} ${storageKindLabel(kind)}`,
					description: dialog.parent?.path,
					fields,
					submitLabel: t("settings.add"),
					onClose: close,
					onSubmit: (values) => run("storage.add", {
						...formParams(values, fields),
						...dialog.parent === void 0 ? {} : { parent: dialog.parent.id }
					}, t("storage.added"))
				});
			})(),
			dialog?.kind === "positions" && (() => {
				const fields = [
					{
						key: "prefix",
						label: t("storage.name-prefix"),
						required: true,
						initial: "A"
					},
					{
						key: "count",
						label: t("samples.count"),
						kind: "number",
						required: true,
						initial: "10"
					},
					{
						key: "capacity",
						label: t("storage.capacity-each"),
						kind: "number",
						initial: "1"
					}
				];
				return /* @__PURE__ */ jsx(FormModal, {
					title: t("storage.add-positions-in-bulk"),
					description: dialog.parent.path,
					fields,
					submitLabel: t("settings.add"),
					onClose: close,
					onSubmit: (values) => {
						const count = Math.min(Math.max(Math.trunc(Number(values.count)), 1), 200);
						const names = Array.from({ length: count }, (_, i) => `${String(values.prefix)}${String(i + 1)}`);
						return run("storage.add-positions", {
							parent: dialog.parent.id,
							names,
							capacity: values.capacity === "" ? void 0 : Number(values.capacity)
						}, t("storage.added"));
					}
				});
			})(),
			dialog?.kind === "rename" && (() => {
				const fields = [
					{
						...nameField,
						initial: dialog.node.name
					},
					...dialog.node.kind === "position" ? [{
						key: "capacity",
						label: t("storage.capacity-items"),
						kind: "number",
						initial: String(dialog.node.capacity ?? 1)
					}] : [],
					{
						key: "note",
						label: t("equipment.note"),
						initial: dialog.node.note ?? ""
					}
				];
				return /* @__PURE__ */ jsx(FormModal, {
					title: t("equipment.edit"),
					description: dialog.node.path,
					fields,
					submitLabel: t("equipment.save"),
					onClose: close,
					onSubmit: (values) => run("storage.update", {
						id: dialog.node.id,
						...formParams(values, fields)
					}, t("equipment.saved"))
				});
			})(),
			dialog?.kind === "remove" && /* @__PURE__ */ jsx(ConfirmModal, {
				title: t("storage.delete-node"),
				text: dialog.node.path,
				submitLabel: t("settings.delete"),
				onClose: close,
				onConfirm: () => run("storage.remove", { id: dialog.node.id }, t("storage.deleted"))
			})
		]
	});
}
// src/client/SamplesView.tsx
/** Samples: filterable list, bulk actions, detail with lifecycle actions, storage tree. */
const ALLOWED = {
	store: [
		"registered",
		"in_stock",
		"returned",
		"in_transit"
	],
	dispense: [
		"registered",
		"in_stock",
		"returned"
	],
	transfer: [
		"in_stock",
		"dispensed",
		"in_transit",
		"registered",
		"returned"
	],
	return: ["dispensed", "in_transit"],
	discard: [
		"registered",
		"in_stock",
		"dispensed",
		"in_transit",
		"returned"
	]
};
const ACTIONS = [
	"store",
	"dispense",
	"transfer",
	"return",
	"discard"
];
function actionFields(action, lab, tree, bulk) {
	const locationLabel = bulk ? t("samples.start-position-filled-in-order") : t("samples.position");
	const note = {
		key: "note",
		label: t("equipment.note"),
		wide: true
	};
	switch (action) {
		case "store": return [{
			key: "location",
			label: locationLabel,
			kind: "select",
			options: slotOptions(tree, false),
			required: true
		}, note];
		case "dispense": return [
			personField(lab.schema, "to", t("samples.recipient"), { required: true }),
			{
				key: "purpose",
				label: t("equipment.purpose")
			},
			projectField(lab.schema),
			note
		];
		case "transfer": return [
			personField(lab.schema, "to", t("samples.to-person")),
			{
				key: "location",
				label: t("samples.or-into-position"),
				kind: "select",
				options: slotOptions(tree),
				initial: ""
			},
			note
		];
		case "return": return [{
			key: "location",
			label: t("samples.return-into-position-optional"),
			kind: "select",
			options: slotOptions(tree),
			initial: ""
		}, note];
		case "discard": return [{
			key: "reason",
			label: t("samples.reason"),
			required: true,
			wide: true
		}];
	}
}
function sampleResponsibleField(schema, initial = "") {
	const field = personField(schema, "f." + responsibleKey, t("equipment.owner"), { initial });
	if (initial && field.options && !field.options.some(o => o.value === initial))
		field.options.push({ value: initial, label: initial });
	return field;
}
async function saveSample(lab, type, params, sample) {
	const command = sample ? "samples.update" : "samples.create";
	const value = params.fields?.[responsibleKey];
	if (value) {
		// Read the latest definitions before adding the optional field to this type.
		const name = "custom-fields";
		const current = await lab.exec("config.get", { name });
		if (!current.ok) return formatError(current.error);
		const next = withResponsible(current.data, type, t("equipment.owner"));
		if (!next) return isZhActive() ? "请检查样品类型和负责人字段设置" : "Check sample type and responsible field settings";
		if (next !== current.data) {
			const saved = await lab.exec("config.set", { name, value: next });
			if (!saved.ok) return formatError(saved.error);
		}
	} else if (sample?.fields[responsibleKey]) {
		params.fields = { ...params.fields, [responsibleKey]: null };
	}
	const result = await lab.exec(command, sample ? { ...params, id: sample.id } : { ...params, type });
	if (!result.ok) return formatError(result.error);
	lab.toast(t(sample ? "equipment.saved" : "equipment.registered"));
}
function SampleDetail({ id, lab, tree, onClose, onOpen }) {
	const query = useQuery(lab, "samples.get", { id });
	const [dialog, setDialog] = useState(void 0);
	const sample = query.data?.sample;
	const types = lab.schema?.customFields.sampleTypes ?? {};
	const close = () => {
		setDialog(void 0);
	};
	const submit = async (command, params, success) => {
		const result = await lab.exec(command, params);
		if (!result.ok) return formatError(result.error);
		lab.toast(success);
	};
	const body = () => {
		if (query.error !== void 0 && sample === void 0) return /* @__PURE__ */ jsx(Notice, {
			text: formatError(query.error),
			action: t("equipment.retry"),
			onAction: query.reload
		});
		if (sample === void 0 || query.data === void 0) return /* @__PURE__ */ jsx(Loading, {});
		const { lineage, events } = query.data;
		const customRows = sampleFieldDefs(lab.schema, sample.type).map((d) => [d.label, sample.fields[d.key] === void 0 ? "" : String(sample.fields[d.key])]);
		return /* @__PURE__ */ jsxs("div", {
			className: S.modalBody,
			children: [
				/* @__PURE__ */ jsxs("div", {
					className: S.actions,
					children: [/* @__PURE__ */ jsx(StatusTag, {
						status: sample.status,
						label: sampleStatusLabel(sample.status)
					}), sample.tags.map((tag) => /* @__PURE__ */ jsx(Tag, {
						tone: "outline",
						children: tag
					}, tag))]
				}),
				/* @__PURE__ */ jsx(Kv, { rows: [
					[t("equipment.id"), sample.id],
					[t("equipment.barcode"), sample.barcode],
					[t("samples.type"), types[sample.type]?.label ?? sample.type],
					[t("samples.position"), sample.locationPath],
					[t("equipment.owner"), sample.fields[responsibleKey]],
					[t("samples.holder"), sample.holder],
					[t("samples.project"), sample.projectId],
					[t("materials.quantity"), sample.quantity === void 0 ? "" : `${String(sample.quantity)} ${sample.unit ?? ""}`],
					[t("equipment.note"), sample.note],
					[t("samples.discard-reason"), sample.discardReason],
					...customRows
				] }),
				/* @__PURE__ */ jsxs("div", {
					className: S.actions,
					children: [
						ACTIONS.filter((a) => ALLOWED[a].includes(sample.status)).map((a) => /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								setDialog(a);
							},
							children: actionLabel(a)
						}, a)),
						sample.status !== "discarded" && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								setDialog("derive");
							},
							children: actionLabel("derive")
						}),
						sample.status !== "discarded" && /* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								setDialog("edit");
							},
							children: t("equipment.edit")
						}),
						/* @__PURE__ */ jsx(Button, {
							size: "sm",
							variant: "outline",
							onClick: () => {
								setDialog("label");
							},
							children: t("equipment.label")
						})
					]
				}),
				(lineage.ancestors.length > 0 || lineage.descendants.length > 0) && /* @__PURE__ */ jsx(Section, {
					title: t("samples.lineage"),
					children: /* @__PURE__ */ jsxs("div", {
						className: S.list,
						children: [
							lineage.ancestors.map((a) => /* @__PURE__ */ jsx(Row, {
								title: a.name,
								meta: `${a.id} · ${t("samples.parent")}`,
								onClick: () => {
									onOpen(a.id);
								}
							}, a.id)),
							lineage.descendants.slice(0, 20).map((d) => /* @__PURE__ */ jsx(Row, {
								title: d.name,
								meta: `${d.id} · ${t("samples.derived")}`,
								onClick: () => {
									onOpen(d.id);
								}
							}, d.id)),
							lineage.descendants.length > 20 && /* @__PURE__ */ jsx(Row, { title: t("samples.more-derived", { count: lineage.descendants.length - 20 }) })
						]
					})
				}),
				/* @__PURE__ */ jsx(Section, {
					title: t("samples.circulation-log"),
					children: /* @__PURE__ */ jsx(Timeline, { events })
				})
			]
		});
	};
	return /* @__PURE__ */ jsxs(Fragment, { children: [
		/* @__PURE__ */ jsx(DetailShell, {
			title: sample?.name ?? id,
			description: sample === void 0 ? void 0 : sample.id,
			onClose,
			children: body()
		}),
		sample !== void 0 && dialog === "label" && /* @__PURE__ */ jsx(LabelModal, {
			specs: [{
				code: sample.barcode,
				title: sample.name,
				subtitle: sample.id
			}],
			onClose: close
		}),
		sample !== void 0 && dialog !== void 0 && ACTIONS.includes(dialog) && (() => {
			const action = dialog;
			const fields = actionFields(action, lab, tree, false);
			return /* @__PURE__ */ jsx(FormModal, {
				title: `${actionLabel(action)} · ${sample.name}`,
				fields,
				submitLabel: actionLabel(action),
				onClose: close,
				onSubmit: (values) => submit(`samples.${action}`, {
					id: sample.id,
					...formParams(values, fields)
				}, actionLabel(action))
			});
		})(),
		sample !== void 0 && dialog === "derive" && (() => {
			const fields = [
				{
					key: "count",
					label: t("samples.count"),
					kind: "number",
					initial: "1",
					required: true
				},
				{
					key: "name",
					label: t("samples.name-blank-numbered"),
					hint: sample.name
				},
				{
					key: "location",
					label: t("samples.position-only-when-count-is"),
					kind: "select",
					options: slotOptions(tree),
					initial: ""
				},
				{
					key: "note",
					label: t("equipment.note"),
					wide: true
				}
			];
			return /* @__PURE__ */ jsx(FormModal, {
				title: `${actionLabel("derive")} · ${sample.name}`,
				fields,
				submitLabel: actionLabel("derive"),
				onClose: close,
				onSubmit: (values) => submit("samples.derive", {
					id: sample.id,
					...formParams(values, fields)
				}, actionLabel("derive"))
			});
		})(),
		sample !== void 0 && dialog === "edit" && (() => {
			const fields = [
				{
					key: "name",
					label: t("equipment.name"),
					initial: sample.name,
					required: true
				},
				{
					key: "quantity",
					label: t("materials.quantity"),
					kind: "number",
					initial: sample.quantity === void 0 ? "" : String(sample.quantity)
				},
				{
					key: "unit",
					label: t("materials.unit"),
					initial: sample.unit ?? ""
				},
				projectField(lab.schema, { initial: sample.projectId ?? "" }),
				sampleResponsibleField(lab.schema, sample.fields[responsibleKey]),
				{
					key: "tags",
					label: t("samples.tags-comma-separated"),
					initial: tagsOf(sample.tags)
				},
				{
					key: "note",
					label: t("equipment.note"),
					initial: sample.note ?? "",
					wide: true
				},
				...customFormFields(sampleFieldDefs(lab.schema, sample.type), "f.", sample.fields)
			];
			return /* @__PURE__ */ jsx(FormModal, {
				title: t("samples.edit-sample"),
				fields,
				submitLabel: t("equipment.save"),
				onClose: close,
				onSubmit: (values) => saveSample(lab, sample.type, formParams(values, fields), sample)
			});
		})()
	] });
}
function SamplesView({ lab }) {
	const [panel, setPanel] = useState("list");
	const [search, setSearch] = useState("");
	const [q, setQ] = useState("");
	const [status, setStatus] = useState("");
	const [type, setType] = useState("");
	const [place, setPlace] = useState(void 0);
	const [viewName, setViewName] = useState("");
	const [selected, setSelected] = useState(/* @__PURE__ */ new Set());
	const [detail, setDetail] = useState(void 0);
	const [dialog, setDialog] = useState(void 0);
	useEffect(() => {
		const timer = setTimeout(() => {
			setQ(search.trim());
		}, 250);
		return () => {
			clearTimeout(timer);
		};
	}, [search]);
	const list = useQuery(lab, "samples.list", {
		q: q === "" ? void 0 : q,
		status: status === "" ? void 0 : status,
		type: type === "" ? void 0 : type,
		location: place?.id,
		limit: 200
	});
	const treeQuery = useQuery(lab, "storage.tree", {});
	const views = useQuery(lab, "samples.views", {});
	const tree = treeQuery.data?.tree ?? [];
	const types = Object.entries(lab.schema?.customFields.sampleTypes ?? {});
	const items = list.data?.items ?? [];
	const close = () => {
		setDialog(void 0);
	};
	const toggle = (id, on) => {
		setSelected((prev) => {
			const next = new Set(prev);
			if (on) next.add(id);
			else next.delete(id);
			return next;
		});
	};
	const scanOrFilter = async () => {
		if (search.trim() === "") return;
		const result = await lab.exec("scan", { code: search.trim() });
		if (result.ok && result.data.entity === "sample") {
			setDetail(result.data.id);
			setSearch("");
		}
	};
	const submit = async (command, p, success) => {
		const result = await lab.exec(command, p);
		if (!result.ok) return formatError(result.error);
		lab.toast(success);
	};
	const applyView = (name) => {
		setViewName(name);
		const f = (views.data?.views.find((v) => v.name === name))?.filter ?? {};
		setStatus(f.status ?? "");
		setType(f.type ?? "");
		setSearch(f.q ?? "");
		setPlace(void 0);
	};
	const selectedIds = [...selected].filter((id) => items.some((s) => s.id === id));
	const selectedSamples = items.filter((s) => selected.has(s.id));
	const createFields = (v) => {
		const chosen = typeof v.type === "string" && v.type !== "" ? v.type : types[0]?.[0];
		return [
			{
				key: "name",
				label: t("equipment.name"),
				required: true
			},
			...types.length > 1 ? [{
				key: "type",
				label: t("samples.type"),
				kind: "select",
				options: types.map(([k, d]) => ({
					value: k,
					label: d.label
				})),
				initial: types[0]?.[0] ?? ""
			}] : [],
			{
				key: "count",
				label: t("samples.count-bulk-register"),
				kind: "number",
				initial: "1"
			},
			{
				key: "barcode",
				label: t("equipment.barcode-blank-automatic")
			},
			{
				key: "location",
				label: t("samples.position-when-count-is-1"),
				kind: "select",
				options: slotOptions(tree),
				initial: ""
			},
			projectField(lab.schema),
			sampleResponsibleField(lab.schema),
			{
				key: "quantity",
				label: t("samples.quantity"),
				kind: "number"
			},
			{
				key: "unit",
				label: t("materials.unit")
			},
			{
				key: "tags",
				label: t("samples.tags-comma-separated")
			},
			{
				key: "note",
				label: t("equipment.note"),
				wide: true
			},
			...customFormFields(sampleFieldDefs(lab.schema, chosen), "f.")
		];
	};
	const bulkSubmit = async (action, values, fields) => {
		const p = formParams(values, fields);
		const params2 = {
			ids: selectedIds,
			action,
			...p
		};
		if (action === "store") {
			const slots = freeSlots(tree);
			const start = Math.max(0, slots.findIndex((s) => s.id === values.location));
			const picked = [];
			for (const s of slots.slice(start)) for (let i = 0; i < s.free && picked.length < selectedIds.length; i += 1) picked.push(s.id);
			if (picked.length < selectedIds.length) return t("samples.not-enough-free-positions");
			delete params2.location;
			params2.locations = picked;
		}
		const result = await lab.exec("samples.bulk", params2);
		if (!result.ok) return formatError(result.error);
		const failed = result.data.results.filter((r) => !r.ok);
		if (failed.length > 0) {
			setSelected(new Set(failed.map((f) => f.id)));
			return `${t("samples.some-failed")} (${String(failed.length)}/${String(result.data.results.length)}): ${failed.map((f) => `${f.id}: ${f.error ?? ""}`).join("; ")}`;
		}
		setSelected(/* @__PURE__ */ new Set());
		lab.toast(`${actionLabel(action)} × ${String(result.data.results.length)}`);
	};
	const statusOptions = [{
		value: "",
		label: t("equipment.all")
	}, ...SAMPLE_STATUSES.map((s) => ({
		value: s,
		label: sampleStatusLabel(s)
	}))];
	const listBody = () => {
		if (list.error !== void 0 && list.data === void 0) return /* @__PURE__ */ jsx(Notice, {
			text: formatError(list.error),
			action: t("equipment.retry"),
			onAction: list.reload
		});
		if (list.loading && list.data === void 0) return /* @__PURE__ */ jsx(Loading, {});
		if (items.length === 0) return /* @__PURE__ */ jsx(Empty, { text: t("samples.no-samples-match") });
		return /* @__PURE__ */ jsxs("div", {
			className: S.list,
			children: [items.map((s) => /* @__PURE__ */ jsx(Row, {
				lead: /* @__PURE__ */ jsx(Checkbox, {
					className: S.checkOnly,
					checked: selected.has(s.id),
					label: `${t("samples.select")} ${s.name}`,
					onChange: (on) => {
						toggle(s.id, on);
					}
				}),
				glyph: sampleTypeIcon(types.find(([k]) => k === s.type)?.[1].icon, s.type),
				title: s.name,
				meta: [
					s.barcode,
					s.locationPath ?? s.holder,
					s.fields[responsibleKey] && t("equipment.owner") + " " + s.fields[responsibleKey],
					types.find(([k]) => k === s.type)?.[1].label
				].filter(Boolean).join(" · "),
				end: /* @__PURE__ */ jsx(StatusTag, {
					status: s.status,
					label: sampleStatusLabel(s.status)
				}),
				onClick: () => {
					setDetail(s.id);
				},
				label: s.name
			}, s.id)), (list.data?.total ?? 0) > items.length && /* @__PURE__ */ jsx("div", {
				className: S.hint,
				children: t("samples.showing-count", {
					shown: items.length,
					total: list.data?.total ?? 0
				})
			})]
		});
	};
	return /* @__PURE__ */ jsxs("div", {
		className: S.view,
		children: [
			/* @__PURE__ */ jsx(PrimaryAction, {
				label: t("equipment.register-2"),
				onClick: () => {
					setDialog("create");
				}
			}),
			/* @__PURE__ */ jsxs("div", {
				className: S.filters,
				children: [/* @__PURE__ */ jsx(FilterTabs, {
					label: t("samples.samples-view"),
					value: panel,
					onChange: setPanel,
					options: [{
						value: "list",
						label: t("panel.samples")
					}, {
						value: "storage",
						label: t("samples.storage")
					}]
				}), panel === "list" && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx("span", {
					className: S.filterDivider,
					"aria-hidden": "true"
				}), /* @__PURE__ */ jsx(FilterTabs, {
					label: t("materials.status"),
					value: status,
					onChange: setStatus,
					options: statusOptions
				})] })]
			}),
			panel === "storage" && /* @__PURE__ */ jsx(StorageTree, {
				tree,
				lab,
				onPick: (id, path) => {
					setPlace({
						id,
						path
					});
					setPanel("list");
				}
			}),
			panel === "list" && /* @__PURE__ */ jsxs(Fragment, { children: [
				/* @__PURE__ */ jsx(SearchField, {
					value: search,
					onChange: setSearch,
					placeholder: t("samples.search-name-barcode-enter-to"),
					label: t("samples.search-samples"),
					onEnter: () => {
						scanOrFilter();
					},
					more: /* @__PURE__ */ jsx(MoreMenu, {
						label: t("samples.more"),
						items: [
							{
								id: "refresh",
								label: t("samples.refresh")
							},
							{
								id: "save",
								label: t("samples.save-filter-as-view")
							},
							...viewName !== "" ? [{
								id: "delete",
								label: t("samples.delete-current-view"),
								danger: true
							}] : []
						],
						onSelect: (id) => {
							if (id === "refresh") list.reload();
							else if (id === "save") setDialog("saveView");
							else submit("samples.view-delete", { name: viewName }, t("samples.view-deleted")).then(() => {
								setViewName("");
							});
						}
					})
				}),
				(types.length > 1 || (views.data?.views.length ?? 0) > 0 || place !== void 0) && /* @__PURE__ */ jsxs("div", {
					className: S.toolbar,
					children: [
						types.length > 1 && /* @__PURE__ */ jsx(SelectMenu, {
							value: type,
							label: t("samples.type"),
							placeholder: t("samples.all-types"),
							onChange: setType,
							options: [{
								value: "",
								label: t("samples.all-types")
							}, ...types.map(([k, d]) => ({
								value: k,
								label: d.label
							}))]
						}),
						(views.data?.views.length ?? 0) > 0 && /* @__PURE__ */ jsx(SelectMenu, {
							value: viewName,
							label: t("samples.saved-views"),
							placeholder: t("samples.saved-views"),
							onChange: applyView,
							options: [{
								value: "",
								label: t("samples.none")
							}, ...(views.data?.views ?? []).map((v) => ({
								value: v.name,
								label: v.name
							}))]
						}),
						place !== void 0 && /* @__PURE__ */ jsxs(Pill, {
							active: true,
							onClick: () => {
								setPlace(void 0);
							},
							"aria-label": t("samples.clear-position-filter"),
							children: [place.path, " ×"]
						})
					]
				}),
				selectedIds.length > 0 && /* @__PURE__ */ jsxs("div", {
					className: S.notice,
					children: [/* @__PURE__ */ jsx("span", {
						className: S.noticeText,
						children: t("samples.selected-count", { count: selectedIds.length })
					}), /* @__PURE__ */ jsxs("span", {
						className: S.actions,
						children: [
							ACTIONS.map((a) => /* @__PURE__ */ jsx(Button, {
								size: "sm",
								variant: "outline",
								disabled: !selectedSamples.every((s) => ALLOWED[a].includes(s.status)),
								onClick: () => {
									setDialog({ bulk: a });
								},
								children: actionLabel(a)
							}, a)),
							/* @__PURE__ */ jsx(Button, {
								size: "sm",
								variant: "outline",
								onClick: () => {
									setDialog("labels");
								},
								children: t("samples.labels")
							}),
							/* @__PURE__ */ jsx(Button, {
								size: "sm",
								variant: "ghost",
								onClick: () => {
									setSelected(/* @__PURE__ */ new Set());
								},
								children: t("samples.clear")
							})
						]
					})]
				}),
				listBody()
			] }),
			detail !== void 0 && /* @__PURE__ */ jsx(SampleDetail, {
				id: detail,
				lab,
				tree,
				onClose: () => {
					setDetail(void 0);
				},
				onOpen: setDetail
			}),
			dialog === "create" && /* @__PURE__ */ jsx(FormModal, {
				title: t("samples.register-samples"),
				registration: true,
				fields: createFields,
				submitLabel: t("equipment.register-2"),
				onClose: close,
				onSubmit: (values, fields) => saveSample(lab, values.type || types[0]?.[0] || "general", formParams(values, fields))
			}),
			dialog === "saveView" && /* @__PURE__ */ jsx(FormModal, {
				title: t("samples.save-filter-view"),
				fields: [{
					key: "name",
					label: t("samples.view-name"),
					required: true
				}],
				submitLabel: t("equipment.save"),
				onClose: close,
				onSubmit: (values) => submit("samples.view-save", {
					name: values.name,
					filter: {
						status: status || void 0,
						type: type || void 0,
						q: q || void 0
					}
				}, t("samples.view-saved")).then((err) => {
					if (err === void 0) setViewName(String(values.name));
					return err;
				})
			}),
			dialog === "labels" && /* @__PURE__ */ jsx(LabelModal, {
				specs: selectedSamples.map((s) => ({
					code: s.barcode,
					title: s.name,
					subtitle: s.id
				})),
				onClose: close
			}),
			typeof dialog === "object" && (() => {
				const action = dialog.bulk;
				return /* @__PURE__ */ jsx(FormModal, {
					title: `${actionLabel(action)} × ${String(selectedIds.length)}`,
					fields: actionFields(action, lab, tree, true),
					submitLabel: actionLabel(action),
					onClose: close,
					onSubmit: (values, fields) => bulkSubmit(action, values, fields)
				});
			})()
		]
	});
}
// \0lab-css:src/client/settings.module.css.mjs
const css$1 = ".labEmbedded_Td-WHa_settings{min-width:0;container:labEmbedded_Td-WHa_lab-settings/inline-size}.labEmbedded_Td-WHa_layout{flex-direction:column;gap:16px;min-width:0;display:flex}.labEmbedded_Td-WHa_nav{scrollbar-width:none;flex:none;gap:4px;min-width:0;display:flex;overflow-x:auto}.labEmbedded_Td-WHa_nav::-webkit-scrollbar{display:none}.labEmbedded_Td-WHa_navCell{border-radius:var(--dsw-radius-md);height:32px;color:var(--dsw-alias-label-secondary);font:inherit;white-space:nowrap;text-align:start;cursor:pointer;background:0 0;border:none;flex:none;align-items:center;padding:0 12px;display:flex}@media (hover:hover){.labEmbedded_Td-WHa_navCell:hover{background:var(--dsw-alias-interactive-bg-hover)}}.labEmbedded_Td-WHa_navCellActive{background:var(--dsw-specific-sidebar-nav-item-active);color:var(--dsw-alias-label-primary);font-weight:500}.labEmbedded_Td-WHa_content{flex-direction:column;flex:auto;gap:28px;min-width:0;display:flex}.labEmbedded_Td-WHa_group{flex-direction:column;gap:2px;min-width:0;display:flex}.labEmbedded_Td-WHa_groupHead{justify-content:space-between;align-items:center;gap:12px;min-width:0;display:flex}.labEmbedded_Td-WHa_groupText{flex-direction:column;flex:auto;gap:2px;min-width:0;display:flex}.labEmbedded_Td-WHa_groupTitle{overflow-wrap:anywhere;font-size:15px;font-weight:500;line-height:22px}.labEmbedded_Td-WHa_groupDescription{color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere;font-size:12px;line-height:18px}.labEmbedded_Td-WHa_groupActions{flex-wrap:wrap;flex:none;justify-content:flex-end;align-items:center;gap:8px;display:flex}.labEmbedded_Td-WHa_groupBody{flex-direction:column;min-width:0;display:flex}.labEmbedded_Td-WHa_setting{border-bottom:.5px solid var(--dsw-alias-border-l2);flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8px 24px;min-width:0;padding:12px 0;display:flex}.labEmbedded_Td-WHa_groupBody>:last-child{border-bottom:none}.labEmbedded_Td-WHa_settingText{flex-direction:column;flex:200px;gap:2px;min-width:0;display:flex}.labEmbedded_Td-WHa_settingTitle{font-size:14px;line-height:20px}.labEmbedded_Td-WHa_settingDescription{color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;font-size:12px;line-height:18px}.labEmbedded_Td-WHa_settingControl{flex:none;align-items:center;gap:8px;max-width:100%;display:flex}.labEmbedded_Td-WHa_settingInput{width:220px;max-width:100%}.labEmbedded_Td-WHa_settingBelow{min-width:0;color:var(--dsw-alias-label-secondary);overflow-wrap:anywhere;flex:100%}.labEmbedded_Td-WHa_addRow{align-items:center;gap:8px;min-width:0;display:flex}.labEmbedded_Td-WHa_addInput{width:180px;min-width:0}.labEmbedded_Td-WHa_tableWrap{min-width:0;margin-top:4px;overflow-x:auto}.labEmbedded_Td-WHa_table{border-collapse:collapse;width:100%;min-width:420px;font-size:13px;line-height:20px}.labEmbedded_Td-WHa_table th{border-bottom:.5px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-tertiary);text-align:start;white-space:nowrap;padding:8px 12px 8px 0;font-size:12px;font-weight:400;line-height:18px}.labEmbedded_Td-WHa_table td{border-bottom:.5px solid var(--dsw-alias-border-l2);overflow-wrap:anywhere;vertical-align:middle;padding:8px 12px 8px 0}.labEmbedded_Td-WHa_table tbody tr:last-child td{border-bottom:none}.labEmbedded_Td-WHa_cellNarrow{white-space:nowrap;width:1%}.labEmbedded_Td-WHa_cellEnd{text-align:end;padding-right:0}.labEmbedded_Td-WHa_tableEmpty{color:var(--dsw-alias-label-tertiary);text-align:center;padding:16px 0}.labEmbedded_Td-WHa_mono{color:var(--dsw-alias-label-secondary);font-size:12px}.labEmbedded_Td-WHa_empty{color:var(--dsw-alias-label-tertiary);padding:12px 0}@container labEmbedded_Td-WHa_lab-settings (width>=600px){.labEmbedded_Td-WHa_layout{flex-direction:row;align-items:flex-start;gap:32px}.labEmbedded_Td-WHa_nav{flex-direction:column;width:152px;position:sticky;top:0;overflow:visible}.labEmbedded_Td-WHa_navCell{height:36px}}.labEmbedded_Td-WHa_typeIcon{color:var(--dsw-alias-label-secondary);align-items:center;display:inline-flex}";
const tagId$1 = "@transo/transo-lab-materials/labEmbedded/settings.module.css";
if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId$1) + "]") === null) {
	const tag = document.createElement("style");
	tag.dataset.plugin = "@transo/transo-lab-materials";
	tag.dataset.pluginCss = tagId$1;
	tag.textContent = css$1;
	document.head.appendChild(tag);
}
var settings_module_css_default = {
	"addInput": "labEmbedded_Td-WHa_addInput",
	"addRow": "labEmbedded_Td-WHa_addRow",
	"cellEnd": "labEmbedded_Td-WHa_cellEnd",
	"cellNarrow": "labEmbedded_Td-WHa_cellNarrow",
	"content": "labEmbedded_Td-WHa_content",
	"empty": "labEmbedded_Td-WHa_empty",
	"group": "labEmbedded_Td-WHa_group",
	"groupActions": "labEmbedded_Td-WHa_groupActions",
	"groupBody": "labEmbedded_Td-WHa_groupBody",
	"groupDescription": "labEmbedded_Td-WHa_groupDescription",
	"groupHead": "labEmbedded_Td-WHa_groupHead",
	"groupText": "labEmbedded_Td-WHa_groupText",
	"groupTitle": "labEmbedded_Td-WHa_groupTitle",
	"lab-settings": "labEmbedded_Td-WHa_lab-settings",
	"layout": "labEmbedded_Td-WHa_layout",
	"mono": "labEmbedded_Td-WHa_mono",
	"nav": "labEmbedded_Td-WHa_nav",
	"navCell": "labEmbedded_Td-WHa_navCell",
	"navCellActive": "labEmbedded_Td-WHa_navCellActive",
	"setting": "labEmbedded_Td-WHa_setting",
	"settingBelow": "labEmbedded_Td-WHa_settingBelow",
	"settingControl": "labEmbedded_Td-WHa_settingControl",
	"settingDescription": "labEmbedded_Td-WHa_settingDescription",
	"settingInput": "labEmbedded_Td-WHa_settingInput",
	"settingText": "labEmbedded_Td-WHa_settingText",
	"settingTitle": "labEmbedded_Td-WHa_settingTitle",
	"settings": "labEmbedded_Td-WHa_settings",
	"table": "labEmbedded_Td-WHa_table",
	"tableEmpty": "labEmbedded_Td-WHa_tableEmpty",
	"tableWrap": "labEmbedded_Td-WHa_tableWrap",
	"typeIcon": "labEmbedded_Td-WHa_typeIcon"
};
// src/client/SettingsView.tsx
/** Settings: four categories (General, Reference data, Custom fields, Data tools), in Transo Reasona's Settings-panel vocabulary. */
const SCOPES = [
	"material",
	"batch",
	"document",
	"equipment"
];
const scopeLabel = (s) => ({
	material: t("settings.material"),
	batch: t("settings.batch"),
	document: t("settings.document"),
	equipment: t("panel.equipment")
})[s];
const categories = () => [
	{
		id: "general",
		label: t("settings.general")
	},
	{
		id: "reference",
		label: t("settings.reference-data")
	},
	{
		id: "fields",
		label: t("settings.custom-fields")
	},
	{
		id: "data",
		label: t("settings.data-tools")
	}
];
/** A titled group of settings with an optional description and header actions. */
function Group({ title, description, actions, children }) {
	return /* @__PURE__ */ jsxs("section", {
		className: settings_module_css_default.group,
		children: [/* @__PURE__ */ jsxs("div", {
			className: settings_module_css_default.groupHead,
			children: [/* @__PURE__ */ jsxs("div", {
				className: settings_module_css_default.groupText,
				children: [/* @__PURE__ */ jsx("h2", {
					className: settings_module_css_default.groupTitle,
					children: title
				}), description !== void 0 && /* @__PURE__ */ jsx("span", {
					className: settings_module_css_default.groupDescription,
					children: description
				})]
			}), actions !== void 0 && /* @__PURE__ */ jsx("div", {
				className: settings_module_css_default.groupActions,
				children: actions
			})]
		}), /* @__PURE__ */ jsx("div", {
			className: settings_module_css_default.groupBody,
			children
		})]
	});
}
/** One setting: title + description on the left, the control on the right, optional full-width content below. */
function Setting({ title, description, control, below }) {
	return /* @__PURE__ */ jsxs("div", {
		className: settings_module_css_default.setting,
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: settings_module_css_default.settingText,
				children: [/* @__PURE__ */ jsx("span", {
					className: settings_module_css_default.settingTitle,
					children: title
				}), description !== void 0 && description !== "" && /* @__PURE__ */ jsx("span", {
					className: settings_module_css_default.settingDescription,
					children: description
				})]
			}),
			control !== void 0 && /* @__PURE__ */ jsx("div", {
				className: settings_module_css_default.settingControl,
				children: control
			}),
			below !== void 0 && /* @__PURE__ */ jsx("div", {
				className: settings_module_css_default.settingBelow,
				children: below
			})
		]
	});
}
/** A plain table of rows: muted header, one rule per row, an optional "empty" line. */
function DataTable({ columns, rows, rowKey, empty, label }) {
	return /* @__PURE__ */ jsx("div", {
		className: settings_module_css_default.tableWrap,
		children: /* @__PURE__ */ jsxs("table", {
			className: settings_module_css_default.table,
			"aria-label": label,
			children: [/* @__PURE__ */ jsx("thead", { children: /* @__PURE__ */ jsx("tr", { children: columns.map((c) => /* @__PURE__ */ jsx("th", {
				scope: "col",
				className: cx(c.narrow && settings_module_css_default.cellNarrow, c.end && settings_module_css_default.cellEnd),
				children: c.header
			}, c.key)) }) }), /* @__PURE__ */ jsxs("tbody", { children: [rows.map((row) => /* @__PURE__ */ jsx("tr", { children: columns.map((c) => /* @__PURE__ */ jsx("td", {
				className: cx(c.narrow && settings_module_css_default.cellNarrow, c.end && settings_module_css_default.cellEnd),
				children: c.render(row)
			}, c.key)) }, rowKey(row))), rows.length === 0 && /* @__PURE__ */ jsx("tr", { children: /* @__PURE__ */ jsx("td", {
				colSpan: columns.length,
				className: settings_module_css_default.tableEmpty,
				children: empty
			}) })] })]
		})
	});
}
const removeButton = (label, onClick) => /* @__PURE__ */ jsx(Button, {
	size: "sm",
	variant: "ghost",
	"aria-label": label,
	icon: icon(ICON.trash, 16),
	onClick
});
/** A one-column reference list (people, projects) as a table with an inline add row. */
function ListTable({ title, description, column, items, placeholder, onSave }) {
	const [draft, setDraft] = useState("");
	const add = async () => {
		const value = draft.trim();
		if (value === "" || items.includes(value)) return;
		await onSave([...items, value]);
		setDraft("");
	};
	const rows = items.map((name, index) => ({
		name,
		index
	}));
	return /* @__PURE__ */ jsx(Group, {
		title,
		description,
		actions: /* @__PURE__ */ jsxs("div", {
			className: settings_module_css_default.addRow,
			children: [/* @__PURE__ */ jsx(Input, {
				className: settings_module_css_default.addInput,
				value: draft,
				placeholder,
				"aria-label": title,
				onChange: (event) => {
					setDraft(event.currentTarget.value);
				},
				onKeyDown: (event) => {
					if (event.key === "Enter" && !event.nativeEvent.isComposing) add();
				}
			}), /* @__PURE__ */ jsx(Button, {
				size: "sm",
				variant: "outline",
				icon: icon(ICON.plus, 16),
				disabled: draft.trim() === "",
				onClick: () => {
					add();
				},
				children: t("settings.add")
			})]
		}),
		children: /* @__PURE__ */ jsx(DataTable, {
			label: title,
			rows,
			rowKey: (r) => r.name,
			empty: t("settings.not-configured"),
			columns: [
				{
					key: "index",
					header: "#",
					narrow: true,
					render: (r) => String(r.index + 1)
				},
				{
					key: "name",
					header: column,
					render: (r) => r.name
				},
				{
					key: "actions",
					header: "",
					narrow: true,
					end: true,
					render: (r) => removeButton(`${t("settings.remove")} ${r.name}`, () => {
						onSave(items.filter((i) => i !== r.name));
					})
				}
			]
		})
	});
}
const fieldTypeLabel = (ft) => ({
	text: t("settings.text"),
	number: t("settings.number"),
	date: t("settings.date"),
	select: t("settings.choice"),
	bool: t("settings.yes-no")
})[ft];
function SettingsView({ lab, info, operator, onOperator, embeddedCategory }) {
	const trackerProjects = useContext(TrackerProjects);
	const schema = lab.schema;
	const alerts = useQuery(lab, "alerts", {});
	const [selected, setCategory] = useState("general");
	const category = embeddedCategory ?? selected;
	const [dialog, setDialog] = useState(void 0);
	const [editType, setEditType] = useState(void 0);
	const [report, setReport] = useState(void 0);
	const close = () => {
		setDialog(void 0);
	};
	const saveConfig = async (name, value, success = t("equipment.saved")) => {
		const result = await lab.exec("config.set", {
			name,
			value
		});
		if (!result.ok) return formatError(result.error);
		lab.toast(success);
	};
	const applyPresets = async () => {
		const result = await lab.exec("fields.apply-presets");
		if (result.ok) lab.toast(t("settings.preset-types-and-fields-added"));
		else lab.toast(formatError(result.error));
	};
	const iconField = (typeKey, stored) => ({
		key: "icon",
		label: t("settings.icon"),
		kind: "icons",
		wide: true,
		initial: isSampleTypeIcon(stored) ? stored : defaultTypeIcon(typeKey)
	});
	const runDoctor = async (fix) => {
		const result = await lab.exec("doctor", { fix });
		if (result.ok) setReport(result.data);
		else lab.toast(formatError(result.error));
	};
	const exportData = async () => {
		const result = await lab.exec("export");
		if (!result.ok) {
			lab.toast(formatError(result.error));
			return;
		}
		const blob = new Blob([JSON.stringify(result.data, null, 2)], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const anchor = document.createElement("a");
		anchor.href = url;
		anchor.download = `lab-materials-${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.json`;
		anchor.click();
		setTimeout(() => {
			URL.revokeObjectURL(url);
		}, 1e4);
	};
	const cf = schema?.customFields;
	const saveFields = (next) => saveConfig("custom-fields", next);
	const expiringDays = alerts.data?.expiringDays ?? 30;
	return /* @__PURE__ */ jsxs("div", {
		className: settings_module_css_default.settings,
		children: [
			/* @__PURE__ */ jsxs("div", {
				className: settings_module_css_default.layout,
				children: [!embeddedCategory && /* @__PURE__ */ jsx("nav", {
					className: settings_module_css_default.nav,
					"aria-label": t("settings.settings-categories"),
					children: categories().map((c) => /* @__PURE__ */ jsx("button", {
						type: "button",
						className: cx(settings_module_css_default.navCell, category === c.id && settings_module_css_default.navCellActive),
						"aria-current": category === c.id ? "page" : void 0,
						onClick: () => {
							setCategory(c.id);
						},
						children: c.label
					}, c.id))
				}), /* @__PURE__ */ jsxs("div", {
					className: settings_module_css_default.content,
					children: [
						category === "general" && /* @__PURE__ */ jsxs(Fragment, { children: [
							/* @__PURE__ */ jsx(Group, {
								title: t("settings.operator"),
								description: t("settings.written-to-the-audit-trail"),
								children: /* @__PURE__ */ jsx(Setting, {
									title: t("settings.operator-name"),
									description: t("settings.no-permission-checks-stored-in"),
									control: /* @__PURE__ */ jsx(Input, {
										className: settings_module_css_default.settingInput,
										value: operator,
										placeholder: info?.operator ?? "",
										"aria-label": t("settings.operator"),
										onChange: (event) => {
											onOperator(event.currentTarget.value);
										}
									})
								})
							}),
							/* @__PURE__ */ jsx(Group, {
								title: t("settings.data-location"),
								description: t("settings.everything-is-stored-as-local"),
								children: info === void 0 ? /* @__PURE__ */ jsx(Notice, { text: t("settings.plugin-info-is-unavailable") }) : /* @__PURE__ */ jsxs(Fragment, { children: [
									/* @__PURE__ */ jsx(Setting, {
										title: t("settings.data-directory"),
										description: t("settings.change-it-with-the-datadir"),
										below: /* @__PURE__ */ jsx(PathLabel, { path: info.dataDir })
									}),
									/* @__PURE__ */ jsx(Setting, {
										title: t("settings.storage-index"),
										description: t("settings.the-fridge-cabinet-shelf-position"),
										below: /* @__PURE__ */ jsx("span", { children: "config/storage-tree.json" })
									}),
									/* @__PURE__ */ jsx(Setting, {
										title: t("settings.command-line"),
										description: t("settings.for-scripts-and-agents-prints"),
										below: /* @__PURE__ */ jsx("span", { children: `node ${info.cli}` })
									}),
									/* @__PURE__ */ jsx(Setting, {
										title: t("settings.skills"),
										description: info.skills.join(", ")
									})
								] })
							}),
							/* @__PURE__ */ jsx(Group, {
								title: t("settings.expiry-alert"),
								description: t("settings.batches-close-to-expiry-are"),
								children: /* @__PURE__ */ jsx(Setting, {
									title: t("settings.warning-lead-time"),
									description: t("settings.expiry-warning-days", { days: expiringDays }),
									control: /* @__PURE__ */ jsx(Button, {
										size: "sm",
										variant: "outline",
										onClick: () => {
											setDialog("alerts");
										},
										children: t("equipment.edit")
									})
								})
							})
						] }),
						category === "reference" && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(ListTable, {
							title: t("settings.people"),
							description: t("settings.options-for-sample-holders-equipment"),
							column: t("settings.name"),
							items: schema?.people ?? [],
							placeholder: t("settings.name"),
							onSave: async (next) => {
								await saveConfig("people", { people: next });
							}
						}), /* @__PURE__ */ jsx(Group, {
              title: t("settings.projects"),
              description: isZhActive() ? "与实验项目同步，请在「实验项目」中维护。" : "Managed in Experimental projects.",
              children: jsx(DataTable, {
                label: t("settings.projects"), rows: trackerProjects, rowKey: p => p.id, empty: t("settings.not-configured"),
                columns: [
                  {key:"id", header:t("settings.project-code"), narrow:true, render:p=>p.id.slice(0,8)},
                  {key:"name", header:isZhActive()?"项目名称":"Project", render:p=>p.name},
                  {key:"owner", header:isZhActive()?"负责人":"Responsible", render:p=>p.responsible || (isZhActive()?"我":"Me")}
                ]
              })
            })] }),
						category === "fields" && cf !== void 0 && (() => {
							const fieldRows = [...Object.entries(cf.sampleTypes).flatMap(([key, def]) => def.fields.map((f) => ({
								id: `type:${key}:${f.key}`,
								scope: `${t("settings.sample")} · ${def.label}`,
								def: f,
								remove: () => {
									saveFields({
										...cf,
										sampleTypes: {
											...cf.sampleTypes,
											[key]: {
												...def,
												fields: def.fields.filter((x) => x.key !== f.key)
											}
										}
									});
								}
							}))), ...SCOPES.flatMap((scope) => cf[scope].map((f) => ({
								id: `${scope}:${f.key}`,
								scope: scopeLabel(scope),
								def: f,
								remove: () => {
									saveFields({
										...cf,
										[scope]: cf[scope].filter((x) => x.key !== f.key)
									});
								}
							})))];
							const typeRows = Object.entries(cf.sampleTypes).map(([key, def]) => ({
								key,
								label: def.label,
								icon: def.icon,
								count: def.fields.length
							}));
							return /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Group, {
								title: t("settings.sample-types"),
								description: t("settings.each-sample-type-can-carry"),
								actions: /* @__PURE__ */ jsx(Button, {
									size: "sm",
									variant: "outline",
									icon: icon(ICON.plus, 16),
									onClick: () => {
										setDialog("typeAdd");
									},
									children: t("settings.add-sample-type")
								}),
								children: /* @__PURE__ */ jsx(DataTable, {
									label: t("settings.sample-types"),
									rows: typeRows,
									rowKey: (r) => r.key,
									empty: t("settings.no-sample-types"),
									columns: [
										{
											key: "icon",
											header: t("settings.icon"),
											narrow: true,
											render: (r) => /* @__PURE__ */ jsx("span", {
												className: settings_module_css_default.typeIcon,
												children: sampleTypeIcon(r.icon, r.key, 18)
											})
										},
										{
											key: "label",
											header: t("equipment.name"),
											render: (r) => r.label
										},
										{
											key: "key",
											header: t("settings.key"),
											render: (r) => /* @__PURE__ */ jsx("span", {
												className: settings_module_css_default.mono,
												children: r.key
											})
										},
										{
											key: "count",
											header: t("settings.fields"),
											narrow: true,
											render: (r) => String(r.count)
										},
										{
											key: "actions",
											header: "",
											narrow: true,
											end: true,
											render: (r) => /* @__PURE__ */ jsx(Button, {
												size: "sm",
												variant: "ghost",
												"aria-label": `${t("equipment.edit")} ${r.label}`,
												icon: icon(ICON.edit, 16),
												onClick: () => {
													setEditType(r.key);
												}
											})
										}
									]
								})
							}), /* @__PURE__ */ jsx(Group, {
								title: t("settings.custom-fields"),
								description: t("settings.apply-to-sample-types-materials"),
								actions: /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Button, {
									size: "sm",
									variant: "outline",
									onClick: () => {
										applyPresets();
									},
									children: t("settings.add-preset-fields")
								}), /* @__PURE__ */ jsx(Button, {
									size: "sm",
									variant: "outline",
									icon: icon(ICON.plus, 16),
									onClick: () => {
										setDialog("fieldAdd");
									},
									children: t("settings.add-field")
								})] }),
								children: /* @__PURE__ */ jsx(DataTable, {
									label: t("settings.custom-fields"),
									rows: fieldRows,
									rowKey: (r) => r.id,
									empty: t("settings.no-custom-fields-yet"),
									columns: [
										{
											key: "scope",
											header: t("settings.applies-to"),
											render: (r) => r.scope
										},
										{
											key: "label",
											header: t("settings.label"),
											render: (r) => r.def.label
										},
										{
											key: "key",
											header: t("settings.key"),
											render: (r) => /* @__PURE__ */ jsx("span", {
												className: settings_module_css_default.mono,
												children: r.def.key
											})
										},
										{
											key: "type",
											header: t("samples.type"),
											render: (r) => /* @__PURE__ */ jsx(Tag, {
												tone: "neutral",
												children: fieldTypeLabel(r.def.type)
											})
										},
										{
											key: "detail",
											header: t("settings.unit-choices"),
											render: (r) => [r.def.unit, r.def.options?.join(" / ")].filter(Boolean).join(" ") || "—"
										},
										{
											key: "required",
											header: t("settings.required"),
											narrow: true,
											render: (r) => r.def.required === true ? t("settings.yes") : "—"
										},
										{
											key: "actions",
											header: "",
											narrow: true,
											end: true,
											render: (r) => removeButton(`${t("settings.delete")} ${r.def.label}`, r.remove)
										}
									]
								})
							})] });
						})(),
						category === "data" && /* @__PURE__ */ jsxs(Group, {
							title: t("settings.data-tools"),
							description: t("settings.check-file-integrity-repair-indexes"),
							children: [
								/* @__PURE__ */ jsx(Setting, {
									title: t("settings.check-integrity"),
									description: t("settings.read-only-lists-broken-references"),
									control: /* @__PURE__ */ jsx(Button, {
										size: "sm",
										variant: "outline",
										onClick: () => {
											runDoctor(false);
										},
										children: t("settings.check")
									})
								}),
								/* @__PURE__ */ jsx(Setting, {
									title: t("settings.check-and-fix"),
									description: t("settings.fixes-whatever-can-be-repaired"),
									control: /* @__PURE__ */ jsx(Button, {
										size: "sm",
										variant: "outline",
										onClick: () => {
											runDoctor(true);
										},
										children: t("settings.check-and-fix")
									})
								}),
								/* @__PURE__ */ jsx(Setting, {
									title: t("settings.export-data"),
									description: t("settings.download-one-json-file-with"),
									control: /* @__PURE__ */ jsx(Button, {
										size: "sm",
										variant: "outline",
										icon: icon(ICON.download, 16),
										onClick: () => {
											exportData();
										},
										children: t("settings.export-json")
									})
								}),
								report !== void 0 && /* @__PURE__ */ jsx(Setting, {
									title: t("settings.result"),
									below: report.issues.length === 0 ? /* @__PURE__ */ jsx(Notice, { text: t("settings.no-problems-found") }) : /* @__PURE__ */ jsx(Notice, { text: `${t("settings.problems")} (${String(report.issues.length)}): ${report.issues.slice(0, 10).map((i) => `${i.check} ${i.id}: ${i.message}${i.fixed === true ? ` (${t("settings.fixed")})` : ""}`).join("; ")}` })
								})
							]
						})
					]
				})]
			}),
			dialog === "alerts" && /* @__PURE__ */ jsx(FormModal, {
				title: t("settings.expiry-alert"),
				fields: [{
					key: "days",
					label: t("settings.days-ahead"),
					kind: "number",
					initial: String(alerts.data?.expiringDays ?? 30),
					required: true
				}],
				submitLabel: t("equipment.save"),
				onClose: close,
				onSubmit: (values) => saveConfig("alerts", { expiringDays: Number(values.days) })
			}),
			dialog === "typeAdd" && cf !== void 0 && /* @__PURE__ */ jsx(FormModal, {
				title: t("settings.add-sample-type"),
				fields: [
					{
						key: "key",
						label: t("settings.key-letters-digits-underscore"),
						required: true
					},
					{
						key: "label",
						label: t("settings.label"),
						required: true
					},
					iconField("general", "vial")
				],
				submitLabel: t("settings.add"),
				onClose: close,
				onSubmit: (values) => saveFields({
					...cf,
					sampleTypes: {
						...cf.sampleTypes,
						[String(values.key).trim()]: {
							label: String(values.label).trim(),
							icon: SAMPLE_TYPE_ICONS.find((k) => k === values.icon) ?? "vial",
							fields: []
						}
					}
				})
			}),
			editType !== void 0 && cf?.sampleTypes[editType] !== void 0 && (() => {
				const def = cf.sampleTypes[editType];
				if (def === void 0) return null;
				return /* @__PURE__ */ jsx(FormModal, {
					title: t("settings.edit-sample-type"),
					description: editType,
					fields: [{
						key: "label",
						label: t("settings.label"),
						required: true,
						initial: def.label
					}, iconField(editType, def.icon)],
					submitLabel: t("equipment.save"),
					onClose: () => {
						setEditType(void 0);
					},
					onSubmit: (values) => saveFields({
						...cf,
						sampleTypes: {
							...cf.sampleTypes,
							[editType]: {
								...def,
								label: String(values.label).trim(),
								icon: SAMPLE_TYPE_ICONS.find((k) => k === values.icon) ?? "vial"
							}
						}
					})
				});
			})(),
			dialog === "fieldAdd" && cf !== void 0 && (() => {
				const scopes = [...Object.entries(cf.sampleTypes).map(([k, d]) => ({
					value: `type:${k}`,
					label: `${t("settings.sample")} · ${d.label}`
				})), ...SCOPES.map((sc) => ({
					value: sc,
					label: scopeLabel(sc)
				}))];
				const fields = (v) => [
					{
						key: "scope",
						label: t("settings.applies-to"),
						kind: "select",
						options: scopes,
						initial: scopes[0]?.value ?? ""
					},
					{
						key: "key",
						label: t("settings.key-letters-digits-underscore"),
						required: true
					},
					{
						key: "label",
						label: t("settings.label-2"),
						required: true
					},
					{
						key: "type",
						label: t("samples.type"),
						kind: "select",
						options: [
							"text",
							"number",
							"date",
							"select",
							"bool"
						].map((ty) => ({
							value: ty,
							label: ty
						})),
						initial: "text"
					},
					...v.type === "select" ? [{
						key: "options",
						label: t("settings.options-comma-separated"),
						required: true,
						wide: true
					}] : [],
					...v.type === "number" ? [{
						key: "unit",
						label: t("materials.unit")
					}] : [],
					{
						key: "required",
						label: t("settings.required"),
						kind: "bool"
					}
				];
				return /* @__PURE__ */ jsx(FormModal, {
					title: t("settings.add-field"),
					fields,
					submitLabel: t("settings.add"),
					onClose: close,
					onSubmit: (values) => {
						const def = {
							key: String(values.key).trim(),
							label: String(values.label).trim(),
							type: values.type,
							...values.required === true ? { required: true } : {},
							...values.type === "select" ? { options: String(values.options ?? "").split(",").map((o) => o.trim()).filter(Boolean) } : {},
							...values.type === "number" && String(values.unit ?? "").trim() !== "" ? { unit: String(values.unit).trim() } : {}
						};
						const scope = String(values.scope);
						if (scope.startsWith("type:")) {
							const typeKey = scope.slice(5);
							const current = cf.sampleTypes[typeKey];
							if (current === void 0) return Promise.resolve(t("settings.unknown-sample-type"));
							return saveFields({
								...cf,
								sampleTypes: {
									...cf.sampleTypes,
									[typeKey]: {
										...current,
										fields: [...current.fields, def]
									}
								}
							});
						}
						const key = scope;
						return saveFields({
							...cf,
							[key]: [...cf[key], def]
						});
					}
				});
			})()
		]
	});
}
// src/client/LabPanel.tsx
/** Right-sidebar panel: tab navigation, shared LabApi, SSE-driven refresh and the toast host. */
const OPERATOR_KEY = "transo-lab-materials.operator";
const READ_ONLY = /^(search|scan|alerts|info|export|schema|doctor)$|\.(list|get|history|tree|views|usage|maintenance|tx)$/;
function loadOperator() {
	try {
		return window.localStorage.getItem(OPERATOR_KEY) ?? "";
	} catch {
		return "";
	}
}
function LabPanel({ labTab, labCategory }) {
	const trackerProjects = useContext(TrackerProjects);
	useLabLocale();
	/** In the main-column page the page owns scrolling, padding and the surface; in the sidebar pane the panel does. */
	const { page } = useContext(LayoutContext);
	const [selected, setTab] = useState("samples");
	const tab = labTab ?? selected;
	const [visited, setVisited] = useState(/* @__PURE__ */ new Set(["samples"]));
	const [info, setInfo] = useState(void 0);
	const [infoFailed, setInfoFailed] = useState(false);
	const [operator, setOperatorState] = useState(loadOperator);
	const [schema, setSchema] = useState(void 0);
	const [schemaError, setSchemaError] = useState(void 0);
	const [rev, setRev] = useState(0);
	const [toast, setToast] = useState(void 0);
	const operatorRef = useRef(operator);
	operatorRef.current = operator;
	const bump = useCallback(() => {
		setRev((n) => n + 1);
	}, []);
	const notify = useCallback((text) => {
		setToast((prev) => ({
			id: (prev?.id ?? 0) + 1,
			text
		}));
	}, []);
	useEffect(() => {
		const controller = new AbortController();
		fetchInfo(controller.signal).then((result) => {
			if (controller.signal.aborted) return;
			if (result === void 0) setInfoFailed(true);
			else setInfo(result);
		});
		return () => {
			controller.abort();
		};
	}, []);
	useEffect(() => {
		const controller = new AbortController();
		callCommand("schema", {}, operatorRef.current, controller.signal).then((result) => {
			if (controller.signal.aborted) return;
			if (result.ok) {
				setSchema(result.data);
				setSchemaError(void 0);
			} else setSchemaError(formatError(result.error));
		});
		return () => {
			controller.abort();
		};
	}, [rev]);
	useEffect(() => {
		const controller = new AbortController();
		let timer;
		let pending;
		const connect = (delay) => {
			consumeEvents(controller.signal, (event) => {
				if (event.type !== "changed") return;
				if (pending !== void 0) clearTimeout(pending);
				pending = setTimeout(bump, 150);
			}).then(() => {
				if (!controller.signal.aborted) timer = setTimeout(() => {
					connect(Math.min(delay * 2, 15e3));
				}, delay);
			}, () => {
				if (!controller.signal.aborted) timer = setTimeout(() => {
					connect(Math.min(delay * 2, 15e3));
				}, delay);
			});
		};
		connect(1e3);
		return () => {
			controller.abort();
			if (timer !== void 0) clearTimeout(timer);
			if (pending !== void 0) clearTimeout(pending);
		};
	}, [bump]);
	useEffect(() => {
		const sync = () => {
			setOperatorState(loadOperator());
		};
		window.addEventListener(OPERATOR_KEY, sync);
		window.addEventListener("storage", sync);
		return () => {
			window.removeEventListener(OPERATOR_KEY, sync);
			window.removeEventListener("storage", sync);
		};
	}, []);
	const setOperator = useCallback((value) => {
		setOperatorState(value);
		try {
			window.localStorage.setItem(OPERATOR_KEY, value);
			window.dispatchEvent(new Event(OPERATOR_KEY));
		} catch {}
	}, []);
	const effectiveOperator = operator.trim() !== "" ? operator.trim() : info?.operator ?? "";
	const lab = useMemo(() => {
		const exec = async (command, params = {}) => {
			const result = await callCommand(command, params, operatorRef.current);
			if (result.ok && !READ_ONLY.test(command)) bump();
			return result;
		};
		return {
			rev,
			operator: effectiveOperator,
			schema: schema && { ...schema, trackerProjects },
			exec,
			act: async (command, params = {}, success) => {
				const result = await exec(command, params);
				if (!result.ok) {
					notify(formatError(result.error));
					return;
				}
				if (success !== void 0) notify(success);
				return result.data;
			},
			toast: notify
		};
	}, [
		rev,
		effectiveOperator,
		trackerProjects,
		schema,
		bump,
		notify
	]);
	const select = (next) => {
		setTab(next);
		setVisited((prev) => prev.has(next) ? prev : new Set(prev).add(next));
	};
	const tabs = [
		{
			id: "samples",
			label: t("panel.samples")
		},
		{
			id: "materials",
			label: t("panel.materials")
		},
		{
			id: "equipment",
			label: t("panel.equipment")
		},
		{
			id: "settings",
			label: t("panel.settings")
		}
	];
	const views = {
		samples: () => /* @__PURE__ */ jsx(SamplesView, { lab }),
		materials: () => /* @__PURE__ */ jsx(MaterialsView, { lab }),
		equipment: () => /* @__PURE__ */ jsx(EquipmentView, { lab }),
		settings: () => /* @__PURE__ */ jsx(SettingsView, {
			lab,
			info,
			operator,
			onOperator: setOperator,
			embeddedCategory: labCategory
		})
	};
	const ready = schema !== void 0;
	return /* @__PURE__ */ jsxs("div", {
		className: page ? `${panel_module_css_default.root} ${panel_module_css_default.page}` : panel_module_css_default.root,
		children: [
			!labTab && /* @__PURE__ */ jsx("div", {
				className: panel_module_css_default.nav,
				role: "tablist",
				"aria-label": t("panel.lab-materials"),
				children: tabs.map((item) => /* @__PURE__ */ jsx("button", {
					type: "button",
					className: tab === item.id ? `${panel_module_css_default.tab} ${panel_module_css_default.tabActive}` : panel_module_css_default.tab,
					role: "tab",
					"aria-selected": tab === item.id,
					onClick: () => {
						select(item.id);
					},
					children: item.label
				}, item.id))
			}),
			infoFailed && /* @__PURE__ */ jsx(Notice, { text: t("panel.cannot-reach-the-plugin-host") }),
			schemaError !== void 0 && !ready && /* @__PURE__ */ jsx(Notice, {
				text: schemaError,
				action: t("equipment.retry"),
				onAction: bump
			}),
			!ready && schemaError === void 0 && !infoFailed && /* @__PURE__ */ jsx(Loading, {}),
			ready && /* @__PURE__ */ jsx("div", {
				className: panel_module_css_default.body,
				role: "tabpanel",
				children: tabs.filter((item) => labTab ? labTab === item.id : visited.has(item.id)).map((item) => /* @__PURE__ */ jsx("div", {
					className: tab === item.id ? panel_module_css_default.body : panel_module_css_default.hidden,
					children: /* @__PURE__ */ jsx(ActiveContext.Provider, {
						value: tab === item.id,
						children: views[item.id]()
					})
				}, item.id))
			}),
			toast !== void 0 && /* @__PURE__ */ jsx(Toast, {
				text: toast.text,
				onDone: () => {
					setToast(void 0);
				}
			}, toast.id)
		]
	});
}
// \0lab-css:src/client/page.module.css.mjs
const css = ".labEmbedded_IbkzdG_page{width:100%;min-width:0;height:100%;min-height:0;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-base);font-size:14px;line-height:1.6;display:flex;overflow:hidden;container:labEmbedded_IbkzdG_lab-page/inline-size}.labEmbedded_IbkzdG_listPane{flex-direction:column;flex:1;min-width:0;min-height:0;display:flex}.labEmbedded_IbkzdG_scroll{scrollbar-gutter:stable;flex:1;min-height:0;overflow:auto}.labEmbedded_IbkzdG_content{box-sizing:border-box;max-width:960px;margin:0 auto;padding:0 clamp(24px,4vw,48px) 48px}.labEmbedded_IbkzdG_heading{flex-wrap:wrap;justify-content:space-between;align-items:center;gap:16px;margin-bottom:24px;padding-top:28px;display:flex}[data-platform=darwin] .labEmbedded_IbkzdG_heading{padding-top:calc(28px + var(--dsh-frame-top-clearance,0px))}.labEmbedded_IbkzdG_heading h1{flex:0 auto;min-width:0;max-width:100%;margin:0;font-size:20px;font-weight:500;line-height:28px}.labEmbedded_IbkzdG_headingActions{white-space:nowrap;flex:none;align-items:center;gap:16px;display:flex}.labEmbedded_IbkzdG_detailHost{border-left:.5px solid var(--dsw-alias-border-l4);background:var(--dsw-alias-bg-base);flex-direction:column;flex:0 0 47%;min-width:0;min-height:0;display:flex}.labEmbedded_IbkzdG_detailHost[hidden]{display:none}@container labEmbedded_IbkzdG_lab-page (width<=760px){.labEmbedded_IbkzdG_hasDetail .labEmbedded_IbkzdG_listPane{display:none}.labEmbedded_IbkzdG_detailHost{border-left:0;flex-basis:100%}.labEmbedded_IbkzdG_content{padding-inline:20px}}.labEmbedded_IbkzdG_embedded{padding:0 12px 32px 0}";
const tagId = "@transo/transo-lab-materials/labEmbedded/page.module.css";
if (typeof document !== "undefined" && document.querySelector("style[data-plugin-css=" + JSON.stringify(tagId) + "]") === null) {
	const tag = document.createElement("style");
	tag.dataset.plugin = "@transo/transo-lab-materials";
	tag.dataset.pluginCss = tagId;
	tag.textContent = css;
	document.head.appendChild(tag);
}
var page_module_css_default = {
	"content": "labEmbedded_IbkzdG_content",
	"detailHost": "labEmbedded_IbkzdG_detailHost",
	"embedded": "labEmbedded_IbkzdG_embedded",
	"hasDetail": "labEmbedded_IbkzdG_hasDetail",
	"heading": "labEmbedded_IbkzdG_heading",
	"headingActions": "labEmbedded_IbkzdG_headingActions",
	"lab-page": "labEmbedded_IbkzdG_lab-page",
	"listPane": "labEmbedded_IbkzdG_listPane",
	"page": "labEmbedded_IbkzdG_page",
	"scroll": "labEmbedded_IbkzdG_scroll"
};
// src/client/LabPage.tsx
/** Main-column page opened from the left sidebar's panel list: the Tasks page's layout around the lab panel. */
function LabPage({ labTab, labCategory, labActions }) {
	useLabLocale();
	const [actionHost, setActionHost] = useState(null);
	const [detailHost, setDetailHost] = useState(null);
	const [detailOpen, setDetailOpen] = useState(false);
	const setOpen = useCallback((open) => {
		setDetailOpen(open);
	}, []);
	const layout = useMemo(() => ({
		page: true,
		actionHost: labTab ? labActions ?? null : actionHost,
		detailHost,
		setDetailOpen: setOpen
	}), [
		actionHost,
		labTab,
		labActions,
		detailHost,
		setOpen
	]);
	return /* @__PURE__ */ jsxs("section", {
		className: detailOpen ? `${page_module_css_default.page} ${page_module_css_default.hasDetail}` : page_module_css_default.page,
		"aria-label": t("page.lab-materials"),
		children: [/* @__PURE__ */ jsx("div", {
			className: page_module_css_default.listPane,
			children: /* @__PURE__ */ jsx("div", {
				className: page_module_css_default.scroll,
				children: /* @__PURE__ */ jsxs("div", {
					className: labTab ? page_module_css_default.embedded : page_module_css_default.content,
					children: [!labTab && /* @__PURE__ */ jsxs("div", {
						className: page_module_css_default.heading,
						children: [/* @__PURE__ */ jsx("h1", { children: t("page.lab-materials") }), /* @__PURE__ */ jsx("div", {
							className: page_module_css_default.headingActions,
							ref: setActionHost
						})]
					}), /* @__PURE__ */ jsx(LayoutContext.Provider, {
						value: layout,
						children: /* @__PURE__ */ jsx(LabPanel, {
							labTab,
							labCategory
						})
					})]
				})
			})
		}), /* @__PURE__ */ jsx("div", {
			className: page_module_css_default.detailHost,
			ref: setDetailHost,
			hidden: !detailOpen
		})]
	});
}
export { LabPage, followLabLanguage };
