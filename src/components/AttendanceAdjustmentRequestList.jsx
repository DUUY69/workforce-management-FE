import { useEffect, useState } from "react";
import { Button, Chip, Typography } from "@material-tailwind/react";
import api from "@/api";
import { useAuth } from "@/context/AuthContext";
import {
  MobileCard,
  MobileListShell,
  MobileNotice,
  MobileRow,
  MobileSelect,
} from "@/components/mobile/MobileCard";
import AttendanceAdjustmentRequestDetailModal, {
  ADJUSTMENT_STATUS,
  ADJUSTMENT_TYPE,
} from "./AttendanceAdjustmentRequestDetailModal";
import { formatDateVi } from "@/utils/dates";

export default function AttendanceAdjustmentRequestList({
  stores = [],
  refreshKey = 0,
  onReviewed,
  onPendingCountChange,
}) {
  const { isAdmin } = useAuth();
  const [status, setStatus] = useState("Pending");
  const [storeId, setStoreId] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ items: [], total: 0, pendingCount: 0 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);

  const load = async (signal) => {
    setLoading(true);
    setError("");
    try {
      const res = await api.get("/attendance-adjustment-requests", {
        signal,
        params: {
          status: status || undefined,
          storeId: storeId || undefined,
          page,
          pageSize: 10,
        },
      });
      if (signal?.aborted) return;
      const payload = res.data.data || { items: [], total: 0, pendingCount: 0 };
      setData(payload);
      onPendingCountChange?.(payload.pendingCount ?? 0);
    } catch (e) {
      if (!signal?.aborted) {
        setError(e?.response?.data?.message || "Không tải được danh sách giải trình.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [status, storeId, page, refreshKey]);

  const handleReviewed = () => {
    load();
    onReviewed?.();
  };

  return (
    <section className="space-y-3" aria-label="Giải trình chấm công">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <Typography variant="small" className="font-semibold text-blue-gray-800">
          Danh sách giải trình chấm công
        </Typography>
        <div className="flex gap-2 flex-wrap">
          <MobileSelect
            value={status}
            onChange={(e) => {
              setStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="Pending">Chờ duyệt</option>
            <option value="Approved">Đã duyệt</option>
            <option value="Rejected">Đã từ chối</option>
          </MobileSelect>
          {stores.length > 0 && (
            <MobileSelect
              value={storeId}
              onChange={(e) => {
                setStoreId(e.target.value);
                setPage(1);
              }}
            >
              <option value="">Tất cả cửa hàng</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </MobileSelect>
          )}
        </div>
      </div>

      {error && <MobileNotice onDismiss={() => setError("")}>{error}</MobileNotice>}

      <MobileListShell
        loading={loading}
        empty={!data.items.length}
        emptyText="Không có giải trình chấm công"
        count={data.total}
      >
        {data.items.map((r) => (
          <MobileCard key={r.id}>
            <div className="font-semibold text-blue-gray-900">
              {r.employeeName} · {r.employeeCode}
            </div>
            <MobileRow label="Cửa hàng">{r.storeName}</MobileRow>
            <MobileRow label="Ngày làm">{formatDateVi(r.workDate)}</MobileRow>
            <MobileRow label="Loại">{ADJUSTMENT_TYPE[r.requestType] || r.requestType}</MobileRow>
            <MobileRow label="Đề xuất">
              <span className="font-mono">
                {r.proposedCheckIn}–{r.proposedCheckOut}
              </span>
            </MobileRow>
            <MobileRow label="Người gửi">{r.requestedByName}</MobileRow>
            <MobileRow label="Trạng thái">{ADJUSTMENT_STATUS[r.status] || r.status}</MobileRow>
            <Button size="sm" variant="outlined" className="normal-case" onClick={() => setSelectedId(r.id)}>
              {isAdmin && r.status === "Pending" ? "Xem & duyệt" : "Xem chi tiết"}
            </Button>
          </MobileCard>
        ))}
      </MobileListShell>

      <div className="hidden md:block overflow-x-auto rounded-xl border border-blue-gray-100">
        <table className="w-full text-sm text-left">
          <thead className="bg-blue-600 text-white">
            <tr>
              {["Nhân viên", "Ngày", "Loại", "Giờ đề xuất", "Lý do", "Người gửi", "Trạng thái", "Thao tác"].map(
                (t) => (
                  <th key={t} className="px-3 py-2.5 font-semibold whitespace-nowrap">
                    {t}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-blue-gray-500">
                  Đang tải...
                </td>
              </tr>
            ) : !data.items.length ? (
              <tr>
                <td colSpan={8} className="p-6 text-center text-blue-gray-500">
                  Không có giải trình chấm công
                </td>
              </tr>
            ) : (
              data.items.map((r, i) => (
                <tr key={r.id} className={i % 2 ? "bg-blue-gray-50/40" : "bg-white"}>
                  <td className="px-3 py-2.5">
                    <div className="font-medium text-blue-gray-900">{r.employeeName}</div>
                    <div className="text-xs text-blue-gray-500">
                      {r.employeeCode} · {r.storeName}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">{formatDateVi(r.workDate)}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <Chip
                      size="sm"
                      variant="ghost"
                      color={r.requestType === "ManualRecord" ? "indigo" : "blue"}
                      value={ADJUSTMENT_TYPE[r.requestType] || r.requestType}
                      className="normal-case w-fit"
                    />
                  </td>
                  <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                    {r.originalCheckIn && r.originalCheckOut && (
                      <div className="text-[11px] text-blue-gray-400 line-through">
                        {r.originalCheckIn}–{r.originalCheckOut}
                      </div>
                    )}
                    <div className="font-semibold text-blue-800">
                      {r.proposedCheckIn}–{r.proposedCheckOut}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 max-w-[220px]">
                    <p className="text-xs text-blue-gray-700 truncate" title={r.reason}>
                      {r.reason}
                    </p>
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-xs">{r.requestedByName}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <Chip
                      size="sm"
                      className="normal-case w-fit"
                      color={r.status === "Pending" ? "amber" : r.status === "Approved" ? "green" : "red"}
                      value={ADJUSTMENT_STATUS[r.status] || r.status}
                    />
                  </td>
                  <td className="px-3 py-2.5 whitespace-nowrap">
                    <button
                      type="button"
                      className="text-blue-700 font-semibold text-xs hover:underline py-1"
                      onClick={() => setSelectedId(r.id)}
                    >
                      {isAdmin && r.status === "Pending" ? "Xem & duyệt" : "Xem"}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex justify-between items-center gap-3 text-sm text-blue-gray-600">
        <span>
          {data.total} giải trình · Trang {page}
        </span>
        <div className="flex gap-2">
          <Button
            variant="outlined"
            size="sm"
            disabled={loading || page === 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Trước
          </Button>
          <Button
            variant="outlined"
            size="sm"
            disabled={loading || page * 10 >= data.total}
            onClick={() => setPage((p) => p + 1)}
          >
            Sau
          </Button>
        </div>
      </div>

      {selectedId && (
        <AttendanceAdjustmentRequestDetailModal
          id={selectedId}
          isAdmin={isAdmin}
          onClose={() => setSelectedId(null)}
          onReviewed={handleReviewed}
        />
      )}
    </section>
  );
}
