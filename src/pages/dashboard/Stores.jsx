import { useState, useEffect, useMemo } from "react";
import { useSortableTable } from "@/hooks/useSortableTable";
import SortIcon from "@/components/SortIcon";
import { Card, CardBody, Typography, Button, Chip } from "@material-tailwind/react";
import { PlusIcon, UserGroupIcon } from "@heroicons/react/24/solid";
import api from "@/api";
import StoreManagerBulkModal from "@/components/StoreManagerBulkModal";
import {
  MobileCard, MobileListShell, MobileRow, MobileField, MobileTextInput,
  CompactFormPanel, MobileNotice,
} from "@/components/mobile/MobileCard";

const emptyForm = () => ({
  name: "", address: "", phone: "", brand: "", area: "",
  standardWorkHoursPerDay: "8", overtimeRateMultiplier: "1.5",
  managerEmployeeIds: [],
});

function getStoreManagers(s) {
  if (Array.isArray(s?.managers) && s.managers.length > 0) {
    return s.managers;
  }
  if (s?.managerEmployeeId) {
    return [{
      employeeId: s.managerEmployeeId,
      fullName: s.managerName || "",
      employeeCode: s.managerCode || "",
    }];
  }
  return [];
}

export default function Stores() {
  const [stores, setStores] = useState([]);
  const [managers, setManagers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm());
  const [search, setSearch] = useState("");
  const [filterManagerId, setFilterManagerId] = useState("");
  const [notice, setNotice] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [storesRes, empRes] = await Promise.all([
        api.get("/stores?includeInactive=true"),
        api.get("/employees?isActive=true"),
      ]);
      setStores(storesRes.data.data || []);
      const mgrs = (empRes.data.data || []).filter((e) => e.role === "Manager");
      setManagers(mgrs);
    } catch { } finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const { sorted, sortKey, sortDir, handleSort } = useSortableTable(stores);

  const managerStoreCounts = useMemo(() => {
    const counts = new Map();
    stores.forEach((s) => {
      getStoreManagers(s).forEach((m) => {
        const id = Number(m.employeeId);
        if (id) counts.set(id, (counts.get(id) || 0) + 1);
      });
    });
    return counts;
  }, [stores]);

  const filtered = useMemo(() => {
    let list = sorted;
    const q = search.trim().toLowerCase();
    if (q) {
      list = list.filter((s) => {
        const mgrTerms = getStoreManagers(s).flatMap((m) => [m.fullName, m.employeeCode]);
        return [s.name, s.address, s.area, s.brand, s.phone, s.managerName, s.managerCode, ...mgrTerms]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      });
    }
    if (filterManagerId === "__none__") {
      list = list.filter((s) => getStoreManagers(s).length === 0);
    } else if (filterManagerId) {
      const targetId = Number(filterManagerId);
      list = list.filter((s) => getStoreManagers(s).some((m) => Number(m.employeeId) === targetId));
    }
    return list;
  }, [sorted, search, filterManagerId]);

  const openCreate = () => { setEditing(null); setForm(emptyForm()); setShowForm(true); };
  const openEdit = (s) => {
    setEditing(s);
    setForm({
      name: s.name, address: s.address || "", phone: s.phone || "", brand: s.brand || "", area: s.area || "",
      standardWorkHoursPerDay: String(s.standardWorkHoursPerDay ?? 8),
      overtimeRateMultiplier: String(s.overtimeRateMultiplier ?? 1.5),
      managerEmployeeIds: getStoreManagers(s).map((m) => String(m.employeeId)),
    });
    setShowForm(true);
  };

  const toggleFormManager = (mgrId) => {
    const idStr = String(mgrId);
    setForm((prev) => {
      const exists = prev.managerEmployeeIds.includes(idStr);
      return {
        ...prev,
        managerEmployeeIds: exists
          ? prev.managerEmployeeIds.filter((x) => x !== idStr)
          : [...prev.managerEmployeeIds, idStr],
      };
    });
  };

  const handleSave = async () => {
    const managerIds = form.managerEmployeeIds.map(Number).filter((x) => x > 0);
    const payload = {
      name: form.name,
      address: form.address,
      phone: form.phone,
      brand: form.brand || null,
      area: form.area || null,
      standardWorkHoursPerDay: Number(form.standardWorkHoursPerDay),
      overtimeRateMultiplier: Number(form.overtimeRateMultiplier),
      managerEmployeeId: managerIds.length > 0 ? managerIds[0] : null,
      managerEmployeeIds: managerIds,
    };
    try {
      if (editing) await api.put(`/stores/${editing.id}`, payload);
      else await api.post("/stores", payload);
      setShowForm(false);
      load();
    } catch (e) { alert(e?.response?.data?.message || "Lỗi"); }
  };

  const toggleActive = async (s) => {
    try { await api.patch(`/stores/${s.id}/toggle-active`); load(); }
    catch (e) { alert(e?.response?.data?.message || "Lỗi"); }
  };

  const regenerateQrKey = async (s) => {
    if (!confirm(`Tạo lại Store Key mới cho "${s.name}"?\nLưu ý: Máy POS tại cửa hàng sẽ cần cập nhật lại key mới này.`)) return;
    try {
      await api.post(`/stores/${s.id}/regenerate-qr-key`);
      load();
    } catch (e) {
      alert(e?.response?.data?.message || "Không thể tạo lại Store Key");
    }
  };

  const renderManagers = (s, { alignRight = false } = {}) => {
    const mgrs = getStoreManagers(s);
    if (mgrs.length === 0) return <span className="text-gray-400">—</span>;
    return (
      <div className={`flex flex-wrap gap-1 ${alignRight ? "justify-end" : ""}`}>
        {mgrs.map((m) => (
          <span
            key={m.employeeId}
            className="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800 border border-blue-100"
          >
            {m.fullName}{m.employeeCode ? ` (${m.employeeCode})` : ""}
          </span>
        ))}
      </div>
    );
  };

  return (
    <div className="mt-4">
      <StoreManagerBulkModal
        open={bulkModalOpen}
        stores={stores}
        managers={managers}
        onClose={() => setBulkModalOpen(false)}
        onSaved={async (message) => {
          await load();
          if (message) setNotice(message);
        }}
      />
      <Card className="border border-blue-gray-100">
        <div className="p-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <Typography variant="h6" color="blue-gray">Quản lý Cửa hàng</Typography>
          <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
            <Button size="sm" variant="outlined" className="flex items-center gap-1 w-full sm:w-auto justify-center" onClick={() => setBulkModalOpen(true)}>
              <UserGroupIcon className="w-4 h-4" /> Phân công quản lý
            </Button>
            <Button size="sm" className="flex items-center gap-1 w-full sm:w-auto justify-center" data-guide="stores-open" onClick={openCreate}>
              <PlusIcon className="w-4 h-4" /> Thêm cửa hàng
            </Button>
          </div>
        </div>
        <div className="px-4 py-3 border-b bg-blue-gray-50/40 flex flex-wrap gap-2 items-center">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên, địa chỉ, khu vực, thương hiệu, quản lý..."
            className="flex-1 min-w-[200px] rounded-lg border border-blue-gray-200 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30"
          />
          <select
            value={filterManagerId}
            onChange={(e) => setFilterManagerId(e.target.value)}
            className="rounded-lg border border-blue-gray-200 bg-white px-2.5 py-1.5 text-sm"
          >
            <option value="">Tất cả quản lý</option>
            <option value="__none__">Chưa phân công</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.fullName} ({m.employeeCode}) · {managerStoreCounts.get(Number(m.id)) || 0} CH
              </option>
            ))}
          </select>
          {(search || filterManagerId) && (
            <button
              type="button"
              onClick={() => { setSearch(""); setFilterManagerId(""); }}
              className="text-xs text-red-500 hover:underline whitespace-nowrap"
            >
              ✕ Xóa lọc
            </button>
          )}
          <span className="text-xs text-blue-gray-400 whitespace-nowrap">
            {filtered.length}/{stores.length} cửa hàng
          </span>
        </div>
        <CardBody className="p-0">
          {notice && (
            <div className="px-4 pt-3">
              <MobileNotice tone="info" onDismiss={() => setNotice("")}>{notice}</MobileNotice>
            </div>
          )}
          {showForm && (
            <CompactFormPanel
              title={editing ? "Sửa cửa hàng" : "Thêm cửa hàng mới"}
              onSave={handleSave}
              onCancel={() => setShowForm(false)}
            >
              <MobileField guide="store-name" label="Tên cửa hàng" required className="col-span-2">
                <MobileTextInput value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </MobileField>
              <MobileField label="Địa chỉ" className="col-span-2">
                <MobileTextInput value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
              </MobileField>
              <MobileField label="SĐT">
                <MobileTextInput value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </MobileField>
              <MobileField label="Thương hiệu">
                <MobileTextInput value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
              </MobileField>
              <MobileField label="Khu vực">
                <MobileTextInput value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} />
              </MobileField>
              <MobileField label={`Quản lý cửa hàng (${form.managerEmployeeIds.length} đã chọn)`} className="col-span-2">
                <div className="max-h-36 overflow-y-auto rounded-lg border border-blue-gray-200 bg-white p-2 space-y-1.5">
                  {managers.length === 0 ? (
                    <p className="text-xs text-gray-400 py-1">Chưa có tài khoản Quản lý đang hoạt động.</p>
                  ) : managers.map((m) => {
                    const checked = form.managerEmployeeIds.includes(String(m.id));
                    return (
                      <label key={m.id} className="flex items-center gap-2 text-sm text-blue-gray-800 cursor-pointer hover:bg-blue-gray-50 rounded px-1.5 py-1">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFormManager(m.id)}
                          className="h-4 w-4 accent-blue-600"
                        />
                        <span>{m.fullName} ({m.employeeCode})</span>
                      </label>
                    );
                  })}
                </div>
                <p className="text-[11px] text-blue-gray-500 mt-1">
                  Có thể chọn nhiều quản lý cùng phụ trách cửa hàng này.
                </p>
              </MobileField>
              <MobileField guide="store-hours" label="Giờ chuẩn/ngày">
                <MobileTextInput type="number" value={form.standardWorkHoursPerDay}
                  onChange={(e) => setForm({ ...form, standardWorkHoursPerDay: e.target.value })} />
              </MobileField>
            </CompactFormPanel>
          )}
          <MobileListShell
            loading={loading}
            empty={!loading && filtered.length === 0}
            emptyText={stores.length === 0 ? "Chưa có cửa hàng nào" : "Không có cửa hàng phù hợp"}
            count={filtered.length}
          >
            {filtered.map((s) => (
              <MobileCard key={s.id}>
                <Typography variant="small" className="font-semibold text-blue-gray-900">{s.name}</Typography>
                <MobileRow label="Quản lý">{renderManagers(s, { alignRight: true })}</MobileRow>
                <MobileRow label="Thương hiệu">{s.brand || "—"}</MobileRow>
                <MobileRow label="Khu vực">{s.area || "—"}</MobileRow>
                <MobileRow label="Địa chỉ">{s.address || "—"}</MobileRow>
                <MobileRow label="SĐT">{s.phone || "—"}</MobileRow>
                <MobileRow label="Nhân viên">{s.employeeCount}</MobileRow>
                <MobileRow label="Mã POS Key">
                  {s.qrSecretKey ? (
                    <div className="flex items-center gap-1.5 ml-auto">
                      <code className="text-xs bg-gray-100 px-1 py-0.5 rounded font-mono text-blue-gray-800">{s.qrSecretKey.slice(0, 14)}…</code>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(s.qrSecretKey);
                          alert(`Đã sao chép Store Key của ${s.name}`);
                        }}
                        className="text-xs text-blue-600 font-medium"
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        onClick={() => regenerateQrKey(s)}
                        className="text-xs text-amber-700 font-medium"
                      >
                        Đổi key
                      </button>
                    </div>
                  ) : (
                  <button
                    type="button"
                    onClick={() => regenerateQrKey(s)}
                    className="text-xs text-blue-600 font-medium ml-auto"
                  >
                    Tạo key
                  </button>
                  )}
                </MobileRow>
                <MobileRow label="Trạng thái">
                  <Chip size="sm" color={s.isActive ? "green" : "gray"} value={s.isActive ? "Hoạt động" : "Tạm dừng"} className="w-fit ml-auto" />
                </MobileRow>
                <div className="flex gap-3 pt-1 border-t border-blue-gray-100">
                  <button type="button" onClick={() => openEdit(s)} className="text-xs text-blue-600 font-medium">Sửa</button>
                  <button type="button" onClick={() => toggleActive(s)} className={`text-xs font-medium ${s.isActive ? "text-red-500" : "text-green-600"}`}>
                    {s.isActive ? "Vô hiệu" : "Kích hoạt"}
                  </button>
                </div>
              </MobileCard>
            ))}
          </MobileListShell>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-blue-600 text-white">
                  <th className="px-4 py-2.5 text-center w-10">STT</th>
                  <th className="px-4 py-2.5 text-left cursor-pointer select-none hover:bg-blue-700" onClick={() => handleSort("name")}>Tên cửa hàng <SortIcon active={sortKey === "name"} dir={sortDir} /></th>
                  <th className="px-4 py-2.5 text-left cursor-pointer select-none hover:bg-blue-700" onClick={() => handleSort("managerName")}>Quản lý <SortIcon active={sortKey === "managerName"} dir={sortDir} /></th>
                  <th className="px-4 py-2.5 text-left cursor-pointer select-none hover:bg-blue-700" onClick={() => handleSort("address")}>Địa chỉ <SortIcon active={sortKey === "address"} dir={sortDir} /></th>
                  <th className="px-4 py-2.5 text-left">SĐT</th>
                  <th className="px-4 py-2.5 text-center">Mã POS Key</th>
                  <th className="px-4 py-2.5 text-center cursor-pointer select-none hover:bg-blue-700" onClick={() => handleSort("employeeCount")}>NV <SortIcon active={sortKey === "employeeCount"} dir={sortDir} /></th>
                  <th className="px-4 py-2.5 text-center cursor-pointer select-none hover:bg-blue-700" onClick={() => handleSort("isActive")}>Trạng thái <SortIcon active={sortKey === "isActive"} dir={sortDir} /></th>
                  <th className="px-4 py-2.5 text-center">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={9} className="py-10 text-center text-gray-400">Đang tải...</td></tr>
                ) : filtered.length === 0 ? (
                  <tr><td colSpan={9} className="py-10 text-center text-gray-400">{stores.length === 0 ? "Chưa có cửa hàng nào" : "Không có cửa hàng phù hợp"}</td></tr>
                ) : filtered.map((s, i) => (
                  <tr key={s.id} className={i % 2 === 0 ? "bg-white" : "bg-blue-50/30"}>
                    <td className="px-4 py-2.5 text-center text-gray-400 text-xs">{i + 1}</td>
                    <td className="px-4 py-2.5 font-medium">{s.name}</td>
                    <td className="px-4 py-2.5 text-gray-600">{renderManagers(s)}</td>
                    <td className="px-4 py-2.5 text-gray-600">{s.address || "—"}</td>
                    <td className="px-4 py-2.5 text-gray-600">{s.phone || "—"}</td>
                    <td className="px-4 py-2.5 text-center">
                      {s.qrSecretKey ? (
                        <div className="flex items-center justify-center gap-1.5">
                          <code className="text-[11px] bg-gray-100 px-2 py-0.5 rounded font-mono text-blue-gray-800 border border-gray-200 select-all">{s.qrSecretKey}</code>
                          <button
                            type="button"
                            title="Sao chép Store Key cho máy POS"
                            onClick={() => {
                              navigator.clipboard.writeText(s.qrSecretKey);
                              alert(`Đã sao chép Store Key của "${s.name}"! Hãy dán vào Cài đặt máy POS.`);
                            }}
                            className="px-2 py-0.5 text-xs bg-blue-50 text-blue-600 hover:bg-blue-100 rounded border border-blue-200 font-medium"
                          >
                            Copy
                          </button>
                          <button
                            type="button"
                            title="Tạo lại Store Key mới"
                            onClick={() => regenerateQrKey(s)}
                            className="px-2 py-0.5 text-xs bg-amber-50 text-amber-700 hover:bg-amber-100 rounded border border-amber-200 font-medium"
                          >
                            Đổi
                          </button>
                        </div>
                      ) : (
                      <button
                        type="button"
                        onClick={() => regenerateQrKey(s)}
                        className="px-2 py-0.5 text-xs bg-blue-50 text-blue-600 hover:bg-blue-100 rounded border border-blue-200 font-medium"
                      >
                        Tạo key
                      </button>
                    )}
                    </td>
                    <td className="px-4 py-2.5 text-center">{s.employeeCount}</td>
                    <td className="px-4 py-2.5 text-center">
                      <Chip size="sm" color={s.isActive ? "green" : "gray"} value={s.isActive ? "Hoạt động" : "Tạm dừng"} className="w-fit mx-auto" />
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <div className="flex items-center justify-center gap-2">
                        <button onClick={() => openEdit(s)} className="text-blue-600 hover:underline text-xs">Sửa</button>
                        <button onClick={() => toggleActive(s)} className={`text-xs ${s.isActive ? "text-red-500" : "text-green-600"} hover:underline`}>
                          {s.isActive ? "Vô hiệu" : "Kích hoạt"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
