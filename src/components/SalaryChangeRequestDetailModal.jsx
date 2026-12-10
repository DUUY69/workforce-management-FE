import { useEffect, useState } from "react";
import { Button, Typography } from "@material-tailwind/react";
import api from "@/api";
import { MobileField, MobileNotice, MobileRow } from "@/components/mobile/MobileCard";
import { formatDateVi } from "@/utils/dates";

export const REQUEST_STATUS = { Pending: "Chờ duyệt", Approved: "Đã duyệt", Rejected: "Đã từ chối" };
export const requestRate = (value, type) => value == null ? "Chưa có" : `${Number(value).toLocaleString("vi-VN")} đ/${type === "Monthly" ? "tháng" : "giờ"}`;
export default function SalaryChangeRequestDetailModal({ id, isAdmin, onClose, onReviewed }) {
  const [row, setRow] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState("");
  const [reason, setReason] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.get(`/salary-change-requests/${id}`, { signal: controller.signal }).then(r => setRow(r.data.data))
      .catch(e => { if (!controller.signal.aborted) setError(e?.response?.data?.message || "Không tải được đề xuất."); });
    return () => controller.abort();
  }, [id]);
  const review = async () => {
    if (action === "reject" && !reason.trim()) { setError("Nhập lý do từ chối."); return; }
    setBusy(true); setError("");
    try { const res = await api.post(`/salary-change-requests/${id}/${action}`, action === "reject" ? { reason: reason.trim() } : {}); setRow(res.data.data); setAction(""); onReviewed?.(); }
    catch (e) {
      setError(e?.response?.data?.message || "Không xử lý được đề xuất.");
      if (e?.response?.status === 409) {
        try { const res = await api.get(`/salary-change-requests/${id}`); setRow(res.data.data); onReviewed?.(); }
        catch (refreshError) { setError(refreshError?.response?.data?.message || "Không tải lại được đề xuất. Vui lòng đóng và mở lại."); }
      }
    } finally { setBusy(false); }
  };
  return <div className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={() => { if (!busy) onClose(); }}>
    <div role="dialog" aria-modal="true" aria-label="Chi tiết đề xuất bậc lương" className="bg-white w-full sm:max-w-xl max-h-[92vh] rounded-t-2xl sm:rounded-xl shadow-xl flex flex-col" onClick={e => e.stopPropagation()}>
      <div className="p-4 border-b"><Typography variant="h6" color="blue-gray">Chi tiết đề xuất bậc lương</Typography>{row && <p className="text-sm text-blue-gray-600 mt-1">{row.employeeName} · {row.employeeCode}</p>}</div>
      <div className="p-4 overflow-y-auto space-y-4">
        {error && <MobileNotice>{error}</MobileNotice>}
        {!row && !error && <p>Đang tải...</p>}
        {row && <>
          <MobileRow label="Trạng thái">{REQUEST_STATUS[row.status]}</MobileRow>
          <MobileRow label="Cửa hàng">{row.storeName}</MobileRow>
          <MobileRow label="Mức trước đề xuất">{requestRate(row.previousBaseSalaryPerHour, row.previousSalaryType)}{row.previousCoefficient != null && Number(row.previousCoefficient) !== 1 ? ` × ${row.previousCoefficient}` : ""}</MobileRow>
          {row.previousEffectiveFrom && <MobileRow label="Mức cũ áp dụng từ">{formatDateVi(row.previousEffectiveFrom)}</MobileRow>}
          <MobileRow label="Mức đề xuất">{row.gradeCode} · {requestRate(row.proposedBaseSalaryPerHour, row.proposedSalaryType)}{Number(row.proposedCoefficient) !== 1 ? ` × ${row.proposedCoefficient}` : ""}</MobileRow>
          <MobileRow label="Áp dụng từ">{formatDateVi(row.effectiveFrom)}</MobileRow>
          <MobileRow label="Người gửi">{row.requestedByName}</MobileRow>
          <MobileRow label="Thời điểm gửi">{new Date(row.requestedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</MobileRow>
          <MobileField label="Lý do đề xuất"><p className="text-sm whitespace-pre-wrap break-words text-blue-gray-900">{row.reason}</p></MobileField>
          <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs space-y-1 text-amber-900"><p>Thâm niên lúc gửi: {row.tenureMonthsAtSubmission} / {row.minTenureMonths} tháng</p><p>Giờ công lúc gửi: {Number(row.workedHoursAtSubmission).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} / {row.minWorkedHours} giờ</p></div>
          {row.reviewedByName && <MobileRow label="Người xử lý">{row.reviewedByName} · {new Date(row.reviewedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}</MobileRow>}
          {row.rejectionReason && <MobileNotice tone="warning">Lý do từ chối: {row.rejectionReason}</MobileNotice>}
          {row.status === "Approved" && <MobileNotice tone="info">Đã ghi nhận bậc lương từ {formatDateVi(row.effectiveFrom)}. Bảng lương đã tạo không tự tính lại.</MobileNotice>}
          {action === "approve" && row.status === "Pending" && <MobileNotice tone="warning">Duyệt mức {requestRate(row.proposedBaseSalaryPerHour, row.proposedSalaryType)} cho {row.employeeName}, áp dụng từ {formatDateVi(row.effectiveFrom)}?</MobileNotice>}
          {action === "reject" && row.status === "Pending" && <MobileField label="Lý do từ chối" required><textarea aria-label="Lý do từ chối" maxLength={2000} value={reason} onChange={e => setReason(e.target.value)} className="w-full rounded-lg border border-blue-gray-200 px-3 py-2 text-sm" rows={3} /></MobileField>}
        </>}
      </div>
      <div className="p-4 border-t flex flex-wrap justify-end gap-2">
        <Button size="sm" variant="outlined" disabled={busy} onClick={onClose}>Đóng</Button>
        {isAdmin && row?.status === "Pending" && (action ? <><Button size="sm" variant="text" disabled={busy} onClick={() => setAction("")}>Hủy</Button><Button size="sm" disabled={busy || (action === "reject" && !reason.trim())} onClick={review}>{busy ? "Đang xử lý..." : action === "approve" ? "Xác nhận duyệt" : "Xác nhận từ chối"}</Button></> : <><Button size="sm" variant="outlined" onClick={() => setAction("reject")}>Từ chối</Button><Button size="sm" onClick={() => setAction("approve")}>Duyệt</Button></>)}
      </div>
    </div>
  </div>;
}
