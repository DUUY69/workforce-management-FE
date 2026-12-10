import { useEffect, useState } from "react";
import { Button, Chip, Typography } from "@material-tailwind/react";
import api from "@/api";
import { useAuth } from "@/context/AuthContext";
import { MobileCard, MobileListShell, MobileRow, MobileSelect, MobileNotice } from "@/components/mobile/MobileCard";
import SalaryChangeRequestDetailModal, { requestRate, REQUEST_STATUS } from "./SalaryChangeRequestDetailModal";
import { formatDateVi } from "@/utils/dates";

export default function SalaryChangeRequestList({ employeeId, stores = [], refreshKey = 0, onReviewed, onPendingChange, onInitialChange }) {
  const { isAdmin } = useAuth();
  const [status, setStatus] = useState(employeeId ? "" : "Pending");
  const [storeId, setStoreId] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const load = async (signal) => {
    setLoading(true); setError("");
    try {
      const res = await api.get("/salary-change-requests", { signal, params: { employeeId, status, storeId: storeId || undefined, page, pageSize: 10 } });
      if (signal?.aborted) return;
      setData(res.data.data);
    } catch (e) { if (!signal?.aborted) setError(e?.response?.data?.message || "Không tải được đề xuất."); }
    finally { if (!signal?.aborted) setLoading(false); }
  };
  useEffect(() => { const controller = new AbortController(); load(controller.signal); return () => controller.abort(); }, [employeeId, status, storeId, page, refreshKey]);
  useEffect(() => {
    if (!employeeId || !onPendingChange) return;
    let active = true;
    api.get("/salary-change-requests", { params: { employeeId, status: "Pending", pageSize: 1 } })
      .then(r => { if (active) { onPendingChange(r.data.data.total > 0); onInitialChange?.(r.data.data.hasInitialSalaryRequest); } })
      .catch(() => { if (active) onPendingChange(true); });
    return () => { active = false; };
  }, [employeeId, refreshKey, data]);
  const reviewed = () => { load(); onReviewed?.(); };
  return <section className="space-y-3" aria-label="Đề xuất bậc lương">
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <Typography variant="small" className="font-semibold text-blue-gray-800">Đề xuất bậc lương</Typography>
      <div className="flex gap-2 flex-wrap">
        <MobileSelect value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="">Tất cả trạng thái</option><option value="Pending">Chờ duyệt</option><option value="Approved">Đã duyệt</option><option value="Rejected">Đã từ chối</option>
        </MobileSelect>
        {!employeeId && stores.length > 0 && <MobileSelect value={storeId} onChange={e => { setStoreId(e.target.value); setPage(1); }}><option value="">Tất cả cửa hàng</option>{stores.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</MobileSelect>}
      </div>
    </div>
    {error && <MobileNotice onDismiss={() => setError("")}>{error}</MobileNotice>}
    <MobileListShell loading={loading} empty={!data.items.length} emptyText="Không có đề xuất" count={data.total}>
      {data.items.map(r => <MobileCard key={r.id}>
        <div className="font-semibold text-blue-gray-900">{r.employeeName} · {r.employeeCode}</div>
        <MobileRow label="Mức trước đề xuất">{requestRate(r.previousBaseSalaryPerHour, r.previousSalaryType)}</MobileRow>
        <MobileRow label="Đề xuất">{r.gradeCode} · {requestRate(r.proposedBaseSalaryPerHour, r.proposedSalaryType)}</MobileRow>
        <MobileRow label="Áp dụng">{formatDateVi(r.effectiveFrom)}</MobileRow>
        <MobileRow label="Người gửi">{r.requestedByName}</MobileRow>
        <MobileRow label="Trạng thái">{REQUEST_STATUS[r.status]}</MobileRow>
        <Button size="sm" variant="outlined" onClick={() => setSelected(r.id)}>Xem đề xuất</Button>
      </MobileCard>)}
    </MobileListShell>
    <div className="hidden md:block overflow-x-auto rounded-xl border border-blue-gray-100">
      <table className="w-full text-sm text-left"><thead className="bg-blue-600 text-white"><tr>{["Nhân viên", "Bậc đề xuất", "Áp dụng", "Người gửi", "Trạng thái", "Thao tác"].map(t => <th key={t} className="px-3 py-3 font-semibold">{t}</th>)}</tr></thead>
        <tbody>{loading ? <tr><td colSpan={6} className="p-6 text-center text-blue-gray-500">Đang tải...</td></tr> : !data.items.length ? <tr><td colSpan={6} className="p-6 text-center text-blue-gray-500">Không có đề xuất</td></tr> : data.items.map((r, i) => <tr key={r.id} className={i % 2 ? "bg-blue-gray-50/40" : "bg-white"}>
          <td className="px-3 py-3">{r.employeeName}<div className="text-xs text-blue-gray-500">{r.employeeCode} · {r.storeName}</div></td>
          <td className="px-3 py-3"><div className="text-xs text-blue-gray-600">Từ {requestRate(r.previousBaseSalaryPerHour, r.previousSalaryType)}</div>{r.gradeCode}<div>{requestRate(r.proposedBaseSalaryPerHour, r.proposedSalaryType)}</div></td><td className="px-3 py-3">{formatDateVi(r.effectiveFrom)}</td><td className="px-3 py-3">{r.requestedByName}</td>
          <td className="px-3 py-3"><Chip size="sm" className="normal-case w-fit" color={r.status === "Pending" ? "amber" : r.status === "Approved" ? "green" : "red"} value={REQUEST_STATUS[r.status]} /></td>
          <td className="px-3 py-3"><button className="text-blue-700 font-semibold py-2" onClick={() => setSelected(r.id)}>Xem</button></td></tr>)}</tbody>
      </table>
    </div>
    <div className="flex justify-between items-center gap-3 text-sm text-blue-gray-600"><span>{data.total} đề xuất · Trang {page}</span><div className="flex gap-2"><Button variant="outlined" size="sm" disabled={loading || page === 1} onClick={() => setPage(p => p - 1)}>Trước</Button><Button variant="outlined" size="sm" disabled={loading || page * 10 >= data.total} onClick={() => setPage(p => p + 1)}>Sau</Button></div></div>
    {selected && <SalaryChangeRequestDetailModal id={selected} isAdmin={isAdmin} onClose={() => setSelected(null)} onReviewed={reviewed} />}
  </section>;
}
