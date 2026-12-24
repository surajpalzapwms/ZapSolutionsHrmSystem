import React, { useEffect, useMemo, useRef } from "react";
import { CalendarCheck } from "lucide-react";
import { useForm } from "../../hooks/useForm";
import InputField from "../common/InputField";
import DatePicker from "../common/DatePicker";
import Dropdown from "../common/Dropdown";
import Button from "../common/Button";
import Modal from "../common/Modal";
import { ATTENDANCE_TYPES } from "../../utils/constants";
import { validateRequired } from "../../utils/validation";
import { getTodayDate, getBlockedDayReason } from "../../utils/dateUtils";
import { companyShiftForDate, shiftLabel } from "../../utils/brand";

const typeOptions = Object.values(ATTENDANCE_TYPES)
  .filter((t) => t !== ATTENDANCE_TYPES.SHORT)
  .map((t) => ({
    value: t,
    label: t.charAt(0).toUpperCase() + t.slice(1) + " Day",
  }));

const combineDateTime = (date, time) => (date && time ? `${date}T${time}:00` : "");

const AttendanceModal = ({ isOpen, onClose, onSubmit, staffOptions = [], holidays = [] }) => {
  const validate = (form) => {
    const errors = {};
    if (!validateRequired(form.userId)) errors.userId = "Please select a staff member";
    // A Sunday / holiday / Saturday-rule holiday (e.g. 4th Saturday) is
    // allowed now: it is saved as "worked on holiday" (see the note below
    // the date).
    return errors;
  };

  // Login / Logout start filled with the company's working hours
  // (Settings → Work week & hours; Saturday hours on a short Saturday).
  const initial = useMemo(() => {
    const today = getTodayDate();
    const hours = companyShiftForDate(today);
    return { userId: "", date: today, loginTime: hours.start, logoutTime: hours.end, attendanceType: ATTENDANCE_TYPES.FULL };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const { form, errors, isSubmitting, setIsSubmitting, handleChange, setField, setFields, reset, validate: runValidate } =
    useForm(initial, validate);

  useEffect(() => {
    if (isOpen) reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, initial]);

  // A new date gets that day's company hours — unless the admin already typed
  // their own times.
  const lastDefaults = useRef(companyShiftForDate(initial.date));
  useEffect(() => {
    lastDefaults.current = companyShiftForDate(initial.date);
  }, [initial]);
  useEffect(() => {
    const next = companyShiftForDate(form.date);
    const prev = lastDefaults.current;
    const patch = {};
    if (!form.loginTime || form.loginTime === prev.start) patch.loginTime = next.start;
    if (!form.logoutTime || form.logoutTime === prev.end) patch.logoutTime = next.end;
    lastDefaults.current = next;
    if (Object.keys(patch).length) setFields(patch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [form.date]);

  const blockedReason = useMemo(() => getBlockedDayReason(form.date, holidays), [form.date, holidays]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!runValidate()) return;
    try {
      setIsSubmitting(true);
      const payload = {
        userId: form.userId,
        date: form.date,
        loginTime: combineDateTime(form.date, form.loginTime),
        logoutTime: combineDateTime(form.date, form.logoutTime),
        workingHoursPerDay: form.attendanceType === ATTENDANCE_TYPES.HALF ? 4 : 8,
      };
      const success = await onSubmit(payload);
      if (success) onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Record Attendance" size="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Dropdown
          label="Staff"
          required
          value={form.userId}
          onChange={(val) => setField("userId", val)}
          options={staffOptions}
          error={errors.userId}
          placeholder="Select a staff member"
        />
        <DatePicker label="Date" name="date" value={form.date} onChange={handleChange} required error={errors.date} />

        {blockedReason && (
          <div className="flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2 text-sm text-blue-800">
            <CalendarCheck size={16} className="mt-0.5 flex-shrink-0" />
            <span>
              This date is <strong>{blockedReason}</strong>. Saving records that this staff member
              <strong> worked on the holiday</strong> — it shows as Present / Half Day on their calendar.
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">
          <InputField
            label="Login Time"
            name="loginTime"
            type="time"
            value={form.loginTime}
            onChange={handleChange}
            error={errors.loginTime}
          />
          <InputField
            label="Logout Time"
            name="logoutTime"
            type="time"
            value={form.logoutTime}
            onChange={handleChange}
          />
        </div>
        <p className="text-xs text-gray-500 -mt-2">
          Filled with the company working hours for this day ({shiftLabel(form.date)}). Change them if needed; a time left
          blank uses the same hours.
        </p>
        <Dropdown
          label="Attendance Type"
          value={form.attendanceType}
          onChange={(val) => setField("attendanceType", val)}
          options={typeOptions}
        />
        <div className="flex justify-end gap-3 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" loading={isSubmitting}>
            Save Attendance
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default AttendanceModal;