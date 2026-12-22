import { useEffect, useState } from "react";
import {
  Plus,
  CalendarClock,
  LogIn,
  LogOut,
} from "lucide-react";
import { api, errMsg } from "../../services/api";
import { toast } from "../../store/ui";
import { Spinner, Modal } from "../../components/ui";
import { PageHeader, Tabs } from "../../components/Page";

const ROLE_LABELS = {
  RESTAURANT_ADMIN: "Admin",
  CASHIER: "Cashier",
  KITCHEN_STAFF: "Kitchen",
  DELIVERY_STAFF: "Delivery",
};

export default function Employees() {
  const [tab, setTab] = useState("staff");
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    role: "CASHIER",
    password: "",
  });
  const [attendance, setAttendance] = useState([]);
  const [shifts, setShifts] = useState([]);
  const [logs, setLogs] = useState([]);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [shiftForm, setShiftForm] = useState({
    staffId: "",
    date: "",
    start: "09:00",
    end: "17:00",
    role: "",
  });

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/employees");
      setData(data);
    } catch (e) {
      toast.error(errMsg(e));
    } finally {
      setLoading(false);
    }
  };
  const loadTab = async (t) => {
    try {
      if (t === "attendance")
        setAttendance((await api.get("/employees/attendance")).data.records);
      if (t === "shifts")
        setShifts((await api.get("/employees/shifts")).data.shifts);
      if (t === "activity")
        setLogs((await api.get("/employees/activity")).data.logs);
    } catch (e) {
      toast.error(errMsg(e));
    }
  };
  useEffect(() => {
    load();
  }, []); // eslint-disable-line
  useEffect(() => {
    if (tab !== "staff") loadTab(tab);
  }, [tab]); // eslint-disable-line

  const create = async () => {
    try {
      await api.post("/employees", form);
      toast.success("Employee added");
      setAddOpen(false);
      setForm({
        name: "",
        email: "",
        phone: "",
        role: "CASHIER",
        password: "",
      });
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const patchStaff = async (s, changes) => {
    try {
      await api.patch(`/employees/${s.id}`, changes);
      toast.success("Saved");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const clock = async (staffId, action) => {
    try {
      await api.post("/employees/attendance", { action, staffId });
      toast.success(action === "IN" ? "Clocked in" : "Clocked out");
      loadTab("attendance");
      load();
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  const createShift = async () => {
    try {
      const startsAt = new Date(
        `${shiftForm.date}T${shiftForm.start}`,
      ).toISOString();
      const endsAt = new Date(
        `${shiftForm.date}T${shiftForm.end}`,
      ).toISOString();
      await api.post("/employees/shifts", {
        staffId: shiftForm.staffId,
        startsAt,
        endsAt,
        role: shiftForm.role || undefined,
      });
      toast.success("Shift scheduled");
      setShiftOpen(false);
      loadTab("shifts");
    } catch (e) {
      toast.error(errMsg(e));
    }
  };

  if (loading || !data)
    return (
      <div className="flex justify-center py-24">
        <Spinner className="text-brand-500" />
      </div>
    );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Employee Management"
        subtitle="Accounts, attendance, shifts, permissions and activity."
        actions={
          <button onClick={() => setAddOpen(true)} className="btn-primary">
            <Plus size={15} /> Add employee
          </button>
        }
      />

      <Tabs
        tabs={[
          { key: "staff", label: "Staff" },
          { key: "attendance", label: "Attendance" },
          { key: "shifts", label: "Shifts" },
          { key: "activity", label: "Activity" },
        ]}
        active={tab}
        onChange={setTab}
      />

      {tab === "staff" && (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Role</th>
                <th>Status</th>
                <th>Today</th>
                <th>Permissions</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {data.staff.map((s) => (
                <tr key={s.id}>
                  <td>
                    <p className="font-medium">{s.user?.name}</p>
                    <p className="text-xs text-neutral-500">{s.user?.email}</p>
                  </td>
                  <td>
                    <select
                      value={s.role}
                      onChange={(e) => patchStaff(s, { role: e.target.value })}
                      disabled={s.role === "RESTAURANT_OWNER"}
                      className="rounded-lg border border-white/10 bg-ink-800 px-2 py-1 text-xs"
                    >
                      {Object.entries(ROLE_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                      {s.role === "RESTAURANT_OWNER" && (
                        <option value="RESTAURANT_OWNER">Owner</option>
                      )}
                    </select>
                  </td>
                  <td>
                    <button
                      onClick={() =>
                        patchStaff(s, { isActive: !s.user?.isActive })
                      }
                      disabled={s.role === "RESTAURANT_OWNER"}
                      className={`badge ${s.user?.isActive ? "bg-emerald-500/15 text-emerald-300" : "bg-white/10 text-neutral-400"}`}
                    >
                      {s.user?.isActive ? "Active" : "Disabled"}
                    </button>
                  </td>
                  <td className="text-xs text-neutral-400">
                    {s.todayAttendance?.clockIn
                      ? s.todayAttendance.clockOut
                        ? "Clocked out"
                        : "On duty"
                      : "Not in"}
                  </td>
                  <td className="max-w-[220px]">
                    <div className="flex flex-wrap gap-1">
                      {(s.permissions || []).slice(0, 5).map((p) => (
                        <span
                          key={p}
                          className="badge bg-white/5 text-[10px] text-neutral-300"
                        >
                          {p}
                        </span>
                      ))}
                      {(s.permissions || []).length > 5 && (
                        <span className="badge bg-white/5 text-[10px] text-neutral-500">
                          +{s.permissions.length - 5}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="text-right">
                    <div className="inline-flex gap-1">
                      <button
                        onClick={() => clock(s.id, "IN")}
                        title="Clock in"
                        className="rounded-lg p-1.5 text-emerald-300 hover:bg-emerald-500/10"
                      >
                        <LogIn size={14} />
                      </button>
                      <button
                        onClick={() => clock(s.id, "OUT")}
                        title="Clock out"
                        className="rounded-lg p-1.5 text-amber-300 hover:bg-amber-500/10"
                      >
                        <LogOut size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "attendance" && (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Employee</th>
                <th>Clock in</th>
                <th>Clock out</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {attendance.map((r) => (
                <tr key={r.id}>
                  <td className="font-medium">{r.staff?.user?.name}</td>
                  <td>
                    {r.clockIn ? new Date(r.clockIn).toLocaleTimeString() : "—"}
                  </td>
                  <td>
                    {r.clockOut
                      ? new Date(r.clockOut).toLocaleTimeString()
                      : "—"}
                  </td>
                  <td>
                    <span className="badge bg-emerald-500/15 text-emerald-300">
                      {r.status}
                    </span>
                  </td>
                </tr>
              ))}
              {attendance.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="py-10 text-center text-neutral-500"
                  >
                    No attendance today.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "shifts" && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button onClick={() => setShiftOpen(true)} className="btn-ghost">
              <CalendarClock size={15} /> Schedule shift
            </button>
          </div>
          <div className="card overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Starts</th>
                  <th>Ends</th>
                  <th>Role</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {shifts.map((s) => (
                  <tr key={s.id}>
                    <td className="font-medium">{s.staff?.user?.name}</td>
                    <td>{new Date(s.startsAt).toLocaleString()}</td>
                    <td>{new Date(s.endsAt).toLocaleString()}</td>
                    <td className="text-neutral-400">
                      {s.role?.replaceAll("_", " ")}
                    </td>
                    <td>
                      <span className="badge bg-sky-500/15 text-sky-300">
                        {s.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {shifts.length === 0 && (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-10 text-center text-neutral-500"
                    >
                      No shifts scheduled.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "activity" && (
        <div className="card overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Time</th>
                <th>Employee</th>
                <th>Action</th>
                <th>Entity</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="text-neutral-500">
                    {new Date(l.createdAt).toLocaleString()}
                  </td>
                  <td>{l.user?.name || "system"}</td>
                  <td className="font-mono text-xs">{l.action}</td>
                  <td className="text-neutral-400">{l.entity || "—"}</td>
                </tr>
              ))}
              {logs.length === 0 && (
                <tr>
                  <td
                    colSpan={4}
                    className="py-10 text-center text-neutral-500"
                  >
                    No activity recorded yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add employee"
      >
        <div className="space-y-3">
          <div>
            <label className="label">Name</label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Phone</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="input"
            />
          </div>
          <div>
            <label className="label">Role</label>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="input"
            >
              {Object.entries(ROLE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Temporary password</label>
            <input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              className="input"
            />
          </div>
          <button
            onClick={create}
            disabled={!form.name || !form.email || form.password.length < 8}
            className="btn-primary w-full"
          >
            Add employee
          </button>
        </div>
      </Modal>

      <Modal
        open={shiftOpen}
        onClose={() => setShiftOpen(false)}
        title="Schedule shift"
      >
        <div className="space-y-3">
          <div>
            <label className="label">Employee</label>
            <select
              value={shiftForm.staffId}
              onChange={(e) =>
                setShiftForm({ ...shiftForm, staffId: e.target.value })
              }
              className="input"
            >
              <option value="">Select…</option>
              {data.staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.user?.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label">Date</label>
            <input
              type="date"
              value={shiftForm.date}
              onChange={(e) =>
                setShiftForm({ ...shiftForm, date: e.target.value })
              }
              className="input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="label">Start</label>
              <input
                type="time"
                value={shiftForm.start}
                onChange={(e) =>
                  setShiftForm({ ...shiftForm, start: e.target.value })
                }
                className="input"
              />
            </div>
            <div>
              <label className="label">End</label>
              <input
                type="time"
                value={shiftForm.end}
                onChange={(e) =>
                  setShiftForm({ ...shiftForm, end: e.target.value })
                }
                className="input"
              />
            </div>
          </div>
          <button
            onClick={createShift}
            disabled={!shiftForm.staffId || !shiftForm.date}
            className="btn-primary w-full"
          >
            Schedule
          </button>
        </div>
      </Modal>
    </div>
  );
}
