import React, { useState } from 'react';
import { KeyRound, Trash2, UserPlus, X } from 'lucide-react';
import type { TenantMember, UserRole } from '../types/pos';
import { generateSalt, hashSubUserPassword, normalizeUsername, roleLabel } from '../utils/posMath';

interface UsersViewProps {
  members: TenantMember[];
  maxUsers: number;
  canManage: boolean;
  onSaveMember: (member: Omit<TenantMember, 'id' | 'createdAt'>) => { ok: boolean; error?: string };
  onUpdateMemberCredentials: (
    memberId: string,
    payload: { username: string; passwordHash?: string; passwordSalt?: string }
  ) => { ok: boolean; error?: string };
  onToggleMember: (memberId: string) => void;
  onDeleteMember: (memberId: string) => void;
}

export const UsersView: React.FC<UsersViewProps> = ({
  members,
  maxUsers,
  canManage,
  onSaveMember,
  onUpdateMemberCredentials,
  onToggleMember,
  onDeleteMember,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [credMember, setCredMember] = useState<TenantMember | null>(null);
  const [form, setForm] = useState({
    name: '',
    username: '',
    password: '',
    role: 'cashier' as UserRole,
    pin: '',
  });
  const [credForm, setCredForm] = useState({ username: '', password: '', clearPassword: false });
  const [error, setError] = useState<string | null>(null);
  const [credError, setCredError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const activeCount = members.filter((m) => m.active).length;
  const maxCashiers = Math.max(0, maxUsers - 1);
  const extraCount = members.filter((m) => m.role !== 'owner').length;
  const remainingSlots = Math.max(0, maxUsers - members.length);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.name.trim().length < 2) {
      setError('Ingresa el nombre del cajero o usuario.');
      return;
    }
    const cleanUser = normalizeUsername(form.username);
    if (cleanUser.length < 3) {
      setError('El usuario debe tener al menos 3 caracteres (letras, números, punto o guion).');
      return;
    }
    const duplicate = members.some(
      (m) => m.username && normalizeUsername(m.username) === cleanUser
    );
    if (duplicate) {
      setError(`El usuario @${cleanUser} ya existe en este negocio. Elige uno distinto.`);
      return;
    }
    if (form.password.length > 0 && form.password.length < 4) {
      setError('Si asignas contraseña, debe tener al menos 4 caracteres (o déjala vacía).');
      return;
    }

    setSaving(true);
    try {
      let passwordSalt: string | undefined;
      let passwordHash: string | undefined;
      if (form.password.length >= 4) {
        passwordSalt = generateSalt();
        passwordHash = await hashSubUserPassword(passwordSalt, cleanUser, form.password);
      }
      const res = onSaveMember({
        name: form.name.trim(),
        username: cleanUser,
        passwordSalt,
        passwordHash,
        role: form.role,
        active: true,
        pin: form.pin.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error || 'No se pudo agregar el usuario.');
        return;
      }
      setForm({ name: '', username: '', password: '', role: 'cashier', pin: '' });
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const openCredModal = (m: TenantMember) => {
    setCredMember(m);
    setCredForm({ username: m.username || '', password: '', clearPassword: false });
    setCredError(null);
  };

  const handleSaveCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credMember) return;
    setCredError(null);
    const cleanUser = normalizeUsername(credForm.username);
    if (cleanUser.length < 3) {
      setCredError('El usuario debe tener al menos 3 caracteres.');
      return;
    }
    const duplicate = members.some(
      (m) => m.id !== credMember.id && m.username && normalizeUsername(m.username) === cleanUser
    );
    if (duplicate) {
      setCredError(`El usuario @${cleanUser} ya está en uso por otro miembro.`);
      return;
    }
    if (!credForm.clearPassword && credForm.password.length > 0 && credForm.password.length < 4) {
      setCredError('Si cambias la contraseña, debe tener al menos 4 caracteres.');
      return;
    }

    setSaving(true);
    try {
      let passwordSalt: string | undefined = credMember.passwordSalt;
      let passwordHash: string | undefined = credMember.passwordHash;

      if (credForm.clearPassword) {
        passwordSalt = undefined;
        passwordHash = undefined;
      } else if (credForm.password.length >= 4) {
        passwordSalt = generateSalt();
        passwordHash = await hashSubUserPassword(passwordSalt, cleanUser, credForm.password);
      }

      const res = onUpdateMemberCredentials(credMember.id, {
        username: cleanUser,
        passwordSalt,
        passwordHash,
      });
      if (!res.ok) {
        setCredError(res.error || 'No se pudieron actualizar las credenciales.');
        return;
      }
      setCredMember(null);
      setCredForm({ username: '', password: '', clearPassword: false });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Usuarios activos</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#111827]">
            {activeCount} / {maxUsers}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">
            1 admin + {extraCount} de {maxCashiers} {maxCashiers === 1 ? 'cajero' : 'cajeros'}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Cajeros disponibles por crear</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[var(--brand-primary)]">
            {remainingSlots}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">
            Tu usuario admin ya está incluido en tu plan
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Acceso a caja y ventas</p>
          <p className="mt-1.5 text-xs text-[#475467] leading-relaxed">
            No se requiere correo. La contraseña del cajero es opcional: si la dejas vacía podrá entrar solo con su @usuario.
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-[#111827] font-display">
          Administrador y cajeros autorizados
        </h2>
        {canManage && (
          <button
            type="button"
            disabled={members.length >= maxUsers}
            onClick={() => {
              setError(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-sm font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-45 whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4" />
            Nuevo cajero
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-medium text-[#667085]">
                <th className="px-4 py-3">Nombre</th>
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">Contraseña</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-sm">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-[#F9FAFB]">
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#111827]">{m.name}</p>
                    {m.email ? <p className="text-xs text-[#667085]">{m.email}</p> : null}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#111827]">
                    {m.username ? `@${m.username}` : 'Sin asignar'}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-[#344054]">
                    {roleLabel(m.role)}
                  </td>
                  <td className="px-4 py-3 text-xs font-medium">
                    {m.passwordHash && m.username ? (
                      <span className="text-[#15803D]">Con contraseña</span>
                    ) : (
                      <span className="text-[#667085]">Sin contraseña</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold ${m.active ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                      {m.active ? 'Activo' : 'Suspendido'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canManage ? (
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openCredModal(m)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#D0D5DD] px-2.5 py-1 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB] whitespace-nowrap"
                        >
                          <KeyRound className="h-3 w-3 text-[#0F766E]" />
                          Acceso
                        </button>
                        {m.role !== 'owner' && (
                          <>
                            <button
                              type="button"
                              onClick={() => onToggleMember(m.id)}
                              className="rounded-lg border border-[#D0D5DD] px-2.5 py-1 text-xs font-semibold text-[#111827] hover:bg-[#F9FAFB]"
                            >
                              {m.active ? 'Desactivar' : 'Activar'}
                            </button>
                            <button
                              type="button"
                              onClick={() => onDeleteMember(m.id)}
                              aria-label={`Eliminar a ${m.name}`}
                              className="rounded-lg p-1.5 text-[#667085] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-[#98A2B3]">Solo lectura</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Cashier Modal (no email required, optional password) */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-modal-title"
            className="my-auto w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <h2 id="user-modal-title" className="text-lg font-bold text-[#111827] font-display">
                Registrar cajero
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar formulario de usuario"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div>
                <label htmlFor="usr-name" className="block text-xs font-medium text-[#344054]">
                  Nombre
                </label>
                <input
                  id="usr-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Ej. María Gómez"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="usr-username" className="block text-xs font-medium text-[#344054]">
                    Usuario único
                  </label>
                  <input
                    id="usr-username"
                    type="text"
                    required
                    value={form.username}
                    onChange={(e) => setForm({ ...form, username: normalizeUsername(e.target.value) })}
                    placeholder="caja1"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="usr-password" className="block text-xs font-medium text-[#344054]">
                    Contraseña (opcional)
                  </label>
                  <input
                    id="usr-password"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    placeholder="Vacía = sin clave"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <p className="text-[11px] text-[#667085]">
                Si dejas la contraseña vacía, el cajero podrá entrar a caja y corte escribiendo solo su <span className="font-mono">@{form.username || 'usuario'}</span>.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="usr-role" className="block text-xs font-medium text-[#344054]">Rol</label>
                  <select
                    id="usr-role"
                    value={form.role}
                    onChange={(e) => setForm({ ...form, role: e.target.value as UserRole })}
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] bg-white px-3 py-2 text-sm"
                  >
                    <option value="cashier">Cajero</option>
                    <option value="manager">Gerente</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="usr-pin" className="block text-xs font-medium text-[#344054]">PIN (opcional)</label>
                  <input
                    id="usr-pin"
                    type="text"
                    maxLength={6}
                    value={form.pin}
                    onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, '') })}
                    placeholder="1234"
                    className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                  />
                </div>
              </div>
              {error && <p role="alert" className="text-xs font-medium text-[#B91C1C]">{error}</p>}
              <div className="flex justify-end gap-3 border-t border-[#E4E7EC] pt-4">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-[#D0D5DD] px-4 py-2 text-sm font-semibold text-[#344054]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[var(--brand-primary)] px-5 py-2 text-sm font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : 'Crear cajero'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Update Credentials Modal (optional password + remove password toggle) */}
      {credMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="cred-modal-title"
            className="w-full max-w-sm rounded-xl border border-[#E4E7EC] bg-white"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <h2 id="cred-modal-title" className="text-base font-bold text-[#111827] font-display">
                Acceso de {credMember.name}
              </h2>
              <button
                type="button"
                onClick={() => setCredMember(null)}
                aria-label="Cerrar"
                className="rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveCreds} className="p-6 space-y-4">
              <p className="text-xs text-[#475467]">
                Este usuario se solicita al entrar a <strong>Caja</strong>, <strong>Ventas</strong> y <strong>Corte de caja</strong>. La contraseña es opcional.
              </p>
              <div>
                <label htmlFor="cred-user" className="block text-xs font-medium text-[#344054]">
                  Usuario único
                </label>
                <input
                  id="cred-user"
                  type="text"
                  required
                  value={credForm.username}
                  onChange={(e) => setCredForm({ ...credForm, username: normalizeUsername(e.target.value) })}
                  placeholder="cajero1"
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 font-mono text-sm"
                />
              </div>
              <div>
                <label htmlFor="cred-pass" className="block text-xs font-medium text-[#344054]">
                  Contraseña (opcional)
                </label>
                <input
                  id="cred-pass"
                  type="password"
                  disabled={credForm.clearPassword}
                  value={credForm.password}
                  onChange={(e) => setCredForm({ ...credForm, password: e.target.value })}
                  placeholder={
                    credMember.passwordHash
                      ? 'Dejar vacía para conservar'
                      : 'Vacía = sin contraseña'
                  }
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm disabled:bg-[#F2F4F7]"
                />
              </div>
              {credMember.passwordHash && (
                <label className="flex items-center gap-2 text-xs text-[#475467] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={credForm.clearPassword}
                    onChange={(e) =>
                      setCredForm({ ...credForm, clearPassword: e.target.checked, password: '' })
                    }
                    className="h-4 w-4 rounded border-[#D0D5DD] accent-[#0F766E]"
                  />
                  <span>Quitar contraseña (permitir entrar solo con @usuario)</span>
                </label>
              )}
              {credError && <p role="alert" className="text-xs font-medium text-[#B91C1C]">{credError}</p>}
              <div className="flex justify-end gap-2 border-t border-[#E4E7EC] pt-4">
                <button
                  type="button"
                  onClick={() => setCredMember(null)}
                  className="rounded-lg border border-[#D0D5DD] px-3.5 py-2 text-xs font-semibold text-[#344054]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[var(--brand-primary)] px-4 py-2 text-xs font-semibold text-[var(--brand-primary-text)] hover:bg-[var(--brand-primary-hover)] disabled:opacity-50"
                >
                  {saving ? 'Guardando...' : 'Guardar acceso'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
