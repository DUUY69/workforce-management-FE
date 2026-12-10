import { MobileNotice as SalaryNotice } from "@/components/mobile/MobileCard";
import SalaryChangeRequestList from "./SalaryChangeRequestList";
import { useEffect, useState, useMemo } from "react";
import { Typography, Button, Chip } from "@material-tailwind/react";
import { XMarkIcon, MagnifyingGlassIcon, CheckIcon, BuildingStorefrontIcon } from "@heroicons/react/24/solid";
import api from "@/api";
import { useAuth } from "@/context/AuthContext";
import { MobileField, MobileTextInput, MobileSelect } from "@/components/mobile/MobileCard";
import { formatHourlyRate, formatMoney, getHourlyRate, toBankAccountHolderName, formatAmountInput, formatAmount, numberFromAmountInput } from "@/utils/formatMoney";
import {
  formatDateVi,
  formatTenureVi,
  fromMonthInputValue,
  getFirstDayOfCurrentMonthISO,
  getFirstDayOfNextMonthISO,
  toMonthInputValue,
} from "@/utils/dates";
import { EDUCATION_LEVEL_OPTIONS, educationLevelLabel } from "@/utils/employeeHelpers";
import VietnamAddressPicker from "@/components/VietnamAddressPicker";
import ChangePasswordModal from "@/components/ChangePasswordModal";

const STATUS_LABELS = { Draft: "Nháp", Approved: "Đã duyệt", Paid: "Đã trả" };
const STATUS_COLORS = { Draft: "gray", Approved: "blue", Paid: "green" };

function roleBadge(role) {
  if (role === "Admin") return "Admin";
  if (role === "Manager") return "Quản lý";
  return "Hệ thống";
}

export default function EmployeeDetailModal({ open, employee, stores = [], canEdit, onClose, onSaved }) {
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === "Admin";
  const [tab, setTab] = useState("info");
  const [resetPwOpen, setResetPwOpen] = useState(false);

  // ── Info state ────────────────────────────────────────────────────────────
  const [bankForm, setBankForm] = useState({ bankAccountNo: "", bankName: "", bankAccountName: "" });
  const [bankSaving, setBankSaving] = useState(false);
  const [infoForm, setInfoForm] = useState({ educationLevel: "", address: "" });
  const [assignmentForm, setAssignmentForm] = useState({ role: "Employee", primaryStoreId: "", storeIds: [] });
  const [managedStoreIds, setManagedStoreIds] = useState([]);
  const [managedStoresLoading, setManagedStoresLoading] = useState(false);
  const [managedStoreQuery, setManagedStoreQuery] = useState("");
  const [managedStoreFilter, setManagedStoreFilter] = useState("all"); // all | selected
  const [infoSaving, setInfoSaving] = useState(false);

  // ── Experience state ──────────────────────────────────────────────────────
  const [experiences, setExperiences] = useState([]);
  const [expLoading, setExpLoading] = useState(false);
  const [showExpForm, setShowExpForm] = useState(false);
  const [expEditId, setExpEditId] = useState(null);
  const [expForm, setExpForm] = useState({
    companyName: "", position: "", startDate: "", endDate: "", isCurrent: false, description: ""
  });

  // ── Salary state ──────────────────────────────────────────────────────────
  const [history, setHistory] = useState([]);
  const [payrollSummary, setPayrollSummary] = useState([]);
  const [salaryGrades, setSalaryGrades] = useState([]);
  const [salaryLoading, setSalaryLoading] = useState(false);
  const [salarySaving, setSalarySaving] = useState(false);
  const [salaryMessage, setSalaryMessage] = useState("");
  const [salaryError, setSalaryError] = useState("");
  const [requestRefresh, setRequestRefresh] = useState(0);
  const [pendingSalary, setPendingSalary] = useState(true);
  const [hasInitialSalaryRequest, setHasInitialSalaryRequest] = useState(false);
  const [clientRequestId, setClientRequestId] = useState(() => crypto.randomUUID());
  useEffect(() => { setSalaryError(""); setSalaryMessage(""); setPendingSalary(true); setClientRequestId(crypto.randomUUID()); }, [open, employee?.id]);
  const emptySalaryForm = () => ({
    editId: null,
    salaryGradeId: "",
    baseSalaryPerHour: "",
    salaryType: "Monthly",
    note: "",
    effectiveFrom: isAdmin ? getFirstDayOfCurrentMonthISO() : getFirstDayOfNextMonthISO(),
  });
  const [salaryForm, setSalaryForm] = useState(() => emptySalaryForm());

  const [insurance, setInsurance] = useState({
    mode: "None", insuranceRateId: "", insuranceRateCode: "", insuranceRateLabel: "",
    monthlyPremium: "", bhxhNumber: "", note: "",
  });
  const [insuranceRates, setInsuranceRates] = useState([]);
  const [insuranceExpenses, setInsuranceExpenses] = useState([]);
  const [insuranceLoading, setInsuranceLoading] = useState(false);
  const [insuranceSaving, setInsuranceSaving] = useState(false);
  const [expenseForm, setExpenseForm] = useState({ year: new Date().getFullYear(), month: new Date().getMonth() + 1, amount: "", note: "" });

  const selectedGrade = useMemo(
    () => salaryGrades.find((g) => String(g.id) === String(salaryForm.salaryGradeId)) || null,
    [salaryGrades, salaryForm.salaryGradeId]
  );

  const selectedInsRate = useMemo(
    () => insuranceRates.find((r) => String(r.id) === String(insurance.insuranceRateId)) || null,
    [insuranceRates, insurance.insuranceRateId]
  );

  const employeeId = employee?.id;
  useEffect(() => { if (open) setTab("info"); }, [open, employeeId]);

  useEffect(() => {
    if (!open || !employee) return;
    setBankForm({
      bankAccountNo: employee.bankAccountNo || "",
      bankName: employee.bankName || "",
      bankAccountName: toBankAccountHolderName(employee.bankAccountName || employee.fullName || ""),
    });
    setInfoForm({
      educationLevel: employee.educationLevel || "",
      address: employee.address || "",
    });
    setAssignmentForm({
      role: employee.role || "Employee",
      primaryStoreId: employee.primaryStoreId ? String(employee.primaryStoreId) : "",
      storeIds: employee.primaryStoreId ? [String(employee.primaryStoreId)] : [],
    });
    setManagedStoreQuery("");
    setManagedStoreFilter("all");
    setSalaryForm({
      ...emptySalaryForm(),
      baseSalaryPerHour: String(getHourlyRate(employee.currentSalary) ?? ""),
      salaryType: employee.currentSalary?.salaryType || "Monthly",
    });
  }, [open, employee, isAdmin]);

  useEffect(() => {
    if (!open || !isAdmin || !employeeId) {
      setManagedStoreIds([]);
      setManagedStoresLoading(false);
      return;
    }
    if (employee?.role !== "Manager") {
      setManagedStoreIds([]);
      setManagedStoresLoading(false);
      return;
    }
    let cancelled = false;
    setManagedStoresLoading(true);
    api.get(`/stores/managers/${employeeId}/stores`)
      .then((res) => {
        if (!cancelled) {
          const ids = res?.data?.data?.storeIds;
          setManagedStoreIds(Array.isArray(ids) ? ids.map(Number) : []);
        }
      })
      .catch(() => {
        if (!cancelled) setManagedStoreIds([]);
      })
      .finally(() => {
        if (!cancelled) setManagedStoresLoading(false);
      });
    return () => { cancelled = true; };
  }, [open, isAdmin, employeeId, employee?.role]);

  useEffect(() => {
    if (!open || !employeeId || tab !== "insurance") return;
    const load = async () => {
      setInsuranceLoading(true);
      try {
        const [insRes, expRes, ratesRes] = await Promise.all([
          api.get(`/employees/${employeeId}/insurance`),
          api.get(`/employees/${employeeId}/insurance-expenses?year=${new Date().getFullYear()}`),
          api.get("/config/insurance-rates?activeOnly=true"),
        ]);
        const ins = insRes.data.data || {};
        setInsuranceRates(ratesRes.data.data || []);
        setInsurance({
          mode: ins.mode || "None",
          insuranceRateId: ins.insuranceRateId ? String(ins.insuranceRateId) : "",
          insuranceRateCode: ins.insuranceRateCode || "",
          insuranceRateLabel: ins.insuranceRateLabel || "",
          monthlyPremium: ins.monthlyPremium ? String(ins.monthlyPremium) : "",
          bhxhNumber: ins.bhxhNumber || "",
          note: ins.note || "",
        });
        setInsuranceExpenses(expRes.data.data || []);
      } catch {
        setInsurance({ mode: "None", monthlyPremium: "", bhxhNumber: "", note: "" });
        setInsuranceExpenses([]);
      } finally { setInsuranceLoading(false); }
    };
    load();
  }, [open, employeeId, tab]);

  useEffect(() => {
    if (!open || !employeeId || (tab !== "salary" && tab !== "income")) return;
    const load = async () => {
      setSalaryLoading(true);
      try {
        const [histRes, gradeRes, payrollRes] = await Promise.all([
          api.get(`/employees/${employeeId}/salary-history`),
          canEdit ? api.get("/config/salary-grades") : api.get("/config/salary-grades?activeOnly=true"),
          api.get(`/employees/${employeeId}/payroll-summary`),
        ]);
        setHistory(histRes.data.data || []);
        setSalaryGrades(gradeRes?.data?.data?.filter((g) => g.isActive) || []);
        setPayrollSummary(payrollRes.data.data || []);
      } catch {
        setHistory([]); setSalaryGrades([]); setPayrollSummary([]);
      } finally { setSalaryLoading(false); }
    };
    load();
  }, [open, employeeId, tab, canEdit, requestRefresh]);

  useEffect(() => {
    if (!open || !employeeId || tab !== "experience") return;
    setExpLoading(true);
    setExperiences([]);
    api.get(`/employees/${employeeId}/work-experiences`)
      .then(r => setExperiences(r.data.data || []))
      .catch(() => {})
      .finally(() => setExpLoading(false));
  }, [open, employeeId, tab]);

  const activeStores = useMemo(
    () =>
      stores
        .filter((s) => s.isActive !== false)
        .slice()
        .sort((a, b) => (a.name || "").localeCompare(b.name || "", "vi")),
    [stores]
  );

  const selectedManagedStores = useMemo(
    () => activeStores.filter((s) => managedStoreIds.includes(Number(s.id))),
    [activeStores, managedStoreIds]
  );

  const filteredManagedStores = useMemo(() => {
    const q = managedStoreQuery.trim().toLowerCase();
    return activeStores.filter((s) => {
      if (managedStoreFilter === "selected" && !managedStoreIds.includes(Number(s.id))) {
        return false;
      }
      if (!q) return true;
      return [s.name, s.brand, s.area, s.address]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [activeStores, managedStoreQuery, managedStoreFilter, managedStoreIds]);

  const primaryStoreObj = useMemo(
    () => activeStores.find((s) => String(s.id) === String(assignmentForm.primaryStoreId)) || null,
    [activeStores, assignmentForm.primaryStoreId]
  );

  const primaryStoreInManaged =
    primaryStoreObj != null && managedStoreIds.includes(Number(primaryStoreObj.id));

  if (!open || !employee) return null;

  // ── Handlers ──────────────────────────────────────────────────────────────
  const saveBank = async () => {
    setBankSaving(true);
    try {
      const isOwnProfile =
        currentUser?.employeeId != null && Number(employeeId) === Number(currentUser.employeeId);
      const url = isOwnProfile ? "/employees/me/bank" : `/employees/${employeeId}/bank`;
      await api.patch(url, {
        bankAccountNo: bankForm.bankAccountNo.trim() || null,
        bankName: bankForm.bankName.trim() || null,
        bankAccountName: toBankAccountHolderName(bankForm.bankAccountName) || null,
      });
      onSaved?.();
    } catch (e) { alert(e?.response?.data?.message || "Lỗi lưu ngân hàng"); }
    finally { setBankSaving(false); }
  };

  const toggleManagedStore = (storeId) => {
    const sid = Number(storeId);
    setManagedStoreIds((prev) =>
      prev.includes(sid) ? prev.filter((id) => id !== sid) : [...prev, sid]
    );
  };

  const saveInfo = async () => {
    setInfoSaving(true);
    try {
      if (isAdmin && !assignmentForm.primaryStoreId) {
        alert("Chọn cửa hàng chính trước khi lưu.");
        return;
      }

      const selectedStoreIds = isAdmin && assignmentForm.primaryStoreId
        ? [Number(assignmentForm.primaryStoreId)]
        : (Array.isArray(employee.storeIds) ? employee.storeIds.map(Number) : (employee.primaryStoreId ? [Number(employee.primaryStoreId)] : []));

      const payload = {
        fullName: employee.fullName,
        phone: employee.phone,
        dateOfBirth: employee.dateOfBirth,
        gender: employee.gender,
        nationalId: employee.nationalId,
        emergencyContact: employee.emergencyContact,
        bankAccountNo: employee.bankAccountNo,
        bankName: employee.bankName,
        bankAccountName: employee.bankAccountName,
        role: isAdmin ? assignmentForm.role : employee.role,
        primaryStoreId: isAdmin ? Number(assignmentForm.primaryStoreId) : employee.primaryStoreId,
        storeIds: isAdmin ? selectedStoreIds : employee.storeIds || [],
        address: infoForm.address,
        educationLevel: infoForm.educationLevel || undefined,
      };

      const res = await api.put(`/employees/${employeeId}`, payload);
      let managedMsg = "";
      if (isAdmin && assignmentForm.role === "Manager") {
        const mgrRes = await api.put(`/stores/managers/${employeeId}/stores`, {
          storeIds: managedStoreIds,
        });
        managedMsg = mgrRes?.data?.message || "";
      }

      const warning = res?.data?.data?.warning || res?.data?.warning;
      const baseMsg = warning || res?.data?.message || "Đã lưu thông tin.";
      alert(managedMsg ? `${baseMsg}\n${managedMsg}` : baseMsg);
      onSaved?.();
    } catch (e) { alert(e?.response?.data?.message || "Lỗi lưu thông tin"); }
    finally { setInfoSaving(false); }
  };

  const handleGradeChange = (e) => {
    const gradeId = e.target.value;
    const grade = salaryGrades.find((g) => String(g.id) === gradeId);
    setSalaryForm((f) => ({
      ...f,
      salaryGradeId: gradeId,
      baseSalaryPerHour: grade ? formatAmount(grade.value) : f.baseSalaryPerHour,
      salaryType: grade ? grade.type : f.salaryType,
    }));
  };

  const saveInsurance = async () => {
    setInsuranceSaving(true);
    try {
      await api.put(`/employees/${employeeId}/insurance`, {
        mode: insurance.mode,
        insuranceRateId: insurance.mode === "CompanyProvided" ? Number(insurance.insuranceRateId || 0) : null,
        bhxhNumber: insurance.bhxhNumber,
        note: insurance.note,
      });
      alert("Đã lưu cấu hình bảo hiểm");
    } catch (e) { alert(e?.response?.data?.message || "Lỗi"); }
    finally { setInsuranceSaving(false); }
  };

  const saveExpense = async () => {
    if (!expenseForm.amount) { alert("Nhập số tiền"); return; }
    try {
      await api.post(`/employees/${employeeId}/insurance-expenses`, {
        year: Number(expenseForm.year),
        month: Number(expenseForm.month),
        amount: numberFromAmountInput(expenseForm.amount),
        note: expenseForm.note,
      });
      const expRes = await api.get(`/employees/${employeeId}/insurance-expenses?year=${expenseForm.year}`);
      setInsuranceExpenses(expRes.data.data || []);
      setExpenseForm((f) => ({ ...f, amount: "", note: "" }));
    } catch (e) { alert(e?.response?.data?.message || "Lỗi"); }
  };

  const saveExp = async () => {
    if (!expForm.companyName.trim() || !expForm.position.trim()) {
      alert("Tên công ty và chức danh không được để trống.");
      return;
    }
    if (!expForm.isCurrent && expForm.endDate && expForm.endDate < expForm.startDate) {
      alert("Ngày kết thúc phải sau ngày bắt đầu.");
      return;
    }
    try {
      const payload = {
        companyName: expForm.companyName.trim(),
        position: expForm.position.trim(),
        startDate: expForm.startDate,
        endDate: expForm.isCurrent ? null : (expForm.endDate || null),
        description: expForm.description.trim() || null,
      };
      if (expEditId) {
        await api.put(`/employees/${employeeId}/work-experiences/${expEditId}`, payload);
      } else {
        await api.post(`/employees/${employeeId}/work-experiences`, payload);
      }
      // reload
      const r = await api.get(`/employees/${employeeId}/work-experiences`);
      setExperiences(r.data.data || []);
      setShowExpForm(false);
      setExpEditId(null);
      setExpForm({ companyName: "", position: "", startDate: "", endDate: "", isCurrent: false, description: "" });
    } catch (e) { alert(e?.response?.data?.message || "Lỗi"); }
  };

  const deleteExp = async (expId) => {
    if (!confirm("Xóa bản ghi kinh nghiệm này?")) return;
    try {
      await api.delete(`/employees/${employeeId}/work-experiences/${expId}`);
      setExperiences(prev => prev.filter(e => e.id !== expId));
    } catch (e) { alert(e?.response?.data?.message || "Lỗi"); }
  };

  const startEditSalary = (row) => {
    setSalaryForm({
      editId: row.id,
      salaryGradeId: "__custom__",
      baseSalaryPerHour: row.baseSalaryPerHour != null ? formatAmount(row.baseSalaryPerHour) : "",
      salaryType: row.salaryType || "Hourly",
      note: row.note || "",
      effectiveFrom: row.effectiveFrom?.slice?.(0, 10) || getFirstDayOfCurrentMonthISO(),
    });
  };

  const saveSalary = async () => {
    setSalaryMessage(""); setSalaryError("");
    if (!isAdmin && (!selectedGrade || !salaryForm.note?.trim())) {
      setSalaryError("Chọn bậc lương và nhập lý do đề xuất."); return;
    }
    const amount = selectedGrade
      ? Number(selectedGrade.value)
      : numberFromAmountInput(salaryForm.baseSalaryPerHour);
    if (!amount || amount <= 0) {
      alert("Vui lòng chọn bậc lương hoặc nhập mức lương lớn hơn 0.");
      return;
    }
    const effectiveFrom = isAdmin
      ? (salaryForm.effectiveFrom || getFirstDayOfCurrentMonthISO())
      : (salaryForm.effectiveFrom || getFirstDayOfNextMonthISO());
    if (isAdmin && (!effectiveFrom || !/^\d{4}-\d{2}-01$/.test(effectiveFrom))) {
      alert("Chọn tháng áp dụng hợp lệ (ngày 1).");
      return;
    }

    const payload = {
      employeeId,
      baseSalaryPerHour: amount,
      salaryType: selectedGrade?.type || salaryForm.salaryType || "Hourly",
      coefficient: 1,
      note: salaryForm.note,
      effectiveFrom,
      salaryGradeId: salaryForm.salaryGradeId && salaryForm.salaryGradeId !== "__custom__"
        ? Number(salaryForm.salaryGradeId)
        : null,
    };

    setSalarySaving(true);
    try {
      const res = !isAdmin
        ? await api.post(`/employees/${employeeId}/salary-change-requests`, { salaryGradeId: selectedGrade.id, effectiveFrom, reason: salaryForm.note.trim(), clientRequestId })
        : salaryForm.editId
        ? await api.put(`/employees/${employeeId}/salary-coefficients/${salaryForm.editId}`, payload)
        : await api.post(`/employees/${employeeId}/salary-coefficients`, payload);
      onSaved?.();
      const [histRes, payrollRes] = await Promise.all([
        api.get(`/employees/${employeeId}/salary-history`),
        api.get(`/employees/${employeeId}/payroll-summary`),
      ]);
      setHistory(histRes.data.data || []);
      setPayrollSummary(payrollRes.data.data || []);
      setSalaryForm(emptySalaryForm());
      setSalaryMessage(res?.data?.message || "Đã lưu bậc lương.");
      setClientRequestId(crypto.randomUUID()); setRequestRefresh(k => k + 1);
    } catch (e) {
      setSalaryError(e?.response?.data?.message || "Lỗi lưu lương");
      setRequestRefresh(k => k + 1);
    } finally { setSalarySaving(false); }
  };

  // Totals
  const totalHours = payrollSummary.reduce((s, r) => s + Number(r.workedHours), 0);
  const totalNet = payrollSummary.reduce((s, r) => s + Number(r.netSalary), 0);

  const TABS = [
    { id: "info", label: "Thông tin" },
    { id: "insurance", label: "Bảo hiểm" },
    { id: "income", label: "Thu nhập" },
    { id: "salary", label: "Bậc lương" },
    { id: "experience", label: "Kinh nghiệm" },
  ];

  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <button type="button" className="absolute inset-0 bg-black/50" onClick={onClose} />
      <div className="relative bg-white w-full sm:max-w-2xl max-h-[92vh] rounded-t-2xl sm:rounded-xl shadow-xl flex flex-col">

        {/* Header */}
        <div className="flex items-start justify-between gap-3 p-4 border-b border-blue-gray-100">
          <div>
            <Typography variant="h6" color="blue-gray">Chi tiết nhân viên</Typography>
            <Typography variant="small" color="gray" className="mt-0.5">
              {employee.fullName} · {employee.employeeCode}
            </Typography>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-blue-gray-50">
            <XMarkIcon className="w-5 h-5 text-blue-gray-500" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-blue-gray-100 px-4 pt-2 gap-5">
          {TABS.map((t) => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={`pb-2 text-sm font-medium border-b-2 transition-colors ${tab === t.id
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-blue-gray-500 hover:text-blue-gray-700"}`}>
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">

          {/* ── Tab: Thông tin ────────────────────────────────────────────── */}
          {tab === "info" && (
            <div className="space-y-4">
              {/* General info */}
              <div className="rounded-xl border border-blue-gray-100 overflow-hidden">
                <div className="bg-blue-gray-50 px-4 py-2 text-xs font-semibold text-blue-gray-600 uppercase tracking-wide">Thông tin chung</div>
                <div className="divide-y divide-blue-gray-50">
                  {[
                    ["Họ tên", employee.fullName],
                    ["Mã NV", employee.employeeCode],
                    ["Username", employee.username],
                    ["Email", employee.email],
                    ["SĐT", employee.phone || "—"],
                    ["Vai trò", employee.role === "Manager" ? "Quản lý" : employee.role === "Admin" ? "Admin" : "Nhân viên"],
                    ["Cửa hàng chính", employee.primaryStoreName || employee.storeNames?.join(", ") || "—"],
                    ...(employee.role === "Manager" && isAdmin
                      ? [[
                          "Phụ trách QL",
                          managedStoresLoading
                            ? "Đang tải..."
                            : (selectedManagedStores.length > 0
                                ? selectedManagedStores.map((s) => s.name).join(", ")
                                : "Chưa phân công"),
                        ]]
                      : []),
                    ["Vào làm", employee.startDate ? formatDateVi(employee.startDate) : "—"],
                    ["Thâm niên", formatTenureVi(employee.startDate)],
                    ["Lương hiện tại", formatHourlyRate(employee.currentSalary)],
                    ["Trình độ", educationLevelLabel(employee.educationLevel)],
                    ["Địa chỉ", employee.address || "—"],
                    ["Trạng thái", employee.isActive ? "Đang làm" : "Đã nghỉ"],
                  ].map(([label, val]) => (
                    <div key={label} className="flex items-center px-4 py-2 gap-3">
                      <span className="text-xs text-blue-gray-500 w-28 shrink-0">{label}</span>
                      <span className="text-sm text-blue-gray-800 font-medium">{val}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Bank info */}
              <div className="rounded-xl border border-blue-gray-100 overflow-hidden">
                <div className="bg-blue-gray-50 px-4 py-2 text-xs font-semibold text-blue-gray-600 uppercase tracking-wide">Tài khoản ngân hàng</div>
                <div className="p-4 space-y-3">
                  {canEdit ? (<>
                    <MobileField label="Tên ngân hàng">
                      <MobileTextInput placeholder="VD: Vietcombank, Techcombank"
                        value={bankForm.bankName}
                        onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })} />
                    </MobileField>
                    <MobileField label="Số tài khoản">
                      <MobileTextInput placeholder="Chỉ nhập số, không dấu cách"
                        value={bankForm.bankAccountNo}
                        onChange={(e) => setBankForm({ ...bankForm, bankAccountNo: e.target.value.replace(/\s/g, "") })} />
                    </MobileField>
                    <MobileField label="Tên chủ TK">
                      <MobileTextInput
                        placeholder="VD: DUONG THANH PHAT (HOA, không dấu)"
                        className="uppercase"
                        value={bankForm.bankAccountName}
                        onChange={(e) => setBankForm({
                          ...bankForm,
                          bankAccountName: toBankAccountHolderName(e.target.value),
                        })}
                        onBlur={(e) => setBankForm({
                          ...bankForm,
                          bankAccountName: toBankAccountHolderName(e.target.value),
                        })}
                      />
                      <p className="text-[11px] text-blue-gray-500 mt-1">Tự chuyển HOA không dấu khi nhập (chuẩn chuyển khoản).</p>
                    </MobileField>
                    <Button size="sm" onClick={saveBank} disabled={bankSaving}>
                      {bankSaving ? "Đang lưu..." : "Lưu ngân hàng"}
                    </Button>
                  </>) : (
                    <div className="text-sm space-y-1 text-blue-gray-700">
                      <p><span className="text-blue-gray-400 mr-2">Ngân hàng:</span>{bankForm.bankName || "—"}</p>
                      <p><span className="text-blue-gray-400 mr-2">STK:</span>{bankForm.bankAccountNo || "—"}</p>
                      <p><span className="text-blue-gray-400 mr-2">Chủ TK:</span>{bankForm.bankAccountName || "—"}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* Edit info */}
              {canEdit && (
                <div className="rounded-xl border border-blue-gray-100 overflow-hidden">
                  <div className="bg-blue-gray-50 px-4 py-2 text-xs font-semibold text-blue-gray-600 uppercase tracking-wide">Cập nhật thông tin cá nhân</div>
                  <div className="p-4 space-y-3">
                    {isAdmin && (
                      <div className="space-y-3.5">
                        <div>
                          <span className="mb-1.5 block text-xs font-medium text-blue-gray-700">Vai trò</span>
                          <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-blue-gray-200 bg-blue-gray-50/70 p-1">
                            {[
                              ["Employee", "Nhân viên"],
                              ["Manager", "Quản lý"],
                              ["Admin", "Admin"],
                            ].map(([val, label]) => {
                              const active = assignmentForm.role === val;
                              return (
                                <button
                                  key={val}
                                  type="button"
                                  aria-pressed={active}
                                  onClick={() => setAssignmentForm({ ...assignmentForm, role: val })}
                                  className={`min-h-[38px] rounded-md px-2.5 py-1.5 text-sm font-medium transition-all active:scale-[0.98] ${
                                    active
                                      ? "bg-blue-gray-900 text-white shadow-sm"
                                      : "text-blue-gray-600 hover:bg-white hover:text-blue-gray-900"
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        {/* Section A: Cửa hàng chính */}
                        <div className="rounded-xl border border-blue-gray-200/80 bg-white p-3.5 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <BuildingStorefrontIcon className="w-4 h-4 text-blue-gray-500" />
                              <span className="text-xs font-semibold uppercase tracking-wide text-blue-gray-700">
                                Cửa hàng chính
                              </span>
                            </div>
                            <span className="rounded-full bg-blue-gray-50 border border-blue-gray-200 px-2 py-0.5 text-[11px] font-medium text-blue-gray-600">
                              Tính lương · Chọn 1
                            </span>
                          </div>
                          <MobileSelect
                            value={assignmentForm.primaryStoreId}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAssignmentForm({
                                ...assignmentForm,
                                primaryStoreId: val,
                                storeIds: val ? [val] : [],
                              });
                            }}
                          >
                            <option value="">-- Chọn cửa hàng chính --</option>
                            {activeStores.map((s) => (
                              <option key={s.id} value={s.id}>{s.name}</option>
                            ))}
                          </MobileSelect>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11px] text-blue-gray-500">
                              Đổi từ CH cũ sang CH mới áp dụng từ ngày 1 tháng sau.
                            </p>
                            {assignmentForm.role === "Manager" && primaryStoreObj && !primaryStoreInManaged && (
                              <button
                                type="button"
                                onClick={() => toggleManagedStore(primaryStoreObj.id)}
                                className="text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline"
                              >
                                + Thêm vào CH phụ trách
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Section B: Cửa hàng quản lý phụ trách */}
                        {assignmentForm.role === "Manager" && (
                          <div className="rounded-xl border border-blue-200/80 bg-blue-50/30 p-3.5 space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-semibold uppercase tracking-wide text-blue-gray-800">
                                  Cửa hàng quản lý phụ trách
                                </span>
                                <span className="rounded-full bg-green-50 border border-green-200 px-2 py-0.5 text-[11px] font-medium text-green-700">
                                  Áp dụng ngay
                                </span>
                              </div>
                              <div className="flex items-center gap-2.5">
                                <span className="text-xs font-semibold text-blue-700">
                                  {managedStoreIds.length} đã chọn
                                </span>
                                {managedStoreIds.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setManagedStoreIds([])}
                                    className="text-xs text-red-500 hover:underline"
                                  >
                                    Bỏ chọn hết
                                  </button>
                                )}
                              </div>
                            </div>

                            {selectedManagedStores.length > 0 ? (
                              <div className="flex flex-wrap gap-1.5">
                                {selectedManagedStores.map((s) => {
                                  const isPrimary = String(s.id) === String(assignmentForm.primaryStoreId);
                                  return (
                                    <span
                                      key={s.id}
                                      className="inline-flex items-center gap-1.5 rounded-full border border-blue-200 bg-white pl-2.5 pr-1.5 py-1 text-xs font-medium text-blue-900 shadow-sm"
                                    >
                                      <span>{s.name}</span>
                                      {isPrimary && (
                                        <span className="rounded bg-blue-100 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                                          CH chính
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => toggleManagedStore(s.id)}
                                        aria-label={`Bỏ ${s.name}`}
                                        className="rounded-full p-0.5 text-blue-400 hover:bg-blue-50 hover:text-blue-700"
                                      >
                                        <XMarkIcon className="w-3.5 h-3.5" />
                                      </button>
                                    </span>
                                  );
                                })}
                              </div>
                            ) : !managedStoresLoading ? (
                              <p className="text-xs text-blue-gray-500">
                                Chưa chọn cửa hàng phụ trách nào — tick chọn bên dưới.
                              </p>
                            ) : null}

                            <div className="flex flex-col sm:flex-row gap-2">
                              <div className="relative flex-1">
                                <MagnifyingGlassIcon className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-blue-gray-400" />
                                <input
                                  type="text"
                                  value={managedStoreQuery}
                                  onChange={(e) => setManagedStoreQuery(e.target.value)}
                                  placeholder="Tìm nhanh cửa hàng theo tên, thương hiệu, khu vực..."
                                  className="w-full rounded-lg border border-blue-gray-200 bg-white py-2 pl-8 pr-8 text-sm text-blue-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                                />
                                {managedStoreQuery && (
                                  <button
                                    type="button"
                                    onClick={() => setManagedStoreQuery("")}
                                    aria-label="Xóa tìm kiếm"
                                    className="absolute right-2 top-2 rounded p-0.5 text-blue-gray-400 hover:text-blue-gray-700"
                                  >
                                    <XMarkIcon className="w-4 h-4" />
                                  </button>
                                )}
                              </div>
                              <div className="shrink-0 inline-flex rounded-lg border border-blue-gray-200 bg-white p-0.5">
                                {[
                                  ["all", `Tất cả (${activeStores.length})`],
                                  ["selected", `Đã chọn (${selectedManagedStores.length})`],
                                ].map(([val, label]) => {
                                  const active = managedStoreFilter === val;
                                  return (
                                    <button
                                      key={val}
                                      type="button"
                                      onClick={() => setManagedStoreFilter(val)}
                                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                        active
                                          ? "bg-blue-600 text-white"
                                          : "text-blue-gray-600 hover:bg-blue-gray-50"
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="rounded-lg border border-blue-gray-200 bg-white overflow-hidden">
                              {managedStoresLoading ? (
                                <p className="py-6 text-center text-xs text-blue-gray-400">
                                  Đang tải danh sách cửa hàng phụ trách...
                                </p>
                              ) : filteredManagedStores.length === 0 ? (
                                <p className="py-6 text-center text-xs text-blue-gray-400">
                                  {managedStoreFilter === "selected"
                                    ? "Chưa có cửa hàng nào được chọn."
                                    : "Không tìm thấy cửa hàng phù hợp."}
                                </p>
                              ) : (
                                <div className="max-h-60 overflow-y-auto divide-y divide-blue-gray-50">
                                  {filteredManagedStores.map((s) => {
                                    const checked = managedStoreIds.includes(Number(s.id));
                                    const isPrimary = String(s.id) === String(assignmentForm.primaryStoreId);
                                    const meta = [s.brand, s.area].filter(Boolean).join(" · ");
                                    return (
                                      <div
                                        key={s.id}
                                        className={`group flex items-center justify-between gap-3 px-3 py-2.5 min-h-[44px] transition-colors ${
                                          checked ? "bg-blue-50/70" : "hover:bg-blue-gray-50/70"
                                        }`}
                                      >
                                        <label className="flex flex-1 min-w-0 items-center gap-2.5 cursor-pointer">
                                          <input
                                            type="checkbox"
                                            className="sr-only"
                                            checked={checked}
                                            onChange={() => toggleManagedStore(s.id)}
                                          />
                                          <span
                                            className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                                              checked
                                                ? "border-blue-600 bg-blue-600 text-white"
                                                : "border-blue-gray-300 bg-white group-hover:border-blue-400"
                                            }`}
                                          >
                                            {checked && <CheckIcon className="w-3 h-3" />}
                                          </span>
                                          <span className="min-w-0 flex-1">
                                            <span
                                              className={`block truncate text-sm ${
                                                checked ? "font-semibold text-blue-gray-900" : "font-medium text-blue-gray-800"
                                              }`}
                                            >
                                              {s.name}
                                            </span>
                                            {meta && (
                                              <span className="block truncate text-[11px] text-blue-gray-500">
                                                {meta}
                                              </span>
                                            )}
                                          </span>
                                        </label>
                                        <div className="shrink-0 flex items-center gap-1.5">
                                          {isPrimary ? (
                                            <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[11px] font-semibold text-blue-800">
                                              CH chính
                                            </span>
                                          ) : (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                setAssignmentForm((prev) => ({
                                                  ...prev,
                                                  primaryStoreId: String(s.id),
                                                  storeIds: [String(s.id)],
                                                }))
                                              }
                                              className="rounded-md border border-blue-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-blue-gray-600 hover:border-blue-300 hover:text-blue-700 transition-colors"
                                            >
                                              Đặt CH chính
                                            </button>
                                          )}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              )}
                            </div>

                            <p className="text-[11px] text-blue-gray-500">
                              1 quản lý có thể phụ trách nhiều cửa hàng và 1 cửa hàng có thể có nhiều quản lý.
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                    <MobileField label="Trình độ">
                      <MobileSelect value={infoForm.educationLevel} onChange={(e) => setInfoForm({ ...infoForm, educationLevel: e.target.value })}>
                        <option value="">-- Chọn trình độ --</option>
                        {EDUCATION_LEVEL_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>{opt.label}</option>
                        ))}
                      </MobileSelect>
                    </MobileField>
                    <MobileField label="Địa chỉ">
                      <VietnamAddressPicker
                        initialAddress={employee.address}
                        onChange={(addr) => setInfoForm({ ...infoForm, address: addr })}
                      />
                    </MobileField>
                    <Button size="sm" onClick={saveInfo} disabled={infoSaving}>
                      {infoSaving ? "Đang lưu..." : "Lưu thông tin"}
                    </Button>
                  </div>
                </div>
              )}

              {isAdmin && (
                <div className="rounded-xl border border-blue-gray-100 overflow-hidden">
                  <div className="bg-blue-gray-50 px-4 py-2 text-xs font-semibold text-blue-gray-600 uppercase tracking-wide">
                    Mật khẩu tài khoản
                  </div>
                  <div className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <Typography variant="small" className="text-blue-gray-600">
                      Admin có thể đặt lại mật khẩu mới cho tài khoản <span className="font-semibold">{employee.username}</span>.
                    </Typography>
                    <Button size="sm" variant="outlined" color="blue" onClick={() => setResetPwOpen(true)}>
                      Đổi mật khẩu tài khoản này
                    </Button>
                  </div>
                  <ChangePasswordModal
                    open={resetPwOpen}
                    onClose={() => setResetPwOpen(false)}
                    employee={employee}
                  />
                </div>
              )}
            </div>
          )}

          {/* ── Tab: Bảo hiểm ─────────────────────────────────────────────── */}
          {tab === "insurance" && (
            <div className="space-y-4">
              {insuranceLoading ? (
                <p className="text-sm text-gray-400 py-8 text-center">Đang tải...</p>
              ) : (
                <>
                  <div className="rounded-xl border border-blue-gray-100 overflow-hidden">
                    <div className="bg-blue-gray-50 px-4 py-2 text-xs font-semibold text-blue-gray-600 uppercase tracking-wide">
                      Hình thức bảo hiểm
                    </div>
                    <div className="p-4 space-y-3">
                      {canEdit ? (
                        <>
                          <MobileField label="Loại BH" required>
                            <MobileSelect value={insurance.mode}
                              onChange={(e) => setInsurance({ ...insurance, mode: e.target.value })}>
                              <option value="None">Không / chưa tham gia</option>
                              <option value="CompanyProvided">Công ty cung cấp (trừ lương)</option>
                              <option value="SelfPaid">NV tự mua (ghi chi phí tự trả)</option>
                            </MobileSelect>
                          </MobileField>
                          {insurance.mode === "CompanyProvided" && (
                            <>
                              <MobileField label="Mức trừ BH" required>
                                <MobileSelect value={insurance.insuranceRateId}
                                  onChange={(e) => {
                                    const rate = insuranceRates.find((r) => String(r.id) === e.target.value);
                                    setInsurance({
                                      ...insurance,
                                      insuranceRateId: e.target.value,
                                      monthlyPremium: rate ? String(rate.amount) : "",
                                    });
                                  }}>
                                  <option value="">— Chọn mức trừ BH —</option>
                                  {insuranceRates.map((r) => (
                                    <option key={r.id} value={r.id}>
                                      {r.code}{r.label ? ` — ${r.label}` : ""} ({Number(r.amount).toLocaleString("en-US")} đ/tháng)
                                    </option>
                                  ))}
                                </MobileSelect>
                              </MobileField>
                              {insuranceRates.length === 0 && (
                                <p className="text-xs text-amber-600">Admin chưa cấu hình mức trừ BH. Vào Cấu hình → Mức trừ BH.</p>
                              )}
                              {selectedInsRate && (
                                <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-sm">
                                  Trừ lương: <span className="font-bold text-emerald-800">{Number(selectedInsRate.amount).toLocaleString("en-US")} đ/tháng</span>
                                </div>
                              )}
                            </>
                          )}
                          <MobileField label="Mã số BHXH">
                            <MobileTextInput value={insurance.bhxhNumber}
                              onChange={(e) => setInsurance({ ...insurance, bhxhNumber: e.target.value })} />
                          </MobileField>
                          <MobileField label="Ghi chú">
                            <MobileTextInput value={insurance.note}
                              onChange={(e) => setInsurance({ ...insurance, note: e.target.value })} />
                          </MobileField>
                          <Button size="sm" onClick={saveInsurance} disabled={insuranceSaving}>
                            {insuranceSaving ? "Đang lưu..." : "Lưu BH"}
                          </Button>
                        </>
                      ) : (
                        <div className="text-sm space-y-1 text-blue-gray-700">
                          <p><span className="text-blue-gray-400 mr-2">Loại:</span>
                            {insurance.mode === "CompanyProvided" ? "Công ty cung cấp" : insurance.mode === "SelfPaid" ? "Tự mua" : "—"}
                          </p>
                          {insurance.mode === "CompanyProvided" && (
                            <p><span className="text-blue-gray-400 mr-2">Mức trừ:</span>
                              {insurance.insuranceRateCode || "—"}
                              {insurance.insuranceRateLabel ? ` (${insurance.insuranceRateLabel})` : ""}
                              {" — "}{Number(insurance.monthlyPremium || 0).toLocaleString("en-US")} đ/tháng
                            </p>
                          )}
                          <p><span className="text-blue-gray-400 mr-2">Mã BHXH:</span>{insurance.bhxhNumber || "—"}</p>
                        </div>
                      )}
                    </div>
                  </div>

                  {(insurance.mode === "SelfPaid" || canEdit) && (
                    <div className="rounded-xl border border-blue-gray-100 overflow-hidden">
                      <div className="bg-blue-gray-50 px-4 py-2 text-xs font-semibold text-blue-gray-600 uppercase tracking-wide">
                        Chi phí BH tự trả (báo cáo thuế)
                      </div>
                      <div className="p-4 space-y-3">
                        {(insurance.mode === "SelfPaid" || canEdit) && (
                          <div className="grid grid-cols-2 gap-2">
                            <MobileField label="Năm">
                              <MobileTextInput type="number" value={expenseForm.year}
                                onChange={(e) => setExpenseForm({ ...expenseForm, year: e.target.value })} />
                            </MobileField>
                            <MobileField label="Tháng">
                              <MobileTextInput type="number" min={1} max={12} value={expenseForm.month}
                                onChange={(e) => setExpenseForm({ ...expenseForm, month: e.target.value })} />
                            </MobileField>
                            <MobileField label="Số tiền" required>
                              <MobileTextInput inputMode="numeric" value={expenseForm.amount}
                                onChange={(e) => setExpenseForm({ ...expenseForm, amount: formatAmountInput(e.target.value) })}
                                placeholder="VD: 1,500,000" />
                            </MobileField>
                            <MobileField label="Ghi chú">
                              <MobileTextInput value={expenseForm.note}
                                onChange={(e) => setExpenseForm({ ...expenseForm, note: e.target.value })} />
                            </MobileField>
                          </div>
                        )}
                        {(insurance.mode === "SelfPaid" || canEdit) && (
                          <Button size="sm" variant="outlined" onClick={saveExpense}>Lưu chi phí tháng</Button>
                        )}
                        {insuranceExpenses.length === 0 ? (
                          <p className="text-xs text-gray-400">Chưa có chi phí tự trả.</p>
                        ) : (
                          <ul className="space-y-1 text-sm">
                            {insuranceExpenses.map((x) => (
                              <li key={x.id} className="flex justify-between border-b border-blue-gray-50 py-1">
                                <span>{x.month}/{x.year}</span>
                                <span className="font-medium">{Number(x.amount).toLocaleString("en-US")} đ</span>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* ── Tab: Thu nhập theo tháng ──────────────────────────────────── */}
          {tab === "income" && (
            <div className="space-y-4">
              {salaryLoading ? (
                <p className="text-sm text-gray-400 py-8 text-center">Đang tải...</p>
              ) : payrollSummary.length === 0 ? (
                <div className="rounded-xl border border-blue-gray-100 p-6 text-center text-sm text-gray-400">
                  Chưa có dữ liệu bảng lương. Cần tính lương ít nhất 1 kỳ.
                </div>
              ) : (<>
                {/* Tổng hợp */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 text-center">
                    <div className="text-2xl font-bold text-blue-700">
                      {totalHours.toLocaleString("en-US", { maximumFractionDigits: 1 })}h
                    </div>
                    <div className="text-xs text-blue-gray-500 mt-1">Tổng giờ làm</div>
                  </div>
                  <div className="rounded-xl bg-green-50 border border-green-200 p-4 text-center">
                    <div className="text-2xl font-bold text-green-700">{formatMoney(totalNet)}</div>
                    <div className="text-xs text-blue-gray-500 mt-1">Tổng thực nhận</div>
                  </div>
                </div>

                {/* Bảng chi tiết từng tháng */}
                <div>
                  <Typography variant="small" className="font-semibold text-blue-gray-800 mb-2">
                    Chi tiết theo tháng ({payrollSummary.length} kỳ)
                  </Typography>
                  {/* Mobile: card list */}
                  <div className="space-y-2 md:hidden">
                    {payrollSummary.map((r) => (
                      <div key={r.payrollId} className="rounded-xl border border-blue-gray-100 bg-white px-4 py-3">
                        <div className="flex justify-between items-center mb-1">
                          <span className="font-semibold text-blue-gray-900 text-sm">T.{r.month}/{r.year}</span>
                          <Chip size="sm" color={STATUS_COLORS[r.status] || "gray"}
                            value={STATUS_LABELS[r.status] || r.status}
                            className="normal-case shrink-0" />
                        </div>
                        <div className="text-xs text-blue-gray-500 mb-2">{r.storeName}</div>
                        <div className="flex justify-between text-sm">
                          <span className="text-blue-gray-600">
                            <span className="font-medium text-blue-700">
                              {Number(r.workedHours).toLocaleString("en-US", { maximumFractionDigits: 1 })}h
                            </span>
                            {" "}giờ làm
                          </span>
                          <span className="font-bold text-green-700">
                            {Number(r.netSalary).toLocaleString("en-US")} đ
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                  {/* Desktop: table */}
                  <div className="hidden md:block overflow-x-auto rounded-xl border border-blue-gray-100">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-blue-600 text-white">
                          <th className="px-3 py-2.5 text-center">Kỳ</th>
                          <th className="px-3 py-2.5 text-left">Cửa hàng</th>
                          <th className="px-3 py-2.5 text-center">Giờ làm</th>
                          <th className="px-3 py-2.5 text-right">Lương gộp</th>
                          <th className="px-3 py-2.5 text-right">Thực nhận</th>
                          <th className="px-3 py-2.5 text-center">Trạng thái</th>
                        </tr>
                      </thead>
                      <tbody>
                        {payrollSummary.map((r, i) => (
                          <tr key={r.payrollId} className={i % 2 === 0 ? "bg-white" : "bg-blue-gray-50/40"}>
                            <td className="px-3 py-2 text-center font-medium">T.{r.month}/{r.year}</td>
                            <td className="px-3 py-2 text-blue-gray-600 max-w-[100px] truncate">{r.storeName}</td>
                            <td className="px-3 py-2 text-center font-semibold text-blue-700">
                              {Number(r.workedHours).toLocaleString("en-US", { maximumFractionDigits: 1 })}h
                            </td>
                            <td className="px-3 py-2 text-right text-blue-gray-700">
                              {Number(r.grossSalary ?? 0).toLocaleString("en-US")} đ
                            </td>
                            <td className="px-3 py-2 text-right font-bold text-green-700">
                              {Number(r.netSalary).toLocaleString("en-US")} đ
                            </td>
                            <td className="px-3 py-2 text-center">
                              <Chip size="sm" color={STATUS_COLORS[r.status] || "gray"}
                                value={STATUS_LABELS[r.status] || r.status}
                                className="normal-case w-fit mx-auto" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="bg-blue-50 border-t-2 border-blue-200 font-bold text-sm">
                          <td className="px-3 py-2.5 text-center" colSpan={2}>Tổng cộng</td>
                          <td className="px-3 py-2.5 text-center text-blue-700">
                            {totalHours.toLocaleString("en-US", { maximumFractionDigits: 1 })}h
                          </td>
                          <td className="px-3 py-2.5 text-right text-blue-gray-700">—</td>
                          <td className="px-3 py-2.5 text-right text-green-700">{formatMoney(totalNet)}</td>
                          <td></td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </>)}
            </div>
          )}

          {/* ── Tab: Bậc lương ────────────────────────────────────────────── */}
          {tab === "salary" && (
            <div className="space-y-4">
              {salaryError && <SalaryNotice>{salaryError}</SalaryNotice>}
              {salaryMessage && <SalaryNotice tone="info">{salaryMessage}</SalaryNotice>}
              {canEdit && <SalaryChangeRequestList key={employeeId} employeeId={employeeId} refreshKey={requestRefresh} onPendingChange={setPendingSalary} onInitialChange={setHasInitialSalaryRequest} onReviewed={() => { setRequestRefresh(k => k + 1); onSaved?.(); }} />}
              {salaryLoading ? (
                <p className="text-sm text-gray-400 py-8 text-center">Đang tải...</p>
              ) : (<>

                {/* Salary history */}
                <div>
                  <Typography variant="small" className="font-semibold text-blue-gray-800 mb-2">Lịch sử bậc lương</Typography>
                  {history.length === 0 ? (
                    <p className="text-sm text-gray-400 text-center py-3">Chưa có lịch sử</p>
                  ) : (
                    <ul className="space-y-2">
                      {history.map((row, idx) => (
                        <li key={row.id} className={`rounded-lg border px-3 py-2.5 text-sm ${idx === 0 ? "border-blue-200 bg-blue-50/60" : "border-blue-gray-100 bg-white"}`}>
                          <div className="flex justify-between items-start gap-2 mb-1">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="font-medium text-blue-gray-900">
                                {row.salaryType === "Monthly"
                                  ? `${Number(row.baseSalaryPerHour).toLocaleString("en-US")} đ/tháng`
                                  : formatHourlyRate(row)}
                              </span>
                              {row.salaryType === "Monthly" && (
                                <span className="text-xs text-purple-600 font-medium bg-purple-50 px-1.5 py-0.5 rounded">Tháng</span>
                              )}
                              {row.id === history.find(h => h.effectiveFrom <= new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }))?.id && <Chip size="sm" value="Hiện tại" color="blue" className="normal-case shrink-0" />}
                            </div>
                            {isAdmin && canEdit && (
                              <button
                                type="button"
                                onClick={() => startEditSalary(row)}
                                className="shrink-0 text-xs font-semibold text-blue-700 hover:underline"
                              >
                                Sửa
                              </button>
                            )}
                          </div>
                          <p className="text-xs text-blue-gray-600">
                            Áp dụng từ {formatDateVi(row.effectiveFrom)}
                            {row.createdAt ? ` · Ghi nhận ${row.createdAt}` : ""}
                          </p>
                          {row.note && <p className="text-xs text-blue-gray-700 mt-1"><span className="font-medium">Lý do:</span> {row.note}</p>}
                          {canEdit && row.createdByName && (
                            <p className="text-xs text-blue-gray-500 mt-1">
                              Cập nhật bởi {row.createdByName}{row.createdByRole ? ` (${roleBadge(row.createdByRole)})` : ""}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Update salary */}
                {canEdit && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <Typography variant="small" className="font-semibold text-blue-gray-900">
                        {!isAdmin ? "Đề xuất bậc lương" : salaryForm.editId ? "Sửa bậc lương" : "Cập nhật bậc lương"}
                      </Typography>
                      {salaryForm.editId && (
                        <button
                          type="button"
                          className="text-xs text-blue-gray-500 hover:underline"
                          onClick={() => setSalaryForm(emptySalaryForm())}
                        >
                          Hủy sửa
                        </button>
                      )}
                    </div>
                    {salaryForm.editId && (
                      <p className="text-xs text-amber-800 bg-amber-100/80 rounded-md px-2 py-1.5">
                        Đang sửa bản ghi áp dụng từ <strong>{formatDateVi(salaryForm.effectiveFrom)}</strong>.
                        Để sửa dòng sai (VD: 6tr/giờ tháng 7), bấm <strong>Sửa</strong> đúng trên dòng đó rồi đổi loại lương.
                      </p>
                    )}
                    {isAdmin ? (
                      <MobileField label="Tháng áp dụng" required>
                        <MobileTextInput
                          type="month"
                          value={toMonthInputValue(salaryForm.effectiveFrom)}
                          onChange={(e) => setSalaryForm({
                            ...salaryForm,
                            effectiveFrom: fromMonthInputValue(e.target.value),
                          })}
                        />
                        <p className="text-[11px] text-blue-gray-500 mt-1">
                          Admin có thể chọn tháng quá khứ để sửa sai sót (VD: tháng 7 nhập nhầm đ/giờ).
                        </p>
                      </MobileField>
                    ) : (
                      <MobileField label="Tháng áp dụng" required>
                        <input aria-label="Tháng áp dụng đề xuất" type="month" min={toMonthInputValue(!history.length && hasInitialSalaryRequest ? getFirstDayOfCurrentMonthISO() : getFirstDayOfNextMonthISO())} value={toMonthInputValue(salaryForm.effectiveFrom)} onChange={e => setSalaryForm({ ...salaryForm, effectiveFrom: fromMonthInputValue(e.target.value) })} className="w-full rounded-lg border border-blue-gray-200 bg-white px-2.5 py-2 text-sm text-blue-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                      </MobileField>
                    )}
                    <MobileField label="Bậc lương" required>
                      <MobileSelect value={salaryForm.salaryGradeId} onChange={handleGradeChange}>
                        <option value="">— Chọn bậc lương —</option>
                        {salaryGrades.filter(g => isAdmin || g.isActive).map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.code}{g.label ? ` · ${g.label}` : ""} — {Number(g.value).toLocaleString("en-US")} đ{g.type === "Hourly" ? "/giờ" : "/tháng"}
                          </option>
                        ))}
                        {isAdmin && <option value="__custom__">✏️ Nhập tay...</option>}
                      </MobileSelect>
                    </MobileField>
                    {selectedGrade && (
                      <div className="rounded-lg bg-blue-50 border border-blue-200 px-3 py-2 text-sm">
                        <span className="font-bold text-blue-800">{selectedGrade.code}</span>
                        {selectedGrade.label && <span className="text-blue-gray-600 ml-1">— {selectedGrade.label}</span>}
                        <span className="ml-2 font-semibold text-blue-700">
                          {Number(selectedGrade.value).toLocaleString("en-US")} đ{selectedGrade.type === "Hourly" ? "/giờ" : "/tháng"}
                        </span>
                      </div>
                    )}
                    {selectedGrade && !isAdmin && (selectedGrade.minTenureMonths > 0 || selectedGrade.minWorkedHours > 0) && (
                      <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs space-y-1">
                        <p className="font-semibold text-amber-800">⚠ Điều kiện áp dụng bậc lương này:</p>
                        {selectedGrade.minTenureMonths > 0 && (
                          <p className="text-amber-700">• Thâm niên tối thiểu: <strong>{selectedGrade.minTenureMonths} tháng</strong> ({Math.floor(selectedGrade.minTenureMonths / 12)} năm {selectedGrade.minTenureMonths % 12} tháng)</p>
                        )}
                        {selectedGrade.minWorkedHours > 0 && (
                          <p className="text-amber-700">• Tổng giờ làm tối thiểu: <strong>{selectedGrade.minWorkedHours} giờ</strong></p>
                        )}
                        {selectedGrade.raiseConditionNote && (
                          <p className="text-amber-600 italic">{selectedGrade.raiseConditionNote}</p>
                        )}
                        <p className="text-amber-500 text-xs mt-1">Hệ thống sẽ kiểm tra tự động khi lưu.</p>
                      </div>
                    )}
                    {isAdmin && (salaryForm.salaryGradeId === "__custom__" || salaryGrades.length === 0) && (
                      <>
                        <MobileField label="Loại lương" required>
                          <MobileSelect
                            value={salaryForm.salaryType}
                            onChange={(e) => setSalaryForm({ ...salaryForm, salaryType: e.target.value })}
                          >
                            <option value="Monthly">Theo tháng (đ/tháng)</option>
                            <option value="Hourly">Theo giờ (đ/giờ)</option>
                          </MobileSelect>
                        </MobileField>
                        <MobileField
                          label={salaryForm.salaryType === "Monthly" ? "Lương cơ bản/tháng" : "Lương cơ bản/giờ"}
                          required
                        >
                          <MobileTextInput inputMode="numeric" value={salaryForm.baseSalaryPerHour}
                            onChange={(e) => setSalaryForm({ ...salaryForm, baseSalaryPerHour: formatAmountInput(e.target.value) })}
                            placeholder={salaryForm.salaryType === "Monthly" ? "VD: 6,000,000" : "VD: 40,000"} />
                        </MobileField>
                      </>
                    )}
                    <MobileField label={isAdmin ? "Lý do / ghi chú" : "Lý do đề xuất"} required={!isAdmin}>
                      <MobileTextInput value={salaryForm.note}
                        onChange={(e) => setSalaryForm({ ...salaryForm, note: e.target.value })}
                        placeholder="Lý do tăng lương..." />
                    </MobileField>
                    <Button size="sm" onClick={saveSalary}
                      disabled={salarySaving || (!isAdmin && (pendingSalary || !selectedGrade)) || (!salaryForm.baseSalaryPerHour && !selectedGrade)}>
                      {salarySaving ? "Đang gửi..." : !isAdmin ? "Gửi đề xuất" : (salaryForm.editId ? "Lưu sửa bậc lương" : "Lưu bậc lương")}
                    </Button>
                  </div>
                )}

              </>)}
            </div>
          )}

          {/* ── Tab: Kinh nghiệm ──────────────────────────────────────────── */}
          {tab === "experience" && (
            <div className="space-y-3">
              {canEdit && (
                <button type="button"
                  onClick={() => { setShowExpForm(true); setExpEditId(null); setExpForm({ companyName:"", position:"", startDate:"", endDate:"", isCurrent:false, description:"" }); }}
                  className="w-full rounded-lg border border-dashed border-blue-300 py-2 text-sm text-blue-600 hover:bg-blue-50">
                  + Thêm kinh nghiệm
                </button>
              )}
              {showExpForm && canEdit && (
                <div className="rounded-xl border border-blue-gray-200 p-4 space-y-3 bg-blue-gray-50/40">
                  <MobileField label="Tên công ty" required>
                    <MobileTextInput value={expForm.companyName} onChange={e => setExpForm({...expForm, companyName: e.target.value})} placeholder="Công ty ABC" />
                  </MobileField>
                  <MobileField label="Chức danh" required>
                    <MobileTextInput value={expForm.position} onChange={e => setExpForm({...expForm, position: e.target.value})} placeholder="Nhân viên bán hàng" />
                  </MobileField>
                  <MobileField label="Ngày bắt đầu" required>
                    <MobileTextInput type="date" value={expForm.startDate} onChange={e => setExpForm({...expForm, startDate: e.target.value})} />
                  </MobileField>
                  <div className="flex items-center gap-2">
                    <input type="checkbox" id="isCurrent" checked={expForm.isCurrent}
                      onChange={e => setExpForm({...expForm, isCurrent: e.target.checked, endDate: ""})}
                      className="rounded" />
                    <label htmlFor="isCurrent" className="text-sm text-blue-gray-700">Đang làm tại đây</label>
                  </div>
                  {!expForm.isCurrent && (
                    <MobileField label="Ngày kết thúc">
                      <MobileTextInput type="date" value={expForm.endDate} onChange={e => setExpForm({...expForm, endDate: e.target.value})} />
                    </MobileField>
                  )}
                  <MobileField label="Mô tả">
                    <textarea value={expForm.description} onChange={e => setExpForm({...expForm, description: e.target.value})}
                      rows={2} placeholder="Mô tả công việc (tùy chọn)"
                      className="w-full rounded-lg border border-blue-gray-200 bg-white px-2.5 py-2 text-sm text-blue-gray-900 focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                  </MobileField>
                  <div className="flex gap-2">
                    <Button size="sm" onClick={saveExp}>{expEditId ? "Lưu thay đổi" : "Thêm"}</Button>
                    <Button size="sm" variant="outlined" onClick={() => { setShowExpForm(false); setExpEditId(null); }}>Hủy</Button>
                  </div>
                </div>
              )}
              {expLoading ? (
                <p className="text-sm text-gray-400 py-8 text-center">Đang tải...</p>
              ) : experiences.length === 0 ? (
                <p className="text-sm text-gray-400 py-6 text-center">Chưa có kinh nghiệm làm việc nào.</p>
              ) : (
                <ul className="space-y-2">
                  {experiences.map(exp => (
                    <li key={exp.id} className="rounded-xl border border-blue-gray-100 px-4 py-3 bg-white">
                      <div className="flex justify-between items-start gap-2">
                        <div>
                          <p className="font-semibold text-blue-gray-900 text-sm">{exp.companyName}</p>
                          <p className="text-sm text-blue-600">{exp.position}</p>
                          <p className="text-xs text-blue-gray-500 mt-0.5">
                            {exp.startDate ? new Date(exp.startDate).toLocaleDateString("vi-VN", {month:"2-digit",year:"numeric"}) : ""}
                            {" – "}
                            {exp.endDate ? new Date(exp.endDate).toLocaleDateString("vi-VN", {month:"2-digit",year:"numeric"}) : "Hiện tại"}
                          </p>
                          {exp.description && <p className="text-xs text-blue-gray-600 mt-1">{exp.description}</p>}
                        </div>
                        {canEdit && (
                          <div className="flex gap-2 shrink-0">
                            <button type="button" className="text-xs text-blue-600 hover:underline"
                              onClick={() => {
                                setExpEditId(exp.id);
                                setExpForm({
                                  companyName: exp.companyName,
                                  position: exp.position,
                                  startDate: exp.startDate || "",
                                  endDate: exp.endDate || "",
                                  isCurrent: !exp.endDate,
                                  description: exp.description || "",
                                });
                                setShowExpForm(true);
                              }}>Sửa</button>
                            <button type="button" className="text-xs text-red-500 hover:underline"
                              onClick={() => deleteExp(exp.id)}>Xóa</button>
                          </div>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-blue-gray-100 flex justify-end">
          <Button variant="outlined" size="sm" onClick={onClose}>Đóng</Button>
        </div>
      </div>
    </div>
  );
}
