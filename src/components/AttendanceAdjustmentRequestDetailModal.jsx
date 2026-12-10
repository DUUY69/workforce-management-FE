import { useEffect, useState } from "react";
import { Button, Chip, Typography } from "@material-tailwind/react";
import api from "@/api";
import { MobileField, MobileNotice, MobileRow } from "@/components/mobile/MobileCard";
import { formatDateVi } from "@/utils/dates";
import { formatHoursMinutes } from "@/utils/formatMoney";
import { TimeInput24, toTime24, isValidTime24 } from "@/utils/time24";

export const ADJUSTMENT_STATUS = {
  Pending: "Chờ duyệt",
  Approved: "Đã duyệt",
  Rejected: "Đã từ chối",
};

export const ADJUSTMENT_TYPE = {
  ManualRecord: "Chấm hộ",
  EditTime: "Sửa giờ",
};

const statusColor = {
  Pending: "amber",
  Approved: "green",
  Rejected: "red",
};

export default function AttendanceAdjustmentRequestDetailModal({ id, isAdmin, onClose, onReviewed }) {
  const [row, setRow] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [action, setAction] = useState("");
  const [checkIn, setCheckIn] = useState("");
  const [checkOut, setCheckOut] = useState("");
  const [reviewNote, setReviewNote] = useState("");

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setRow(null);
    setError("");
    setAction("");
    setReviewNote("");
    api
      .get(`/attendance-adjustment-requests/${id}`, { signal: controller.signal })
      .then((r) => {
        const d = r.data.data;
        setRow(d);
        setCheckIn(toTime24(d?.proposedCheckIn || ""));
        setCheckOut(toTime24(d?.proposedCheckOut || ""));
      })
      .catch((e) => {
        if (!controller.signal.aborted) {
          setError(e?.response?.data?.message || "Không tải được giải trình chấm công.");
        }
      });
    return () => controller.abort();
  }, [id]);

  const submitReview = async () => {
    if (action === "reject" && !reviewNote.trim()) {
      setError("Vui lòng nhập lý do từ chối.");
      return;
    }
    if (action === "approve") {
      if (!isValidTime24(checkIn) || !isValidTime24(checkOut)) {
        setError("Giờ duyệt không hợp lệ. Gõ 0600 hoặc 06:00 (24h).");
        return;
      }
      if (toTime24(checkOut) <= toTime24(checkIn)) {
        setError("Giờ ra phải sau giờ vào.");
        return;
      }
    }

    setBusy(true);
    setError("");
    try {
      const payload =
        action === "approve"
          ? {
              checkIn: toTime24(checkIn),
              checkOut: toTime24(checkOut),
              reviewNote: reviewNote.trim() || undefined,
            }
          : { reviewNote: reviewNote.trim() };

      const res = await api.post(`/attendance-adjustment-requests/${id}/${action}`, payload);
      setRow(res.data.data);
      setAction("");
      onReviewed?.();
    } catch (e) {
      setError(e?.response?.data?.message || "Không xử lý được giải trình.");
      if (e?.response?.status === 409) {
        try {
          const res = await api.get(`/attendance-adjustment-requests/${id}`);
          setRow(res.data.data);
          onReviewed?.();
        } catch (refreshError) {
          setError(refreshError?.response?.data?.message || "Không tải lại được giải trình.");
        }
      }
    } finally {
      setBusy(false);
    }
  };

  if (!id) return null;

  const inputCls =
    "w-full max-w-[5.5rem] rounded-lg border-2 border-green-400 bg-white px-2 py-1.5 text-sm font-mono text-center focus:outline-none focus:ring-2 focus:ring-green-500/40";

  return (
    <div
      className="fixed inset-0 z-[10000] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      onClick={() => {
        if (!busy) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Chi tiết giải trình chấm công"
        className="bg-white w-full sm:max-w-xl max-h-[92vh] rounded-t-2xl sm:rounded-xl shadow-xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-4 border-b flex items-start justify-between gap-2">
          <div>
            <Typography variant="h6" color="blue-gray">
              Chi tiết giải trình chấm công
            </Typography>
            {row && (
              <p className="text-sm text-blue-gray-600 mt-0.5">
                {row.employeeName} · {row.employeeCode} · {formatDateVi(row.workDate)}
              </p>
            )}
          </div>
          {row && (
            <Chip
              size="sm"
              className="normal-case w-fit"
              color={statusColor[row.status] || "gray"}
              value={ADJUSTMENT_STATUS[row.status] || row.status}
            />
          )}
        </div>

        <div className="p-4 overflow-y-auto space-y-3">
          {error && <MobileNotice onDismiss={() => setError("")}>{error}</MobileNotice>}
          {!row && !error && <p className="text-sm text-gray-500 py-4 text-center">Đang tải...</p>}
          {row && (
            <>
              <MobileRow label="Loại giải trình">
                <span className="font-semibold text-blue-gray-900">
                  {ADJUSTMENT_TYPE[row.requestType] || row.requestType}
                </span>
              </MobileRow>
              <MobileRow label="Cửa hàng">{row.storeName}</MobileRow>
              <MobileRow label="Ngày làm">{formatDateVi(row.workDate)}</MobileRow>
              {row.scheduledStart && row.scheduledEnd && (
                <MobileRow label="Ca đăng ký">
                  <span className="font-mono">
                    {row.scheduledStart}–{row.scheduledEnd}
                  </span>
                </MobileRow>
              )}
              {(row.actualCheckIn || row.actualCheckOut) && (
                <MobileRow label="NV bấm thực tế">
                  <span className="font-mono text-amber-900">
                    {row.actualCheckIn || "—"}–{row.actualCheckOut || "—"}
                  </span>
                </MobileRow>
              )}
              {(row.originalCheckIn || row.originalCheckOut) && (
                <MobileRow label="Giờ cũ trên hệ thống">
                  <span className="font-mono">
                    {row.originalCheckIn || "—"}–{row.originalCheckOut || "—"}
                  </span>
                </MobileRow>
              )}
              <MobileRow label="Giờ QL đề xuất">
                <span className="font-mono font-semibold text-blue-800">
                  {row.proposedCheckIn}–{row.proposedCheckOut} ({formatHoursMinutes(row.proposedHours)})
                </span>
              </MobileRow>
              {row.approvedCheckIn && row.approvedCheckOut && (
                <MobileRow label="Giờ Admin duyệt">
                  <span className="font-mono font-semibold text-green-700">
                    {row.approvedCheckIn}–{row.approvedCheckOut} ({formatHoursMinutes(row.approvedHours)})
                  </span>
                </MobileRow>
              )}
              <MobileRow label="Người gửi">{row.requestedByName}</MobileRow>
              <MobileRow label="Thời điểm gửi">
                {new Date(row.requestedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}
              </MobileRow>
              <MobileField label="Lý do giải trình">
                <p className="text-sm whitespace-pre-wrap break-words text-blue-gray-900 bg-blue-gray-50/70 rounded-lg px-3 py-2">
                  {row.reason}
                </p>
              </MobileField>

              {row.reviewedByName && (
                <MobileRow label="Người duyệt">
                  {row.reviewedByName} ·{" "}
                  {row.reviewedAt
                    ? new Date(row.reviewedAt).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })
                    : ""}
                </MobileRow>
              )}
              {row.reviewNote && (
                <MobileNotice tone={row.status === "Rejected" ? "warning" : "info"}>
                  Ghi chú Admin: {row.reviewNote}
                </MobileNotice>
              )}
              {row.status === "Approved" && (
                <MobileNotice tone="info">
                  Đã cập nhật trực tiếp vào bảng chấm công (Đã xác nhận). Nếu đã tạo bảng lương kỳ này, vui lòng tạo lại bảng lương để đồng bộ.
                </MobileNotice>
              )}

              {isAdmin && action === "approve" && row.status === "Pending" && (
                <div className="rounded-xl border border-green-300 bg-green-50/70 p-3 space-y-3">
                  <p className="text-xs font-semibold text-green-900">
                    Xác nhận giờ duyệt (Admin có thể chỉnh lại trước khi duyệt)
                  </p>
                  <div className="flex items-center gap-3 flex-wrap">
                    <label className="text-xs font-medium text-blue-gray-700 flex items-center gap-2">
                      Vào
                      <TimeInput24 value={checkIn} onChange={setCheckIn} className={inputCls} />
                    </label>
                    <label className="text-xs font-medium text-blue-gray-700 flex items-center gap-2">
                      Ra
                      <TimeInput24 value={checkOut} onChange={setCheckOut} className={inputCls} />
                    </label>
                  </div>
                  <label className="block text-xs">
                    <span className="font-medium text-blue-gray-700">Ghi chú Admin (tuỳ chọn)</span>
                    <input
                      type="text"
                      maxLength={2000}
                      value={reviewNote}
                      onChange={(e) => setReviewNote(e.target.value)}
                      placeholder="VD: Đã đối chiếu camera..."
                      className="mt-1 w-full rounded-lg border border-blue-gray-200 bg-white px-3 py-1.5 text-sm"
                    />
                  </label>
                </div>
              )}

              {isAdmin && action === "reject" && row.status === "Pending" && (
                <MobileField label="Lý do từ chối" required>
                  <textarea
                    aria-label="Lý do từ chối"
                    maxLength={2000}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder="Nhập lý do từ chối giải trình..."
                    className="w-full rounded-lg border border-blue-gray-200 px-3 py-2 text-sm"
                    rows={3}
                  />
                </MobileField>
              )}
            </>
          )}
        </div>

        <div className="p-4 border-t flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="outlined" disabled={busy} onClick={onClose}>
            Đóng
          </Button>
          {isAdmin &&
            row?.status === "Pending" &&
            (action ? (
              <>
                <Button size="sm" variant="text" disabled={busy} onClick={() => { setAction(""); setError(""); }}>
                  Hủy
                </Button>
                <Button
                  size="sm"
                  color={action === "approve" ? "green" : "red"}
                  disabled={busy || (action === "reject" && !reviewNote.trim())}
                  onClick={submitReview}
                >
                  {busy
                    ? "Đang xử lý..."
                    : action === "approve"
                    ? "Xác nhận duyệt"
                    : "Xác nhận từ chối"}
                </Button>
              </>
            ) : (
              <>
                <Button size="sm" variant="outlined" color="red" onClick={() => { setAction("reject"); setReviewNote(""); }}>
                  Từ chối
                </Button>
                <Button size="sm" color="green" onClick={() => { setAction("approve"); setReviewNote(""); }}>
                  Duyệt
                </Button>
              </>
            ))}
        </div>
      </div>
    </div>
  );
}
