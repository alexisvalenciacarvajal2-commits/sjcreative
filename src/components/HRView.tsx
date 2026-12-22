import React, { useEffect, useMemo, useState } from 'react';
import {
  LogIn,
  LogOut,
  Plus,
  X,
  Check,
  Trash2,
  RefreshCw,
  UserPlus,
  Pencil,
  ChevronDown,
  Lock,
} from 'lucide-react';
import { useWorkshop } from '../context/WorkshopContext';
import { AccessProfile, DynamicRole, NegocioId, PermissionKey, StaffMember, UserRole } from '../types';
import { getColombiaDateIso } from '../lib/dateColombia';

const ALL_PERMISSIONS: Array<{ key: PermissionKey; label: string }> = [
  { key: 'pedidos.crear', label: 'Crear pedidos / cotizaciones' },
  { key: 'pedidos.ver_todos', label: 'Ver ambos negocios' },
  { key: 'pedidos.editar_inline', label: 'Editar pedidos' },
  { key: 'ot.delegar_artesano', label: 'Delegar en El Artesano' },
  { key: 'ot.operar_laser', label: 'Operar láser' },
  { key: 'ot.operar_carpinteria', label: 'Operar carpintería' },
  { key: 'inventario.gestionar', label: 'Gestionar inventario' },
  { key: 'compras.unificadas', label: 'Registrar compras' },
  { key: 'finanzas.libros_duales', label: 'Ver finanzas' },
  { key: 'rrhh.roles_dinamicos', label: 'Administrar equipo y roles' },
  { key: 'asistencia.marcar', label: 'Marcar asistencia' },
];

export const HRView: React.FC = () => {
  const {
    isMasterUser,
    workstationProfile,
    quickSession,
    currentUser,
    activeRole,
    staffMembers,
    dynamicRoles,
    attendanceRecords,
    userAccessProfiles,
    hasPermission,
    clockIn,
    clockOut,
    saveDynamicRole,
    saveStaffMember,
    deleteStaffMember,
    assignUserAccessProfile,
    removeUserAccessProfile,
  } = useWorkshop();

  const isSelfAttendanceOnly =
    workstationProfile === 'mostrador' ||
    workstationProfile === 'operador_laser' ||
    workstationProfile === 'auxiliar_carpinteria';
  const isAdminTech = workstationProfile === 'admin_tecnico';
  const canManageTeam = workstationProfile === 'dueno' || isAdminTech;
  const canManageRoles =
    !isSelfAttendanceOnly &&
    (isAdminTech || (canManageTeam && (isMasterUser || activeRole.isMaster || hasPermission('rrhh.roles_dinamicos'))));

  const activeStaffList = useMemo(
    () => staffMembers.filter((s) => s.active),
    [staffMembers]
  );

  // Separate active station profile from real employee clocking in/out
  const defaultStaffForStation = useMemo(() => {
    if (workstationProfile === 'mostrador') {
      return (
        activeStaffList.find((s) => s.role === 'asesor_ventas') ||
        activeStaffList.find((s) => s.businessScope === 'sj_creative') ||
        currentUser
      );
    }
    if (workstationProfile === 'operador_laser') {
      return (
        activeStaffList.find((s) => s.role === 'operador_laser') ||
        activeStaffList.find((s) => s.businessScope === 'sj_creative') ||
        currentUser
      );
    }
    if (workstationProfile === 'auxiliar_carpinteria') {
      return (
        activeStaffList.find(
          (s) => s.role === 'auxiliar_taller' || s.role === 'maestro_corte' || s.role === 'carpintero_jefe'
        ) ||
        activeStaffList.find((s) => s.businessScope === 'el_artesano') ||
        currentUser
      );
    }
    return currentUser;
  }, [workstationProfile, activeStaffList, currentUser]);

  const loggedInStaffId = useMemo(() => {
    if (quickSession?.staffId && activeStaffList.some((s) => s.id === quickSession.staffId)) {
      return quickSession.staffId;
    }
    return defaultStaffForStation.id;
  }, [quickSession?.staffId, activeStaffList, defaultStaffForStation.id]);

  const [editingStaff, setEditingStaff] = useState<StaffMember | null>(null);
  const [isNewStaff, setIsNewStaff] = useState(false);
  const fixedSede: 'almacen_sj' | 'taller_artesano' =
    workstationProfile === 'auxiliar_carpinteria' ? 'taller_artesano' : 'almacen_sj';
  const [selectedSede, setSelectedSede] = useState<'almacen_sj' | 'taller_artesano'>(
    currentUser.location.includes('SJ') ? 'almacen_sj' : 'taller_artesano'
  );
  const effectiveSede = isSelfAttendanceOnly ? fixedSede : selectedSede;
  const [targetStaffId, setTargetStaffId] = useState<string>(loggedInStaffId);
  const [clockNote, setClockNote] = useState('');
  const [editingRole, setEditingRole] = useState<DynamicRole | null>(null);

  // MA-3: Resetear automáticamente el empleado seleccionado al staffId del usuario logueado al cambiar de estación/perfil
  useEffect(() => {
    setTargetStaffId(loggedInStaffId);
    setSelectedSede(workstationProfile === 'auxiliar_carpinteria' ? 'taller_artesano' : 'almacen_sj');
  }, [loggedInStaffId, workstationProfile, quickSession?.staffId, currentUser.id]);

  // P1-2: Roles operativos/mostrador solo pueden fichar con su propio staffId de sesión
  const effectiveStaffId = isSelfAttendanceOnly
    ? loggedInStaffId
    : activeStaffList.some((s) => s.id === targetStaffId)
      ? targetStaffId
      : loggedInStaffId;
  const effectiveStaffMember =
    activeStaffList.find((s) => s.id === effectiveStaffId) || defaultStaffForStation;

  const visibleAttendance = useMemo(
    () =>
      isSelfAttendanceOnly
        ? attendanceRecords.filter((r) => r.staffId === loggedInStaffId)
        : attendanceRecords,
    [attendanceRecords, loggedInStaffId, isSelfAttendanceOnly]
  );

  // Firestore Security Profile form
  const [secUid, setSecUid] = useState('');
  const [secEmail, setSecEmail] = useState('');
  const [secName, setSecName] = useState('');
  const [secProfile, setSecProfile] = useState<AccessProfile>('sj');
  const [secStaffId, setSecStaffId] = useState('');
  const [secSaving, setSecSaving] = useState(false);

  const handleAssignFirestoreProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secUid.trim() || !secEmail.trim() || !secName.trim()) return;
    setSecSaving(true);
    try {
      await assignUserAccessProfile({
        uid: secUid.trim(),
        email: secEmail.trim(),
        displayName: secName.trim(),
        profile: secProfile,
        staffId: secStaffId || undefined,
        active: true,
      });
      setSecUid('');
      setSecEmail('');
      setSecName('');
      setSecStaffId('');
    } finally {
      setSecSaving(false);
    }
  };

  const openShift = useMemo(
    () =>
      attendanceRecords.find(
        (r) =>
          r.staffId === effectiveStaffId &&
          !r.clockOutIso &&
          r.status !== 'cerrado' &&
          r.status !== 'pendiente_revision'
      ),
    [attendanceRecords, effectiveStaffId]
  );

  const isOpenShiftStale = useMemo(() => {
    if (!openShift) return false;
    const todayStr = getColombiaDateIso();
    const elapsedHrs = (Date.now() - new Date(openShift.clockInIso).getTime()) / 3600000;
    return openShift.date < todayStr || elapsedHrs > 14;
  }, [openShift]);

  const handleSaveRoleModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRole || !editingRole.name.trim()) return;
    await saveDynamicRole(editingRole);
    setEditingRole(null);
  };

  const openCreateStaffModal = () => {
    const defaultRole = dynamicRoles.find((r) => r.id === 'rol-operador-laser') || dynamicRoles[0];
    setIsNewStaff(true);
    setEditingStaff({
      id: `user-${Date.now()}`,
      name: '',
      documentId: '',
      isMobileOperator: true,
      expectedStartTime: '08:00',
      role: 'operador_laser',
      roleId: defaultRole?.id || 'rol-operador-laser',
      roleTitle: 'Operador de Taller',
      location: 'Almacén SJ CREATIVE',
      businessScope: 'sj_creative',
      specialty: '',
      phone: '+57 ',
      email: '',
      avatar: '',
      pinCode: '1234',
      hourlyRate: 9000,
      salaryBase: 1600000,
      hoursWorkedMonth: 0,
      completedOrdersCount: 0,
      performanceScore: 100,
      active: true,
      status: 'activo',
    });
  };

  const handleSaveStaffModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff || !editingStaff.name.trim()) return;
    const cleanDoc = (editingStaff.documentId || '').replace(/\D/g, '');
    const cleanPin = (editingStaff.pinCode || '').replace(/\D/g, '').slice(0, 4).padStart(4, '0');
    const initials = editingStaff.name
      .trim()
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('');
    await saveStaffMember({
      ...editingStaff,
      name: editingStaff.name.trim(),
      documentId: cleanDoc,
      pinCode: cleanPin,
      avatar: editingStaff.avatar?.trim() || initials || 'OP',
    });
    setEditingStaff(null);
    setIsNewStaff(false);
  };

  return (
    <div className="space-y-7">
      {/* Minimal Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {isSelfAttendanceOnly ? 'Mi Fichaje · Entrada y Salida' : 'Equipo y Asistencia'}
          </h1>
          {isSelfAttendanceOnly && (
            <p className="text-xs text-slate-500 mt-0.5">
              Fichaje personal vinculado a tu sesión activa ({effectiveStaffMember.name})
            </p>
          )}
        </div>

        {canManageTeam && (
          <button
            type="button"
            onClick={openCreateStaffModal}
            className="min-h-[42px] px-4 bg-[#179BAE] hover:bg-[#138495] text-white font-bold text-xs rounded-xl inline-flex items-center gap-1.5 self-start sm:self-auto"
          >
            <UserPlus className="w-4 h-4" />
            <span>Nuevo colaborador</span>
          </button>
        )}
      </div>

      {/* Primary Action Bar: Clock In / Clock Out — P1-2: Self-attendance locked to logged-in staffId */}
      <div className="bg-white rounded-3xl p-6 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span
            className={`w-3 h-3 rounded-full shrink-0 ${
              isOpenShiftStale ? 'bg-rose-500' : openShift ? 'bg-amber-500' : 'bg-slate-400'
            }`}
          />
          <div>
            <div className="text-sm font-bold text-slate-900">
              Registro de turno · {effectiveStaffMember.name}
            </div>
            <div className="text-xs text-slate-500">
              {isOpenShiftStale
                ? `Turno anterior sin salida (${openShift?.date}) — Cierra como pendiente de revisión para iniciar hoy`
                : openShift
                  ? 'Turno en curso'
                  : 'Sin turno activo'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-bold text-slate-500">Empleado:</span>
            {isSelfAttendanceOnly ? (
              <div
                className="inline-flex items-center gap-1.5 bg-slate-100 border border-slate-200 rounded-xl px-3 py-2.5 font-semibold text-slate-800"
                title="Fichaje personal bloqueado a tu usuario de sesión"
              >
                <Lock className="w-3.5 h-3.5 text-[#179BAE] shrink-0" />
                <span>
                  {effectiveStaffMember.name} ({effectiveStaffMember.roleTitle})
                </span>
              </div>
            ) : (
              <select
                value={effectiveStaffId}
                onChange={(e) => setTargetStaffId(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-semibold text-slate-800"
                aria-label="Empleado que ficha"
              >
                {activeStaffList.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({s.roleTitle})
                  </option>
                ))}
              </select>
            )}
          </div>

          {!isSelfAttendanceOnly && (
            <select
              value={selectedSede}
              onChange={(e) => setSelectedSede(e.target.value as any)}
              className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-slate-700"
            >
              <option value="almacen_sj">SJ Creative</option>
              <option value="taller_artesano">El Artesano</option>
            </select>
          )}

          {openShift ? (
            <button
              type="button"
              onClick={() => {
                clockOut(openShift.id, clockNote);
                setClockNote('');
              }}
              className={`min-h-[44px] px-5 text-white font-bold rounded-xl inline-flex items-center gap-1.5 ${
                isOpenShiftStale
                  ? 'bg-amber-600 hover:bg-amber-700'
                  : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              <LogOut className="w-4 h-4" />
              <span>{isOpenShiftStale ? 'Cerrar turno olvidado (Revisión)' : 'Marcar salida'}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                clockIn(effectiveStaffId, effectiveSede, clockNote);
                setClockNote('');
              }}
              className="min-h-[44px] px-5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl inline-flex items-center gap-1.5"
            >
              <LogIn className="w-4 h-4" />
              <span>Marcar entrada</span>
            </button>
          )}
        </div>
      </div>

      {/* Clean Team Grid (Hidden for self-attendance-only roles) */}
      {!isSelfAttendanceOnly && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {staffMembers.map((member) => {
            const isActiveShift = attendanceRecords.some(
              (r) => r.staffId === member.id && !r.clockOutIso && r.status !== 'cerrado'
            );
            return (
              <div
                key={member.id}
                className="bg-white rounded-2xl p-5 border border-slate-200 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 text-white font-bold text-xs flex items-center justify-center shrink-0">
                    {member.avatar || member.name.slice(0, 2).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">{member.name}</div>
                    <div className="text-xs text-slate-500 truncate">{member.roleTitle}</div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold mt-1">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          isActiveShift ? 'bg-amber-500' : 'bg-slate-300'
                        }`}
                      />
                      <span className={isActiveShift ? 'text-amber-700' : 'text-slate-500'}>
                        {isActiveShift ? 'En turno' : 'Fuera de turno'}
                      </span>
                    </div>
                  </div>
                </div>

                {canManageTeam && (
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewStaff(false);
                      setEditingStaff(member);
                    }}
                    className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-500 hover:text-slate-800 shrink-0"
                    aria-label="Editar colaborador"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Progressive Disclosure: Secondary Admin Sections */}
      <div className="space-y-3">
        <details open={isSelfAttendanceOnly} className="group bg-white rounded-2xl border border-slate-200">
          <summary className="px-5 py-4 text-sm font-bold text-slate-800 cursor-pointer flex items-center justify-between list-none">
            <span>
              {isSelfAttendanceOnly
                ? `Mis registros de asistencia (${visibleAttendance.length})`
                : `Historial de asistencia (${visibleAttendance.length})`}
            </span>
            <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
          </summary>
          <div className="px-4 sm:px-5 pb-4 sm:pb-5 pt-2 border-t border-slate-100">
            {/* Mobile Compact Attendance Rows */}
            <div className="sm:hidden divide-y divide-slate-100 text-xs">
              {visibleAttendance.slice(0, 20).map((att) => (
                <div key={att.id} className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    {!isSelfAttendanceOnly && (
                      <div className="font-semibold text-slate-900 truncate">{att.staffName}</div>
                    )}
                    <div className="font-mono text-[11px] text-slate-600 tabular-nums">
                      {att.date} ·{' '}
                      {new Date(att.clockInIso).toLocaleTimeString('es-CO', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {' → '}
                      {att.status === 'pendiente_revision'
                        ? 'Sin salida'
                        : att.clockOutIso
                          ? new Date(att.clockOutIso).toLocaleTimeString('es-CO', {
                              hour: '2-digit',
                              minute: '2-digit',
                            })
                          : 'Activo'}
                    </div>
                    {att.status === 'pendiente_revision' && (
                      <div className="mt-1 inline-flex rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                        Salida sin registrar · Pendiente revisión Dueño
                      </div>
                    )}
                  </div>
                  <span className="font-mono font-bold text-slate-900 tabular-nums shrink-0">
                    {att.status === 'pendiente_revision' ? 'Revisión' : `${att.netHours.toFixed(1)} h`}
                  </span>
                </div>
              ))}
            </div>

            {/* Desktop Attendance Table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-slate-400 border-b border-slate-100">
                  <tr>
                    <th className="py-2.5 pr-4 font-semibold">Colaborador</th>
                    <th className="py-2.5 px-3 font-semibold">Fecha</th>
                    <th className="py-2.5 px-3 font-semibold">Entrada / Salida</th>
                    <th className="py-2.5 pl-3 font-semibold text-right">Horas</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {visibleAttendance.slice(0, 20).map((att) => (
                    <tr key={att.id}>
                      <td className="py-2.5 pr-4 font-sans font-semibold text-slate-900">
                        <div>{att.staffName}</div>
                        {att.status === 'pendiente_revision' && (
                          <div className="mt-0.5 inline-flex rounded-md bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                            Salida sin registrar · Pendiente revisión Dueño
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-500">{att.date}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        {new Date(att.clockInIso).toLocaleTimeString('es-CO', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}{' '}
                        →{' '}
                        {att.status === 'pendiente_revision'
                          ? 'Sin salida'
                          : att.clockOutIso
                            ? new Date(att.clockOutIso).toLocaleTimeString('es-CO', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : 'Activo'}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-bold text-slate-900">
                        {att.status === 'pendiente_revision' ? 'Pend. rev.' : `${att.netHours.toFixed(1)} h`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </details>

        {isAdminTech && (
          <details className="group bg-white rounded-2xl border border-slate-200">
            <summary className="px-5 py-4 text-sm font-bold text-slate-800 cursor-pointer flex items-center justify-between list-none">
              <span>Roles y permisos ({dynamicRoles.length})</span>
              <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
            </summary>
            <div className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-3">
              <button
                type="button"
                onClick={() =>
                  setEditingRole({
                    id: `role-${Date.now()}`,
                    name: 'Nuevo Rol',
                    isMaster: false,
                    allowedBusinesses: ['sj_creative'],
                    permissions: ['asistencia.marcar'],
                  })
                }
                className="px-3.5 py-2 bg-slate-900 text-white font-semibold text-xs rounded-xl inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nuevo rol</span>
              </button>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {dynamicRoles.map((role) => (
                  <div
                    key={role.id}
                    className="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">{role.name}</div>
                      <div className="text-slate-500">
                        {role.isMaster ? 'Maestro' : `${role.permissions.length} permisos`}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditingRole(role)}
                      className="px-2.5 py-1 bg-white border border-slate-200 rounded-lg font-semibold"
                    >
                      Editar
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </details>
        )}

        {isAdminTech && (
          <details className="group bg-white rounded-2xl border border-slate-200">
            <summary className="px-5 py-4 text-sm font-bold text-slate-800 cursor-pointer flex items-center justify-between list-none">
              <span>Accesos de seguridad Google ({userAccessProfiles.length})</span>
              <ChevronDown className="w-4 h-4 text-slate-400 group-open:rotate-180 transition-transform" />
            </summary>
            <div className="px-5 pb-5 pt-3 border-t border-slate-100 space-y-4">
              <form onSubmit={handleAssignFirestoreProfile} className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
                <input
                  type="text"
                  required
                  value={secUid}
                  onChange={(e) => setSecUid(e.target.value)}
                  placeholder="UID *"
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-mono"
                />
                <input
                  type="email"
                  required
                  value={secEmail}
                  onChange={(e) => setSecEmail(e.target.value)}
                  placeholder="Correo *"
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                />
                <input
                  type="text"
                  required
                  value={secName}
                  onChange={(e) => setSecName(e.target.value)}
                  placeholder="Nombre *"
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2"
                />
                <select
                  value={secProfile}
                  onChange={(e) => setSecProfile(e.target.value as AccessProfile)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 font-semibold"
                >
                  <option value="sj">SJ</option>
                  <option value="artesano">Artesano</option>
                  <option value="gerencia">Gerencia</option>
                </select>
                <button
                  type="submit"
                  disabled={secSaving}
                  className="px-4 py-2 bg-[#179BAE] text-white font-bold rounded-xl"
                >
                  {secSaving ? '...' : 'Asignar'}
                </button>
              </form>

              <div className="divide-y divide-slate-100 text-xs">
                {userAccessProfiles.map((prof) => {
                  const isSelfMaster = prof.email === 'sjcreativev@gmail.com';
                  return (
                    <div key={prof.uid} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 truncate">
                          {prof.displayName} · <span className="uppercase">{prof.profile}</span>
                        </div>
                        <div className="text-slate-500 truncate">{prof.email}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            assignUserAccessProfile({
                              uid: prof.uid,
                              email: prof.email,
                              displayName: prof.displayName,
                              profile: prof.profile,
                              staffId: prof.staffId,
                              active: true,
                            })
                          }
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-600"
                          title="Sincronizar"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                        {!isSelfMaster && (
                          <button
                            type="button"
                            onClick={() => removeUserAccessProfile(prof.uid)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600"
                            title="Revocar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </details>
        )}
      </div>

      {/* Role Editor Modal */}
      {editingRole && (
        <div
          onClick={() => setEditingRole(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveRoleModal}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-slate-900">Configurar rol</h3>
              <button
                type="button"
                onClick={() => setEditingRole(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 space-y-4 text-xs">
              <input
                type="text"
                required
                value={editingRole.name}
                onChange={(e) => setEditingRole({ ...editingRole, name: e.target.value })}
                placeholder="Nombre del rol"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
              />

              <div className="flex gap-4">
                {(['sj_creative', 'el_artesano'] as NegocioId[]).map((neg) => {
                  const active = editingRole.allowedBusinesses.includes(neg);
                  return (
                    <label key={neg} className="flex items-center gap-2 font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => {
                          const next = active
                            ? editingRole.allowedBusinesses.filter((n) => n !== neg)
                            : [...editingRole.allowedBusinesses, neg];
                          setEditingRole({ ...editingRole, allowedBusinesses: next });
                        }}
                      />
                      <span>{neg === 'sj_creative' ? 'SJ Creative' : 'El Artesano'}</span>
                    </label>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {ALL_PERMISSIONS.map((perm) => {
                  const checked = editingRole.permissions.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className="flex items-center gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200 cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => {
                          const next = checked
                            ? editingRole.permissions.filter((p) => p !== perm.key)
                            : [...editingRole.permissions, perm.key];
                          setEditingRole({ ...editingRole, permissions: next });
                        }}
                      />
                      <span className="font-medium text-slate-700">{perm.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingRole(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-500"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#179BAE] text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>Guardar</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Staff Editor Modal */}
      {canManageTeam && editingStaff && (
        <div
          onClick={() => setEditingStaff(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-950/50 backdrop-blur-xs"
        >
          <form
            onSubmit={handleSaveStaffModal}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-t-3xl sm:rounded-3xl max-w-lg w-full max-h-[85dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200"
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
              <h3 className="text-base font-bold text-slate-900">
                {isNewStaff ? 'Nuevo colaborador' : editingStaff.name}
              </h3>
              <button
                type="button"
                onClick={() => setEditingStaff(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-4 pb-24 sm:pb-6 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs content-start">
              <div className="sm:col-span-2">
                <label className="block font-semibold text-slate-600 mb-1">Nombre *</label>
                <input
                  type="text"
                  required
                  value={editingStaff.name}
                  onChange={(e) => setEditingStaff({ ...editingStaff, name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Cédula *</label>
                <input
                  type="text"
                  required
                  value={editingStaff.documentId || ''}
                  onChange={(e) =>
                    setEditingStaff({
                      ...editingStaff,
                      documentId: e.target.value.replace(/\D/g, '').slice(0, 16),
                    })
                  }
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">PIN (4 dígitos) *</label>
                <input
                  type="text"
                  required
                  maxLength={4}
                  value={editingStaff.pinCode}
                  onChange={(e) =>
                    setEditingStaff({
                      ...editingStaff,
                      pinCode: e.target.value.replace(/\D/g, '').slice(0, 4),
                    })
                  }
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Cargo *</label>
                <input
                  type="text"
                  required
                  value={editingStaff.roleTitle}
                  onChange={(e) => setEditingStaff({ ...editingStaff, roleTitle: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                />
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Taller</label>
                <select
                  value={editingStaff.businessScope}
                  onChange={(e) => {
                    const scope = e.target.value as StaffMember['businessScope'];
                    setEditingStaff({
                      ...editingStaff,
                      businessScope: scope,
                      location:
                        scope === 'sj_creative'
                          ? 'Almacén SJ CREATIVE'
                          : 'Taller Creativo El Artesano (Al frente)',
                    });
                  }}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                >
                  <option value="sj_creative">SJ Creative</option>
                  <option value="el_artesano">El Artesano</option>
                  <option value="ambos">Ambos</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Tipo de rol</label>
                <select
                  value={editingStaff.role}
                  onChange={(e) => setEditingStaff({ ...editingStaff, role: e.target.value as UserRole })}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5"
                >
                  <option value="operador_laser">Operador Láser</option>
                  <option value="maestro_corte">Maestro de Corte</option>
                  <option value="carpintero_jefe">Carpintero Jefe</option>
                  <option value="auxiliar_taller">Auxiliar de Taller</option>
                  <option value="asesor_ventas">Mostrador / Ventas</option>
                  <option value="gerencia">Gerencia</option>
                  <option value="perfil_maestro">Maestro</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Salario base</label>
                <input
                  type="number"
                  min={0}
                  step={50000}
                  value={editingStaff.salaryBase}
                  onChange={(e) =>
                    setEditingStaff({ ...editingStaff, salaryBase: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 font-mono"
                />
              </div>

              <div className="sm:col-span-2 flex flex-wrap items-center gap-5 pt-1">
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(editingStaff.isMobileOperator)}
                    onChange={(e) =>
                      setEditingStaff({ ...editingStaff, isMobileOperator: e.target.checked })
                    }
                  />
                  <span>Terminal móvil operario</span>
                </label>
                <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingStaff.active}
                    onChange={(e) => setEditingStaff({ ...editingStaff, active: e.target.checked })}
                  />
                  <span>Activo</span>
                </label>
              </div>
            </div>

            <div className="shrink-0 border-t border-slate-100 bg-white px-6 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between">
              {!isNewStaff && editingStaff.id !== 'user-stevenson' ? (
                <button
                  type="button"
                  onClick={async () => {
                    await deleteStaffMember(editingStaff.id);
                    setEditingStaff(null);
                  }}
                  className="px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar</span>
                </button>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingStaff(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-500"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-[#179BAE] text-white font-bold rounded-xl text-xs inline-flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  <span>Guardar</span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
