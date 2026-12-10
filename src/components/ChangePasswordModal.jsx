import { useEffect, useState } from "react";
import { Button, Typography } from "@material-tailwind/react";
import { XMarkIcon, EyeIcon, EyeSlashIcon } from "@heroicons/react/24/outline";
import api from "@/api";

function PasswordInput({ label, value, onChange, placeholder, autoComplete, required }) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <label className="block text-xs font-semibold text-blue-gray-700 mb-1">
        {label}{required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={onChange}
          placeholder={placeholder}
          autoComplete={autoComplete}
          className="w-full rounded-lg border border-blue-gray-200 px-3 py-2 pr-9 text-sm focus:border-blue-500 focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setShow((v) => !v)}
          tabIndex={-1}
          aria-label={show ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-blue-gray-400 hover:text-blue-gray-600"
        >
          {show ? <EyeSlashIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

/**
 * Modal đổi mật khẩu:
 * - employee == null: người dùng (Admin / Manager / Employee) tự đổi mật khẩu của mình.
 * - employee != null: Admin đặt lại mật khẩu cho nhân viên / quản lý.
 */
export default function ChangePasswordModal({ open, onClose, employee = null, onSuccess }) {
  const isAdminReset = Boolean(employee?.id);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    if (!open) return;
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setError("");
    setSuccessMsg("");
  }, [open, employee?.id]);

  if (!open) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccessMsg("");

    if (!isAdminReset && !currentPassword) {
      setError("Vui lòng nhập mật khẩu hiện tại.");
      return;
    }
    if (!newPassword || newPassword.length < 6) {
      setError("Mật khẩu mới phải có ít nhất 6 ký tự.");
      return;
    }
    if (!isAdminReset && newPassword === currentPassword) {
      setError("Mật khẩu mới phải khác mật khẩu hiện tại.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Xác nhận mật khẩu mới không khớp.");
      return;
    }

    setSaving(true);
    try {
      if (isAdminReset) {
        const res = await api.post(`/employees/${employee.id}/reset-password`, { newPassword });
        setSuccessMsg(res.data?.message || `Đã đặt lại mật khẩu cho ${employee.fullName}.`);
      } else {
        const res = await api.post("/auth/change-password", { currentPassword, newPassword });
        const payload = res.data?.data;
        if (payload?.accessToken && payload?.refreshToken) {
          localStorage.setItem("wf_access_token", payload.accessToken);
          localStorage.setItem("wf_refresh_token", payload.refreshToken);
        }
        setSuccessMsg(res.data?.message || "Đổi mật khẩu thành công.");
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      onSuccess?.();
    } catch (err) {
      setError(err?.response?.data?.message || "Không thể đổi mật khẩu.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[230] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <button type="button" className="absolute inset-0 bg-black/50" onClick={onClose} aria-label="Đóng" />
      <div className="relative bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-3 p-4 border-b border-blue-gray-100">
          <div>
            <Typography variant="h6" color="blue-gray">
              {isAdminReset ? "Đặt lại mật khẩu tài khoản" : "Đổi mật khẩu"}
            </Typography>
            <Typography variant="small" color="gray" className="mt-0.5 text-xs">
              {isAdminReset
                ? `${employee.fullName} (${employee.username || employee.employeeCode})`
                : "Nhập mật khẩu hiện tại và mật khẩu mới (tối thiểu 6 ký tự)."}
            </Typography>
          </div>
          <button type="button" onClick={onClose} className="p-1 rounded-lg hover:bg-blue-gray-50">
            <XMarkIcon className="w-5 h-5 text-blue-gray-500" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="rounded-lg border border-green-200 bg-green-50 px-3 py-2 text-xs text-green-800">
              {successMsg}
            </div>
          )}

          {!isAdminReset && (
            <PasswordInput
              label="Mật khẩu hiện tại"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Nhập mật khẩu hiện tại"
              autoComplete="current-password"
              required
            />
          )}

          <PasswordInput
            label="Mật khẩu mới"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Ít nhất 6 ký tự"
            autoComplete="new-password"
            required
          />

          <PasswordInput
            label="Xác nhận mật khẩu mới"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Nhập lại mật khẩu mới"
            autoComplete="new-password"
            required
          />

          <div className="flex items-center justify-end gap-2 pt-2">
            <Button type="button" size="sm" variant="outlined" color="blue-gray" onClick={onClose}>
              Đóng
            </Button>
            <Button type="submit" size="sm" color="blue" disabled={saving}>
              {saving ? "Đang lưu..." : isAdminReset ? "Đặt lại mật khẩu" : "Cập nhật mật khẩu"}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
