import React, { useState } from 'react';
import { Trash2, UserPlus, X } from 'lucide-react';
import type { TenantMember, UserRole } from '../types/pos';
import { roleLabel } from '../utils/posMath';

interface UsersViewProps {
  members: TenantMember[];
  maxUsers: number;
  canManage: boolean;
  onSaveMember: (member: Omit<TenantMember, 'id' | 'createdAt'>) => { ok: boolean; error?: string };
  onToggleMember: (memberId: string) => void;
  onDeleteMember: (memberId: string) => void;
}

export const UsersView: React.FC<UsersViewProps> = ({
  members,
  maxUsers,
  canManage,
  onSaveMember,
  onToggleMember,
  onDeleteMember,
}) => {
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', role: 'cashier' as UserRole, pin: '' });
  const [error, setError] = useState<string | null>(null);

  const activeCount = members.filter((m) => m.active).length;
  const remainingSlots = Math.max(0, maxUsers - members.length);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (form.name.trim().length < 2) {
      setError('Ingresa el nombre del usuario.');
      return;
    }
    if (!form.email.includes('@')) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }
    const res = onSaveMember({
      name: form.name.trim(),
      email: form.email.trim().toLowerCase(),
      role: form.role,
      active: true,
      pin: form.pin.trim() || undefined,
    });
    if (!res.ok) {
      setError(res.error || 'No se pudo agregar el usuario.');
      return;
    }
    setForm({ name: '', email: '', role: 'cashier', pin: '' });
    setModalOpen(false);
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Usuarios activos</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#111827]">
            {activeCount} / {maxUsers}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Cupos disponibles en licencia</p>
          <p className="mt-1.5 text-2xl font-bold font-mono tabular-nums text-[#0F766E]">
            {remainingSlots}
          </p>
        </div>
        <div className="rounded-xl border border-[#E4E7EC] bg-white px-5 py-4">
          <p className="text-xs font-medium text-[#667085]">Permisos por rol</p>
          <p className="mt-1.5 text-xs text-[#475467] leading-relaxed">
            Cajero: ventas y abonos · Gerente: + inventario · Administrador: control total
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-[#111827] font-display">
          Equipo autorizado en esta base de datos
        </h2>
        {canManage && (
          <button
            type="button"
            disabled={members.length >= maxUsers}
            onClick={() => {
              setError(null);
              setModalOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F766E] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0D645E] disabled:opacity-45 whitespace-nowrap"
          >
            <UserPlus className="h-4 w-4" />
            Nuevo usuario
          </button>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#E4E7EC] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E4E7EC] bg-[#F9FAFB] text-xs font-medium text-[#667085]">
                <th className="px-4 py-3">Usuario</th>
                <th className="px-4 py-3">Rol</th>
                <th className="px-4 py-3">PIN caja</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E4E7EC] text-sm">
              {members.map((m) => (
                <tr key={m.id} className="hover:bg-[#F9FAFB]">
                  <td className="px-4 py-3">
                    <p className="font-medium text-[#111827]">{m.name}</p>
                    <p className="text-xs text-[#667085]">{m.email}</p>
                  </td>
                  <td className="px-4 py-3 text-xs font-medium text-[#344054]">
                    {roleLabel(m.role)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-[#475467]">
                    {m.pin ? '••••' : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span className={`text-xs font-semibold ${m.active ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
                      {m.active ? 'Activo' : 'Suspendido'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    {canManage && m.role !== 'owner' ? (
                      <div className="inline-flex items-center gap-2">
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
                      </div>
                    ) : (
                      <span className="text-xs text-[#98A2B3]">
                        {m.role === 'owner' ? 'Titular' : 'Solo lectura'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-modal-title"
            className="w-full max-w-md rounded-xl border border-[#E4E7EC] bg-white"
          >
            <div className="flex items-center justify-between border-b border-[#E4E7EC] px-6 py-4">
              <h2 id="user-modal-title" className="text-lg font-bold text-[#111827] font-display">
                Agregar usuario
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
                <label htmlFor="usr-name" className="block text-xs font-medium text-[#344054]">Nombre</label>
                <input
                  id="usr-name"
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label htmlFor="usr-email" className="block text-xs font-medium text-[#344054]">Correo</label>
                <input
                  id="usr-email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-[#D0D5DD] px-3 py-2 text-sm"
                />
              </div>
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
                    <option value="owner">Administrador</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="usr-pin" className="block text-xs font-medium text-[#344054]">PIN (4-6 dígitos)</label>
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
                  className="rounded-lg bg-[#0F766E] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0D645E]"
                >
                  Crear usuario
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
