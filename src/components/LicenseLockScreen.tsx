import React from 'react';
import { KeyRound, Lock, ShieldAlert } from 'lucide-react';
import type { LicenseEvaluation, Tenant } from '../types/pos';
import { formatShortDate } from '../utils/posMath';

interface LicenseLockScreenProps {
  tenant: Tenant;
  evaluation: LicenseEvaluation;
  canSwitchTenant: boolean;
  onSwitchTenant: () => void;
}

export const LicenseLockScreen: React.FC<LicenseLockScreenProps> = ({
  tenant,
  evaluation,
  canSwitchTenant,
  onSwitchTenant,
}) => {
  const isSuspended = evaluation.reason === 'suspended';

  return (
    <div className="flex min-h-[70vh] items-center justify-center p-4 sm:p-8">
      <div className="w-full max-w-lg rounded-xl border border-[#E4E7EC] bg-white p-8 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#B91C1C]">
          {isSuspended ? <Lock className="h-7 w-7" /> : <ShieldAlert className="h-7 w-7" />}
        </div>

        <p className="mt-5 text-xs font-semibold text-[#B91C1C]">
          {isSuspended ? 'Licencia cerrada' : 'Licencia vencida'}
        </p>
        <h2 className="mt-1.5 text-2xl font-bold text-[#111827] font-display">
          Acceso bloqueado para {tenant.businessName}
        </h2>
        <p className="mt-3 text-sm text-[#475467] leading-relaxed">
          {isSuspended
            ? 'Tu administrador cerró temporalmente esta licencia web. Ninguna caja puede registrar ventas ni cobros hasta que se reactive.'
            : `La licencia venció el ${formatShortDate(tenant.expiresAt)}. Comunícate con tu administrador para renovar tu periodo y desbloquear el punto de venta.`}
        </p>

        <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-2 rounded-lg border border-[#E4E7EC] bg-[#F9FAFB] px-4 py-3 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#667085]">
            <KeyRound className="h-3.5 w-3.5" />
            Clave para reportar renovación
          </span>
          <span className="font-mono font-semibold text-[#111827]">{tenant.licenseKey}</span>
        </div>

        {canSwitchTenant && (
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={onSwitchTenant}
              className="w-full sm:w-auto rounded-lg border border-[#D0D5DD] bg-white px-5 py-2.5 text-sm font-semibold text-[#344054] hover:bg-[#F9FAFB] transition-colors whitespace-nowrap"
            >
              Cambiar negocio
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

