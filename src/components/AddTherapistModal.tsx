import React, { useState } from 'react';
import { X, UserPlus, Sparkles } from 'lucide-react';
import { TherapistSchedule, UserAccount } from '../types';
import { generateUUID } from '../utils/offlineStorage';

interface AddTherapistModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (newSchedule: TherapistSchedule, newUser: UserAccount) => void;
  theme?: string;
}

export const AddTherapistModal: React.FC<AddTherapistModalProps> = ({ isOpen, onClose, onAdd, theme }) => {
  const isLight = theme === 'clinical-light' || theme === 'warm-linen';
  const [key, setKey] = useState('');
  const [title, setTitle] = useState('');
  const [username, setUsername] = useState('');
  const [department, setDepartment] = useState('Occupational Therapy (OT)');
  const [shift, setShift] = useState('12:30 PM TO 06:00 PM');
  const [branch, setBranch] = useState('Johar Branch (Main Branch)');
  const [password, setPassword] = useState('staff123');
  const [error, setError] = useState('');

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanKey = key.trim().toUpperCase();
    const cleanTitle = title.trim();
    const cleanUser = username.trim().toLowerCase();
    const cleanPass = password.trim();

    if (!cleanKey || !cleanTitle || !cleanUser || !cleanPass) {
      setError('Please fill in Therapist Code Key, Display Title, Username, and Password.');
      return;
    }

    const newSchedule: TherapistSchedule = {
      key: cleanKey,
      title: cleanTitle,
      shift: shift.trim() || '12:00 PM TO 06:00 PM',
      branch: branch.trim() || 'Johar Branch (Main Branch)',
      department: department.trim(),
      slots: [
        {
          id: generateUUID(),
          time: '12:30 PM - 01:15 PM',
          isBreak: false,
          mon: '',
          tue: '',
          wed: '',
          thu: '',
          fri: '',
          sat: '',
        },
        {
          id: generateUUID(),
          time: '01:15 PM - 02:00 PM',
          isBreak: false,
          mon: '',
          tue: '',
          wed: '',
          thu: '',
          fri: '',
          sat: '',
        },
        {
          id: generateUUID(),
          time: '02:00 PM - 02:30 PM',
          isBreak: true,
          mon: 'LUNCH / PRAYER BREAK',
          tue: 'LUNCH / PRAYER BREAK',
          wed: 'LUNCH / PRAYER BREAK',
          thu: 'LUNCH / PRAYER BREAK',
          fri: 'LUNCH / PRAYER BREAK',
          sat: 'LUNCH / PRAYER BREAK',
        },
        {
          id: generateUUID(),
          time: '02:30 PM - 03:15 PM',
          isBreak: false,
          mon: '',
          tue: '',
          wed: '',
          thu: '',
          fri: '',
          sat: '',
        },
      ],
    };

    const newUser: UserAccount = {
      username: cleanUser,
      name: cleanTitle,
      pass: cleanPass,
      role: 'staff',
      title: 'Therapist Staff',
      staffKey: cleanKey,
      avatarInitials: cleanTitle.slice(0, 2).toUpperCase(),
    };

    onAdd(newSchedule, newUser);
    onClose();
  };

  const autofillTemplate = (dept: 'OT' | 'ST' | 'BT') => {
    if (dept === 'OT') {
      setKey('MS NIMRA');
      setTitle('MS. NIMRA (OT)');
      setUsername('nimra');
      setDepartment('Occupational Therapy (OT)');
      setShift('12:30 PM TO 06:00 PM');
    } else if (dept === 'ST') {
      setKey('MS AREEBA');
      setTitle('MS. AREEBA (ST)');
      setUsername('areeba');
      setDepartment('Speech Therapy (ST)');
      setShift('02:00 PM TO 07:00 PM');
    } else {
      setKey('MS HIRA');
      setTitle('MS. HIRA (BT)');
      setUsername('hira');
      setDepartment('Behavioral Therapy (BT)');
      setShift('11:00 AM TO 05:00 PM');
    }
  };

  const inputClass = isLight
    ? 'bg-white border-slate-300 text-slate-900 placeholder:text-slate-400 focus:border-indigo-500'
    : 'bg-slate-950 border-slate-700/80 text-white placeholder:text-slate-500 focus:border-indigo-500';

  const labelClass = isLight ? 'block font-semibold text-slate-800 mb-1' : 'block font-semibold text-slate-300 mb-1';

  return (
    <div className="fixed inset-0 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-in fade-in">
      <div className={`border p-5 sm:p-6 rounded-3xl shadow-2xl w-full max-w-lg max-h-[92vh] overflow-y-auto space-y-4 relative ${
        isLight
          ? 'bg-white border-slate-300 text-slate-900'
          : 'bg-slate-900 border-slate-700/80 text-white'
      }`}>
        <div className={`flex items-center justify-between border-b pb-3 ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}>
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-indigo-600/20 text-indigo-500 border border-indigo-500/30">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className={`font-bold text-base ${isLight ? 'text-slate-900' : 'text-white'}`}>Add New Therapist Schedule</h3>
              <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>Creates therapist roster and staff login profile</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
              isLight ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100' : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Autofill Presets */}
        <div className={`flex items-center gap-2 text-xs ${isLight ? 'text-slate-600' : 'text-slate-400'}`}>
          <Sparkles className="w-3.5 h-3.5 text-amber-500" />
          <span>Quick fill sample:</span>
          <button
            type="button"
            onClick={() => autofillTemplate('OT')}
            className={`${isLight ? 'text-indigo-600' : 'text-indigo-400'} hover:underline font-semibold cursor-pointer`}
          >
            OT Sample
          </button>
          <span>•</span>
          <button
            type="button"
            onClick={() => autofillTemplate('ST')}
            className={`${isLight ? 'text-emerald-600' : 'text-emerald-400'} hover:underline font-semibold cursor-pointer`}
          >
            ST Sample
          </button>
          <span>•</span>
          <button
            type="button"
            onClick={() => autofillTemplate('BT')}
            className={`${isLight ? 'text-cyan-600' : 'text-cyan-400'} hover:underline font-semibold cursor-pointer`}
          >
            BT Sample
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>
                Therapist Code Key (Unique)
              </label>
              <input
                type="text"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="e.g. MS NIMRA"
                required
                className={`w-full border rounded-xl p-2.5 font-mono uppercase text-xs focus:outline-none ${inputClass}`}
              />
            </div>
            <div>
              <label className={labelClass}>
                Full Display Title
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. MS. NIMRA (OT)"
                required
                className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none ${inputClass}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>
                Login Username
              </label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. nimra"
                required
                className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none ${inputClass}`}
              />
            </div>
            <div>
              <label className={labelClass}>
                Password
              </label>
              <input
                type="text"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password for staff"
                required
                className={`w-full border rounded-xl p-2.5 text-xs font-mono focus:outline-none ${inputClass}`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>
                Department
              </label>
              <select
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
                className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none cursor-pointer ${inputClass}`}
              >
                <option value="Occupational Therapy (OT)">Occupational Therapy (OT)</option>
                <option value="Speech Therapy (ST)">Speech Therapy (ST)</option>
                <option value="Behavioral Therapy (BT)">Behavioral Therapy (BT)</option>
                <option value="Physical Therapy (PT)">Physical Therapy (PT)</option>
                <option value="Clinical Psychology">Clinical Psychology</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>
                Shift Timing
              </label>
              <input
                type="text"
                value={shift}
                onChange={(e) => setShift(e.target.value)}
                placeholder="e.g. 12:30 PM TO 06:00 PM"
                className={`w-full border rounded-xl p-2.5 text-xs focus:outline-none ${inputClass}`}
              />
            </div>
            <div>
              <label className={labelClass}>
                Campus Branch
              </label>
              <select
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                className={`w-full border rounded-xl p-2.5 text-xs cursor-pointer font-medium focus:outline-none ${inputClass}`}
              >
                <option value="Johar Branch (Main Branch)">Johar Branch (Main Branch & Head Office)</option>
                <option value="PECHS Branch">PECHS Branch Campus</option>
              </select>
            </div>
          </div>

          {error && (
            <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs">
              {error}
            </div>
          )}

          <div className={`flex items-center justify-end gap-2 pt-3 border-t ${
            isLight ? 'border-slate-200' : 'border-slate-800'
          }`}>
            <button
              type="button"
              onClick={onClose}
              className={`px-4 py-2 rounded-xl font-medium transition-colors cursor-pointer border ${
                isLight
                  ? 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border-slate-700'
              }`}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-5 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold shadow-lg shadow-indigo-600/20 transition-all cursor-pointer"
            >
              Create Therapist Schedule
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
