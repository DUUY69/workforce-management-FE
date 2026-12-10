import { useEffect, useMemo, useState } from "react";
import {
  Dialog,
  DialogHeader,
  DialogBody,
  DialogFooter,
  Button,
  Typography,
  Chip,
} from "@material-tailwind/react";
import { MagnifyingGlassIcon, XMarkIcon } from "@heroicons/react/24/solid";
import api from "@/api";
import { MobileNotice } from "@/components/mobile/MobileCard";

function getStoreManagers(store) {
  if (Array.isArray(store?.managers) && store.managers.length > 0) {
    return store.managers;
  }
  if (store?.managerEmployeeId) {
    return [{
      employeeId: store.managerEmployeeId,
      fullName: store.managerName || "",
      employeeCode: store.managerCode || "",
    }];
  }
  return [];
}

function storeHasManager(store, employeeId) {
  if (employeeId == null) return false;
  return getStoreManagers(store).some((m) => Number(m.employeeId) === Number(employeeId));
}

export default function StoreManagerBulkModal({ open, stores, managers, onClose, onSaved }) {
  const [mode, setMode] = useState("add"); // add | replace | remove | clear
  const [managerId, setManagerId] = useState("");
  const [selectedIds, setSelectedIds] = useState(new Set());
  const [query, setQuery] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState("all");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setMode("add");
    setManagerId("");
    setSelectedIds(new Set());
    setQuery("");
    setAssignmentFilter("all");
    setError("");
  }, [open]);

  const isClearMode = mode === "clear";
  const selectedManagerId = !isClearMode && managerId ? Number(managerId) : null;
  const selectedManager = managers.find((manager) => Number(manager.id) === selectedManagerId);

  useEffect(() => {
    if (assignmentFilter === "selected" && selectedManagerId == null) {
      setAssignmentFilter("all");
    }
  }, [assignmentFilter, selectedManagerId]);

  const managerCounts = useMemo(() => {
    const counts = new Map();
    stores.forEach((store) => {
      getStoreManagers(store).forEach((m) => {
        const id = Number(m.employeeId);
        if (id) counts.set(id, (counts.get(id) || 0) + 1);
      });
    });
    return counts;
  }, [stores]);

  const queryMatchedStores = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return stores;
    return stores.filter((store) => {
      const mgrTerms = getStoreManagers(store).flatMap((m) => [m.fullName, m.employeeCode]);
      return [store.name, store.address, store.area, store.brand, ...mgrTerms]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(normalizedQuery));
    });
  }, [stores, query]);

  const filterCounts = useMemo(() => ({
    all: queryMatchedStores.length,
    unassigned: queryMatchedStores.filter((store) => getStoreManagers(store).length === 0).length,
    selected: selectedManagerId != null
      ? queryMatchedStores.filter((store) => storeHasManager(store, selectedManagerId)).length
      : 0,
    other: selectedManagerId != null
      ? queryMatchedStores.filter((store) => !storeHasManager(store, selectedManagerId)).length
      : queryMatchedStores.filter((store) => getStoreManagers(store).length > 0).length,
  }), [queryMatchedStores, selectedManagerId]);

  const visibleStores = useMemo(() => {
    return queryMatchedStores.filter((store) => {
      const mgrs = getStoreManagers(store);
      if (assignmentFilter === "unassigned") return mgrs.length === 0;
      if (assignmentFilter === "selected") return selectedManagerId != null && storeHasManager(store, selectedManagerId);
      if (assignmentFilter === "other") {
        return selectedManagerId != null
          ? !storeHasManager(store, selectedManagerId)
          : mgrs.length > 0;
      }
      return true;
    });
  }, [queryMatchedStores, assignmentFilter, selectedManagerId]);

  const selectedStores = stores.filter((store) => selectedIds.has(store.id));
  const storesWithOtherManagers = useMemo(() => {
    if (isClearMode) {
      return selectedStores.filter((store) => getStoreManagers(store).length > 0);
    }
    if (selectedManagerId == null) return [];
    return selectedStores.filter((store) =>
      getStoreManagers(store).some((m) => Number(m.employeeId) !== selectedManagerId)
    );
  }, [selectedStores, selectedManagerId, isClearMode]);

  const storesWithSelectedManager = useMemo(() => {
    if (selectedManagerId == null) return [];
    return selectedStores.filter((store) => storeHasManager(store, selectedManagerId));
  }, [selectedStores, selectedManagerId]);

  const otherManagerNames = useMemo(() => {
    const names = new Set();
    storesWithOtherManagers.forEach((store) => {
      getStoreManagers(store).forEach((m) => {
        if ((isClearMode || Number(m.employeeId) !== selectedManagerId) && m.fullName) {
          names.add(m.fullName);
        }
      });
    });
    return Array.from(names);
  }, [storesWithOtherManagers, selectedManagerId, isClearMode]);
  const otherManagersLabel = otherManagerNames.join(", ") || "quản lý hiện tại";

  const allVisibleSelected = visibleStores.length > 0 && visibleStores.every((store) => selectedIds.has(store.id));

  const handleClose = () => {
    if (!saving) onClose();
  };

  const toggleStore = (storeId) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(storeId)) next.delete(storeId);
      else next.add(storeId);
      return next;
    });
  };

  const toggleVisible = () => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (allVisibleSelected) visibleStores.forEach((store) => next.delete(store.id));
      else visibleStores.forEach((store) => next.add(store.id));
      return next;
    });
  };

  const save = async () => {
    if (!isClearMode && !managerId) {
      setError("Vui lòng chọn quản lý.");
      return;
    }
    if (selectedIds.size === 0) {
      setError("Vui lòng chọn ít nhất một cửa hàng.");
      return;
    }

    if (mode === "replace" && storesWithOtherManagers.length > 0) {
      const confirmed = window.confirm(
        `${storesWithOtherManagers.length} cửa hàng đang có ${otherManagersLabel}. Chế độ "Thay thế toàn bộ" sẽ xóa các quản lý cũ này và chỉ giữ lại ${selectedManager?.fullName}. Tiếp tục?`
      );
      if (!confirmed) return;
    } else if (mode === "clear" && storesWithOtherManagers.length > 0) {
      const confirmed = window.confirm(
        `${storesWithOtherManagers.length} cửa hàng đang có quản lý (${otherManagersLabel}). Bạn có chắc muốn bỏ toàn bộ quản lý?`
      );
      if (!confirmed) return;
    } else if (mode === "remove" && storesWithSelectedManager.length > 0) {
      const confirmed = window.confirm(
        `Gỡ ${selectedManager?.fullName} khỏi ${storesWithSelectedManager.length} cửa hàng đã chọn?`
      );
      if (!confirmed) return;
    }

    setSaving(true);
    setError("");
    try {
      const res = await api.put("/stores/bulk-manager", {
        mode,
        managerEmployeeId: isClearMode ? null : Number(managerId),
        managerEmployeeIds: isClearMode ? [] : [Number(managerId)],
        storeIds: Array.from(selectedIds),
      });
      await onSaved?.(res?.data?.message || "");
      onClose();
    } catch (e) {
      setError(e?.response?.data?.message || "Không thể cập nhật phân công quản lý.");
    } finally {
      setSaving(false);
    }
  };

  const submitLabel = (() => {
    const countSuffix = selectedIds.size ? ` (${selectedIds.size})` : "";
    if (saving) return "Đang lưu…";
    if (mode === "add") return `Thêm quản lý${countSuffix}`;
    if (mode === "replace") return `Thay thế quản lý${countSuffix}`;
    if (mode === "remove") return `Gỡ quản lý${countSuffix}`;
    return `Bỏ toàn bộ QL${countSuffix}`;
  })();

  return (
    <Dialog open={open} handler={handleClose} size="lg" className="max-h-[90vh] flex flex-col">
      <DialogHeader className="flex items-start justify-between gap-3 border-b">
        <div>
          <Typography variant="h6" color="blue-gray">Phân công quản lý</Typography>
          <Typography variant="small" color="gray" className="mt-1 font-normal">
            1 quản lý có thể phụ trách nhiều cửa hàng và 1 cửa hàng có thể có nhiều quản lý.
          </Typography>
        </div>
        <button
          type="button"
          onClick={handleClose}
          disabled={saving}
          className="rounded-lg p-1 text-blue-gray-500 hover:bg-blue-gray-50 disabled:opacity-50"
          aria-label="Đóng"
        >
          <XMarkIcon className="h-5 w-5" />
        </button>
      </DialogHeader>

      <DialogBody className="flex-1 overflow-y-auto space-y-3">
        {error && <MobileNotice tone="error" onDismiss={() => setError("")}>{error}</MobileNotice>}

        <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-blue-gray-100 bg-blue-gray-50/40 p-2">
          <span className="text-xs font-semibold text-blue-gray-700 mr-1">Thao tác:</span>
          {[
            ["add", "Thêm QL (giữ QL cũ)"],
            ["replace", "Thay thế toàn bộ QL"],
            ["remove", "Gỡ QL này khỏi CH"],
            ["clear", "Bỏ hết QL của CH"],
          ].map(([value, label]) => (
            <button
              type="button"
              key={value}
              onClick={() => { setMode(value); setError(""); }}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${mode === value ? "bg-blue-gray-900 text-white" : "bg-white text-blue-gray-700 border border-blue-gray-200 hover:bg-blue-50"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className={`grid gap-3 ${isClearMode ? "sm:grid-cols-1" : "sm:grid-cols-2"}`}>
          {!isClearMode && (
            <label className="block">
              <span className="mb-1 block text-xs font-medium text-blue-gray-700">
                {mode === "remove" ? "Quản lý cần gỡ" : "Quản lý"}
              </span>
              <select
                value={managerId}
                onChange={(event) => setManagerId(event.target.value)}
                className="w-full rounded-lg border border-blue-gray-200 bg-white px-2.5 py-2 text-sm text-blue-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              >
                <option value="">— Chọn quản lý —</option>
                {managers.map((manager) => (
                  <option key={manager.id} value={manager.id}>
                    {manager.fullName} ({manager.employeeCode}) · {managerCounts.get(Number(manager.id)) || 0} CH
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="block">
            <span className="mb-1 block text-xs font-medium text-blue-gray-700">Tìm cửa hàng</span>
            <div className="relative">
              <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-blue-gray-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Tên, khu vực, thương hiệu, quản lý..."
                className="w-full rounded-lg border border-blue-gray-200 bg-white py-2 pl-8 pr-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
              />
            </div>
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-lg border border-blue-gray-100 bg-blue-gray-50/40 p-2">
          <span className="text-xs font-semibold text-blue-gray-700">Lọc:</span>
          {[
            ["all", `Tất cả (${filterCounts.all})`, false],
            ["unassigned", `Chưa có QL (${filterCounts.unassigned})`, false],
            ["selected", `Đã có QL đã chọn (${filterCounts.selected})`, selectedManagerId == null],
            ["other", `${selectedManagerId != null ? "Chưa có QL đã chọn" : "Đã có QL"} (${filterCounts.other})`, false],
          ].map(([value, label, isDisabled]) => (
            <button
              type="button"
              key={value}
              disabled={isDisabled}
              onClick={() => setAssignmentFilter(value)}
              className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${assignmentFilter === value ? "bg-blue-600 text-white" : "bg-white text-blue-gray-600 hover:bg-blue-50"}`}
            >
              {label}
            </button>
          ))}
        </div>

        {mode === "add" && storesWithOtherManagers.length > 0 && selectedManagerId != null && (
          <MobileNotice tone="info">
            {storesWithOtherManagers.length} cửa hàng đang có quản lý khác ({otherManagersLabel}) — <strong>{selectedManager?.fullName}</strong> sẽ được thêm vào cùng phụ trách (không xóa quản lý cũ).
          </MobileNotice>
        )}

        {mode === "replace" && storesWithOtherManagers.length > 0 && selectedManagerId != null && (
          <MobileNotice tone="warning">
            {storesWithOtherManagers.length} cửa hàng đang thuộc quản lý khác ({otherManagersLabel}) và sẽ bị thay thế hoàn toàn bằng <strong>{selectedManager?.fullName}</strong>.
          </MobileNotice>
        )}

        {mode === "clear" && storesWithOtherManagers.length > 0 && (
          <MobileNotice tone="warning">
            {storesWithOtherManagers.length} cửa hàng hiện đang có {otherManagersLabel} và sẽ bị gỡ toàn bộ quản lý.
          </MobileNotice>
        )}

        {mode === "remove" && selectedIds.size > 0 && selectedManagerId != null && (
          <MobileNotice tone={storesWithSelectedManager.length > 0 ? "warning" : "info"}>
            {storesWithSelectedManager.length > 0
              ? `Sẽ gỡ ${selectedManager?.fullName} khỏi ${storesWithSelectedManager.length} cửa hàng (các quản lý khác nếu có vẫn được giữ nguyên).`
              : `${selectedManager?.fullName} hiện không phụ trách cửa hàng nào trong danh sách đang chọn.`}
          </MobileNotice>
        )}

        <div className="overflow-hidden rounded-lg border border-blue-gray-100">
          <div className="flex items-center justify-between gap-2 border-b bg-blue-600 px-3 py-2 text-white">
            <label className="flex min-w-0 items-center gap-2 text-sm font-medium">
              <input type="checkbox" checked={allVisibleSelected} onChange={toggleVisible} disabled={visibleStores.length === 0} className="h-4 w-4 accent-blue-600" />
              <span>Chọn tất cả đang hiển thị</span>
            </label>
            <span className="shrink-0 text-xs">{selectedIds.size}/{stores.length} đã chọn</span>
          </div>
          <div className="max-h-64 divide-y divide-blue-gray-50 overflow-y-auto">
            {visibleStores.length === 0 ? (
              <div className="py-8 text-center text-sm text-blue-gray-400">Không có cửa hàng phù hợp.</div>
            ) : visibleStores.map((store) => {
              const mgrs = getStoreManagers(store);
              return (
                <label key={store.id} className="flex cursor-pointer items-start gap-3 px-3 py-2.5 hover:bg-blue-gray-50">
                  <input type="checkbox" checked={selectedIds.has(store.id)} onChange={() => toggleStore(store.id)} className="mt-1 h-4 w-4 shrink-0 accent-blue-600" />
                  <span className="min-w-0 flex-1 flex flex-col gap-1.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-blue-gray-900">
                        {store.name}
                        {!store.isActive && (
                          <span className="ml-1.5 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-normal text-gray-600">Tạm dừng</span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-blue-gray-500">{[store.area, store.brand, store.address].filter(Boolean).join(" · ") || "Chưa có thông tin khu vực"}</span>
                    </span>
                    <span className="flex flex-wrap gap-1 sm:justify-end sm:max-w-[16rem] shrink-0">
                      {mgrs.length === 0 ? (
                        <Chip size="sm" color="amber" value="Chưa phân công" className="w-fit" />
                      ) : mgrs.map((m) => (
                        <Chip
                          key={m.employeeId}
                          size="sm"
                          color={selectedManagerId != null && Number(m.employeeId) === selectedManagerId ? "green" : "blue"}
                          value={`${m.fullName}${m.employeeCode ? ` (${m.employeeCode})` : ""}`}
                          className="w-fit max-w-full truncate"
                        />
                      ))}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      </DialogBody>

      <DialogFooter className="gap-2 border-t">
        <Button variant="text" onClick={handleClose} disabled={saving}>Hủy</Button>
        <Button onClick={save} disabled={saving || (!isClearMode && !managerId) || selectedIds.size === 0}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </Dialog>
  );
}
